-- ROLLBACK of 083 (language of each library set). Puts back the 071 list function exactly and
-- drops the generated column. No row changes. Roll back the site code that passes p_lang first,
-- or the English library page shows its load error until it is.

set local lock_timeout = '5s';

drop function if exists public.live_quiz_library_list(text, text, text, text, integer, integer, text);

create or replace function public.live_quiz_library_list(
  p_query text default null,
  p_subject text default null,
  p_grade text default null,
  p_sort text default 'new',
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  code text,
  title text,
  subject text,
  grade text,
  question_count integer,
  creator_name text,
  cover text,
  play_count integer,
  like_count integer,
  week_plays integer,
  published_at timestamptz,
  total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with term as (
    select case
      when pg_catalog.char_length(pg_catalog.btrim(coalesce(p_query, ''))) between 1 and 60 then
        '%' || pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(
          pg_catalog.btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    end as pattern
  ),
  base as (
    select l.*,
      coalesce((
        select sum(p.plays)::integer from public.live_quiz_library_plays p
        where p.set_id = l.set_id and p.day > current_date - 7
      ), 0) as week
    from public.live_quiz_library l, term
    where l.published_at is not null
      and l.hidden_at is null
      and (p_subject is null or l.subject = p_subject)
      and (p_grade is null or l.grade = p_grade)
      and (term.pattern is null or l.title ilike term.pattern or l.questions::text ilike term.pattern)
  )
  select b.code, b.title, b.subject, b.grade, pg_catalog.jsonb_array_length(b.questions)::integer,
         b.creator_name, public.live_quiz_cover(b.questions), b.play_count, b.like_count, b.week,
         b.published_at, count(*) over ()
  from base b
  order by
    case when p_sort = 'popular' then b.play_count + 5 * b.like_count end desc nulls last,
    case when p_sort = 'week' then b.week end desc nulls last,
    b.published_at desc,
    b.code
  limit least(greatest(coalesce(p_limit, 24), 1), 60)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
$$;

revoke all on function public.live_quiz_library_list(text, text, text, text, integer, integer) from public;
grant execute on function public.live_quiz_library_list(text, text, text, text, integer, integer) to anon, authenticated;

alter table public.live_quiz_library drop column if exists lang;
