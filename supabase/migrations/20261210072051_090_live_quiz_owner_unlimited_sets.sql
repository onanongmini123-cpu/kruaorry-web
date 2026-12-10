-- 090: เจ้าของเว็บ (profiles.role = 'owner') สร้างชุดคำถาม "สร้างเกมเอง" ได้ไม่จำกัด
-- เดิม (070): owner/admin ถูกจำกัด 200 ชุด · owner มี 200 ชุดแล้ว (10 ธ.ค. 2569) จึงเพิ่มไม่ได้
-- แก้เฉพาะ public.live_quiz_sets_guard(): owner = ไม่จำกัด · admin = 200 เหมือนเดิม · สมาชิกตามแพ็กเหมือนเดิม
-- ไม่แตะตาราง ไม่แตะข้อมูล · ย้อนกลับ: supabase/rollbacks/20261210072051_090_live_quiz_owner_unlimited_sets.rollback.sql

create or replace function public.live_quiz_sets_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_found boolean;
begin
  if tg_op = 'INSERT' then
    -- Serialise one member's inserts so two tabs cannot both pass the cap.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('live_quiz_sets:' || new.owner_id::text, 0));
    -- The insert policy makes owner_id the signed-in member, so the caller's plan is the owner's plan.
    if coalesce(public.is_owner(), false) then
      -- 090: the site owner (role owner) adds as many sets as she likes (owner decision 10 Dec 2026).
      v_limit := null;
    elsif coalesce(public.is_admin(), false) then
      v_limit := 200;
    else
      select true, pf.limit_value::integer
        into v_found, v_limit
      from public.plan_features pf
      where pf.plan_id = public.current_user_plan_id()
        and pf.feature_id = 'live_quiz.max_sets'
        and pf.enabled = true;
      -- No row: the free amount. Null limit ("unlimited"): the hard cap.
      v_limit := case when v_found then least(coalesce(v_limit, 200), 200) else 5 end;
    end if;
    if v_limit is not null
       and (select count(*) from public.live_quiz_sets s where s.owner_id = new.owner_id) >= v_limit then
      raise exception 'Live quiz set limit reached (%)', v_limit using errcode = '54000';
    end if;
    new.created_at := pg_catalog.now();
  else
    new.created_at := old.created_at;
    -- Turning the share link on or off is not an edit of the set.
    if new.title is not distinct from old.title and new.questions is not distinct from old.questions then
      new.updated_at := old.updated_at;
      return new;
    end if;
  end if;
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;
