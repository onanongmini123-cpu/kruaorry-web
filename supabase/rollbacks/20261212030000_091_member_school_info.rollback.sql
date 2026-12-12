-- rollback 091: ลบช่องข้อมูลโรงเรียนของสมาชิก ฟังก์ชัน และตารางรายชื่อโรงเรียน
-- คำเตือน: ข้อมูลโรงเรียนที่สมาชิกกรอกไว้และรายชื่อโรงเรียนที่นำเข้าจะหายทั้งหมด
-- (ส่วนขยาย pg_trgm ไม่ลบ เผื่อมีอย่างอื่นใช้)
drop function if exists public.owner_member_schools();
drop function if exists public.dismiss_my_school_prompt();
drop function if exists public.clear_my_school_info();
drop function if exists public.update_my_school_info(uuid, text, text, text[], text);
drop function if exists public.my_school_info();

drop index if exists public.profiles_school_id_idx;
alter table public.profiles drop constraint if exists profiles_teaching_levels_check;
alter table public.profiles drop constraint if exists profiles_job_role_check;
alter table public.profiles drop constraint if exists profiles_province_check;
alter table public.profiles drop constraint if exists profiles_school_name_custom_check;
alter table public.profiles
  drop column if exists school_prompt_dismissed_at,
  drop column if exists school_info_updated_at,
  drop column if exists job_role,
  drop column if exists teaching_levels,
  drop column if exists province,
  drop column if exists school_name_custom,
  drop column if exists school_id;

drop table if exists public.schools;
