import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 092 (grouped teaching levels + tutor role) on the real chain in PGlite, on top of 091.
// Local only: it never talks to a remote database.
// same base as the 091 test: the chain up to 077 (078 needs pg_net), then 091
const db = await chainDb("077");
await db.exec(`alter table public.subscriptions drop constraint subscriptions_source_check;
  alter table public.subscriptions add constraint subscriptions_source_check
    check (source = any (array['legacy','upgrade_request','admin','renewal','trial']));`);
await db.exec(migrationSql("091"));
let passed = 0;
const check = (c, m) => { assert.ok(c, m); passed++; };
const rejects = async (promise, pattern, m) => { await assert.rejects(promise, pattern, m); passed++; };

async function member(name) {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${name}@example.test`]);
  return id;
}
const as = (id, sql, params = []) => asRole(db, "authenticated", id, () => db.query(sql, params));
const save = (id, levels, role = null) =>
  as(id, "select public.update_my_school_info(null, 'โรงเรียนทดสอบ', 'เลย', $1::text[], $2)", [levels, role]);
const levelsOf = async (id) => (await rows(db, "select teaching_levels l, job_role r from public.profiles where id = $1", [id]))[0];

// before 092: a member saved the old "อนุบาล" (and ป.1)
const old = await member("old");
const fresh = await member("fresh");
await save(old, ["อนุบาล", "ป.1"], "teacher");
await rejects(save(fresh, ["ปวช.1"]), /teaching_levels/, "before 092 ปวช.1 is refused");

await db.exec(migrationSql("092"));
const verify = await rows(db, readFileSync(new URL("../supabase/verification/092-verify.sql", import.meta.url), "utf8"));
check(verify.length === 5 && verify.every((r) => r.ok === true), `092-verify all true: ${JSON.stringify(verify)}`);

check(JSON.stringify((await levelsOf(old)).l.sort()) === JSON.stringify(["ป.1", "อนุบาล"]), "old อนุบาล kept as it was");
await save(old, ["อนุบาล", "ป.1", "ป.2"], "teacher");
check((await levelsOf(old)).l.includes("อนุบาล"), "old อนุบาล can be saved again");

await save(fresh, ["ปวช.1", "กศน.", "อนุบาล 2", "กวดวิชา/ติวเตอร์"], "tutor");
const f = await levelsOf(fresh);
check(f.l.length === 4 && f.l.includes("ปวช.1") && f.l.includes("กศน.") && f.r === "tutor", "new levels + tutor saved");

const every = ['อนุบาล 1','อนุบาล 2','อนุบาล 3','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6','ม.1','ม.2','ม.3','ม.4','ม.5','ม.6','ปวช.1','ปวช.2','ปวช.3','ปวส.1','ปวส.2','กศน.','การศึกษาพิเศษ','อุดมศึกษา','กวดวิชา/ติวเตอร์','อนุบาล'];
await save(fresh, every, "tutor");
check((await levelsOf(fresh)).l.length === 25, "all 25 choices fit");

await rejects(save(fresh, ["ป.9"]), /teaching_levels/, "unknown level refused");
await rejects(save(fresh, ["ปวช.4"]), /teaching_levels/, "ปวช.4 refused");
await rejects(save(fresh, ["อนุบาล 4"]), /teaching_levels/, "อนุบาล 4 refused");
await rejects(save(fresh, ["ป.1"], "boss"), /job_role/, "unknown role refused");
await rejects(as(fresh, "update public.profiles set teaching_levels = array['ป.1'] where id = auth.uid()"), /permission denied/, "members still cannot write the column directly");

// rollback: new choices removed, tutor -> other, old values kept
await save(fresh, ["ปวช.1", "ป.3"], "tutor");
const onlyNew = await member("onlynew");
await save(onlyNew, ["กศน."], "tutor");
await db.exec(rollbackSql("092"));
check(JSON.stringify((await levelsOf(fresh)).l) === JSON.stringify(["ป.3"]) && (await levelsOf(fresh)).r === "other", "rollback keeps ป.3, drops ปวช.1, tutor -> other");
check((await levelsOf(onlyNew)).l === null, "rollback: only-new levels become empty");
check((await levelsOf(old)).l.includes("อนุบาล"), "rollback keeps old อนุบาล");
await rejects(save(fresh, ["ปวช.1"]), /teaching_levels/, "after rollback ปวช.1 is refused again");

// and apply again on top
await db.exec(migrationSql("092"));
await save(fresh, ["ปวส.2"], "tutor");
check((await levelsOf(fresh)).r === "tutor", "re-apply after rollback works");

console.log(`092 teaching levels: ${passed}/${passed} checks passed`);
