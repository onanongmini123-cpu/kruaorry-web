-- 075: teachers upload their own pictures for "สร้างเกมเอง" questions, answer choices and
-- the library card cover.
-- ADDITIVE except one function body: a storage bucket + policies, one feature with plan
-- limits, four new functions, and a stricter live_quiz_questions_ok (it now also checks the
-- three NEW optional picture keys; every question that is valid today stays valid).
-- No table, column, existing row, price or approval-flow changes.
--
-- WHY
--   Owner decisions (4 Dec 2026): pictures in the question, in each answer choice and as the
--   set cover; shown everywhere (live game, screen games, homework, worksheet, library);
--   uploads limited per plan (free 10 pictures, paid 300, price unchanged); a "รูปของฉัน"
--   list where a teacher deletes pictures to free the quota; the cover is chosen from the
--   question pictures (first picture unless the teacher stars another one).
--
-- WHAT THIS ADDS
--   Bucket live-quiz-media: PUBLIC read (students play without signing in), 300 kB per file,
--     WebP or JPEG only (the browser shrinks pictures before upload). Object names are opaque:
--     q/<random uuid v4>.webp|.jpg - the path never contains the teacher's id.
--   storage.objects policies (bucket live-quiz-media only): a signed-in, non-anonymous member
--     may INSERT their own object (owner_id = auth.uid) with a valid name while under their
--     plan limit, and SELECT / DELETE only their own objects. No UPDATE (no overwrite).
--   features / plan_features: live_quiz.media_max - free 10, every other plan 300.
--     Admins: 1000.
--   public.live_quiz_media_path_ok(text) - the name format above (immutable helper).
--   public.live_quiz_media_limit() - the caller's picture limit (security definer).
--   public.live_quiz_media_can_upload(text) - used by the INSERT policy: name ok and the
--     caller has fewer pictures than the limit (security definer, counts own objects only).
--   public.live_quiz_media_quota() - (used, max) for the signed-in caller.
--   public.live_quiz_library_covers(text[]) - for up to 60 PUBLISHED, not hidden library
--     codes: the cover picture path (the question marked "cover", else the first question
--     with a picture). Anyone may call it, like live_quiz_library_previews.
--   live_quiz_questions_ok(jsonb) also checks, only when present on a question:
--     img   - a picture path (live_quiz_media_path_ok);
--     imgs  - an array with one entry per choice, each null or a picture path;
--     cover - true, only on a question that has img, at most one per set.
--
-- ROLLBACK
--   supabase/rollbacks/20261025090000_075_live_quiz_pictures.rollback.sql (drops the policies
--   and new functions, restores the 069 live_quiz_questions_ok body, removes the feature rows;
--   the bucket and any uploaded files are kept and are removed in the dashboard if wanted).
--
-- APPLY (not applied by this repository; run by the project owner)
--   staging first; supabase db push --dry-run must list only this file; then
--   supabase/verification/075-verify.sql (every row ok = true).

set local lock_timeout = '5s';

-- 1. Feature and plan limits ------------------------------------------------------------------

insert into public.features (id, name, description, value_type, sort_order)
values (
  'live_quiz.media_max',
  'สร้างเกมเอง: รูปที่อัปโหลด',
  'จำนวนรูปที่อัปโหลดเก็บไว้ใช้ในชุดคำถาม (ลบรูปเพื่อคืนโควตาได้)',
  'integer',
  29
)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  value_type = excluded.value_type,
  sort_order = excluded.sort_order;

insert into public.plan_features (plan_id, feature_id, enabled, limit_value)
select p.id, 'live_quiz.media_max', true, case when p.id = 'free' then 10 else 300 end
from public.plans p
on conflict (plan_id, feature_id) do update set
  enabled = excluded.enabled,
  limit_value = excluded.limit_value,
  updated_at = now();

-- 2. Bucket -------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('live-quiz-media', 'live-quiz-media', true, 307200, array['image/webp', 'image/jpeg'])
on conflict (id) do update set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 3. Helpers ------------------------------------------------------------------------------------

create or replace function public.live_quiz_media_path_ok(p_path text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path is not null
    and p_path ~ '^q/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](webp|jpg)$';
$$;

revoke all on function public.live_quiz_media_path_ok(text) from public;
grant execute on function public.live_quiz_media_path_ok(text) to anon, authenticated, service_role;

create or replace function public.live_quiz_media_limit()
returns integer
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
    return 1000;
  end if;
  select true, pf.limit_value::integer into v_found, v_limit
  from public.plan_features pf
  where pf.plan_id = public.current_user_plan_id() and pf.feature_id = 'live_quiz.media_max' and pf.enabled = true;
  if not coalesce(v_found, false) then
    return 10;
  end if;
  return least(greatest(coalesce(v_limit, 300), 0), 1000);
end;
$$;

revoke all on function public.live_quiz_media_limit() from public, anon;
grant execute on function public.live_quiz_media_limit() to authenticated, service_role;

-- Used by the INSERT policy below (runs as the uploading member).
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

create or replace function public.live_quiz_media_quota(out used integer, out max integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign in to upload pictures' using errcode = '42501';
  end if;
  select pg_catalog.count(*)::integer into used
  from storage.objects o
  where o.bucket_id = 'live-quiz-media' and o.owner_id = v_uid::text;
  max := public.live_quiz_media_limit();
end;
$$;

revoke all on function public.live_quiz_media_quota() from public, anon;
grant execute on function public.live_quiz_media_quota() to authenticated, service_role;

-- 4. Storage policies (bucket live-quiz-media only) --------------------------------------------

drop policy if exists "live_quiz_media_owner_insert" on storage.objects;
create policy "live_quiz_media_owner_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'live-quiz-media'
    and (select auth.uid()) is not null
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
    and owner_id = (select auth.uid())::text
    and public.live_quiz_media_can_upload(name)
  );

drop policy if exists "live_quiz_media_owner_select" on storage.objects;
create policy "live_quiz_media_owner_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'live-quiz-media'
    and (select auth.uid()) is not null
    and owner_id = (select auth.uid())::text
  );

drop policy if exists "live_quiz_media_owner_delete" on storage.objects;
create policy "live_quiz_media_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'live-quiz-media'
    and (select auth.uid()) is not null
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
    and owner_id = (select auth.uid())::text
  );

-- 5. Question check: the 069 rules plus the optional picture keys --------------------------------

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

-- 6. Library card covers --------------------------------------------------------------------------

create or replace function public.live_quiz_library_covers(p_codes text[])
returns table (code text, img text)
language sql
stable
security definer
set search_path = ''
as $$
  select l.code,
         (
           select q ->> 'img'
           from pg_catalog.jsonb_array_elements(l.questions) with ordinality as t(q, n)
           where pg_catalog.jsonb_typeof(q -> 'img') = 'string'
             and public.live_quiz_media_path_ok(q ->> 'img')
           order by coalesce(q -> 'cover' = 'true'::jsonb, false) desc, n
           limit 1
         )
  from public.live_quiz_library l
  where l.code = any (p_codes[1:60])
    and l.published_at is not null
    and l.hidden_at is null
    and pg_catalog.jsonb_typeof(l.questions) = 'array';
$$;

revoke all on function public.live_quiz_library_covers(text[]) from public;
grant execute on function public.live_quiz_library_covers(text[]) to anon, authenticated;
