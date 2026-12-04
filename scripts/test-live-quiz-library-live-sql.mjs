import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 074 (live game from a library set) on the REAL migration chain (001-073) in PGlite. Local only.
const m074 = migrationSql("074");
const rollback = rollbackSql("074");
const verification = readFileSync(new URL("../supabase/verification/074-verify.sql", import.meta.url), "utf8");

const db = await chainDb("073");
const checks = async () => rows(db, verification);
for (const check of await checks()) assert.equal(check.ok, false, `before 074: ${check.check_name} is false, not an error`);

for (let run = 0; run < 2; run += 1) await db.exec(m074);
for (const check of await checks()) assert.equal(check.ok, true, `verification: ${check.check_name}`);

async function addUser(label, role = "member", planId = null) {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${label}@test.invalid`]);
  await db.exec("set session_replication_role = replica");
  if (role !== "member") await db.query("update public.profiles set role = $2 where id = $1", [id, role]);
  if (planId) {
    await db.query(
      `insert into public.subscriptions (user_id, plan_id, status, source, billing_interval, current_period_end, founder_started_at, founder_status)
       values ($1, $2, 'active', 'admin', 'year', now() + interval '1 year',
               case when $2 = 'founder' then now() end, case when $2 = 'founder' then 'active' end)`,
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
const call = (uid, sql, params = []) => asRole(db, "authenticated", uid, () => rows(db, sql, params));
const anon = (sql, params = []) => asRole(db, "anon", null, () => rows(db, sql, params));
const open = (uid, code) => call(uid, "select * from public.live_quiz_open_library_room($1)", [code]).then((r) => r[0]);

const q = (text, choices, answer) => ({ text, choices, answer, seconds: 20 });
const owner = await addUser("owner");
const teacher = await addUser("teacher");
const staff = await addUser("staff", "admin");

async function addSet(title, questions, approve = true) {
  const [set] = await call(owner, "insert into public.live_quiz_sets (title, questions) values ($1, $2::jsonb) returning id", [title, JSON.stringify(questions)]);
  const [{ code }] = await call(owner, "select public.live_quiz_library_submit($1, 'english', 'p1', 'ครูออน') as code", [set.id]);
  if (approve) await call(staff, "select public.live_quiz_library_review($1, true, null, null)", [set.id]);
  return { id: set.id, code };
}

const animals = await addSet("สัตว์", [q("dog?", ["dog", "cat"], 0), q("cat?", ["dog", "cat"], 1), q("bee?", ["bee", "bat"], 0)]);
const waiting = await addSet("รออนุมัติ", [q("a?", ["a", "b"], 0)], false);
const hidden = await addSet("ซ่อน", [q("a?", ["a", "b"], 0)]);
await call(staff, "select public.live_quiz_library_set_hidden($1, true)", [hidden.id]);

// Another teacher (free plan) opens a room from the published set without copying it.
const room = await open(teacher, animals.code);
assert.match(room.pin, /^[1-9][0-9]{5}$/, "6-digit PIN");
assert.equal(room.max_players, 10, "free plan: 10 players, same as own sets");
const [stored] = await rows(db, "select host_id, set_id, question_count, closed_at from public.live_quiz_rooms where id = $1", [room.room_id]);
assert.deepEqual({ host: stored.host_id, set: stored.set_id, count: stored.question_count, closed: stored.closed_at }, { host: teacher, set: animals.id, count: 3, closed: null });
assert.equal((await anon("select public.live_quiz_room_is_open($1) as open", [room.pin]))[0].open, true, "anon phones too");
const copies = await rows(db, "select count(*)::int as n from public.live_quiz_sets where owner_id = $1", [teacher]);
assert.equal(copies[0].n, 0, "no copy is made");

// One open room per teacher: opening again closes the first.
const again = await open(teacher, animals.code);
assert.notEqual(again.room_id, room.room_id);
assert.ok((await rows(db, "select closed_at from public.live_quiz_rooms where id = $1", [room.room_id]))[0].closed_at, "previous room closed");

// The published copy counts, not an unapproved edit.
await call(owner, "update public.live_quiz_sets set questions = $2::jsonb where id = $1", [animals.id, JSON.stringify([q("only one", ["a", "b"], 0)])]);
const third = await open(teacher, animals.code);
assert.equal((await rows(db, "select question_count from public.live_quiz_rooms where id = $1", [third.room_id]))[0].question_count, 3, "published copy's question count");

// Paid plans and admins get 60 players.
const plans = await rows(db, "select id from public.plans order by id");
const paidPlan = plans.map((p) => p.id).find((id) => id !== "free" && id !== "founder");
const paid = await addUser("paid", "member", paidPlan);
assert.equal((await open(paid, animals.code)).max_players, 60, "paid plan: 60 players");
assert.equal((await open(staff, animals.code)).max_players, 60, "admin: 60 players");
assert.equal((await open(owner, animals.code)).max_players, 10, "the owner may use the library card too");

// Refusals.
await fails(open(teacher, waiting.code), /Question set not found/, "not yet approved");
await fails(open(teacher, hidden.code), /Question set not found/, "hidden");
await fails(open(teacher, "000000000000"), /Question set not found/, "unknown code");
await fails(open(teacher, "not-a-code"), /Question set not found/, "bad code");
await fails(open(teacher, null), /Question set not found/, "null code");
await fails(anon("select * from public.live_quiz_open_library_room($1)", [animals.code]), /permission denied/, "anon cannot open rooms");

// Own-set rooms still work as before.
const [own] = await call(teacher, "insert into public.live_quiz_sets (title, questions) values ('ของฉัน', $1::jsonb) returning id", [JSON.stringify([q("x?", ["x", "y"], 0)])]);
assert.match((await call(teacher, "select * from public.live_quiz_open_room($1)", [own.id]))[0].pin, /^[1-9][0-9]{5}$/, "own set room");

// Rollback removes the function only; rooms stay.
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name}`);
assert.ok((await rows(db, "select count(*)::int as n from public.live_quiz_rooms"))[0].n >= 6, "rooms kept");
await db.exec(m074);
for (const check of await checks()) assert.equal(check.ok, true, `re-applied: ${check.check_name}`);

console.log("074 live quiz library live: all checks passed");
