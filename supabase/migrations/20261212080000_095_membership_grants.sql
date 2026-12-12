-- 095: ให้สิทธิ์ Teacher Pro เป็นกลุ่ม (owner เท่านั้น)
--   * ตาราง membership_grants: บันทึกตรวจสอบย้อนหลังทุกอีเมลที่ประมวลผล (browser เข้าตรงไม่ได้ · อ่านผ่าน RPC owner เท่านั้น)
--   * RPC: owner_preview_membership_grants (ไม่เขียนอะไร) · owner_apply_membership_grants · owner_membership_grant_history (20 ชุดล่าสุด) · owner_grant_seats_used
--   * บัญชีที่มีสิทธิ์ Founder อยู่ = ข้าม (founder_skip) ไม่แตะ
--   * ไม่เรียก/ไม่แก้ activate_membership_internal / set_member_plan / confirm_* · ไม่ยกเลิก subscription เดิม · ไม่แตะ founder_status / founder_price_lock
--   * ปิดแถวเดิมเฉพาะ "ทดลอง" หรือ "หมดอายุตามเวลาแล้ว" (ตั้ง status = expired) แล้วสร้างแถว teacher source=admin ใหม่
--   * รันซ้ำด้วยรายชื่อเดิม (เหตุผล + ชื่อ + วันที่เดียวกัน) = ไม่ต่อเวลาซ้ำ
--   * ติ๊กส่งอีเมล: เข้าคิว grant_notice (094) เฉพาะรายที่ได้สิทธิ์ใหม่/ต่อเวลา/ขยาย · เหตุผล test ไม่ส่งอีเมล
-- rollback: supabase/rollbacks/20261212080000_095_membership_grants.rollback.sql

create table public.membership_grants (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null,
  user_id uuid references public.profiles(id) on delete set null,
  email text not null,
  reason text not null check (reason in ('school_pack', 'ambassador_reward', 'paid_offline', 'comp', 'test')),
  school_name text,
  requested_until_date date not null,
  requested_until timestamptz not null,
  seats integer check (seats is null or seats between 1 and 10000),
  action text not null check (action in (
    'new', 'replaced_trial', 'extended_paid', 'extended_free', 'unchanged', 'already_granted',
    'not_found', 'skipped_role', 'invalid_email', 'duplicate', 'too_long', 'founder_skip')),
  subscription_id uuid references public.subscriptions(id) on delete set null,
  old_period_end timestamptz,
  new_period_end timestamptz,
  email_queued boolean not null default false,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index membership_grants_batch_email_uidx on public.membership_grants (batch_id, lower(email)) where action <> 'duplicate';
create index membership_grants_user_idx on public.membership_grants (user_id, created_at desc);
create index membership_grants_created_idx on public.membership_grants (created_at desc);
alter table public.membership_grants enable row level security;
revoke all on table public.membership_grants from anon, authenticated;
comment on table public.membership_grants is
  '095: บันทึกการให้สิทธิ์ Teacher Pro เป็นกลุ่ม · อ่านผ่าน owner_membership_grant_history เท่านั้น';

-- ---------------------------------------------------------------- แกนกลาง (ไม่เปิดให้ browser เรียกตรง)
create or replace function public.membership_grants_run(
  p_emails text[], p_reason text, p_school text, p_until_date date, p_seats integer, p_send_email boolean, p_apply boolean)
returns table (
  g_batch_id uuid, g_email text, g_user_id uuid, g_full_name text, g_action text,
  g_old_end timestamptz, g_new_end timestamptz, g_confirmed boolean, g_will_email boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_actor uuid := (select auth.uid());
  v_batch uuid := gen_random_uuid();
  v_school text := nullif(btrim(coalesce(p_school, '')), '');
  v_until timestamptz;
  v_seen text[] := '{}';
  v_raw text;
  v_email text;
  v_uid uuid;
  v_name text;
  v_role text;
  v_conf boolean;
  v_sub public.subscriptions%rowtype;
  v_has_sub boolean;
  v_paid boolean;
  v_action text;
  v_old timestamptz;
  v_new timestamptz;
  v_sub_id uuid;
  v_queue boolean;
  v_reason_line text;
begin
  if not public.is_owner() then raise exception 'Owner access required' using errcode = '42501'; end if;
  if p_emails is null or coalesce(array_length(p_emails, 1), 0) = 0 then raise exception 'ต้องมีอีเมลอย่างน้อย 1 รายการ'; end if;
  if array_length(p_emails, 1) > 200 then raise exception 'ใส่อีเมลได้ไม่เกิน 200 รายการต่อครั้ง'; end if;
  if p_reason is null or p_reason not in ('school_pack', 'ambassador_reward', 'paid_offline', 'comp', 'test') then raise exception 'เหตุผลไม่ถูกต้อง'; end if;
  if p_reason = 'school_pack' and v_school is null then raise exception 'แพ็กโรงเรียนต้องใส่ชื่อโรงเรียน'; end if;
  if v_school is not null and char_length(v_school) > 120 then raise exception 'ชื่อโรงเรียน/หมายเหตุยาวเกินไป'; end if;
  if p_seats is not null and (p_seats < 1 or p_seats > 10000) then raise exception 'จำนวนที่นั่งไม่ถูกต้อง'; end if;
  if p_until_date is null then raise exception 'ต้องระบุวันที่สิ้นสุด'; end if;
  -- หมดสิ้นวันนั้นตามเวลาไทย
  v_until := ((p_until_date + 1)::timestamp at time zone 'Asia/Bangkok') - interval '1 second';
  if v_until <= v_now then raise exception 'วันที่สิ้นสุดต้องเป็นอนาคต'; end if;
  if p_until_date > ((v_now at time zone 'Asia/Bangkok')::date + interval '3 years')::date then raise exception 'ให้สิทธิ์ได้ไม่เกิน 3 ปี'; end if;

  if p_apply then perform pg_advisory_xact_lock(hashtextextended('membership-grants', 0)); end if;

  foreach v_raw in array p_emails loop
    v_email := lower(btrim(coalesce(v_raw, '')));
    continue when v_email = '';
    v_uid := null; v_name := null; v_conf := null; v_old := null; v_new := null; v_sub_id := null; v_queue := false;
    v_has_sub := false; v_action := null;

    if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      v_action := 'invalid_email';
    elsif v_email = any(v_seen) then
      v_action := 'duplicate';
    else
      v_seen := v_seen || v_email;
      select pr.id, pr.full_name, pr.role::text, (u.email_confirmed_at is not null)
        into v_uid, v_name, v_role, v_conf
        from public.profiles pr
        left join auth.users u on u.id = pr.id
       where lower(pr.email) = v_email
       order by pr.id
       limit 1;
      if v_uid is null then
        v_action := 'not_found';
      elsif v_role in ('owner', 'admin') then
        v_action := 'skipped_role';
      elsif exists (
        select 1 from public.membership_grants g
         where g.user_id = v_uid and g.reason = p_reason
           and lower(coalesce(g.school_name, '')) = lower(coalesce(v_school, ''))
           and g.requested_until_date = p_until_date
           and g.action in ('new', 'replaced_trial', 'extended_paid', 'extended_free')) then
        v_action := 'already_granted';
      else
        if p_apply then
          select * into v_sub from public.subscriptions s
           where s.user_id = v_uid and s.status in ('active', 'past_due')
           order by s.created_at desc limit 1 for update;
        else
          select * into v_sub from public.subscriptions s
           where s.user_id = v_uid and s.status in ('active', 'past_due')
           order by s.created_at desc limit 1;
        end if;
        v_has_sub := found;
        v_paid := exists (select 1 from public.upgrade_requests ur where ur.user_id = v_uid and ur.status = 'approved');
        if v_has_sub then v_old := v_sub.current_period_end; end if;

        if not v_has_sub then
          v_action := 'new'; v_new := v_until;
        elsif v_sub.plan_id = 'founder' then
          -- Founder: ไม่แตะเลย (trigger 080 ห้ามต่อเวลา Founder นอกการยืนยันชำระ 599 · การต่อเวลาต้องผ่านหน้าสมาชิก)
          v_action := 'founder_skip';
        elsif v_sub.source = 'trial' then
          v_action := 'replaced_trial'; v_new := v_until;
        elsif v_sub.current_period_end is not null and v_sub.current_period_end <= v_now then
          v_action := 'replaced_trial'; v_new := v_until;
        elsif v_sub.current_period_end is null then
          v_action := 'unchanged';
        elsif v_paid then
          v_new := v_sub.current_period_end + (v_until - v_now);
          if v_new > v_now + interval '5 years' then v_action := 'too_long'; v_new := null; else v_action := 'extended_paid'; end if;
        elsif v_until > v_sub.current_period_end then
          v_action := 'extended_free'; v_new := v_until;
        else
          v_action := 'unchanged';
        end if;
      end if;
    end if;

    if v_action in ('new', 'replaced_trial', 'extended_paid', 'extended_free') then
      v_queue := coalesce(p_send_email, false) and p_reason <> 'test';
    end if;

    if p_apply then
      if v_action in ('new', 'replaced_trial') then
        if v_has_sub then
          update public.subscriptions set status = 'expired' where id = v_sub.id;
          insert into public.subscription_events (subscription_id, user_id, plan_id, event_type, previous_status, new_status, actor_id, metadata)
          values (v_sub.id, v_uid, v_sub.plan_id, 'expired', v_sub.status, 'expired', v_actor,
                  jsonb_build_object('reason', 'admin_grant_replaced', 'grant_batch_id', v_batch, 'grant_reason', p_reason));
        end if;
        insert into public.subscriptions (user_id, plan_id, status, source, price_amount_thb, billing_interval,
                                          started_at, current_period_start, current_period_end, created_by)
        values (v_uid, 'teacher', 'active', 'admin', 0, 'none', v_now, v_now, v_until, v_actor)
        returning id into v_sub_id;
        insert into public.subscription_events (subscription_id, user_id, plan_id, event_type, previous_status, new_status, actor_id, metadata)
        values (v_sub_id, v_uid, 'teacher', 'activated', null, 'active', v_actor,
                jsonb_build_object('source', 'admin', 'reason', 'admin_grant', 'grant_batch_id', v_batch, 'grant_reason', p_reason));
        perform set_config('app.membership_plan_change_allowed', 'on', true);
        update public.profiles set plan = 'teacher' where id = v_uid;
      elsif v_action in ('extended_paid', 'extended_free') then
        update public.subscriptions set current_period_end = v_new where id = v_sub.id;
        v_sub_id := v_sub.id;
        insert into public.subscription_events (subscription_id, user_id, plan_id, event_type, previous_status, new_status, actor_id, metadata)
        values (v_sub.id, v_uid, v_sub.plan_id, 'renewed', v_sub.status, v_sub.status, v_actor,
                jsonb_build_object('reason', 'admin_grant_extend', 'grant_batch_id', v_batch, 'grant_reason', p_reason,
                                   'previous_period_end', v_old, 'new_period_end', v_new));
      end if;

      if v_queue then
        v_reason_line := case p_reason
          when 'school_pack' then 'โรงเรียน' || coalesce(v_school, '') || ' เปิดสิทธิ์ Teacher Pro ให้คุณครูแล้วค่ะ'
          when 'ambassador_reward' then 'ขอบคุณที่เป็นครูแกนนำของครูอรรี่ค่ะ ขอมอบสิทธิ์ Teacher Pro เป็นของขวัญ'
          when 'paid_offline' then 'ครูอรรี่ได้รับการชำระเงินของคุณครูแล้ว และเปิดสิทธิ์ Teacher Pro ให้เรียบร้อยค่ะ'
          else 'ครูอรรี่เปิดสิทธิ์ Teacher Pro ให้คุณครูใช้งานแล้วค่ะ'
        end;
        insert into public.member_email_outbox (kind, category, user_id, to_email, payload, dedupe_key)
        values ('grant_notice', 'transactional', v_uid, v_email,
                jsonb_build_object('reason_line', v_reason_line, 'period_end', coalesce(v_new, v_until)),
                'grant_notice:' || v_batch || ':' || v_uid)
        on conflict (dedupe_key) do nothing;
      end if;

      insert into public.membership_grants (batch_id, user_id, email, reason, school_name, requested_until_date, requested_until,
                                            seats, action, subscription_id, old_period_end, new_period_end, email_queued, actor_id)
      values (v_batch, v_uid, v_email, p_reason, v_school, p_until_date, v_until, p_seats, v_action, v_sub_id, v_old, v_new, v_queue, v_actor);
    end if;

    g_batch_id := v_batch; g_email := v_email; g_user_id := v_uid; g_full_name := v_name; g_action := v_action;
    g_old_end := v_old; g_new_end := v_new; g_confirmed := v_conf; g_will_email := v_queue;
    return next;
  end loop;
  return;
end;
$$;

-- ---------------------------------------------------------------- RPC สำหรับ owner
create or replace function public.owner_preview_membership_grants(
  p_emails text[], p_reason text, p_school text, p_until_date date, p_seats integer, p_send_email boolean)
returns table (g_email text, g_user_id uuid, g_full_name text, g_action text, g_old_end timestamptz, g_new_end timestamptz, g_confirmed boolean, g_will_email boolean)
language sql
security definer
set search_path = ''
as $$
  select r.g_email, r.g_user_id, r.g_full_name, r.g_action, r.g_old_end, r.g_new_end, r.g_confirmed, r.g_will_email
    from public.membership_grants_run(p_emails, p_reason, p_school, p_until_date, p_seats, p_send_email, false) r;
$$;

create or replace function public.owner_apply_membership_grants(
  p_emails text[], p_reason text, p_school text, p_until_date date, p_seats integer, p_send_email boolean)
returns table (g_batch_id uuid, g_email text, g_user_id uuid, g_full_name text, g_action text, g_old_end timestamptz, g_new_end timestamptz, g_confirmed boolean, g_will_email boolean)
language sql
security definer
set search_path = ''
as $$
  select * from public.membership_grants_run(p_emails, p_reason, p_school, p_until_date, p_seats, p_send_email, true);
$$;

create or replace function public.owner_membership_grant_history()
returns table (batch_id uuid, created_at timestamptz, reason text, school_name text, requested_until_date date, seats integer,
               total integer, granted integer, emails_queued integer, items jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'Owner access required' using errcode = '42501'; end if;
  return query
  select g.batch_id, min(g.created_at), min(g.reason), min(g.school_name), min(g.requested_until_date), max(g.seats),
         count(*)::integer,
         (count(*) filter (where g.action in ('new', 'replaced_trial', 'extended_paid', 'extended_free')))::integer,
         (count(*) filter (where g.email_queued))::integer,
         jsonb_agg(jsonb_build_object('email', g.email, 'action', g.action, 'old_end', g.old_period_end, 'new_end', g.new_period_end) order by g.email)
    from public.membership_grants g
   group by g.batch_id
   order by min(g.created_at) desc
   limit 20;
end;
$$;

create or replace function public.owner_grant_seats_used(p_school text)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'Owner access required' using errcode = '42501'; end if;
  return (
    select count(distinct g.user_id)::integer
      from public.membership_grants g
      join public.subscriptions s on s.user_id = g.user_id and s.status in ('active', 'past_due')
                                 and (s.current_period_end is null or s.current_period_end > now())
     where g.reason = 'school_pack'
       and lower(coalesce(g.school_name, '')) = lower(btrim(coalesce(p_school, '')))
       and g.action in ('new', 'replaced_trial', 'extended_paid', 'extended_free'));
end;
$$;

revoke all on function public.membership_grants_run(text[], text, text, date, integer, boolean, boolean) from public, anon, authenticated;
revoke all on function public.owner_preview_membership_grants(text[], text, text, date, integer, boolean) from public, anon;
revoke all on function public.owner_apply_membership_grants(text[], text, text, date, integer, boolean) from public, anon;
revoke all on function public.owner_membership_grant_history() from public, anon;
revoke all on function public.owner_grant_seats_used(text) from public, anon;
grant execute on function public.owner_preview_membership_grants(text[], text, text, date, integer, boolean) to authenticated;
grant execute on function public.owner_apply_membership_grants(text[], text, text, date, integer, boolean) to authenticated;
grant execute on function public.owner_membership_grant_history() to authenticated;
grant execute on function public.owner_grant_seats_used(text) to authenticated;
