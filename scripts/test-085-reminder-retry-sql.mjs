// Local check of migration 085 (membership reminder retry) in PGlite. Never touches a remote database.
//
//   node scripts/test-085-reminder-retry-sql.mjs
//
// 081 also schedules pg_cron, which PGlite does not have, so this builds the 081 table alone
// (same DDL) on a stub subscriptions table, then applies the real 085 file, its rollback and
// its read-only verification. Real concurrency (two connections) is checked separately against a
// local PostgreSQL server: see the PR description.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261206090000_085_membership_reminder_retry.sql");
const rollback = read("supabase/rollbacks/20261206090000_085_membership_reminder_retry.rollback.sql");
const verification = read("supabase/verification/085-verify.sql");

const SETUP = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create table public.subscriptions (id uuid primary key);
  -- 081 table, same DDL
  create table public.membership_reminders_sent (
    subscription_id uuid not null references public.subscriptions(id) on delete cascade,
    threshold_days smallint not null check (threshold_days between 1 and 30),
    period_end timestamptz not null,
    sent_at timestamptz not null default now(),
    via_line boolean not null default false,
    via_email boolean not null default false,
    primary key (subscription_id, threshold_days, period_end)
  );
  alter table public.membership_reminders_sent enable row level security;
  revoke all on table public.membership_reminders_sent from anon, authenticated;
  grant all on table public.membership_reminders_sent to service_role;
  insert into public.subscriptions values
    ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002'),
    ('00000000-0000-0000-0000-000000000003'), ('00000000-0000-0000-0000-000000000004');
  -- rows written by 081 before 085: one delivered by LINE, one where both channels failed
  insert into public.membership_reminders_sent (subscription_id, threshold_days, period_end, via_line, via_email) values
    ('00000000-0000-0000-0000-000000000003', 1, '2026-12-20T00:00:00Z', true, false),
    ('00000000-0000-0000-0000-000000000004', 1, '2026-12-20T00:00:00Z', false, false);
`;

let passed = 0;
async function check(name, run) {
  await run();
  passed += 1;
  console.log(`PASS  ${name}`);
}

const db = new PGlite();
await db.exec(SETUP);
const verify = async () => (await db.query(verification)).rows;

await check("verification says not applied before 085", async () => {
  const rows = await verify();
  assert.equal(rows.find((r) => r.check_name.startsWith("columns")).ok, false);
  assert.equal(rows.find((r) => r.check_name === "three RPCs exist").ok, false);
});

await db.exec(migration);

await check("verification all ok after 085", async () => {
  for (const row of await verify()) assert.equal(row.ok, true, row.check_name);
});

await check("085 is safe to re-run", async () => {
  await db.exec(migration);
  for (const row of await verify()) assert.equal(row.ok, true, row.check_name);
});

const K1 = ["00000000-0000-0000-0000-000000000001", 1, "2026-12-10T00:00:00Z"];
const claim = async (key, lease = 300, max = 3) =>
  (await db.query("select * from public.claim_membership_reminder($1, $2::smallint, $3, $4, $5)", [...key, lease, max])).rows;
const mark = (key, channel) => db.query("select public.mark_membership_reminder_sent($1, $2::smallint, $3, $4)", [...key, channel]);
const finish = (key, completed, error = null) =>
  db.query("select public.finish_membership_reminder($1, $2::smallint, $3, $4, $5)", [...key, completed, error]);
const row = async (key) => (await db.query(
  "select * from public.membership_reminders_sent where subscription_id = $1 and threshold_days = $2::smallint and period_end = $3", key)).rows[0];

await check("first claim takes the lease (attempt 1, nothing sent yet)", async () => {
  const r = await claim(K1);
  assert.equal(r.length, 1);
  assert.equal(r[0].attempts, 1);
  assert.equal(r[0].line_sent_at, null);
  assert.equal(r[0].email_sent_at, null);
});

await check("a second run while the lease is held gets nothing (no double send)", async () => {
  assert.equal((await claim(K1)).length, 0);
});

await check("partial success: LINE marked, email failed → row stays open, lease released", async () => {
  await mark(K1, "line");
  await finish(K1, false, "email_failed");
  const r = await row(K1);
  assert.ok(r.line_sent_at);
  assert.equal(r.via_line, true);
  assert.equal(r.email_sent_at, null);
  assert.equal(r.completed_at, null);
  assert.equal(r.claimed_until, null);
  assert.equal(r.last_error, "email_failed");
});

await check("retry run sees LINE already sent, so only email is pending", async () => {
  const r = await claim(K1);
  assert.equal(r.length, 1);
  assert.equal(r[0].attempts, 2);
  assert.ok(r[0].line_sent_at);
  assert.equal(r[0].email_sent_at, null);
});

await check("marking twice keeps the first time", async () => {
  const before = (await row(K1)).line_sent_at;
  await mark(K1, "line");
  assert.equal((await row(K1)).line_sent_at.getTime(), before.getTime());
});

await check("after completion no run can claim again", async () => {
  await mark(K1, "email");
  await finish(K1, true);
  const r = await row(K1);
  assert.ok(r.completed_at);
  assert.equal(r.last_error, null);
  assert.equal((await claim(K1)).length, 0);
});

const K2 = ["00000000-0000-0000-0000-000000000002", 3, "2026-12-11T00:00:00Z"];
await check("attempts are capped (3 failures → no 4th try)", async () => {
  for (let i = 1; i <= 3; i += 1) {
    const r = await claim(K2);
    assert.equal(r.length, 1, `attempt ${i}`);
    await finish(K2, false, "line_failed");
  }
  assert.equal((await claim(K2)).length, 0);
});

const K2b = ["00000000-0000-0000-0000-000000000002", 1, "2026-12-11T00:00:00Z"];
await check("a stale lease (crashed run) expires and can be taken again", async () => {
  assert.equal((await claim(K2b)).length, 1);
  await db.query("update public.membership_reminders_sent set claimed_until = now() - interval '1 second' where threshold_days = 1 and subscription_id = $1", [K2b[0]]);
  const r = await claim(K2b);
  assert.equal(r.length, 1);
  assert.equal(r[0].attempts, 2);
});

await check("old 081 rows: delivered row is complete, fully failed row can be retried", async () => {
  const delivered = ["00000000-0000-0000-0000-000000000003", 1, "2026-12-20T00:00:00Z"];
  const failed = ["00000000-0000-0000-0000-000000000004", 1, "2026-12-20T00:00:00Z"];
  const d = await row(delivered);
  assert.ok(d.completed_at);
  assert.ok(d.line_sent_at);
  assert.equal((await claim(delivered)).length, 0);
  const f = await claim(failed);
  assert.equal(f.length, 1);
  assert.equal(f[0].attempts, 2);
});

await check("invalid input is refused", async () => {
  await assert.rejects(claim(K1, 5));
  await assert.rejects(mark(K1, "sms"));
});

await check("browser roles cannot call the RPCs", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(claim(["00000000-0000-0000-0000-000000000001", 7, "2026-12-30T00:00:00Z"]), /permission denied/);
    await db.exec("reset role");
  }
});

await check("rollback restores 081 shape and keeps every row", async () => {
  const before = (await db.query("select count(*)::int n from public.membership_reminders_sent")).rows[0].n;
  await db.exec(rollback);
  const after = (await db.query("select count(*)::int n from public.membership_reminders_sent")).rows[0].n;
  assert.equal(after, before);
  const rows = await verify();
  assert.equal(rows.find((r) => r.check_name.startsWith("columns")).ok, false);
  assert.equal(rows.find((r) => r.check_name === "three RPCs exist").ok, false);
  const cols = (await db.query("select string_agg(column_name, ',' order by ordinal_position) c from information_schema.columns where table_name = 'membership_reminders_sent'")).rows[0].c;
  assert.equal(cols, "subscription_id,threshold_days,period_end,sent_at,via_line,via_email");
});

await db.close();
console.log(`\n${passed} checks passed`);
