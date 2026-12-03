import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 071 (library "เกมจากเพื่อนครู") on the REAL migration chain (001-070) in PGlite. Local only.
const m071 = migrationSql("071");
const rollback = rollbackSql("071");
const verification = readFileSync(new URL("../supabase/verification/071-verify.sql", import.meta.url), "utf8");

const db = await chainDb("070");
const checks = async () => rows(db, verification);
for (const check of await checks()) assert.equal(check.ok, false, `before 071: ${check.check_name} is false, not an error`);

for (let run = 0; run < 2; run += 1) await db.exec(m071);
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
const call = (uid, sql, params = [], options) => as(uid, () => rows(db, sql, params), options);
const anon = (sql, params = []) => asAnon(() => rows(db, sql, params));

const q = (text, choices, answer, pic) => ({ text, choices, answer, seconds: 20, ...(pic ? { pic } : {}) });
const animals = [q("cat แปลว่าอะไร", ["หมา", "แมว"], 1), q("dog แปลว่าอะไร", ["หมา", "แมว"], 0, "🐶"), q("ข้อสาม", ["ก", "ข"], 0, "🐱")];

const plans = await rows(db, "select id from public.plans order by id");
const paidPlan = plans.map((p) => p.id).find((id) => id !== "free" && id !== "founder");
assert.ok(paidPlan, "a paid plan exists in the chain");

const teacher = await addUser("teacher");
const friend = await addUser("friend");
const paid = await addUser("paid", "member", paidPlan);
const staff = await addUser("staff", "admin");

const [set] = await call(teacher, "insert into public.live_quiz_sets (title, questions) values ('สัตว์ ป.1', $1::jsonb) returning id", [JSON.stringify(animals)]);
const submit = (uid, setId, subject = "english", grade = "p1", name = "ครูออน", options) =>
  call(uid, "select public.live_quiz_library_submit($1, $2, $3, $4) as code", [setId, subject, grade, name], options).then((r) => r[0].code);
const list = (args = {}) => anon(
  "select * from public.live_quiz_library_list($1, $2, $3, $4, $5, $6)",
  [args.query ?? null, args.subject ?? null, args.grade ?? null, args.sort ?? "new", args.limit ?? 24, args.offset ?? 0],
);
const get = (code, uid) => (uid ? call(uid, "select * from public.live_quiz_library_get($1)", [code]) : anon("select * from public.live_quiz_library_get($1)", [code]));
const review = (uid, setId, approve, reason = null, note = null) =>
  call(uid, "select public.live_quiz_library_review($1, $2, $3, $4)", [setId, approve, reason, note]);

// Subject/grade on private sets: optional but checked.
await fails(call(teacher, "update public.live_quiz_sets set subject = 'cooking' where id = $1", [set.id]), /live_quiz_sets_subject_ok/, "unknown subject refused");
await fails(call(teacher, "update public.live_quiz_sets set grade = 'p7' where id = $1", [set.id]), /live_quiz_sets_grade_ok/, "unknown grade refused");

// Submitting: owner only, real member only, subject and grade required.
await fails(submit(friend, set.id), /Question set not found/, "someone else cannot submit the set");
await fails(submit(teacher, set.id, "english", "p1", "x", { anonymous: true }), /Sign in first/, "anonymous session cannot submit");
await fails(anon("select public.live_quiz_library_submit($1, 'english', 'p1', null)", [set.id]), /permission denied/, "anon cannot call submit");
await fails(submit(teacher, set.id, null), /Choose a subject/, "subject required");
await fails(submit(teacher, set.id, "english", "x9"), /Choose a grade/, "grade required");
await fails(submit(teacher, set.id, "english", "p1", "ก".repeat(41)), /Name is too long/, "long name refused");
const code = await submit(teacher, set.id);
assert.match(code, /^[0-9a-f]{12}$/);
const [saved] = await rows(db, "select subject, grade from public.live_quiz_sets where id = $1", [set.id]);
assert.deepEqual(saved, { subject: "english", grade: "p1" }, "subject and grade are saved on the set");
assert.equal(await submit(teacher, set.id), code, "resubmitting keeps the same code");

// Pending sets are not public.
assert.deepEqual(await list(), [], "nothing public before approval");
assert.deepEqual(await get(code), [], "a pending set cannot be opened");
await anon("select public.live_quiz_library_play($1)", [code]);
const [mine1] = await call(teacher, "select * from public.live_quiz_library_mine()");
assert.equal(mine1.review_status, "pending");
assert.equal(mine1.published, false);
assert.equal(mine1.play_count, 0, "plays of unpublished sets are ignored");

// Staff only review.
await fails(call(teacher, "select * from public.live_quiz_library_queue()"), /Staff only/, "members cannot see the queue");
await fails(review(teacher, set.id, true), /Staff only/, "members cannot approve");
await fails(anon("select * from public.live_quiz_library_queue()"), /permission denied/, "anon cannot call the queue");
const queue = await call(staff, "select * from public.live_quiz_library_queue()");
assert.equal(queue.length, 1);
assert.equal(queue[0].title, "สัตว์ ป.1");
assert.equal(queue[0].owner_email, "teacher@test.invalid", "staff see who sent it");
assert.equal(queue[0].is_update, false);
const [counts] = await call(staff, "select * from public.live_quiz_library_admin_counts()");
assert.deepEqual(counts, { pending: 1, reports: 0 });

// Reject with a reason, then fix and resubmit.
await fails(review(staff, set.id, false), /Choose a reason/, "rejecting needs a reason");
await fails(review(staff, set.id, false, "rude"), /Choose a reason/, "unknown reason refused");
await review(staff, set.id, false, "wrong_answer", "ข้อ 3 เฉลยผิด");
const [mine2] = await call(teacher, "select * from public.live_quiz_library_mine()");
assert.equal(mine2.review_status, "rejected");
assert.equal(mine2.reject_reason, "wrong_answer");
assert.equal(mine2.reject_note, "ข้อ 3 เฉลยผิด");
await fails(review(staff, set.id, true), /Nothing waiting/, "a rejected set is not in the queue");
await submit(teacher, set.id, "english", "p1", null);
await review(staff, set.id, true);

// Published: anyone can list and open it.
const [card] = await list();
assert.equal(card.code, code);
assert.equal(card.title, "สัตว์ ป.1");
assert.equal(card.question_count, 3);
assert.equal(card.cover, "🐶", "cover = first picture found");
assert.equal(card.creator_name, null, "no name when the teacher hid it");
assert.equal(Number(card.total), 1);
const [opened] = await get(code);
assert.equal(opened.questions.length, 3);
assert.equal(opened.liked, false);
assert.equal(opened.can_copy, false, "anon cannot copy");
assert.equal(opened.is_mine, false);
assert.equal((await get(code, teacher))[0].is_mine, true);
assert.equal((await get(code, friend))[0].can_copy, false, "free members cannot copy");
assert.equal((await get(code, paid))[0].can_copy, true, "paid members can copy");
assert.equal((await get(code, staff))[0].can_copy, true, "staff can copy");
assert.ok(!("owner_id" in opened) && !("set_id" in opened), "no owner or private id is exposed");

// Filters and search.
assert.equal((await list({ subject: "math" })).length, 0);
assert.equal((await list({ subject: "english", grade: "p1" })).length, 1);
assert.equal((await list({ query: "สัตว์" })).length, 1, "search by title");
assert.equal((await list({ query: "dog" })).length, 1, "search inside questions");
assert.equal((await list({ query: "100%_\\" })).length, 0, "search characters are taken literally");
assert.equal((await list({ query: "x".repeat(61) })).length, 1, "an overlong query is ignored, not an error");

// Plays and weekly popularity.
await anon("select public.live_quiz_library_play($1)", [code]);
await anon("select public.live_quiz_library_play($1)", [code]);
await anon("select public.live_quiz_library_play($1)", ["not-a-code"]);
const [played] = await list({ sort: "week" });
assert.equal(played.play_count, 2);
assert.equal(played.week_plays, 2);

// Likes: members only, once each.
await fails(anon("select public.live_quiz_library_like($1, true)", [code]), /permission denied/, "anon cannot like");
await fails(call(friend, "select public.live_quiz_library_like($1, true)", [code], { anonymous: true }), /Sign in first/, "anonymous session cannot like");
const like = (uid, on) => call(uid, "select public.live_quiz_library_like($1, $2) as n", [code, on]).then((r) => r[0].n);
assert.equal(await like(friend, true), 1);
assert.equal(await like(friend, true), 1, "liking twice counts once");
assert.equal(await like(paid, true), 2);
assert.equal(await like(friend, false), 1);
assert.equal(await like(friend, false), 1, "unliking twice is harmless");
assert.equal((await get(code, paid))[0].liked, true);

// Copy: paid plans and staff only; the copy is the copier's own set.
const copy = (uid, c) => call(uid, "select public.live_quiz_copy($1) as id", [c]).then((r) => r[0].id);
await fails(copy(friend, code), /Copying needs a paid plan/, "free members cannot copy");
await fails(anon("select public.live_quiz_copy($1)", [code]), /permission denied/, "anon cannot copy");
const copyId = await copy(paid, code);
const [copied] = await rows(db, "select owner_id, title, subject, grade, jsonb_array_length(questions) as n from public.live_quiz_sets where id = $1", [copyId]);
assert.deepEqual(copied, { owner_id: paid, title: "สัตว์ ป.1 (สำเนา)", subject: "english", grade: "p1", n: 3 });
await fails(copy(paid, "0".repeat(12)), /Question set not found/, "unknown code");
await fails(copy(paid, "bad"), /Question set not found/, "malformed code");
// ...also from a private share link.
const shareCode = await call(teacher, "select public.live_quiz_share_set($1, true) as c", [set.id]).then((r) => r[0].c);
await fails(copy(friend, shareCode), /Copying needs a paid plan/, "free members cannot copy a private link either");
assert.ok(await copy(paid, shareCode), "paid members can copy from a private link");

// An approved set stays up while an update waits for review.
await call(teacher, "update public.live_quiz_sets set title = 'สัตว์ ป.1 ฉบับใหม่' where id = $1", [set.id]);
assert.equal((await get(code))[0].title, "สัตว์ ป.1", "editing the private set does not change the library");
await submit(teacher, set.id, "english", "p2", "ครูออน");
const [update] = await call(staff, "select * from public.live_quiz_library_queue()");
assert.equal(update.is_update, true);
assert.equal(update.published_title, "สัตว์ ป.1");
assert.equal((await get(code))[0].title, "สัตว์ ป.1", "the approved copy stays while the update waits");
await review(staff, set.id, true);
const [updated] = await get(code);
assert.equal(updated.title, "สัตว์ ป.1 ฉบับใหม่");
assert.equal(updated.grade, "p2");
assert.equal(updated.creator_name, "ครูออน");
assert.equal(updated.like_count, 1, "likes survive an update");

// Reports: members only, one open report each; staff hide or keep.
const report = (uid, reason = "wrong_answer", note = null) => call(uid, "select public.live_quiz_library_report($1, $2, $3)", [code, reason, note]);
await fails(anon("select public.live_quiz_library_report($1, 'other', null)", [code]), /permission denied/, "anon cannot report");
await fails(report(friend, "boring"), /Choose a reason/, "unknown report reason");
await report(friend, "wrong_answer", "ข้อ 2 ผิด");
await report(friend, "other");
await report(paid, "unsuitable");
const open = await call(staff, "select * from public.live_quiz_library_open_reports()");
assert.equal(open.length, 2, "one open report per member per set");
assert.equal((await call(staff, "select * from public.live_quiz_library_admin_counts()"))[0].reports, 1, "counted per set");
await call(staff, "select public.live_quiz_library_resolve_report($1)", [open[0].report_id]);
assert.equal((await call(staff, "select * from public.live_quiz_library_open_reports()")).length, 1);
await call(staff, "select public.live_quiz_library_set_hidden($1, true)", [set.id]);
assert.deepEqual(await list(), [], "a hidden set leaves the library");
assert.deepEqual(await get(code), [], "and cannot be opened");
assert.equal((await call(staff, "select * from public.live_quiz_library_open_reports()")).length, 0, "hiding closes its reports");
assert.equal((await call(teacher, "select * from public.live_quiz_library_mine()"))[0].hidden, true, "the owner sees it was taken down");
const published = await call(staff, "select * from public.live_quiz_library_published()");
assert.equal(published[0].hidden, true);
await call(staff, "select public.live_quiz_library_set_hidden($1, false)", [set.id]);
assert.equal((await list()).length, 1, "staff can put it back");
await fails(call(teacher, "select public.live_quiz_library_set_hidden($1, true)", [set.id]), /Staff only/, "members cannot hide");

// Tables stay closed.
for (const table of ["live_quiz_library", "live_quiz_library_likes", "live_quiz_library_reports", "live_quiz_library_plays"]) {
  await fails(anon(`select * from public.${table}`), /permission denied/, `anon cannot read ${table}`);
  await fails(call(teacher, `select * from public.${table}`), /permission denied/, `members cannot read ${table}`);
}

// Withdraw: owner only; deleting the private set also removes it.
assert.equal((await call(friend, "select public.live_quiz_library_withdraw($1) as ok", [set.id]))[0].ok, false, "only the owner can withdraw");
assert.equal((await call(teacher, "select public.live_quiz_library_withdraw($1) as ok", [set.id]))[0].ok, true);
assert.deepEqual(await list(), []);
const [set2] = await call(teacher, "insert into public.live_quiz_sets (title, questions) values ('ชุดสอง', $1::jsonb) returning id", [JSON.stringify(animals)]);
await submit(teacher, set2.id, "math", "p3");
await review(staff, set2.id, true);
assert.equal((await list()).length, 1);
await call(teacher, "delete from public.live_quiz_sets where id = $1", [set2.id]);
assert.deepEqual(await list(), [], "deleting the private set removes it from the library");

// The public plan cards list the copy benefit on paid plans only.
const catalog = await anon("select plan_id from public.plan_benefit_catalog where feature_id = 'live_quiz.copy_shared'");
assert.ok(catalog.length >= 1 && catalog.every((row) => row.plan_id !== "free"), "paid plans only");

// Rollback: library gone, private sets kept, other features untouched; re-apply works.
const otherFeatures = await rows(db, "select count(*)::int as n from public.plan_features where feature_id <> 'live_quiz.copy_shared'");
const setsBefore = await rows(db, "select count(*)::int as n from public.live_quiz_sets");
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name}`);
assert.equal((await rows(db, "select count(*)::int as n from public.live_quiz_sets"))[0].n, setsBefore[0].n, "rollback keeps private sets");
assert.equal((await rows(db, "select count(*)::int as n from public.plan_features"))[0].n, otherFeatures[0].n, "rollback leaves other plan features alone");
await db.exec(m071);
for (const check of await checks()) assert.equal(check.ok, true, `re-apply: ${check.check_name}`);

console.log("071 live quiz library: all checks passed");
