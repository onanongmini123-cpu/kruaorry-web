-- 086_random_reference_codes
-- เลขอ้างอิงคำขอใหม่เป็นเลขสุ่ม 8 หลัก (KA-1xxxxxxx ถึง KA-9xxxxxxx) แทนเลขเรียงลำดับ
-- เหตุผล (Codex ตรวจ 6 ธ.ค. 2569): เลขเรียง KA-00000049, KA-00000050 … เดาได้
--   คนอื่นพิมพ์เลขของคำขอที่ยังรอตรวจในแชต LINE OA ได้ก่อนเจ้าของ → LINE ของคนนั้นถูกผูกกับคำขอ
--   (line-webhook ผูกได้ครั้งเดียว) และเจ้าของตัวจริงไม่ได้ข้อความ "เปิดสิทธิ์แล้ว"
-- รูปแบบเดิมไม่เปลี่ยน (KA- + ตัวเลข 8 หลัก) → หน้าเว็บ แอดมิน และ line-webhook ใช้ต่อได้โดยไม่ต้องแก้
-- เลขสุ่มเริ่มที่ 10000000 จึงไม่ชนเลขเรียงเดิม (ตอนนี้ถึง 49) · unique index เดิมกันซ้ำอีกชั้น
-- ไม่แก้เลขของคำขอเดิม (ลูกค้าอาจจดไว้ในสลิปแล้ว) · ไม่ลบ sequence (rollback ใช้ต่อ)
-- rollback: supabase/rollbacks/20261206011214_086_random_reference_codes.rollback.sql

create or replace function public.new_membership_reference_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  for i in 1..20 loop
    -- gen_random_uuid() ใช้ตัวสุ่มที่ปลอดภัยของ PostgreSQL (strong random) · 60 บิต mod 90 ล้าน
    v_code := 'KA-' || (
      10000000 + (('x' || substr(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 15))::bit(60)::bigint % 90000000)
    )::text;
    if not exists (select 1 from public.upgrade_requests r where r.reference_code = v_code) then
      return v_code;
    end if;
  end loop;
  raise exception 'could not allocate a membership reference code';
end;
$$;

comment on function public.new_membership_reference_code() is
  'เลขอ้างอิงคำขอแบบสุ่ม KA-######## (086). ใช้เป็นค่าเริ่มต้นของ upgrade_requests.reference_code.';

revoke all on function public.new_membership_reference_code() from public, anon;
grant execute on function public.new_membership_reference_code() to authenticated, service_role;

alter table public.upgrade_requests
  alter column reference_code set default public.new_membership_reference_code();
