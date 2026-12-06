// Local check of migration 085 (membership reminder retry) in PGlite. Never touches a remote database.
//
//   npm run test:085-sql
//
// 081 also schedules pg_cron and uses pg_net, which PGlite does not have, so this builds the 081 table
// with its exact DDL plus small stand-ins for cron.job / cron.schedule / cron.unschedule / net.http_post
// that record what would run. The stand-in cron starts with the two jobs production has today (081, 084).
// Real concurrency (several connections) is checked separately against a local PostgreSQL server.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261206012913_085_membership_reminder_retry.sql");
const rollback = read("supabase/rollbacks/20261206012913_085_membership_reminder_retry.rollback.sql");
const migrationVerification = read("supabase/verification/085-verify.sql");
const configVerification = read("supabase/verification/085-verify-config.sql");

export const SETUP = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema cron; create schema net;
  create table cron.job (jobid serial primary key, jobname text unique, schedule text, command text);
  create function cron.schedule(p_name text, p_schedule text, p_command text) returns bigint language sql as $$
    insert into cron.job (jobname, schedule, command) values (p_name, p_schedule, p_command)
    on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
  create function cron.unschedule(p_name text) returns boolean language sql as $$
    with d as (delete from cron.job where jobname = p_name returning 1) select exists (select 1 from d) $$;
  create table net.calls (id serial, url text);
  create function net.http_post(url text, body jsonb default null, headers jsonb default null, timeout_milliseconds int default null)
    returns bigint language sql as $$ insert into net.calls (url) values (url) returning id $$;
  -- production cron jobs before 085 (081 and 084), production URL hard-coded
  select cron.schedule('membership-reminders-daily', '0 2 * * *',
    $c$select net.http_post(url := 'https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1/membership-reminders', body := '{}'::jsonb);$c$);
  select cron.schedule('owner-daily-summary', '0 14 * * *',
    $c$select net.http_post(url := 'https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1/owner-daily-summary', body := '{}'::jsonb);$c$);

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
  insert into public.subscriptions
    select ('00000000-0000-0000-0000-00000000000' || i)::uuid from generate_series(1, 9) i;
  -- rows written by the 081 sender before 085:
  insert into public.membership_reminders_sent (subscription_id, threshold_days, period_end, sent_at, via_line, via_email) values
    ('00000000-0000-0000-0000-000000000003', 1, '2026-12-20T00:00:00Z', now() - interval '2 hours', true, false),   -- delivered by LINE
    ('00000000-0000-0000-0000-000000000004', 1, '2026-12-20T00:00:00Z', now() - interval '2 hours', false, false),  -- both channels failed
    ('00000000-0000-0000-0000-000000000005', 1, '2026-12-20T00:00:00Z', now() - interval '1 minute', false, false); -- 081 run still in flight
`;

let passed = 0;
async function check(name, run) {
  await run();
  passed += 1;
  console.log(`PASS  ${name}`);
}

const S = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const db = new PGlite();
await db.exec(SETUP);
const verifyMigration = async () => (await db.query(migrationVerification)).rows;
const verifyConfig = async () => (await db.query(configVerification)).rows[0];
const assertMigrationReady = async () => {
  const rows = await verifyMigration();
  assert.equal(rows.length, 6, "085-verify.sql must return six migration checks");
  for (const row of rows) assert.equal(row.ok, true, row.check_name);
};
const runJob = async (name) => {
  const { command } = (await db.query("select command from cron.job where jobname = $1", [name])).rows[0];
  await db.exec(command);
};
const calls = async () => (await db.query("select url from net.calls order by id")).rows.map((r) => r.url);

await check("migration verification before 085: five checks fail, lease check passes", async () => {
  const rows = await verifyMigration();
  assert.equal(rows.length, 6);
  for (const row of rows.slice(0, 5)) assert.equal(row.ok, false, row.check_name);
  assert.equal(rows[5].check_name, "no row holds a lease longer than 1 hour (stuck run)");
  assert.equal(rows[5].ok, true);
});

await check("config verification is unavailable before 085", async () => {
  await assert.rejects(db.query(configVerification), /does not exist/);
});

await db.exec(migration);

await check("migration verification after 085: 6/6 pass", assertMigrationReady);
await check("config verification after 085: 1/1 passes with URL not set", async () => {
  const row = await verifyConfig();
  assert.deepEqual({ ok: row.ok, detail: row.detail }, { ok: true, detail: "not set" });
});

await check("085 is safe to re-run", async () => {
  await db.exec(migration);
  await assertMigrationReady();
  assert.equal((await db.query("select count(*)::int n from cron.job")).rows[0].n, 2);
});

await check("cron: hourly reminders + 21:00 summary, no production URL in the jobs", async () => {
  const jobs = (await db.query("select jobname, schedule, command from cron.job order by jobname")).rows;
  assert.deepEqual(jobs.map((j) => `${j.jobname} ${j.schedule}`), ["membership-reminders-hourly 7 * * * *", "owner-daily-summary 0 14 * * *"]);
  for (const j of jobs) assert.ok(!j.command.includes("ghwpmtmbqtchsrnagoir"), j.jobname);
});

await check("cron on a database without functions_base_url (staging) calls nothing", async () => {
  await runJob("membership-reminders-hourly");
  await runJob("owner-daily-summary");
  assert.deepEqual(await calls(), []);
});

await check("cron ignores a malformed functions_base_url", async () => {
  await db.exec("insert into public.app_runtime_config (key, value) values ('functions_base_url', 'https://evil.example/functions/v1')");
  await runJob("membership-reminders-hourly");
  assert.deepEqual(await calls(), []);
  assert.equal((await verifyConfig()).ok, false);
  await assertMigrationReady();
  await db.exec("delete from public.app_runtime_config");
});

await check("cron calls only the URL configured on its own database", async () => {
  await db.exec("insert into public.app_runtime_config (key, value) values ('functions_base_url', 'https://stagingref123.supabase.co/functions/v1')");
  await runJob("membership-reminders-hourly");
  await runJob("owner-daily-summary");
  assert.deepEqual(await calls(), [
    "https://stagingref123.supabase.co/functions/v1/membership-reminders",
    "https://stagingref123.supabase.co/functions/v1/owner-daily-summary",
  ]);
  const config = await verifyConfig();
  assert.equal(config.ok, true);
  assert.equal(config.detail, "https://stagingref123.supabase.co/functions/v1");
  await assertMigrationReady();
});

const claim = async (key, max = 4, lease = 300) =>
  (await db.query("select * from public.claim_membership_reminder($1, $2::smallint, $3, $4, $5)", [...key, lease, max])).rows;
const mark = (key, channel) => db.query("select public.mark_membership_reminder_sent($1, $2::smallint, $3, $4)", [...key, channel]);
const finish = (key, completed, note = null, retry = 3600) =>
  db.query("select public.finish_membership_reminder($1, $2::smallint, $3, $4, $5, $6)", [...key, completed, note, retry]);
const unreachable = (key, reason) => db.query("select public.note_membership_reminder_unreachable($1, $2::smallint, $3, $4)", [...key, reason]);
const row = async (key) => (await db.query(
  "select * from public.membership_reminders_sent where subscription_id = $1 and threshold_days = $2::smallint and period_end = $3", key)).rows[0];
const due = (key) => db.query("update public.membership_reminders_sent set next_attempt_at = now() - interval '1 second' where subscription_id = $1 and threshold_days = $2::smallint and period_end = $3", key);

const K1 = [S(1), 1, "2026-12-10T00:00:00Z"];
await check("first claim takes the lease; a parallel run gets nothing", async () => {
  const r = await claim(K1);
  assert.equal(r.length, 1);
  assert.equal(r[0].attempts, 1);
  assert.equal((await claim(K1)).length, 0);
});

await check("partial success → LINE kept, email not marked, retry waits for next_attempt_at", async () => {
  await mark(K1, "line");
  await finish(K1, false, "email:send_failed", 3600);
  const r = await row(K1);
  assert.ok(r.line_sent_at && r.via_line);
  assert.equal(r.email_sent_at, null);
  assert.equal(r.completed_at, null);
  assert.equal(r.claimed_until, null);
  assert.equal(r.last_error, "email:send_failed");
  assert.ok(r.next_attempt_at > new Date());
  assert.equal((await claim(K1)).length, 0, "not before its retry time");
  await due(K1);
  const again = await claim(K1);
  assert.equal(again.length, 1);
  assert.equal(again[0].attempts, 2);
  assert.ok(again[0].line_sent_at, "LINE already sent → not resent");
  assert.equal(again[0].email_sent_at, null);
});

await check("marking twice keeps the first time; completion closes the row", async () => {
  const before = (await row(K1)).line_sent_at;
  await mark(K1, "line");
  assert.equal((await row(K1)).line_sent_at.getTime(), before.getTime());
  await mark(K1, "email");
  await finish(K1, true, "line:not_linked");
  const r = await row(K1);
  assert.ok(r.completed_at);
  assert.equal(r.next_attempt_at, null);
  assert.equal((await claim(K1)).length, 0);
});

const K2 = [S(2), 3, "2026-12-11T00:00:00Z"];
await check("attempts are capped (4 failures → no 5th try)", async () => {
  for (let i = 1; i <= 4; i += 1) {
    assert.equal((await claim(K2)).length, 1, `attempt ${i}`);
    await finish(K2, false, "line:send_failed", 300);
    await due(K2);
  }
  assert.equal((await claim(K2)).length, 0);
});

const K2b = [S(2), 1, "2026-12-11T00:00:00Z"];
await check("a stale lease (crashed run) expires and can be taken again", async () => {
  assert.equal((await claim(K2b)).length, 1);
  await db.query("update public.membership_reminders_sent set claimed_until = now() - interval '1 second' where subscription_id = $1 and threshold_days = 1", [S(2)]);
  const r = await claim(K2b);
  assert.equal(r.length, 1);
  assert.equal(r[0].attempts, 2);
});

const K6 = [S(6), 1, "2026-12-12T00:00:00Z"];
await check("unreachable: reason stored, nothing marked sent, no attempt used, still claimable later", async () => {
  await unreachable(K6, "line:not_linked;email:provider_not_configured");
  let r = await row(K6);
  assert.equal(r.attempts, 0);
  assert.equal(r.line_sent_at, null);
  assert.equal(r.email_sent_at, null);
  assert.equal(r.completed_at, null);
  assert.equal(r.last_error, "line:not_linked;email:provider_not_configured");
  const firstNoted = r.noted_at;
  await unreachable(K6, "line:not_linked;email:provider_not_configured");
  assert.equal((await row(K6)).noted_at.getTime(), firstNoted.getTime(), "same reason within 6 h → no rewrite");
  await unreachable(K6, "line:not_linked;email:no_address");
  assert.equal((await row(K6)).last_error, "line:not_linked;email:no_address", "changed reason is recorded");
  // provider configured later → normal claim works, attempt 1
  const c = await claim(K6);
  assert.equal(c.length, 1);
  assert.equal(c[0].attempts, 1);
  await mark(K6, "email");
  await finish(K6, true, "line:not_linked");
  r = await row(K6);
  assert.ok(r.completed_at && r.email_sent_at);
  await unreachable(K6, "line:not_linked;email:no_address");
  assert.equal((await row(K6)).last_error, "line:not_linked", "a completed row is not overwritten");
});

await check("old 081 rows: delivered = complete, failed = retryable, in-flight (<15 min) = untouched", async () => {
  const delivered = [S(3), 1, "2026-12-20T00:00:00Z"];
  const failed = [S(4), 1, "2026-12-20T00:00:00Z"];
  const inflight = [S(5), 1, "2026-12-20T00:00:00Z"];
  const d = await row(delivered);
  assert.ok(d.completed_at && d.line_sent_at);
  assert.equal((await claim(delivered)).length, 0);
  const f = await claim(failed);
  assert.equal(f.length, 1);
  assert.equal(f[0].attempts, 2);
  assert.equal((await claim(inflight)).length, 0, "081 run may still be sending");
  assert.equal((await row(inflight)).completed_at, null);
});

await check("transition: 085 applied while the OLD sender still runs → no double send, no wrong record", async () => {
  // old sender: upsert ignoreDuplicates, send, then update via_* (it never touches the new columns)
  const key = [S(7), 1, "2026-12-21T00:00:00Z"];
  await db.query("insert into public.membership_reminders_sent (subscription_id, threshold_days, period_end) values ($1, $2::smallint, $3) on conflict do nothing", key);
  assert.equal((await claim(key)).length, 0, "new sender must not touch a fresh 081 row (old run may be sending)");
  await db.query("update public.membership_reminders_sent set via_line = true, via_email = false where subscription_id = $1 and threshold_days = $2::smallint and period_end = $3", key);
  // later (after 15 min) the new sender sees LINE as already sent and only owes email
  await db.query("update public.membership_reminders_sent set sent_at = now() - interval '16 minutes' where subscription_id = $1", [S(7)]);
  const c = await claim(key);
  assert.equal(c.length, 1);
  assert.ok(c[0].line_sent_at, "via_line from the old sender counts as sent");
  assert.equal(c[0].email_sent_at, null);
  // and the old sender running again on the same key does nothing (its upsert ignores duplicates)
  const before = await row(key);
  await db.query("insert into public.membership_reminders_sent (subscription_id, threshold_days, period_end) values ($1, $2::smallint, $3) on conflict do nothing", key);
  assert.equal((await row(key)).attempts, before.attempts);
});

await check("transition: NEW sender deployed before 085 → its RPC calls fail, nothing is written", async () => {
  const fresh = new PGlite();
  await fresh.exec(SETUP);
  await assert.rejects(fresh.query("select * from public.claim_membership_reminder($1, 1::smallint, now(), 300, 4)", [S(8)]), /does not exist/);
  assert.equal((await fresh.query("select count(*)::int n from public.membership_reminders_sent")).rows[0].n, 3);
  await fresh.close();
});

await check("invalid input is refused", async () => {
  await assert.rejects(claim(K1, 4, 5));
  await assert.rejects(mark(K1, "sms"));
  await assert.rejects(finish(K1, false, null, 10));
});

await check("browser roles cannot call the RPCs or read the config", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(claim([S(9), 7, "2026-12-30T00:00:00Z"]), /permission denied/);
    await assert.rejects(unreachable([S(9), 7, "2026-12-30T00:00:00Z"], "x"), /permission denied/);
    await assert.rejects(db.query("select * from public.app_runtime_config"), /permission denied/);
    await db.exec("reset role");
  }
});

await check("rollback restores the 081/084 cron jobs and 081 table shape, keeps delivered rows, clears never-sent rows", async () => {
  const sentBefore = (await db.query(
    "select count(*)::int n from public.membership_reminders_sent where line_sent_at is not null or email_sent_at is not null or via_line or via_email")).rows[0].n;
  const unsentBefore = (await db.query(
    "select count(*)::int n from public.membership_reminders_sent where line_sent_at is null and email_sent_at is null and not via_line and not via_email")).rows[0].n;
  assert.ok(sentBefore > 0 && unsentBefore > 0, "test needs both kinds of rows");
  const unsentKey = (await db.query(
    "select subscription_id, threshold_days, period_end from public.membership_reminders_sent where line_sent_at is null and email_sent_at is null and not via_line and not via_email limit 1")).rows[0];
  await db.exec(rollback);
  const after = (await db.query("select count(*)::int n from public.membership_reminders_sent")).rows[0].n;
  assert.equal(after, sentBefore, "every row that recorded a delivery is kept; never-sent rows are removed");
  // the 081 sender claims by inserting; for a never-sent reminder it can now insert again → it will retry
  const reinsert = await db.query(
    "insert into public.membership_reminders_sent (subscription_id, threshold_days, period_end) values ($1, $2, $3) on conflict do nothing returning 1",
    [unsentKey.subscription_id, unsentKey.threshold_days, unsentKey.period_end]);
  assert.equal(reinsert.rows.length, 1, "081 sender can retry a reminder 085 never delivered");
  const cols = (await db.query("select string_agg(column_name, ',' order by ordinal_position) c from information_schema.columns where table_name = 'membership_reminders_sent'")).rows[0].c;
  assert.equal(cols, "subscription_id,threshold_days,period_end,sent_at,via_line,via_email");
  const jobs = (await db.query("select jobname, schedule from cron.job order by jobname")).rows.map((j) => `${j.jobname} ${j.schedule}`);
  assert.deepEqual(jobs, ["membership-reminders-daily 0 2 * * *", "owner-daily-summary 0 14 * * *"]);
  const verificationRows = await verifyMigration();
  assert.equal(verificationRows.length, 6);
  for (const row of verificationRows.slice(0, 5)) assert.equal(row.ok, false, row.check_name);
  assert.equal(verificationRows[5].ok, true);
  await assert.rejects(db.query(configVerification), /does not exist/);
});

await db.close();
console.log(`\n${passed} checks passed`);
