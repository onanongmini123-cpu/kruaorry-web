-- Rollback 077 (resource text cleanup + grade labels).
-- Puts back the descriptions and grade labels that 077 saved in public.resource_copy_backup_077
-- (the leaked prep labels and the "ทุกระดับ" labels come back). Any admin edit made to those
-- 33 resources after 077 is overwritten too. The backup table is KEPT so the rollback can be
-- re-checked; drop it in a later migration once it is no longer wanted.

set local lock_timeout = '5s';

-- Harmless on a database that never had 077 (no backup table): it only prints a notice.
do $$
begin
  if pg_catalog.to_regclass('public.resource_copy_backup_077') is null then
    raise notice '077 backup table not found: nothing to restore';
    return;
  end if;
  execute 'update public.resources r
           set description = b.description,
               grade_levels = b.grade_levels
           from public.resource_copy_backup_077 b
           where r.slug = b.slug';
end
$$;
