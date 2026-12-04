-- READ-ONLY verification for migration 076. After applying 076 every row must return ok = true.
-- Before 076 and after a ROLLBACK of 076 every row returns ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'bucket live-quiz-media takes WebP, JPEG and MP3, 300 kB, still the 3 owner policies and no UPDATE' as check_name,
    coalesce((
      select b.public
        and b.file_size_limit = 307200
        and b.allowed_mime_types @> array['image/webp', 'image/jpeg', 'audio/mpeg']
        and pg_catalog.cardinality(b.allowed_mime_types) = 3
        and (
          select pg_catalog.count(*) from pg_catalog.pg_policies p
          where p.schemaname = 'storage' and p.tablename = 'objects'
            and p.policyname in ('live_quiz_media_owner_insert', 'live_quiz_media_owner_select', 'live_quiz_media_owner_delete')
        ) = 3
        and not exists (
          select 1 from pg_catalog.pg_policies p
          where p.schemaname = 'storage' and p.tablename = 'objects'
            and p.policyname like 'live_quiz_media%' and p.cmd = 'UPDATE'
        )
      from storage.buckets b
      where b.id = 'live-quiz-media'
    ), false) as ok

  union all
  select 2, 'sound name helper exists (immutable, empty search_path, .mp3 only, anyone may call it)',
    coalesce((
      select p.provolatile = 'i'
        and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
        and p.prosrc like '%[.]mp3$%'
        and pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.live_quiz_sound_path_ok(text)')
    ), false)

  union all
  select 3, 'upload check accepts sound names, still security definer with an empty search_path',
    coalesce((
      select p.prosecdef
        and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
        and p.prosrc like '%live_quiz_sound_path_ok(p_name)%'
        and not pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.live_quiz_media_can_upload(text)')
    ), false)

  union all
  select 4, 'question check accepts sounds + pictures, rejects listen without a sound, a picture as a sound and outside links',
    coalesce((
      select public.live_quiz_questions_ok(
               '[{"text":"a","choices":["a","b"],"answer":0,"seconds":20,"img":"q/0f8fad5b-d9cb-469f-a165-70867728950e.webp","snd":"q/1b4e28ba-2fa1-41d2-883f-0016d3cca427.mp3","snds":[null,"q/6fa459ea-ee8a-4ca4-894e-db77e160355e.mp3"],"listen":true}]'::jsonb)
        and not public.live_quiz_questions_ok(
               '[{"text":"a","choices":["a","b"],"answer":0,"seconds":20,"listen":true}]'::jsonb)
        and not public.live_quiz_questions_ok(
               '[{"text":"a","choices":["a","b"],"answer":0,"seconds":20,"snd":"q/0f8fad5b-d9cb-469f-a165-70867728950e.webp"}]'::jsonb)
        and not public.live_quiz_questions_ok(
               '[{"text":"a","choices":["a","b"],"answer":0,"seconds":20,"snd":"https://example.com/a.mp3"}]'::jsonb)
        and not public.live_quiz_questions_ok(
               '[{"text":"a","choices":["a","b"],"answer":0,"seconds":20,"snds":["q/1b4e28ba-2fa1-41d2-883f-0016d3cca427.mp3"]}]'::jsonb)
    ), false)

  union all
  select 5, 'one shared limit for pictures and sounds: renamed, free 10, every other plan 300',
    coalesce((
      select f.name = 'สร้างเกมเอง: รูปและเสียงที่อัปโหลด'
        and (
          select pg_catalog.count(*) = (select pg_catalog.count(*) from public.plans)
            and pg_catalog.bool_and(pf.enabled and pf.limit_value = case when pf.plan_id = 'free' then 10 else 300 end)
          from public.plan_features pf
          where pf.feature_id = 'live_quiz.media_max'
        )
      from public.features f
      where f.id = 'live_quiz.media_max'
    ), false)
) checks
order by sort;
