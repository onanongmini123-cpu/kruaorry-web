-- Rollback 085_membership_reminder_retry
-- ⚠️ Deploy the previous membership-reminders Edge Function (081 version, without logic.ts RPC calls)
--    BEFORE running this, otherwise the function calls RPCs that no longer exist and sends nothing.
-- Keeps every row and the 081 columns (via_line / via_email) so history is not lost.
drop function if exists public.finish_membership_reminder(uuid, smallint, timestamptz, boolean, text);
drop function if exists public.mark_membership_reminder_sent(uuid, smallint, timestamptz, text);
drop function if exists public.claim_membership_reminder(uuid, smallint, timestamptz, integer, integer);

alter table public.membership_reminders_sent
  drop column if exists last_error,
  drop column if exists last_attempt_at,
  drop column if exists completed_at,
  drop column if exists claimed_until,
  drop column if exists attempts,
  drop column if exists email_sent_at,
  drop column if exists line_sent_at;

comment on table public.membership_reminders_sent is
  'บันทึกการเตือนก่อนหมดอายุ (081) กันส่งซ้ำ · เขียนโดย Edge Function membership-reminders เท่านั้น';
