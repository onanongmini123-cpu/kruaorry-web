-- 070: share a live quiz question set by link ("แชร์ชุดคำถาม"). ADDITIVE: one nullable
-- column and two functions; the 069 set guard is replaced by a version that differs only in
-- not bumping updated_at when nothing but the share link changes.
--
-- WHY
--   Owner request (3 Dec 2026, stage 1 of "like Wordwall"): a teacher sends a link in LINE;
--   another teacher opens it to play the set on screen, print it, or copy it into their own
--   account to edit. The original set is never edited by anyone else.
--
-- WHAT THIS ADDS
--   public.live_quiz_sets.share_code (text, null = not shared): 12 random hex characters,
--     unique while set. The owner turns it on or off with the function below.
--   public.live_quiz_share_set(set_id, on): signed-in, non-anonymous owner only. Turns the
--     link on (returns the code; the same code if already on) or off (returns null).
--   public.live_quiz_shared_set(code): anon and members may call. Returns the title and
--     questions of the set with that code, nothing else (no owner, no ids). Unknown or
--     malformed codes return no row.
--
-- ROLLBACK
--   supabase/rollbacks/20261020090000_070_live_quiz_share.rollback.sql (removes the column, so
--   every share link stops working; saved sets themselves are kept).
--
-- APPLY (not applied by this repository; run by the project owner)
--   staging first; supabase db push --dry-run must list only this file; then
--   supabase/verification/070-verify.sql (every row ok = true).

set local lock_timeout = '5s';

-- 1. The share link column -----------------------------------------------------------

alter table public.live_quiz_sets add column if not exists share_code text;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.live_quiz_sets'::regclass and conname = 'live_quiz_sets_share_code_format'
  ) then
    alter table public.live_quiz_sets
      add constraint live_quiz_sets_share_code_format check (share_code is null or share_code ~ '^[0-9a-f]{12}$');
  end if;
end;
$$;

create unique index if not exists live_quiz_sets_share_code_key
  on public.live_quiz_sets (share_code) where share_code is not null;

-- Existing privileges are unchanged. Owners could also write share_code on their own rows
-- through the 069 update policy; that only affects their own set and the format check and
-- unique index still apply. The app always goes through live_quiz_share_set().

-- 2. Guard: sharing does not count as an edit ----------------------------------------

create or replace function public.live_quiz_sets_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_found boolean;
begin
  if tg_op = 'INSERT' then
    -- Serialise one member's inserts so two tabs cannot both pass the cap.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('live_quiz_sets:' || new.owner_id::text, 0));
    -- The insert policy makes owner_id the signed-in member, so the caller's plan is the owner's plan.
    if coalesce(public.is_admin(), false) then
      v_limit := 200;
    else
      select true, pf.limit_value::integer
        into v_found, v_limit
      from public.plan_features pf
      where pf.plan_id = public.current_user_plan_id()
        and pf.feature_id = 'live_quiz.max_sets'
        and pf.enabled = true;
      -- No row: the free amount. Null limit ("unlimited"): the hard cap.
      v_limit := case when v_found then least(coalesce(v_limit, 200), 200) else 5 end;
    end if;
    if (select count(*) from public.live_quiz_sets s where s.owner_id = new.owner_id) >= v_limit then
      raise exception 'Live quiz set limit reached (%)', v_limit using errcode = '54000';
    end if;
    new.created_at := pg_catalog.now();
  else
    new.created_at := old.created_at;
    -- Turning the share link on or off is not an edit of the set.
    if new.title is not distinct from old.title and new.questions is not distinct from old.questions then
      new.updated_at := old.updated_at;
      return new;
    end if;
  end if;
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.live_quiz_sets_guard() from public, anon, authenticated;

-- 3. Turn a share link on or off ------------------------------------------------------

create or replace function public.live_quiz_share_set(p_set_id uuid, p_on boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_code text;
  v_try integer := 0;
begin
  if v_uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign in to share a question set' using errcode = '42501';
  end if;

  select s.owner_id, s.share_code into v_owner, v_code
  from public.live_quiz_sets s
  where s.id = p_set_id
  for update;

  if v_owner is null or v_owner <> v_uid then
    raise exception 'Question set not found' using errcode = 'P0002';
  end if;

  if not coalesce(p_on, false) then
    update public.live_quiz_sets set share_code = null where id = p_set_id;
    return null;
  end if;

  if v_code is not null then
    return v_code;
  end if;

  loop
    v_try := v_try + 1;
    v_code := pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 12);
    begin
      update public.live_quiz_sets set share_code = v_code where id = p_set_id;
      return v_code;
    exception when unique_violation then
      if v_try >= 5 then
        raise;
      end if;
    end;
  end loop;
end;
$$;

-- 4. Read a shared set by its code (anyone with the link) -----------------------------

create or replace function public.live_quiz_shared_set(p_code text)
returns table (title text, questions jsonb, question_count integer, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.title, s.questions, pg_catalog.jsonb_array_length(s.questions)::integer, s.updated_at
  from public.live_quiz_sets s
  where p_code ~ '^[0-9a-f]{12}$'
    and s.share_code = p_code
  limit 1;
$$;

revoke all on function public.live_quiz_share_set(uuid, boolean) from public, anon;
revoke all on function public.live_quiz_shared_set(text) from public;
grant execute on function public.live_quiz_share_set(uuid, boolean) to authenticated;
grant execute on function public.live_quiz_shared_set(text) to anon, authenticated;
