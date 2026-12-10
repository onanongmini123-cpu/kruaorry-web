import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 088 (resource use stats + 13-month visitor retention) on the real chain in PGlite. Local only.
const db = await chainDb("077");
await db.exec(migrationSql("088"));
let passed = 0;
const check = (c, m) => { assert.ok(c, m); passed++; };
const key = (n) => n.toString(16).padStart(64, "0");

const [r1, r2] = (await rows(db, "select id from public.resources order by created_at limit 2")).map((r) => r.id);
if (!r1 || !r2) {
  console.log("no seed resources in chain; inserting two");
}
const res = r1 && r2 ? [r1, r2] : [];
if (res.length < 2) {
  for (let i = 0; i < 2; i++) {
    const id = randomUUID();
    await db.query("insert into public.resources (id, title, slug) values ($1, $2, $3)", [id, `R${i}`, `r-${i}-${id.slice(0, 4)}`]);
    res.push(id);
  }
}
const rec = async (id, k) => (await rows(db, "select public.record_resource_use($1, $2) as ok", [id, k]))[0].ok;

check(await rec(res[0], key(1)) === true, "first use counted");
check(await rec(res[0], key(1)) === false, "same person same day same resource not counted twice");
check(await rec(res[0], key(2)) === true, "another person counted");
check(await rec(res[1], key(1)) === true, "same person other resource counted");
check(await rec(randomUUID(), key(3)) === false, "unknown resource ignored");
await assert.rejects(rec(res[0], "not-hex"), /invalid resource use/); passed++;

// browsers cannot record or read
for (const role of ["anon", "authenticated"]) {
  await assert.rejects(asRole(db, role, role === "anon" ? null : randomUUID(), () => db.query(`select public.record_resource_use('${res[0]}', '${key(9)}')`)), /permission denied/); passed++;
  await assert.rejects(asRole(db, role, role === "anon" ? null : randomUUID(), () => db.query("select * from public.resource_use_daily")), /permission denied/); passed++;
}
// a member who is not the owner cannot read the report
await assert.rejects(asRole(db, "authenticated", randomUUID(), () => db.query("select public.owner_resource_usage(30)")), /owner|permission/); passed++;

// owner report (is_owner stubbed true for this check)
await db.exec("create or replace function public.is_owner() returns boolean language sql stable as $$ select true $$");
const report = (await rows(db, "select public.owner_resource_usage(30) as r"))[0].r;
check(report.items.length === 2 && report.items[0].users === 2 && report.items[0].id === res[0], "top list ordered by people");
check((await rows(db, "select public.owner_resource_usage(0) as r"))[0].r.items.length === 2, "all-time works");
const summary = (await rows(db, "select public.owner_site_visit_summary(400) as s"))[0].s;
check(summary.days.length === 400, "visitor summary can return 400 days");

// prune keeps 400 days
await db.query("insert into public.site_visit_daily (visit_date, viewer_day_key) values (current_date - 300, $1), (current_date - 401, $2)", [key(5), key(6)]);
await db.query("insert into public.resource_use_daily (use_date, resource_id, viewer_day_key) values (current_date - 401, $1, $2)", [res[0], key(7)]);
await db.query("select public.prune_site_visits()");
const left = (await rows(db, "select count(*)::int c from public.site_visit_daily where visit_date < current_date - 200"))[0].c;
check(left === 1, "300-day-old visit kept, 401-day-old pruned");
check((await rows(db, "select count(*)::int c from public.resource_use_daily where use_date < current_date - 400"))[0].c === 0, "old resource use pruned");

// rollback
await db.exec(rollbackSql("088"));
check((await rows(db, "select to_regclass('public.resource_use_daily') is null as gone"))[0].gone, "rollback drops the table");
check((await rows(db, "select public.owner_site_visit_summary(400) as s"))[0].s.days.length === 90, "rollback restores the 90-day cap");
await db.exec(migrationSql("088"));
check(true, "re-apply ok");
console.log(`088 resource use stats: ${passed}/${passed} checks passed`);
