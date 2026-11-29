-- READ-ONLY verification for migration 068. After applying 068 every row must return ok = true.
-- After a ROLLBACK of 068 every row returns ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'admin_unconfirmed_member_ids exists, SECURITY DEFINER, empty search_path' as check_name,
    coalesce((select p.prosecdef
        and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
      from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure('public.admin_unconfirmed_member_ids()')), false) as ok

  union all
  select 2, 'checks public.is_admin() before reading auth.users',
    coalesce((select p.prosrc ilike '%public.is_admin()%' and p.prosrc ilike '%42501%'
      from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure('public.admin_unconfirmed_member_ids()')), false)

  union all
  select 3, 'authenticated may execute, anon may not',
    coalesce((select pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure('public.admin_unconfirmed_member_ids()')), false)

  union all
  select 4, 'returns only user_id and signed_up_at (no e-mail or token)',
    coalesce((select pg_catalog.pg_get_function_result(p.oid) = 'TABLE(user_id uuid, signed_up_at timestamp with time zone)'
      from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure('public.admin_unconfirmed_member_ids()')), false)

) checks
order by sort;
