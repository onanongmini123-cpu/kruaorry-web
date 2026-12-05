-- 080_founder_final_10
-- โปร Founder 299: รับเพิ่มอีก 10 ที่สุดท้าย (ใช้ไป 29 → เพดานใหม่ 39) แล้วปิดอัตโนมัติ
-- ไม่แตะข้อมูลเดิม: แก้แค่ตัวเลขเพดานในฟังก์ชัน 2 ตัว + ข้อความ note ของแผน founder
-- rollback: เปลี่ยน 39 กลับเป็น 100 ในสองฟังก์ชัน และคืน note เดิม:
--   'เฉพาะ 100 คนแรกที่ครูอรรี่ยืนยันชำระเงินจริง การส่งคำขอยังไม่จองสิทธิ์ และต่ออายุปีถัดไป 599 บาท/ปี'

create or replace function public.get_founder_capacity()
 returns table(used integer, capacity integer, remaining integer, is_full boolean)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select
    grant_count as used,
    39 as capacity,
    greatest(0, 39 - grant_count) as remaining,
    grant_count >= 39 as is_full
  from (select public.active_founder_seat_count() as grant_count) counts;
$function$;

create or replace function public.enforce_founder_100_cap()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_slot smallint;
begin
  if tg_op = 'UPDATE'
    and old.user_id is distinct from new.user_id
    and (old.plan_id = 'founder' or new.plan_id = 'founder')
  then
    raise exception 'Founder subscription owner cannot be changed';
  end if;

  if new.plan_id <> 'founder' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.plan_id = 'founder' then
    if not exists (
      select 1 from public.founder_seat_ledger ledger
      where ledger.user_id = new.user_id
    ) then
      raise exception 'Founder promotion grant ledger is missing';
    end if;

    if (
      (old.status not in ('active', 'past_due') and new.status in ('active', 'past_due'))
      or (
        new.current_period_end is not null
        and (
          old.current_period_end is null
          or new.current_period_end > old.current_period_end
        )
      )
    ) and not exists (
      select 1
      from public.membership_payment_confirmations confirmation
      where confirmation.id = nullif(
          current_setting('app.membership_founder_renewal_confirmation_id', true),
          ''
        )::uuid
        and confirmation.operation = 'renewal'
        and confirmation.subscription_id = new.id
        and confirmation.plan_id = 'founder'
        and confirmation.amount_thb = 599
        and confirmation.confirmed_at = transaction_timestamp()
        and confirmation.result_period_end = new.current_period_end
    ) then
      raise exception 'Founder renewal requires an audited 599 THB payment confirmation';
    end if;

    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('founder-seat-allocation', 0));

  if exists (
    select 1 from public.founder_seat_ledger ledger
    where ledger.user_id = new.user_id
  ) then
    raise exception 'Founder membership cannot be claimed twice';
  end if;

  if new.source <> 'upgrade_request'
    or new.approved_from_request_id is null
    or new.price_amount_thb is distinct from 299
    or not exists (
      select 1
      from public.upgrade_requests request
      where request.id = new.approved_from_request_id
        and request.user_id = new.user_id
        and request.plan_id = 'founder'
        and request.quoted_amount_thb = 299
        and request.payment_confirmed_amount_thb = 299
        and request.payment_paid_at is not null
        and request.payment_confirmed_at is not null
        and request.payment_confirmed_by is not null
        and request.payment_reference is not null
    )
  then
    raise exception 'Founder activation requires an admin-confirmed 299 THB payment application';
  end if;

  -- 080: เพดานลดจาก 100 เหลือ 39 (รอบสุดท้าย 10 ที่)
  select candidate.slot_number::smallint into v_slot
  from generate_series(1, 39) as candidate(slot_number)
  where not exists (
    select 1
    from public.founder_seat_ledger ledger
    where ledger.slot_number = candidate.slot_number
  )
  order by candidate.slot_number
  limit 1;

  if v_slot is null then
    raise exception 'Founder 100 is full'; -- คงข้อความเดิม เผื่อหน้าเว็บจับข้อความนี้อยู่
  end if;

  insert into public.founder_seat_ledger (user_id, granted_at, slot_number)
  values (new.user_id, coalesce(new.founder_started_at, now()), v_slot);
  return new;
end;
$function$;

update public.plans
set note = 'รอบสุดท้าย! รับเพิ่มอีก 10 ท่านเท่านั้น นับเฉพาะคนที่ครูอรรี่ยืนยันชำระเงินจริง (การส่งคำขอยังไม่จองสิทธิ์) ปีถัดไปต่ออายุ 599 บาท/ปี'
where id = 'founder';
