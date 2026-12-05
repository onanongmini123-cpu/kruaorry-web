import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 083 (language of each "เกมจากเพื่อนครู" set) on the REAL migration chain in PGlite. Local only.
// Owner decision 5 Dec 2026: the English library (/en/games) lists English sets only.
const m083 = migrationSql("083");
const rollback = rollbackSql("083");
const verification = readFileSync(new URL("../supabase/verification/083-verify.sql", import.meta.url), "utf8");

// 078–080 (LINE alerts, Founder cap) touch no library object, and 078 needs pg_net, which PGlite
// does not have: the chain stops at 077, the last migration that shaped the library.
const db = await chainDb("077");
const checks = async () => rows(db, verification);
const okOf = async () => Object.fromEntries((await checks()).map((check) => [check.check_name, check.ok]));

for (const check of await checks()) assert.equal(check.ok, false, `before 083: ${check.check_name} is false, not an error`);

// The 6-argument function that 083 replaces is the one in production (md5 of its body read
// on 2026-12-05), so the rollback puts back exactly what was there.
const PRODUCTION_LIST_MD5 = "79da257a5359d7a3b31466768c724541";
const listMd5 = async (signature) => (await rows(db, "select md5(prosrc) as md5 from pg_proc where oid = to_regprocedure($1)", [signature]))[0]?.md5;
assert.equal(await listMd5("public.live_quiz_library_list(text,text,text,text,integer,integer)"), PRODUCTION_LIST_MD5, "chain list function = production");

// --- data written before 083, as in production ---------------------------------------------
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
const as = (uid, fn) => asRole(db, "authenticated", uid, fn);
const call = (uid, sql, params = []) => as(uid, () => rows(db, sql, params));
const anon = (sql, params = []) => asRole(db, "anon", null, () => rows(db, sql, params));
const q = (text, choices, answer, pic) => ({ text, choices, answer, seconds: 20, ...(pic ? { pic } : {}) });

const teacher = await addUser("teacher");
const staff = await addUser("staff", "admin");

async function publish(title, questions, subject = "english", grade = "p1") {
  const [set] = await call(teacher, "insert into public.live_quiz_sets (title, questions) values ($1, $2::jsonb) returning id", [title, JSON.stringify(questions)]);
  const [{ code }] = await call(teacher, "select public.live_quiz_library_submit($1, $2, $3, 'KruAorry') as code", [set.id, subject, grade]);
  await call(staff, "select public.live_quiz_library_review($1, true, null, null)", [set.id]);
  return { id: set.id, code };
}

const thaiSet = await publish("สัตว์น่ารัก (Animals)", [q("ตัวนี้ภาษาอังกฤษเรียกว่าอะไร?", ["dog", "cat"], 0, "🐶"), q("ข้อสอง", ["fish", "bird"], 1)]);
const englishSet = await publish("Cute Animals", [q("What animal is this?", ["dog", "cat"], 0, "🐶"), q("What animal is this?", ["fish", "bird"], 1, "🐦")]);
const thaiAnswer = await publish("Colours", [q("What colour is this?", ["แดง", "red"], 1, "🔴"), q("Pick one", ["blue", "green"], 0)], "art", "p2");
const mathSet = await publish("Addition to 20", [q("5 + 3 = ?", ["8", "7"], 0), q("10 + 10 = ?", ["20", "15"], 0)], "math", "p1");
const [pendingSet] = await call(teacher, "insert into public.live_quiz_sets (title, questions) values ('Waiting', $1::jsonb) returning id", [JSON.stringify([q("Hello?", ["hi", "bye"], 0), q("Yes?", ["yes", "no"], 0)])]);
await call(teacher, "select public.live_quiz_library_submit($1, 'english', 'p1', null)", [pendingSet.id]);

// --- apply (twice: it must be safe to run again) ---------------------------------------------
for (let run = 0; run < 2; run += 1) await db.exec(m083);
for (const check of await checks()) assert.equal(check.ok, true, `verification: ${check.check_name}`);

const langOf = async (setId) => (await rows(db, "select lang from public.live_quiz_library where set_id = $1", [setId]))[0].lang;
assert.equal(await langOf(thaiSet.id), "th", "a Thai name or question makes the set Thai");
assert.equal(await langOf(englishSet.id), "en", "an English set is en");
assert.equal(await langOf(thaiAnswer.id), "th", "a Thai answer alone makes the set Thai");
assert.equal(await langOf(mathSet.id), "en", "numbers only count as English");
assert.equal(await langOf(pendingSet.id), null, "a set never published has no language");

// --- the list: same result without p_lang, filtered with it ---------------------------------
const list = (args = {}) => anon(
  "select code, title from public.live_quiz_library_list(p_query => $1, p_subject => $2, p_grade => $3, p_sort => $4, p_limit => $5, p_offset => $6, p_lang => $7)",
  [args.query ?? null, args.subject ?? null, args.grade ?? null, args.sort ?? "new", args.limit ?? 24, args.offset ?? 0, args.lang ?? null],
);
const codes = (result) => result.map((row) => row.code).sort();
const allCodes = [thaiSet.code, englishSet.code, thaiAnswer.code, mathSet.code].sort();
assert.deepEqual(codes(await list()), allCodes, "no p_lang: every published set, as before");
assert.deepEqual(codes(await list({ lang: "en" })), [englishSet.code, mathSet.code].sort(), "p_lang en: English sets only");
assert.deepEqual(codes(await list({ lang: "th" })), [thaiSet.code, thaiAnswer.code].sort(), "p_lang th: Thai sets only");
assert.deepEqual(await list({ lang: "fr" }), [], "an unknown language finds nothing");
assert.deepEqual(codes(await list({ lang: "en", subject: "english" })), [englishSet.code], "p_lang works with the other filters");
assert.equal(Number((await anon("select total from public.live_quiz_library_list(p_lang => 'en')"))[0].total), 2, "the total counts the filtered sets");

// Calls written for 071 still work: named arguments without p_lang (as the site sends them),
// and six positional arguments.
assert.deepEqual(codes(await anon("select code from public.live_quiz_library_list(p_sort => 'new', p_limit => 12)")), allCodes, "old named call");
assert.deepEqual(codes(await anon("select code from public.live_quiz_library_list(null, null, null, 'new', 24, 0)")), allCodes, "old positional call");
assert.deepEqual(codes(await call(teacher, "select code from public.live_quiz_library_list(p_lang => 'en')")), [englishSet.code, mathSet.code].sort(), "members may call it too");

// The function body is 071's plus the one filter line.
const [{ body }] = await rows(db, "select prosrc as body from pg_proc where oid = to_regprocedure('public.live_quiz_library_list(text,text,text,text,integer,integer,text)')");
const [{ old }] = await rows(db, "select $1::text as old", [readFileSync(new URL("../supabase/migrations/20261021090000_071_live_quiz_library.sql", import.meta.url), "utf8")]);
assert.ok(body.includes("and (p_lang is null or l.lang = p_lang)"), "the new filter is there");
const without = body.replace("      and (p_lang is null or l.lang = p_lang)\n", "");
assert.ok(old.includes(without), "apart from the filter, the body is 071's word for word");

// --- the language follows an approved update ---------------------------------------------
await call(teacher, "update public.live_quiz_sets set questions = $2::jsonb where id = $1", [englishSet.id, JSON.stringify([q("ตัวนี้คืออะไร", ["dog", "cat"], 0), q("What?", ["a", "b"], 0)])]);
await call(teacher, "select public.live_quiz_library_submit($1, 'english', 'p1', 'KruAorry')", [englishSet.id]);
assert.equal(await langOf(englishSet.id), "en", "a pending update does not change the published language");
await call(staff, "select public.live_quiz_library_review($1, true, null, null)", [englishSet.id]);
assert.equal(await langOf(englishSet.id), "th", "once approved, the new Thai question makes it Thai");

// Nobody can write the column.
let refused;
try { await db.exec("update public.live_quiz_library set lang = 'en'"); } catch (error) { refused = error; }
assert.match(String(refused?.message ?? refused), /generated column|can only be updated to DEFAULT|cannot be updated/i, "lang cannot be written by hand");

// --- rollback, then apply again ---------------------------------------------------------
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name} is false`);
assert.equal(await listMd5("public.live_quiz_library_list(text,text,text,text,integer,integer)"), PRODUCTION_LIST_MD5, "rollback puts back the production function");
assert.deepEqual(codes(await anon("select code from public.live_quiz_library_list(p_sort => 'new')")), allCodes, "the old function lists every set again");
const [acl] = await rows(db, "select has_function_privilege('anon', to_regprocedure('public.live_quiz_library_list(text,text,text,text,integer,integer)'), 'EXECUTE') as anon_ok");
assert.equal(acl.anon_ok, true, "anon may call it again after the rollback");

await db.exec(m083);
const after = await okOf();
assert.ok(Object.values(after).every(Boolean), "083 applies again after its rollback");

console.log("083 live quiz library language: all checks passed");
