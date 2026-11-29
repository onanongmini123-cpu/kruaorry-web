-- 068: let staff see which members have not confirmed their e-mail. ADDITIVE ONLY, READ ONLY.
--
-- WHY
--   A member who never clicks the confirmation link cannot sign in. On 29 Nov 2026 four
--   Teacher Pro members (Pro given from the admin page) could not sign in for this reason.
--   The admin member list now shows a warning badge, and the plan-change dialog warns
--   before Pro is given to an unconfirmed account.
--
-- WHAT THIS ADDS (nothing existing is changed; no table, no data change)
--   public.admin_unconfirmed_member_ids(): staff only (public.is_admin(): admin or owner,
--     checked first, error 42501 otherwise). Returns (user_id, signed_up_at) for every
--     auth.users row whose email_confirmed_at is null. No e-mail, password or token is
--     returned; the admin page already reads e-mails from public.profiles.
--     authenticated may execute (the staff check is inside); anon may not.
--
-- ROLLBACK
--   supabase/rollbacks/20261018090000_068_admin_unconfirmed_emails.rollback.sql
--
-- APPLY (not applied by this repository; run by the project owner)
--   supabase migration list; supabase db push --dry-run; staging first; then
--   supabase/verification/068-verify.sql (every row ok = true).

set local lock_timeout = '5s';

create or replace function public.admin_unconfirmed_member_ids()
returns table (user_id uuid, signed_up_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Only staff can read e-mail confirmation status' using errcode = '42501';
  end if;

  return query
    select u.id, u.created_at
    from auth.users u
    where u.email_confirmed_at is null;
end;
$$;

revoke all on function public.admin_unconfirmed_member_ids() from public, anon;
grant execute on function public.admin_unconfirmed_member_ids() to authenticated;
