import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";
import { readSchools, upsertSql } from "./import-schools.ts";

// 091 (member school info + schools list + owner report) on the real chain in PGlite. Local only:
// it never talks to a remote database. The schools below are test rows, not a real school list.
const db = await chainDb("077");
// the trial source (083) is what the owner report tells apart from paid
await db.exec(`alter table public.subscriptions drop constraint subscriptions_source_check;
  alter table public.subscriptions add constraint subscriptions_source_check
    check (source = any (array['legacy','upgrade_request','admin','renewal','trial']));`);
await db.exec(migrationSql("091"));
let passed = 0;
const check = (c, m) => { assert.ok(c, m); passed++; };
const denied = async (promise, message) => { await assert.rejects(promise, /permission denied|42501|owner|Sign in/, message); passed++; };

async function member(name) {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${name}@example.test`]);
  // the signup trigger made the profile
  check((await rows(db, "select count(*)::int c from public.profiles where id = $1", [id]))[0].c === 1, `${name} has a profile`);
  return id;
}
// the 016 guard pins role changes made without an owner session, so test setup skips triggers
const setRole = async (id, role) => {
  await db.exec("set session_replication_role = replica");
  try { await db.query("update public.profiles set role = $2 where id = $1", [id, role]); }
  finally { await db.exec("set session_replication_role = origin"); }
  check((await rows(db, "select role from public.profiles where id = $1", [id]))[0].role === role, `role ${role} set`);
};
const as = (id, sql, params = []) => asRole(db, "authenticated", id, () => db.query(sql, params));
const info = async (id) => (await as(id, "select public.my_school_info() as i")).rows[0].i;

const a = await member("a");
const b = await member("b");
const c = await member("c");

// the reference list (test rows)
const [s1, s2] = (await rows(db, `insert into public.schools (obec_code, name, province, district_office, amphoe) values
  ('1042000001', 'โรงเรียนทดสอบหนึ่ง', 'เลย', 'สพป.ทดสอบ เขต 1', 'อำเภอทดสอบ'),
  ('1042000002', 'โรงเรียนทดสอบสอง', 'ขอนแก่น', 'สพป.ทดสอบ เขต 2', 'อำเภอทดสอบสอง') returning id`)).map((r) => r.id);

// schools: everyone reads, nobody but the owner's SQL writes
check((await asRole(db, "anon", null, () => db.query("select count(*)::int c from public.schools where name ilike '%ทดสอบ%'"))).rows[0].c === 2, "anon can search schools");
check((await as(a, "select count(*)::int c from public.schools")).rows[0].c === 2, "member can read schools");
await denied(as(a, "insert into public.schools (name, province) values ('x x', 'เลย')"), "member cannot add a school");
await denied(as(a, `update public.schools set name = 'แก้' where id = '${s1}'`), "member cannot rename a school");
await denied(as(a, `delete from public.schools where id = '${s1}'`), "member cannot delete a school");
await denied(asRole(db, "anon", null, () => db.query("insert into public.schools (name, province) values ('x x', 'เลย')")), "anon cannot add a school");
check((await rows(db, "select count(*)::int c from pg_indexes where indexname = 'schools_name_trgm_idx'"))[0].c === 1, "trigram index on school names");

// before anything: empty, no activity, not signed in -> null
const first = await info(a);
check(first.updated_at === null && first.school_id === null && first.has_activity === false, "fresh member: nothing filled, no activity yet");
await denied(asRole(db, "anon", null, () => db.query("select public.my_school_info() as i")), "anon cannot read school info");
await denied(asRole(db, "anon", null, () => db.query("select public.update_my_school_info(null, 'x', 'y', null, null)")), "anon cannot save");

// activity comes from what already exists (a saved resource)
const resource = (await rows(db, "select id from public.resources limit 1"))[0]?.id
  ?? (await rows(db, "insert into public.resources (title, slug) values ('R', 'r-091') returning id"))[0].id;
await db.query("insert into public.saved_resources (user_id, resource_id) values ($1, $2)", [a, resource]);
check((await info(a)).has_activity === true, "a saved resource counts as having used the site");
check((await info(b)).has_activity === false, "another member's activity does not count");

// save from the list: province comes from the school
await as(a, "select public.update_my_school_info($1, 'ignored', 'ignored', array['ป.4','ป.3','ป.3'], 'teacher')", [s1]);
const saved = await info(a);
check(saved.school_name === "โรงเรียนทดสอบหนึ่ง" && saved.province === "เลย" && saved.school_name_custom === null, "saved a listed school");
check(JSON.stringify(saved.teaching_levels) === JSON.stringify(["ป.3", "ป.4"]), "levels de-duplicated and sorted");
check(saved.job_role === "teacher" && saved.updated_at !== null && saved.dismissed_at === null, "role and time saved");

// custom school + province
await as(b, "select public.update_my_school_info(null, '  โรงเรียนที่ไม่มีในรายชื่อ ', 'ขอนแก่น', null, null)");
const custom = await info(b);
check(custom.school_id === null && custom.school_name_custom === "โรงเรียนที่ไม่มีในรายชื่อ" && custom.province === "ขอนแก่น", "saved a typed school");
await assert.rejects(as(b, "select public.update_my_school_info(null, 'ชื่อ', null, null, null)"), /province/); passed++;
await assert.rejects(as(b, "select public.update_my_school_info(null, null, null, null, null)"), /Choose a school/); passed++;
await assert.rejects(as(b, `select public.update_my_school_info('${randomUUID()}', null, null, null, null)`), /Unknown school/); passed++;
await assert.rejects(as(b, "select public.update_my_school_info(null, 'ชื่อ', 'เลย', array['ป.9'], null)"), /teaching_levels/); passed++;
await assert.rejects(as(b, "select public.update_my_school_info(null, 'ชื่อ', 'เลย', null, 'boss')"), /job_role/); passed++;

// RLS: A cannot read or change B
const seen = await as(a, `select school_name_custom from public.profiles where id = '${b}'`);
check(seen.rows.length === 0, "member A cannot read member B's school");
await denied(as(a, `update public.profiles set school_name_custom = 'แฮก', province = 'เลย' where id = '${b}'`), "member A cannot write B's school columns");
await denied(as(a, `update public.profiles set school_id = '${s2}' where id = '${a}'`), "school columns are not directly writable, even on your own row");
check((await info(b)).school_name_custom === "โรงเรียนที่ไม่มีในรายชื่อ", "B unchanged");

// dismiss and clear
await as(c, "select public.dismiss_my_school_prompt()");
check((await info(c)).dismissed_at !== null, "later: time remembered");
await as(c, "select public.update_my_school_info($1, null, null, null, null)", [s2]);
check((await info(c)).dismissed_at === null, "saving clears 'later'");
await as(c, "select public.clear_my_school_info()");
const cleared = await info(c);
check(cleared.school_id === null && cleared.updated_at === null && cleared.province === null && cleared.dismissed_at !== null, "clear removes everything and pauses the prompt");

// owner report: members only see permission denied
await denied(as(a, "select public.owner_member_schools()"), "a member cannot read the owner report");
await setRole(c, 'admin');
await denied(as(c, "select public.owner_member_schools()"), "an admin (not owner) cannot read the owner report");
await setRole(c, 'member');

// a: paid · b: trial · c: same school as a, free
await as(c, "select public.update_my_school_info($1, null, null, array['ม.1'], null)", [s1]);
await db.query(`insert into public.subscriptions (user_id, plan_id, status, source, billing_interval, current_period_start, current_period_end)
  values ($1, 'teacher', 'active', 'admin', 'year', now() - interval '1 day', now() + interval '300 days'),
         ($2, 'teacher', 'active', 'trial', 'none', now() - interval '1 day', now() + interval '6 days')`, [a, b]);
const owner = await member("owner");
await setRole(owner, 'owner');
const report = (await as(owner, "select public.owner_member_schools() as r")).rows[0].r;
const top = report.items[0];
check(report.items.length === 2 && report.members_with_school === 3, "two schools, three members with a school");
check(top.name === "โรงเรียนทดสอบหนึ่ง" && top.members === 2 && top.paid === 1 && top.trial === 0 && top.district_office === "สพป.ทดสอบ เขต 1", "listed school: 2 members, 1 paid");
const typed = report.items[1];
check(typed.custom === true && typed.members === 1 && typed.trial === 1 && typed.paid === 0 && typed.province === "ขอนแก่น", "typed school: 1 member on trial");
check(!JSON.stringify(report).includes("@example.test") && !/email|full_name/.test(JSON.stringify(report)), "report has no email or member name");
// an expired subscription does not count
await db.query("update public.subscriptions set current_period_end = now() - interval '1 day' where user_id = $1", [a]);
check((await as(owner, "select public.owner_member_schools() as r")).rows[0].r.items[0].paid === 0, "expired plan is not paid");

// deleting a school keeps the member, just unlinks
await db.query("delete from public.schools where id = $1", [s2]);
check((await rows(db, "select count(*)::int c from public.profiles where school_id is not null"))[0].c === 2, "deleting a school unlinks members (on delete set null)");

// the SQL written by scripts/import-schools.ts runs on this schema, and running it again updates in place
const imported = readSchools("รหัสโรงเรียน,ชื่อโรงเรียน,อำเภอ,จังหวัด,สังกัด\n9900000001,โรงเรียนนำเข้า 'ทดสอบ',อำเภอเมือง,จังหวัดเลย,สพป.เลย เขต 1\n");
await db.exec(upsertSql(imported.rows));
await db.exec(upsertSql([{ ...imported.rows[0], name: "โรงเรียนนำเข้าทดสอบ (แก้ชื่อ)", amphoe: null }]));
const importedRow = (await rows(db, "select name, province, amphoe, district_office from public.schools where obec_code = '9900000001'"))[0];
check(importedRow.name === "โรงเรียนนำเข้าทดสอบ (แก้ชื่อ)" && importedRow.province === "เลย" && importedRow.amphoe === "เมือง" && importedRow.district_office === "สพป.เลย เขต 1", "import upsert updates in place and keeps known amphoe");

// rollback, then apply again on top
await db.exec(rollbackSql("091"));
check((await rows(db, "select to_regclass('public.schools') is null as gone"))[0].gone, "rollback drops schools");
check((await rows(db, "select count(*)::int c from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name like 'school%'"))[0].c === 0, "rollback drops the profile columns");
check((await rows(db, "select count(*)::int c from public.profiles"))[0].c === 4, "rollback keeps every member");
await db.exec(migrationSql("091"));
await db.exec(migrationSql("091"));
check(true, "apply twice is fine");
console.log(`091 member school info: ${passed}/${passed} checks passed`);
