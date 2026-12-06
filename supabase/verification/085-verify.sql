-- READ-ONLY check for 085_membership_reminder_retry. Changes nothing.
-- Before apply: rows 1-5 say ok = false. After apply: every row must say ok = true.
-- After apply also run 085-verify-config.sql (which needs the new table) to see functions_base_url.
select check_name, ok, detail from (
  select 1 as sort, 'reminder columns added (10)' as check_name,
    count(*) = 10 as ok, string_agg(column_name, ',' order by column_name) as detail
  from information_schema.columns
  where table_schema = 'public' and table_name = 'membership_reminders_sent'
    and column_name in ('line_sent_at','email_sent_at','attempts','claimed_until','completed_at','last_attempt_at',
                        'next_attempt_at','last_error','noted_at','created_via')
  union all
  select 2, 'four RPCs exist', count(*) = 4, string_agg(p.proname, ',' order by p.proname)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('claim_membership_reminder','mark_membership_reminder_sent',
                                               'finish_membership_reminder','note_membership_reminder_unreachable')
  union all
  select 3, 'browser roles cannot execute the RPCs; service_role can',
    count(*) = 4 and bool_and(not has_function_privilege('anon', p.oid, 'execute')
      and not has_function_privilege('authenticated', p.oid, 'execute')
      and has_function_privilege('service_role', p.oid, 'execute')),
    string_agg(p.proname, ',')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('claim_membership_reminder','mark_membership_reminder_sent',
                                               'finish_membership_reminder','note_membership_reminder_unreachable')
  union all
  select 4, 'cron jobs read the URL from app_runtime_config (no hard-coded production URL)',
    count(*) = 2 and bool_and(j.command like '%app_runtime_config%' and j.command not like '%ghwpmtmbqtchsrnagoir%'),
    string_agg(j.jobname || ' ' || j.schedule, '; ' order by j.jobname)
  from cron.job j where j.jobname in ('membership-reminders-hourly', 'owner-daily-summary')
  union all
  select 5, 'old daily reminder job removed', not exists (select 1 from cron.job where jobname = 'membership-reminders-daily'), 'membership-reminders-daily'
  union all
  select 6, 'no row holds a lease longer than 1 hour (stuck run)',
    not exists (select 1 from public.membership_reminders_sent r
      where to_jsonb(r) ? 'claimed_until' and (to_jsonb(r)->>'claimed_until')::timestamptz > now() + interval '1 hour'),
    'claimed_until'

) checks order by sort;
