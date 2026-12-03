-- 069: live quiz ("เกมแข่งสด") - a teacher opens questions on the classroom screen and
-- students answer from their phones. ADDITIVE ONLY: no existing table, function, price or
-- plan is changed.
--
-- WHY
--   Owner request (3 Dec 2026): a whole-class live quiz on kruaorry.com, in Thai or English. Free
--   teachers may try it with up to 10 students per room; paid plans get 60.
--
-- HOW THE GAME TRAVELS
--   Questions, answers and scores are sent over Supabase Realtime Broadcast between the
--   teacher's browser and the students' phones. NOTHING per student or per answer is stored.
--   Students do not sign in and get no account.
--
-- WHAT THIS ADDS
--   features / plan_features (shown on the plan cards like the favourites limit):
--     'live_quiz.max_players' (integer): free = 10, every other plan = 60.
--     'live_quiz.max_sets' (integer): free = 5, every other plan = unlimited (null).
--   public.live_quiz_sets: a teacher's own saved question sets. Row level security: a
--     signed-in member can read and write only rows where owner_id = auth.uid(). The number
--     of sets follows 'live_quiz.max_sets' for the member's plan (staff and "unlimited" are
--     still capped at 200). The question list is checked by public.live_quiz_questions_ok().
--   public.live_quiz_rooms: one row per game a teacher opens (6-digit PIN, player cap,
--     open/close time, final player count). No direct access for anyone; only the three
--     functions below touch it.
--   public.live_quiz_open_room(set_id): signed-in, non-anonymous member who owns the set.
--     Closes the member's previous open room and every expired room, then opens a new room
--     with a fresh PIN for 3 hours. The player cap comes from the member's plan (staff: 60).
--   public.live_quiz_room_is_open(pin): anon may call; returns only true/false so a phone
--     can say "room not found" instead of waiting.
--   public.live_quiz_close_room(room_id, player_count): the host closes their own room.
--
-- ROLLBACK
--   supabase/rollbacks/20261019090000_069_live_quiz.rollback.sql (drops the two tables, so
--   saved question sets are deleted; take a backup first if any teacher has used it).
--
-- APPLY (not applied by this repository; run by the project owner)
--   supabase migration list; supabase db push --dry-run; staging first; then
--   supabase/verification/069-verify.sql (every row ok = true).

set local lock_timeout = '5s';

-- 1. Plan capability -------------------------------------------------------------------

insert into public.features (id, name, description, value_type, sort_order)
values (
  'live_quiz.max_players',
  'เกมแข่งสด: นักเรียนต่อห้อง',
  'ครูเปิดคำถามบนจอ นักเรียนตอบจากมือถือ คะแนนขึ้นทันที',
  'integer',
  25
)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  value_type = excluded.value_type,
  sort_order = excluded.sort_order;

insert into public.features (id, name, description, value_type, sort_order)
values (
  'live_quiz.max_sets',
  'ชุดคำถามที่สร้างเองได้',
  'สร้างชุดคำถามครั้งเดียว เล่นได้หลายแบบ: แข่งสด วงล้อ บัตรคำ จับคู่ กล่องปริศนา',
  'integer',
  24
)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  value_type = excluded.value_type,
  sort_order = excluded.sort_order;

insert into public.plan_features (plan_id, feature_id, enabled, limit_value)
select p.id, 'live_quiz.max_players', true, case when p.id = 'free' then 10 else 60 end
from public.plans p
on conflict (plan_id, feature_id) do update set
  enabled = excluded.enabled,
  limit_value = excluded.limit_value,
  updated_at = now();

insert into public.plan_features (plan_id, feature_id, enabled, limit_value)
select p.id, 'live_quiz.max_sets', true, case when p.id = 'free' then 5 else null end
from public.plans p
on conflict (plan_id, feature_id) do update set
  enabled = excluded.enabled,
  limit_value = excluded.limit_value,
  updated_at = now();

-- 2. Question-list shape check -----------------------------------------------------------
-- [{ "text": "...", "choices": ["..", ".."], "answer": 0, "seconds": 20 }, ...]
--   1-100 questions, text 1-300 characters, 2-4 choices of 1-120 characters each,
--   answer = index of the correct choice, seconds 5-120, whole list at most 200 kB.

create or replace function public.live_quiz_questions_ok(p_questions jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_question jsonb;
  v_choice jsonb;
  v_choice_count integer;
  v_number text;
begin
  if p_questions is null or pg_catalog.jsonb_typeof(p_questions) <> 'array' then
    return false;
  end if;
  if pg_catalog.jsonb_array_length(p_questions) not between 1 and 100 then
    return false;
  end if;
  if pg_catalog.octet_length(p_questions::text) > 200000 then
    return false;
  end if;

  for v_question in select value from pg_catalog.jsonb_array_elements(p_questions) loop
    if pg_catalog.jsonb_typeof(v_question) <> 'object' then
      return false;
    end if;

    if pg_catalog.jsonb_typeof(v_question -> 'text') is distinct from 'string'
      or pg_catalog.char_length(pg_catalog.btrim(v_question ->> 'text')) not between 1 and 300 then
      return false;
    end if;

    if pg_catalog.jsonb_typeof(v_question -> 'choices') is distinct from 'array' then
      return false;
    end if;
    v_choice_count := pg_catalog.jsonb_array_length(v_question -> 'choices');
    if v_choice_count not between 2 and 4 then
      return false;
    end if;
    for v_choice in select value from pg_catalog.jsonb_array_elements(v_question -> 'choices') loop
      if pg_catalog.jsonb_typeof(v_choice) <> 'string'
        or pg_catalog.char_length(pg_catalog.btrim(v_choice #>> '{}')) not between 1 and 120 then
        return false;
      end if;
    end loop;

    if pg_catalog.jsonb_typeof(v_question -> 'answer') is distinct from 'number' then
      return false;
    end if;
    v_number := v_question ->> 'answer';
    if v_number !~ '^[0-9]$' or v_number::integer >= v_choice_count then
      return false;
    end if;

    if pg_catalog.jsonb_typeof(v_question -> 'seconds') is distinct from 'number' then
      return false;
    end if;
    v_number := v_question ->> 'seconds';
    if v_number !~ '^[0-9]{1,3}$' or v_number::integer not between 5 and 120 then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

revoke all on function public.live_quiz_questions_ok(jsonb) from public, anon;
grant execute on function public.live_quiz_questions_ok(jsonb) to authenticated, service_role;

-- 3. Saved question sets ----------------------------------------------------------------

create table if not exists public.live_quiz_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null,
  questions jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint live_quiz_sets_title_length check (char_length(btrim(title)) between 1 and 120),
  constraint live_quiz_sets_questions_ok check (public.live_quiz_questions_ok(questions))
);

create index if not exists idx_live_quiz_sets_owner_updated
  on public.live_quiz_sets(owner_id, updated_at desc);

alter table public.live_quiz_sets enable row level security;
revoke all on table public.live_quiz_sets from public, anon, authenticated;
grant select, insert, update, delete on table public.live_quiz_sets to authenticated;

drop policy if exists "live_quiz_sets_owner_select" on public.live_quiz_sets;
create policy "live_quiz_sets_owner_select"
  on public.live_quiz_sets for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "live_quiz_sets_owner_insert" on public.live_quiz_sets;
create policy "live_quiz_sets_owner_insert"
  on public.live_quiz_sets for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "live_quiz_sets_owner_update" on public.live_quiz_sets;
create policy "live_quiz_sets_owner_update"
  on public.live_quiz_sets for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "live_quiz_sets_owner_delete" on public.live_quiz_sets;
create policy "live_quiz_sets_owner_delete"
  on public.live_quiz_sets for delete to authenticated
  using (owner_id = (select auth.uid()));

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
  end if;
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.live_quiz_sets_guard() from public, anon, authenticated;

drop trigger if exists trg_live_quiz_sets_guard on public.live_quiz_sets;
create trigger trg_live_quiz_sets_guard
  before insert or update on public.live_quiz_sets
  for each row execute function public.live_quiz_sets_guard();

-- 4. Rooms --------------------------------------------------------------------------------

create table if not exists public.live_quiz_rooms (
  id uuid primary key default gen_random_uuid(),
  pin text not null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  set_id uuid references public.live_quiz_sets(id) on delete set null,
  max_players integer not null,
  question_count integer not null,
  opened_at timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at timestamptz,
  player_count integer,
  constraint live_quiz_rooms_pin_format check (pin ~ '^[1-9][0-9]{5}$'),
  constraint live_quiz_rooms_max_players check (max_players between 1 and 500),
  constraint live_quiz_rooms_question_count check (question_count between 1 and 100),
  constraint live_quiz_rooms_player_count check (player_count is null or player_count between 0 and 500)
);

create unique index if not exists live_quiz_rooms_open_pin
  on public.live_quiz_rooms(pin) where closed_at is null;
create index if not exists idx_live_quiz_rooms_host_open
  on public.live_quiz_rooms(host_id) where closed_at is null;
create index if not exists idx_live_quiz_rooms_set_id
  on public.live_quiz_rooms(set_id);

alter table public.live_quiz_rooms enable row level security;
revoke all on table public.live_quiz_rooms from public, anon, authenticated;

create or replace function public.live_quiz_open_room(p_set_id uuid)
returns table (room_id uuid, pin text, max_players integer, expires_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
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

  select pg_catalog.jsonb_array_length(s.questions)
    into v_question_count
  from public.live_quiz_sets s
  where s.id = p_set_id and s.owner_id = v_uid;

  if v_question_count is null then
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
      values (v_pin, v_uid, p_set_id, v_max, v_question_count, v_expires)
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

create or replace function public.live_quiz_room_is_open(p_pin text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_pin ~ '^[1-9][0-9]{5}$', false)
    and exists (
      select 1
      from public.live_quiz_rooms r
      where r.pin = p_pin
        and r.closed_at is null
        and r.expires_at > pg_catalog.now()
    );
$$;

create or replace function public.live_quiz_close_room(p_room_id uuid, p_player_count integer)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to close a live quiz room' using errcode = '42501';
  end if;

  update public.live_quiz_rooms r
  set closed_at = coalesce(r.closed_at, pg_catalog.now()),
      player_count = least(greatest(coalesce(p_player_count, 0), 0), 500)
  where r.id = p_room_id
    and r.host_id = auth.uid();
end;
$$;

revoke all on function public.live_quiz_open_room(uuid) from public, anon;
revoke all on function public.live_quiz_room_is_open(text) from public;
revoke all on function public.live_quiz_close_room(uuid, integer) from public, anon;
grant execute on function public.live_quiz_open_room(uuid) to authenticated;
grant execute on function public.live_quiz_room_is_open(text) to anon, authenticated;
grant execute on function public.live_quiz_close_room(uuid, integer) to authenticated;
