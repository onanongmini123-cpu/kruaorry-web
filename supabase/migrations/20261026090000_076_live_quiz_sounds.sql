-- 076: teachers record or upload SOUNDS for "สร้างเกมเอง" questions and answer choices.
-- Builds on 075 (pictures). ADDITIVE except three bodies/rows: the bucket also accepts MP3, the
-- upload check also accepts sound names, and live_quiz_questions_ok also checks the three NEW
-- optional sound keys (every question that is valid today stays valid). The feature row is
-- renamed (pictures AND sounds share one limit). No table, column, price or approval change.
--
-- WHY
--   Owner decisions (4 Dec 2026 17:30-17:40): record in the website or upload a file, at most
--   30 seconds (longer files are cut to the first 30 s in the browser); a sound on the question
--   and on each answer choice; a "listen" tick that hides the question text; ONE shared limit
--   for pictures and sounds (free 10 files, paid 300 - the 075 numbers, price unchanged);
--   warn + tick the first time (no real names, no voice that identifies a student).
--
-- WHAT THIS CHANGES
--   Bucket live-quiz-media: allowed types WebP, JPEG and now MP3 (audio/mpeg); size limit stays
--     300 kB (the browser makes a mono 22 kHz MP3, 30 s is about 180 kB).
--   public.live_quiz_sound_path_ok(text) - q/<random uuid v4>.mp3 (immutable helper).
--   public.live_quiz_media_can_upload(text) - same as 075 but a sound name is also accepted;
--     the count is still every own object in the bucket (pictures + sounds together).
--   live_quiz_questions_ok(jsonb) also checks, only when present on a question:
--     snd    - a sound path (live_quiz_sound_path_ok);
--     snds   - an array with one entry per choice, each null or a sound path;
--     listen - true, only on a question that has snd.
--   features row live_quiz.media_max: renamed "รูปและเสียงที่อัปโหลด" (limits unchanged).
--
-- ROLLBACK
--   supabase/rollbacks/20261026090000_076_live_quiz_sounds.rollback.sql (restores the 075
--   bodies, the WebP/JPEG-only bucket and the 075 feature text, drops live_quiz_sound_path_ok).
--   Uploaded MP3 files are kept. Questions saved with sound keys stay valid under the 075 check
--   (it ignores unknown keys).
--
-- APPLY (not applied by this repository; run by the project owner)
--   after 075; staging first; supabase db push --dry-run must list only this file; then
--   supabase/verification/076-verify.sql (every row ok = true).

set local lock_timeout = '5s';

-- 1. One shared limit for pictures and sounds (text only; limits stay free 10 / paid 300) ----------

update public.features
set name = 'สร้างเกมเอง: รูปและเสียงที่อัปโหลด',
    description = 'จำนวนไฟล์รูปและเสียงที่อัปโหลด นับรวมกัน (ลบไฟล์เพื่อคืนโควตาได้)'
where id = 'live_quiz.media_max';

-- 2. Bucket also accepts MP3 ---------------------------------------------------------------------

update storage.buckets
set allowed_mime_types = array['image/webp', 'image/jpeg', 'audio/mpeg']
where id = 'live-quiz-media';

-- 3. Sound names ----------------------------------------------------------------------------------

create or replace function public.live_quiz_sound_path_ok(p_path text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path is not null
    and p_path ~ '^q/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]mp3$';
$$;

revoke all on function public.live_quiz_sound_path_ok(text) from public;
grant execute on function public.live_quiz_sound_path_ok(text) to anon, authenticated, service_role;

-- 4. Upload check: a picture or a sound name, under the shared limit --------------------------------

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
  if not (public.live_quiz_media_path_ok(p_name) or public.live_quiz_sound_path_ok(p_name)) then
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

-- 5. Question check: the 075 rules plus the optional sound keys -----------------------------------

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

    -- 076: optional sounds.
    if v_question ? 'snd' then
      if pg_catalog.jsonb_typeof(v_question -> 'snd') is distinct from 'string'
        or not public.live_quiz_sound_path_ok(v_question ->> 'snd') then
        return false;
      end if;
    end if;

    if v_question ? 'snds' then
      if pg_catalog.jsonb_typeof(v_question -> 'snds') is distinct from 'array'
        or pg_catalog.jsonb_array_length(v_question -> 'snds') <> v_choice_count then
        return false;
      end if;
      for v_choice in select value from pg_catalog.jsonb_array_elements(v_question -> 'snds') loop
        if pg_catalog.jsonb_typeof(v_choice) = 'null' then
          continue;
        end if;
        if pg_catalog.jsonb_typeof(v_choice) <> 'string' or not public.live_quiz_sound_path_ok(v_choice #>> '{}') then
          return false;
        end if;
      end loop;
    end if;

    -- "listen": hide the question text and let the sound ask the question (needs snd).
    if v_question ? 'listen' then
      if v_question -> 'listen' is distinct from 'true'::jsonb or not (v_question ? 'snd') then
        return false;
      end if;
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
