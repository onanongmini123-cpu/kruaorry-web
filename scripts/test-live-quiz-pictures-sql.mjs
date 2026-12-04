import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 075 (uploaded pictures) on the REAL migration chain (001-074) in PGlite. Local only.
const m075 = migrationSql("075");
const rollback = rollbackSql("075");
const verification = readFileSync(new URL("../supabase/verification/075-verify.sql", import.meta.url), "utf8");

const db = await chainDb("074");
const checks = async () => rows(db, verification);
for (const check of await checks()) assert.equal(check.ok, false, `before 075: ${check.check_name} is false, not an error`);

for (let run = 0; run < 2; run += 1) await db.exec(m075);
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
const pic = (ext = "webp") => `q/${randomUUID()}.${ext}`;
const upload = (uid, name, owner = uid, bucket = "live-quiz-media") =>
  call(uid, "insert into storage.objects (bucket_id, name, owner_id, owner) values ($1, $2, $3, $4) returning name", [bucket, name, owner, owner]);
const quota = async (uid) => (await call(uid, "select * from public.live_quiz_media_quota()"))[0];

const free = await addUser("free");
const paid = await addUser("paid", "member", "teacher");
const staff = await addUser("staff", "admin");
const other = await addUser("other");

// Free plan: 10 pictures, the 11th is refused; deleting one frees a place.
assert.deepEqual(await quota(free), { used: 0, max: 10 });
const mine = [];
for (let n = 0; n < 10; n += 1) mine.push((await upload(free, pic(n % 2 ? "jpg" : "webp")))[0].name);
assert.deepEqual(await quota(free), { used: 10, max: 10 });
await fails(upload(free, pic()), /row-level security/i, "11th picture on the free plan");
const removed = await call(free, "delete from storage.objects where bucket_id = 'live-quiz-media' and name = $1 returning name", [mine[0]]);
assert.equal(removed.length, 1, "owner deletes own picture");
await upload(free, pic());
assert.equal((await quota(free)).used, 10);

// Paid plan: 300; admin: 1000.
for (let n = 0; n < 12; n += 1) await upload(paid, pic());
assert.deepEqual(await quota(paid), { used: 12, max: 300 });
assert.equal((await quota(staff)).max, 1000, "admin limit");

// Names and owners are enforced; anonymous visitors cannot upload or check a quota.
await fails(upload(other, `q/${randomUUID()}.png`), /row-level security/i, "png name");
await fails(upload(other, `${other}/${randomUUID()}.webp`), /row-level security/i, "path with the user id");
await fails(upload(other, "q/not-a-uuid.webp"), /row-level security/i, "not a uuid");
await fails(upload(other, pic(), free), /row-level security/i, "someone else as owner");
await fails(asRole(db, "anon", null, () => rows(db, "insert into storage.objects (bucket_id, name, owner_id) values ('live-quiz-media', $1, null)", [pic()])), /row-level security|permission denied/i, "anon upload");
await fails(anon("select * from public.live_quiz_media_quota()"), /permission denied/i, "anon quota");
await fails(asRole(db, "authenticated", randomUUID(), () => rows(db, "select * from public.live_quiz_media_quota()"), { anonymous: true }), /Sign in/i, "anonymous session quota");

// Members see and delete only their own pictures; nobody can overwrite.
const seen = await call(other, "select name from storage.objects where bucket_id = 'live-quiz-media'");
assert.equal(seen.length, 0, "other member sees none of free's pictures");
const stolen = await call(other, "delete from storage.objects where bucket_id = 'live-quiz-media' and name = $1 returning name", [mine[1]]);
assert.equal(stolen.length, 0, "cannot delete someone else's picture");
const changed = await call(free, "update storage.objects set name = $2 where bucket_id = 'live-quiz-media' and name = $1 returning name", [mine[1], pic()]);
assert.equal(changed.length, 0, "no update policy");
assert.equal((await call(free, "select name from storage.objects where bucket_id = 'live-quiz-media'")).length, 10);

// Other buckets are untouched by these policies.
await fails(upload(free, `avatars/${randomUUID()}.webp`, free, "profile-avatars"), /row-level security/i, "avatar bucket keeps its own rules");

// Question check: optional picture keys.
const ok = async (questions) => (await rows(db, "select public.live_quiz_questions_ok($1::jsonb) as ok", [JSON.stringify(questions)]))[0].ok;
const base = { text: "ผลไม้อะไร?", choices: ["apple", "banana"], answer: 0, seconds: 20 };
assert.equal(await ok([base]), true, "a question without pictures stays valid");
assert.equal(await ok([{ ...base, pic: "🍎" }]), true, "emoji pictures stay valid");
assert.equal(await ok([{ ...base, img: pic(), imgs: [pic("jpg"), null], cover: true }, { ...base, img: pic() }]), true, "pictures + one cover");
assert.equal(await ok([{ ...base, imgs: [null, null] }]), true, "no choice pictures");
assert.equal(await ok([{ ...base, img: "https://example.com/a.png" }]), false, "outside link");
assert.equal(await ok([{ ...base, img: "q/../x.webp" }]), false, "path trick");
assert.equal(await ok([{ ...base, img: 5 }]), false, "img must be text");
assert.equal(await ok([{ ...base, imgs: [pic()] }]), false, "imgs needs one entry per choice");
assert.equal(await ok([{ ...base, imgs: [pic(), "javascript:alert(1)"] }]), false, "bad choice picture");
assert.equal(await ok([{ ...base, imgs: "x" }]), false, "imgs must be a list");
assert.equal(await ok([{ ...base, cover: true }]), false, "cover needs a picture");
assert.equal(await ok([{ ...base, img: pic(), cover: false }]), false, "cover is only ever true");
assert.equal(await ok([{ ...base, img: pic(), cover: true }, { ...base, img: pic(), cover: true }]), false, "one cover per set");

// Saved sets use the same check.
const [set] = await call(free, "insert into public.live_quiz_sets (title, questions) values ('ผลไม้', $1::jsonb) returning id", [JSON.stringify([{ ...base, img: mine[2], imgs: [mine[3], null] }, { ...base, img: mine[4], cover: true }])]);
assert.ok(set.id, "set with pictures saved");
await fails(call(free, "insert into public.live_quiz_sets (title, questions) values ('x', $1::jsonb)", [JSON.stringify([{ ...base, img: "https://evil.example/t.png" }])]), /live_quiz_sets_questions_ok/, "outside picture refused on save");

// Library covers: the starred question, else the first picture; only published, not hidden.
const q = (text, extra = {}) => ({ text, choices: ["a", "b"], answer: 0, seconds: 20, ...extra });
async function addLibrary(questions, approve = true) {
  const [s] = await call(paid, "insert into public.live_quiz_sets (title, questions) values ('ชุด', $1::jsonb) returning id", [JSON.stringify(questions)]);
  const [{ code }] = await call(paid, "select public.live_quiz_library_submit($1, 'english', 'p1', 'ครู') as code", [s.id]);
  if (approve) await call(staff, "select public.live_quiz_library_review($1, true, null, null)", [s.id]);
  return code;
}
const p1 = pic(); const p2 = pic(); const p3 = pic();
const starred = await addLibrary([q("1"), q("2", { img: p1 }), q("3", { img: p2, cover: true })]);
const firstPic = await addLibrary([q("1", { pic: "🍎" }), q("2", { img: p3 }), q("3", { img: pic() })]);
const noPic = await addLibrary([q("1")]);
const waiting = await addLibrary([q("1", { img: pic() })], false);
const covers = Object.fromEntries((await anon("select code, img from public.live_quiz_library_covers($1)", [[starred, firstPic, noPic, waiting]])).map((r) => [r.code, r.img]));
assert.deepEqual(covers, { [starred]: p2, [firstPic]: p3, [noPic]: null }, "covers: starred, first picture, none; unpublished left out");

// Rollback: functions, policies and feature rows go; the 069 check comes back; re-apply works.
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name}`);
assert.equal(await ok([{ ...base, img: "https://example.com/a.png" }]), true, "069 check ignores picture keys again");
assert.equal((await rows(db, "select count(*)::int as n from public.plan_features where feature_id = 'live_quiz.media_max'"))[0].n, 0);
await db.exec(m075);
for (const check of await checks()) assert.equal(check.ok, true, `re-applied: ${check.check_name}`);

console.log("live quiz pictures SQL (075): all checks passed");
