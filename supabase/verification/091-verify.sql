-- 091 verification (read-only) · before apply: all false · after apply: all true
select 'schools_table_rls_read_only' as check_name,
  coalesce((select c.relrowsecurity
      and has_table_privilege('anon', c.oid, 'select')
      and not has_table_privilege('authenticated', c.oid, 'insert')
      and not has_table_privilege('authenticated', c.oid, 'update')
    from pg_class c where c.oid = to_regclass('public.schools')), false) as ok
union all
select 'schools_name_search_index', to_regclass('public.schools_name_trgm_idx') is not null
union all
select 'profile_school_columns', (select count(*) = 7 from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles'
    and column_name in ('school_id', 'school_name_custom', 'province', 'teaching_levels', 'job_role', 'school_info_updated_at', 'school_prompt_dismissed_at'))
union all
select 'members_cannot_write_school_columns_directly',
  coalesce((select not has_column_privilege('authenticated', a.attrelid, a.attnum, 'update')
    from pg_attribute a where a.attrelid = 'public.profiles'::regclass and a.attname = 'school_id' and not a.attisdropped), false)
union all
select 'member_rpcs_members_not_anon', coalesce((select bool_and(has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute'))
  from pg_proc p where p.oid in (
    to_regprocedure('public.my_school_info()'),
    to_regprocedure('public.update_my_school_info(uuid,text,text,text[],text)'),
    to_regprocedure('public.clear_my_school_info()'),
    to_regprocedure('public.dismiss_my_school_prompt()'),
    to_regprocedure('public.owner_member_schools()'))
  having count(*) = 5), false)
union all
select 'owner_report_checks_owner', coalesce((select pg_get_functiondef(p.oid) like '%is_owner()%' from pg_proc p where p.oid = to_regprocedure('public.owner_member_schools()')), false);
