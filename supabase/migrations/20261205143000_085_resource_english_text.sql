-- 085: English text for the resource library (ครูเลือก 5 ธ.ค. 2569: เว็บ 2 ภาษา, Claude แปล ครูตรวจ)
--
-- What it does
--   * public.resources gains title_en, meta_en, description_en, category_en and tags_en.
--     NULL (or an empty tags_en) means "no English yet": English pages then show the Thai text.
--     Nothing on the Thai pages reads these columns.
--   * resource_catalog gains the same five columns as its LAST columns (after youtube_video_id).
--     The rest of the view is 058's text unchanged.
--   * admin_set_resource_english(): the one way to write them from the app (is_admin() only).
--     Loading the 112 first translations is a separate data step (dry-run, "อนุญาต").
--
-- Safe to run twice. Rollback: supabase/rollbacks/20261205143000_085_resource_english_text.rollback.sql
-- Check after: supabase/verification/085-verify.sql

do $$
declare
  v_expected text[] := array[
    'id', 'title', 'meta', 'description', 'category', 'delivery_mode',
    'cover_image_url', 'tags', 'is_free', 'file_size', 'status', 'published_at',
    'created_at', 'grade_levels', 'required_plan_names', 'is_new', 'access_mode',
    'required_plan_ids', 'featured_rank', 'review_average', 'review_count', 'slug',
    'youtube_video_id'
  ];
  v_actual text[];
  v_barrier boolean;
begin
  if pg_catalog.to_regprocedure('public.is_admin()') is null then
    raise exception '085: public.is_admin() is missing.';
  end if;
  select array_agg(attribute.attname order by attribute.attnum)
    into v_actual
  from pg_attribute attribute
  where attribute.attrelid = 'public.resource_catalog'::regclass
    and attribute.attnum > 0
    and not attribute.attisdropped;
  if v_actual is distinct from v_expected
     and v_actual is distinct from v_expected || array['title_en', 'meta_en', 'description_en', 'category_en', 'tags_en'] then
    raise exception '085: public.resource_catalog has columns % but this file was written against % (migration 058). Compare pg_get_viewdef before applying.',
      v_actual, v_expected;
  end if;
  select coalesce('security_barrier=true' = any (class.reloptions), false)
    into v_barrier
  from pg_class class
  where class.oid = 'public.resource_catalog'::regclass;
  if not v_barrier then
    raise exception '085: public.resource_catalog is not a security_barrier view as in migration 058';
  end if;
end
$$;

alter table public.resources
  add column if not exists title_en text,
  add column if not exists meta_en text,
  add column if not exists description_en text,
  add column if not exists category_en text,
  add column if not exists tags_en text[] not null default '{}'::text[];

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'resources_english_text_lengths' and conrelid = 'public.resources'::regclass) then
    alter table public.resources
      add constraint resources_english_text_lengths check (
        (title_en is null or pg_catalog.char_length(title_en) between 1 and 300)
        and (meta_en is null or pg_catalog.char_length(meta_en) between 1 and 600)
        and (description_en is null or pg_catalog.char_length(description_en) between 1 and 8000)
        and (category_en is null or pg_catalog.char_length(category_en) between 1 and 120)
        and pg_catalog.cardinality(tags_en) <= 30
      );
  end if;
end
$$;

-- 023 replaced table-wide SELECT with column grants, and a new column gets none (as 055, 058):
-- anon stays closed on the table and reads through resource_catalog; the admin list reads directly.
revoke select (title_en, meta_en, description_en, category_en, tags_en) on public.resources from public, anon;
grant select (title_en, meta_en, description_en, category_en, tags_en) on public.resources to authenticated;

create or replace view public.resource_catalog
with (security_barrier = true) as
select
  r.id,
  r.title,
  r.meta,
  r.description,
  r.category,
  r.delivery_mode,
  r.cover_image_url,
  r.tags,
  r.is_free,
  r.file_size,
  r.status,
  r.published_at,
  r.created_at,
  r.grade_levels,
  case
    when r.access_mode = 'plans' then coalesce(
      (
        select array_agg(p.name order by p.sort_order, p.id)
        from public.resource_plan_access access
        join public.plans p on p.id = access.plan_id
        where access.resource_id = r.id
          and p.lifecycle_status = 'active'
          and p.is_public = true
      ),
      '{}'::text[]
    )
    else '{}'::text[]
  end as required_plan_names,
  (
    r.published_at is not null
    and current_timestamp >= r.published_at
    and current_timestamp < r.published_at + interval '7 days'
  ) as is_new,
  r.access_mode,
  case
    when r.access_mode = 'plans' then coalesce(
      (
        select array_agg(access.plan_id order by p.sort_order, access.plan_id)
        from public.resource_plan_access access
        join public.plans p on p.id = access.plan_id
        where access.resource_id = r.id
      ),
      '{}'::text[]
    )
    else '{}'::text[]
  end as required_plan_ids,
  featured.position as featured_rank,
  review_stats.review_average,
  review_stats.review_count,
  r.slug,
  r.youtube_video_id,
  r.title_en,
  r.meta_en,
  r.description_en,
  r.category_en,
  r.tags_en
from public.resources r
left join public.featured_resources featured on featured.resource_id = r.id
left join lateral (
  select
    round(avg(review.rating)::numeric, 1) as review_average,
    count(review.id)::bigint as review_count
  from public.resource_reviews review
  where review.resource_id = r.id
    and review.moderation_status = 'visible'
) review_stats on true
where r.status = 'published'
  and (
    (
      r.delivery_mode = 'file_download'
      and nullif(btrim(r.file_path), '') is not null
      and r.file_path like r.id::text || '/%'
      and position('placeholder' in lower(r.file_path)) = 0
    )
    or
    (
      r.delivery_mode <> 'file_download'
      and nullif(btrim(r.cta_url), '') is not null
      and position('placeholder' in lower(r.cta_url)) = 0
      and (
        r.cta_url ~ '^/[a-zA-Z0-9]'
        or (
          r.cta_url ~* '^https?://[a-z0-9][a-z0-9.-]+(:[0-9]{1,5})?(/|$)'
          and lower(substring(r.cta_url from '^https?://([^/:?#]+)')) !~
            '^(localhost$|0[.]0[.]0[.]0$|127[.]|10[.]|192[.]168[.]|169[.]254[.]|172[.](1[6-9]|2[0-9]|3[01])[.]|(.+[.])?(example[.](com|org|net)|local|invalid|test)$)'
        )
      )
    )
  );

revoke all on public.resource_catalog from public;
revoke insert, update, delete, truncate on public.resource_catalog from anon, authenticated;
grant select on public.resource_catalog to anon, authenticated;

create or replace function public.admin_set_resource_english(
  p_resource_id uuid,
  p_title_en text,
  p_meta_en text,
  p_description_en text,
  p_category_en text,
  p_tags_en text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tags text[];
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  select coalesce(pg_catalog.array_agg(t.tag order by t.n), '{}'::text[])
    into v_tags
  from (
    select pg_catalog.btrim(tag) as tag, min(n) as n
    from pg_catalog.unnest(coalesce(p_tags_en, '{}'::text[])) with ordinality as x(tag, n)
    where nullif(pg_catalog.btrim(tag), '') is not null
    group by pg_catalog.btrim(tag)
  ) t;
  update public.resources
  set title_en = nullif(pg_catalog.btrim(p_title_en), ''),
      meta_en = nullif(pg_catalog.btrim(p_meta_en), ''),
      description_en = nullif(pg_catalog.btrim(p_description_en), ''),
      category_en = nullif(pg_catalog.btrim(p_category_en), ''),
      tags_en = v_tags
  where id = p_resource_id;
  if not found then
    raise exception 'Resource not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_set_resource_english(uuid, text, text, text, text, text[]) from public, anon;
grant execute on function public.admin_set_resource_english(uuid, text, text, text, text, text[]) to authenticated;
