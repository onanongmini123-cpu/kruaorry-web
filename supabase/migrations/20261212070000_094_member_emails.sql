-- 094_member_emails
-- ระบบส่งอีเมลถึงสมาชิก (ฐานของอีเมลอัตโนมัติ 6 ชนิด + อีเมลทำรายการ 2 ชนิด)
--   * คิว member_email_outbox: 1 แถวต่อ 1 อีเมล · dedupe_key unique · lease + ลองใหม่ 1/2/4 ชม. สูงสุด 4 ครั้ง (รูปแบบเดียวกับ 085)
--     browser เข้าไม่ได้เลย · แถวทดสอบ (is_test) ส่งถึง hello@kruaorry.com เท่านั้น (CHECK)
--   * เงื่อนไข "ใครถึงกำหนดได้อีเมลอะไร" อยู่ในฟังก์ชันเดียว: lifecycle_email_conditions(p_now) → ใช้ทั้งหน้า preview, ตัวเข้าคิว และตรวจซ้ำก่อนส่ง
--   * สวิตช์ใน app_runtime_config: lifecycle_emails_enabled = 'false' (ค่าเริ่มต้น) · lifecycle_emails_started_at = เวลาที่เปิดครั้งแรก
--     สวิตช์ปิด = ไม่เข้าคิวใหม่ + ไม่ส่งแถว lifecycle ที่ค้าง (อีเมลทำรายการและแถวทดสอบไม่ขึ้นกับสวิตช์)
--   * ยกเลิกรับอีเมลแนะนำ: member_email_prefs (token สุ่มต่อคน) · อีเมลทำรายการไม่เกี่ยว
--   * request_approved: trigger หลัง upgrade_requests.status เป็น approved (ไม่แก้ RPC เดิม) · เรียก Edge function member-emails ทันทีผ่าน pg_net
--   * cron member-emails-hourly นาทีที่ 37
-- ลำดับขึ้นจริง: apply 093 → apply 094 → deploy member-emails (ฟังก์ชันไม่ส่งอะไรถ้า RPC ยังไม่มี)
-- rollback: supabase/rollbacks/20261212070000_094_member_emails.rollback.sql
-- verify:   supabase/verification/094-verify.sql

-- ---------------------------------------------------------------- config
insert into public.app_runtime_config (key, value)
values ('lifecycle_emails_enabled', 'false')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- prefs (ยกเลิกรับอีเมลแนะนำ)
create table public.member_email_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  opted_out_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.member_email_prefs enable row level security;
revoke all on table public.member_email_prefs from anon, authenticated;
comment on table public.member_email_prefs is
  '094: token สุ่มต่อสมาชิกสำหรับลิงก์ยกเลิกรับอีเมลแนะนำ · browser เข้าตรงไม่ได้ · ใช้ผ่าน email_pref_status / email_pref_set (ต้องรู้ token)';

-- ---------------------------------------------------------------- outbox
create table public.member_email_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'request_approved', 'grant_notice',
    'trial_welcome', 'trial_mid', 'trial_expired', 'trial_last', 'request_nudge1', 'request_nudge2')),
  category text not null check (category in ('transactional', 'lifecycle')),
  user_id uuid references public.profiles(id) on delete cascade,
  to_email text not null,
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text not null unique,
  is_test boolean not null default false,
  status text not null default 'queued' check (status in ('queued', 'sent', 'cancelled', 'failed')),
  attempts smallint not null default 0,
  claimed_until timestamptz,
  next_attempt_at timestamptz,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint member_email_outbox_category_matches_kind check (
    (kind in ('request_approved', 'grant_notice') and category = 'transactional')
    or (kind not in ('request_approved', 'grant_notice') and category = 'lifecycle')),
  constraint member_email_outbox_test_only_to_owner check (not is_test or to_email = 'hello@kruaorry.com'),
  constraint member_email_outbox_user_unless_test check (is_test or user_id is not null)
);
create index member_email_outbox_open_idx on public.member_email_outbox (next_attempt_at nulls first, created_at) where status = 'queued';
create index member_email_outbox_user_idx on public.member_email_outbox (user_id, created_at desc);
alter table public.member_email_outbox enable row level security;
revoke all on table public.member_email_outbox from anon, authenticated;
comment on table public.member_email_outbox is
  '094: คิวอีเมลถึงสมาชิก · sent = ผู้ให้บริการ (Resend) รับคำขอแล้ว ไม่ได้ยืนยันว่าถึงกล่องผู้รับ · เขียน/อ่านโดย service_role และ RPC ของ owner เท่านั้น';

-- ---------------------------------------------------------------- helpers
create or replace function public.member_plan_label(p_plan_id text)
returns text
language sql
stable
set search_path = ''
as $$
  select case p_plan_id
    when 'teacher' then 'Teacher Pro'
    when 'founder' then 'Founder'
    else coalesce((select p.name from public.plans p where p.id = p_plan_id), p_plan_id)
  end;
$$;

create or replace function public.mask_email(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_email is null or position('@' in p_email) = 0 then null
    else left(split_part(p_email, '@', 1), 2) || '***@' || split_part(p_email, '@', 2) end;
$$;

-- ---------------------------------------------------------------- เงื่อนไขทั้งหมดในที่เดียว
-- คืนทุกคนที่ "ตรงเงื่อนไขของชนิดนั้น ณ เวลา p_now" โดยยังไม่นับข้อจำกัดข้ามฉบับ (1 ฉบับ/24 ชม., 20 ชม. หลังอีเมลเตือน, dedupe)
-- p_started_at: เวลาที่เปิดสวิตช์ครั้งแรก (ยังไม่เปิด = p_now → ชนิดที่ "กันย้อนหลัง" จะยังไม่มีใคร)
create or replace function public.lifecycle_email_conditions(p_now timestamptz, p_started_at timestamptz default null)
returns table (kind text, priority integer, dedupe_key text, user_id uuid, email text, full_name text, payload jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (
    select coalesce(p_started_at,
             (select nullif(c.value, '')::timestamptz from public.app_runtime_config c where c.key = 'lifecycle_emails_started_at'),
             p_now) as started_at,
           (select pl.monthly_price_amount_thb from public.plans pl where pl.id = 'teacher') as monthly,
           (select pl.price_amount_thb from public.plans pl where pl.id = 'teacher') as yearly
  ),
  people as (
    select pr.id as user_id, pr.email, pr.full_name
      from public.profiles pr
      left join public.member_email_prefs ep on ep.user_id = pr.id
     where pr.email is not null and btrim(pr.email) <> ''
       and pr.role not in ('owner', 'admin')
       and ep.opted_out_at is null
  ),
  paid_now as (
    select distinct s.user_id
      from public.subscriptions s
     where s.source <> 'trial' and s.status in ('active', 'past_due')
       and (s.current_period_end is null or s.current_period_end > p_now)
  ),
  trials as (
    select s.id as subscription_id, s.user_id, s.status, s.current_period_start as started, s.current_period_end as ends
      from public.subscriptions s
     where s.source = 'trial' and s.status not in ('cancelled', 'revoked') and s.current_period_end is not null
  ),
  welcome as (
    select 'trial_welcome'::text, 5, 'trial_welcome:' || t.subscription_id, p.user_id, p.email, p.full_name,
           jsonb_build_object('subscription_id', t.subscription_id, 'trial_ends', t.ends)
      from trials t join people p on p.user_id = t.user_id, cfg
     where t.ends > p_now
       and t.started >= cfg.started_at
       and p_now - t.started between interval '1 hour' and interval '48 hours'
  ),
  mid as (
    select 'trial_mid'::text, 4, 'trial_mid:' || t.subscription_id, p.user_id, p.email, p.full_name,
           jsonb_build_object('subscription_id', t.subscription_id, 'trial_ends', t.ends)
      from trials t join people p on p.user_id = t.user_id, cfg
     where t.ends - p_now > interval '48 hours'
       and t.started >= cfg.started_at
       and p_now - t.started between interval '72 hours' and interval '120 hours'
       and not exists (select 1 from public.live_quiz_rooms r where r.host_id = t.user_id)
       and not exists (select 1 from public.live_quiz_homework h where h.owner_id = t.user_id)
  ),
  expired_base as (
    select t.*, p.email, p.full_name
      from trials t join people p on p.user_id = t.user_id
     where t.ends <= p_now
       and t.user_id not in (select user_id from paid_now)
       and not exists (select 1 from public.upgrade_requests r where r.user_id = t.user_id and r.status = 'pending')
  ),
  expired as (
    select 'trial_expired'::text, 2, 'trial_expired:' || e.subscription_id, e.user_id, e.email, e.full_name,
           jsonb_build_object('subscription_id', e.subscription_id, 'monthly', cfg.monthly, 'yearly', cfg.yearly)
      from expired_base e, cfg
     where p_now - e.ends between interval '0' and interval '48 hours'
       and cfg.monthly is not null and cfg.yearly is not null
  ),
  lastmail as (
    select 'trial_last'::text, 3, 'trial_last:' || e.subscription_id, e.user_id, e.email, e.full_name,
           jsonb_build_object('subscription_id', e.subscription_id, 'monthly', cfg.monthly, 'yearly', cfg.yearly)
      from expired_base e, cfg
     where p_now - e.ends between interval '96 hours' and interval '144 hours'
       and cfg.monthly is not null and cfg.yearly is not null
  ),
  open_requests as (
    select r.id, r.user_id, r.plan_id, r.quoted_amount_thb, r.reference_code, r.created_at, p.email, p.full_name
      from public.upgrade_requests r
      join people p on p.user_id = r.user_id, cfg
     where r.status = 'pending'
       and r.created_at >= cfg.started_at
       and r.line_slip_received_at is null
       and not exists (
         select 1 from public.membership_web_slips w
          where w.request_id = r.id and w.plan_id = r.plan_id
            and w.quoted_amount_thb is not distinct from r.quoted_amount_thb)
       and not exists (select 1 from public.line_customer_links l where l.request_id = r.id)
  ),
  nudge1 as (
    select 'request_nudge1'::text, 1, 'request_nudge1:' || o.id, o.user_id, o.email, o.full_name,
           jsonb_build_object('request_id', o.id, 'plan', public.member_plan_label(o.plan_id),
                              'amount', o.quoted_amount_thb, 'reference', o.reference_code)
      from open_requests o
     where p_now - o.created_at between interval '24 hours' and interval '72 hours'
  ),
  nudge2 as (
    select 'request_nudge2'::text, 1, 'request_nudge2:' || o.id, o.user_id, o.email, o.full_name,
           jsonb_build_object('request_id', o.id, 'plan', public.member_plan_label(o.plan_id),
                              'amount', o.quoted_amount_thb, 'reference', o.reference_code)
      from open_requests o
     where p_now - o.created_at between interval '72 hours' and interval '120 hours'
  )
  select * from welcome union all select * from mid union all select * from expired
  union all select * from lastmail union all select * from nudge1 union all select * from nudge2;
$$;

-- ผู้ที่ "ควรได้เข้าคิวจริงตอนนี้": ตรงเงื่อนไข + ยังไม่มีแถวคิวของชนิด/รายการนั้น + ไม่เกิน 1 ฉบับ/24 ชม. + ไม่ซ้อนอีเมลเตือนใน 20 ชม.
-- ถ้าถึงกำหนดพร้อมกัน เรียงลำดับ nudge → trial_expired → trial_last → trial_mid → trial_welcome (priority น้อย = ก่อน) เลือก 1 ฉบับต่อคน
create or replace function public.lifecycle_email_candidates(p_now timestamptz default now(), p_started_at timestamptz default null)
returns table (kind text, dedupe_key text, user_id uuid, email text, full_name text, payload jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (c.user_id) c.kind, c.dedupe_key, c.user_id, c.email, c.full_name, c.payload
    from public.lifecycle_email_conditions(p_now, p_started_at) c
   where not exists (select 1 from public.member_email_outbox o where o.dedupe_key = c.dedupe_key)
     and not exists (
       select 1 from public.member_email_outbox o
        where o.user_id = c.user_id and o.category = 'lifecycle' and not o.is_test
          and o.status in ('queued', 'sent')
          and coalesce(o.sent_at, o.created_at) > p_now - interval '24 hours')
     and not exists (
       select 1 from public.membership_reminders_sent m
         join public.subscriptions s on s.id = m.subscription_id
        where s.user_id = c.user_id and m.email_sent_at > p_now - interval '20 hours')
   order by c.user_id, c.priority, c.dedupe_key;
$$;

-- ตรวจซ้ำก่อนส่ง lifecycle: ยังตรงเงื่อนไขของชนิดนั้นอยู่หรือไม่ (ยังไม่จ่าย ยังไม่ยกเลิกรับ ยังอยู่ในช่วงเวลา ฯลฯ)
create or replace function public.lifecycle_email_still_due(p_dedupe_key text, p_now timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.lifecycle_email_conditions(p_now) c where c.dedupe_key = p_dedupe_key);
$$;

-- เข้าคิว: เฉพาะเมื่อสวิตช์เปิด · เรียกซ้ำไม่เกิดแถวซ้ำ (dedupe_key unique)
create or replace function public.enqueue_lifecycle_emails(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled text;
  v_n integer;
begin
  select c.value into v_enabled from public.app_runtime_config c where c.key = 'lifecycle_emails_enabled';
  if v_enabled is distinct from 'true' then
    return 0;
  end if;
  insert into public.member_email_prefs (user_id)
    select distinct c.user_id from public.lifecycle_email_candidates(p_now) c
  on conflict (user_id) do nothing;
  insert into public.member_email_outbox (kind, category, user_id, to_email, payload, dedupe_key)
    select c.kind, 'lifecycle', c.user_id, c.email, c.payload, c.dedupe_key
      from public.lifecycle_email_candidates(p_now) c
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------- ส่งคิว (service_role)
-- หยิบแถวที่ถึงเวลา พร้อม lease · lifecycle ถูกหยิบเฉพาะเมื่อสวิตช์เปิดและอยู่ 08:00–20:59 เวลาไทย
-- แถวทดสอบและอีเมลทำรายการหยิบได้ทุกเวลา
create or replace function public.claim_member_emails(p_limit integer default 40, p_lease_seconds integer default 300, p_now timestamptz default now())
returns table (id uuid, kind text, category text, user_id uuid, to_email text, payload jsonb, dedupe_key text, is_test boolean, attempts smallint, unsubscribe_token uuid, full_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lifecycle_ok boolean;
  v_hour integer := extract(hour from (p_now at time zone 'Asia/Bangkok'))::integer;
begin
  if p_limit < 1 or p_limit > 100 or p_lease_seconds < 30 or p_lease_seconds > 3600 then
    raise exception 'invalid limit or lease';
  end if;
  v_lifecycle_ok := coalesce((select c.value = 'true' from public.app_runtime_config c where c.key = 'lifecycle_emails_enabled'), false)
                    and v_hour >= 8 and v_hour < 21;
  return query
  with picked as (
    select o.id
      from public.member_email_outbox o
     where o.status = 'queued'
       and o.attempts < 4
       and (o.claimed_until is null or o.claimed_until <= p_now)
       and (o.next_attempt_at is null or o.next_attempt_at <= p_now)
       and (o.category = 'transactional' or o.is_test or v_lifecycle_ok)
     order by o.created_at
     limit p_limit
     for update skip locked
  ),
  upd as (
    update public.member_email_outbox o
       set claimed_until = p_now + make_interval(secs => p_lease_seconds),
           attempts = o.attempts + 1
      from picked
     where o.id = picked.id
    returning o.id, o.kind, o.category, o.user_id, o.to_email, o.payload, o.dedupe_key, o.is_test, o.attempts
  )
  select u.id, u.kind, u.category, u.user_id, u.to_email, u.payload, u.dedupe_key, u.is_test, u.attempts,
         ep.token, pr.full_name
    from upd u
    left join public.member_email_prefs ep on ep.user_id = u.user_id
    left join public.profiles pr on pr.id = u.user_id;
end;
$$;

-- ผลการส่ง: sent | retry (ลองใหม่ 1/2/4 ชม. ครบ 4 ครั้ง = failed) | cancelled | defer (429: ไม่นับครั้ง รอรอบถัดไป)
create or replace function public.finish_member_email(p_id uuid, p_outcome text, p_note text default null, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_outcome not in ('sent', 'retry', 'cancelled', 'defer') then
    raise exception 'invalid outcome';
  end if;
  update public.member_email_outbox o
     set claimed_until = null,
         status = case p_outcome
                    when 'sent' then 'sent'
                    when 'cancelled' then 'cancelled'
                    when 'retry' then case when o.attempts >= 4 then 'failed' else 'queued' end
                    else 'queued' end,
         sent_at = case when p_outcome = 'sent' then coalesce(o.sent_at, p_now) else o.sent_at end,
         attempts = case when p_outcome = 'defer' then greatest(o.attempts - 1, 0)::smallint else o.attempts end,
         next_attempt_at = case p_outcome
                    when 'retry' then p_now + make_interval(hours => (array[1, 2, 4, 4])[least(greatest(o.attempts, 1), 4)])
                    when 'defer' then null
                    else null end,
         last_error = left(p_note, 300)
   where o.id = p_id and o.status = 'queued';
end;
$$;

-- ---------------------------------------------------------------- ยกเลิกรับอีเมลแนะนำ (ต้องรู้ token)
create or replace function public.email_pref_status(p_token uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (ep.opted_out_at is not null) from public.member_email_prefs ep where ep.token = p_token;
$$;

create or replace function public.email_pref_set(p_token uuid, p_opt_out boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_found boolean;
begin
  update public.member_email_prefs ep
     set opted_out_at = case when p_opt_out then coalesce(ep.opted_out_at, now()) else null end
   where ep.token = p_token;
  v_found := found;
  return v_found;
end;
$$;

-- ---------------------------------------------------------------- เปิด/ปิดสวิตช์ + preview + คิว (owner เท่านั้น)
create or replace function public.owner_lifecycle_emails_status()
returns table (enabled boolean, started_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'Owner access required' using errcode = '42501'; end if;
  return query select
    coalesce((select c.value = 'true' from public.app_runtime_config c where c.key = 'lifecycle_emails_enabled'), false),
    (select nullif(c.value, '')::timestamptz from public.app_runtime_config c where c.key = 'lifecycle_emails_started_at');
end;
$$;

create or replace function public.owner_set_lifecycle_emails(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'Owner access required' using errcode = '42501'; end if;
  insert into public.app_runtime_config (key, value, updated_at)
    values ('lifecycle_emails_enabled', case when p_enabled then 'true' else 'false' end, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  if p_enabled then
    insert into public.app_runtime_config (key, value) values ('lifecycle_emails_started_at', now()::text)
    on conflict (key) do nothing;
  end if;
end;
$$;

create or replace function public.owner_lifecycle_email_preview()
returns table (kind text, full_name text, email_masked text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'Owner access required' using errcode = '42501'; end if;
  return query
    select c.kind, c.full_name, public.mask_email(c.email)
      from public.lifecycle_email_candidates(now()) c
     order by c.kind, c.full_name nulls last;
end;
$$;

create or replace function public.owner_member_email_queue()
returns table (kind text, status text, is_test boolean, email_masked text, created_at timestamptz, sent_at timestamptz, attempts smallint, reason text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'Owner access required' using errcode = '42501'; end if;
  return query
    select o.kind, o.status, o.is_test, public.mask_email(o.to_email), o.created_at, o.sent_at, o.attempts,
           case
             when o.last_error is not null then o.last_error
             when o.status = 'queued' and o.category = 'lifecycle' and not o.is_test
                  and coalesce((select c.value = 'true' from public.app_runtime_config c where c.key = 'lifecycle_emails_enabled'), false) = false
               then 'สวิตช์อีเมลอัตโนมัติปิดอยู่'
             when o.status = 'queued' and o.next_attempt_at > now() then 'รอลองใหม่'
             when o.status = 'queued' and o.category = 'lifecycle' and not o.is_test
                  and (extract(hour from (now() at time zone 'Asia/Bangkok')) < 8 or extract(hour from (now() at time zone 'Asia/Bangkok')) >= 21)
               then 'รอช่วง 08:00–20:59'
             when o.status = 'queued' then 'รอรอบส่งถัดไป'
             else null end
      from public.member_email_outbox o
     order by o.created_at desc
     limit 50;
end;
$$;

-- ---------------------------------------------------------------- อีเมลทำรายการ: คำขออนุมัติ → เข้าคิวทันที
create or replace function public.enqueue_request_approved_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_email text;
begin
  begin
    select pr.email into v_email from public.profiles pr where pr.id = new.user_id;
    if v_email is not null and btrim(v_email) <> '' then
      insert into public.member_email_outbox (kind, category, user_id, to_email, payload, dedupe_key)
      values ('request_approved', 'transactional', new.user_id, v_email,
              jsonb_build_object('request_id', new.id), 'request_approved:' || new.id)
      on conflict (dedupe_key) do nothing;
    end if;
  exception when others then
    raise warning 'enqueue_request_approved_email skipped: %', sqlerrm; -- ไม่ให้การอนุมัติล้มเพราะอีเมล
  end;
  return new;
end;
$$;

drop trigger if exists trg_member_email_request_approved on public.upgrade_requests;
create trigger trg_member_email_request_approved
  after update of status on public.upgrade_requests
  for each row
  when (old.status is distinct from 'approved' and new.status = 'approved')
  execute function public.enqueue_request_approved_email();

-- แถวทำรายการใหม่ → เรียก member-emails ทันที (หลัง commit · กลืน error · ฟังก์ชันอ่านคิวเอง ไม่เชื่อ body)
create or replace function public.member_email_kick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_base text;
begin
  begin
    select c.value into v_base from public.app_runtime_config c
     where c.key = 'functions_base_url' and c.value ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1$';
    if v_base is not null then
      perform net.http_post(
        url := v_base || '/member-emails',
        body := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000);
    end if;
  exception when others then
    raise warning 'member_email_kick skipped: %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists trg_member_email_kick on public.member_email_outbox;
create trigger trg_member_email_kick
  after insert on public.member_email_outbox
  for each row
  when (new.category = 'transactional' and not new.is_test)
  execute function public.member_email_kick();

-- ---------------------------------------------------------------- สิทธิ์เรียก
revoke all on function public.member_plan_label(text) from public, anon;
revoke all on function public.mask_email(text) from public, anon;
revoke all on function public.lifecycle_email_conditions(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.lifecycle_email_candidates(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.lifecycle_email_still_due(text, timestamptz) from public, anon, authenticated;
revoke all on function public.enqueue_lifecycle_emails(timestamptz) from public, anon, authenticated;
revoke all on function public.claim_member_emails(integer, integer, timestamptz) from public, anon, authenticated;
revoke all on function public.finish_member_email(uuid, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.enqueue_request_approved_email() from public, anon, authenticated;
revoke all on function public.member_email_kick() from public, anon, authenticated;
revoke all on function public.email_pref_status(uuid) from public;
revoke all on function public.email_pref_set(uuid, boolean) from public;
revoke all on function public.owner_lifecycle_emails_status() from public, anon;
revoke all on function public.owner_set_lifecycle_emails(boolean) from public, anon;
revoke all on function public.owner_lifecycle_email_preview() from public, anon;
revoke all on function public.owner_member_email_queue() from public, anon;
grant execute on function public.member_plan_label(text) to authenticated, service_role;
grant execute on function public.mask_email(text) to authenticated, service_role;
grant execute on function public.lifecycle_email_conditions(timestamptz, timestamptz) to service_role;
grant execute on function public.lifecycle_email_candidates(timestamptz, timestamptz) to service_role;
grant execute on function public.lifecycle_email_still_due(text, timestamptz) to service_role;
grant execute on function public.enqueue_lifecycle_emails(timestamptz) to service_role;
grant execute on function public.claim_member_emails(integer, integer, timestamptz) to service_role;
grant execute on function public.finish_member_email(uuid, text, text, timestamptz) to service_role;
grant execute on function public.email_pref_status(uuid) to anon, authenticated, service_role;
grant execute on function public.email_pref_set(uuid, boolean) to anon, authenticated, service_role;
grant execute on function public.owner_lifecycle_emails_status() to authenticated;
grant execute on function public.owner_set_lifecycle_emails(boolean) to authenticated;
grant execute on function public.owner_lifecycle_email_preview() to authenticated;
grant execute on function public.owner_member_email_queue() to authenticated;

-- ---------------------------------------------------------------- cron: ทุกชั่วโมงนาทีที่ 37 (เฉพาะฐานที่ตั้ง functions_base_url)
do $$
begin
  if exists (select 1 from cron.job where jobname = 'member-emails-hourly') then
    perform cron.unschedule('member-emails-hourly');
  end if;
end;
$$;

select cron.schedule(
  'member-emails-hourly',
  '37 * * * *',
  $$select net.http_post(
      url := c.value || '/member-emails',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    )
    from public.app_runtime_config c
    where c.key = 'functions_base_url' and c.value ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1$';$$
);
