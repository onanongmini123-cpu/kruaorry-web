import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Runs migration 077 (resource text cleanup + grade labels), its rollback and its verification on a
// stand-in resources table. The real texts are guarded by md5, so the test swaps in the md5 of
// synthetic texts written in the same shape. Not a substitute for the read-only preview on the live data.
const read = (dir, name) => readFileSync(new URL(`../supabase/${dir}/${name}`, import.meta.url), "utf8");
const NAME = "20261027090000_077_resource_copy_cleanup";
const m077Real = read("migrations", `${NAME}.sql`);
const rollback = read("rollbacks", `${NAME}.rollback.sql`);
const verification = read("verification", "077-verify.sql");
const md5 = (text) => createHash("md5").update(text, "utf8").digest("hex");

const MONSTER = [
  "- คำอธิบายสั้น: ตอบคำถามรับเหรียญ",
  "- รายละเอียด: วางป้อมป้องกันปราสาท",
  "- กติกาย่อ: ตอบโจทย์ → รับเหรียญ",
  "- หมวดหมู่แนะนำ: บูรณาการ",
  "- ระดับชั้นแนะนำ: ป.2–6 ขึ้นอยู่กับชุดคำถาม",
  "- การใช้ในชั้นเรียน: ฉายจอทั้งห้อง",
].join("\n");
const SAFARI = [
  "รายละเอียด: ฟังเสียงแรกของคำ",
  "กติกาย่อ: ฟัง → เลือก",
  "หมวดหมู่แนะนำ: ภาษาอังกฤษ — Phonics",
  "ระดับชั้นแนะนำ: อนุบาล–ป.3",
  "การใช้ในชั้นเรียน: แนะนำ โหมดครูอ่านออกเสียง",
].join("\n");
const TRAIN = [
  "คำอธิบายสั้น: ต่อเสียงต้นกับส่วนท้าย",
  "รายละเอียด: c + at",
  "กติกาย่อ: ดูหรืฟังตระกูลคำ → ต่อขบวน",
  "หมวดหมู่แนะนำ: ภาษาอังกฤษ — Phonics",
  "ระดับชั้นแนะนำ: ป.1–3",
  "การใช้ในชั้นเรียน: ครูอ่านเสียงประกอบ",
].join("\n");
const SHOW = "✨ **อัปเดตใหม่:** ฉาก 3D\n\nเกมโชว์\n\n**วิธีเล่น**\n\nแบ่งทีม\n\n**เครื่องมือครู**\n\n🎡 วงล้อ\n\n**เหมาะกับ**\n\nป.2–4\n\n**การใช้ในชั้นเรียน**\n\nฉายจอ";
const EDITED = "- คำอธิบายสั้น: ข้อความที่ครูแก้หลังจากอ่านค่า md5\n- กติกาย่อ: x\n- การใช้ในชั้นเรียน: y\n- ระดับชั้นแนะนำ: ป.3–6";

// Point the guards at the synthetic texts (each real md5 appears exactly once in the migration).
const swap = (sql, from, to) => {
  assert.equal(sql.split(from).length, 2, `md5 ${from} appears once`);
  return sql.replace(from, to);
};
let m077 = m077Real;
m077 = swap(m077, "a1a482d17f60823229d80138d4ae2bcb", md5(MONSTER)); // monster-defense
m077 = swap(m077, "ee0ee1012e3c25c588c9cb737d4637f1", md5(SAFARI)); // sound-safari-3d
m077 = swap(m077, "2d2ceff0ad8b154e9a7d01f715810b2b", md5(TRAIN)); // word-family-train-3d
m077 = swap(m077, "c0a0b73ecdee762ed6992ab157c0a114", md5(SHOW)); // classroom-game-show
// escape-classroom keeps its real md5, so the synthetic "edited" text must be left alone.

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create table public.resources (
    id uuid primary key default gen_random_uuid(), slug text unique, status text not null default 'published',
    title text, description text, grade_levels text[] not null default '{}',
    constraint resources_grade_levels_check check (
      array_position(grade_levels, null::text) is null
      and grade_levels <@ array['kindergarten','p1','p2','p3','p4','p5','p6','m1','m2','m3','m4','m5','m6','vocational','all']
      and not ('all' = any(grade_levels) and cardinality(grade_levels) > 1))
  );
`);
const insert = (slug, description, grades, status = "published") =>
  db.query("insert into public.resources (slug, description, grade_levels, status) values ($1, $2, $3, $4)", [slug, description, grades, status]);
await insert("monster-defense", MONSTER, ["p1", "p2", "p3", "p4", "p5", "p6"]);
await insert("sound-safari-3d", SAFARI, ["kindergarten", "p1", "p2", "p3"]);
await insert("word-family-train-3d", TRAIN, ["kindergarten", "p1", "p2", "p3"]);
await insert("classroom-game-show", SHOW, ["p1", "p2", "p3", "p4"]);
await insert("escape-classroom", EDITED, ["p1", "p2", "p3", "p4", "p5", "p6"], "draft");
await insert("abc-train", "ตัวอักษร A–Z", ["all"]);
await insert("noun-town", "คำนาม", ["p1"]); // already changed by the owner: not "all", must stay
await insert("kru-random", "เครื่องมือสุ่ม", ["all"]); // not in the list: must stay "all"

const rows = async () => Object.fromEntries((await db.query("select slug, description, grade_levels from public.resources")).rows.map((r) => [r.slug, r]));
const checks = async () => Object.fromEntries((await db.query(verification)).rows.map((r) => [r.check_name, r.ok]));

// Verification never errors before 077 (the backup table does not exist yet).
const before = await rows();
assert.ok(Object.values(await checks()).every((ok) => ok === false), "before 077: every check false");

await db.exec(m077);
const after = await rows();
assert.equal(after["monster-defense"].description, [
  "ตอบคำถามรับเหรียญ วางป้อมป้องกันปราสาท",
  "", "🎮 วิธีเล่น", "ตอบโจทย์ → รับเหรียญ",
  "", "🎯 เหมาะกับ", "ป.1–6 ขึ้นอยู่กับชุดคำถาม · บูรณาการ",
  "", "👩‍🏫 การใช้ในชั้นเรียน", "ฉายจอทั้งห้อง",
].join("\n"), "labels become a paragraph + emoji headings; grade text follows the labels");
assert.equal(after["sound-safari-3d"].description, [
  "ฟังเสียงแรกของคำ",
  "", "🎮 วิธีเล่น", "ฟัง → เลือก",
  "", "🎯 เหมาะกับ", "อนุบาล–ป.3 · ภาษาอังกฤษ — Phonics",
  "", "👩‍🏫 การใช้ในชั้นเรียน", "แนะนำโหมดครูอ่านออกเสียง",
].join("\n"), "no short line: the detail alone opens; own grade text kept; stray space fixed");
assert.match(after["word-family-train-3d"].description, /^ต่อเสียงต้นกับส่วนท้าย c \+ at\n\n🎮 วิธีเล่น\nดูหรือฟังตระกูลคำ/, "typo fixed");
assert.match(after["word-family-train-3d"].description, /🎯 เหมาะกับ\nอนุบาล–ป\.3 · /, "grade text follows the labels");
assert.equal(after["classroom-game-show"].description,
  "✨ อัปเดตใหม่: ฉาก 3D\n\nเกมโชว์\n\n🎮 วิธีเล่น\n\nแบ่งทีม\n\n🧰 เครื่องมือครู\n\n🎡 วงล้อ\n\n🎯 เหมาะกับ\n\nป.2–4\n\n👩‍🏫 การใช้ในชั้นเรียน\n\nฉายจอ",
  "** removed, known headings get the same emoji");
assert.equal(after["escape-classroom"].description, EDITED, "a text edited since the preview is left alone");
assert.deepEqual(after["abc-train"].grade_levels, ["kindergarten", "p1", "p2"], "'ทุกระดับ' replaced by the chosen grades");
assert.deepEqual(after["noun-town"].grade_levels, ["p1"], "a label the owner already changed is left alone");
assert.deepEqual(after["kru-random"].grade_levels, ["all"], "resources outside the list keep 'ทุกระดับ'");
for (const slug of ["monster-defense", "sound-safari-3d", "word-family-train-3d", "classroom-game-show", "escape-classroom"]) {
  assert.deepEqual(after[slug].grade_levels, before[slug].grade_levels, `${slug}: grade labels unchanged`);
}
assert.equal(after["kru-random"].description, before["kru-random"].description, "other descriptions untouched");

// Backup: every listed row that exists, with the OLD values; private.
const backup = Object.fromEntries((await db.query("select slug, description, grade_levels from public.resource_copy_backup_077")).rows.map((r) => [r.slug, r]));
assert.deepEqual(Object.keys(backup).sort(), ["abc-train", "classroom-game-show", "escape-classroom", "monster-defense", "noun-town", "sound-safari-3d", "word-family-train-3d"]);
assert.equal(backup["monster-defense"].description, MONSTER);
assert.deepEqual(backup["abc-train"].grade_levels, ["all"]);
const priv = (role) => db.query(`select has_table_privilege('${role}', 'public.resource_copy_backup_077', 'SELECT') as ok`).then((r) => r.rows[0].ok);
assert.equal(await priv("anon"), false, "anon cannot read the backup");
assert.equal(await priv("authenticated"), false, "signed-in users cannot read the backup");
assert.equal((await db.query("select relrowsecurity from pg_class where oid = 'public.resource_copy_backup_077'::regclass")).rows[0].relrowsecurity, true);

const afterChecks = await checks();
assert.equal(afterChecks["no published description shows prep labels (\"- คำอธิบายสั้น:\" ...) or ** markdown"], true, "no leaks left among published rows");
assert.equal(afterChecks["backup table exists with row level security on; anon and signed-in users cannot read it"], true);

// Running it again changes nothing and keeps the first backup.
await db.exec(m077);
assert.deepEqual(await rows(), after, "second run is a no-op");
assert.equal((await db.query("select description from public.resource_copy_backup_077 where slug = 'monster-defense'")).rows[0].description, MONSTER, "backup keeps the original text");

// Rollback restores every saved row exactly.
await db.exec(rollback);
assert.deepEqual(await rows(), before, "rollback restores descriptions and grade labels");
const rolledBack = await checks();
assert.equal(rolledBack["no published description shows prep labels (\"- คำอธิบายสั้น:\" ...) or ** markdown"], false, "after rollback the leaks are back");
assert.equal(rolledBack["backup table exists with row level security on; anon and signed-in users cannot read it"], true, "rollback keeps the backup");

// Re-apply after rollback.
await db.exec(m077);
assert.deepEqual(await rows(), after, "re-apply gives the same result");

// The real file only differs from the tested one by the four swapped md5 values.
assert.equal(m077Real.length - m077.length, 0, "same length: only md5 values were swapped");
console.log("migration 077 resource copy cleanup: ok");
