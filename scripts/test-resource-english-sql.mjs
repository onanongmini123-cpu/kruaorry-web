import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Runs migration 085 (English text for resources) and its rollback against a small stand-in
// schema whose catalogue view is the exact text of migration 058. Local only.
// Owner decision 5 Dec 2026: the whole site in Thai and English; Claude translates, ครูอรรี่ checks.
const read = (dir, name) => readFileSync(new URL(`../supabase/${dir}/${name}`, import.meta.url), "utf8");
const m058 = read("migrations", "20261010090000_058_resource_youtube_video.sql");
const m085 = read("migrations", "20261205143000_085_resource_english_text.sql");
const rollback = read("rollbacks", "20261205143000_085_resource_english_text.rollback.sql");
const verification = read("verification", "085-verify.sql");

const viewStart = m058.indexOf("create or replace view public.resource_catalog");
const viewEnd = m058.indexOf("revoke all on public.resource_catalog from public;", viewStart);
assert.ok(viewStart > 0 && viewEnd > viewStart, "058 view text found");
assert.ok(m085.includes(m058.slice(viewStart, viewEnd).replace("  r.youtube_video_id\nfrom", "  r.youtube_video_id,\n  r.title_en,\n  r.meta_en,\n  r.description_en,\n  r.category_en,\n  r.tags_en\nfrom")),
  "085's view is 058's text with the five columns added at the end");
assert.ok(rollback.includes(m058.slice(viewStart, viewEnd)), "the rollback puts back 058's view text exactly");

const db = new PGlite();
await db.exec(`
  create role anon;
  create role authenticated;
  create function public.is_admin() returns boolean language sql stable as $$ select coalesce(current_setting('test.admin', true), '') = 'on' $$;
  create table public.plans (id text primary key, name text, sort_order int, lifecycle_status text, is_public boolean);
  create table public.resources (
    id uuid primary key default gen_random_uuid(),
    title text not null, meta text, description text, category text,
    delivery_mode text not null, cover_image_url text, tags text[] default '{}',
    is_free boolean default false, file_size bigint, status text not null default 'published',
    published_at timestamptz default now(), created_at timestamptz default now(),
    grade_levels text[] default '{}', access_mode text not null default 'public',
    file_path text, cta_url text, slug text, youtube_video_id text
  );
  create table public.resource_plan_access (resource_id uuid, plan_id text);
  create table public.featured_resources (resource_id uuid, position int);
  create table public.resource_reviews (id uuid default gen_random_uuid(), resource_id uuid, rating int, moderation_status text);
  ${m058.slice(viewStart, viewEnd)};
  grant select on public.resource_catalog to anon, authenticated;
  grant select (id, title) on public.resources to authenticated;
`);

const ids = [];
for (const title of ["เกมสัตว์", "ใบงานคณิต", "ชีตเช็กชื่อ"]) {
  const { rows } = await db.query(
    "insert into public.resources (title, meta, description, delivery_mode, cta_url) values ($1, 'ข้อมูลย่อ', 'คำอธิบาย', 'web_app', 'https://games.kruaorry.app/play') returning id",
    [title],
  );
  ids.push(rows[0].id);
}
const columnsOf = async () => (await db.query(
  "select column_name from information_schema.columns where table_schema='public' and table_name='resource_catalog' order by ordinal_position",
)).rows.map((row) => row.column_name);
const thaiColumns = "id, title, meta, description, category, slug, youtube_video_id, access_mode";
const before = (await db.query(`select ${thaiColumns} from public.resource_catalog order by id`)).rows;
const columns058 = await columnsOf();
const english = ["title_en", "meta_en", "description_en", "category_en", "tags_en"];

for (const run of [1, 2]) {
  await db.exec(m085);
  const columns = await columnsOf();
  assert.deepEqual(columns, [...columns058, ...english], `run ${run}: the English columns come last, the rest unchanged`);
  const after = (await db.query(`select ${thaiColumns}, title_en, tags_en from public.resource_catalog order by id`)).rows;
  assert.equal(after.length, before.length, `run ${run}: every resource is still listed`);
  for (const row of after) {
    assert.equal(row.title_en, null, `run ${run}: no English yet`);
    assert.deepEqual(row.tags_en, [], `run ${run}: no English tags yet`);
    const thai = Object.fromEntries(Object.entries(row).filter(([key]) => !key.endsWith("_en")));
    assert.deepEqual(thai, before.find((b) => b.id === row.id), `run ${run}: the Thai fields are unchanged`);
  }
}

for (const check of (await db.query(verification)).rows) assert.equal(check.ok, true, `verification: ${check.check_name}`);

// Only an admin may write the English text.
const write = (id, title, tags = ["Animals"]) => db.query(
  "select public.admin_set_resource_english($1, $2, $3, $4, $5, $6)",
  [id, title, " Short meta ", "A long description.", "English", tags],
);
await assert.rejects(() => write(ids[0], "Animal Game"), /Admin access required/, "a member cannot write English");
await db.exec("set test.admin = 'on'");
await write(ids[0], "  Animal Game  ", ["Animals", " Games ", "", "Animals"]);
let [row] = (await db.query("select title_en, meta_en, description_en, category_en, tags_en from public.resource_catalog where id = $1", [ids[0]])).rows;
assert.deepEqual(row, { title_en: "Animal Game", meta_en: "Short meta", description_en: "A long description.", category_en: "English", tags_en: ["Animals", "Games"] },
  "trimmed, blank and repeated tags dropped, order kept");
await write(ids[0], "   ", []);
[row] = (await db.query("select title_en, tags_en from public.resource_catalog where id = $1", [ids[0]])).rows;
assert.deepEqual(row, { title_en: null, tags_en: [] }, "a blank English title goes back to none (English pages show the Thai)");
await assert.rejects(() => write("00000000-0000-0000-0000-000000000000", "X"), /Resource not found/);
await assert.rejects(() => write(ids[1], "x".repeat(301)), /resources_english_text_lengths/, "an English title over 300 characters is refused");
await db.exec("reset test.admin");

// anon reads English through the catalogue, never the table; only signed-in users may call the writer.
await db.exec("set role anon");
assert.equal((await db.query("select count(*)::int as n from public.resource_catalog")).rows[0].n, 3);
await assert.rejects(() => db.query("select title_en from public.resources"), /permission denied/);
await assert.rejects(() => write(ids[0], "X"), /permission denied/);
await db.exec("reset role");

// Rollback: 058's columns exactly, the Thai data untouched; and 085 goes on again cleanly.
await db.exec(rollback);
assert.deepEqual(await columnsOf(), columns058, "rollback restores 058's columns");
assert.deepEqual((await db.query(`select ${thaiColumns} from public.resource_catalog order by id`)).rows, before, "rollback keeps the Thai data");
assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_name = 'resources' and column_name like '%\\_en' escape '\\'")).rows[0].n, 0);
await db.exec(m085);
assert.deepEqual(await columnsOf(), [...columns058, ...english], "085 applies again after the rollback");

console.log("085 resource English text: ok");
