-- rollback 095: ลบ RPC และตารางบันทึกการให้สิทธิ์
-- ไม่ย้อนสิทธิ์ที่ให้ไปแล้ว (subscriptions / subscription_events คงเดิม) · ถ้าต้องถอนสิทธิ์ ใช้หน้าสมาชิก (เปลี่ยนเป็น "ฟรี")
-- แถว grant_notice ในคิวอีเมลคงเดิม
drop function if exists public.owner_grant_seats_used(text);
drop function if exists public.owner_membership_grant_history();
drop function if exists public.owner_apply_membership_grants(text[], text, text, date, integer, boolean);
drop function if exists public.owner_preview_membership_grants(text[], text, text, date, integer, boolean);
drop function if exists public.membership_grants_run(text[], text, text, date, integer, boolean, boolean);
drop table if exists public.membership_grants;
