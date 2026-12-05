-- Rollback 082 — ใช้เมื่อยังไม่มีสมาชิกรายเดือน (ตรวจก่อน: select count(*) from public.subscriptions where billing_interval = 'month';)
-- คืนฟังก์ชันเดิม 4 ตัวจาก migration_backup_082 · คืนราคา Teacher 599 · คืน constraint เดิม
-- คอลัมน์ใหม่ (upgrade_requests.billing_interval, subscriptions.next_renewal_amount_thb, plans.monthly_price_amount_thb) ปล่อยไว้ได้ ไม่กระทบโค้ดเดิม
begin;
do $$
declare r record;
begin
  if exists (select 1 from public.subscriptions where billing_interval = 'month') then
    raise exception 'มีสมาชิกรายเดือนแล้ว — rollback อัตโนมัติไม่ได้ ต้องตัดสินใจรายคน';
  end if;
  drop function if exists public.create_membership_application(text, text);
  for r in select definition from public.migration_backup_082 where kind = 'function' loop
    execute r.definition;
  end loop;
end $$;
revoke all on function public.create_membership_application(text) from public, anon;
grant execute on function public.create_membership_application(text) to authenticated, service_role;

update public.plans
set price_amount_thb = 599, renewal_price_amount_thb = 599, monthly_price_amount_thb = null,
    price_label = '599 บาท/ปี', note = 'แพ็กหลักสำหรับครู ไม่ถึงวันละ 2 บาท'
where id = 'teacher';
alter table public.plans drop constraint if exists plans_founder_renewal_price;
alter table public.plans add constraint plans_teacher_offer_price check (id <> 'teacher' or price_amount_thb is not distinct from 599);
alter table public.plans add constraint plans_founder_teacher_renewal_price check (id <> all (array['founder', 'teacher']) or renewal_price_amount_thb is not distinct from 599);
commit;
