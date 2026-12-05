-- 085_membership_reminder_retry
-- แก้: 081 บันทึกแถว "เตือนแล้ว" ก่อนส่ง ถ้า LINE/อีเมลล้มเหลว แถวยังอยู่ → ไม่มีการลองใหม่อีกเลย
--      และรันวันละครั้ง 09:00 → ส่งครั้งแรกพลาดแล้วมักหมดสิทธิ์ก่อนได้ลองใหม่
-- ใหม่:
--   * บันทึกแยกต่อช่องทาง หลังผู้ให้บริการรับคำขอเท่านั้น (line_sent_at / email_sent_at)
--   * lease กันรันพร้อมกัน · ลองใหม่ตามเวลา next_attempt_at · จำกัด attempts
--   * ติดต่อไม่ได้ (ไม่มีอีเมล / ไม่ผูก LINE / ยังไม่ตั้งค่าผู้ให้บริการ) → บันทึกเหตุผล ไม่นับว่าส่งแล้ว ไม่กินจำนวนครั้ง
--   * cron ทุกชั่วโมง (นาทีที่ 7) แต่ตัวส่งส่งหาลูกค้าเฉพาะ 08:00–20:59 น. และข้ามงานที่ยังไม่ถึงเวลา
--   * cron อ่าน URL ฟังก์ชันจาก public.app_runtime_config ของฐานนั้นเอง → staging ที่ไม่ได้ตั้งค่าจะไม่เรียก production
--   * แถวที่ตัวส่งเก่า (081) เขียน: via_line/via_email = ส่งแล้ว · แถว 081 อายุไม่ถึง 15 นาทีที่ยังไม่มีผล = อาจกำลังส่งอยู่ ห้ามแตะ
-- ลำดับขึ้นจริง: deploy ตัวส่งใหม่ (ไม่ส่งอะไรจนกว่า RPC จะมี) → apply 085 → ตั้ง functions_base_url ของฐานนั้น
-- rollback: supabase/rollbacks/20261206090000_085_membership_reminder_retry.rollback.sql
-- verify:   supabase/verification/085-verify.sql

alter table public.membership_reminders_sent
  add column if not exists line_sent_at timestamptz,
  add column if not exists email_sent_at timestamptz,
  add column if not exists attempts smallint not null default 0,
  add column if not exists claimed_until timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists last_attempt_at timestamptz,
  add column if not exists next_attempt_at timestamptz,
  add column if not exists last_error text,
  add column if not exists noted_at timestamptz,
  add column if not exists created_via text not null default 'v081';

-- แถวเดิมจาก 081 (ระบบจริงมี 0 แถวตอนเขียน): ช่องทางที่สำเร็จ = ส่งแล้ว · สำเร็จอย่างน้อย 1 ช่องทาง = จบ
update public.membership_reminders_sent
set line_sent_at = case when via_line then coalesce(line_sent_at, sent_at) else line_sent_at end,
    email_sent_at = case when via_email then coalesce(email_sent_at, sent_at) else email_sent_at end,
    attempts = greatest(attempts, 1),
    completed_at = case when (via_line or via_email) then coalesce(completed_at, sent_at) else completed_at end
where created_via = 'v081' and completed_at is null and sent_at < now() - interval '15 minutes';

create index if not exists membership_reminders_sent_open_idx
  on public.membership_reminders_sent (next_attempt_at)
  where completed_at is null;

comment on table public.membership_reminders_sent is
  'การเตือนก่อนหมดอายุ (081, 085) · 1 แถวต่อ (subscription, เกณฑ์, รอบ) · *_sent_at = ผู้ให้บริการรับคำขอแล้ว (ไม่ได้ยืนยันว่าถึงผู้รับ) · last_error = เหตุผลที่ยังไม่ส่ง/ส่งไม่ได้ · เขียนผ่าน RPC ของ Edge Function membership-reminders เท่านั้น';

-- ค่าตั้งของแต่ละฐาน (ไม่ใช่ความลับ) · cron อ่าน functions_base_url จากที่นี่
create table if not exists public.app_runtime_config (
  key text primary key check (key ~ '^[a-z_]{3,40}$'),
  value text not null,
  updated_at timestamptz not null default now()
);
comment on table public.app_runtime_config is
  '085: ค่าตั้งต่อฐานข้อมูล · functions_base_url = https://<ref>.supabase.co/functions/v1 ของฐานนี้เอง · ไม่มีแถว = cron ไม่เรียกฟังก์ชัน (กัน staging เรียก production)';
alter table public.app_runtime_config enable row level security;
revoke all on table public.app_runtime_config from anon, authenticated;

-- จอง lease · คืนสถานะช่องทางถ้าได้ · คืนว่างถ้า: จบแล้ว / ครบครั้ง / ยังไม่ถึงเวลาลองใหม่ / รอบอื่นถือ lease / แถว 081 ที่อาจกำลังส่ง
create or replace function public.claim_membership_reminder(
  p_subscription_id uuid,
  p_threshold_days smallint,
  p_period_end timestamptz,
  p_lease_seconds integer default 300,
  p_max_attempts integer default 4
)
returns table(line_sent_at timestamptz, email_sent_at timestamptz, attempts smallint)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_lease_seconds < 30 or p_lease_seconds > 3600 or p_max_attempts < 1 or p_max_attempts > 10 then
    raise exception 'invalid lease or attempts';
  end if;

  insert into public.membership_reminders_sent (subscription_id, threshold_days, period_end, created_via)
  values (p_subscription_id, p_threshold_days, p_period_end, 'v085')
  on conflict (subscription_id, threshold_days, period_end) do nothing;

  -- UPDATE ... WHERE ถูกประเมินใหม่หลังล็อกแถว: สองรอบพร้อมกัน รอบที่สองจะเห็น claimed_until ใหม่แล้วไม่ได้ lease
  return query
  update public.membership_reminders_sent r
  set claimed_until = now() + make_interval(secs => p_lease_seconds),
      attempts = r.attempts + 1,
      last_attempt_at = now()
  where r.subscription_id = p_subscription_id
    and r.threshold_days = p_threshold_days
    and r.period_end = p_period_end
    and r.completed_at is null
    and r.attempts < p_max_attempts
    and (r.claimed_until is null or r.claimed_until <= now())
    and (r.next_attempt_at is null or r.next_attempt_at <= now())
    and not (r.created_via = 'v081' and r.attempts = 0 and not r.via_line and not r.via_email
             and r.sent_at > now() - interval '15 minutes')
  returning coalesce(r.line_sent_at, case when r.via_line then r.sent_at end),
            coalesce(r.email_sent_at, case when r.via_email then r.sent_at end),
            r.attempts;
end;
$$;

-- ช่องทางนี้ผู้ให้บริการรับคำขอแล้ว (ไม่ลบค่าเดิม)
create or replace function public.mark_membership_reminder_sent(
  p_subscription_id uuid,
  p_threshold_days smallint,
  p_period_end timestamptz,
  p_channel text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_channel not in ('line', 'email') then
    raise exception 'invalid channel';
  end if;
  update public.membership_reminders_sent r
  set line_sent_at = case when p_channel = 'line' then coalesce(r.line_sent_at, now()) else r.line_sent_at end,
      via_line = r.via_line or p_channel = 'line',
      email_sent_at = case when p_channel = 'email' then coalesce(r.email_sent_at, now()) else r.email_sent_at end,
      via_email = r.via_email or p_channel = 'email'
  where r.subscription_id = p_subscription_id
    and r.threshold_days = p_threshold_days
    and r.period_end = p_period_end;
end;
$$;

-- ปล่อย lease · completed = ส่งถึงผู้ให้บริการแล้วอย่างน้อย 1 ช่องทางและไม่มีช่องทางที่ติดต่อได้ค้างอยู่
-- ไม่จบ → ลองใหม่หลัง p_retry_after_seconds · p_note = เหตุผล (ช่องทางที่ล้มเหลว/ติดต่อไม่ได้) ให้ตรวจได้
create or replace function public.finish_membership_reminder(
  p_subscription_id uuid,
  p_threshold_days smallint,
  p_period_end timestamptz,
  p_completed boolean,
  p_note text default null,
  p_retry_after_seconds integer default 3600
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_retry_after_seconds < 300 or p_retry_after_seconds > 86400 then
    raise exception 'invalid retry delay';
  end if;
  update public.membership_reminders_sent r
  set claimed_until = null,
      completed_at = case when p_completed then coalesce(r.completed_at, now()) else r.completed_at end,
      next_attempt_at = case when p_completed then null else now() + make_interval(secs => p_retry_after_seconds) end,
      last_error = left(p_note, 300)
  where r.subscription_id = p_subscription_id
    and r.threshold_days = p_threshold_days
    and r.period_end = p_period_end;
end;
$$;

-- ติดต่อไม่ได้เลย: บันทึกเหตุผล ไม่นับเป็นการส่ง ไม่กินจำนวนครั้ง · เขียนซ้ำไม่เกินทุก 6 ชั่วโมง ยกเว้นเหตุผลเปลี่ยน
create or replace function public.note_membership_reminder_unreachable(
  p_subscription_id uuid,
  p_threshold_days smallint,
  p_period_end timestamptz,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.membership_reminders_sent (subscription_id, threshold_days, period_end, created_via, last_error, noted_at)
  values (p_subscription_id, p_threshold_days, p_period_end, 'v085', left(p_reason, 300), now())
  on conflict (subscription_id, threshold_days, period_end) do update
  set last_error = excluded.last_error, noted_at = now()
  where public.membership_reminders_sent.completed_at is null
    and (public.membership_reminders_sent.last_error is distinct from excluded.last_error
         or public.membership_reminders_sent.noted_at is null
         or public.membership_reminders_sent.noted_at < now() - interval '6 hours');
end;
$$;

revoke all on function public.claim_membership_reminder(uuid, smallint, timestamptz, integer, integer) from public, anon, authenticated;
revoke all on function public.mark_membership_reminder_sent(uuid, smallint, timestamptz, text) from public, anon, authenticated;
revoke all on function public.finish_membership_reminder(uuid, smallint, timestamptz, boolean, text, integer) from public, anon, authenticated;
revoke all on function public.note_membership_reminder_unreachable(uuid, smallint, timestamptz, text) from public, anon, authenticated;
grant execute on function public.claim_membership_reminder(uuid, smallint, timestamptz, integer, integer) to service_role;
grant execute on function public.mark_membership_reminder_sent(uuid, smallint, timestamptz, text) to service_role;
grant execute on function public.finish_membership_reminder(uuid, smallint, timestamptz, boolean, text, integer) to service_role;
grant execute on function public.note_membership_reminder_unreachable(uuid, smallint, timestamptz, text) to service_role;

-- cron: ทุกชั่วโมงนาทีที่ 7 · เรียกเฉพาะเมื่อฐานนี้ตั้ง functions_base_url ไว้ (ไม่มี = ไม่เรียกอะไรเลย)
-- 084 owner-daily-summary ย้ายมาอ่าน URL แบบเดียวกัน (เวลาเดิม 21:00 น.)
do $$
begin
  if exists (select 1 from cron.job where jobname = 'membership-reminders-daily') then
    perform cron.unschedule('membership-reminders-daily');
  end if;
  if exists (select 1 from cron.job where jobname = 'membership-reminders-hourly') then
    perform cron.unschedule('membership-reminders-hourly');
  end if;
  if exists (select 1 from cron.job where jobname = 'owner-daily-summary') then
    perform cron.unschedule('owner-daily-summary');
  end if;
end;
$$;

select cron.schedule(
  'membership-reminders-hourly',
  '7 * * * *',
  $$select net.http_post(
      url := c.value || '/membership-reminders',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    )
    from public.app_runtime_config c
    where c.key = 'functions_base_url' and c.value ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1$';$$
);

select cron.schedule(
  'owner-daily-summary',
  '0 14 * * *',
  $$select net.http_post(
      url := c.value || '/owner-daily-summary',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    )
    from public.app_runtime_config c
    where c.key = 'functions_base_url' and c.value ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1$';$$
);
