-- rollback 092: กลับไปใช้รายการชั้น 13 ตัวและตำแหน่ง 4 แบบของ 091
-- คำเตือน: ชั้นใหม่ที่สมาชิกเลือกไว้ (อนุบาล 1-3, อาชีวะ, อื่น ๆ) จะถูกเอาออกจากโปรไฟล์
-- และตำแหน่ง "ติวเตอร์" จะเปลี่ยนเป็น "อื่น ๆ" (ไม่อย่างนั้น constraint เดิมจะใส่กลับไม่ได้)
-- ข้อมูลอื่น (โรงเรียน จังหวัด ชั้นเดิม) ไม่ถูกแตะ

update public.profiles
   set teaching_levels = (
         select case when count(*) = 0 then null else array_agg(l order by l) end
           from unnest(teaching_levels) as l
          where l = any (array['อนุบาล','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6','ม.1','ม.2','ม.3','ม.4','ม.5','ม.6']::text[]))
 where teaching_levels is not null
   and not teaching_levels <@ array['อนุบาล','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6','ม.1','ม.2','ม.3','ม.4','ม.5','ม.6']::text[];

update public.profiles set job_role = 'other' where job_role = 'tutor';

alter table public.profiles drop constraint if exists profiles_teaching_levels_check;
alter table public.profiles add constraint profiles_teaching_levels_check
  check (teaching_levels is null or (
    cardinality(teaching_levels) <= 13
    and teaching_levels <@ array['อนุบาล','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6','ม.1','ม.2','ม.3','ม.4','ม.5','ม.6']::text[]
  ));

alter table public.profiles drop constraint if exists profiles_job_role_check;
alter table public.profiles add constraint profiles_job_role_check
  check (job_role is null or job_role in ('teacher', 'director', 'academic', 'other'));
