-- 092 verification (read-only) · before apply: new_levels / tutor false · after apply: all true
with c as (
  select conname, pg_get_constraintdef(oid) as def
    from pg_constraint where conrelid = 'public.profiles'::regclass
)
select 'teaching_levels_accepts_new_groups' as check_name,
  coalesce((select def like '%ปวช.1%' and def like '%กศน.%' and def like '%อนุบาล 1%' and def like '%<= 25%'
    from c where conname = 'profiles_teaching_levels_check'), false) as ok
union all
select 'teaching_levels_keeps_legacy_anuban',
  coalesce((select def like '%''อนุบาล''::text%' from c where conname = 'profiles_teaching_levels_check'), false)
union all
select 'job_role_accepts_tutor',
  coalesce((select def like '%tutor%' from c where conname = 'profiles_job_role_check'), false)
union all
select 'existing_rows_still_valid',
  (select count(*) = 0 from public.profiles p
    where (p.teaching_levels is not null and not p.teaching_levels <@ array['อนุบาล 1','อนุบาล 2','อนุบาล 3','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6','ม.1','ม.2','ม.3','ม.4','ม.5','ม.6','ปวช.1','ปวช.2','ปวช.3','ปวส.1','ปวส.2','กศน.','การศึกษาพิเศษ','อุดมศึกษา','กวดวิชา/ติวเตอร์','อนุบาล']::text[])
       or (p.job_role is not null and p.job_role not in ('teacher', 'director', 'academic', 'tutor', 'other')))
union all
select 'save_function_unchanged',
  to_regprocedure('public.update_my_school_info(uuid,text,text,text[],text)') is not null;
