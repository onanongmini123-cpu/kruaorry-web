-- 082_teacher_monthly_annual_pricing
-- ราคาใหม่ (ครูสั่ง 5 ธ.ค. 2569): Teacher Pro รายปี 699 · รายเดือน 79
-- สมาชิกเดิม (Teacher 599 ที่ยังใช้งานอยู่) ต่ออายุปีถัดไป 599 ได้ 1 ครั้ง แล้วรอบต่อไป 699
-- Founder ต่ออายุ 599 ตามเงื่อนไขเดิม (trigger enforce_founder_100_cap บังคับไว้)
--
-- แนวทาง: สิทธิ์ทั้งหมดยังผูกกับ plan_id 'teacher' เหมือนเดิม (ไม่ต้องคัดลอกสิทธิ์สื่อ/ฟีเจอร์)
-- รอบบิล (ปี/เดือน) เก็บที่ใบสมัคร (upgrade_requests.billing_interval) และที่ subscriptions.billing_interval
-- ราคาต่ออายุครั้งถัดไปเก็บต่อ subscription (subscriptions.next_renewal_amount_thb)
--
-- ไม่แก้/ลบข้อมูลสมาชิกเดิม ยกเว้นเติมค่า next_renewal_amount_thb (คอลัมน์ใหม่)
--
-- rollback: supabase/rollbacks/20261205093006_082_teacher_monthly_annual_pricing.rollback.sql (ใช้ตาราง migration_backup_082)

-- 0) สำรองของเดิมไว้ในฐาน (ใช้กับไฟล์ rollback) — ฟังก์ชัน 4 ตัว + ราคาแผน teacher
create table public.migration_backup_082 (
  kind text not null,
  name text not null,
  definition text not null,
  saved_at timestamptz not null default now()
);
comment on table public.migration_backup_082 is 'ค่าก่อน migration 082 สำหรับ rollback (RLS เปิด ไม่มีสิทธิ์ anon/authenticated)';
alter table public.migration_backup_082 enable row level security;
revoke all on table public.migration_backup_082 from anon, authenticated;
insert into public.migration_backup_082 (kind, name, definition)
select 'function', p.proname, pg_get_functiondef(p.oid)
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('create_membership_application', 'activate_membership_internal', 'confirm_subscription_renewal', 'convert_founder_application_to_teacher');
insert into public.migration_backup_082 (kind, name, definition)
select 'plan', id, row_to_json(plans)::text from public.plans where id = 'teacher';

-- 1) รองรับรอบรายเดือน
alter table public.subscriptions drop constraint subscriptions_billing_interval_check;
alter table public.subscriptions add constraint subscriptions_billing_interval_check
  check (billing_interval = any (array['none', 'year', 'one_time', 'month']));

alter table public.upgrade_requests
  add column if not exists billing_interval text not null default 'year'
  check (billing_interval in ('year', 'month'));

alter table public.subscriptions
  add column if not exists next_renewal_amount_thb integer
  check (next_renewal_amount_thb is null or next_renewal_amount_thb > 0);

alter table public.plans
  add column if not exists monthly_price_amount_thb integer
  check (monthly_price_amount_thb is null or monthly_price_amount_thb > 0);

-- 2) ราคา Teacher ใหม่ (เดิมล็อกไว้ที่ 599 ด้วย constraint)
alter table public.plans drop constraint plans_teacher_offer_price;
alter table public.plans drop constraint plans_founder_teacher_renewal_price;
alter table public.plans add constraint plans_founder_renewal_price
  check (id <> 'founder' or renewal_price_amount_thb = 599);

update public.plans
set price_amount_thb = 699,
    renewal_price_amount_thb = 699,
    monthly_price_amount_thb = 79,
    price_label = '699 บาท/ปี หรือ 79 บาท/เดือน',
    note = 'แพ็กหลักสำหรับครู รายปีคุ้มกว่า (ประหยัด 249 บาท) หรือเลือกรายเดือน 79 บาท'
where id = 'teacher';

-- 3) ราคาต่ออายุครั้งถัดไปของสมาชิกปัจจุบัน
--    Founder → 599 · Teacher รายปีที่ซื้อ 599 และยังไม่เคยต่ออายุ → 599 (สิทธิ์ราคาเดิม 1 ครั้ง)
--    Teacher ที่เคยต่ออายุแล้ว → 699
update public.subscriptions s
set next_renewal_amount_thb = case
  when s.plan_id = 'founder' then 599
  when s.plan_id = 'teacher' and s.billing_interval = 'year'
    and coalesce(s.price_amount_thb, 599) = 599
    and not exists (
      select 1 from public.membership_payment_confirmations c
      where c.subscription_id = s.id and c.operation = 'renewal'
    ) then 599
  when s.plan_id = 'teacher' and s.billing_interval = 'year' then 699
  else null
end
where s.plan_id in ('founder', 'teacher')
  and s.next_renewal_amount_thb is null;

-- 4) สมัครใหม่: เลือกรอบบิลได้ (Founder = รายปีเท่านั้น)
drop function public.create_membership_application(text);
create function public.create_membership_application(p_plan_id text, p_billing_interval text default 'year')
 returns table(id uuid, reference_code text, plan_id text, status text, quoted_amount_thb integer, payment_reported_at timestamp with time zone, created_at timestamp with time zone)
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_plan public.plans%rowtype;
  v_request public.upgrade_requests%rowtype;
  v_interval text := coalesce(p_billing_interval, 'year');
  v_amount integer;
begin
  if v_user_id is null then
    raise exception 'Authenticated member required' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles profile where profile.id = v_user_id) then
    raise exception 'Member profile not found';
  end if;

  if v_interval not in ('year', 'month') then
    raise exception 'Billing interval must be year or month';
  end if;

  select * into v_plan
  from public.plans plan
  where plan.id = p_plan_id;

  if not found
    or v_plan.lifecycle_status <> 'active'
    or not v_plan.is_public
    or not v_plan.is_upgradeable
    or v_plan.price_amount_thb is null
    or v_plan.price_amount_thb <= 0
  then
    raise exception 'Plan is not available for membership applications';
  end if;

  if v_interval = 'month' and (p_plan_id = 'founder' or v_plan.monthly_price_amount_thb is null) then
    raise exception 'This plan has no monthly option';
  end if;

  v_amount := case when v_interval = 'month' then v_plan.monthly_price_amount_thb else v_plan.price_amount_thb end;

  perform pg_advisory_xact_lock(
    hashtextextended('membership-application:' || v_user_id::text, 0)
  );

  select * into v_request
  from public.upgrade_requests request
  where request.user_id = v_user_id
    and request.status = 'pending'
  order by request.created_at desc
  limit 1
  for update;

  if found and v_request.plan_id <> p_plan_id then
    raise exception 'มีใบสมัครแพ็กเกจอื่นที่รอดำเนินการอยู่ กรุณาใช้ขั้นตอนเปลี่ยนแพ็กเกจจากใบสมัครเดิม';
  elsif found and v_request.billing_interval <> v_interval then
    -- เปลี่ยนรอบบิลของใบสมัครเดิมได้ ถ้ายังไม่ได้แจ้งชำระ
    if v_request.payment_reported_at is not null or v_request.line_slip_received_at is not null then
      raise exception 'แจ้งชำระใบสมัครนี้แล้ว จึงเปลี่ยนรอบรายเดือน/รายปีไม่ได้ กรุณาติดต่อทีมงาน';
    end if;
    update public.upgrade_requests request
    set billing_interval = v_interval,
        quoted_amount_thb = v_amount
    where request.id = v_request.id
    returning * into v_request;
  elsif not found then
    if p_plan_id = 'founder'
      and (select capacity.is_full from public.get_founder_capacity() capacity)
    then
      raise exception 'Founder 100 is full';
    end if;

    insert into public.upgrade_requests (
      user_id, plan_id, status, quoted_amount_thb, billing_interval
    ) values (
      v_user_id, p_plan_id, 'pending', v_amount, v_interval
    )
    returning * into v_request;
  end if;

  id := v_request.id;
  reference_code := v_request.reference_code;
  plan_id := v_request.plan_id;
  status := v_request.status;
  quoted_amount_thb := v_request.quoted_amount_thb;
  payment_reported_at := v_request.payment_reported_at;
  created_at := v_request.created_at;
  return next;
end;
$function$;
revoke all on function public.create_membership_application(text, text) from public, anon;
grant execute on function public.create_membership_application(text, text) to authenticated, service_role;

-- 5) เปลี่ยนใบสมัคร Founder ที่เต็มแล้วเป็น Teacher (รายปี ราคาปัจจุบัน)
create or replace function public.convert_founder_application_to_teacher(p_request_id uuid)
 returns table(id uuid, reference_code text, plan_id text, status text, quoted_amount_thb integer, payment_reported_at timestamp with time zone, created_at timestamp with time zone)
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_request public.upgrade_requests%rowtype;
  v_teacher public.plans%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authenticated member required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('founder-seat-allocation', 0));
  perform pg_advisory_xact_lock(
    hashtextextended('membership-application:' || v_user_id::text, 0)
  );

  select * into v_request
  from public.upgrade_requests request
  where request.id = p_request_id
    and request.user_id = v_user_id
    and request.status = 'pending'
  for update;

  if not found then
    raise exception 'Pending membership application not found' using errcode = '42501';
  end if;

  select * into v_teacher
  from public.plans plan
  where plan.id = 'teacher'
    and plan.lifecycle_status = 'active'
    and plan.is_public
    and plan.is_upgradeable
    and plan.price_amount_thb > 0;

  if not found then
    raise exception 'Teacher membership is not available';
  end if;

  if v_request.plan_id = 'teacher' then
    id := v_request.id;
    reference_code := v_request.reference_code;
    plan_id := v_request.plan_id;
    status := v_request.status;
    quoted_amount_thb := v_request.quoted_amount_thb;
    payment_reported_at := v_request.payment_reported_at;
    created_at := v_request.created_at;
    return next;
    return;
  end if;

  if v_request.plan_id <> 'founder' then
    raise exception 'Only a pending Founder application can be converted to Teacher';
  end if;

  if exists (
    select 1
    from public.upgrade_requests request
    where request.user_id = v_user_id
      and request.plan_id = 'teacher'
      and request.status = 'pending'
      and request.id <> v_request.id
  ) then
    raise exception 'A pending Teacher application already exists';
  end if;

  update public.upgrade_requests request
  set
    plan_id = 'teacher',
    billing_interval = 'year',
    quoted_amount_thb = v_teacher.price_amount_thb,
    payment_reported_at = null
  where request.id = v_request.id
  returning * into v_request;

  id := v_request.id;
  reference_code := v_request.reference_code;
  plan_id := v_request.plan_id;
  status := v_request.status;
  quoted_amount_thb := v_request.quoted_amount_thb;
  payment_reported_at := v_request.payment_reported_at;
  created_at := v_request.created_at;
  return next;
end;
$function$;

-- 6) เปิดสิทธิ์: ใช้รอบบิลและยอดจากใบสมัคร
create or replace function public.activate_membership_internal(p_user_id uuid, p_plan_id text, p_source text, p_request_id uuid, p_actor_id uuid, p_reason text)
 returns uuid
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_plan public.plans%rowtype;
  v_previous record;
  v_subscription_id uuid;
  v_now timestamptz := now();
  v_period_end timestamptz;
  v_founder_count integer;
  v_interval text;
  v_price integer;
  v_next_renewal integer;
  v_request_interval text;
  v_request_amount integer;
begin
  if p_plan_id = 'free' then
    raise exception 'Use set_member_plan for the free plan';
  end if;

  select * into v_plan
  from public.plans
  where id = p_plan_id
  for share;

  if not found or v_plan.lifecycle_status = 'retired' then
    raise exception 'Plan is not available';
  end if;

  if v_plan.id <> 'free'
    and not v_plan.is_upgradeable
    and not (v_plan.lifecycle_status = 'legacy' and p_source = 'upgrade_request')
  then
    raise exception 'Plan is not available for new memberships';
  end if;

  if v_plan.lifecycle_status = 'legacy' and p_source <> 'upgrade_request' then
    raise exception 'Legacy plans cannot be assigned to new memberships';
  end if;

  if p_plan_id = 'founder' then
    perform pg_advisory_xact_lock(hashtextextended('founder-seat-allocation', 0));

    if exists (select 1 from public.founder_seat_ledger where user_id = p_user_id) then
      raise exception 'Founder price lock cannot be claimed again; use the renewal flow while continuity is active';
    end if;

    -- เพดานจริงอยู่ที่ get_founder_capacity() / enforce_founder_100_cap (080)
    if (select capacity.is_full from public.get_founder_capacity() capacity) then
      raise exception 'Founder 100 is full';
    end if;
  end if;

  if p_request_id is not null then
    select request.billing_interval, request.quoted_amount_thb
    into v_request_interval, v_request_amount
    from public.upgrade_requests request
    where request.id = p_request_id;
  end if;

  v_interval := case
    when v_plan.billing_interval = 'year' and v_request_interval = 'month' then 'month'
    else v_plan.billing_interval
  end;
  v_price := coalesce(
    v_request_amount,
    case when v_interval = 'month' then v_plan.monthly_price_amount_thb else v_plan.price_amount_thb end
  );
  v_next_renewal := case
    when p_plan_id = 'founder' then 599
    when v_interval = 'month' then v_plan.monthly_price_amount_thb
    when v_interval = 'year' then coalesce(v_plan.renewal_price_amount_thb, v_plan.price_amount_thb)
    else null
  end;

  for v_previous in
    select s.id, s.plan_id, s.status
    from public.subscriptions s
    where s.user_id = p_user_id
      and s.status in ('active', 'past_due')
    for update
  loop
    update public.subscriptions
    set
      status = 'cancelled',
      cancelled_at = v_now,
      founder_status = case when plan_id = 'founder' then 'lost_price_lock' else founder_status end,
      founder_price_lock = case when plan_id = 'founder' then false else founder_price_lock end
    where id = v_previous.id;

    insert into public.subscription_events (
      subscription_id, user_id, plan_id, event_type,
      previous_status, new_status, actor_id, metadata
    ) values (
      v_previous.id, p_user_id, v_previous.plan_id,
      case when v_previous.plan_id = 'founder' then 'founder_price_lock_lost' else 'plan_changed' end,
      v_previous.status, 'cancelled', p_actor_id,
      jsonb_build_object('reason', coalesce(p_reason, 'membership_replaced'))
    );
  end loop;

  v_period_end := case
    when v_interval = 'year' then v_now + interval '1 year'
    when v_interval = 'month' then v_now + interval '1 month'
    else null
  end;

  insert into public.subscriptions (
    user_id, plan_id, status, source, approved_from_request_id,
    price_amount_thb, billing_interval, started_at,
    current_period_start, current_period_end, founder_started_at,
    founder_status, founder_price_lock, created_by, next_renewal_amount_thb
  ) values (
    p_user_id, p_plan_id, 'active', p_source, p_request_id,
    v_price, v_interval, v_now,
    v_now, v_period_end,
    case when p_plan_id = 'founder' then v_now else null end,
    case when p_plan_id = 'founder' then 'active' else null end,
    p_plan_id = 'founder', p_actor_id, v_next_renewal
  )
  returning id into v_subscription_id;

  insert into public.subscription_events (
    subscription_id, user_id, plan_id, event_type,
    previous_status, new_status, actor_id, metadata
  ) values (
    v_subscription_id, p_user_id, p_plan_id, 'activated',
    null, 'active', p_actor_id,
    jsonb_build_object('source', p_source, 'reason', coalesce(p_reason, 'activation'), 'billing_interval', v_interval)
  );

  perform set_config('app.membership_plan_change_allowed', 'on', true);
  update public.profiles set plan = p_plan_id where id = p_user_id;
  return v_subscription_id;
end;
$function$;

-- 7) ต่ออายุ: รายปี/รายเดือน · ยอด = next_renewal_amount_thb ของสมาชิกคนนั้น
create or replace function public.confirm_subscription_renewal(p_subscription_id uuid, p_amount_thb integer, p_payment_reference text, p_paid_at timestamp with time zone, p_idempotency_key uuid)
 returns timestamp with time zone
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_actor_id uuid := (select auth.uid());
  v_subscription public.subscriptions%rowtype;
  v_plan public.plans%rowtype;
  v_existing public.membership_payment_confirmations%rowtype;
  v_expected_amount integer;
  v_next_renewal integer;
  v_period interval;
  v_confirmed_at timestamptz := now();
  v_new_period_end timestamptz;
  v_confirmation_id uuid := gen_random_uuid();
  v_payment_reference text := btrim(p_payment_reference);
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_idempotency_key is null then
    raise exception 'Idempotency key is required';
  end if;
  if p_amount_thb is null or p_amount_thb <= 0 then
    raise exception 'Confirmed payment amount must be positive';
  end if;
  if v_payment_reference is null or v_payment_reference = '' or char_length(v_payment_reference) > 200 then
    raise exception 'Payment reference is required and must not exceed 200 characters';
  end if;
  if p_paid_at is null then
    raise exception 'Paid timestamp is required';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('membership-payment:' || p_idempotency_key::text, 0)
  );

  select * into v_existing
  from public.membership_payment_confirmations confirmation
  where confirmation.idempotency_key = p_idempotency_key;

  if found then
    if v_existing.operation = 'renewal'
      and v_existing.subscription_id = p_subscription_id
      and v_existing.amount_thb = p_amount_thb
      and lower(btrim(v_existing.payment_reference)) = lower(v_payment_reference)
      and v_existing.paid_at = p_paid_at
      and v_existing.result_period_end is not null
    then
      return v_existing.result_period_end;
    end if;
    raise exception 'Idempotency key was already used for a different payment operation';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('founder-seat-allocation', 0));

  select * into v_subscription
  from public.subscriptions subscription
  where subscription.id = p_subscription_id
  for update;

  if not found then
    raise exception 'Subscription not found';
  end if;
  if v_subscription.status not in ('active', 'past_due', 'expired') then
    raise exception 'Cancelled or revoked subscriptions cannot be renewed';
  end if;
  if v_subscription.billing_interval not in ('year', 'month')
    or v_subscription.source in ('legacy', 'trial')
    or v_subscription.current_period_end is null
  then
    raise exception 'Preserved, trial or non-recurring memberships cannot be renewed';
  end if;

  select * into v_plan
  from public.plans plan
  where plan.id = v_subscription.plan_id
  for share;

  if not found or v_plan.lifecycle_status <> 'active' then
    raise exception 'This plan cannot be renewed; choose a current plan';
  end if;

  v_period := case when v_subscription.billing_interval = 'month' then interval '1 month' else interval '1 year' end;

  v_expected_amount := case
    when v_plan.id = 'founder' then 599
    else coalesce(
      v_subscription.next_renewal_amount_thb,
      case when v_subscription.billing_interval = 'month' then v_plan.monthly_price_amount_thb
           else coalesce(v_plan.renewal_price_amount_thb, v_plan.price_amount_thb) end
    )
  end;
  if v_expected_amount is null or v_expected_amount <= 0 then
    raise exception 'This plan has no valid renewal price';
  end if;
  if p_amount_thb <> v_expected_amount then
    raise exception 'Confirmed amount % does not match renewal amount %', p_amount_thb, v_expected_amount;
  end if;

  -- รอบถัดไปหลังต่ออายุครั้งนี้: ราคาปกติ (สิทธิ์ 599 ของสมาชิกเดิมใช้ได้ครั้งเดียว)
  v_next_renewal := case
    when v_plan.id = 'founder' then 599
    when v_subscription.billing_interval = 'month' then v_plan.monthly_price_amount_thb
    else coalesce(v_plan.renewal_price_amount_thb, v_plan.price_amount_thb)
  end;

  v_new_period_end := case
    when v_subscription.status = 'expired'
      or v_subscription.current_period_end <= v_confirmed_at
    then v_confirmed_at + v_period
    else v_subscription.current_period_end + v_period
  end;

  insert into public.membership_payment_confirmations (
    id, idempotency_key, operation, subscription_id, user_id, plan_id,
    amount_thb, payment_reference, paid_at, confirmed_at, confirmed_by,
    result_period_end
  ) values (
    v_confirmation_id, p_idempotency_key, 'renewal', v_subscription.id,
    v_subscription.user_id, v_subscription.plan_id, p_amount_thb,
    v_payment_reference, p_paid_at, v_confirmed_at, v_actor_id, v_new_period_end
  );

  if v_subscription.plan_id = 'founder' then
    perform set_config(
      'app.membership_founder_renewal_confirmation_id',
      v_confirmation_id::text,
      true
    );
  end if;

  update public.subscriptions
  set
    status = 'active',
    current_period_start = case
      when v_subscription.status = 'expired'
        or v_subscription.current_period_end <= v_confirmed_at
      then v_confirmed_at
      else v_subscription.current_period_start
    end,
    current_period_end = v_new_period_end,
    price_amount_thb = v_expected_amount,
    next_renewal_amount_thb = v_next_renewal,
    founder_status = case when plan_id = 'founder' then 'active' else founder_status end,
    founder_price_lock = case when plan_id = 'founder' then false else founder_price_lock end
  where id = v_subscription.id;

  if v_subscription.plan_id = 'founder' then
    perform set_config('app.membership_founder_renewal_confirmation_id', '', true);
  end if;

  insert into public.subscription_events (
    subscription_id, user_id, plan_id, event_type,
    previous_status, new_status, actor_id, metadata
  ) values (
    v_subscription.id, v_subscription.user_id, v_subscription.plan_id,
    'renewed', v_subscription.status, 'active', v_actor_id,
    jsonb_build_object(
      'new_period_end', v_new_period_end,
      'price_amount_thb', v_expected_amount,
      'billing_interval', v_subscription.billing_interval,
      'payment_confirmation_id', v_confirmation_id
    )
  );

  perform set_config('app.membership_plan_change_allowed', 'on', true);
  update public.profiles
  set plan = v_subscription.plan_id
  where id = v_subscription.user_id
    and plan in ('free', v_subscription.plan_id);
  if not found then
    raise exception 'Profile plan conflicts with the subscription being renewed';
  end if;
  perform set_config('app.membership_plan_change_allowed', 'off', true);

  return v_new_period_end;
end;
$function$;
