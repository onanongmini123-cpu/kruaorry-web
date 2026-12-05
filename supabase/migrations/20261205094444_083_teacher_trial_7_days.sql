-- 083_teacher_trial_7_days
-- ทดลอง Teacher Pro ฟรี 7 วัน (ครูสั่ง 5 ธ.ค. 2569): สิทธิ์เต็มเหมือน Teacher รวมดาวน์โหลด
-- เงื่อนไข: ล็อกอิน (ไม่ใช่บัญชีชั่วคราว) + ยืนยันอีเมลแล้ว + ไม่เคยมีสมาชิก/ทดลองมาก่อน · ได้ครั้งเดียวต่อบัญชี
-- หมดเองเมื่อครบ 7 วัน (membership_plan_for_user เช็ก current_period_end) · เตือนวันสุดท้ายผ่าน 081
-- ไม่แตะข้อมูลเดิม
-- rollback:
--   drop function if exists public.start_teacher_trial();
--   drop function if exists public.my_teacher_trial_status();
--   drop index if exists public.subscriptions_one_trial_per_user;
--   (คืน check เดิมได้เมื่อไม่มีแถว source = 'trial')
--   alter table public.subscriptions drop constraint subscriptions_source_check;
--   alter table public.subscriptions add constraint subscriptions_source_check check (source = any (array['legacy','upgrade_request','admin','renewal']));

alter table public.subscriptions drop constraint subscriptions_source_check;
alter table public.subscriptions add constraint subscriptions_source_check
  check (source = any (array['legacy', 'upgrade_request', 'admin', 'renewal', 'trial']));

create unique index if not exists subscriptions_one_trial_per_user
  on public.subscriptions (user_id) where source = 'trial';

-- สถานะสิทธิ์ทดลองของผู้ใช้ปัจจุบัน: eligible | used | member | unconfirmed | signed_out
create or replace function public.my_teacher_trial_status()
 returns text
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null
    or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
  then
    return 'signed_out';
  end if;
  if exists (select 1 from public.subscriptions s where s.user_id = v_user_id and s.source = 'trial') then
    return 'used';
  end if;
  if exists (select 1 from public.subscriptions s where s.user_id = v_user_id) then
    return 'member';
  end if;
  if not exists (select 1 from auth.users u where u.id = v_user_id and u.email_confirmed_at is not null) then
    return 'unconfirmed';
  end if;
  return 'eligible';
end;
$function$;
revoke all on function public.my_teacher_trial_status() from public, anon;
grant execute on function public.my_teacher_trial_status() to authenticated, service_role;

-- เริ่มทดลอง 7 วัน — คืนวันหมดอายุ
create or replace function public.start_teacher_trial()
 returns timestamp with time zone
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_status text;
  v_now timestamptz := now();
  v_end timestamptz := now() + interval '7 days';
  v_subscription_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authenticated member required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('membership-application:' || v_user_id::text, 0));

  v_status := public.my_teacher_trial_status();
  if v_status = 'used' then
    raise exception 'บัญชีนี้ใช้สิทธิ์ทดลองฟรีไปแล้ว';
  elsif v_status = 'member' then
    raise exception 'สิทธิ์ทดลองฟรีสำหรับบัญชีที่ยังไม่เคยเป็นสมาชิกเท่านั้น';
  elsif v_status = 'unconfirmed' then
    raise exception 'กรุณายืนยันอีเมลก่อนเริ่มทดลองใช้ฟรี';
  elsif v_status <> 'eligible' then
    raise exception 'Authenticated member required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.plans p
    where p.id = 'teacher' and p.lifecycle_status = 'active' and p.is_upgradeable
  ) then
    raise exception 'Teacher membership is not available';
  end if;

  insert into public.subscriptions (
    user_id, plan_id, status, source, price_amount_thb, billing_interval,
    started_at, current_period_start, current_period_end, created_by
  ) values (
    v_user_id, 'teacher', 'active', 'trial', 0, 'none',
    v_now, v_now, v_end, v_user_id
  )
  returning id into v_subscription_id;

  insert into public.subscription_events (
    subscription_id, user_id, plan_id, event_type, previous_status, new_status, actor_id, metadata
  ) values (
    v_subscription_id, v_user_id, 'teacher', 'activated', null, 'active', v_user_id,
    jsonb_build_object('source', 'trial', 'reason', 'teacher_trial_7_days', 'ends_at', v_end)
  );

  perform set_config('app.membership_plan_change_allowed', 'on', true);
  update public.profiles set plan = 'teacher' where id = v_user_id and plan = 'free';
  perform set_config('app.membership_plan_change_allowed', 'off', true);

  return v_end;
end;
$function$;
revoke all on function public.start_teacher_trial() from public, anon;
grant execute on function public.start_teacher_trial() to authenticated, service_role;
