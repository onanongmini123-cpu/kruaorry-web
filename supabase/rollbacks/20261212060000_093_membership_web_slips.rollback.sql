-- rollback 093: ถอดระบบสลิปบนเว็บ
-- คำเตือน: ตาราง membership_web_slips ถูกลบ (ประวัติการส่งสลิปเว็บหาย) · ไฟล์ใน bucket ต้องลบผ่าน Storage API ก่อน
-- bucket จะถูกลบเฉพาะเมื่อไม่มีไฟล์เหลือ (ถ้ามีไฟล์ ให้ลบไฟล์ใน Dashboard > Storage แล้วรันบรรทัดสุดท้ายซ้ำ)
-- คำขอสมาชิก/ การสมัคร/ subscription ไม่ถูกแตะ
drop trigger if exists trg_line_alert_web_slip on public.membership_web_slips;
drop function if exists public.submit_membership_web_slip(uuid, text);
drop function if exists public.my_membership_web_slip_status(uuid);
drop function if exists public.admin_membership_web_slips(uuid[]);
drop function if exists public.membership_slip_cleanup_candidates(integer);
drop function if exists public.mark_membership_slips_deleted(text[]);
drop policy if exists "membership_slips_member_insert" on storage.objects;
drop policy if exists "membership_slips_admin_select" on storage.objects;
drop table if exists public.membership_web_slips;
delete from storage.buckets b
 where b.id = 'membership-slips'
   and not exists (select 1 from storage.objects o where o.bucket_id = 'membership-slips');
