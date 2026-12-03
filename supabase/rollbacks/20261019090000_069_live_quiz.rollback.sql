-- Rollback for 20261019090000_069_live_quiz.sql
--
-- Drops the live quiz functions and both tables and removes the plan capability.
-- WARNING: saved question sets (public.live_quiz_sets) are deleted. Back them up first
-- if any teacher has used the feature. No other table or plan setting is touched.
-- The /app/live page shows "not available yet" when the tables are missing.
begin;
set local lock_timeout = '5s';

drop function if exists public.live_quiz_open_room(uuid);
drop function if exists public.live_quiz_room_is_open(text);
drop function if exists public.live_quiz_close_room(uuid, integer);
drop table if exists public.live_quiz_rooms;
drop table if exists public.live_quiz_sets;
drop function if exists public.live_quiz_sets_guard();
drop function if exists public.live_quiz_questions_ok(jsonb);
delete from public.plan_features where feature_id in ('live_quiz.max_players', 'live_quiz.max_sets');
delete from public.features where id in ('live_quiz.max_players', 'live_quiz.max_sets');

commit;
