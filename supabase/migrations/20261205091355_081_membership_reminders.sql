-- 081_membership_reminders
-- เตือนสมาชิกก่อนหมดอายุ วันละครั้ง 09:00 น. (เวลาไทย) ผ่าน Edge Function membership-reminders
-- สิทธิ์หมดอายุเองอยู่แล้ว (membership_plan_for_user เช็ก current_period_end) — migration นี้ไม่แตะสิทธิ์/ข้อมูลเดิม
-- rollback:
--   select cron.unschedule('membership-reminders-daily');
--   drop table if exists public.membership_reminders_sent;

create extension if not exists pg_cron;

create table if not exists public.membership_reminders_sent (
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  threshold_days smallint not null check (threshold_days between 1 and 30),
  period_end timestamptz not null,
  sent_at timestamptz not null default now(),
  via_line boolean not null default false,
  via_email boolean not null default false,
  primary key (subscription_id, threshold_days, period_end)
);
comment on table public.membership_reminders_sent is
  'บันทึกการเตือนก่อนหมดอายุ (081) กันส่งซ้ำ · เขียนโดย Edge Function membership-reminders เท่านั้น';
alter table public.membership_reminders_sent enable row level security;
revoke all on table public.membership_reminders_sent from anon, authenticated;

-- 02:00 UTC = 09:00 น. เวลาไทย
select cron.schedule(
  'membership-reminders-daily',
  '0 2 * * *',
  $$select net.http_post(
      url := 'https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1/membership-reminders',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    );$$
);
