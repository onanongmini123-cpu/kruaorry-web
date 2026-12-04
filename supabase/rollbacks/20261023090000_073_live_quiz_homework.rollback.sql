-- ROLLBACK of 073 (homework). Deletes ALL homework and every student's score; question sets,
-- the library and other plan features are kept.

set local lock_timeout = '5s';

drop function if exists public.live_quiz_homework_submit(text, text, integer, jsonb, jsonb);
drop function if exists public.live_quiz_homework_open(text);
drop function if exists public.live_quiz_homework_remove_attempt(uuid);
drop function if exists public.live_quiz_homework_delete(text);
drop function if exists public.live_quiz_homework_update(text, timestamptz, boolean);
drop function if exists public.live_quiz_homework_results(text);
drop function if exists public.live_quiz_homework_mine();
drop function if exists public.live_quiz_homework_create(uuid, text, text, timestamptz, boolean, boolean, boolean);
drop function if exists public.live_quiz_homework_check_active(uuid, uuid);
drop function if exists public.live_quiz_homework_due_ok(timestamptz);
drop function if exists public.live_quiz_homework_limits();

drop table if exists public.live_quiz_homework_attempts;
drop table if exists public.live_quiz_homework;

delete from public.plan_features where feature_id in ('live_quiz.homework_active', 'live_quiz.homework_students');
delete from public.features where id in ('live_quiz.homework_active', 'live_quiz.homework_students');
