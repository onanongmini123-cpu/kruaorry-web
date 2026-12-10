-- 088_resource_use_stats — สถิติ "สื่อที่ครูเปิดใช้บ่อย" + เก็บยอดผู้เข้าชม 13 เดือน (10 ธ.ค. 2569)
--
-- เพิ่ม (ไม่แก้ข้อมูลเดิม)
--   public.resource_use_daily (use_date, resource_id, viewer_day_key): 1 แถว/คน/สื่อ/วันไทย
--     นับเมื่อเปิดสื่อสำเร็จ (/api/resources/<id>/open) หรือดาวน์โหลดสำเร็จ (/download)
--     viewer_day_key = HMAC รายวันแบบเดียวกับ 065 (ไม่มี IP อีเมล user id) · RLS เปิด ไม่มี policy
--   public.record_resource_use(uuid, text): service_role เท่านั้น (เรียกจาก server หลังตอบผู้ใช้แล้ว)
--   public.owner_resource_usage(p_days int): เจ้าของเว็บเท่านั้น · 10 อันดับ
-- เปลี่ยน
--   prune_site_visits: เก็บ 400 วัน (เดิม 90) เพื่อดูปฏิทินย้อนหลัง 13 เดือน (ครูตกลง 10 ธ.ค.)
--   owner_site_visit_summary: p_days สูงสุด 400 (เดิม 90) · ผลลัพธ์เดิมไม่เปลี่ยนรูปแบบ
-- rollback: supabase/rollbacks/20261210030229_088_resource_use_stats.rollback.sql
set local lock_timeout = '5s';

create table if not exists public.resource_use_daily (
  use_date date not null,
  resource_id uuid not null references public.resources (id) on delete cascade,
  viewer_day_key text not null check (viewer_day_key ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  primary key (use_date, resource_id, viewer_day_key)
);
create index if not exists resource_use_daily_resource_idx on public.resource_use_daily (resource_id, use_date);
comment on table public.resource_use_daily is
  '088: 1 แถวต่อคน/สื่อ/วันไทย เมื่อเปิดหรือดาวน์โหลดสื่อสำเร็จ · key รายวันจาก server ไม่มีข้อมูลส่วนตัว · อ่านผ่าน owner_resource_usage เท่านั้น';
alter table public.resource_use_daily enable row level security;
revoke all on table public.resource_use_daily from public, anon, authenticated;

create or replace function public.prune_site_visits()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
  v_cutoff date := public.site_visit_bangkok_date(pg_catalog.now()) - 400;
begin
  delete from public.site_visit_daily where visit_date < v_cutoff;
  get diagnostics v_deleted = row_count;
  delete from public.resource_use_daily where use_date < v_cutoff;
  return v_deleted;
end;
$$;

create or replace function public.record_resource_use(p_resource_id uuid, p_viewer_day_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer;
begin
  if p_resource_id is null or p_viewer_day_key is null or p_viewer_day_key !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid resource use' using errcode = '22023';
  end if;
  insert into public.resource_use_daily (use_date, resource_id, viewer_day_key)
  select public.site_visit_bangkok_date(pg_catalog.now()), r.id, p_viewer_day_key
    from public.resources r where r.id = p_resource_id
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  return v_inserted = 1;
end;
$$;

create or replace function public.owner_site_visit_summary(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer;
  v_today date;
  v_result jsonb;
begin
  if not coalesce(public.is_owner(), false) then
    raise exception 'Only the site owner can read visitor numbers' using errcode = '42501';
  end if;
  v_days := least(greatest(coalesce(p_days, 30), 1), 400);
  v_today := public.site_visit_bangkok_date(pg_catalog.now());
  with daily as (
    select d::date as day,
      (select count(*) from public.site_visit_daily v where v.visit_date = d::date)::integer as visitors
    from pg_catalog.generate_series(v_today - (v_days - 1), v_today, interval '1 day') as d
  )
  select jsonb_build_object(
    'timezone', 'Asia/Bangkok',
    'today', (select count(*) from public.site_visit_daily where visit_date = v_today)::integer,
    'last_7_days', (select count(*) from public.site_visit_daily where visit_date > v_today - 7 and visit_date <= v_today)::integer,
    'last_30_days', (select count(*) from public.site_visit_daily where visit_date > v_today - 30 and visit_date <= v_today)::integer,
    'days', coalesce((select jsonb_agg(jsonb_build_object('date', day, 'visitors', visitors) order by day) from daily), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- p_days null/0 = ทั้งหมดที่เก็บไว้ (≤400 วัน)
create or replace function public.owner_resource_usage(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := public.site_visit_bangkok_date(pg_catalog.now());
  v_from date;
begin
  if not coalesce(public.is_owner(), false) then
    raise exception 'Only the site owner can read usage numbers' using errcode = '42501';
  end if;
  v_from := case when coalesce(p_days, 0) <= 0 then v_today - 400 else v_today - (least(p_days, 400) - 1) end;
  return jsonb_build_object(
    'since', (select min(use_date) from public.resource_use_daily),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.resource_id, 'slug', r.slug, 'title', r.title, 'access_mode', r.access_mode, 'users', t.users) order by t.users desc, r.title)
      from (
        select u.resource_id, count(*)::integer as users
          from public.resource_use_daily u
         where u.use_date between v_from and v_today
         group by u.resource_id
         order by count(*) desc
         limit 10
      ) t join public.resources r on r.id = t.resource_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.record_resource_use(uuid, text) from public, anon, authenticated;
grant execute on function public.record_resource_use(uuid, text) to service_role;
revoke all on function public.owner_resource_usage(integer) from public, anon;
grant execute on function public.owner_resource_usage(integer) to authenticated;
revoke all on function public.prune_site_visits() from public, anon, authenticated;
grant execute on function public.prune_site_visits() to service_role;
revoke all on function public.owner_site_visit_summary(integer) from public, anon;
grant execute on function public.owner_site_visit_summary(integer) to authenticated;
