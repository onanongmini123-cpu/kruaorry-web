import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 070 (share links) on the REAL migration chain (001-069) in PGlite. Local only.
const m070 = migrationSql("070");
const rollback = rollbackSql("070");
const verification = readFileSync(new URL("../supabase/verification/070-verify.sql", import.meta.url), "utf8");

const db = await chainDb("069");
const checks = async () => rows(db, verification);
for (const check of await checks()) assert.equal(check.ok, false, `before 070: ${check.check_name} is false, not an error`);

for (let run = 0; run < 2; run += 1) await db.exec(m070);
for (const check of await checks()) assert.equal(check.ok, true, `verification: ${check.check_name}`);

async function addUser(label) {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${label}@test.invalid`]);
  return id;
}
async function fails(promise, pattern, label) {
  let caught;
  try { await promise; } catch (error) { caught = error; }
  assert.ok(caught, `${label}: expected an error`);
  assert.match(String(caught?.message ?? caught), pattern, label);
}
const as = (uid, fn, options) => asRole(db, "authenticated", uid, fn, options);
const asAnon = (fn) => asRole(db, "anon", null, fn);

const q = (text, choices = ["ก", "ข"], answer = 1, seconds = 20) => ({ text, choices, answer, seconds });
const questions = [q("cat แปลว่าอะไร", ["หมา", "แมว"], 1), { ...q("🍎 คืออะไร", ["apple", "banana"], 0), pic: "🍎" }];

const owner = await addUser("owner");
const other = await addUser("other");
const [set] = await as(owner, () => rows(db,
  "insert into public.live_quiz_sets (title, questions) values ('สัตว์ ป.3', $1::jsonb) returning id, updated_at",
  [JSON.stringify(questions)]));
assert.equal(await rows(db, "select public.live_quiz_questions_ok($1::jsonb) as ok", [JSON.stringify(questions)]).then((r) => r[0].ok), true, "a picture field is accepted by the 069 check");

const share = (uid, on, options) => as(uid, () => rows(db, "select public.live_quiz_share_set($1, $2) as code", [set.id, on]), options).then((r) => r[0].code);
const shared = (code) => asAnon(() => rows(db, "select * from public.live_quiz_shared_set($1)", [code]));

// Only the owner, signed in for real, can share.
await fails(share(other, true), /Question set not found/, "someone else cannot share the set");
await fails(share(owner, true, { anonymous: true }), /Sign in/, "an anonymous session cannot share");
await fails(asAnon(() => rows(db, "select public.live_quiz_share_set($1, true)", [set.id])), /permission denied/, "anon cannot call the share function");

const code = await share(owner, true);
assert.match(code, /^[0-9a-f]{12}$/, "a 12-character code");
assert.equal(await share(owner, true), code, "sharing again keeps the same link");

// Sharing is not an edit.
const after = await rows(db, "select updated_at from public.live_quiz_sets where id = $1", [set.id]);
const time = (value) => new Date(value).getTime();
assert.equal(time(after[0].updated_at), time(set.updated_at), "turning the link on does not change updated_at");

// Anyone with the link can read title and questions, nothing else.
const [row] = await shared(code);
assert.equal(row.title, "สัตว์ ป.3");
assert.equal(row.question_count, 2);
assert.equal(row.questions[1].pic, "🍎", "pictures travel with the shared set");
assert.deepEqual(Object.keys(row).sort(), ["question_count", "questions", "title", "updated_at"], "no owner or id is exposed");
assert.deepEqual(await shared("0".repeat(12)), [], "an unknown code returns nothing");
assert.deepEqual(await shared("not-a-code"), [], "a malformed code returns nothing");
assert.deepEqual(await shared(null), [], "null returns nothing");
await fails(asAnon(() => rows(db, "select * from public.live_quiz_sets")), /permission denied/, "anon still cannot read the table");

// Editing the set still updates updated_at.
await new Promise((resolve) => setTimeout(resolve, 20));
await as(owner, () => rows(db, "update public.live_quiz_sets set title = 'สัตว์ ป.3 (ใหม่)' where id = $1", [set.id]));
const edited = await rows(db, "select updated_at from public.live_quiz_sets where id = $1", [set.id]);
assert.ok(time(edited[0].updated_at) > time(set.updated_at), "a real edit still updates updated_at");
assert.equal((await shared(code))[0].title, "สัตว์ ป.3 (ใหม่)", "the link shows the latest version");

// Bad codes are refused by the table itself.
await fails(as(owner, () => rows(db, "update public.live_quiz_sets set share_code = 'ABC' where id = $1", [set.id])), /live_quiz_sets_share_code_format/, "format check");

// Turning it off.
assert.equal(await share(owner, false), null);
assert.deepEqual(await shared(code), [], "the old link stops working");
const again = await share(owner, true);
assert.notEqual(again, code, "a new link is a new code");

// Rollback: link column and functions gone, sets kept; re-apply works.
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name}`);
const kept = await rows(db, "select count(*)::int as n from public.live_quiz_sets");
assert.equal(kept[0].n, 1, "rollback keeps saved sets");
await db.exec(m070);
for (const check of await checks()) assert.equal(check.ok, true, `re-apply: ${check.check_name}`);

console.log("070 live quiz share links: all checks passed");
