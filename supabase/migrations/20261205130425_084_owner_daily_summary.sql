-- 084_owner_daily_summary
-- สรุปยอดรายวันส่งเข้า LINE เจ้าของเว็บ ทุกคืน 21:00 น. (เวลาไทย) ผ่าน Edge Function owner-daily-summary
-- อ่านอย่างเดียว ไม่แตะสิทธิ์/ข้อมูลสมาชิก
-- rollback:
--   select cron.unschedule('owner-daily-summary');
--   drop function if exists public.owner_daily_summary(date);
--   drop table if exists public.owner_daily_summary_sent;

-- กันส่งซ้ำ: 1 ข้อความต่อวัน (ฟังก์ชันไม่ต้องมีรหัสลับ ใครเรียกซ้ำก็ไม่ส่งเพิ่ม)
create table if not exists public.owner_daily_summary_sent (
  summary_day date primary key,
  sent_at timestamptz not null default now()
);
comment on table public.owner_daily_summary_sent is
  'บันทึกการส่งสรุปยอดรายวันเข้า LINE เจ้าของเว็บ (084) · เขียนโดย Edge Function owner-daily-summary เท่านั้น';
alter table public.owner_daily_summary_sent enable row level security;
revoke all on table public.owner_daily_summary_sent from anon, authenticated;

-- ตัวเลขสรุปของวัน (วันตามเวลาไทย) — ใช้เฉพาะ service_role
create or replace function public.owner_daily_summary(p_day date default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with d as (
    select coalesce(p_day, (now() at time zone 'Asia/Bangkok')::date) as day
  ),
  r as (
    select
      day,
      (day::timestamp at time zone 'Asia/Bangkok') as day_start,
      ((day + 1)::timestamp at time zone 'Asia/Bangkok') as day_end,
      (date_trunc('month', day)::timestamp at time zone 'Asia/Bangkok') as month_start
    from d
  ),
  pay as (
    select
      c.amount_thb,
      c.confirmed_at,
      case
        when c.plan_id = 'founder' then 'Founder'
        when coalesce(ur.billing_interval, s.billing_interval) = 'month' then 'Teacher Pro รายเดือน'
        else 'Teacher Pro รายปี'
      end || case when c.operation = 'renewal' then ' (ต่ออายุ)' else '' end as label
    from public.membership_payment_confirmations c
    left join public.upgrade_requests ur on ur.id = c.request_id
    left join public.subscriptions s on s.id = c.subscription_id
    cross join r
    where c.confirmed_at >= r.month_start and c.confirmed_at < r.day_end
  )
  select jsonb_build_object(
    'day', r.day,
    'income_today_thb', coalesce((select sum(amount_thb) from pay where confirmed_at >= r.day_start), 0),
    'payments_today', (select count(*) from pay where confirmed_at >= r.day_start),
    'income_today_by_plan', coalesce((
      select jsonb_agg(jsonb_build_object('label', label, 'count', n, 'thb', thb) order by thb desc)
      from (
        select label, count(*) n, sum(amount_thb) thb
        from pay where confirmed_at >= r.day_start group by label
      ) x
    ), '[]'::jsonb),
    'income_month_thb', coalesce((select sum(amount_thb) from pay), 0),
    'payments_month', (select count(*) from pay),
    'new_signups_today', (
      select count(*) from public.profiles p
      where p.created_at >= r.day_start and p.created_at < r.day_end
    ),
    'trials_started_today', (
      select count(*) from public.subscriptions s
      where s.source = 'trial' and s.started_at >= r.day_start and s.started_at < r.day_end
    ),
    'trials_active', (
      select count(*) from public.subscriptions s
      where s.source = 'trial' and s.status = 'active' and s.current_period_end > now()
    ),
    'pending_requests', (select count(*) from public.upgrade_requests u where u.status = 'pending'),
    'pending_paid_reported', (
      select count(*) from public.upgrade_requests u
      where u.status = 'pending' and u.payment_reported_at is not null
    ),
    'paid_members_active', (
      select count(distinct s.user_id) from public.subscriptions s
      where s.source <> 'trial'
        and s.status in ('active', 'past_due')
        and (s.current_period_end is null or s.current_period_end > now())
    ),
    'founder_remaining', (select f.remaining from public.get_founder_capacity() f limit 1)
  )
  from r;
$$;

revoke all on function public.owner_daily_summary(date) from public, anon, authenticated;
grant execute on function public.owner_daily_summary(date) to service_role;

-- 14:00 UTC = 21:00 น. เวลาไทย
select cron.schedule(
  'owner-daily-summary',
  '0 14 * * *',
  $$select net.http_post(
      url := 'https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1/owner-daily-summary',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    );$$
);
