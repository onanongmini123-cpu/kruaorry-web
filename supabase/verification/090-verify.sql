-- 090 ตรวจหลังติดตั้ง (อ่านอย่างเดียว) · ทุกแถว ok = true
select 'guard_has_owner_branch' as check_name,
       coalesce((select prosrc like '%is_owner()%' and prosrc like '%v_limit is not null%' from pg_proc where oid = to_regprocedure('public.live_quiz_sets_guard()')), false) as ok
union all
select 'guard_keeps_admin_200',
       coalesce((select prosrc like '%v_limit := 200;%' from pg_proc where oid = to_regprocedure('public.live_quiz_sets_guard()')), false)
union all
select 'guard_security_definer',
       coalesce((select prosecdef from pg_proc where oid = to_regprocedure('public.live_quiz_sets_guard()')), false)
union all
select 'trigger_still_attached',
       exists (select 1 from pg_trigger t where t.tgrelid = 'public.live_quiz_sets'::regclass and t.tgfoid = to_regprocedure('public.live_quiz_sets_guard()') and not t.tgisinternal);
