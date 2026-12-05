-- 077: clean the customer-facing text of 17 resources and give 16 games real grade labels.
-- Data only (no schema change except a private backup table). Owner's choices 5 ธ.ค. 2569:
--   * 12 descriptions showed prep labels ("- คำอธิบายสั้น:", "รายละเอียด:", "กติกาย่อ:", ...). They are
--     rebuilt as an intro paragraph + emoji headings, same words. Where the old "ระดับชั้นแนะนำ" text
--     disagreed with the resource's grade labels, the text now follows the labels (labels kept).
--   * 5 descriptions used markdown ** which the page prints literally; the ** are removed and the
--     usual headings get the same emoji as above.
--   * 16 games labelled "ทุกระดับ" (shown under every grade filter up to ม.6) get the grades the
--     owner chose. Only rows still labelled exactly {all} change.
-- Every description update is guarded by the md5 of the text read on 2026-12-05; a row edited
-- since then is left alone (077-verify then reports it). Old values are copied to
-- public.resource_copy_backup_077 first (RLS on, no policies, no grants); the rollback restores them.

set local lock_timeout = '5s';

-- 0. Private backup of every row this migration may change.
create table if not exists public.resource_copy_backup_077 (
  slug text primary key,
  description text,
  grade_levels text[],
  saved_at timestamptz not null default pg_catalog.now()
);
alter table public.resource_copy_backup_077 enable row level security;
revoke all on table public.resource_copy_backup_077 from public, anon, authenticated;

insert into public.resource_copy_backup_077 (slug, description, grade_levels)
select r.slug, r.description, r.grade_levels
from public.resources r
where r.slug in (
  'escape-classroom', 'monster-defense', 'city-directions-3d', 'sound-safari-3d', 'blend-builder-3d',
  'letter-catcher-3d', 'word-family-train-3d', 'rhyme-match', 'bloom-spell-3d', 'bot-boot-camp-3d',
  'echo-rescue-3d', 'word-chef-3d',
  'classroom-game-show', 'treasure-island', 'capture-the-flag', 'ntp3-candy-q7m4', 'onet-tiw-r7k2',
  'colours-with-bit', 'space-school', 'space-school-trial', 'math-challenge', 'emoji-words',
  'guess-province', 'odd-one-out', 'shadow-animals', 'guess-sound', 'abc-train', 'phonics-letter-match',
  'noun-town', 'sentence-builders', 'helper-verb-robots', 'flag-quest', 'moral-detective'
)
on conflict (slug) do nothing;

-- 1. Descriptions.
with labelled(slug, old_md5, grade_text) as (
  values
    ('escape-classroom',     '8e17b39f3db32b62bfac653e03354264', 'ป.1–6'),
    ('monster-defense',      'a1a482d17f60823229d80138d4ae2bcb', 'ป.1–6 ขึ้นอยู่กับชุดคำถาม'),
    ('city-directions-3d',   '7c2685896e4f4c1d8a77eeb7f216fe33', 'ป.2–6'),
    ('sound-safari-3d',      'ee0ee1012e3c25c588c9cb737d4637f1', null),
    ('blend-builder-3d',     '3d1dcf14c7c9508dbe50b4469f5ce8e7', null),
    ('letter-catcher-3d',    '8736f9ea3c5bf36799170d447f86671a', null),
    ('word-family-train-3d', '2d2ceff0ad8b154e9a7d01f715810b2b', 'อนุบาล–ป.3'),
    ('rhyme-match',          '908633a23c4d621db8478e6f2621b1c1', 'อนุบาล–ป.3'),
    ('bloom-spell-3d',       '45faa7cfcb6d8a5c7fa4da111dc4651a', 'อนุบาล–ป.3'),
    ('bot-boot-camp-3d',     '3d6b753e69f592184b2864bf2b3d4a1c', null),
    ('echo-rescue-3d',       '48ab79076663e4d75b6846dd0f23828a', null),
    ('word-chef-3d',         '35ae5f0e9b00e8142fb1bb4a2370f1d6', 'อนุบาล–ป.3')
),
parts as (
  select r.id, r.slug, l.grade_text,
    nullif(pg_catalog.btrim(pg_catalog.substring(r.description, '(?:^|\n)(?:-\s*)?คำอธิบายสั้น:\s*([^\n]*)')), '') as short_txt,
    nullif(pg_catalog.btrim(pg_catalog.substring(r.description, '(?:^|\n)(?:-\s*)?รายละเอียด:\s*([^\n]*)')), '') as detail_txt,
    nullif(pg_catalog.btrim(pg_catalog.substring(r.description, '(?:^|\n)(?:-\s*)?กติกาย่อ:\s*([^\n]*)')), '') as rules_txt,
    nullif(pg_catalog.btrim(pg_catalog.substring(r.description, '(?:^|\n)(?:-\s*)?หมวดหมู่แนะนำ:\s*([^\n]*)')), '') as category_txt,
    nullif(pg_catalog.btrim(pg_catalog.substring(r.description, '(?:^|\n)(?:-\s*)?ระดับชั้นแนะนำ:\s*([^\n]*)')), '') as grade_txt,
    nullif(pg_catalog.btrim(pg_catalog.substring(r.description, '(?:^|\n)(?:-\s*)?การใช้ในชั้นเรียน:\s*([^\n]*)')), '') as use_txt
  from public.resources r
  join labelled l on l.slug = r.slug
  where pg_catalog.md5(r.description) = l.old_md5
),
rebuilt as (
  select id, slug,
    pg_catalog.replace(pg_catalog.replace(
      pg_catalog.concat_ws(' ', short_txt, detail_txt)
      || E'\n\n🎮 วิธีเล่น\n' || rules_txt
      || E'\n\n🎯 เหมาะกับ\n' || pg_catalog.concat_ws(' · ', coalesce(grade_text, grade_txt), category_txt)
      || E'\n\n👩‍🏫 การใช้ในชั้นเรียน\n' || use_txt,
      'ดูหรืฟัง', 'ดูหรือฟัง'),          -- typo in word-family-train-3d
      'แนะนำ โหมดครู', 'แนะนำโหมดครู')   -- stray space in sound-safari-3d
    as new_description
  from parts
  where rules_txt is not null and use_txt is not null and coalesce(grade_text, grade_txt) is not null
),
-- 5 descriptions where markdown ** shows as literal asterisks on the page (the page prints plain text).
starred(slug, old_md5) as (
  values
    ('classroom-game-show', 'c0a0b73ecdee762ed6992ab157c0a114'),
    ('treasure-island',     '06daba82bab69191f8428a8918ba862b'),
    ('capture-the-flag',    'e5f0f6d471182c9f92d41796f0f0a67d'),
    ('ntp3-candy-q7m4',     '61624c871ea35fff67aa39c15ba12a15'),
    ('onet-tiw-r7k2',       'afe464a4c81547f6ca31b1db70afa494')
),
destarred as (
  select r.id, r.slug,
    pg_catalog.replace(
      pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(r.description,
        '**วิธีเล่น**', '🎮 วิธีเล่น'),
        '**เหมาะกับ**', '🎯 เหมาะกับ'),
        '**การใช้ในชั้นเรียน**', '👩‍🏫 การใช้ในชั้นเรียน'),
        '**เครื่องมือครู**', '🧰 เครื่องมือครู'),
      '**', '') as new_description
  from public.resources r
  join starred s on s.slug = r.slug
  where pg_catalog.md5(r.description) = s.old_md5
),
all_new as (
  select id, slug, new_description from rebuilt
  union all
  select id, slug, new_description from destarred
)
update public.resources r
set description = a.new_description
from all_new a
where r.id = a.id;

-- 2. Grade labels for games still labelled "ทุกระดับ".
update public.resources r
set grade_levels = v.grade_levels
from (values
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
) as v(slug, grade_levels)
where r.slug = v.slug
  and r.grade_levels = array['all']::text[];
