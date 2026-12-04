-- READ-ONLY verification for migration 074. After applying 074 every row must return ok = true.
-- After a ROLLBACK of 074 every row returns ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'library room function is security definer with an empty search_path' as check_name,
    coalesce((
      select p.prosecdef and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.live_quiz_open_library_room(text)')
    ), false) as ok

  union all
  select 2, 'members may open a room from a library set; anonymous visitors may not',
    coalesce((
      select pg_catalog.has_function_privilege('authenticated', 'public.live_quiz_open_library_room(text)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_open_library_room(text)', 'EXECUTE')
      where pg_catalog.to_regprocedure('public.live_quiz_open_library_room(text)') is not null
    ), false)

  union all
  select 3, 'it returns the same room fields as live_quiz_open_room',
    coalesce((
      select pg_catalog.array_to_string(p.proargnames, ',') = 'p_code,room_id,pin,max_players,expires_at'
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.live_quiz_open_library_room(text)')
    ), false)
) checks
order by sort;
