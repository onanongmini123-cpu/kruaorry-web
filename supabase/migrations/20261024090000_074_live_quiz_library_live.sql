-- 074: open a live quiz room (students answer on their phones) straight from a set in
-- "เกมจากเพื่อนครู", without copying it first.
-- ADDITIVE: one new function. No table, row, price, plan or existing function changes.
--
-- WHY
--   Owner decision (4 Dec 2026): the library set page gets a "แข่งสด" card. Any signed-in
--   member may host a live game from a published library set (like giving it as homework);
--   copying a set to edit it stays a paid-plan feature. Players per room follow the plan,
--   exactly as for the teacher's own sets (live_quiz.max_players: free 10, paid 60).
--
-- WHAT THIS ADDS
--   public.live_quiz_open_library_room(p_code text) - same result and rules as
--     live_quiz_open_room(set_id), but for a library code: the set must be published and not
--     hidden; the room counts the PUBLISHED copy's questions; one open room per teacher
--     (opening closes the teacher's previous room); signed-in, non-anonymous members only.
--     The room's set_id is the library set (owned by the other teacher); host_id is the caller.
--     security definer, search_path ''. Execute: authenticated only.
--
-- ROLLBACK
--   supabase/rollbacks/20261024090000_074_live_quiz_library_live.rollback.sql (drops the
--   function; the "แข่งสด" card then shows the open-room error and own sets keep working).
--
-- APPLY (not applied by this repository; run by the project owner)
--   staging first; supabase db push --dry-run must list only this file; then
--   supabase/verification/074-verify.sql (every row ok = true).

set local lock_timeout = '5s';

create or replace function public.live_quiz_open_library_room(p_code text)
returns table (room_id uuid, pin text, max_players integer, expires_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_set_id uuid;
  v_question_count integer;
  v_max integer;
  v_pin text;
  v_room uuid;
  v_expires timestamptz := pg_catalog.now() + interval '3 hours';
  v_try integer := 0;
begin
  if v_uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign in to open a live quiz room' using errcode = '42501';
  end if;

  if p_code is not null and p_code ~ '^[0-9a-f]{12}$' then
    select l.set_id, pg_catalog.jsonb_array_length(l.questions)
      into v_set_id, v_question_count
    from public.live_quiz_library l
    where l.code = p_code
      and l.published_at is not null
      and l.hidden_at is null
      and pg_catalog.jsonb_typeof(l.questions) = 'array';
  end if;

  if v_set_id is null or coalesce(v_question_count, 0) < 1 then
    raise exception 'Question set not found' using errcode = 'P0002';
  end if;

  if coalesce(public.is_admin(), false) then
    v_max := 60;
  else
    select pf.limit_value::integer
      into v_max
    from public.plan_features pf
    where pf.plan_id = public.current_user_plan_id()
      and pf.feature_id = 'live_quiz.max_players'
      and pf.enabled = true;
  end if;
  v_max := least(greatest(coalesce(v_max, 10), 1), 500);
  v_question_count := least(v_question_count, 100);

  -- One open room per teacher; expired rooms free their PIN.
  update public.live_quiz_rooms r
  set closed_at = pg_catalog.now()
  where r.closed_at is null
    and (r.host_id = v_uid or r.expires_at <= pg_catalog.now());

  loop
    v_try := v_try + 1;
    v_pin := (100000 + ((pg_catalog.hashtextextended(gen_random_uuid()::text, 0) % 900000) + 900000) % 900000)::text;
    begin
      insert into public.live_quiz_rooms (pin, host_id, set_id, max_players, question_count, expires_at)
      values (v_pin, v_uid, v_set_id, v_max, v_question_count, v_expires)
      returning id into v_room;
      exit;
    exception when unique_violation then
      if v_try >= 20 then
        raise exception 'Could not allocate a room PIN, try again' using errcode = '55000';
      end if;
    end;
  end loop;

  return query select v_room, v_pin, v_max, v_expires;
end;
$$;

revoke all on function public.live_quiz_open_library_room(text) from public, anon;
grant execute on function public.live_quiz_open_library_room(text) to authenticated;
