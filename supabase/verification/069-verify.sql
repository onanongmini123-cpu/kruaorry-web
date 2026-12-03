-- READ-ONLY verification for migration 069. After applying 069 every row must return ok = true.
-- After a ROLLBACK of 069 every row returns ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'plan capability live_quiz.max_players: free 10, every other plan 60' as check_name,
    coalesce((
      select bool_and(pf.enabled and pf.limit_value = case when p.id = 'free' then 10 else 60 end)
        and count(pf.plan_id) = count(*)
      from public.plans p
      left join public.plan_features pf on pf.plan_id = p.id and pf.feature_id = 'live_quiz.max_players'
    ), false) as ok

  union all
  select 7, 'plan capability live_quiz.max_sets: free 5, every other plan unlimited',
    coalesce((
      select bool_and(pf.enabled and (case when p.id = 'free' then pf.limit_value = 5 else pf.limit_value is null end))
        and count(pf.plan_id) = count(*)
      from public.plans p
      left join public.plan_features pf on pf.plan_id = p.id and pf.feature_id = 'live_quiz.max_sets'
    ), false)

  union all
  select 2, 'live_quiz_sets has RLS on and four owner-only policies',
    coalesce((
      select c.relrowsecurity
        and (select count(*) from pg_catalog.pg_policies pol
             where pol.schemaname = 'public' and pol.tablename = 'live_quiz_sets'
               and pol.policyname like 'live_quiz_sets_owner_%') = 4
      from pg_catalog.pg_class c where c.oid = pg_catalog.to_regclass('public.live_quiz_sets')
    ), false)

  union all
  select 3, 'live_quiz_sets: anon has no privilege; questions checked by live_quiz_questions_ok',
    coalesce((
      select not pg_catalog.has_table_privilege('anon', c.oid, 'SELECT')
        and not pg_catalog.has_table_privilege('anon', c.oid, 'INSERT')
        and exists (select 1 from pg_catalog.pg_constraint k
                    where k.conrelid = c.oid and k.conname = 'live_quiz_sets_questions_ok')
      from pg_catalog.pg_class c where c.oid = pg_catalog.to_regclass('public.live_quiz_sets')
    ), false)

  union all
  select 4, 'live_quiz_rooms: RLS on, no policy, no direct privilege for anon or authenticated',
    coalesce((
      select c.relrowsecurity
        and not exists (select 1 from pg_catalog.pg_policies pol where pol.schemaname = 'public' and pol.tablename = 'live_quiz_rooms')
        and not pg_catalog.has_table_privilege('anon', c.oid, 'SELECT')
        and not pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT')
        and not pg_catalog.has_table_privilege('authenticated', c.oid, 'INSERT')
      from pg_catalog.pg_class c where c.oid = pg_catalog.to_regclass('public.live_quiz_rooms')
    ), false)

  union all
  select 5, 'open/close room: SECURITY DEFINER, empty search_path, authenticated only',
    coalesce((
      select bool_and(p.prosecdef
          and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
          and pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
          and not pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE'))
        and count(*) = 2
      from pg_catalog.pg_proc p
      where p.oid in (pg_catalog.to_regprocedure('public.live_quiz_open_room(uuid)'),
                      pg_catalog.to_regprocedure('public.live_quiz_close_room(uuid,integer)'))
    ), false)

  union all
  select 6, 'live_quiz_room_is_open: anon may execute, returns boolean only',
    coalesce((
      select p.prosecdef
        and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        and pg_catalog.pg_get_function_result(p.oid) = 'boolean'
      from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure('public.live_quiz_room_is_open(text)')
    ), false)

) checks
order by sort;
