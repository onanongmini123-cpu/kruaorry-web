-- ROLLBACK of 072 (library card previews). Cards fall back to the emoji cover; nothing else changes.

set local lock_timeout = '5s';

drop function if exists public.live_quiz_library_previews(text[]);
