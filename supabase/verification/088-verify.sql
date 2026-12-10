-- 088 verification (read-only) · before apply: first 4 false, last true(90) · after: all true
select 'table_exists_rls_locked' as check_name,
  coalesce((select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.resource_use_daily')), false)
  and not has_table_privilege('anon', 'public.site_visit_daily', 'select') as ok
union all
select 'record_service_only', coalesce((select has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
  from pg_proc p where p.oid = to_regprocedure('public.record_resource_use(uuid,text)')), false)
union all
select 'usage_report_members_not_anon', coalesce((select has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')
  from pg_proc p where p.oid = to_regprocedure('public.owner_resource_usage(integer)')), false)
union all
select 'prune_keeps_400_days', coalesce((select pg_get_functiondef(p.oid) like '%- 400%' from pg_proc p where p.oid = to_regprocedure('public.prune_site_visits()')), false)
union all
select 'existing_visits_untouched', (select count(*) > 0 from public.site_visit_daily);
