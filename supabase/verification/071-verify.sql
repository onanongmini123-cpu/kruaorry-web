-- READ-ONLY verification for migration 071. After applying 071 every row must return ok = true.
-- After a ROLLBACK of 071 every row returns ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'copy capability: on for every paid plan, off for free' as check_name,
    coalesce((
      select bool_and(pf.enabled = (pf.plan_id <> 'free')) and count(*) = (select count(*) from public.plans)
      from public.plan_features pf where pf.feature_id = 'live_quiz.copy_shared'
    ), false) as ok

  union all
  select 2, 'live_quiz_sets has subject and grade with checks',
    coalesce((
      select count(*) = 2 from information_schema.columns
      where table_schema = 'public' and table_name = 'live_quiz_sets' and column_name in ('subject', 'grade')
    ), false)
    and exists (select 1 from pg_catalog.pg_constraint where conname = 'live_quiz_sets_subject_ok')
    and exists (select 1 from pg_catalog.pg_constraint where conname = 'live_quiz_sets_grade_ok')

  union all
  select 3, 'library tables exist with RLS on and no direct access for anon or members',
    coalesce((
      select count(*) = 4
        and bool_and(c.relrowsecurity)
        and bool_and(not pg_catalog.has_table_privilege('anon', c.oid, 'SELECT'))
        and bool_and(not pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT'))
        and bool_and(not pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT'))
      from pg_catalog.pg_class c
      where c.oid in (
        pg_catalog.to_regclass('public.live_quiz_library'),
        pg_catalog.to_regclass('public.live_quiz_library_plays'),
        pg_catalog.to_regclass('public.live_quiz_library_likes'),
        pg_catalog.to_regclass('public.live_quiz_library_reports')
      )
    ), false)

  union all
  select 4, 'every library function is security definer with an empty search_path',
    coalesce((
      select count(*) = 16
        and bool_and(p.prosecdef)
        and bool_and(exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""'))
      from pg_catalog.pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and (p.proname like 'live_quiz_library\_%' or p.proname = 'live_quiz_copy')
    ), false)

  union all
  select 5, 'anyone may list, open and count plays; members-only functions are closed to anon',
    coalesce((
      select pg_catalog.has_function_privilege('anon', 'public.live_quiz_library_list(text, text, text, text, integer, integer)', 'EXECUTE')
        and pg_catalog.has_function_privilege('anon', 'public.live_quiz_library_get(text)', 'EXECUTE')
        and pg_catalog.has_function_privilege('anon', 'public.live_quiz_library_play(text)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_library_submit(uuid, text, text, text)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_copy(text, text)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_library_like(text, boolean)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_library_review(uuid, boolean, text, text)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_library_queue()', 'EXECUTE')
      where pg_catalog.to_regprocedure('public.live_quiz_library_list(text, text, text, text, integer, integer)') is not null
        and pg_catalog.to_regprocedure('public.live_quiz_library_review(uuid, boolean, text, text)') is not null
        and pg_catalog.to_regprocedure('public.live_quiz_copy(text, text)') is not null
    ), false)
) checks
order by sort;
