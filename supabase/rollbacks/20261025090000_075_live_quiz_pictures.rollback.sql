-- Rollback 075 (pictures for "สร้างเกมเอง").
-- Restores the 069 question check, drops the storage policies and the new functions, and removes
-- the live_quiz.media_max feature rows. The live-quiz-media bucket and any uploaded files are
-- KEPT (Supabase does not allow deleting stored files from SQL); remove them in the dashboard
-- (Storage -> live-quiz-media) if wanted. Questions saved with pictures stay valid under the
-- 069 check (it ignores the picture keys); the website then simply stops showing them only
-- after its code is rolled back too.

set local lock_timeout = '5s';

-- 1. The 069 question check (exact body).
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

-- 2. Storage policies.
drop policy if exists "live_quiz_media_owner_insert" on storage.objects;
drop policy if exists "live_quiz_media_owner_select" on storage.objects;
drop policy if exists "live_quiz_media_owner_delete" on storage.objects;

-- 3. New functions.
drop function if exists public.live_quiz_library_covers(text[]);
drop function if exists public.live_quiz_media_quota();
drop function if exists public.live_quiz_media_can_upload(text);
drop function if exists public.live_quiz_media_limit();
drop function if exists public.live_quiz_media_path_ok(text);

-- 4. Feature rows.
delete from public.plan_features where feature_id = 'live_quiz.media_max';
delete from public.features where id = 'live_quiz.media_max';
