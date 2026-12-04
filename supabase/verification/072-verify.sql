-- READ-ONLY verification for migration 072. After applying 072 every row must return ok = true.
-- After a ROLLBACK of 072 every row returns ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'preview function is security definer with an empty search_path' as check_name,
    coalesce((
      select p.prosecdef and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.live_quiz_library_previews(text[])')
    ), false) as ok

  union all
  select 2, 'anyone may read previews (anon and members), like the library list',
    coalesce((
      select pg_catalog.has_function_privilege('anon', 'public.live_quiz_library_previews(text[])', 'EXECUTE')
        and pg_catalog.has_function_privilege('authenticated', 'public.live_quiz_library_previews(text[])', 'EXECUTE')
      where pg_catalog.to_regprocedure('public.live_quiz_library_previews(text[])') is not null
    ), false)

  union all
  select 3, 'it returns code, question, choices and picture only (no answer, owner or set id)',
    coalesce((
      select pg_catalog.array_to_string(p.proargnames, ',') = 'p_codes,code,question,choices,pic'
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.live_quiz_library_previews(text[])')
    ), false)
) checks
order by sort;
