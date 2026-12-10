-- rollback 089: คืนฟังก์ชันแบบ 078 (URL production ฝังในโค้ด)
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
