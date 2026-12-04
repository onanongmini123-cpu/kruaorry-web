-- READ-ONLY verification for migration 073. After applying 073 every row must return ok = true.
-- After a ROLLBACK of 073 every row returns ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'homework capabilities: open 1 on free / unlimited on paid; 40 / 200 students' as check_name,
    coalesce((
      select bool_and(case when pf.plan_id = 'free' then pf.limit_value = 1 else pf.limit_value is null end)
        and count(*) = (select count(*) from public.plans)
      from public.plan_features pf where pf.feature_id = 'live_quiz.homework_active' and pf.enabled
    ), false)
    and coalesce((
      select bool_and(pf.limit_value = case when pf.plan_id = 'free' then 40 else 200 end)
        and count(*) = (select count(*) from public.plans)
      from public.plan_features pf where pf.feature_id = 'live_quiz.homework_students' and pf.enabled
    ), false) as ok

  union all
  select 2, 'homework tables exist with RLS on and no direct access for anon or members',
    coalesce((
      select count(*) = 2
        and bool_and(c.relrowsecurity)
        and bool_and(not pg_catalog.has_table_privilege('anon', c.oid, 'SELECT'))
        and bool_and(not pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT'))
        and bool_and(not pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT'))
      from pg_catalog.pg_class c
      where c.oid in (pg_catalog.to_regclass('public.live_quiz_homework'), pg_catalog.to_regclass('public.live_quiz_homework_attempts'))
    ), false)

  union all
  select 3, 'every homework function that touches data is security definer with an empty search_path',
    coalesce((
      select count(*) = 10
        and bool_and(p.prosecdef)
        and bool_and(exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""'))
      from pg_catalog.pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.proname like 'live_quiz_homework\_%' and p.proname <> 'live_quiz_homework_due_ok'
    ), false)

  union all
  select 4, 'students (anon) may only open and send; teacher functions are closed to anon',
    coalesce((
      select pg_catalog.has_function_privilege('anon', 'public.live_quiz_homework_open(text)', 'EXECUTE')
        and pg_catalog.has_function_privilege('anon', 'public.live_quiz_homework_submit(text, text, integer, jsonb, jsonb)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_homework_create(uuid, text, text, timestamptz, boolean, boolean, boolean)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_homework_results(text)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_homework_mine()', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_homework_update(text, timestamptz, boolean)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_homework_delete(text)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_homework_remove_attempt(uuid)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('authenticated', 'public.live_quiz_homework_limits()', 'EXECUTE')
      where pg_catalog.to_regprocedure('public.live_quiz_homework_submit(text, text, integer, jsonb, jsonb)') is not null
        and pg_catalog.to_regprocedure('public.live_quiz_homework_create(uuid, text, text, timestamptz, boolean, boolean, boolean)') is not null
    ), false)
) checks
order by sort;
