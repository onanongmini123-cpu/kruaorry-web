-- READ-ONLY verification for migration 077. After applying 077 every row must return ok = true.
-- Before 077 rows 1–4 return ok = false (never an error). After the ROLLBACK of 077 rows 1–3 return
-- false and row 4 stays true (the rollback keeps the backup table).
select check_name, ok
from (
  select 1 as sort, '17 descriptions hold exactly the cleaned text previewed on 2026-12-05 (md5)' as check_name,
    (
      select pg_catalog.count(*)
      from public.resources r
      join (values
        ('blend-builder-3d',     '221b81638ebab816e67007c8295c50a8'),
        ('bloom-spell-3d',       '74f0d522248e0519bfe15e71250ca339'),
        ('bot-boot-camp-3d',     'c5c651545a5c480a347570c233ece808'),
        ('capture-the-flag',     '35629fcc3a4dfdedaf92f534df353cf4'),
        ('city-directions-3d',   'd9c8dc2b10bcebf690ca1b43b601fe1c'),
        ('classroom-game-show',  'c5aef165d8d5bc90fc5a1bafbedda6db'),
        ('echo-rescue-3d',       '118fbdc7cfd3969f36f9c87074dbfe73'),
        ('escape-classroom',     '177120311eed4180d71ab34c6801eadc'),
        ('letter-catcher-3d',    '859d6725263f7fd95918fe08eaaf87b4'),
        ('monster-defense',      'd158dd696e56ee9c7c1948c61aa018dc'),
        ('ntp3-candy-q7m4',      '8cb15889d2fdf0b5cd63c84074d8eb01'),
        ('onet-tiw-r7k2',        '89f4d09c993bc709bdec458c3653838e'),
        ('rhyme-match',          '67d35408477d7464f2b1d4e54c695a7d'),
        ('sound-safari-3d',      'f1eab04db14eec722a53d87ad37a9b70'),
        ('treasure-island',      '7a3941be483deedcc81035222980faaf'),
        ('word-chef-3d',         'c036ad902a63dcb5a1733af97d4ea165'),
        ('word-family-train-3d', '107f6acd9eee391d5d5d35b77a9281be')
      ) as v(slug, new_md5) on v.slug = r.slug and pg_catalog.md5(r.description) = v.new_md5
    ) = 17 as ok

  union all
  select 2, 'no published description shows prep labels ("- คำอธิบายสั้น:" ...) or ** markdown',
    not exists (
      select 1
      from public.resources r
      where r.status = 'published'
        and (
          r.description ~ '(^|\n)\s*-?\s*(คำอธิบายสั้น|รายละเอียด|กติกาย่อ|หมวดหมู่แนะนำ|ระดับชั้นแนะนำ)\s*:'
          or r.description like '%**%'
        )
    )

  union all
  select 3, '16 games carry the grade labels the owner chose (no longer "ทุกระดับ")',
    (
      select pg_catalog.count(*)
      from public.resources r
      join (values
        ('colours-with-bit',     array['kindergarten']::text[]),
        ('space-school',         array['p1']::text[]),
        ('space-school-trial',   array['p1']::text[]),
        ('math-challenge',       array['p1', 'p2', 'p3', 'p4', 'p5', 'p6']::text[]),
        ('emoji-words',          array['p1', 'p2', 'p3', 'p4', 'p5', 'p6']::text[]),
        ('guess-province',       array['p1', 'p2', 'p3', 'p4', 'p5', 'p6']::text[]),
        ('odd-one-out',          array['kindergarten', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']::text[]),
        ('shadow-animals',       array['kindergarten', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']::text[]),
        ('guess-sound',          array['kindergarten', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']::text[]),
        ('abc-train',            array['kindergarten', 'p1', 'p2']::text[]),
        ('phonics-letter-match', array['kindergarten', 'p1', 'p2']::text[]),
        ('noun-town',            array['p1', 'p2', 'p3']::text[]),
        ('sentence-builders',    array['p3', 'p4', 'p5', 'p6']::text[]),
        ('helper-verb-robots',   array['p4', 'p5', 'p6']::text[]),
        ('flag-quest',           array['p4', 'p5', 'p6', 'm1', 'm2', 'm3']::text[]),
        ('moral-detective',      array['p4', 'p5', 'p6', 'm1', 'm2', 'm3']::text[])
      ) as v(slug, grade_levels) on v.slug = r.slug and r.grade_levels = v.grade_levels
    ) = 16

  union all
  select 4, 'backup table exists with row level security on; anon and signed-in users cannot read it',
    coalesce((
      select c.relrowsecurity
        and not pg_catalog.has_table_privilege('anon', c.oid, 'SELECT')
        and not pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT')
      from pg_catalog.pg_class c
      where c.oid = pg_catalog.to_regclass('public.resource_copy_backup_077')
    ), false)
) checks
order by sort;
