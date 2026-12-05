-- 082: the language of each "เกมจากเพื่อนครู" set, so the English library (/en/games) lists
-- the sets written in English only.
-- ADDITIVE: one generated column and one function re-created with an extra, optional parameter.
-- No row, price, plan or other function changes. Old callers (no p_lang) get exactly what they got.
--
-- WHY
--   Owner decision (5 Dec 2026, "ใช้ได้ทั่วโลก" step 3, she typed "อนุญาต"): the English pages
--   should show English sets, not the Thai ones with an "In Thai" tag. Teachers do not pick a
--   language: it follows what the published set is written in.
--
-- WHAT THIS ADDS
--   public.live_quiz_library.lang text, generated and stored:
--     null while the set has never been published (title is null);
--     'th' when the published name, a question or an answer has a Thai letter (U+0E00-U+0E7F);
--     'en' otherwise.
--   It follows every approval on its own (an approved update rewrites title/questions).
--   public.live_quiz_library_list(..., p_lang text default null): the same function and result
--     as 071, with one more optional filter (null = every language). Dropped and re-created,
--     because a second overload would make calls without p_lang ambiguous. Grants as in 071.
--
-- ROLLBACK
--   supabase/rollbacks/20261205100000_082_live_quiz_library_lang.rollback.sql (re-creates the
--   071 function and drops the column). The English page then fails to load its list until the
--   site code that passes p_lang is rolled back too; Thai pages keep working.
--
-- APPLY
--   dry-run in a transaction that is rolled back; then apply; then
--   supabase/verification/082-verify.sql (every row ok = true).

set local lock_timeout = '5s';

alter table public.live_quiz_library
  add column if not exists lang text generated always as (
    case
      when title is null then null
      when (title || ' ' || coalesce(questions::text, '')) ~ '[฀-๿]' then 'th'
      else 'en'
    end
  ) stored;

comment on column public.live_quiz_library.lang is
  'th when the published set has a Thai letter in its name, questions or answers; en otherwise; null before the first approval (082).';

drop function if exists public.live_quiz_library_list(text, text, text, text, integer, integer);

create or replace function public.live_quiz_library_list(
  p_query text default null,
  p_subject text default null,
  p_grade text default null,
  p_sort text default 'new',
  p_limit integer default 24,
  p_offset integer default 0,
  p_lang text default null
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
      and (p_lang is null or l.lang = p_lang)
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

revoke all on function public.live_quiz_library_list(text, text, text, text, integer, integer, text) from public;
grant execute on function public.live_quiz_library_list(text, text, text, text, integer, integer, text) to anon, authenticated;
