-- 087 verification (read-only) · before apply: all false · after apply: all true
select 'tables_exist' as check_name,
  to_regclass('public.line_user_links') is not null and to_regclass('public.line_link_codes') is not null and to_regclass('public.line_optouts') is not null as ok
union all
select 'rls_on', coalesce((select bool_and(c.relrowsecurity) from pg_class c where c.oid in (to_regclass('public.line_user_links'), to_regclass('public.line_link_codes'), to_regclass('public.line_optouts'))), false)
union all
select 'browser_cannot_read_tables', coalesce((select bool_and(not has_table_privilege(r, t, 'select'))
  from unnest(array['anon','authenticated']) r, unnest(array['public.line_user_links','public.line_link_codes','public.line_optouts']) t
  where to_regclass(t) is not null), false) and to_regclass('public.line_user_links') is not null
union all
select 'member_rpc_only_for_members', coalesce((select has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')
  from pg_proc p where p.oid = to_regprocedure('public.my_line_link()')), false)
union all
select 'service_rpcs_service_only', coalesce((select bool_and(has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute'))
  from pg_proc p where p.oid in (to_regprocedure('public.consume_line_link_code(text,text)'), to_regprocedure('public.unlink_line_user(text)'))), false);
