import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 093 (web slips) on the real chain in PGlite. Local only: it never talks to a remote database.
// base: chain up to 077 + a pg_net stand-in + 089's alert function (078 itself needs pg_net)
const db = await chainDb("077");
await db.exec(`alter table public.subscriptions drop constraint subscriptions_source_check;
  alter table public.subscriptions add constraint subscriptions_source_check
    check (source = any (array['legacy','upgrade_request','admin','renewal','trial']));
  create schema net; create table net.calls (id serial, url text, body jsonb);
  create function net.http_post(url text, body jsonb default null, headers jsonb default null, timeout_milliseconds int default null)
    returns bigint language sql as $$ insert into net.calls (url, body) values (url, body) returning id $$;
  create table public.app_runtime_config (key text primary key check (key ~ '^[a-z_]{3,40}$'), value text not null, updated_at timestamptz not null default now());
  insert into public.app_runtime_config values ('functions_base_url', 'https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1');`);
await db.exec(readFileSync(new URL("../supabase/migrations/20261210062008_089_line_alert_url_from_config.sql", import.meta.url), "utf8"));
await db.exec(migrationSql("093"));
const verifyFile = readFileSync(new URL("../supabase/verification/093-verify.sql", import.meta.url), "utf8");
let passed = 0;
const check = (c, m) => { assert.ok(c, m); passed++; };
const rejects = async (promise, pattern, m) => { await assert.rejects(promise, pattern, m); passed++; };

const verify = await rows(db, verifyFile);
check(verify.length === 6 && verify.every((r) => r.ok === true), `093-verify all true: ${JSON.stringify(verify)}`);

async function member(name, role = "member") {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${name}@example.test`]);
  if (role !== "member") {
    await db.exec("alter table public.profiles disable trigger trg_prevent_self_privilege_escalation");
    await db.query("update public.profiles set role = $2 where id = $1", [id, role]);
    await db.exec("alter table public.profiles enable trigger trg_prevent_self_privilege_escalation");
  }
  return id;
}
const as = (id, sql, params = []) => asRole(db, "authenticated", id, () => db.query(sql, params));
const request = async (userId, planId = "plus", amount = 599, status = "pending") =>
  (await rows(db, "insert into public.upgrade_requests (user_id, plan_id, status, quoted_amount_thb) values ($1, $2, $3, $4) returning id", [userId, planId, status, amount]))[0].id;
const putFile = (userId, requestId, bucket = "membership-slips") => {
  const name = `${userId}/${requestId}/${randomUUID()}.jpg`;
  return db.query("insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3)", [bucket, name, userId]).then(() => name);
};
const submit = (userId, requestId, path) => as(userId, "select * from public.submit_membership_web_slip($1, $2)", [requestId, path]);

const a = await member("a");
const b = await member("b");
const admin = await member("admin", "admin");
const reqA = await request(a);
const reqB = await request(b);
await db.exec("delete from net.calls");

// storage policy: a member can only insert into own folder for own pending request
const ins = (id, name, bucket = "membership-slips") => as(id, "insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]);
await ins(a, `${a}/${reqA}/${randomUUID()}.jpg`);
check(true, "member inserts into own folder for own pending request");
await rejects(ins(a, `${a}/${reqB}/${randomUUID()}.jpg`), /row-level security/, "cannot upload into someone else's request");
await rejects(ins(a, `${b}/${reqB}/${randomUUID()}.jpg`), /row-level security/, "cannot upload into someone else's folder");
await rejects(ins(a, `${a}/${reqA}/${randomUUID()}.png`), /row-level security/, "only .jpg object names");
await rejects(ins(a, `${a}/${reqA}/x.jpg`), /row-level security/, "object name must end in a uuid");
await rejects(ins(a, `${a}/${randomUUID()}/${randomUUID()}.jpg`), /row-level security/, "unknown request id refused");
const closed = await request(a, "plus", 599, "declined");
await rejects(ins(a, `${a}/${closed}/${randomUUID()}.jpg`), /row-level security/, "closed request refused");
await rejects(ins(a, `${a}/${reqA}/${randomUUID()}.jpg`, "resource-files"), /row-level security|violates/, "other buckets are not opened by this policy");

// members cannot read / update / delete slips; admin can read
const path1 = await putFile(a, reqA);
check((await as(a, "select count(*)::int n from storage.objects where bucket_id = 'membership-slips'")).rows[0].n === 0, "member cannot read slip objects (even own)");
check((await as(a, "delete from storage.objects where bucket_id = 'membership-slips' returning id")).rows.length === 0, "member cannot delete slip objects");
check((await as(a, "update storage.objects set name = name || 'x' where bucket_id = 'membership-slips' returning id")).rows.length === 0, "member cannot update slip objects");
check((await as(admin, "select count(*)::int n from storage.objects where bucket_id = 'membership-slips'")).rows[0].n >= 1, "admin can read slip objects");
check((await as(b, "select count(*)::int n from storage.objects where bucket_id = 'membership-slips'")).rows[0].n === 0, "other member cannot read slips");

// table closed to browsers
await rejects(as(a, "select * from public.membership_web_slips"), /permission denied/, "table not readable by members");
await rejects(as(a, "insert into public.membership_web_slips (request_id, user_id, path, plan_id, attempt_no) values ($1, $2, 'x', 'plus', 1)", [reqA, a]), /permission denied/, "table not writable by members");

// submit rules
await rejects(submit(a, reqB, await putFile(a, reqB)), /not found|path/i, "A cannot submit for B's request");
await rejects(submit(b, reqA, path1), /not found/i, "B cannot submit for A's request");
await rejects(submit(a, reqA, `${a}/${reqA}/${randomUUID()}.jpg`), /file not found/i, "path with no uploaded file refused");
await rejects(submit(a, reqA, `${b}/${reqA}/${randomUUID()}.jpg`), /Invalid slip path/, "path in the wrong folder refused");
await rejects(submit(a, reqA, `${a}/${reqA}/../x.jpg`), /Invalid slip path/, "path traversal refused");
await rejects(submit(a, closed, await putFile(a, closed)), /no longer pending/, "non-pending request refused");
await rejects(asRole(db, "anon", null, () => db.query("select * from public.submit_membership_web_slip($1, $2)", [reqA, path1])), /permission denied/, "anon cannot call");

const first = (await submit(a, reqA, path1)).rows[0];
check(Number(first.slip_attempt) === 1, "first submit is attempt 1");
await rejects(submit(a, reqA, path1), /unique|duplicate/, "same file cannot be submitted twice");
check((await submit(a, reqA, await putFile(a, reqA))).rows[0].slip_attempt === 2, "second submit is attempt 2");
check((await submit(a, reqA, await putFile(a, reqA))).rows[0].slip_attempt === 3, "third submit is attempt 3");
await rejects(submit(a, reqA, await putFile(a, reqA)), /Slip limit reached/, "4th submit refused");

// owner alert: only the first slip of an amount, event web_slip_uploaded, never payment_reported_at
const calls = await rows(db, "select url, body from net.calls order by id");
check(calls.length === 1 && calls[0].url.endsWith("/line-owner-alert") && calls[0].body.event === "web_slip_uploaded", "one LINE alert, for the first slip only");
const slipId = (await rows(db, "select id from public.membership_web_slips where request_id = $1 and attempt_no = 1", [reqA]))[0].id;
check(calls[0].body.id === slipId, "alert carries the slip id");
check((await rows(db, "select payment_reported_at from public.upgrade_requests where id = $1", [reqA]))[0].payment_reported_at === null, "payment_reported_at stays null");

// status RPC
let st = (await as(a, "select * from public.my_membership_web_slip_status($1)", [reqA])).rows[0];
check(st.attempts === 3 && st.last_uploaded_at, "member sees 3 attempts");
st = (await as(b, "select * from public.my_membership_web_slip_status($1)", [reqA])).rows[0];
check(!st || st.attempts === 0 || st.attempts === null, "other member sees nothing for A's request");

// admin RPC
await rejects(as(a, "select * from public.admin_membership_web_slips()"), /Admin access required/, "member cannot call the admin list");
const adm = (await as(admin, "select * from public.admin_membership_web_slips($1)", [[reqA, reqB]])).rows;
check(adm.length === 1 && adm[0].request_id === reqA && adm[0].attempts === 3 && adm[0].last_path.startsWith(`${a}/${reqA}/`), "admin list: A has 3 slips, B none");

// plan conversion: amount changes -> old slips no longer count, member can send again
await db.exec("delete from net.calls");
await db.query("update public.upgrade_requests set quoted_amount_thb = 899, plan_id = 'plus' where id = $1", [reqA]);
st = (await as(a, "select * from public.my_membership_web_slip_status($1)", [reqA])).rows[0];
check(st.attempts === 0 && st.last_uploaded_at === null, "after the amount changed the old slips do not count");
check((await as(admin, "select * from public.admin_membership_web_slips($1)", [[reqA]])).rows.length === 0, "admin list ignores slips for the old amount");
check((await submit(a, reqA, await putFile(a, reqA))).rows[0].slip_attempt === 1, "member can send again for the new amount");
check((await rows(db, "select count(*)::int n from net.calls"))[0].n === 1, "new amount alerts the owner again");

// cleanup candidates
await db.query("update public.upgrade_requests set status = 'approved', resolved_at = now() - interval '31 days' where id = $1", [reqA]);
const oldOrphan = await putFile(b, reqB);
await db.query("update storage.objects set created_at = now() - interval '25 hours' where name = $1", [oldOrphan]);
await putFile(b, reqB); // fresh orphan, must not be listed
await rejects(as(a, "select * from public.membership_slip_cleanup_candidates()"), /permission denied/, "members cannot list cleanup candidates");
const cand = await asRole(db, "service_role", null, () => db.query("select * from public.membership_slip_cleanup_candidates()"));
check(cand.rows.filter((r) => r.reason === "closed_30d").length === 4, "4 slips of the closed request are due");
check(cand.rows.filter((r) => r.reason === "orphan_24h").map((r) => r.path).join() === oldOrphan, "only the old orphan is due, fresh one is kept");
const del = await asRole(db, "service_role", null, () => db.query("select public.mark_membership_slips_deleted($1) n", [cand.rows.map((r) => r.path)]));
check(del.rows[0].n === 4, "4 rows marked deleted");
check((await rows(db, "select count(*)::int n from public.membership_web_slips where deleted_at is not null"))[0].n === 4, "deleted_at recorded");
check((await asRole(db, "service_role", null, () => db.query("select * from public.membership_slip_cleanup_candidates()"))).rows.filter((r) => r.reason === "closed_30d").length === 0, "marked slips are not listed again");

// rollback then apply again
await db.exec(rollbackSql("093"));
const gone = await rows(db, verifyFile);
check(gone.filter((r) => r.check_name !== "bucket_private_5mb").every((r) => r.ok === false), `after rollback verify is false (bucket stays while files exist): ${JSON.stringify(gone)}`);
check((await rows(db, "select count(*)::int n from storage.buckets where id = 'membership-slips'"))[0].n === 1, "rollback keeps the bucket while files exist");
await db.exec("delete from storage.objects where bucket_id = 'membership-slips'");
await db.exec(rollbackSql("093"));
check((await rows(db, "select count(*)::int n from storage.buckets where id = 'membership-slips'"))[0].n === 0, "rollback drops the empty bucket");
await db.exec(migrationSql("093"));
check((await rows(db, verifyFile)).every((r) => r.ok === true), "re-apply after rollback verifies");
console.log(`093 web slips: ${passed}/${passed} checks passed`);
