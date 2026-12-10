-- rollback 088: ลบสถิติการเปิดสื่อ · คืนการเก็บยอดผู้เข้าชม 90 วันแบบ 065
-- หมายเหตุ: รอบ prune ถัดไปจะลบยอดผู้เข้าชมที่เก่ากว่า 90 วัน
drop function if exists public.owner_resource_usage(integer);
drop function if exists public.record_resource_use(uuid, text);
create or replace function public.prune_site_visits()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_deleted integer;
begin
  delete from public.site_visit_daily where visit_date < public.site_visit_bangkok_date(pg_catalog.now()) - 90;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end; $$;
create or replace function public.owner_site_visit_summary(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_days integer; v_today date; v_result jsonb;
begin
  if not coalesce(public.is_owner(), false) then
    raise exception 'Only the site owner can read visitor numbers' using errcode = '42501';
  end if;
  v_days := least(greatest(coalesce(p_days, 30), 1), 90);
  v_today := public.site_visit_bangkok_date(pg_catalog.now());
  with daily as (
    select d::date as day, (select count(*) from public.site_visit_daily v where v.visit_date = d::date)::integer as visitors
    from pg_catalog.generate_series(v_today - (v_days - 1), v_today, interval '1 day') as d
  )
  select jsonb_build_object('timezone', 'Asia/Bangkok',
    'today', (select count(*) from public.site_visit_daily where visit_date = v_today)::integer,
    'last_7_days', (select count(*) from public.site_visit_daily where visit_date > v_today - 7 and visit_date <= v_today)::integer,
    'last_30_days', (select count(*) from public.site_visit_daily where visit_date > v_today - 30 and visit_date <= v_today)::integer,
    'days', coalesce((select jsonb_agg(jsonb_build_object('date', day, 'visitors', visitors) order by day) from daily), '[]'::jsonb)
  ) into v_result;
  return v_result;
end; $$;
revoke all on function public.prune_site_visits() from public, anon, authenticated;
grant execute on function public.prune_site_visits() to service_role;
revoke all on function public.owner_site_visit_summary(integer) from public, anon;
grant execute on function public.owner_site_visit_summary(integer) to authenticated;
drop table if exists public.resource_use_daily;
