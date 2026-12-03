-- Rollback for 071 (live quiz library "เกมจากเพื่อนครู").
-- Deletes every library submission, like, report and play count. Private question sets are
-- kept; only their subject/grade columns are removed. Take a backup first if it was used.

set local lock_timeout = '5s';

drop function if exists public.live_quiz_library_resolve_report(uuid);
drop function if exists public.live_quiz_library_open_reports();
drop function if exists public.live_quiz_library_set_hidden(uuid, boolean);
drop function if exists public.live_quiz_library_published(integer, integer);
drop function if exists public.live_quiz_library_review(uuid, boolean, text, text);
drop function if exists public.live_quiz_library_queue();
drop function if exists public.live_quiz_library_admin_counts();
drop function if exists public.live_quiz_library_play(text);
drop function if exists public.live_quiz_library_get(text);
drop function if exists public.live_quiz_library_list(text, text, text, text, integer, integer);
drop function if exists public.live_quiz_copy(text, text);
drop function if exists public.live_quiz_library_report(text, text, text);
drop function if exists public.live_quiz_library_like(text, boolean);
drop function if exists public.live_quiz_library_mine();
drop function if exists public.live_quiz_library_withdraw(uuid);
drop function if exists public.live_quiz_library_submit(uuid, text, text, text);
drop function if exists public.live_quiz_cover(jsonb);
drop function if exists public.live_quiz_require_staff();
drop function if exists public.live_quiz_require_member();

drop table if exists public.live_quiz_library_reports;
drop table if exists public.live_quiz_library_likes;
drop table if exists public.live_quiz_library_plays;
drop table if exists public.live_quiz_library;

alter table public.live_quiz_sets drop constraint if exists live_quiz_sets_subject_ok;
alter table public.live_quiz_sets drop constraint if exists live_quiz_sets_grade_ok;
alter table public.live_quiz_sets drop column if exists subject;
alter table public.live_quiz_sets drop column if exists grade;

drop function if exists public.live_quiz_subject_ok(text);
drop function if exists public.live_quiz_grade_ok(text);

delete from public.plan_features where feature_id = 'live_quiz.copy_shared';
delete from public.features where id = 'live_quiz.copy_shared';
