-- 071: "เกมจากเพื่อนครู" - a public library of question sets that teachers share. ADDITIVE:
-- new tables and functions, two nullable columns on live_quiz_sets, one new plan capability.
-- No price, plan, existing feature or existing row is changed.
--
-- WHY
--   Owner decisions (3 Dec 2026): teachers submit their own question sets to a public
--   library; the owner approves each one before it appears; anyone can browse and play;
--   members can like and report; copying a set into your own account is a paid-plan benefit
--   (for library sets and for private share links alike).
--
-- WHAT THIS ADDS
--   features / plan_features: 'live_quiz.copy_shared' (boolean) - enabled on every plan
--     except 'free'. Shown on the paid plan cards like the other live quiz benefits.
--   public.live_quiz_sets.subject / .grade (nullable): optional on a private set, required to
--     submit to the library. Subjects: thai english math science social art other.
--     Grades: k (kindergarten), p1-p6, m1-m6.
--   public.live_quiz_library: one row per submitted set. It keeps TWO copies:
--     the published copy (title, questions, ... shown to everyone once approved) and the
--     submitted copy (sub_*) waiting for review. Editing the private set never changes the
--     published copy; the teacher sends an update, which waits for review again while the
--     approved copy stays up. No direct access for anyone; only the functions below.
--   public.live_quiz_library_plays (per set per day), _likes (one per member per set),
--     _reports (one open report per member per set). No direct access.
--   Functions (all security definer, search_path ''):
--     members (signed in, not anonymous): live_quiz_library_submit, _withdraw, _mine, _like,
--       _report, live_quiz_copy (needs 'live_quiz.copy_shared' or staff)
--     anyone: live_quiz_library_list, _get (published, not hidden), _play (play counter)
--     staff only (is_admin()): live_quiz_library_admin_counts, _queue, _review,
--       _published, _set_hidden, _open_reports, _resolve_report
--
-- ROLLBACK
--   supabase/rollbacks/20261021090000_071_live_quiz_library.rollback.sql (drops the library
--   tables, so every submission, like and report is deleted; private sets are kept, only
--   their subject/grade columns go).
--
-- APPLY (not applied by this repository; run by the project owner)
--   staging first; supabase db push --dry-run must list only this file; then
--   supabase/verification/071-verify.sql (every row ok = true).

set local lock_timeout = '5s';

-- 1. Plan capability: copy a shared set into your own account ---------------------------

insert into public.features (id, name, description, value_type, sort_order)
values (
  'live_quiz.copy_shared',
  'คัดลอกเกมจากเพื่อนครูไปแก้',
  'เก็บชุดคำถามที่เพื่อนครูแชร์ไว้เป็นของตัวเอง แล้วแก้ได้ตามใจ',
  'boolean',
  26
)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  value_type = excluded.value_type,
  sort_order = excluded.sort_order;

insert into public.plan_features (plan_id, feature_id, enabled, limit_value)
select p.id, 'live_quiz.copy_shared', p.id <> 'free', null
from public.plans p
on conflict (plan_id, feature_id) do update set
  enabled = excluded.enabled,
  limit_value = excluded.limit_value,
  updated_at = now();

-- 2. Subject and grade -------------------------------------------------------------------

create or replace function public.live_quiz_subject_ok(p_subject text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_subject in ('thai', 'english', 'math', 'science', 'social', 'art', 'other'), false);
$$;

create or replace function public.live_quiz_grade_ok(p_grade text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_grade ~ '^(k|p[1-6]|m[1-6])$', false);
$$;

revoke all on function public.live_quiz_subject_ok(text) from public, anon;
revoke all on function public.live_quiz_grade_ok(text) from public, anon;
grant execute on function public.live_quiz_subject_ok(text) to authenticated, service_role;
grant execute on function public.live_quiz_grade_ok(text) to authenticated, service_role;

alter table public.live_quiz_sets add column if not exists subject text;
alter table public.live_quiz_sets add column if not exists grade text;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint
                 where conrelid = 'public.live_quiz_sets'::regclass and conname = 'live_quiz_sets_subject_ok') then
    alter table public.live_quiz_sets
      add constraint live_quiz_sets_subject_ok check (subject is null or public.live_quiz_subject_ok(subject));
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint
                 where conrelid = 'public.live_quiz_sets'::regclass and conname = 'live_quiz_sets_grade_ok') then
    alter table public.live_quiz_sets
      add constraint live_quiz_sets_grade_ok check (grade is null or public.live_quiz_grade_ok(grade));
  end if;
end;
$$;

-- 3. Library tables ----------------------------------------------------------------------

create table if not exists public.live_quiz_library (
  set_id uuid primary key references public.live_quiz_sets(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  code text not null,
  -- Published copy (null until the first approval).
  title text,
  questions jsonb,
  subject text,
  grade text,
  creator_name text,
  published_at timestamptz,
  approved_at timestamptz,
  hidden_at timestamptz,
  -- Submitted copy waiting for review (kept after a rejection so both sides can see it).
  sub_title text,
  sub_questions jsonb,
  sub_subject text,
  sub_grade text,
  sub_creator_name text,
  submitted_at timestamptz,
  review_status text,
  reject_reason text,
  reject_note text,
  reviewed_at timestamptz,
  play_count integer not null default 0,
  like_count integer not null default 0,
  created_at timestamptz not null default now(),
  constraint live_quiz_library_code_format check (code ~ '^[0-9a-f]{12}$'),
  constraint live_quiz_library_review_status check (review_status is null or review_status in ('pending', 'rejected')),
  constraint live_quiz_library_published_complete check (
    published_at is null
    or (title is not null and questions is not null and subject is not null and grade is not null)
  ),
  constraint live_quiz_library_submission_complete check (
    review_status is null
    or (sub_title is not null and sub_questions is not null and sub_subject is not null and sub_grade is not null)
  ),
  constraint live_quiz_library_title_length check (title is null or char_length(btrim(title)) between 1 and 120),
  constraint live_quiz_library_sub_title_length check (sub_title is null or char_length(btrim(sub_title)) between 1 and 120),
  constraint live_quiz_library_questions_ok check (questions is null or public.live_quiz_questions_ok(questions)),
  constraint live_quiz_library_sub_questions_ok check (sub_questions is null or public.live_quiz_questions_ok(sub_questions)),
  constraint live_quiz_library_subject_ok check (subject is null or public.live_quiz_subject_ok(subject)),
  constraint live_quiz_library_sub_subject_ok check (sub_subject is null or public.live_quiz_subject_ok(sub_subject)),
  constraint live_quiz_library_grade_ok check (grade is null or public.live_quiz_grade_ok(grade)),
  constraint live_quiz_library_sub_grade_ok check (sub_grade is null or public.live_quiz_grade_ok(sub_grade)),
  constraint live_quiz_library_creator_length check (creator_name is null or char_length(btrim(creator_name)) between 1 and 40),
  constraint live_quiz_library_sub_creator_length check (sub_creator_name is null or char_length(btrim(sub_creator_name)) between 1 and 40),
  constraint live_quiz_library_reject_reason check (
    reject_reason is null
    or reject_reason in ('wrong_answer', 'typo', 'unsuitable', 'duplicate', 'too_short', 'copyright', 'other')
  ),
  constraint live_quiz_library_reject_note_length check (reject_note is null or char_length(reject_note) <= 500),
  constraint live_quiz_library_counts check (play_count >= 0 and like_count >= 0)
);

create unique index if not exists live_quiz_library_code_key on public.live_quiz_library (code);
create index if not exists idx_live_quiz_library_published
  on public.live_quiz_library (published_at desc) where published_at is not null and hidden_at is null;
create index if not exists idx_live_quiz_library_pending
  on public.live_quiz_library (submitted_at) where review_status = 'pending';
create index if not exists idx_live_quiz_library_owner on public.live_quiz_library (owner_id);

create table if not exists public.live_quiz_library_plays (
  set_id uuid not null references public.live_quiz_library(set_id) on delete cascade,
  day date not null,
  plays integer not null default 0 check (plays >= 0),
  primary key (set_id, day)
);

create table if not exists public.live_quiz_library_likes (
  set_id uuid not null references public.live_quiz_library(set_id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (set_id, user_id)
);
create index if not exists idx_live_quiz_library_likes_user on public.live_quiz_library_likes (user_id);

create table if not exists public.live_quiz_library_reports (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.live_quiz_library(set_id) on delete cascade,
  reporter_id uuid references public.profiles(id) on delete set null,
  reason text not null check (reason in ('wrong_answer', 'unsuitable', 'copyright', 'other')),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution text check (resolution is null or resolution in ('kept', 'hidden'))
);
create unique index if not exists live_quiz_library_reports_open_key
  on public.live_quiz_library_reports (set_id, reporter_id) where resolved_at is null;
create index if not exists idx_live_quiz_library_reports_open
  on public.live_quiz_library_reports (created_at) where resolved_at is null;

alter table public.live_quiz_library enable row level security;
alter table public.live_quiz_library_plays enable row level security;
alter table public.live_quiz_library_likes enable row level security;
alter table public.live_quiz_library_reports enable row level security;
revoke all on table public.live_quiz_library from public, anon, authenticated;
revoke all on table public.live_quiz_library_plays from public, anon, authenticated;
revoke all on table public.live_quiz_library_likes from public, anon, authenticated;
revoke all on table public.live_quiz_library_reports from public, anon, authenticated;

-- 4. Helpers -----------------------------------------------------------------------------

-- The signed-in, non-anonymous member calling a function; raises otherwise.
create or replace function public.live_quiz_require_member()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

create or replace function public.live_quiz_require_staff()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Staff only' using errcode = '42501';
  end if;
end;
$$;

-- The picture of the first question that has one (the card cover), or null.
create or replace function public.live_quiz_cover(p_questions jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select q ->> 'pic'
  from pg_catalog.jsonb_array_elements(case when pg_catalog.jsonb_typeof(p_questions) = 'array' then p_questions else '[]'::jsonb end)
    with ordinality as t(q, n)
  where pg_catalog.jsonb_typeof(q -> 'pic') = 'string'
    and pg_catalog.char_length(q ->> 'pic') between 1 and 16
  order by n
  limit 1;
$$;

revoke all on function public.live_quiz_require_member() from public, anon, authenticated;
revoke all on function public.live_quiz_require_staff() from public, anon, authenticated;
revoke all on function public.live_quiz_cover(jsonb) from public, anon, authenticated;

-- 5. Member functions --------------------------------------------------------------------

-- Send a set (or an update of it) for review. Returns the library code.
create or replace function public.live_quiz_library_submit(
  p_set_id uuid,
  p_subject text,
  p_grade text,
  p_creator_name text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
  v_owner uuid;
  v_title text;
  v_questions jsonb;
  v_name text := nullif(pg_catalog.btrim(coalesce(p_creator_name, '')), '');
  v_code text;
  v_try integer := 0;
begin
  if not public.live_quiz_subject_ok(p_subject) then
    raise exception 'Choose a subject' using errcode = '22023';
  end if;
  if not public.live_quiz_grade_ok(p_grade) then
    raise exception 'Choose a grade' using errcode = '22023';
  end if;
  if v_name is not null and pg_catalog.char_length(v_name) > 40 then
    raise exception 'Name is too long' using errcode = '22023';
  end if;

  select s.owner_id, s.title, s.questions into v_owner, v_title, v_questions
  from public.live_quiz_sets s
  where s.id = p_set_id
  for update;
  if v_owner is null or v_owner <> v_uid then
    raise exception 'Question set not found' using errcode = 'P0002';
  end if;

  update public.live_quiz_sets set subject = p_subject, grade = p_grade where id = p_set_id;

  loop
    v_try := v_try + 1;
    begin
      insert into public.live_quiz_library as l (
        set_id, owner_id, code, sub_title, sub_questions, sub_subject, sub_grade, sub_creator_name,
        submitted_at, review_status
      )
      values (
        p_set_id, v_uid,
        pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 12),
        v_title, v_questions, p_subject, p_grade, v_name, pg_catalog.now(), 'pending'
      )
      on conflict (set_id) do update set
        sub_title = excluded.sub_title,
        sub_questions = excluded.sub_questions,
        sub_subject = excluded.sub_subject,
        sub_grade = excluded.sub_grade,
        sub_creator_name = excluded.sub_creator_name,
        submitted_at = excluded.submitted_at,
        review_status = 'pending',
        reject_reason = null,
        reject_note = null,
        reviewed_at = null
      returning l.code into v_code;
      return v_code;
    exception when unique_violation then
      if v_try >= 5 then
        raise;
      end if;
    end;
  end loop;
end;
$$;

-- Take a set out of the library (published copy, pending update, likes and reports).
create or replace function public.live_quiz_library_withdraw(p_set_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
begin
  delete from public.live_quiz_library where set_id = p_set_id and owner_id = v_uid;
  return found;
end;
$$;

-- The caller's own sets in the library, with their review state.
create or replace function public.live_quiz_library_mine()
returns table (
  set_id uuid,
  code text,
  published boolean,
  hidden boolean,
  review_status text,
  reject_reason text,
  reject_note text,
  approved_at timestamptz,
  subject text,
  grade text,
  creator_name text,
  play_count integer,
  like_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
begin
  return query
  select l.set_id, l.code, l.published_at is not null, l.hidden_at is not null, l.review_status,
         l.reject_reason, l.reject_note, l.approved_at,
         coalesce(l.sub_subject, l.subject), coalesce(l.sub_grade, l.grade),
         case when l.review_status is not null then l.sub_creator_name else l.creator_name end,
         l.play_count, l.like_count
  from public.live_quiz_library l
  where l.owner_id = v_uid;
end;
$$;

create or replace function public.live_quiz_library_like(p_code text, p_on boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
  v_set uuid;
  v_changed integer;
  v_count integer;
begin
  select l.set_id into v_set
  from public.live_quiz_library l
  where l.code = p_code and l.published_at is not null and l.hidden_at is null
  for update;
  if v_set is null then
    raise exception 'Question set not found' using errcode = 'P0002';
  end if;

  if coalesce(p_on, false) then
    insert into public.live_quiz_library_likes (set_id, user_id) values (v_set, v_uid) on conflict do nothing;
    get diagnostics v_changed = row_count;
    update public.live_quiz_library set like_count = like_count + v_changed where set_id = v_set
    returning like_count into v_count;
  else
    delete from public.live_quiz_library_likes where set_id = v_set and user_id = v_uid;
    get diagnostics v_changed = row_count;
    update public.live_quiz_library set like_count = greatest(like_count - v_changed, 0) where set_id = v_set
    returning like_count into v_count;
  end if;
  return v_count;
end;
$$;

create or replace function public.live_quiz_library_report(p_code text, p_reason text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
  v_set uuid;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
begin
  if p_reason is null or p_reason not in ('wrong_answer', 'unsuitable', 'copyright', 'other') then
    raise exception 'Choose a reason' using errcode = '22023';
  end if;
  if v_note is not null and pg_catalog.char_length(v_note) > 500 then
    raise exception 'Note is too long' using errcode = '22023';
  end if;
  select l.set_id into v_set
  from public.live_quiz_library l
  where l.code = p_code and l.published_at is not null and l.hidden_at is null;
  if v_set is null then
    raise exception 'Question set not found' using errcode = 'P0002';
  end if;
  insert into public.live_quiz_library_reports (set_id, reporter_id, reason, note)
  values (v_set, v_uid, p_reason, v_note)
  on conflict (set_id, reporter_id) where resolved_at is null do nothing;
end;
$$;

-- Copy a library set (by its library code) or a privately shared set (by its share code)
-- into the caller's own sets. Paid plans and staff only. The set limit still applies.
create or replace function public.live_quiz_copy(p_code text, p_suffix text default ' (สำเนา)')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.live_quiz_require_member();
  v_title text;
  v_questions jsonb;
  v_subject text;
  v_grade text;
  v_suffix text := pg_catalog.left(coalesce(p_suffix, ''), 20);
  v_id uuid;
begin
  if not (coalesce(public.is_admin(), false) or public.has_feature('live_quiz.copy_shared')) then
    raise exception 'Copying needs a paid plan' using errcode = '42501';
  end if;
  if p_code is null or p_code !~ '^[0-9a-f]{12}$' then
    raise exception 'Question set not found' using errcode = 'P0002';
  end if;

  select l.title, l.questions, l.subject, l.grade into v_title, v_questions, v_subject, v_grade
  from public.live_quiz_library l
  where l.code = p_code and l.published_at is not null and l.hidden_at is null;
  if v_title is null then
    select s.title, s.questions, s.subject, s.grade into v_title, v_questions, v_subject, v_grade
    from public.live_quiz_sets s
    where s.share_code = p_code;
  end if;
  if v_title is null then
    raise exception 'Question set not found' using errcode = 'P0002';
  end if;

  v_title := pg_catalog.left(pg_catalog.btrim(v_title), 120 - pg_catalog.char_length(v_suffix)) || v_suffix;
  insert into public.live_quiz_sets (owner_id, title, questions, subject, grade)
  values (v_uid, v_title, v_questions, v_subject, v_grade)
  returning id into v_id;
  return v_id;
end;
$$;

-- 6. Public functions --------------------------------------------------------------------

create or replace function public.live_quiz_library_list(
  p_query text default null,
  p_subject text default null,
  p_grade text default null,
  p_sort text default 'new',
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  code text,
  title text,
  subject text,
  grade text,
  question_count integer,
  creator_name text,
  cover text,
  play_count integer,
  like_count integer,
  week_plays integer,
  published_at timestamptz,
  total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with term as (
    select case
      when pg_catalog.char_length(pg_catalog.btrim(coalesce(p_query, ''))) between 1 and 60 then
        '%' || pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(
          pg_catalog.btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    end as pattern
  ),
  base as (
    select l.*,
      coalesce((
        select sum(p.plays)::integer from public.live_quiz_library_plays p
        where p.set_id = l.set_id and p.day > current_date - 7
      ), 0) as week
    from public.live_quiz_library l, term
    where l.published_at is not null
      and l.hidden_at is null
      and (p_subject is null or l.subject = p_subject)
      and (p_grade is null or l.grade = p_grade)
      and (term.pattern is null or l.title ilike term.pattern or l.questions::text ilike term.pattern)
  )
  select b.code, b.title, b.subject, b.grade, pg_catalog.jsonb_array_length(b.questions)::integer,
         b.creator_name, public.live_quiz_cover(b.questions), b.play_count, b.like_count, b.week,
         b.published_at, count(*) over ()
  from base b
  order by
    case when p_sort = 'popular' then b.play_count + 5 * b.like_count end desc nulls last,
    case when p_sort = 'week' then b.week end desc nulls last,
    b.published_at desc,
    b.code
  limit least(greatest(coalesce(p_limit, 24), 1), 60)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
$$;

create or replace function public.live_quiz_library_get(p_code text)
returns table (
  code text,
  title text,
  questions jsonb,
  subject text,
  grade text,
  question_count integer,
  creator_name text,
  cover text,
  play_count integer,
  like_count integer,
  published_at timestamptz,
  liked boolean,
  can_copy boolean,
  is_mine boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.code, l.title, l.questions, l.subject, l.grade,
         pg_catalog.jsonb_array_length(l.questions)::integer, l.creator_name,
         public.live_quiz_cover(l.questions), l.play_count, l.like_count, l.published_at,
         exists (select 1 from public.live_quiz_library_likes k where k.set_id = l.set_id and k.user_id = auth.uid()),
         coalesce(
           auth.uid() is not null
           and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
           and (coalesce(public.is_admin(), false) or public.has_feature('live_quiz.copy_shared')),
           false
         ),
         coalesce(l.owner_id = auth.uid(), false)
  from public.live_quiz_library l
  where p_code ~ '^[0-9a-f]{12}$'
    and l.code = p_code
    and l.published_at is not null
    and l.hidden_at is null;
$$;

-- Count one play (the page calls it once per visit). Unknown codes are ignored.
create or replace function public.live_quiz_library_play(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_set uuid;
begin
  select l.set_id into v_set
  from public.live_quiz_library l
  where p_code ~ '^[0-9a-f]{12}$' and l.code = p_code and l.published_at is not null and l.hidden_at is null;
  if v_set is null then
    return;
  end if;
  update public.live_quiz_library set play_count = play_count + 1 where set_id = v_set;
  insert into public.live_quiz_library_plays (set_id, day, plays)
  values (v_set, current_date, 1)
  on conflict (set_id, day) do update set plays = public.live_quiz_library_plays.plays + 1;
end;
$$;

-- 7. Staff functions ---------------------------------------------------------------------

create or replace function public.live_quiz_library_admin_counts()
returns table (pending integer, reports integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.live_quiz_require_staff();
  return query
  select (select count(*)::integer from public.live_quiz_library where review_status = 'pending'),
         (select count(distinct r.set_id)::integer from public.live_quiz_library_reports r where r.resolved_at is null);
end;
$$;

create or replace function public.live_quiz_library_queue()
returns table (
  set_id uuid,
  code text,
  owner_name text,
  owner_email text,
  title text,
  questions jsonb,
  subject text,
  grade text,
  creator_name text,
  submitted_at timestamptz,
  is_update boolean,
  published_title text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.live_quiz_require_staff();
  return query
  select l.set_id, l.code, p.full_name, p.email, l.sub_title, l.sub_questions, l.sub_subject, l.sub_grade,
         l.sub_creator_name, l.submitted_at, l.published_at is not null, l.title
  from public.live_quiz_library l
  left join public.profiles p on p.id = l.owner_id
  where l.review_status = 'pending'
  order by l.submitted_at, l.set_id;
end;
$$;

create or replace function public.live_quiz_library_review(
  p_set_id uuid,
  p_approve boolean,
  p_reason text default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
begin
  perform public.live_quiz_require_staff();
  perform 1 from public.live_quiz_library where set_id = p_set_id and review_status = 'pending' for update;
  if not found then
    raise exception 'Nothing waiting for review' using errcode = 'P0002';
  end if;

  if coalesce(p_approve, false) then
    update public.live_quiz_library set
      title = sub_title,
      questions = sub_questions,
      subject = sub_subject,
      grade = sub_grade,
      creator_name = sub_creator_name,
      published_at = coalesce(published_at, pg_catalog.now()),
      approved_at = pg_catalog.now(),
      hidden_at = null,
      sub_title = null,
      sub_questions = null,
      sub_subject = null,
      sub_grade = null,
      sub_creator_name = null,
      review_status = null,
      reject_reason = null,
      reject_note = null,
      reviewed_at = pg_catalog.now()
    where set_id = p_set_id;
  else
    if p_reason is null or p_reason not in ('wrong_answer', 'typo', 'unsuitable', 'duplicate', 'too_short', 'copyright', 'other') then
      raise exception 'Choose a reason' using errcode = '22023';
    end if;
    if v_note is not null and pg_catalog.char_length(v_note) > 500 then
      raise exception 'Note is too long' using errcode = '22023';
    end if;
    update public.live_quiz_library set
      review_status = 'rejected',
      reject_reason = p_reason,
      reject_note = v_note,
      reviewed_at = pg_catalog.now()
    where set_id = p_set_id;
  end if;
end;
$$;

-- Everything currently in the library (published), newest first, for staff housekeeping.
create or replace function public.live_quiz_library_published(p_limit integer default 100, p_offset integer default 0)
returns table (
  set_id uuid,
  code text,
  title text,
  subject text,
  grade text,
  question_count integer,
  creator_name text,
  owner_email text,
  hidden boolean,
  play_count integer,
  like_count integer,
  open_reports integer,
  published_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.live_quiz_require_staff();
  return query
  select l.set_id, l.code, l.title, l.subject, l.grade, pg_catalog.jsonb_array_length(l.questions)::integer,
         l.creator_name, p.email, l.hidden_at is not null, l.play_count, l.like_count,
         (select count(*)::integer from public.live_quiz_library_reports r where r.set_id = l.set_id and r.resolved_at is null),
         l.published_at
  from public.live_quiz_library l
  left join public.profiles p on p.id = l.owner_id
  where l.published_at is not null
  order by l.published_at desc, l.set_id
  limit least(greatest(coalesce(p_limit, 100), 1), 500)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.live_quiz_library_set_hidden(p_set_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.live_quiz_require_staff();
  update public.live_quiz_library
  set hidden_at = case when coalesce(p_hidden, false) then coalesce(hidden_at, pg_catalog.now()) end
  where set_id = p_set_id and published_at is not null;
  if not found then
    raise exception 'Question set not found' using errcode = 'P0002';
  end if;
  if coalesce(p_hidden, false) then
    update public.live_quiz_library_reports
    set resolved_at = pg_catalog.now(), resolution = 'hidden'
    where set_id = p_set_id and resolved_at is null;
  end if;
end;
$$;

create or replace function public.live_quiz_library_open_reports()
returns table (
  report_id uuid,
  set_id uuid,
  code text,
  title text,
  reason text,
  note text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.live_quiz_require_staff();
  return query
  select r.id, r.set_id, l.code, l.title, r.reason, r.note, r.created_at
  from public.live_quiz_library_reports r
  join public.live_quiz_library l on l.set_id = r.set_id
  where r.resolved_at is null
  order by r.created_at, r.id;
end;
$$;

-- Keep the set up and close this report (hiding a set closes all its reports instead).
create or replace function public.live_quiz_library_resolve_report(p_report_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.live_quiz_require_staff();
  update public.live_quiz_library_reports
  set resolved_at = pg_catalog.now(), resolution = 'kept'
  where id = p_report_id and resolved_at is null;
  if not found then
    raise exception 'Report not found' using errcode = 'P0002';
  end if;
end;
$$;

-- 8. Privileges --------------------------------------------------------------------------

revoke all on function public.live_quiz_library_submit(uuid, text, text, text) from public, anon;
revoke all on function public.live_quiz_library_withdraw(uuid) from public, anon;
revoke all on function public.live_quiz_library_mine() from public, anon;
revoke all on function public.live_quiz_library_like(text, boolean) from public, anon;
revoke all on function public.live_quiz_library_report(text, text, text) from public, anon;
revoke all on function public.live_quiz_copy(text, text) from public, anon;
revoke all on function public.live_quiz_library_list(text, text, text, text, integer, integer) from public;
revoke all on function public.live_quiz_library_get(text) from public;
revoke all on function public.live_quiz_library_play(text) from public;
revoke all on function public.live_quiz_library_admin_counts() from public, anon;
revoke all on function public.live_quiz_library_queue() from public, anon;
revoke all on function public.live_quiz_library_review(uuid, boolean, text, text) from public, anon;
revoke all on function public.live_quiz_library_published(integer, integer) from public, anon;
revoke all on function public.live_quiz_library_set_hidden(uuid, boolean) from public, anon;
revoke all on function public.live_quiz_library_open_reports() from public, anon;
revoke all on function public.live_quiz_library_resolve_report(uuid) from public, anon;

grant execute on function public.live_quiz_library_submit(uuid, text, text, text) to authenticated;
grant execute on function public.live_quiz_library_withdraw(uuid) to authenticated;
grant execute on function public.live_quiz_library_mine() to authenticated;
grant execute on function public.live_quiz_library_like(text, boolean) to authenticated;
grant execute on function public.live_quiz_library_report(text, text, text) to authenticated;
grant execute on function public.live_quiz_copy(text, text) to authenticated;
grant execute on function public.live_quiz_library_list(text, text, text, text, integer, integer) to anon, authenticated;
grant execute on function public.live_quiz_library_get(text) to anon, authenticated;
grant execute on function public.live_quiz_library_play(text) to anon, authenticated;
grant execute on function public.live_quiz_library_admin_counts() to authenticated;
grant execute on function public.live_quiz_library_queue() to authenticated;
grant execute on function public.live_quiz_library_review(uuid, boolean, text, text) to authenticated;
grant execute on function public.live_quiz_library_published(integer, integer) to authenticated;
grant execute on function public.live_quiz_library_set_hidden(uuid, boolean) to authenticated;
grant execute on function public.live_quiz_library_open_reports() to authenticated;
grant execute on function public.live_quiz_library_resolve_report(uuid) to authenticated;
