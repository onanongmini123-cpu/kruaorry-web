-- 092 ช่อง "สอนชั้น" แบบแบ่งกลุ่ม: เพิ่มปฐมวัยแยกปี อาชีวะ และกลุ่มอื่น ๆ + ตำแหน่ง "ติวเตอร์/ครูสอนพิเศษ"
--
-- * แก้แค่ check constraint 2 ตัวบน public.profiles ไม่แก้ฟังก์ชันของ 091
--   (update_my_school_info รับ text[] อยู่แล้ว ค่าที่ไม่อยู่ในรายการถูก constraint ปฏิเสธเหมือนเดิม)
-- * รายการชั้นต้องตรงกับ TEACHING_LEVEL_GROUPS + LEGACY_TEACHING_LEVELS ใน src/lib/memberSchool.ts
--   (มี test ตรวจ) · ยังรับค่าเดิม 'อนุบาล' ไว้ ข้อมูลที่กรอกไปแล้วไม่พังและไม่ถูกแปลง
-- * จำนวนสูงสุด = จำนวนตัวเลือกทั้งหมด (25)
-- * ไม่แตะข้อมูลในตาราง: ค่าเดิมทั้งหมดผ่าน constraint ใหม่อยู่แล้ว (รายการใหม่ครอบรายการเดิม)
--
-- rollback: supabase/rollbacks/20261212050000_092_teaching_level_groups.rollback.sql

alter table public.profiles drop constraint if exists profiles_teaching_levels_check;
alter table public.profiles add constraint profiles_teaching_levels_check
  check (teaching_levels is null or (
    cardinality(teaching_levels) <= 25
    and teaching_levels <@ array['อนุบาล 1','อนุบาล 2','อนุบาล 3','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6','ม.1','ม.2','ม.3','ม.4','ม.5','ม.6','ปวช.1','ปวช.2','ปวช.3','ปวส.1','ปวส.2','กศน.','การศึกษาพิเศษ','อุดมศึกษา','กวดวิชา/ติวเตอร์','อนุบาล']::text[]
  ));

alter table public.profiles drop constraint if exists profiles_job_role_check;
alter table public.profiles add constraint profiles_job_role_check
  check (job_role is null or job_role in ('teacher', 'director', 'academic', 'tutor', 'other'));
