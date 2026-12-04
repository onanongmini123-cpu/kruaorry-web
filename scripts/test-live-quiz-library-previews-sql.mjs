import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 072 (library card previews) on the REAL migration chain (001-071) in PGlite. Local only.
const m072 = migrationSql("072");
const rollback = rollbackSql("072");
const verification = readFileSync(new URL("../supabase/verification/072-verify.sql", import.meta.url), "utf8");

const db = await chainDb("071");
const checks = async () => rows(db, verification);
for (const check of await checks()) assert.equal(check.ok, false, `before 072: ${check.check_name} is false, not an error`);

for (let run = 0; run < 2; run += 1) await db.exec(m072);
for (const check of await checks()) assert.equal(check.ok, true, `verification: ${check.check_name}`);

async function addUser(label, role = "member") {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${label}@test.invalid`]);
  if (role !== "member") {
    await db.exec("set session_replication_role = replica");
    await db.query("update public.profiles set role = $2 where id = $1", [id, role]);
    await db.exec("set session_replication_role = origin");
  }
  return id;
}
async function fails(promise, pattern, label) {
  let caught;
  try { await promise; } catch (error) { caught = error; }
  assert.ok(caught, `${label}: expected an error`);
  assert.match(String(caught?.message ?? caught), pattern, label);
}
const call = (uid, sql, params = []) => asRole(db, "authenticated", uid, () => rows(db, sql, params));
const anon = (sql, params = []) => asRole(db, "anon", null, () => rows(db, sql, params));
const previews = (codes) => anon("select * from public.live_quiz_library_previews($1::text[]) order by code", [codes]);

const q = (text, choices, answer, pic) => ({ text, choices, answer, seconds: 20, ...(pic ? { pic } : {}) });
const teacher = await addUser("teacher");
const staff = await addUser("staff", "admin");

async function addSet(title, questions, approve = true) {
  const [set] = await call(teacher, "insert into public.live_quiz_sets (title, questions) values ($1, $2::jsonb) returning id", [title, JSON.stringify(questions)]);
  const [{ code }] = await call(teacher, "select public.live_quiz_library_submit($1, 'english', 'p1', 'ครูออน') as code", [set.id]);
  if (approve) await call(staff, "select public.live_quiz_library_review($1, true, null, null)", [set.id]);
  return { id: set.id, code };
}

const animals = await addSet("สัตว์", [q("ตัวนี้ภาษาอังกฤษเรียกว่าอะไร?", ["dog", "cat", "bird", "fish"], 0, "🐶"), q("ข้อสอง", ["a", "b"], 1, "🐱")]);
const noPic = await addSet("ไม่มีภาพ", [q("1 + 1 = ?", ["1", "2", "3"], 1), q("ข้อสอง", ["a", "b"], 0, "⭐")]);
const waiting = await addSet("รออนุมัติ", [q("ยังไม่อนุมัติ", ["a", "b"], 0, "🙈")], false);
const hidden = await addSet("ซ่อน", [q("ถูกซ่อน", ["a", "b"], 0)]);
await call(staff, "select public.live_quiz_library_set_hidden($1, true)", [hidden.id]);

// Anyone sees the first question of published sets only.
const seen = await previews([animals.code, noPic.code, waiting.code, hidden.code, "000000000000"]);
assert.deepEqual(seen.map((r) => r.code).sort(), [animals.code, noPic.code].sort(), "only published, not hidden");
const dog = seen.find((r) => r.code === animals.code);
assert.equal(dog.question, "ตัวนี้ภาษาอังกฤษเรียกว่าอะไร?");
assert.deepEqual(dog.choices, ["dog", "cat", "bird", "fish"]);
assert.equal(dog.pic, "🐶");
assert.ok(!("answer" in dog) && !("set_id" in dog) && !("owner_id" in dog), "no answer, set id or owner");
assert.equal(seen.find((r) => r.code === noPic.code).pic, null, "no picture on question 1 -> null (not a later question's)");
assert.equal((await call(teacher, "select count(*)::int as n from public.live_quiz_library_previews($1::text[])", [[animals.code]]))[0].n, 1, "members may read too");

// The approved copy is shown while an update waits for review.
await call(teacher, "update public.live_quiz_sets set questions = $2::jsonb where id = $1", [animals.id, JSON.stringify([q("แก้แล้ว", ["x", "y"], 0, "🦁")])]);
await call(teacher, "select public.live_quiz_library_submit($1, 'english', 'p1', 'ครูออน')", [animals.id]);
assert.equal((await previews([animals.code]))[0].question, "ตัวนี้ภาษาอังกฤษเรียกว่าอะไร?", "unapproved edits never show");

// Bounds: null and empty arrays give nothing; only the first 60 codes are looked at; long text is cut.
assert.deepEqual(await previews(null), []);
assert.deepEqual(await previews([]), []);
assert.deepEqual(await previews([...Array.from({ length: 60 }, (_, i) => `ffffffff${String(i).padStart(4, "0")}`), animals.code]), [], "codes after the 60th are ignored");
const long = await addSet("ยาว", [q("ก".repeat(300), ["a", "b"], 0)]);
assert.equal((await previews([long.code]))[0].question.length, 200, "question text capped at 200 characters");

// Direct table access is still closed.
await fails(anon("select * from public.live_quiz_library"), /permission denied/, "anon cannot read the table");

// Rollback: function gone, everything else intact; re-apply works.
const before = await rows(db, "select count(*)::int as n from public.live_quiz_library");
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name}`);
assert.deepEqual(await rows(db, "select count(*)::int as n from public.live_quiz_library"), before, "rollback keeps the library");
await db.exec(m072);
for (const check of await checks()) assert.equal(check.ok, true, `re-apply: ${check.check_name}`);

console.log("072 live quiz library previews: all checks passed");
