-- READ-ONLY check for 085_membership_reminder_retry. Changes nothing.
-- Before apply: rows say ok = false (085 not applied). After apply: every row must say ok = true.
select check_name, ok, detail from (
  select 1 as sort, 'columns line_sent_at, email_sent_at, attempts, claimed_until, completed_at, last_attempt_at, last_error' as check_name,
    count(*) = 7 as ok, string_agg(column_name, ',' order by column_name) as detail
  from information_schema.columns
  where table_schema = 'public' and table_name = 'membership_reminders_sent'
    and column_name in ('line_sent_at','email_sent_at','attempts','claimed_until','completed_at','last_attempt_at','last_error')
  union all
  select 2, 'three RPCs exist', count(*) = 3, string_agg(p.proname, ',' order by p.proname)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('claim_membership_reminder','mark_membership_reminder_sent','finish_membership_reminder')
  union all
  select 3, 'browser roles cannot execute the RPCs',
    coalesce(bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')), false),
    string_agg(p.proname, ',')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('claim_membership_reminder','mark_membership_reminder_sent','finish_membership_reminder')
  union all
  select 4, 'service_role can execute the RPCs',
    coalesce(bool_and(has_function_privilege('service_role', p.oid, 'execute')), false), string_agg(p.proname, ',')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('claim_membership_reminder','mark_membership_reminder_sent','finish_membership_reminder')
  union all
  select 5, 'no row holds a lease longer than 1 hour (stuck run)',
    not exists (select 1 from public.membership_reminders_sent r
      where to_jsonb(r) ? 'claimed_until' and (to_jsonb(r)->>'claimed_until')::timestamptz > now() + interval '1 hour'),
    'claimed_until'
) checks order by sort;
