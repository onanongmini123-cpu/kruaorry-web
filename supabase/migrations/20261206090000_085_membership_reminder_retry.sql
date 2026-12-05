-- 085_membership_reminder_retry
-- แก้: 081 บันทึกแถว "เตือนแล้ว" ก่อนส่ง ถ้า LINE/อีเมลล้มเหลว แถวยังอยู่ → ไม่มีการลองใหม่อีกเลย
-- ใหม่: บันทึกแยกต่อช่องทางหลังผู้ให้บริการรับคำขอ + lease กันรันพร้อมกัน + จำกัดจำนวนครั้ง
-- ใช้กับ Edge Function membership-reminders (logic.ts) · ไม่แตะสิทธิ์/ข้อมูลสมาชิก
-- ⚠️ ยังไม่ apply (ต้องรอครูอนุญาต) · ต้อง deploy Edge Function ใหม่หลัง apply เท่านั้น
-- rollback: supabase/rollbacks/20261206090000_085_membership_reminder_retry.rollback.sql
-- verify:   supabase/verification/085_membership_reminder_retry.sql

alter table public.membership_reminders_sent
  add column if not exists line_sent_at timestamptz,
  add column if not exists email_sent_at timestamptz,
  add column if not exists attempts smallint not null default 0,
  add column if not exists claimed_until timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists last_attempt_at timestamptz,
  add column if not exists last_error text;

-- แถวเดิม (ถ้ามี): ช่องทางที่ 081 บันทึกว่าสำเร็จ ถือว่าส่งแล้ว · แถวที่มีช่องทางสำเร็จอย่างน้อย 1 ถือว่าจบแล้ว
-- (081 ไม่รู้ว่าช่องทางอื่นถูกพยายามส่งหรือไม่ จึงไม่ส่งซ้ำแถวที่เคยสำเร็จบางส่วน) · แถวที่ล้มเหลวทั้งหมดจะได้ลองใหม่
update public.membership_reminders_sent
set line_sent_at = case when via_line then coalesce(line_sent_at, sent_at) else line_sent_at end,
    email_sent_at = case when via_email then coalesce(email_sent_at, sent_at) else email_sent_at end,
    attempts = greatest(attempts, 1),
    completed_at = case when (via_line or via_email) then coalesce(completed_at, sent_at) else completed_at end
where completed_at is null;

comment on table public.membership_reminders_sent is
  'การเตือนก่อนหมดอายุ (081, 085) · 1 แถวต่อ (subscription, เกณฑ์, รอบ) · *_sent_at = ผู้ให้บริการรับคำขอแล้ว · claimed_until = lease ของรอบที่กำลังส่ง · เขียนผ่าน RPC ของ Edge Function membership-reminders เท่านั้น';

-- จอง lease: คืนสถานะช่องทางถ้าได้ lease · คืนว่างถ้ารอบอื่นถือ lease อยู่ / จบแล้ว / ครบจำนวนครั้ง
create or replace function public.claim_membership_reminder(
  p_subscription_id uuid,
  p_threshold_days smallint,
  p_period_end timestamptz,
  p_lease_seconds integer default 300,
  p_max_attempts integer default 3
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

  insert into public.membership_reminders_sent (subscription_id, threshold_days, period_end)
  values (p_subscription_id, p_threshold_days, p_period_end)
  on conflict (subscription_id, threshold_days, period_end) do nothing;

  -- UPDATE ... WHERE ถูกประเมินใหม่หลังล็อกแถว: ถ้าสองรอบมาพร้อมกัน รอบที่สองจะเห็น claimed_until ใหม่แล้วไม่ได้ lease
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
  returning r.line_sent_at, r.email_sent_at, r.attempts;
end;
$$;

-- บันทึกว่าช่องทางนี้ผู้ให้บริการรับคำขอแล้ว (ไม่ลบค่าเดิม)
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

-- ปล่อย lease · completed = ส่งครบทุกช่องทางที่ติดต่อได้แล้ว
create or replace function public.finish_membership_reminder(
  p_subscription_id uuid,
  p_threshold_days smallint,
  p_period_end timestamptz,
  p_completed boolean,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.membership_reminders_sent r
  set claimed_until = null,
      completed_at = case when p_completed then coalesce(r.completed_at, now()) else r.completed_at end,
      last_error = case when p_completed then null else left(p_error, 200) end
  where r.subscription_id = p_subscription_id
    and r.threshold_days = p_threshold_days
    and r.period_end = p_period_end;
end;
$$;

revoke all on function public.claim_membership_reminder(uuid, smallint, timestamptz, integer, integer) from public, anon, authenticated;
revoke all on function public.mark_membership_reminder_sent(uuid, smallint, timestamptz, text) from public, anon, authenticated;
revoke all on function public.finish_membership_reminder(uuid, smallint, timestamptz, boolean, text) from public, anon, authenticated;
grant execute on function public.claim_membership_reminder(uuid, smallint, timestamptz, integer, integer) to service_role;
grant execute on function public.mark_membership_reminder_sent(uuid, smallint, timestamptz, text) to service_role;
grant execute on function public.finish_membership_reminder(uuid, smallint, timestamptz, boolean, text) to service_role;
