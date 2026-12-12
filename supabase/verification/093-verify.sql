-- 093 verification (read-only) · ก่อน apply: false ทุกแถว · หลัง apply: true ทุกแถว
select 'bucket_private_5mb' as check_name,
  coalesce((select not b.public and b.file_size_limit = 5242880
              and b.allowed_mime_types @> array['image/jpeg','image/png','image/webp']
              from storage.buckets b where b.id = 'membership-slips'), false) as ok
union all
select 'member_insert_policy_only',
  (select count(*) = 1 from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects'
     and p.policyname = 'membership_slips_member_insert' and p.cmd = 'INSERT')
  and not exists (select 1 from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects'
     and p.policyname like 'membership_slips_%' and p.cmd in ('UPDATE','DELETE','ALL'))
union all
select 'admin_select_policy',
  (select count(*) = 1 from pg_policies p where p.schemaname = 'storage' and p.tablename = 'objects'
     and p.policyname = 'membership_slips_admin_select' and p.cmd = 'SELECT')
union all
select 'table_closed_to_browser_roles',
  to_regclass('public.membership_web_slips') is not null
  and not has_table_privilege('anon', 'public.membership_web_slips', 'select')
  and not has_table_privilege('authenticated', 'public.membership_web_slips', 'select')
  and not has_table_privilege('authenticated', 'public.membership_web_slips', 'insert')
union all
select 'rpcs_exist_and_scoped',
  to_regprocedure('public.submit_membership_web_slip(uuid,text)') is not null
  and has_function_privilege('authenticated', 'public.submit_membership_web_slip(uuid,text)', 'execute')
  and not has_function_privilege('anon', 'public.submit_membership_web_slip(uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.membership_slip_cleanup_candidates(integer)', 'execute')
  and has_function_privilege('service_role', 'public.membership_slip_cleanup_candidates(integer)', 'execute')
union all
select 'alert_trigger',
  exists (select 1 from pg_trigger t where t.tgrelid = to_regclass('public.membership_web_slips') and t.tgname = 'trg_line_alert_web_slip' and not t.tgisinternal);
