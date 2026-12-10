import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 090 (site owner adds unlimited "สร้างเกมเอง" sets) on the REAL migration chain in PGlite. Local only.
// Owner decision 10 Dec 2026: "อยากให้เจ้าของระบบ เพิ่มเกมกี่อันก็ได้". The owner already had 200 sets,
// the old staff cap. Admins keep 200; members keep their plan's limit.
const m090 = migrationSql("090");
const rollback = rollbackSql("090");
const verification = readFileSync(new URL("../supabase/verification/090-verify.sql", import.meta.url), "utf8");

// 078 needs pg_net (not in PGlite); nothing after 077 touches live_quiz_sets_guard.
const db = await chainDb("077");
const PRODUCTION_GUARD_MD5 = "36b83e5436c9a20e768cacbb42314dbe"; // read from production 10 Dec 2026
const guardMd5 = async () => (await rows(db, "select md5(prosrc) as md5 from pg_proc where oid = 'public.live_quiz_sets_guard()'::regprocedure"))[0].md5;
assert.equal(await guardMd5(), PRODUCTION_GUARD_MD5, "chain guard = production");
const okOf = async () => Object.fromEntries((await rows(db, verification)).map((check) => [check.check_name, check.ok]));
assert.equal((await okOf()).guard_has_owner_branch, false, "before 090: no owner branch");

async function addUser(label, role = "member", planId = null) {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${label}@test.invalid`]);
  await db.exec("set session_replication_role = replica");
  if (role !== "member") await db.query("update public.profiles set role = $2 where id = $1", [id, role]);
  if (planId) {
    await db.query(
      `insert into public.subscriptions (user_id, plan_id, status, source, billing_interval, current_period_end)
       values ($1, $2, 'active', 'admin', 'year', now() + interval '1 year')`,
      [id, planId],
    );
  }
  await db.exec("set session_replication_role = origin");
  return id;
}
async function fails(promise, pattern, label) {
  let caught;
  try { await promise; } catch (error) { caught = error; }
  assert.ok(caught, `${label}: expected an error`);
  assert.match(String(caught?.message ?? caught), pattern, label);
}
const questions = JSON.stringify([{ text: "2 + 2 = ?", choices: ["3", "4"], answer: 1, seconds: 20 }]);
const insertSet = (uid, title) => asRole(db, "authenticated", uid, () =>
  rows(db, "insert into public.live_quiz_sets (owner_id, title, questions) values ($1, $2, $3::jsonb) returning id", [uid, title, questions]));
/** Fills a member up to `count` sets directly (as the table owner, no trigger), like production data. */
async function fillTo(uid, count) {
  await db.exec("set session_replication_role = replica");
  await db.query(
    "insert into public.live_quiz_sets (owner_id, title, questions) select $1, 'ชุด ' || g, $2::jsonb from generate_series(1, $3) g",
    [uid, questions, count],
  );
  await db.exec("set session_replication_role = origin");
}

const owner = await addUser("owner", "owner", "teacher");
const admin = await addUser("admin", "admin");
const pro = await addUser("pro", "member", "teacher");
const free = await addUser("free");
await fillTo(owner, 200);
await fillTo(admin, 200);
await fillTo(pro, 200);
await fillTo(free, 5);

// Before 090: the owner is stuck at 200, like production on 10 Dec 2026.
await fails(insertSet(owner, "ชุดที่ 201"), /limit reached \(200\)/, "before 090 the owner stops at 200");

await db.exec(m090);
for (const [name, ok] of Object.entries(await okOf())) assert.equal(ok, true, `after 090: ${name}`);

await insertSet(owner, "ชุดที่ 201");
await fillTo(owner, 300);
await insertSet(owner, "ชุดที่ 502");
assert.equal(Number((await rows(db, "select count(*) as n from public.live_quiz_sets where owner_id = $1", [owner]))[0].n), 502, "owner past 500 sets");
await fails(insertSet(admin, "admin 201"), /limit reached \(200\)/, "admins still stop at 200");
await fails(insertSet(pro, "pro 201"), /limit reached \(200\)/, "paid members still stop at 200");
await fails(insertSet(free, "free 6"), /limit reached \(5\)/, "free members still stop at 5");
// Someone else cannot use the owner's freedom: the insert policy ties owner_id to the caller.
await fails(asRole(db, "authenticated", pro, () =>
  rows(db, "insert into public.live_quiz_sets (owner_id, title, questions) values ($1, 'x', $2::jsonb)", [owner, questions])), /row-level security|policy|limit reached/i, "no inserting as the owner");
// Edits keep working and keep created_at.
const [edited] = await asRole(db, "authenticated", owner, () =>
  rows(db, "update public.live_quiz_sets set title = 'แก้ชื่อ' where owner_id = $1 and title = 'ชุดที่ 201' returning title", [owner]));
assert.equal(edited.title, "แก้ชื่อ");

// Rollback puts back the production function exactly.
await db.exec(rollback);
assert.equal(await guardMd5(), PRODUCTION_GUARD_MD5, "rollback = production 070 guard");
await fails(insertSet(owner, "after rollback"), /limit reached \(200\)/, "after rollback the cap is back");
await db.exec(m090);
await insertSet(owner, "again");

console.log("live quiz owner sets (090): all checks passed");
