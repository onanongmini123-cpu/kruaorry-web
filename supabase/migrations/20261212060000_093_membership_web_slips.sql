-- 093_membership_web_slips
-- รับสลิปการโอนบนเว็บ (ขั้นที่ 3 ของ /membership) · LINE ยังใช้ได้เหมือนเดิม
--   * bucket ส่วนตัว membership-slips (5MB, jpeg/png/webp) · สมาชิก "insert ได้อย่างเดียว" ในโฟลเดอร์ {user_id}/{request_id}/ ของคำขอ pending ของตัวเอง
--     อ่าน/แก้/ลบไม่ได้ · admin/owner อ่านได้ (สร้าง signed URL) · ลบด้วย service_role ผ่าน Storage API เท่านั้น
--   * ตาราง membership_web_slips แยกจาก upgrade_requests · browser เข้าตรง ๆ ไม่ได้ ใช้ผ่าน RPC
--   * ไม่เขียน payment_reported_at (สถานะ legacy ที่มี trigger แจ้งเตือนผูกอยู่)
--   * สลิปผูกกับ (แผน, ยอด) ตอนส่ง: ถ้าคำขอถูกแปลงแผน/ยอดเปลี่ยน สลิปเดิมไม่นับและส่งใหม่ได้
--   * ส่งได้ไม่เกิน 3 ครั้งต่อ (คำขอ, แผน, ยอด) · ครั้งแรกของแต่ละยอดแจ้งเตือนเจ้าของทาง LINE (event web_slip_uploaded)
-- rollback: supabase/rollbacks/20261212060000_093_membership_web_slips.rollback.sql
-- verify:   supabase/verification/093-verify.sql

create table public.membership_web_slips (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.upgrade_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  path text not null unique,
  plan_id text not null,
  quoted_amount_thb integer,
  attempt_no smallint not null check (attempt_no between 1 and 3),
  uploaded_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint membership_web_slips_attempt_unique unique (request_id, plan_id, quoted_amount_thb, attempt_no)
);
create index membership_web_slips_request_idx on public.membership_web_slips (request_id, uploaded_at desc);
alter table public.membership_web_slips enable row level security;
revoke all on table public.membership_web_slips from anon, authenticated;
comment on table public.membership_web_slips is
  '093: สลิปที่สมาชิกอัปโหลดบนเว็บ · เข้าถึงผ่าน RPC เท่านั้น · deleted_at = ลบไฟล์จาก Storage แล้ว (Edge function member-emails)';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('membership-slips', 'membership-slips', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "membership_slips_member_insert" on storage.objects;
create policy "membership_slips_member_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'membership-slips'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]jpg$'
    and (storage.foldername(name))[1] = ((select auth.uid())::text)
    and exists (
      select 1 from public.upgrade_requests r
      where r.id::text = (storage.foldername(name))[2]
        and r.user_id = (select auth.uid())
        and r.status = 'pending'
    )
  );

drop policy if exists "membership_slips_admin_select" on storage.objects;
create policy "membership_slips_admin_select"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'membership-slips' and public.is_admin());

-- ส่งสลิป: ไฟล์ต้องอัปโหลดเสร็จแล้ว · ตรวจเจ้าของ/สถานะ/โฟลเดอร์/จำนวนครั้ง · ล็อกแถวคำขอกันส่งซ้อน
create or replace function public.submit_membership_web_slip(p_request_id uuid, p_path text)
returns table (slip_attempt smallint, slip_uploaded_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_request public.upgrade_requests%rowtype;
  v_used integer;
  v_slip public.membership_web_slips%rowtype;
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;

  select * into v_request from public.upgrade_requests r where r.id = p_request_id for update;
  if not found or v_request.user_id <> v_uid then
    raise exception 'Membership application not found' using errcode = '42501';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'Membership application is no longer pending';
  end if;

  if p_path is null
     or p_path !~ ('^' || v_uid::text || '/' || p_request_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]jpg$') then
    raise exception 'Invalid slip path';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'membership-slips' and o.name = p_path) then
    raise exception 'Slip file not found';
  end if;

  select count(*) into v_used
  from public.membership_web_slips s
  where s.request_id = p_request_id
    and s.plan_id = v_request.plan_id
    and s.quoted_amount_thb is not distinct from v_request.quoted_amount_thb;
  if v_used >= 3 then
    raise exception 'Slip limit reached';
  end if;

  insert into public.membership_web_slips (request_id, user_id, path, plan_id, quoted_amount_thb, attempt_no)
  values (p_request_id, v_uid, p_path, v_request.plan_id, v_request.quoted_amount_thb, (v_used + 1)::smallint)
  returning * into v_slip;

  slip_attempt := v_slip.attempt_no;
  slip_uploaded_at := v_slip.uploaded_at;
  return next;
end;
$$;

-- สมาชิกอ่านสถานะสลิปของคำขอตัวเอง (เฉพาะยอดปัจจุบัน) เพื่อให้ขั้นที่ 3/4 ถูกต้องหลังรีโหลด
create or replace function public.my_membership_web_slip_status(p_request_id uuid)
returns table (attempts integer, last_uploaded_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select count(s.id)::integer, max(s.uploaded_at)
  from public.upgrade_requests r
  left join public.membership_web_slips s
    on s.request_id = r.id
   and s.plan_id = r.plan_id
   and s.quoted_amount_thb is not distinct from r.quoted_amount_thb
  where r.id = p_request_id
    and r.user_id = (select auth.uid());
$$;

-- หลังบ้าน: สรุปสลิปเว็บต่อคำขอ (เฉพาะยอดปัจจุบัน) + path ของไฟล์ล่าสุดที่ยังไม่ถูกลบ
create or replace function public.admin_membership_web_slips(p_request_ids uuid[] default null)
returns table (request_id uuid, attempts integer, last_uploaded_at timestamptz, last_path text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return query
    select r.id,
           count(s.id)::integer,
           max(s.uploaded_at),
           (array_agg(s.path order by s.uploaded_at desc) filter (where s.deleted_at is null))[1]
    from public.upgrade_requests r
    join public.membership_web_slips s
      on s.request_id = r.id
     and s.plan_id = r.plan_id
     and s.quoted_amount_thb is not distinct from r.quoted_amount_thb
    where p_request_ids is null or r.id = any (p_request_ids)
    group by r.id;
end;
$$;

-- เก็บกวาด (service_role เท่านั้น): สลิปของคำขอที่ปิดแล้วเกิน 30 วัน + ไฟล์กำพร้าเกิน 24 ชม.
create or replace function public.membership_slip_cleanup_candidates(p_limit integer default 200)
returns table (path text, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  (select s.path, 'closed_30d'
     from public.membership_web_slips s
     join public.upgrade_requests r on r.id = s.request_id
    where s.deleted_at is null
      and r.status <> 'pending'
      and coalesce(r.resolved_at, s.uploaded_at) < now() - interval '30 days')
  union all
  (select o.name, 'orphan_24h'
     from storage.objects o
    where o.bucket_id = 'membership-slips'
      and o.created_at < now() - interval '24 hours'
      and not exists (select 1 from public.membership_web_slips s where s.path = o.name and s.deleted_at is null))
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

create or replace function public.mark_membership_slips_deleted(p_paths text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_n integer;
begin
  update public.membership_web_slips s set deleted_at = coalesce(s.deleted_at, now()) where s.path = any (p_paths);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- แจ้งเตือนเจ้าของทาง LINE เมื่อมีสลิปเว็บครั้งแรกของยอดนั้น (แบบเดียวกับ 078/089 · กลืน error)
drop trigger if exists trg_line_alert_web_slip on public.membership_web_slips;
create trigger trg_line_alert_web_slip
  after insert on public.membership_web_slips
  for each row
  when (new.attempt_no = 1)
  execute function public.line_owner_alert_notify('web_slip_uploaded');

revoke all on function public.submit_membership_web_slip(uuid, text) from public, anon;
revoke all on function public.my_membership_web_slip_status(uuid) from public, anon;
revoke all on function public.admin_membership_web_slips(uuid[]) from public, anon;
revoke all on function public.membership_slip_cleanup_candidates(integer) from public, anon, authenticated;
revoke all on function public.mark_membership_slips_deleted(text[]) from public, anon, authenticated;
grant execute on function public.submit_membership_web_slip(uuid, text) to authenticated;
grant execute on function public.my_membership_web_slip_status(uuid) to authenticated;
grant execute on function public.admin_membership_web_slips(uuid[]) to authenticated;
grant execute on function public.membership_slip_cleanup_candidates(integer) to service_role;
grant execute on function public.mark_membership_slips_deleted(text[]) to service_role;
