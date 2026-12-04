-- READ-ONLY verification for migration 075. After applying 075 every row must return ok = true.
-- After a ROLLBACK of 075 every row returns ok = false (never an error).
select check_name, ok
from (
  select 1 as sort, 'bucket live-quiz-media is public, 300 kB, WebP/JPEG only, with the 3 owner policies' as check_name,
    coalesce((
      select b.public
        and b.file_size_limit = 307200
        and b.allowed_mime_types @> array['image/webp', 'image/jpeg']
        -- 076 later adds audio/mpeg; nothing else is allowed.
        and b.allowed_mime_types <@ array['image/webp', 'image/jpeg', 'audio/mpeg']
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
  select 2, 'picture functions are security definer with an empty search_path',
    coalesce((
      select pg_catalog.bool_and(
               p.prosecdef and exists (select 1 from pg_catalog.unnest(p.proconfig) s where s = 'search_path=""')
             ) and pg_catalog.count(*) = 4
      from pg_catalog.pg_proc p
      where p.oid in (
        pg_catalog.to_regprocedure('public.live_quiz_media_limit()'),
        pg_catalog.to_regprocedure('public.live_quiz_media_can_upload(text)'),
        pg_catalog.to_regprocedure('public.live_quiz_media_quota()'),
        pg_catalog.to_regprocedure('public.live_quiz_library_covers(text[])')
      )
    ), false)

  union all
  select 3, 'members may check their quota and upload; anonymous visitors may not; anyone may read covers',
    coalesce((
      select pg_catalog.has_function_privilege('authenticated', 'public.live_quiz_media_quota()', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_media_quota()', 'EXECUTE')
        and pg_catalog.has_function_privilege('authenticated', 'public.live_quiz_media_can_upload(text)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_media_can_upload(text)', 'EXECUTE')
        and not pg_catalog.has_function_privilege('anon', 'public.live_quiz_media_limit()', 'EXECUTE')
        and pg_catalog.has_function_privilege('anon', 'public.live_quiz_library_covers(text[])', 'EXECUTE')
      where pg_catalog.to_regprocedure('public.live_quiz_media_quota()') is not null
        and pg_catalog.to_regprocedure('public.live_quiz_media_can_upload(text)') is not null
        and pg_catalog.to_regprocedure('public.live_quiz_media_limit()') is not null
        and pg_catalog.to_regprocedure('public.live_quiz_library_covers(text[])') is not null
    ), false)

  union all
  select 4, 'picture limit: free 10, every other plan 300',
    coalesce((
      select pg_catalog.count(*) = (select pg_catalog.count(*) from public.plans)
        and pg_catalog.bool_and(pf.enabled and pf.limit_value = case when pf.plan_id = 'free' then 10 else 300 end)
      from public.plan_features pf
      where pf.feature_id = 'live_quiz.media_max'
      having pg_catalog.count(*) > 0
    ), false)

  union all
  select 5, 'question check accepts our picture paths and rejects outside links',
    coalesce((
      select public.live_quiz_questions_ok(
               '[{"text":"a","choices":["a","b"],"answer":0,"seconds":20,"img":"q/0f8fad5b-d9cb-469f-a165-70867728950e.webp","imgs":[null,"q/7c9e6679-7425-40de-944b-e07fc1f90ae7.jpg"],"cover":true}]'::jsonb)
        and not public.live_quiz_questions_ok(
               '[{"text":"a","choices":["a","b"],"answer":0,"seconds":20,"img":"https://example.com/a.png"}]'::jsonb)
    ), false)
) checks
order by sort;
