-- 095 verification (read-only) · ก่อน apply: false ทุกแถว · หลัง apply: true ทุกแถว
select 'table_closed_to_browser_roles' as check_name,
  to_regclass('public.membership_grants') is not null
  and not has_table_privilege('anon', 'public.membership_grants', 'select')
  and not has_table_privilege('authenticated', 'public.membership_grants', 'select')
  and not has_table_privilege('authenticated', 'public.membership_grants', 'insert') as ok
union all
select 'owner_rpcs_authenticated_only',
  to_regprocedure('public.owner_apply_membership_grants(text[],text,text,date,integer,boolean)') is not null
  and has_function_privilege('authenticated', 'public.owner_apply_membership_grants(text[],text,text,date,integer,boolean)', 'execute')
  and not has_function_privilege('anon', 'public.owner_apply_membership_grants(text[],text,text,date,integer,boolean)', 'execute')
  and not has_function_privilege('anon', 'public.owner_preview_membership_grants(text[],text,text,date,integer,boolean)', 'execute')
  and not has_function_privilege('anon', 'public.owner_membership_grant_history()', 'execute')
union all
select 'core_not_callable_by_browser',
  to_regprocedure('public.membership_grants_run(text[],text,text,date,integer,boolean,boolean)') is not null
  and not has_function_privilege('authenticated', 'public.membership_grants_run(text[],text,text,date,integer,boolean,boolean)', 'execute')
  and not has_function_privilege('anon', 'public.membership_grants_run(text[],text,text,date,integer,boolean,boolean)', 'execute')
union all
select 'batch_email_unique_index',
  exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'membership_grants_batch_email_uidx');
