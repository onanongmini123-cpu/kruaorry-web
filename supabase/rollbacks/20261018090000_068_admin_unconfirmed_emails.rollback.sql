-- Rollback for 20261018090000_068_admin_unconfirmed_emails.sql
--
-- Drops the read-only staff function. No data is stored by 068, so nothing is lost.
-- The admin page treats a missing function as "status unknown" and shows no badge.
begin;
set local lock_timeout = '5s';

drop function if exists public.admin_unconfirmed_member_ids();

commit;
