-- ROLLBACK of 074 (live game from a library set). Rooms already opened stay as they are and
-- expire on their own; own sets keep working. Nothing else changes.

set local lock_timeout = '5s';

drop function if exists public.live_quiz_open_library_room(text);
