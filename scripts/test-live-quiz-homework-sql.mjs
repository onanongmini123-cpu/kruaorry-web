import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 073 (homework) on the REAL migration chain (001-072) in PGlite. Local only.
const m073 = migrationSql("073");
const rollback = rollbackSql("073");
const verification = readFileSync(new URL("../supabase/verification/073-verify.sql", import.meta.url), "utf8");

const db = await chainDb("072");
const checks = async () => rows(db, verification);
for (const check of await checks()) assert.equal(check.ok, false, `before 073: ${check.check_name} is false, not an error`);
for (let run = 0; run < 2; run += 1) await db.exec(m073);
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
const one = async (promise) => (await promise)[0];

const q = (text, choices, answer, pic) => ({ text, choices, answer, seconds: 20, ...(pic ? { pic } : {}) });
const animals = [q("dog?", ["dog", "cat", "bird"], 0, "🐶"), q("cat?", ["dog", "cat"], 1), q("bee?", ["bee", "bat", "bear", "bird"], 0)];

const plans = await rows(db, "select id from public.plans order by id");
const paidPlan = plans.map((p) => p.id).find((id) => id !== "free" && id !== "founder");
const teacher = await addUser("teacher");
const paid = await addUser("paid", "member", paidPlan);
const other = await addUser("other");
const staff = await addUser("staff", "admin");

const [set] = await call(teacher, "insert into public.live_quiz_sets (title, questions) values ('สัตว์', $1::jsonb) returning id", [JSON.stringify(animals)]);
const create = (uid, args = {}) => one(call(uid,
  "select public.live_quiz_homework_create($1, $2, $3, $4, $5, $6, $7) as code",
  [args.set ?? null, args.library ?? null, args.name ?? "ครูออน", args.due ?? null, args.shuffleQ ?? true, args.shuffleC ?? true, args.show ?? true],
)).then((r) => r.code);
const open = (code) => one(anon("select public.live_quiz_homework_open($1) as hw", [code])).then((r) => r.hw);
const submit = (code, nick, no, answers, times) => one(times === undefined
  ? anon("select public.live_quiz_homework_submit($1, $2, $3, $4::jsonb) as r", [code, nick, no, JSON.stringify(answers)])
  : anon("select public.live_quiz_homework_submit($1, $2, $3, $4::jsonb, $5::jsonb) as r", [code, nick, no, JSON.stringify(answers), JSON.stringify(times)])).then((r) => r.r);
const results = (uid, code) => one(call(uid, "select public.live_quiz_homework_results($1) as r", [code])).then((r) => r.r);

// Giving homework: members only, own sets only, valid due dates.
await fails(anon("select public.live_quiz_homework_create($1, null, null, null, true, true, true)", [set.id]), /permission denied/, "anon cannot give homework");
await fails(create(other, { set: set.id }), /Question set not found/, "only your own set");
await fails(create(teacher, {}), /Choose one question set/, "a set is needed");
await fails(create(teacher, { set: set.id, due: new Date(Date.now() - 60_000).toISOString() }), /Choose a due date/, "due date in the past refused");
await fails(create(teacher, { set: set.id, due: new Date(Date.now() + 61 * 864e5).toISOString() }), /Choose a due date/, "more than 60 days refused");
const code = await create(teacher, { set: set.id });
assert.match(code, /^[1-9][0-9]{6}$/, "7-digit code");
const due = await one(rows(db, "select due_at > now() + interval '6 days 23 hours' and due_at < now() + interval '7 days 1 minute' as ok, max_students from public.live_quiz_homework where code = $1", [code]));
assert.equal(due.ok, true, "default due date is 7 days");
assert.equal(due.max_students, 40, "free plan: 40 students");

// Free plan: one open homework at a time; closing frees the slot; reopening is limited too.
await fails(create(teacher, { set: set.id }), /Open homework limit reached \(1\)/, "free: one open homework");
assert.equal((await one(call(teacher, "select public.live_quiz_homework_update($1, null, true) as ok", [code]))).ok, true, "close early");
const code2 = await create(teacher, { set: set.id });
await fails(call(teacher, "select public.live_quiz_homework_update($1, null, false)", [code]), /Open homework limit reached/, "reopen blocked while another is open");
await call(teacher, "select public.live_quiz_homework_update($1, null, true)", [code2]);
assert.equal((await one(call(teacher, "select public.live_quiz_homework_update($1, null, false) as ok", [code]))).ok, true, "reopen once the slot is free");
assert.equal((await one(call(other, "select public.live_quiz_homework_update($1, null, true) as ok", [code]))).ok, false, "only the owner can close");

// Paid plan: many open homework, 200 students; any member may give a library set without copying.
const [lib] = await call(paid, "insert into public.live_quiz_sets (title, questions) values ('คลัง', $1::jsonb) returning id", [JSON.stringify(animals)]);
const [{ code: libCode }] = await call(paid, "select public.live_quiz_library_submit($1, 'english', 'p1', null) as code", [lib.id]);
await fails(create(other, { library: libCode }), /Question set not found/, "an unapproved library set cannot be given");
await call(staff, "select public.live_quiz_library_review($1, true, null, null)", [lib.id]);
const fromLibrary = await create(other, { library: libCode, name: "ครูต้น" });
assert.ok(fromLibrary, "a free member gives a library set as homework");
const paidCodes = [await create(paid, { set: lib.id }), await create(paid, { set: lib.id }), await create(paid, { set: lib.id })];
assert.equal(paidCodes.length, 3, "paid: several open homework");
assert.equal((await one(rows(db, "select max_students from public.live_quiz_homework where code = $1", [paidCodes[0]]))).max_students, 200);

// Students open it: answers only in practice mode; nothing after it closes.
const practice = await open(code);
assert.equal(practice.is_open, true);
assert.equal(practice.title, "สัตว์");
assert.equal(practice.teacher_name, "ครูออน");
assert.equal(practice.questions.length, 3);
assert.equal(practice.questions[0].answer, 0, "practice mode sends answers for instant right/wrong");
assert.equal(await open("1234567"), null, "unknown code");
assert.equal(await open("abc"), null, "bad code");

// Sending: score is computed here; first send counts; replays only counted.
const first = await submit(code, "  ต้น  ", 12, [0, 0, 1], [4, 9000, "x"]);
assert.deepEqual({ score: first.score, total: first.total, first: first.first }, { score: 1, total: 3, first: true });
assert.deepEqual(first.right, [true, false, false]);
assert.deepEqual(first.correct, [0, 1, 0]);
const again = await submit(code, "ต้น", 12, [0, 1, 0]);
assert.equal(again.score, 3);
assert.equal(again.first, false, "a replay");
const sameNickOtherNo = await submit(code, "ต้น", 5, [0, 1, 0]);
assert.equal(sameNickOtherNo.first, true, "same nickname, different number = another student");
await submit(code, "มายด์", null, [null, 1, 0], [1, 2]);
await fails(submit(code, "", null, [0, 0, 0]), /Type a nickname/, "nickname needed");
await fails(submit(code, "ก".repeat(65), null, [0, 0, 0]), /Type a nickname/, "nickname at most 64 characters");
await fails(submit(code, "เอ", 100, [0, 0, 0]), /Class number/, "number 1-99");
await fails(submit(code, "เอ", null, [0, 0]), /do not match/, "one answer per question");
await fails(submit(code, "เอ", null, [0, 0, 9]), /do not match/, "answer must be a choice");
await fails(submit(code, "เอ", null, [0, "0", 0]), /do not match/, "answers are numbers");

const report = await results(teacher, code);
assert.equal(report.attempts.length, 3);
const ton = report.attempts.find((a) => a.nickname === "ต้น" && a.student_no === 12);
assert.deepEqual({ score: ton.score, replays: ton.replays, answers: ton.answers }, { score: 1, replays: 1, answers: [0, 0, 1] }, "first score and answers kept");
assert.deepEqual(ton.times, [4, 3600, null], "seconds per question kept; over an hour counts as an hour; junk becomes null");
assert.equal(report.attempts.find((a) => a.nickname === "มายด์").times, null, "times of the wrong length are dropped, the answers still count");
assert.equal(report.attempts.find((a) => a.nickname === "ต้น" && a.student_no === 5).times, null, "times are optional");
assert.equal(report.questions[1].answer, 1, "the teacher sees answers");
assert.equal(await results(other, code), null, "only the owner sees results");
await fails(anon("select public.live_quiz_homework_results($1)", [code]), /permission denied/, "anon cannot see results");
const mine = await call(teacher, "select * from public.live_quiz_homework_mine()");
assert.equal(mine.length, 2);
assert.equal(mine.find((m) => m.code === code).students, 3);

// Test mode: no answers to students, before or after.
await call(teacher, "select public.live_quiz_homework_update($1, null, true)", [code]);
const testCode = await create(teacher, { set: set.id, show: false });
const testHw = await open(testCode);
assert.ok(testHw.questions.every((question) => !("answer" in question)), "no answers in test mode");
const testResult = await submit(testCode, "ต้น", 12, [0, 1, 1]);
assert.equal(testResult.score, 2);
assert.equal(testResult.right, null);
assert.equal(testResult.correct, null);

// Closed or past due: no questions, no sending.
await call(teacher, "select public.live_quiz_homework_update($1, null, true)", [testCode]);
const closed = await open(testCode);
assert.equal(closed.is_open, false);
assert.deepEqual(closed.questions, []);
await fails(submit(testCode, "ใหม่", null, [0, 0, 0]), /Homework is closed/, "closed homework refuses answers");
await rows(db, "update public.live_quiz_homework set due_at = now() - interval '1 minute' where code = $1", [paidCodes[0]]);
await fails(submit(paidCodes[0], "ใหม่", null, [0, 0, 0]), /Homework is closed/, "past due refuses answers");
await fails(call(teacher, "select public.live_quiz_homework_update($1, $2, null)", [testCode, new Date(Date.now() - 1000).toISOString()]), /Choose a due date/, "due date must be ahead");

// Student cap.
await rows(db, "update public.live_quiz_homework set max_students = 2 where code = $1", [paidCodes[1]]);
await submit(paidCodes[1], "หนึ่ง", 1, [0, 1, 0]);
await submit(paidCodes[1], "สอง", 2, [0, 1, 0]);
await submit(paidCodes[1], "หนึ่ง", 1, [0, 1, 0]);
await fails(submit(paidCodes[1], "สาม", 3, [0, 1, 0]), /Homework is full \(2\)/, "a full homework refuses new students, not replays");

// Remove a student row; delete homework.
const extra = (await results(paid, paidCodes[1])).attempts[0];
assert.equal((await one(call(other, "select public.live_quiz_homework_remove_attempt($1) as ok", [extra.id]))).ok, false, "only the owner removes");
assert.equal((await one(call(paid, "select public.live_quiz_homework_remove_attempt($1) as ok", [extra.id]))).ok, true);
assert.equal((await results(paid, paidCodes[1])).attempts.length, 1);
assert.equal((await one(call(paid, "select public.live_quiz_homework_delete($1) as ok", [paidCodes[1]]))).ok, true);
assert.equal(await open(paidCodes[1]), null, "deleted homework is gone");

// The homework keeps its own copy: editing or deleting the set does not change it.
await call(teacher, "update public.live_quiz_sets set questions = $2::jsonb where id = $1", [set.id, JSON.stringify([q("ใหม่", ["a", "b"], 0)])]);
assert.equal((await results(teacher, code)).questions.length, 3, "own copy kept after edit");
await call(teacher, "delete from public.live_quiz_sets where id = $1", [set.id]);
assert.equal((await results(teacher, code)).questions.length, 3, "own copy kept after delete");

// Direct table access stays closed.
for (const table of ["live_quiz_homework", "live_quiz_homework_attempts"]) {
  await fails(anon(`select * from public.${table}`), /permission denied/, `anon cannot read ${table}`);
  await fails(call(teacher, `select * from public.${table}`), /permission denied/, `members cannot read ${table}`);
}

// Plan cards show both benefits.
const catalog = await anon("select plan_id, feature_id from public.plan_benefit_catalog where feature_id like 'live_quiz.homework%'");
assert.ok(catalog.length >= 2, "plan cards list homework");

// Rollback removes everything 073 added; re-apply works.
const otherFeatures = await rows(db, "select count(*)::int as n from public.plan_features where feature_id not like 'live_quiz.homework%'");
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name}`);
assert.deepEqual(await rows(db, "select count(*)::int as n from public.plan_features"), otherFeatures, "rollback leaves other plan features alone");
await db.exec(m073);
for (const check of await checks()) assert.equal(check.ok, true, `re-apply: ${check.check_name}`);

console.log("073 live quiz homework: all checks passed");
