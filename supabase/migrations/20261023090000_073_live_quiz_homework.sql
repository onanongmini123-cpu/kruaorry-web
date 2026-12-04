-- 073: การบ้านออนไลน์ (homework) for "สร้างเกมเอง" question sets. ADDITIVE: two new tables,
-- new functions and two new plan capabilities. No price, plan, existing feature or existing
-- row is changed.
--
-- WHY
--   Owner decisions (3-4 Dec 2026): a teacher gives a question set as homework; students
--   open a link / QR / 7-digit code, type a nickname (+ optional class number, no sign-up),
--   answer one question at a time without a timer, and see right/wrong straight away; at
--   the end they see their score and the answers to the questions they got wrong. The
--   teacher may hide answers (a test): then no right/wrong while answering and no answers
--   at the end, only the score. Replays are allowed; the FIRST score counts. The teacher
--   sets the due date (default 7 days) and may close it early, and sees names, numbers,
--   scores, times, how many got each question right, and each student's answers.
--   A teacher may give their own set or any set in "เกมจากเพื่อนครู" (without copying).
--   Free plan: 1 open homework at a time, 40 students each. Paid plans: no limit on open
--   homework, 200 students each.
--
-- WHAT THIS ADDS
--   features / plan_features:
--     'live_quiz.homework_active' (integer): free = 1, every other plan = unlimited (null).
--     'live_quiz.homework_students' (integer): free = 40, every other plan = 200.
--     Shown on the plan cards like the other live quiz benefits.
--   public.live_quiz_homework: one row per homework. Keeps its OWN COPY of the title and
--     questions (with answers) taken when it is given, so later edits to the set or the
--     library never change homework that students are doing. 7-digit code.
--   public.live_quiz_homework_attempts: one row per student (nickname + number), the FIRST
--     submission's answers and score; later submissions only add to "replays".
--   No direct table access for anyone; only the functions below.
--   Functions (security definer, search_path ''):
--     members: live_quiz_homework_create, _mine, _results, _update, _delete, _remove_attempt
--     anyone (students, no sign-up): live_quiz_homework_open, _submit
--   Answers reach the student's browser only when the teacher shows answers (practice);
--   scores are always computed here, never trusted from the browser.
--
-- ROLLBACK
--   supabase/rollbacks/20261023090000_073_live_quiz_homework.rollback.sql (drops both tables,
--   so all homework and scores are deleted; removes the two capabilities).
--
-- APPLY (not applied by this repository; run by the project owner)
--   staging first; supabase db push --dry-run must list only this file; then
--   supabase/verification/073-verify.sql (every row ok = true).

set local lock_timeout = '5s';

-- 1. Plan capabilities ---------------------------------------------------------------------

insert into public.features (id, name, description, value_type, sort_order)
values (
  'live_quiz.homework_active',
  'การบ้านออนไลน์ที่เปิดพร้อมกัน',
  'สั่งการบ้านจากชุดคำถาม นักเรียนทำบนมือถือด้วยชื่อเล่น ไม่ต้องสมัคร ครูเห็นคะแนนทันที',
  'integer',
  27
)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  value_type = excluded.value_type,
  sort_order = excluded.sort_order;

insert into public.features (id, name, description, value_type, sort_order)
values (
  'live_quiz.homework_students',
  'การบ้านออนไลน์: นักเรียนต่องาน',
  'จำนวนนักเรียนที่ส่งการบ้านได้ในหนึ่งงาน',
  'integer',
  28
)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  value_type = excluded.value_type,
  sort_order = excluded.sort_order;

insert into public.plan_features (plan_id, feature_id, enabled, limit_value)
select p.id, 'live_quiz.homework_active', true, case when p.id = 'free' then 1 else null end
from public.plans p
on conflict (plan_id, feature_id) do update set
  enabled = excluded.enabled,
  limit_value = excluded.limit_value,
  updated_at = now();

insert into public.plan_features (plan_id, feature_id, enabled, limit_value)
select p.id, 'live_quiz.homework_students', true, case when p.id = 'free' then 40 else 200 end
from public.plans p
on conflict (plan_id, feature_id) do update set
  enabled = excluded.enabled,
  limit_value = excluded.limit_value,
  updated_at = now();

-- 2. Tables --------------------------------------------------------------------------------

create table if not exists public.live_quiz_homework (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  set_id uuid references public.live_quiz_sets (id) on delete set null,
  library_code text,
  title text not null,
  questions jsonb not null,
  teacher_name text,
  due_at timestamptz not null,
  closed_at timestamptz,
  shuffle_questions boolean not null default true,
  shuffle_choices boolean not null default true,
  show_answers boolean not null default true,
  max_students integer not null,
  created_at timestamptz not null default now(),
  constraint live_quiz_homework_code_key unique (code),
  constraint live_quiz_homework_code_ok check (code ~ '^[1-9][0-9]{6}$'),
  constraint live_quiz_homework_title_ok check (char_length(btrim(title)) between 1 and 120),
  constraint live_quiz_homework_questions_ok check (public.live_quiz_questions_ok(questions)),
  constraint live_quiz_homework_teacher_ok check (teacher_name is null or char_length(teacher_name) between 1 and 40),
  constraint live_quiz_homework_students_ok check (max_students between 1 and 200)
);
create index if not exists live_quiz_homework_owner_idx on public.live_quiz_homework (owner_id, created_at desc);

create table if not exists public.live_quiz_homework_attempts (
  id uuid primary key default gen_random_uuid(),
  homework_id uuid not null references public.live_quiz_homework (id) on delete cascade,
  student_key text not null,
  nickname text not null,
  student_no integer,
  answers jsonb not null,
  times jsonb,
  score integer not null,
  total integer not null,
  replays integer not null default 0,
  submitted_at timestamptz not null default now(),
  constraint live_quiz_homework_attempts_student_key unique (homework_id, student_key),
  constraint live_quiz_homework_attempts_nickname_ok check (char_length(nickname) between 1 and 64),
  constraint live_quiz_homework_attempts_no_ok check (student_no is null or student_no between 1 and 99),
  constraint live_quiz_homework_attempts_answers_ok check (jsonb_typeof(answers) = 'array'),
  constraint live_quiz_homework_attempts_times_ok check (times is null or jsonb_typeof(times) = 'array')
);

alter table public.live_quiz_homework enable row level security;
alter table public.live_quiz_homework_attempts enable row level security;
revoke all on table public.live_quiz_homework from public, anon, authenticated;
revoke all on table public.live_quiz_homework_attempts from public, anon, authenticated;

-- 3. Helpers -------------------------------------------------------------------------------

-- The caller's homework limits: open homework at a time (null = no limit) and students each.
create or replace function public.live_quiz_homework_limits(out active_limit integer, out students_limit integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_found boolean;
  v_limit integer;
begin
  if coalesce(public.is_admin(), false) then
    active_limit := null;
    students_limit := 200;
    return;
  end if;
  select true, pf.limit_value::integer into v_found, v_limit
  from public.plan_features pf
  where pf.plan_id = public.current_user_plan_id() and pf.feature_id = 'live_quiz.homework_active' and pf.enabled = true;
  active_limit := case when v_found then v_limit else 1 end;
  v_found := false;
  select true, pf.limit_value::integer into v_found, v_limit
  from public.plan_features pf
  where pf.plan_id = public.current_user_plan_id() and pf.feature_id = 'live_quiz.homework_students' and pf.enabled = true;
  students_limit := least(greatest(case when v_found then coalesce(v_limit, 200) else 40 end, 1), 200);
end;
$$;

-- A due date the teacher may choose: at least 5 minutes ahead, at most 60 days ahead.
create or replace function public.live_quiz_homework_due_ok(p_due_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_due_at is not null
    and p_due_at >= pg_catalog.now() + interval '5 minutes'
    and p_due_at <= pg_catalog.now() + interval '60 days';
$$;

-- Fail when the caller already has as many open homework as the plan allows.
create or replace function public.live_quiz_homework_check_active(p_owner uuid, p_except uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limits record;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('live_quiz_homework:' || p_owner::text, 0));
  select * into v_limits from public.live_quiz_homework_limits();
  if v_limits.active_limit is not null and (
    select count(*) from public.live_quiz_homework h
    where h.owner_id = p_owner
      and h.closed_at is null
      and h.due_at > pg_catalog.now()
      and h.id is distinct from p_except
  ) >= v_limits.active_limit then
    raise exception 'Open homework limit reached (%)', v_limits.active_limit using errcode = '54000';
  end if;
end;
$$;

revoke all on function public.live_quiz_homework_limits() from public, anon, authenticated;
revoke all on function public.live_quiz_homework_due_ok(timestamptz) from public, anon, authenticated;
revoke all on function public.live_quiz_homework_check_active(uuid, uuid) from public, anon, authenticated;

-- 4. Teacher functions ---------------------------------------------------------------------

-- Give a set as homework: your own set (p_set_id) or a library set (p_library_code). Returns the code.
create or replace function public.live_quiz_homework_create(
  p_set_id uuid,
  p_library_code text,
  p_teacher_name text,
  p_due_at timestamptz,
  p_shuffle_questions boolean,
  p_shuffle_choices boolean,
  p_show_answers boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
  v_title text;
  v_questions jsonb;
  v_name text := nullif(pg_catalog.btrim(coalesce(p_teacher_name, '')), '');
  v_due timestamptz := coalesce(p_due_at, pg_catalog.now() + interval '7 days');
  v_limits record;
  v_code text;
  v_try integer := 0;
begin
  if (p_set_id is null) = (p_library_code is null) then
    raise exception 'Choose one question set' using errcode = '22023';
  end if;
  if p_set_id is not null then
    select s.title, s.questions into v_title, v_questions
    from public.live_quiz_sets s where s.id = p_set_id and s.owner_id = v_uid;
  else
    select l.title, l.questions into v_title, v_questions
    from public.live_quiz_library l
    where l.code = p_library_code and l.published_at is not null and l.hidden_at is null;
  end if;
  if v_questions is null then
    raise exception 'Question set not found' using errcode = 'P0002';
  end if;
  if not public.live_quiz_homework_due_ok(v_due) then
    raise exception 'Choose a due date' using errcode = '22023';
  end if;
  if v_name is not null and pg_catalog.char_length(v_name) > 40 then
    raise exception 'Name is too long' using errcode = '22023';
  end if;

  perform public.live_quiz_homework_check_active(v_uid);
  select * into v_limits from public.live_quiz_homework_limits();

  loop
    v_try := v_try + 1;
    v_code := (1000000 + pg_catalog.floor(pg_catalog.random() * 9000000))::integer::text;
    begin
      insert into public.live_quiz_homework (
        code, owner_id, set_id, library_code, title, questions, teacher_name, due_at,
        shuffle_questions, shuffle_choices, show_answers, max_students
      )
      values (
        v_code, v_uid, p_set_id, case when p_set_id is null then p_library_code end, v_title, v_questions,
        v_name, v_due, coalesce(p_shuffle_questions, true), coalesce(p_shuffle_choices, true),
        coalesce(p_show_answers, true), v_limits.students_limit
      );
      return v_code;
    exception when unique_violation then
      if v_try >= 10 then
        raise;
      end if;
    end;
  end loop;
end;
$$;

-- The caller's homework, newest first.
create or replace function public.live_quiz_homework_mine()
returns table (
  code text,
  title text,
  teacher_name text,
  due_at timestamptz,
  closed_at timestamptz,
  is_open boolean,
  students integer,
  max_students integer,
  question_count integer,
  show_answers boolean,
  shuffle_questions boolean,
  shuffle_choices boolean,
  set_id uuid,
  library_code text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select h.code, h.title, h.teacher_name, h.due_at, h.closed_at,
         h.closed_at is null and h.due_at > pg_catalog.now(),
         (select count(*)::integer from public.live_quiz_homework_attempts a where a.homework_id = h.id),
         h.max_students, pg_catalog.jsonb_array_length(h.questions)::integer,
         h.show_answers, h.shuffle_questions, h.shuffle_choices, h.set_id, h.library_code, h.created_at
  from public.live_quiz_homework h
  where h.owner_id = public.live_quiz_require_member()
  order by h.created_at desc
  limit 200;
$$;

-- Everything the teacher needs for the results page (questions with answers, every student).
create or replace function public.live_quiz_homework_results(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
  v_hw public.live_quiz_homework%rowtype;
begin
  select * into v_hw from public.live_quiz_homework h where h.code = p_code and h.owner_id = v_uid;
  if v_hw.id is null then
    return null;
  end if;
  return pg_catalog.jsonb_build_object(
    'code', v_hw.code,
    'title', v_hw.title,
    'teacher_name', v_hw.teacher_name,
    'due_at', v_hw.due_at,
    'closed_at', v_hw.closed_at,
    'is_open', v_hw.closed_at is null and v_hw.due_at > pg_catalog.now(),
    'max_students', v_hw.max_students,
    'show_answers', v_hw.show_answers,
    'shuffle_questions', v_hw.shuffle_questions,
    'shuffle_choices', v_hw.shuffle_choices,
    'created_at', v_hw.created_at,
    'questions', v_hw.questions,
    'attempts', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', a.id, 'nickname', a.nickname, 'student_no', a.student_no, 'answers', a.answers, 'times', a.times,
        'score', a.score, 'total', a.total, 'replays', a.replays, 'submitted_at', a.submitted_at
      ) order by a.submitted_at)
      from public.live_quiz_homework_attempts a where a.homework_id = v_hw.id
    ), '[]'::jsonb)
  );
end;
$$;

-- Change the due date and/or close (p_closed = true) or reopen (false) a homework.
create or replace function public.live_quiz_homework_update(p_code text, p_due_at timestamptz, p_closed boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
  v_hw public.live_quiz_homework%rowtype;
  v_due timestamptz;
  v_closed timestamptz;
begin
  select * into v_hw from public.live_quiz_homework h where h.code = p_code and h.owner_id = v_uid for update;
  if v_hw.id is null then
    return false;
  end if;
  v_due := coalesce(p_due_at, v_hw.due_at);
  if p_due_at is not null and not public.live_quiz_homework_due_ok(p_due_at) then
    raise exception 'Choose a due date' using errcode = '22023';
  end if;
  v_closed := case
    when p_closed is null then v_hw.closed_at
    when p_closed then coalesce(v_hw.closed_at, pg_catalog.now())
    else null
  end;
  -- Becoming open again (reopened, or a past due date moved forward) counts against the plan.
  if v_closed is null and v_due > pg_catalog.now()
     and not (v_hw.closed_at is null and v_hw.due_at > pg_catalog.now()) then
    perform public.live_quiz_homework_check_active(v_uid, v_hw.id);
  end if;
  update public.live_quiz_homework set due_at = v_due, closed_at = v_closed where id = v_hw.id;
  return true;
end;
$$;

create or replace function public.live_quiz_homework_delete(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
begin
  delete from public.live_quiz_homework h where h.code = p_code and h.owner_id = v_uid;
  return found;
end;
$$;

-- Remove one student's row (a wrong name, a joke entry). They may then send again.
create or replace function public.live_quiz_homework_remove_attempt(p_attempt_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
begin
  delete from public.live_quiz_homework_attempts a
  using public.live_quiz_homework h
  where a.id = p_attempt_id and h.id = a.homework_id and h.owner_id = v_uid;
  return found;
end;
$$;

-- 5. Student functions (no sign-up) ----------------------------------------------------------

-- What a student sees before and while doing the homework. Answers only when the teacher
-- shows answers; no questions at all once it is closed. Null when the code is unknown.
create or replace function public.live_quiz_homework_open(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hw public.live_quiz_homework%rowtype;
  v_open boolean;
begin
  if p_code is null or p_code !~ '^[1-9][0-9]{6}$' then
    return null;
  end if;
  select * into v_hw from public.live_quiz_homework h where h.code = p_code;
  if v_hw.id is null then
    return null;
  end if;
  v_open := v_hw.closed_at is null and v_hw.due_at > pg_catalog.now();
  return pg_catalog.jsonb_build_object(
    'code', v_hw.code,
    'title', v_hw.title,
    'teacher_name', v_hw.teacher_name,
    'due_at', v_hw.due_at,
    'is_open', v_open,
    'question_count', pg_catalog.jsonb_array_length(v_hw.questions),
    'show_answers', v_hw.show_answers,
    'shuffle_questions', v_hw.shuffle_questions,
    'shuffle_choices', v_hw.shuffle_choices,
    'questions', case when not v_open then '[]'::jsonb else coalesce((
      select pg_catalog.jsonb_agg(
        case when v_hw.show_answers then q else q - 'answer' end order by n
      )
      from pg_catalog.jsonb_array_elements(v_hw.questions) with ordinality as t(q, n)
    ), '[]'::jsonb) end
  );
end;
$$;

-- Send answers: p_answers[i] = the chosen choice index for question i (original order), or
-- null when skipped. p_times[i] = seconds spent on question i (optional; anything that is not
-- a whole number of seconds becomes null, and more than an hour counts as an hour). The first
-- send of a nickname + number is kept; later sends are replays.
create or replace function public.live_quiz_homework_submit(
  p_code text,
  p_nickname text,
  p_student_no integer,
  p_answers jsonb,
  p_times jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hw public.live_quiz_homework%rowtype;
  v_nick text := pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  v_key text;
  v_total integer;
  v_score integer := 0;
  v_right jsonb := '[]'::jsonb;
  v_correct jsonb := '[]'::jsonb;
  v_question jsonb;
  v_pick jsonb;
  v_ok boolean;
  v_index integer;
  v_first boolean := true;
  v_times jsonb := null;
  v_time jsonb;
begin
  if p_code is null or p_code !~ '^[1-9][0-9]{6}$' then
    raise exception 'Homework not found' using errcode = 'P0002';
  end if;
  select * into v_hw from public.live_quiz_homework h where h.code = p_code;
  if v_hw.id is null then
    raise exception 'Homework not found' using errcode = 'P0002';
  end if;
  -- One send at a time per homework, so the student cap holds.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('live_quiz_homework_submit:' || v_hw.id::text, 0));
  if not (v_hw.closed_at is null and v_hw.due_at > pg_catalog.now()) then
    raise exception 'Homework is closed' using errcode = '55000';
  end if;
  if pg_catalog.char_length(v_nick) not between 1 and 64 or v_nick ~ '[[:cntrl:]]' then
    raise exception 'Type a nickname' using errcode = '22023';
  end if;
  if p_student_no is not null and p_student_no not between 1 and 99 then
    raise exception 'Class number is 1-99' using errcode = '22023';
  end if;
  v_total := pg_catalog.jsonb_array_length(v_hw.questions);
  if p_answers is null or pg_catalog.jsonb_typeof(p_answers) <> 'array' or pg_catalog.jsonb_array_length(p_answers) <> v_total then
    raise exception 'Answers do not match the homework' using errcode = '22023';
  end if;

  for v_index in 0 .. v_total - 1 loop
    v_question := v_hw.questions -> v_index;
    v_pick := p_answers -> v_index;
    if pg_catalog.jsonb_typeof(v_pick) = 'null' then
      v_ok := false;
    elsif pg_catalog.jsonb_typeof(v_pick) = 'number'
      and (v_pick #>> '{}') ~ '^[0-9]+$'
      and (v_pick #>> '{}')::integer < pg_catalog.jsonb_array_length(v_question -> 'choices') then
      v_ok := (v_pick #>> '{}')::integer = (v_question ->> 'answer')::integer;
    else
      raise exception 'Answers do not match the homework' using errcode = '22023';
    end if;
    if v_ok then
      v_score := v_score + 1;
    end if;
    v_right := v_right || pg_catalog.to_jsonb(v_ok);
    v_correct := v_correct || pg_catalog.to_jsonb((v_question ->> 'answer')::integer);
  end loop;

  if p_times is not null and pg_catalog.jsonb_typeof(p_times) = 'array' and pg_catalog.jsonb_array_length(p_times) = v_total then
    v_times := '[]'::jsonb;
    for v_index in 0 .. v_total - 1 loop
      v_time := p_times -> v_index;
      if pg_catalog.jsonb_typeof(v_time) = 'number' and (v_time #>> '{}') ~ '^[0-9]{1,9}$' then
        v_times := v_times || pg_catalog.to_jsonb(least((v_time #>> '{}')::integer, 3600));
      else
        v_times := v_times || 'null'::jsonb;
      end if;
    end loop;
  end if;

  v_key := pg_catalog.lower(v_nick) || '#' || coalesce(p_student_no::text, '');
  update public.live_quiz_homework_attempts a set replays = a.replays + 1
  where a.homework_id = v_hw.id and a.student_key = v_key;
  if found then
    v_first := false;
  else
    if (select count(*) from public.live_quiz_homework_attempts a where a.homework_id = v_hw.id) >= v_hw.max_students then
      raise exception 'Homework is full (%)', v_hw.max_students using errcode = '54000';
    end if;
    insert into public.live_quiz_homework_attempts (homework_id, student_key, nickname, student_no, answers, times, score, total)
    values (v_hw.id, v_key, v_nick, p_student_no, p_answers, v_times, v_score, v_total);
  end if;

  return pg_catalog.jsonb_build_object(
    'score', v_score,
    'total', v_total,
    'first', v_first,
    'right', case when v_hw.show_answers then v_right end,
    'correct', case when v_hw.show_answers then v_correct end
  );
end;
$$;

-- 6. Privileges ------------------------------------------------------------------------------

revoke all on function public.live_quiz_homework_create(uuid, text, text, timestamptz, boolean, boolean, boolean) from public, anon;
revoke all on function public.live_quiz_homework_mine() from public, anon;
revoke all on function public.live_quiz_homework_results(text) from public, anon;
revoke all on function public.live_quiz_homework_update(text, timestamptz, boolean) from public, anon;
revoke all on function public.live_quiz_homework_delete(text) from public, anon;
revoke all on function public.live_quiz_homework_remove_attempt(uuid) from public, anon;
revoke all on function public.live_quiz_homework_open(text) from public;
revoke all on function public.live_quiz_homework_submit(text, text, integer, jsonb, jsonb) from public;

grant execute on function public.live_quiz_homework_create(uuid, text, text, timestamptz, boolean, boolean, boolean) to authenticated;
grant execute on function public.live_quiz_homework_mine() to authenticated;
grant execute on function public.live_quiz_homework_results(text) to authenticated;
grant execute on function public.live_quiz_homework_update(text, timestamptz, boolean) to authenticated;
grant execute on function public.live_quiz_homework_delete(text) to authenticated;
grant execute on function public.live_quiz_homework_remove_attempt(uuid) to authenticated;
grant execute on function public.live_quiz_homework_open(text) to anon, authenticated;
grant execute on function public.live_quiz_homework_submit(text, text, integer, jsonb, jsonb) to anon, authenticated;
