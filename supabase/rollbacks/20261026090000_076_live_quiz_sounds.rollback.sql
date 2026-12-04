-- Rollback 076 (sounds for "สร้างเกมเอง").
-- Restores the 075 upload check and question check (exact bodies), the WebP/JPEG-only bucket and
-- the 075 feature text, then drops live_quiz_sound_path_ok. Uploaded MP3 files are KEPT (remove
-- them in the dashboard if wanted). Questions saved with sound keys stay valid under the 075 check
-- (it ignores unknown keys); the website stops playing them once its code is rolled back too.

set local lock_timeout = '5s';

-- 1. 075 upload check (exact body).
create or replace function public.live_quiz_media_can_upload(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_used integer;
begin
  if v_uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    return false;
  end if;
  if not public.live_quiz_media_path_ok(p_name) then
    return false;
  end if;
  select pg_catalog.count(*)::integer into v_used
  from storage.objects o
  where o.bucket_id = 'live-quiz-media' and o.owner_id = v_uid::text;
  return v_used < public.live_quiz_media_limit();
end;
$$;


revoke all on function public.live_quiz_media_can_upload(text) from public, anon;
grant execute on function public.live_quiz_media_can_upload(text) to authenticated, service_role;

-- 2. 075 question check (exact body).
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
  v_covers integer := 0;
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

    -- 075: optional pictures.
    if v_question ? 'img' then
      if pg_catalog.jsonb_typeof(v_question -> 'img') is distinct from 'string'
        or not public.live_quiz_media_path_ok(v_question ->> 'img') then
        return false;
      end if;
    end if;

    if v_question ? 'imgs' then
      if pg_catalog.jsonb_typeof(v_question -> 'imgs') is distinct from 'array'
        or pg_catalog.jsonb_array_length(v_question -> 'imgs') <> v_choice_count then
        return false;
      end if;
      for v_choice in select value from pg_catalog.jsonb_array_elements(v_question -> 'imgs') loop
        if pg_catalog.jsonb_typeof(v_choice) = 'null' then
          continue;
        end if;
        if pg_catalog.jsonb_typeof(v_choice) <> 'string' or not public.live_quiz_media_path_ok(v_choice #>> '{}') then
          return false;
        end if;
      end loop;
    end if;

    if v_question ? 'cover' then
      if v_question -> 'cover' is distinct from 'true'::jsonb or not (v_question ? 'img') then
        return false;
      end if;
      v_covers := v_covers + 1;
      if v_covers > 1 then
        return false;
      end if;
    end if;
  end loop;

  return true;
end;
$$;


revoke all on function public.live_quiz_questions_ok(jsonb) from public, anon;
grant execute on function public.live_quiz_questions_ok(jsonb) to authenticated, service_role;

-- 3. Pictures only again.
update storage.buckets
set allowed_mime_types = array['image/webp', 'image/jpeg']
where id = 'live-quiz-media';

update public.features
set name = 'สร้างเกมเอง: รูปที่อัปโหลด',
    description = 'จำนวนรูปที่อัปโหลดเก็บไว้ใช้ในชุดคำถาม (ลบรูปเพื่อคืนโควตาได้)'
where id = 'live_quiz.media_max';

-- 4. Sound name helper (nothing else uses it after step 1-2).
drop function if exists public.live_quiz_sound_path_ok(text);
