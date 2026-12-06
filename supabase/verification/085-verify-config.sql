-- READ-ONLY, run AFTER 085 is applied. Shows where this database's cron will send requests.
-- Production: ok = true and detail = https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1
-- Staging / preview: ok = true and detail = 'not set' (cron then calls nothing), or that database's own URL.
select 'functions_base_url is unset or a supabase functions URL' as check_name,
  coalesce(bool_and(value ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1$'), true) as ok,
  coalesce(max(value), 'not set') as detail
from public.app_runtime_config
where key = 'functions_base_url';
