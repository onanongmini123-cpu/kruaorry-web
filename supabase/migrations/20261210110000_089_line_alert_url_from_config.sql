-- 089_line_alert_url_from_config
-- ตัวแจ้งเตือน LINE (078/079) อ่านที่อยู่ Edge Function จาก public.app_runtime_config (085)
-- แทนการฝัง URL ของ production ไว้ในโค้ด (Codex ตรวจพบ 6 ธ.ค. 2569)
-- ผล: ฐานทดลอง/สำเนาที่ไม่มีแถว functions_base_url จะไม่ส่ง LINE ไปหาครูอีก
-- ระบบจริงมีแถวนี้อยู่แล้ว (ตั้งตอนติดตั้ง 085) → แจ้งเตือนทำงานเหมือนเดิม
-- เปลี่ยนแค่ฟังก์ชันเดียว ไม่แตะ trigger ไม่แตะข้อมูล
-- rollback: supabase/rollbacks/20261210110000_089_line_alert_url_from_config.rollback.sql (คืน URL แบบฝังของ 078)

create or replace function public.line_owner_alert_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event text := tg_argv[0];
  v_base text;
begin
  begin
    select c.value into v_base
      from public.app_runtime_config c
     where c.key = 'functions_base_url'
       and c.value ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1$';
    if v_base is null then
      return new; -- ฐานนี้ไม่ได้ตั้งค่า = ไม่ส่ง (ไม่ใช่ error)
    end if;
    perform net.http_post(
      url := v_base || '/line-owner-alert',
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
