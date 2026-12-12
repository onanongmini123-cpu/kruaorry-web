-- 091 ช่องข้อมูลโรงเรียนของสมาชิก (ไม่บังคับ) + รายชื่อโรงเรียนอ้างอิง + รายงานรวมสำหรับเจ้าของเว็บ
--
-- * public.schools: รายชื่อสถานศึกษา (นำเข้าจากข้อมูลเปิด สพฐ. ด้วย scripts/import-schools.ts)
--   ทุกคนอ่านได้ (ใช้ค้นชื่อตอนกรอก) · สมาชิกเขียนไม่ได้ (นำเข้าด้วย SQL Editor/service role เท่านั้น)
-- * public.profiles: คอลัมน์ใหม่ทั้งหมด nullable · สมาชิกแก้ได้เฉพาะแถวตัวเองผ่าน RPC
--   (profiles ให้ authenticated update ได้แค่ role/plan ตั้งแต่ 051 จึงแก้คอลัมน์ใหม่ตรง ๆ ไม่ได้)
-- * ข้อมูลรายคนไม่ถูกส่งให้สมาชิกคนอื่น: owner_member_schools() ส่งแค่ตัวเลขรวมต่อโรงเรียน
--   ไม่มีอีเมล ไม่มีชื่อสมาชิก
-- * ไม่มีการเก็บประวัติการใช้งานรายคนเพิ่ม: has_activity ใน my_school_info() ดูจากของที่มีอยู่แล้ว
--   (สื่อที่บันทึกไว้ เกมที่สร้าง ห้องเกมแข่งสด การบ้าน)
--
-- rollback: supabase/rollbacks/20261212030000_091_member_school_info.rollback.sql

create extension if not exists pg_trgm with schema extensions;

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  obec_code text unique check (obec_code is null or obec_code ~ '^[0-9]{6,12}$'),
  name text not null check (char_length(btrim(name)) between 2 and 200),
  province text not null check (char_length(btrim(province)) between 2 and 60),
  district_office text check (district_office is null or char_length(district_office) <= 120),
  amphoe text check (amphoe is null or char_length(amphoe) <= 80),
  created_at timestamptz not null default now()
);

create index if not exists schools_name_trgm_idx on public.schools using gin (name extensions.gin_trgm_ops);
create index if not exists schools_province_idx on public.schools (province);

alter table public.schools enable row level security;
drop policy if exists schools_read_all on public.schools;
create policy schools_read_all on public.schools for select to anon, authenticated using (true);
revoke insert, update, delete, truncate, references, trigger on table public.schools from anon, authenticated;
grant select on table public.schools to anon, authenticated;

alter table public.profiles
  add column if not exists school_id uuid references public.schools (id) on delete set null,
  add column if not exists school_name_custom text,
  add column if not exists province text,
  add column if not exists teaching_levels text[],
  add column if not exists job_role text,
  add column if not exists school_info_updated_at timestamptz,
  add column if not exists school_prompt_dismissed_at timestamptz;

alter table public.profiles drop constraint if exists profiles_school_name_custom_check;
alter table public.profiles add constraint profiles_school_name_custom_check
  check (school_name_custom is null or char_length(btrim(school_name_custom)) between 2 and 200);
alter table public.profiles drop constraint if exists profiles_province_check;
alter table public.profiles add constraint profiles_province_check
  check (province is null or char_length(btrim(province)) between 2 and 60);
alter table public.profiles drop constraint if exists profiles_job_role_check;
alter table public.profiles add constraint profiles_job_role_check
  check (job_role is null or job_role in ('teacher', 'director', 'academic', 'other'));
alter table public.profiles drop constraint if exists profiles_teaching_levels_check;
alter table public.profiles add constraint profiles_teaching_levels_check
  check (teaching_levels is null or (
    cardinality(teaching_levels) <= 13
    and teaching_levels <@ array['อนุบาล','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6','ม.1','ม.2','ม.3','ม.4','ม.5','ม.6']::text[]
  ));

create index if not exists profiles_school_id_idx on public.profiles (school_id) where school_id is not null;

-- ข้อมูลโรงเรียนของตัวเอง (null = ยังไม่ล็อกอิน) + has_activity (เคยใช้งานแล้วหรือยัง)
create or replace function public.my_school_info()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_result jsonb;
begin
  if v_uid is null then
    return null;
  end if;
  select jsonb_build_object(
    'school_id', p.school_id,
    'school_name', s.name,
    'amphoe', s.amphoe,
    'district_office', s.district_office,
    'school_name_custom', p.school_name_custom,
    'province', coalesce(s.province, p.province),
    'teaching_levels', coalesce(to_jsonb(p.teaching_levels), '[]'::jsonb),
    'job_role', p.job_role,
    'updated_at', p.school_info_updated_at,
    'dismissed_at', p.school_prompt_dismissed_at,
    'has_activity', (
      exists (select 1 from public.saved_resources r where r.user_id = v_uid)
      or exists (select 1 from public.live_quiz_sets q where q.owner_id = v_uid)
      or exists (select 1 from public.live_quiz_rooms room where room.host_id = v_uid)
      or exists (select 1 from public.live_quiz_homework h where h.owner_id = v_uid)
    )
  )
  into v_result
  from public.profiles p
  left join public.schools s on s.id = p.school_id
  where p.id = v_uid;
  return v_result;
end;
$$;

-- บันทึกโรงเรียนของตัวเอง: เลือกจากรายชื่อ (p_school_id) หรือพิมพ์ชื่อเอง + จังหวัด
create or replace function public.update_my_school_info(
  p_school_id uuid,
  p_school_name_custom text,
  p_province text,
  p_teaching_levels text[],
  p_job_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_custom text := nullif(pg_catalog.btrim(coalesce(p_school_name_custom, '')), '');
  v_province text := nullif(pg_catalog.btrim(coalesce(p_province, '')), '');
  v_levels text[];
  v_role text := nullif(pg_catalog.btrim(coalesce(p_job_role, '')), '');
begin
  if v_uid is null then
    raise exception 'Sign in to save your school' using errcode = '42501';
  end if;
  if p_school_id is not null then
    select s.province into v_province from public.schools s where s.id = p_school_id;
    if not found then
      raise exception 'Unknown school' using errcode = '22023';
    end if;
    v_custom := null;
  elsif v_custom is null or v_province is null then
    raise exception 'Choose a school, or type its name and province' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct level order by level), null)
    into v_levels
    from pg_catalog.unnest(coalesce(p_teaching_levels, '{}'::text[])) as level
   where level is not null;

  update public.profiles
     set school_id = p_school_id,
         school_name_custom = v_custom,
         province = v_province,
         teaching_levels = v_levels,
         job_role = coalesce(v_role, job_role),
         school_info_updated_at = pg_catalog.now(),
         school_prompt_dismissed_at = null
   where id = v_uid;
end;
$$;

-- ลบข้อมูลโรงเรียนทั้งหมดของตัวเอง (แล้วไม่ถามซ้ำ 30 วัน)
create or replace function public.clear_my_school_info()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  update public.profiles
     set school_id = null,
         school_name_custom = null,
         province = null,
         teaching_levels = null,
         job_role = null,
         school_info_updated_at = null,
         school_prompt_dismissed_at = pg_catalog.now()
   where id = auth.uid();
end;
$$;

-- "ไว้ทีหลัง": จำเวลาไว้ ไม่ถามซ้ำ 30 วัน (นับฝั่งหน้าเว็บ)
create or replace function public.dismiss_my_school_prompt()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  update public.profiles
     set school_prompt_dismissed_at = pg_catalog.now()
   where id = auth.uid();
end;
$$;

-- เจ้าของเว็บ: ตัวเลขรวมต่อโรงเรียน (ไม่มีอีเมล ไม่มีชื่อสมาชิก)
-- paid = มีแพ็กที่ยังไม่หมดอายุและไม่ใช่ทดลอง · trial = กำลังทดลอง 7 วัน
create or replace function public.owner_member_schools()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.is_owner(), false) then
    raise exception 'Only the site owner can read member schools' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'school_id', g.school_id,
        'name', g.name,
        'province', g.province,
        'district_office', g.district_office,
        'amphoe', g.amphoe,
        'custom', g.school_id is null,
        'members', g.members,
        'paid', g.paid,
        'trial', g.trial
      ) order by g.members desc, g.name)
      from (
        select p.school_id,
               coalesce(s.name, min(p.school_name_custom)) as name,
               coalesce(s.province, p.province) as province,
               s.district_office,
               s.amphoe,
               count(*)::integer as members,
               count(*) filter (where sub.kind = 'paid')::integer as paid,
               count(*) filter (where sub.kind = 'trial')::integer as trial
          from public.profiles p
          left join public.schools s on s.id = p.school_id
          left join lateral (
            select case when x.source = 'trial' then 'trial' else 'paid' end as kind
              from public.subscriptions x
             where x.user_id = p.id
               and x.status in ('active', 'past_due')
               and x.plan_id <> 'free'
               and (x.current_period_end is null or x.current_period_end > pg_catalog.now())
             order by x.current_period_start desc nulls last
             limit 1
          ) sub on true
         where p.school_id is not null or p.school_name_custom is not null
         group by p.school_id, s.name, s.province, s.district_office, s.amphoe,
                  case when p.school_id is null then pg_catalog.lower(pg_catalog.btrim(p.school_name_custom)) end,
                  coalesce(s.province, p.province)
      ) g
    ), '[]'::jsonb),
    'members_with_school', (
      select count(*)::integer from public.profiles p
       where p.school_id is not null or p.school_name_custom is not null
    )
  );
end;
$$;

revoke all on function public.my_school_info() from public, anon;
grant execute on function public.my_school_info() to authenticated;
revoke all on function public.update_my_school_info(uuid, text, text, text[], text) from public, anon;
grant execute on function public.update_my_school_info(uuid, text, text, text[], text) to authenticated;
revoke all on function public.clear_my_school_info() from public, anon;
grant execute on function public.clear_my_school_info() to authenticated;
revoke all on function public.dismiss_my_school_prompt() from public, anon;
grant execute on function public.dismiss_my_school_prompt() to authenticated;
revoke all on function public.owner_member_schools() from public, anon;
grant execute on function public.owner_member_schools() to authenticated;
