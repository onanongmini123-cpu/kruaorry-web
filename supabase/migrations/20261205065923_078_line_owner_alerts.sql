-- 078_line_owner_alerts
-- แจ้งเตือนเจ้าของเว็บทาง LINE เมื่อ: มีคำขอสมัครใหม่ / ลูกค้าแจ้งโอน / มีคนแจ้งปัญหาสื่อ
-- ส่งแค่ {event, id} ไปที่ Edge Function line-owner-alert (async ผ่าน pg_net หลัง commit)
-- ไม่แตะข้อมูลเดิม · ถ้าส่งไม่สำเร็จ การสมัคร/แจ้งโอนยังทำงานปกติ (exception ถูกกลืน)
-- rollback:
--   drop trigger if exists trg_line_alert_new_request on public.upgrade_requests;
--   drop trigger if exists trg_line_alert_payment_reported on public.upgrade_requests;
--   drop trigger if exists trg_line_alert_issue_report on public.resource_issue_reports;
--   drop function if exists public.line_owner_alert_notify();

create extension if not exists pg_net with schema extensions;

create or replace function public.line_owner_alert_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event text := tg_argv[0];
begin
  begin
    perform net.http_post(
      url := 'https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1/line-owner-alert',
      body := jsonb_build_object('event', v_event, 'id', new.id::text),
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'line_owner_alert_notify skipped: %', sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.line_owner_alert_notify() from public, anon, authenticated;

drop trigger if exists trg_line_alert_new_request on public.upgrade_requests;
create trigger trg_line_alert_new_request
  after insert on public.upgrade_requests
  for each row execute function public.line_owner_alert_notify('new_request');

drop trigger if exists trg_line_alert_payment_reported on public.upgrade_requests;
create trigger trg_line_alert_payment_reported
  after update of payment_reported_at on public.upgrade_requests
  for each row
  when (old.payment_reported_at is null and new.payment_reported_at is not null)
  execute function public.line_owner_alert_notify('payment_reported');

drop trigger if exists trg_line_alert_issue_report on public.resource_issue_reports;
create trigger trg_line_alert_issue_report
  after insert on public.resource_issue_reports
  for each row execute function public.line_owner_alert_notify('issue_report');
