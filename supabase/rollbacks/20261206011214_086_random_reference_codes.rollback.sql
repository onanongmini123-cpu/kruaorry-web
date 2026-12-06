-- rollback 086: กลับไปใช้เลขเรียงลำดับ (ค่าเริ่มต้นเดิมจาก 048) · เลขสุ่มที่ออกไปแล้วคงอยู่ตามเดิม
alter table public.upgrade_requests
  alter column reference_code set default
    ('KA-' || lpad(nextval('public.membership_application_reference_seq')::text, 8, '0'));
drop function if exists public.new_membership_reference_code();
