import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";
import { stubbedChain } from "./lib/stubbed-chain.mjs";

// 094 (member emails) on the real chain 001..093 in PGlite, pg_net / pg_cron stood in. Local only.
const db = await stubbedChain("093");
await db.exec(migrationSql("094"));
const verifyFile = readFileSync(new URL("../supabase/verification/094-verify.sql", import.meta.url), "utf8");
let passed = 0;
const check = (c, m) => { assert.ok(c, m); passed++; };
const rejects = async (promise, pattern, m) => { await assert.rejects(promise, pattern, m); passed++; };

const verify = await rows(db, verifyFile);
check(verify.length === 8 && verify.every((r) => r.ok === true), `094-verify all true: ${JSON.stringify(verify)}`);

const NOW = "2026-12-13T05:00:00Z"; // 12:00 Bangkok
const ago = (h) => new Date(Date.parse(NOW) - h * 3600_000).toISOString();
const ahead = (h) => ago(-h);
const sys = (sql, params = []) => db.query(sql, params);
const svc = (sql, params = []) => asRole(db, "service_role", null, () => db.query(sql, params));
const as = (id, sql, params = []) => asRole(db, "authenticated", id, () => db.query(sql, params));

async function member(name, { role = "member", email = `${name}@example.test` } = {}) {
  const id = randomUUID();
  await sys("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  if (role !== "member") {
    await sys("alter table public.profiles disable trigger trg_prevent_self_privilege_escalation");
    await sys("update public.profiles set role = $2 where id = $1", [id, role]);
    await sys("alter table public.profiles enable trigger trg_prevent_self_privilege_escalation");
  }
  await sys("update public.profiles set email = $2, full_name = $3 where id = $1", [id, email, `ครู ${name}`]);
  return id;
}
async function trial(userId, startedHoursAgo, { days = 7, status = "active" } = {}) {
  const start = ago(startedHoursAgo);
  const end = new Date(Date.parse(start) + days * 24 * 3600_000).toISOString();
  return (await rows(db, `insert into public.subscriptions (user_id, plan_id, status, source, price_amount_thb, billing_interval, started_at, current_period_start, current_period_end)
    values ($1, 'teacher', $2, 'trial', 0, 'none', $3, $3, $4) returning id`, [userId, status, start, end]))[0].id;
}
async function request(userId, createdHoursAgo, over = {}) {
  const r = (await rows(db, "insert into public.upgrade_requests (user_id, plan_id, status, quoted_amount_thb, created_at) values ($1, 'teacher', 'pending', 699, $2) returning id", [userId, ago(createdHoursAgo)]))[0].id;
  if (over.lineSlip) await sys("update public.upgrade_requests set line_slip_received_at = $2 where id = $1", [r, ago(1)]);
  return r;
}
const kinds = async (now = NOW, startedAt = "2026-12-01T00:00:00Z") =>
  Object.fromEntries((await rows(db, "select user_id, kind from public.lifecycle_email_candidates($1, $2)", [now, startedAt])).map((r) => [r.user_id, r.kind]));
const conditions = async (now = NOW, startedAt = "2026-12-01T00:00:00Z") =>
  (await rows(db, "select user_id, kind from public.lifecycle_email_conditions($1, $2)", [now, startedAt]));

// ---- people
const welcomeIn = await member("welcome-in"); await trial(welcomeIn, 2);
const welcomeTooNew = await member("welcome-too-new"); await trial(welcomeTooNew, 0.5);
const welcomeTooOld = await member("welcome-too-old"); await trial(welcomeTooOld, 49);
const welcomeBeforeSwitch = await member("welcome-before-switch"); await trial(welcomeBeforeSwitch, 2);
const midIn = await member("mid-in"); await trial(midIn, 80);
const midUsedLive = await member("mid-used-live"); await trial(midUsedLive, 80);
await sys("insert into public.live_quiz_rooms (pin, host_id, max_players, question_count, expires_at) values ('123456', $1, 10, 5, $2)", [midUsedLive, ahead(5)]);
const midLate = await member("mid-late"); await trial(midLate, 80, { days: 4 }); // only 16h left → not "more than 48h"
const expiredIn = await member("expired-in"); await trial(expiredIn, 168 + 10);
const expiredPending = await member("expired-pending"); await trial(expiredPending, 168 + 10); await request(expiredPending, 5);
const expiredPaid = await member("expired-paid"); await trial(expiredPaid, 168 + 10, { status: "expired" });
await sys("insert into public.subscriptions (user_id, plan_id, status, source, price_amount_thb, billing_interval, started_at, current_period_start, current_period_end) values ($1, 'teacher', 'active', 'admin', 0, 'none', $2, $2, $3)", [expiredPaid, ago(5), ahead(24 * 300)]);
const expiredCancelled = await member("expired-cancelled"); await trial(expiredCancelled, 168 + 10, { status: "cancelled" });
const expiredRevoked = await member("expired-revoked"); await trial(expiredRevoked, 168 + 10, { status: "revoked" });
const expiredOptOut = await member("expired-optout"); await trial(expiredOptOut, 168 + 10);
await sys("insert into public.member_email_prefs (user_id, opted_out_at) values ($1, now())", [expiredOptOut]);
const expiredOwner = await member("expired-owner", { role: "owner" }); await trial(expiredOwner, 168 + 10);
const expiredAdmin = await member("expired-admin", { role: "admin" }); await trial(expiredAdmin, 168 + 10);
const lastIn = await member("last-in"); await trial(lastIn, 168 + 100);
const lastGap = await member("last-gap"); await trial(lastGap, 168 + 70); // between the windows
const lastGone = await member("last-gone"); await trial(lastGone, 168 + 150);
const nudge1In = await member("nudge1-in"); const reqN1 = await request(nudge1In, 30);
const nudge2In = await member("nudge2-in"); const reqN2 = await request(nudge2In, 80);
const nudgeOld = await member("nudge-old"); await request(nudgeOld, 130);
const nudgeNew = await member("nudge-new"); await request(nudgeNew, 10);
const nudgeLineSlip = await member("nudge-line-slip"); await request(nudgeLineSlip, 30, { lineSlip: true });
const nudgeWebSlip = await member("nudge-web-slip"); const reqW = await request(nudgeWebSlip, 30);
await sys("insert into storage.objects (bucket_id, name) values ('membership-slips', $1)", [`${nudgeWebSlip}/${reqW}/${randomUUID()}.jpg`]);
await sys("insert into public.membership_web_slips (request_id, user_id, path, plan_id, quoted_amount_thb, attempt_no) values ($1, $2, $3, 'teacher', 699, 1)", [reqW, nudgeWebSlip, `${nudgeWebSlip}/${reqW}/x.jpg`]);
const nudgeLinked = await member("nudge-linked"); const reqL = await request(nudgeLinked, 30);
await sys("insert into public.line_customer_links (request_id, line_user_id) values ($1, $2)", [reqL, "U" + "0".repeat(32)]);
const nudgeConverted = await member("nudge-converted"); const reqC = await request(nudgeConverted, 30);
await sys("insert into public.membership_web_slips (request_id, user_id, path, plan_id, quoted_amount_thb, attempt_no) values ($1, $2, $3, 'teacher', 599, 1)", [reqC, nudgeConverted, `${nudgeConverted}/${reqC}/old.jpg`]);
const both = await member("both"); await trial(both, 30); await request(both, 30); // welcome + nudge1 at once
const noEmail = await member("no-email", { email: " " }); await trial(noEmail, 2);

// ---- the table of section 5
let c = await kinds();
const eq = (id, kind, m) => check(c[id] === kind, `${m}: expected ${kind}, got ${c[id]}`);
eq(welcomeIn, "trial_welcome", "welcome in window");
check(!c[welcomeTooNew] && !c[welcomeTooOld], "welcome: before 1h and after 48h are out");
eq(welcomeBeforeSwitch, "trial_welcome", "welcome with the switch started before the trial");
let c2 = await kinds(NOW, ahead(1));
check(!c2[welcomeIn] && !c2[nudge1In] && !c2[nudge2In], "trials / requests that began before the switch was first turned on get no welcome / nudge");
check(c2[expiredIn] === "trial_expired" && c2[lastIn] === "trial_last", "expired / last have no look-back guard");
eq(midIn, "trial_mid", "mid in window, no live room / homework");
check(!c[midUsedLive], "mid: someone who already opened a live room is skipped");
check(!c[midLate], "mid: needs more than 48h of trial left");
eq(expiredIn, "trial_expired", "expired within 48h");
check(!c[expiredPending], "expired: pending request is skipped");
check(!c[expiredPaid], "expired: someone with a paid / granted membership is skipped");
check(!c[expiredCancelled] && !c[expiredRevoked], "expired: cancelled / revoked trials are skipped");
check(!c[expiredOptOut], "opted-out members are skipped");
check(!c[expiredOwner] && !c[expiredAdmin], "owner / admin roles are skipped");
eq(lastIn, "trial_last", "last 96-144h after the end");
check(!c[lastGap] && !c[lastGone], "last: outside the window is skipped (no catch-up)");
eq(nudge1In, "request_nudge1", "nudge1 24-72h");
eq(nudge2In, "request_nudge2", "nudge2 72-120h");
check(!c[nudgeOld] && !c[nudgeNew], "nudge: outside the windows is skipped");
check(!c[nudgeLineSlip] && !c[nudgeWebSlip] && !c[nudgeLinked], "nudge: LINE slip recorded / web slip sent / LINE linked are skipped");
eq(nudgeConverted, "request_nudge1", "a web slip for the OLD amount does not count after the request was converted");
eq(both, "request_nudge1", "welcome and nudge due together: the nudge wins, one email");
check(!c[noEmail], "no email = skipped");
const all = await conditions();
check(all.filter((r) => r.user_id === both).map((r) => r.kind).sort().join() === "request_nudge1,trial_welcome", "conditions lists both (the limit is applied by the candidates function)");

// price must be readable
await sys("update public.plans set monthly_price_amount_thb = null where id = 'teacher'");
c = await kinds();
check(!c[expiredIn] && !c[lastIn], "no readable price = no expired / last emails");
await sys("update public.plans set monthly_price_amount_thb = 79 where id = 'teacher'");

// 20h after a reminder email
const reminded = await member("reminded"); const remSub = await trial(reminded, 168 + 10);
await sys("insert into public.membership_reminders_sent (subscription_id, threshold_days, period_end, email_sent_at) values ($1, 1, $2, $3)", [remSub, ago(10), ago(10)]);
c = await kinds();
check(!c[reminded], "a reminder email 10h ago blocks a lifecycle email");
await sys("update public.membership_reminders_sent set email_sent_at = $2 where subscription_id = $1", [remSub, ago(21)]);
c = await kinds();
eq(reminded, "trial_expired", "a reminder email 21h ago does not");

// ---- switch off = nothing is queued
check((await svc("select public.enqueue_lifecycle_emails($1) n", [NOW])).rows[0].n === 0, "switch off: nothing queued");
check((await rows(db, "select count(*)::int n from public.member_email_outbox"))[0].n === 0, "switch off: queue empty");

// ---- switch on
await sys("update public.app_runtime_config set value = 'true' where key = 'lifecycle_emails_enabled'");
await sys("insert into public.app_runtime_config (key, value) values ('lifecycle_emails_started_at', '2026-12-01T00:00:00Z')");
const queued = (await svc("select public.enqueue_lifecycle_emails($1) n", [NOW])).rows[0].n;
const expectedNow = Object.keys(await kinds()).length;
check(queued > 0 && expectedNow === 0, `queued ${queued}, nothing left to queue afterwards (${expectedNow})`);
check((await svc("select public.enqueue_lifecycle_emails($1) n", [NOW])).rows[0].n === 0, "second call queues nothing (no duplicate rows)");
check((await rows(db, "select count(*)::int n from public.member_email_outbox where user_id = $1", [both]))[0].n === 1, "one email for the person with two due");
check((await rows(db, "select count(*)::int n from public.member_email_prefs where user_id = $1", [welcomeIn]))[0].n === 1, "each recipient got an unsubscribe token");
check((await svc("select public.enqueue_lifecycle_emails($1) n", [ago(-25 * 0 + 0)])).rows[0].n === 0, "same moment: still nothing");
// 25h later the welcome-in person is already out of the 48h window but the 'both' person can get their other email? (welcome window passed too)
const later = ahead(25);
check(Object.keys(await kinds(later)).every((id) => id !== both), "the limit and the windows hold 25h later");

// still_due re-check
const dedupeWelcome = `trial_welcome:${(await rows(db, "select id from public.subscriptions where user_id = $1", [welcomeIn]))[0].id}`;
check((await svc("select public.lifecycle_email_still_due($1, $2) ok", [dedupeWelcome, NOW])).rows[0].ok === true, "still due inside its window");
check((await svc("select public.lifecycle_email_still_due($1, $2) ok", [dedupeWelcome, ahead(60)])).rows[0].ok === false, "not due after the window passed");
await sys("update public.member_email_prefs set opted_out_at = now() where user_id = $1", [welcomeIn]);
check((await svc("select public.lifecycle_email_still_due($1, $2) ok", [dedupeWelcome, NOW])).rows[0].ok === false, "not due after the member opted out");
await sys("update public.member_email_prefs set opted_out_at = null where user_id = $1", [welcomeIn]);

// ---- claiming: hours, switch, leases
const NIGHT = "2026-12-12T20:00:00Z"; // 03:00 Bangkok
check((await svc("select count(*)::int n from public.claim_member_emails(40, 300, $1)", [NIGHT])).rows[0].n === 0, "03:00 Bangkok: no lifecycle email is picked up");
const day = await svc("select * from public.claim_member_emails(40, 300, $1)", [NOW]);
check(day.rows.length === queued && day.rows.every((r) => r.attempts === 1 && r.unsubscribe_token), "12:00 Bangkok: all queued emails picked up once, with a token");
check((await svc("select count(*)::int n from public.claim_member_emails(40, 300, $1)", [NOW])).rows[0].n === 0, "leased rows are not picked up again (no double send)");
check((await svc("select count(*)::int n from public.claim_member_emails(40, 300, $1)", [ahead(1)])).rows[0].n === queued, "after the lease ran out they are picked again");
const first = day.rows[0];
// retry ladder 1 / 2 / 4 h, 4 attempts max
await svc("select public.finish_member_email($1, 'retry', 'provider 500', $2)", [first.id, ahead(1)]);
let o = (await rows(db, "select status, attempts, next_attempt_at from public.member_email_outbox where id = $1", [first.id]))[0];
check(o.status === "queued" && o.attempts === 2 && Date.parse(o.next_attempt_at) === Date.parse(ahead(3)), "2nd failure: next try 2h later (ladder 1h / 2h / 4h)");
for (const delta of [3, 7, 20]) {
  await sys("update public.member_email_outbox set claimed_until = null, next_attempt_at = null where id = $1", [first.id]);
  await svc("select * from public.claim_member_emails(40, 300, $1)", [ahead(delta)]);
  await svc("select public.finish_member_email($1, 'retry', 'provider 500', $2)", [first.id, ahead(delta)]);
}
o = (await rows(db, "select status, attempts from public.member_email_outbox where id = $1", [first.id]))[0];
check(o.status === "failed" && o.attempts === 4, "after 4 attempts the row is failed");
// 429 = defer: attempt not used, not sent
const second = day.rows[1];
await sys("update public.member_email_outbox set attempts = 2, status = 'queued' where id = $1", [second.id]);
await svc("select public.finish_member_email($1, 'defer', 'resend 429', $2)", [second.id, ahead(1)]);
o = (await rows(db, "select status, attempts, sent_at from public.member_email_outbox where id = $1", [second.id]))[0];
check(o.status === "queued" && o.sent_at === null && o.attempts === 1, "429: still queued, not marked sent, one attempt given back (2 claims -1)");
await svc("select public.finish_member_email($1, 'sent', null, $2)", [second.id, ahead(1)]);
check((await rows(db, "select status, sent_at from public.member_email_outbox where id = $1", [second.id]))[0].status === "sent", "sent is recorded");
await svc("select public.finish_member_email($1, 'retry', 'late', $2)", [second.id, ahead(2)]);
check((await rows(db, "select status from public.member_email_outbox where id = $1", [second.id]))[0].status === "sent", "a sent row can not be changed back");

// switch off again: lifecycle rows stay put
await sys("update public.member_email_outbox set status = 'queued', claimed_until = null, next_attempt_at = null, attempts = 0 where kind <> 'request_approved'");
await sys("update public.app_runtime_config set value = 'false' where key = 'lifecycle_emails_enabled'");
check((await svc("select count(*)::int n from public.claim_member_emails(40, 300, $1)", [NOW])).rows[0].n === 0, "switch off: queued lifecycle rows are not sent");

// ---- test rows
await rejects(sys("insert into public.member_email_outbox (kind, category, to_email, dedupe_key, is_test) values ('trial_welcome', 'lifecycle', 'someone@example.test', 'test-1', true)"), /test_only_to_owner/, "a test row can only go to hello@kruaorry.com");
await rejects(sys("insert into public.member_email_outbox (kind, category, user_id, to_email, dedupe_key) values ('trial_welcome', 'transactional', $1, 'a@example.test', 'bad-cat')", [welcomeIn]), /category_matches_kind/, "kind and category must match");
await sys("insert into public.member_email_outbox (kind, category, to_email, dedupe_key, is_test) values ('trial_welcome', 'lifecycle', 'hello@kruaorry.com', 'test-1', true)");
const t = await svc("select * from public.claim_member_emails(40, 300, $1)", [NIGHT]);
check(t.rows.length === 1 && t.rows[0].is_test === true, "a test row is sent even with the switch off and at night");
await rejects(as(welcomeIn, "select * from public.member_email_outbox"), /permission denied/, "members cannot read the queue");
await rejects(as(welcomeIn, "select * from public.member_email_prefs"), /permission denied/, "members cannot read the prefs / tokens");

// ---- request_approved trigger
await sys("insert into public.app_runtime_config (key, value) values ('functions_base_url', 'https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1')");
await sys("delete from net.calls");
await sys("update public.upgrade_requests set status = 'approved', resolved_at = now() where id = $1", [reqN1]);
await sys("update public.upgrade_requests set status = 'approved' where id = $1", [reqN1]);
const approved = await rows(db, "select kind, category, user_id from public.member_email_outbox where dedupe_key = $1", [`request_approved:${reqN1}`]);
check(approved.length === 1 && approved[0].category === "transactional" && approved[0].user_id === nudge1In, "approval queues exactly one request_approved email");
check((await rows(db, "select url from net.calls")).some((r) => r.url.endsWith("/member-emails")), "approval kicks the member-emails function right away");
const ap = await svc("select * from public.claim_member_emails(40, 300, $1)", [NIGHT]);
check(ap.rows.some((r) => r.kind === "request_approved"), "request_approved is sent at night and with the switch off");
await sys("update public.upgrade_requests set status = 'declined' where id = $1", [reqN2]);
check((await rows(db, "select count(*)::int n from public.member_email_outbox where dedupe_key = $1", [`request_approved:${reqN2}`]))[0].n === 0, "declined requests send no approval email");

// ---- owner RPCs
const owner = await member("the-owner", { role: "owner" });
await rejects(as(welcomeIn, "select * from public.owner_lifecycle_emails_status()"), /Owner access required/, "members cannot read the switch");
await rejects(as(welcomeIn, "select public.owner_set_lifecycle_emails(true)"), /Owner access required/, "members cannot flip the switch");
const adminOnly = await member("only-admin", { role: "admin" });
await rejects(as(adminOnly, "select public.owner_set_lifecycle_emails(true)"), /Owner access required/, "admins (not owners) cannot flip the switch");
await rejects(asRole(db, "anon", null, () => db.query("select * from public.owner_lifecycle_email_preview()")), /permission denied/, "anon cannot preview");
await sys("delete from public.app_runtime_config where key = 'lifecycle_emails_started_at'");
await as(owner, "select public.owner_set_lifecycle_emails(true)");
const st = (await as(owner, "select * from public.owner_lifecycle_emails_status()")).rows[0];
check(st.enabled === true && st.started_at, "first enable stores lifecycle_emails_started_at");
const startedAt = st.started_at;
await as(owner, "select public.owner_set_lifecycle_emails(false)");
await as(owner, "select public.owner_set_lifecycle_emails(true)");
check(Date.parse((await as(owner, "select * from public.owner_lifecycle_emails_status()")).rows[0].started_at) === Date.parse(startedAt), "started_at is kept on later enables");
await as(owner, "select public.owner_set_lifecycle_emails(false)");
const prev = (await as(owner, "select * from public.owner_lifecycle_email_preview()")).rows;
check(prev.every((r) => /^..\*\*\*@/.test(r.email_masked) && !r.email_masked.includes("example.test".slice(0, 3) + "x")), "preview masks the e-mail address");
const q = (await as(owner, "select * from public.owner_member_email_queue()")).rows;
check(q.length > 0 && q.length <= 50 && q.some((r) => r.reason === "สวิตช์อีเมลอัตโนมัติปิดอยู่"), "queue view: at most 50 rows with the reason it is waiting");

// ---- unsubscribe by token
const tok = (await rows(db, "select token from public.member_email_prefs where user_id = $1", [welcomeIn]))[0].token;
const anon = (sql, params) => asRole(db, "anon", null, () => db.query(sql, params));
check((await anon("select public.email_pref_status($1) s", [tok])).rows[0].s === false, "status by token (anon): subscribed");
check((await anon("select public.email_pref_set($1, true) ok", [tok])).rows[0].ok === true, "opt out by token (anon)");
check((await anon("select public.email_pref_status($1) s", [tok])).rows[0].s === true, "status: opted out");
check((await anon("select public.email_pref_status($1) s", [randomUUID()])).rows[0].s === null, "unknown token = null");
check((await anon("select public.email_pref_set($1, true) ok", [randomUUID()])).rows[0].ok === false, "unknown token changes nothing");
check((await anon("select public.email_pref_set($1, false) ok", [tok])).rows[0].ok === true, "opt back in");
await rejects(anon("select token from public.member_email_prefs"), /permission denied/, "tokens are not readable");

// ---- rollback / re-apply
await db.exec(rollbackSql("094"));
check((await rows(db, verifyFile)).every((r) => r.ok === false), "after rollback verify is all false");
check((await rows(db, "select count(*)::int n from cron.job where jobname = 'member-emails-hourly'"))[0].n === 0, "rollback removes the cron job");
await db.exec(migrationSql("094"));
check((await rows(db, verifyFile)).every((r) => r.ok === true), "re-apply after rollback verifies");
check((await rows(db, "select schedule from cron.job where jobname = 'member-emails-hourly'"))[0].schedule === "37 * * * *", "cron: minute 37 every hour");
console.log(`094 member emails: ${passed}/${passed} checks passed`);
