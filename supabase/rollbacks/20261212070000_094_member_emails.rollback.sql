-- rollback 094: ถอดระบบอีเมลถึงสมาชิก
-- คำเตือน: คิวอีเมล (member_email_outbox) และการตั้งค่ายกเลิกรับ (member_email_prefs) ถูกลบ
-- ต้องปิด/ลบฟังก์ชัน member-emails ใน Edge Functions ด้วย (ไม่งั้นมันเรียก RPC ที่ไม่มีแล้ว ซึ่งปลอดภัย: ไม่ส่งอะไร)
-- ไม่แตะ subscription / คำขอ / membership_reminders_sent
do $$
begin
  if exists (select 1 from cron.job where jobname = 'member-emails-hourly') then
    perform cron.unschedule('member-emails-hourly');
  end if;
end;
$$;
drop trigger if exists trg_member_email_kick on public.member_email_outbox;
drop trigger if exists trg_member_email_request_approved on public.upgrade_requests;
drop function if exists public.member_email_kick();
drop function if exists public.enqueue_request_approved_email();
drop function if exists public.owner_member_email_queue();
drop function if exists public.owner_lifecycle_email_preview();
drop function if exists public.owner_set_lifecycle_emails(boolean);
drop function if exists public.owner_lifecycle_emails_status();
drop function if exists public.email_pref_set(uuid, boolean);
drop function if exists public.email_pref_status(uuid);
drop function if exists public.finish_member_email(uuid, text, text, timestamptz);
drop function if exists public.claim_member_emails(integer, integer, timestamptz);
drop function if exists public.enqueue_lifecycle_emails(timestamptz);
drop function if exists public.lifecycle_email_still_due(text, timestamptz);
drop function if exists public.lifecycle_email_candidates(timestamptz, timestamptz);
drop function if exists public.lifecycle_email_conditions(timestamptz, timestamptz);
drop function if exists public.mask_email(text);
drop function if exists public.member_plan_label(text);
drop table if exists public.member_email_outbox;
drop table if exists public.member_email_prefs;
delete from public.app_runtime_config where key in ('lifecycle_emails_enabled', 'lifecycle_emails_started_at');
