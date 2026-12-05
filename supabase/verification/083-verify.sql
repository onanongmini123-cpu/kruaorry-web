-- READ-ONLY verification for migration 083. After applying 083 every row must return ok = true.
-- Before 083 (and after its ROLLBACK) rows 1–3 return ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'live_quiz_library.lang is a stored generated column' as check_name,
    exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = 'live_quiz_library' and c.column_name = 'lang'
        and c.is_generated = 'ALWAYS'
    ) as ok

  union all
  select 2, 'every published set has a language (th or en), every unpublished one has none',
    exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = 'live_quiz_library' and c.column_name = 'lang'
    )
    and (
      select pg_catalog.count(*) = 0
      from public.live_quiz_library l
      where (pg_catalog.to_jsonb(l) ->> 'lang') is distinct from
        case when l.title is null then null
             when (l.title || ' ' || coalesce(l.questions::text, '')) ~ '[฀-๿]' then 'th'
             else 'en' end
    )

  union all
  select 3, 'the list function takes p_lang, is security definer with an empty search_path, and anyone may call it',
    coalesce((
      select p.prosecdef
        and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
        and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        and pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.live_quiz_library_list(text,text,text,text,integer,integer,text)')
    ), false)

  union all
  select 4, 'the old six-argument list function is gone (calls without p_lang are not ambiguous)',
    pg_catalog.to_regprocedure('public.live_quiz_library_list(text,text,text,text,integer,integer)') is null
    and pg_catalog.to_regprocedure('public.live_quiz_library_list(text,text,text,text,integer,integer,text)') is not null
) checks
order by sort;
