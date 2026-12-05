-- 085 verification: every row should say ok = true.
select '085 resources has the five English columns' as check_name,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'resources'
     and column_name in ('title_en', 'meta_en', 'description_en', 'category_en', 'tags_en')) = 5 as ok
union all
select '085 resource_catalog ends with the English columns',
  (select array_agg(attname order by attnum) from pg_attribute where attrelid = 'public.resource_catalog'::regclass and attnum > 0 and not attisdropped)[24:28]
    = array['title_en', 'meta_en', 'description_en', 'category_en', 'tags_en']::name[]
union all
select '085 resource_catalog is still a security_barrier view',
  coalesce((select 'security_barrier=true' = any (reloptions) from pg_class where oid = 'public.resource_catalog'::regclass), false)
union all
select '085 anon reads the catalogue but not the English columns of the table',
  has_table_privilege('anon', 'public.resource_catalog', 'select')
  and not has_column_privilege('anon', 'public.resources', 'title_en', 'select')
union all
select '085 only signed-in users may call admin_set_resource_english',
  has_function_privilege('authenticated', 'public.admin_set_resource_english(uuid, text, text, text, text, text[])', 'execute')
  and not has_function_privilege('anon', 'public.admin_set_resource_english(uuid, text, text, text, text, text[])', 'execute');
