import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 069 on the REAL migration chain (001-068) in PGlite, with Supabase-like roles.
// Local only, no remote database.
const m069 = migrationSql("069");
const rollback = rollbackSql("069");
const verification = readFileSync(new URL("../supabase/verification/069-verify.sql", import.meta.url), "utf8");

const db = await chainDb("068");
await db.exec("alter table auth.users add column if not exists email_confirmed_at timestamptz");

const checks = async () => rows(db, verification);
for (const check of await checks()) assert.equal(check.ok, false, `before 069: ${check.check_name} is false, not an error`);

for (let run = 0; run < 2; run += 1) await db.exec(m069);
for (const check of await checks()) assert.equal(check.ok, true, `verification: ${check.check_name}`);

async function addUser(label, role = "member", planId = null) {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${label}@test.invalid`]);
  if (role !== "member") {
    await db.exec("set session_replication_role = replica");
    await db.query("update public.profiles set role = $2 where id = $1", [id, role]);
    await db.exec("set session_replication_role = origin");
  }
  if (planId) {
    await db.exec("set session_replication_role = replica");
    await db.query(
      `insert into public.subscriptions (user_id, plan_id, status, source, billing_interval, current_period_end, founder_started_at, founder_status)
       values ($1, $2, 'active', 'admin', 'year', now() + interval '1 year',
               case when $2 = 'founder' then now() end, case when $2 = 'founder' then 'active' end)`,
      [id, planId],
    );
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

const as = (uid, fn, options) => asRole(db, "authenticated", uid, fn, options);
const asAnon = (fn) => asRole(db, "anon", null, fn);

const q = (text, choices = ["ก", "ข", "ค", "ง"], answer = 1, seconds = 20) => ({ text, choices, answer, seconds });
const good = [q("2 + 2 = ?", ["3", "4", "5", "6"], 1), q("แมวภาษาอังกฤษ", ["dog", "cat"], 1, 10)];

const freeTeacher = await addUser("free");
const proTeacher = await addUser("pro", "member", "teacher");
const founder = await addUser("founder", "member", "founder");
const admin = await addUser("admin", "admin");
const stranger = await addUser("stranger");

// --- Question validation -------------------------------------------------------------
const ok = async (value) => (await rows(db, "select public.live_quiz_questions_ok($1::jsonb) as ok", [JSON.stringify(value)]))[0].ok;
assert.equal(await ok(good), true, "a normal set is accepted");
assert.equal(await ok([]), false, "an empty list is refused");
assert.equal(await ok({}), false, "an object is refused");
assert.equal(await ok([q(" ")]), false, "blank question text");
assert.equal(await ok([q("x".repeat(301))]), false, "question text over 300");
assert.equal(await ok([q("x", ["only one"], 0)]), false, "one choice");
assert.equal(await ok([q("x", ["a", "b", "c", "d", "e"], 0)]), false, "five choices");
assert.equal(await ok([q("x", ["a", ""], 0)]), false, "blank choice");
assert.equal(await ok([q("x", ["a", 5], 0)]), false, "non-text choice");
assert.equal(await ok([q("x", ["a", "b"], 2)]), false, "answer outside the choices");
assert.equal(await ok([{ ...q("x"), answer: "1" }]), false, "answer as text");
assert.equal(await ok([{ ...q("x"), answer: 1.5 }]), false, "fractional answer");
assert.equal(await ok([{ ...q("x"), answer: -1 }]), false, "negative answer");
assert.equal(await ok([q("x", ["a", "b"], 0, 4)]), false, "seconds under 5");
assert.equal(await ok([q("x", ["a", "b"], 0, 121)]), false, "seconds over 120");
assert.equal(await ok([{ text: "x", choices: ["a", "b"], answer: 0 }]), false, "seconds missing");
assert.equal(await ok(Array.from({ length: 100 }, (_, i) => q(`ข้อ ${i}`))), true, "100 questions accepted");
assert.equal(await ok(Array.from({ length: 101 }, (_, i) => q(`ข้อ ${i}`))), false, "101 questions refused");

// --- Plan capability -----------------------------------------------------------------
const limits = await rows(db, "select plan_id, limit_value from public.plan_features where feature_id = 'live_quiz.max_players' order by plan_id");
for (const row of limits) assert.equal(Number(row.limit_value), row.plan_id === "free" ? 10 : 60, `limit for ${row.plan_id}`);
const catalog = await asAnon(() => rows(db, "select plan_id, limit_value from public.plan_benefit_catalog where feature_id = 'live_quiz.max_players'"));
assert.ok(catalog.length >= 2, "the capability is listed on the public plan cards");
const ent = await as(proTeacher, () => rows(db, "select limit_value from public.get_my_entitlements() where feature_id = 'live_quiz.max_players'"));
assert.equal(Number(ent[0].limit_value), 60, "a Teacher member sees 60");

// --- Saved sets: owner-only ----------------------------------------------------------
const insertSet = (uid, title, questions, ownerId) => as(uid, () => rows(db,
  ownerId === undefined
    ? "insert into public.live_quiz_sets (title, questions) values ($1, $2::jsonb) returning id, owner_id"
    : "insert into public.live_quiz_sets (owner_id, title, questions) values ($3, $1, $2::jsonb) returning id, owner_id",
  ownerId === undefined ? [title, JSON.stringify(questions)] : [title, JSON.stringify(questions), ownerId],
));

const [freeSet] = await insertSet(freeTeacher, "บวกเลข ป.1", good);
assert.equal(freeSet.owner_id, freeTeacher, "owner_id defaults to the signed-in member");
const [proSet] = await insertSet(proTeacher, "Animals", good);
await fails(insertSet(stranger, "แอบใส่ชื่อคนอื่น", good, freeTeacher), /row-level security|policy/i, "cannot insert for someone else");
await fails(insertSet(freeTeacher, "  ", good), /live_quiz_sets_title_length/, "blank title refused");
await fails(insertSet(freeTeacher, "เสีย", [q("x", ["a"], 0)]), /live_quiz_sets_questions_ok/, "bad questions refused");
await fails(asAnon(() => rows(db, "select * from public.live_quiz_sets")), /permission denied/, "anon cannot read sets");

const visible = await as(stranger, () => rows(db, "select id from public.live_quiz_sets"));
assert.deepEqual(visible, [], "a member sees no one else's sets");
const updated = await as(stranger, () => rows(db, "update public.live_quiz_sets set title = 'hacked' where id = $1 returning id", [freeSet.id]));
assert.deepEqual(updated, [], "a member cannot update someone else's set");
const deleted = await as(stranger, () => rows(db, "delete from public.live_quiz_sets where id = $1 returning id", [freeSet.id]));
assert.deepEqual(deleted, [], "a member cannot delete someone else's set");
await fails(as(freeTeacher, () => rows(db, "update public.live_quiz_sets set owner_id = $2 where id = $1", [freeSet.id, stranger])), /row-level security|policy/i, "cannot give a set away");

const [renamed] = await as(freeTeacher, () => rows(db,
  "update public.live_quiz_sets set title = 'บวกเลข ป.1 (ใหม่)', created_at = '2000-01-01' where id = $1 returning title, created_at, updated_at",
  [freeSet.id]));
assert.equal(renamed.title, "บวกเลข ป.1 (ใหม่)");
assert.ok(new Date(renamed.created_at).getFullYear() > 2000, "created_at cannot be rewritten");

// Set limits follow the plan: free 5, paid "unlimited" (hard cap 200).
const catalogSets = await asAnon(() => rows(db, "select plan_id, limit_value from public.plan_benefit_catalog where feature_id = 'live_quiz.max_sets' order by plan_id"));
for (const row of catalogSets) assert.equal(row.limit_value === null ? null : Number(row.limit_value), row.plan_id === "free" ? 5 : null, `max_sets for ${row.plan_id}`);
for (let n = 1; n <= 5; n += 1) await insertSet(stranger, `ชุดฟรี ${n}`, good);
await fails(insertSet(stranger, "ชุดฟรี 6", good), /limit reached \(5\)/, "a free member keeps at most 5 sets");
await as(stranger, () => rows(db, "delete from public.live_quiz_sets where title = 'ชุดฟรี 1'"));
await insertSet(stranger, "ชุดฟรี แทนที่", good);

await db.exec("set session_replication_role = replica");
await db.query(
  "insert into public.live_quiz_sets (owner_id, title, questions) select $1, 'ชุด ' || g, $2::jsonb from generate_series(1, 198) g",
  [proTeacher, JSON.stringify(good)],
);
await db.exec("set session_replication_role = origin");
await insertSet(proTeacher, "ชุดที่ 200", good);
await fails(insertSet(proTeacher, "ชุดที่ 201", good), /limit reached \(200\)/, "unlimited plans still stop at 200");

// --- Rooms ---------------------------------------------------------------------------
const openRoom = (uid, setId, options) => as(uid, () => rows(db, "select * from public.live_quiz_open_room($1)", [setId]), options);
const isOpen = (pin) => asAnon(() => rows(db, "select public.live_quiz_room_is_open($1) as open", [pin])).then((r) => r[0].open);

const [freeRoom] = await openRoom(freeTeacher, freeSet.id);
assert.match(freeRoom.pin, /^[1-9][0-9]{5}$/, "a 6-digit PIN without a leading zero");
assert.equal(freeRoom.max_players, 10, "free teacher gets 10 players");
assert.equal(await isOpen(freeRoom.pin), true, "a phone can see the room is open");
assert.equal(await isOpen("000000"), false, "an unknown PIN is not open");
assert.equal(await isOpen("abc"), false, "a malformed PIN is not open");
assert.equal(await isOpen(null), false, "null PIN is not open");

const [proRoom] = await openRoom(proTeacher, proSet.id);
assert.equal(proRoom.max_players, 60, "Teacher plan gets 60");
assert.notEqual(proRoom.pin, freeRoom.pin, "two open rooms never share a PIN");

const [founderSet] = await insertSet(founder, "Founder set", good);
assert.equal((await openRoom(founder, founderSet.id))[0].max_players, 60, "Founder plan gets 60");
const [adminSet] = await insertSet(admin, "Staff set", good);
assert.equal((await openRoom(admin, adminSet.id))[0].max_players, 60, "staff get 60");

await fails(openRoom(stranger, freeSet.id), /Question set not found/, "cannot open a room with someone else's set");
await fails(asAnon(() => rows(db, "select * from public.live_quiz_open_room($1)", [freeSet.id])), /permission denied/, "anon cannot open a room");
await fails(openRoom(freeTeacher, freeSet.id, { anonymous: true }), /Sign in/, "an anonymous session cannot open a room");
await fails(as(freeTeacher, () => rows(db, "select * from public.live_quiz_rooms")), /permission denied/, "rooms table is not readable directly");
await fails(asAnon(() => rows(db, "select * from public.live_quiz_rooms")), /permission denied/, "rooms table is not readable by anon");

// Opening again closes the teacher's previous room.
const [secondFreeRoom] = await openRoom(freeTeacher, freeSet.id);
const firstRoom = await rows(db, "select closed_at from public.live_quiz_rooms where id = $1", [freeRoom.room_id]);
assert.ok(firstRoom[0].closed_at, "the first room is closed");
assert.equal(await isOpen(secondFreeRoom.pin), true);
const openCount = await rows(db, "select count(*)::int as n from public.live_quiz_rooms where host_id = $1 and closed_at is null", [freeTeacher]);
assert.equal(openCount[0].n, 1, "one open room per teacher");

// Only the host can close; player count is clamped.
await as(stranger, () => rows(db, "select public.live_quiz_close_room($1, 5)", [secondFreeRoom.room_id]));
assert.equal(await isOpen(secondFreeRoom.pin), true, "someone else cannot close the room");
await as(freeTeacher, () => rows(db, "select public.live_quiz_close_room($1, 9999)", [secondFreeRoom.room_id]));
assert.equal(await isOpen(secondFreeRoom.pin), false, "the host closed the room");
const closed = await rows(db, "select player_count from public.live_quiz_rooms where id = $1", [secondFreeRoom.room_id]);
assert.equal(closed[0].player_count, 500, "player count is clamped");
await fails(asAnon(() => rows(db, "select public.live_quiz_close_room($1, 1)", [proRoom.room_id])), /permission denied/, "anon cannot close rooms");

// Expired rooms are not open and free their PIN.
await db.query("update public.live_quiz_rooms set expires_at = now() - interval '1 minute' where id = $1", [proRoom.room_id]);
assert.equal(await isOpen(proRoom.pin), false, "an expired room is not open");
await openRoom(freeTeacher, freeSet.id);
const expired = await rows(db, "select closed_at from public.live_quiz_rooms where id = $1", [proRoom.room_id]);
assert.ok(expired[0].closed_at, "opening a room tidies expired rooms");

// Deleting a set keeps the room history (set_id becomes null); deleting the member removes both.
await as(proTeacher, () => rows(db, "delete from public.live_quiz_sets where id = $1", [proSet.id]));
const history = await rows(db, "select set_id from public.live_quiz_rooms where id = $1", [proRoom.room_id]);
assert.equal(history[0].set_id, null, "room history survives deleting the set");

// Rollback: everything gone, verification false (not an error), other plan features untouched, forward again works.
const otherFeaturesBefore = await rows(db, "select count(*)::int as n from public.plan_features where feature_id not like 'live_quiz.%'");
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name}`);
const otherFeaturesAfter = await rows(db, "select count(*)::int as n from public.plan_features");
assert.equal(otherFeaturesAfter[0].n, otherFeaturesBefore[0].n, "rollback leaves the other plan features alone");
await db.exec(m069);
for (const check of await checks()) assert.equal(check.ok, true, `re-apply: ${check.check_name}`);

console.log("069 live quiz: all checks passed");
