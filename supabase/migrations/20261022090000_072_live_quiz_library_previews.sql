-- 072: "เกมจากเพื่อนครู" card covers show a small picture of the game's first question.
-- ADDITIVE: one new read-only function. No table, row, price, plan or existing function changes.
--
-- WHY
--   Owner decision (4 Dec 2026): a library card's cover should look like the game's first
--   screen (the first question with its picture and answer choices) instead of a single
--   large emoji. Teachers will also be able to upload their own cover later (upload stage);
--   the drawn preview needs no stored image file.
--
-- WHAT THIS ADDS
--   public.live_quiz_library_previews(p_codes text[]) - for up to 60 library codes, the
--     PUBLISHED copy's first question: text (max 200 characters), choices (json array) and
--     picture (emoji, or null). Only sets that are published and not hidden; never the
--     answer, owner, private set id or a submitted (unapproved) copy.
--     security definer, search_path ''. Anyone may call it (anon, authenticated), like
--     live_quiz_library_list.
--
-- ROLLBACK
--   supabase/rollbacks/20261022090000_072_live_quiz_library_previews.rollback.sql (drops the
--   function; cards fall back to the emoji cover automatically).
--
-- APPLY (not applied by this repository; run by the project owner)
--   staging first; supabase db push --dry-run must list only this file; then
--   supabase/verification/072-verify.sql (every row ok = true).

set local lock_timeout = '5s';

create or replace function public.live_quiz_library_previews(p_codes text[])
returns table (
  code text,
  question text,
  choices jsonb,
  pic text
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.code,
         pg_catalog.left(coalesce(l.questions -> 0 ->> 'text', ''), 200),
         case when pg_catalog.jsonb_typeof(l.questions -> 0 -> 'choices') = 'array'
              then l.questions -> 0 -> 'choices' else '[]'::jsonb end,
         case when pg_catalog.jsonb_typeof(l.questions -> 0 -> 'pic') = 'string'
               and pg_catalog.char_length(l.questions -> 0 ->> 'pic') between 1 and 16
              then l.questions -> 0 ->> 'pic' end
  from public.live_quiz_library l
  where l.code = any (p_codes[1:60])
    and l.published_at is not null
    and l.hidden_at is null
    and pg_catalog.jsonb_typeof(l.questions) = 'array';
$$;

revoke all on function public.live_quiz_library_previews(text[]) from public;
grant execute on function public.live_quiz_library_previews(text[]) to anon, authenticated;
