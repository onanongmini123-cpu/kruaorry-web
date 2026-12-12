-- 094 verification (read-only) · ก่อน apply: false ทุกแถว · หลัง apply: true ทุกแถว
select 'switch_is_false' as check_name,
  coalesce((select c.value = 'false' from public.app_runtime_config c where c.key = 'lifecycle_emails_enabled'), false) as ok
union all
select 'tables_closed_to_browser_roles',
  to_regclass('public.member_email_outbox') is not null and to_regclass('public.member_email_prefs') is not null
  and not has_table_privilege('anon', 'public.member_email_outbox', 'select')
  and not has_table_privilege('authenticated', 'public.member_email_outbox', 'select')
  and not has_table_privilege('authenticated', 'public.member_email_prefs', 'select')
  and not has_table_privilege('anon', 'public.member_email_prefs', 'select')
union all
select 'test_rows_only_to_owner_check',
  exists (select 1 from pg_constraint where conrelid = to_regclass('public.member_email_outbox') and conname = 'member_email_outbox_test_only_to_owner')
union all
select 'service_only_rpcs',
  to_regprocedure('public.claim_member_emails(integer,integer,timestamptz)') is not null
  and not has_function_privilege('authenticated', 'public.claim_member_emails(integer,integer,timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.enqueue_lifecycle_emails(timestamptz)', 'execute')
  and has_function_privilege('service_role', 'public.enqueue_lifecycle_emails(timestamptz)', 'execute')
union all
select 'owner_rpcs_not_for_anon',
  to_regprocedure('public.owner_set_lifecycle_emails(boolean)') is not null
  and not has_function_privilege('anon', 'public.owner_set_lifecycle_emails(boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.owner_set_lifecycle_emails(boolean)', 'execute')
union all
select 'unsubscribe_rpcs_for_anon',
  to_regprocedure('public.email_pref_set(uuid,boolean)') is not null
  and has_function_privilege('anon', 'public.email_pref_set(uuid,boolean)', 'execute')
union all
select 'approved_trigger_and_kick',
  exists (select 1 from pg_trigger t where t.tgrelid = to_regclass('public.upgrade_requests') and t.tgname = 'trg_member_email_request_approved' and not t.tgisinternal)
  and exists (select 1 from pg_trigger t where t.tgrelid = to_regclass('public.member_email_outbox') and t.tgname = 'trg_member_email_kick' and not t.tgisinternal)
union all
select 'cron_member_emails_hourly',
  exists (select 1 from cron.job j where j.jobname = 'member-emails-hourly' and j.schedule = '37 * * * *');
