-- READ-ONLY verification for migration 070. After applying 070 every row must return ok = true.
-- After a ROLLBACK of 070 every row returns ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'live_quiz_sets.share_code exists with format check and unique index' as check_name,
    coalesce((
      select exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'live_quiz_sets' and column_name = 'share_code')
        and exists (select 1 from pg_catalog.pg_constraint
                    where conrelid = c.oid and conname = 'live_quiz_sets_share_code_format')
        and exists (select 1 from pg_catalog.pg_indexes
                    where schemaname = 'public' and indexname = 'live_quiz_sets_share_code_key')
      from pg_catalog.pg_class c where c.oid = pg_catalog.to_regclass('public.live_quiz_sets')
    ), false) as ok

  union all
  select 2, 'live_quiz_share_set: security definer, fixed search_path, members only (not anon)',
    coalesce((
      select p.prosecdef
        and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
        and pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.live_quiz_share_set(uuid, boolean)')
    ), false)

  union all
  select 3, 'live_quiz_shared_set: security definer, fixed search_path, anon may call',
    coalesce((
      select p.prosecdef
        and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
        and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.live_quiz_shared_set(text)')
    ), false)

  union all
  select 4, 'live_quiz_sets still has RLS on and anon still cannot read the table',
    coalesce((
      select c.relrowsecurity and not pg_catalog.has_table_privilege('anon', c.oid, 'SELECT')
        and exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'live_quiz_sets' and column_name = 'share_code')
      from pg_catalog.pg_class c where c.oid = pg_catalog.to_regclass('public.live_quiz_sets')
    ), false)
) checks
order by sort;
