-- Rollback 085_membership_reminder_retry
-- Order: 1) deploy the previous (081) membership-reminders Edge Function, 2) run this file.
--   (The 085 function only calls RPCs; once they are dropped it sends nothing, so it can never double-send.)
-- Keeps every row that recorded a delivery (via_line / via_email) so history is not lost.
-- Removes rows where NO channel was ever sent (085 "unreachable" notes and failed attempts):
--   the 081 sender treats any existing row as "already reminded" and would never retry them.
--   (Codex review 6 Dec 2569.) Count them first if you want a record:
--   select count(*) from public.membership_reminders_sent
--     where line_sent_at is null and email_sent_at is null and not via_line and not via_email;
-- Restores the 081/084 cron jobs exactly (production URL hard-coded as before — run on production only).
do $$
begin
  if exists (select 1 from cron.job where jobname = 'membership-reminders-hourly') then
    perform cron.unschedule('membership-reminders-hourly');
  end if;
  if exists (select 1 from cron.job where jobname = 'owner-daily-summary') then
    perform cron.unschedule('owner-daily-summary');
  end if;
end;
$$;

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

select cron.schedule(
  'owner-daily-summary',
  '0 14 * * *',
  $$select net.http_post(
      url := 'https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1/owner-daily-summary',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    );$$
);

delete from public.membership_reminders_sent
where line_sent_at is null and email_sent_at is null and not via_line and not via_email;

drop function if exists public.note_membership_reminder_unreachable(uuid, smallint, timestamptz, text);
drop function if exists public.finish_membership_reminder(uuid, smallint, timestamptz, boolean, text, integer);
drop function if exists public.mark_membership_reminder_sent(uuid, smallint, timestamptz, text);
drop function if exists public.claim_membership_reminder(uuid, smallint, timestamptz, integer, integer);
drop table if exists public.app_runtime_config;
drop index if exists public.membership_reminders_sent_open_idx;

alter table public.membership_reminders_sent
  drop column if exists created_via,
  drop column if exists noted_at,
  drop column if exists last_error,
  drop column if exists next_attempt_at,
  drop column if exists last_attempt_at,
  drop column if exists completed_at,
  drop column if exists claimed_until,
  drop column if exists attempts,
  drop column if exists email_sent_at,
  drop column if exists line_sent_at;

comment on table public.membership_reminders_sent is
  'บันทึกการเตือนก่อนหมดอายุ (081) กันส่งซ้ำ · เขียนโดย Edge Function membership-reminders เท่านั้น';
