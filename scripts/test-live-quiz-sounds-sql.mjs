import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 076 (uploaded sounds) on the REAL migration chain (001-075) in PGlite. Local only.
const m076 = migrationSql("076");
const rollback = rollbackSql("076");
const verification = readFileSync(new URL("../supabase/verification/076-verify.sql", import.meta.url), "utf8");
const verification075 = readFileSync(new URL("../supabase/verification/075-verify.sql", import.meta.url), "utf8");

const db = await chainDb("075");
const checks = async () => rows(db, verification);
for (const check of await checks()) assert.equal(check.ok, false, `before 076: ${check.check_name} is false, not an error`);

for (let run = 0; run < 2; run += 1) await db.exec(m076);
for (const check of await checks()) assert.equal(check.ok, true, `verification: ${check.check_name}`);
for (const check of await rows(db, verification075)) assert.equal(check.ok, true, `075 checks still pass after 076: ${check.check_name}`);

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
const call = (uid, sql, params = []) => asRole(db, "authenticated", uid, () => rows(db, sql, params));
const file = (ext) => `q/${randomUUID()}.${ext}`;
const upload = (uid, name) =>
  call(uid, "insert into storage.objects (bucket_id, name, owner_id, owner) values ('live-quiz-media', $1, $2, $3) returning name", [name, uid, uid]);
const quota = async (uid) => (await call(uid, "select * from public.live_quiz_media_quota()"))[0];

// Pictures and sounds share ONE limit (free 10).
const free = await addUser("free");
const names = [];
for (let n = 0; n < 6; n += 1) names.push((await upload(free, file("mp3")))[0].name);
for (let n = 0; n < 4; n += 1) names.push((await upload(free, file(n % 2 ? "jpg" : "webp")))[0].name);
assert.deepEqual(await quota(free), { used: 10, max: 10 }, "6 sounds + 4 pictures = 10 files");
await fails(upload(free, file("mp3")), /row-level security/i, "11th file (a sound) on the free plan");
await fails(upload(free, file("webp")), /row-level security/i, "11th file (a picture) on the free plan");
await call(free, "delete from storage.objects where bucket_id = 'live-quiz-media' and name = $1", [names[0]]);
await upload(free, file("mp3"));
assert.equal((await quota(free)).used, 10, "deleting a sound frees one place");

// Only our sound names.
const other = await addUser("other");
for (const bad of [`q/${randomUUID()}.wav`, `q/${randomUUID()}.m4a`, `q/${randomUUID()}.MP3`, "q/not-a-uuid.mp3", `${other}/${randomUUID()}.mp3`]) {
  await fails(upload(other, bad), /row-level security/i, `refused name ${bad}`);
}

// Question check: optional sound keys.
const ok = async (questions) => (await rows(db, "select public.live_quiz_questions_ok($1::jsonb) as ok", [JSON.stringify(questions)]))[0].ok;
const base = { text: "ได้ยินคำว่าอะไร?", choices: ["cat", "cap", "cut"], answer: 0, seconds: 20 };
assert.equal(await ok([base]), true, "a question without sounds stays valid");
assert.equal(await ok([{ ...base, img: file("webp"), imgs: [file("jpg"), null, null], cover: true }]), true, "075 pictures stay valid");
assert.equal(await ok([{ ...base, snd: file("mp3"), snds: [file("mp3"), null, file("mp3")], listen: true }]), true, "sounds + listen");
assert.equal(await ok([{ ...base, snds: [null, null, null] }]), true, "no choice sounds");
assert.equal(await ok([{ ...base, snd: file("mp3") }, { ...base, snd: file("mp3"), listen: true }]), true, "listen on some questions only");
assert.equal(await ok([{ ...base, listen: true }]), false, "listen needs a sound");
assert.equal(await ok([{ ...base, snd: file("mp3"), listen: false }]), false, "listen is only ever true");
assert.equal(await ok([{ ...base, snd: file("webp") }]), false, "a picture is not a sound");
assert.equal(await ok([{ ...base, img: file("mp3") }]), false, "a sound is not a picture");
assert.equal(await ok([{ ...base, snd: "https://example.com/a.mp3" }]), false, "outside link");
assert.equal(await ok([{ ...base, snd: 3 }]), false, "snd must be text");
assert.equal(await ok([{ ...base, snds: [file("mp3")] }]), false, "snds needs one entry per choice");
assert.equal(await ok([{ ...base, snds: [file("mp3"), "data:audio/mp3;base64,AA", null] }]), false, "bad choice sound");
assert.equal(await ok([{ ...base, snds: "x" }]), false, "snds must be a list");

// Saved sets use the same check.
const [set] = await call(free, "insert into public.live_quiz_sets (title, questions) values ('ฟังเสียง', $1::jsonb) returning id",
  [JSON.stringify([{ ...base, snd: names[1], snds: [names[2], null, null], listen: true }])]);
assert.ok(set.id, "set with sounds saved");
await fails(call(free, "insert into public.live_quiz_sets (title, questions) values ('x', $1::jsonb)", [JSON.stringify([{ ...base, listen: true }])]), /live_quiz_sets_questions_ok/, "listen without sound refused on save");

// Feature text renamed, limits unchanged.
const [feature] = await rows(db, "select name from public.features where id = 'live_quiz.media_max'");
assert.equal(feature.name, "สร้างเกมเอง: รูปและเสียงที่อัปโหลด");

// Rollback: back to 075; saved sets with sound keys stay valid (075 ignores them); re-apply works.
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name}`);
for (const check of await rows(db, verification075)) assert.equal(check.ok, true, `after rollback 075 still ok: ${check.check_name}`);
assert.equal(await ok([{ ...base, snd: file("mp3"), listen: true }]), true, "075 check ignores sound keys");
await fails(upload(other, file("mp3")), /row-level security/i, "after rollback sounds cannot be uploaded");
assert.equal((await rows(db, "select to_regprocedure('public.live_quiz_sound_path_ok(text)') is null as gone"))[0].gone, true);
await db.exec(m076);
for (const check of await checks()) assert.equal(check.ok, true, `re-applied: ${check.check_name}`);

console.log("live quiz sounds SQL (076): all checks passed");
