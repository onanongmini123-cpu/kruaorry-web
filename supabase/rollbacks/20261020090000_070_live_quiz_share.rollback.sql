-- ROLLBACK of 070 (share links for live quiz sets). Every share link stops working;
-- saved question sets are kept. Restores the 069 set guard.

set local lock_timeout = '5s';

drop function if exists public.live_quiz_shared_set(text);
drop function if exists public.live_quiz_share_set(uuid, boolean);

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
    if coalesce(public.is_admin(), false) then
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
    if (select count(*) from public.live_quiz_sets s where s.owner_id = new.owner_id) >= v_limit then
      raise exception 'Live quiz set limit reached (%)', v_limit using errcode = '54000';
    end if;
    new.created_at := pg_catalog.now();
  else
    new.created_at := old.created_at;
  end if;
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.live_quiz_sets_guard() from public, anon, authenticated;

drop index if exists public.live_quiz_sets_share_code_key;
alter table public.live_quiz_sets drop constraint if exists live_quiz_sets_share_code_format;
alter table public.live_quiz_sets drop column if exists share_code;
