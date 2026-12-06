-- 086 verification (อ่านอย่างเดียว) · ก่อน apply ทุกข้อ false · หลัง apply ทุกข้อ true
select 'default_is_random' as check_name,
       coalesce(pg_get_expr(d.adbin, d.adrelid) like '%new_membership_reference_code()%', false) as ok
  from pg_attribute a
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
 where a.attrelid = 'public.upgrade_requests'::regclass and a.attname = 'reference_code'
union all
select 'function_security_definer',
       coalesce((select p.prosecdef and p.proconfig @> array['search_path=""']
                   from pg_proc p where p.oid = to_regprocedure('public.new_membership_reference_code()')), false)
union all
select 'anon_cannot_execute',
       coalesce((select not has_function_privilege('anon', p.oid, 'execute')
                   from pg_proc p where p.oid = to_regprocedure('public.new_membership_reference_code()')), false);
