import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";
import { stubbedChain } from "./lib/stubbed-chain.mjs";

// 095 (bulk Teacher Pro grants) on the real chain 001..094 in PGlite. Local only.
const db = await stubbedChain("094");
await db.exec("alter table auth.users add column if not exists email_confirmed_at timestamptz"); // the stub auth.users has no such column; Supabase does
await db.exec(migrationSql("095"));
const verifyFile = readFileSync(new URL("../supabase/verification/095-verify.sql", import.meta.url), "utf8");
let passed = 0;
const check = (c, m) => { assert.ok(c, m); passed++; };
const rejects = async (promise, pattern, m) => { await assert.rejects(promise, pattern, m); passed++; };

const verify = await rows(db, verifyFile);
check(verify.length === 4 && verify.every((r) => r.ok === true), `095-verify all true: ${JSON.stringify(verify)}`);

const sys = (sql, params = []) => db.query(sql, params);
const as = (id, sql, params = []) => asRole(db, "authenticated", id, () => db.query(sql, params));
const DAY = 24 * 3600_000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const dateIn = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

async function member(name, { role = "member", confirmed = true } = {}) {
  const id = randomUUID();
  const email = `${name}@example.test`;
  await sys("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  if (confirmed) await sys("update auth.users set email_confirmed_at = now() where id = $1", [id]);
  if (role !== "member") {
    await sys("alter table public.profiles disable trigger trg_prevent_self_privilege_escalation");
    await sys("update public.profiles set role = $2 where id = $1", [id, role]);
    await sys("alter table public.profiles enable trigger trg_prevent_self_privilege_escalation");
  }
  await sys("update public.profiles set email = $2, full_name = $3 where id = $1", [id, email, `ครู ${name}`]);
  return { id, email };
}
async function sub(userId, { plan = "teacher", source = "admin", endMs = 30 * DAY, startMs = -10 * DAY, status = "active", founder = false } = {}) {
  const end = endMs === null ? null : iso(endMs);
  return (await rows(db, `insert into public.subscriptions (user_id, plan_id, status, source, price_amount_thb, billing_interval, started_at, current_period_start, current_period_end,
      founder_started_at, founder_status, founder_price_lock)
    values ($1, $2, $3, $4, 0, 'none', $5, $5, $6, $7, $8, $9) returning id`,
    [userId, plan, status, source, iso(startMs), end, founder ? iso(startMs) : null, founder ? "active" : null, founder]))[0].id;
}
async function approvedRequest(userId) {
  await sys("insert into public.upgrade_requests (user_id, plan_id, status, quoted_amount_thb, resolved_at) values ($1, 'teacher', 'approved', 699, now())", [userId]);
}

const owner = await member("the-owner", { role: "owner" });
const admin = await member("the-admin", { role: "admin" });
const plain = await member("plain");

const people = {
  none: await member("none"),
  none2: await member("none2", { confirmed: false }),
  trial: await member("trial"),
  expired: await member("expired"),
  paid: await member("paid"),
  free: await member("free"),
  freeLonger: await member("free-longer"),
  founder: await member("founder"),
  unlimited: await member("unlimited"),
  paidHuge: await member("paid-huge"),
};
await sub(people.trial.id, { source: "trial", endMs: 3 * DAY, startMs: -4 * DAY });
await sub(people.expired.id, { source: "admin", endMs: -2 * DAY, startMs: -40 * DAY });
const paidSub = await sub(people.paid.id, { source: "upgrade_request", endMs: 100 * DAY, startMs: -265 * DAY }); await approvedRequest(people.paid.id);
const freeSub = await sub(people.free.id, { endMs: 10 * DAY });
await sub(people.freeLonger.id, { endMs: 500 * DAY });
await sys("alter table public.subscriptions disable trigger trg_enforce_founder_100_cap"); // test set-up only: real Founders come through the payment-confirmed path
await sub(people.founder.id, { plan: "founder", source: "upgrade_request", endMs: 200 * DAY, startMs: -165 * DAY, founder: true }); await approvedRequest(people.founder.id);
await sys("alter table public.subscriptions enable trigger trg_enforce_founder_100_cap");
await sys("insert into public.founder_seat_ledger (user_id, slot_number) values ($1, 1)", [people.founder.id]);
await sub(people.unlimited.id, { source: "legacy", endMs: null });
await sub(people.paidHuge.id, { source: "upgrade_request", endMs: 1700 * DAY, startMs: -100 * DAY }); await approvedRequest(people.paidHuge.id);
const profilePlan = async (id) => (await rows(db, "select plan from public.profiles where id = $1", [id]))[0].plan;
const snapshot = async (id) => rows(db, "select id, plan_id, status, source, current_period_end, founder_status, founder_price_lock from public.subscriptions where user_id = $1 order by created_at, id", [id]);

const UNTIL = dateIn(365);
const list = [
  people.none.email.toUpperCase(), ` ${people.none2.email} `, people.trial.email, people.expired.email, people.paid.email, people.free.email,
  people.freeLonger.email, people.founder.email, people.unlimited.email, people.paidHuge.email,
  "nobody@example.test", owner.email, admin.email, "not-an-email", people.none.email,
];
const args = [list, "school_pack", "โรงเรียนทดสอบ", UNTIL, 20, true];
const PREVIEW = "select * from public.owner_preview_membership_grants($1, $2, $3, $4::date, $5, $6)";
const APPLY = "select * from public.owner_apply_membership_grants($1, $2, $3, $4::date, $5, $6)";

// ---- access control
await rejects(as(plain.id, PREVIEW, args), /Owner access required/, "member cannot preview");
await rejects(as(plain.id, APPLY, args), /Owner access required/, "member cannot apply");
await rejects(as(admin.id, APPLY, args), /Owner access required/, "admin (not owner) cannot apply");
await rejects(as(plain.id, "select * from public.owner_membership_grant_history()"), /Owner access required/, "member cannot read history");
await rejects(asRole(db, "anon", null, () => db.query(PREVIEW, args)), /permission denied/, "anon cannot preview");
await rejects(as(owner.id, "select * from public.membership_grants_run($1, 'comp', null, $2::date, null, false, true)", [[plain.email], UNTIL]), /permission denied/, "core function is not callable");
await rejects(as(owner.id, "select * from public.membership_grants"), /permission denied/, "table is closed even to the owner");

// ---- validation
await rejects(as(owner.id, PREVIEW, [[plain.email], "school_pack", "  ", UNTIL, null, true]), /ชื่อโรงเรียน/, "school pack needs a school name");
await rejects(as(owner.id, PREVIEW, [[plain.email], "comp", null, dateIn(-1), null, true]), /อนาคต/, "date must be in the future");
await rejects(as(owner.id, PREVIEW, [[plain.email], "comp", null, dateIn(365 * 3 + 40), null, true]), /3 ปี/, "max 3 years");
await rejects(as(owner.id, PREVIEW, [[plain.email], "weird", null, UNTIL, null, true]), /เหตุผล/, "unknown reason");
await rejects(as(owner.id, PREVIEW, [Array.from({ length: 201 }, (_, i) => `a${i}@example.test`), "comp", null, UNTIL, null, true]), /200/, "max 200 emails");
await rejects(as(owner.id, PREVIEW, [[], "comp", null, UNTIL, null, true]), /อย่างน้อย/, "empty list");

// ---- preview writes nothing
const before = (await rows(db, "select count(*)::int n from public.subscriptions"))[0].n;
const prev = (await as(owner.id, PREVIEW, args)).rows;
const act = (email) => prev.find((r) => r.g_email === email.trim().toLowerCase())?.g_action;
check((await rows(db, "select count(*)::int n from public.subscriptions"))[0].n === before, "preview creates no subscription");
check((await rows(db, "select count(*)::int n from public.membership_grants"))[0].n === 0, "preview writes no audit rows");
check((await rows(db, "select count(*)::int n from public.member_email_outbox where kind = 'grant_notice'"))[0].n === 0, "preview queues no e-mail");
check(act(people.none.email) === "new", "preview: no right → new");
check(act(people.trial.email) === "replaced_trial", "preview: trial → replaced");
check(act(people.expired.email) === "replaced_trial", "preview: lapsed right → replaced");
check(act(people.paid.email) === "extended_paid", "preview: paid → extended");
check(act(people.free.email) === "extended_free", "preview: free granted before → extended to chosen date");
check(act(people.freeLonger.email) === "unchanged", "preview: free granted longer → unchanged");
check(act(people.founder.email) === "founder_skip", "preview: Founder → skipped, never touched");
check(act(people.unlimited.email) === "unchanged", "preview: no end date → unchanged");
check(act(people.paidHuge.email) === "too_long", "preview: > 5 years → skipped");
check(act("nobody@example.test") === "not_found", "preview: unknown account");
check(act(owner.email) === "skipped_role" && act(admin.email) === "skipped_role", "preview: owner/admin skipped");
check(act("not-an-email") === "invalid_email", "preview: bad e-mail");
check(prev.filter((r) => r.g_email === people.none.email).map((r) => r.g_action).sort().join() === "duplicate,new", "preview: duplicate in the list is flagged (second occurrence)");
check(prev.find((r) => r.g_email === people.none2.email).g_confirmed === false, "preview: unconfirmed e-mail is flagged");
check(prev.find((r) => r.g_email === people.none.email && r.g_action === "new").g_will_email === true, "preview: will-email flag");

// ---- apply
const founderBefore = await snapshot(people.founder.id);
const founderPlanBefore = await profilePlan(people.founder.id);
const paidEndBefore = (await rows(db, "select current_period_end e from public.subscriptions where id = $1", [paidSub]))[0].e;
const applied = (await as(owner.id, APPLY, args)).rows;
const batch = applied[0].g_batch_id;
const actA = (email) => applied.find((r) => r.g_email === email.trim().toLowerCase() && r.g_action !== "duplicate")?.g_action;
check(applied.every((r) => r.g_batch_id === batch), "one batch id for the whole run");
check(["new", "replaced_trial", "extended_paid", "extended_free", "unchanged", "too_long", "founder_skip", "not_found", "skipped_role", "invalid_email"].every((a) => applied.some((r) => r.g_action === a)), "apply returns every outcome kind");
check(actA(people.none.email) === "new" && actA(people.trial.email) === "replaced_trial", "apply outcomes match preview");

const noneSubs = await snapshot(people.none.id);
check(noneSubs.length === 1 && noneSubs[0].plan_id === "teacher" && noneSubs[0].source === "admin" && noneSubs[0].status === "active", "new: teacher / admin / active");
check((await rows(db, "select billing_interval, price_amount_thb p from public.subscriptions where user_id = $1", [people.none.id]))[0].billing_interval === "none", "new: billing_interval none, price 0");
check(await profilePlan(people.none.id) === "teacher", "new: profiles.plan follows");
const trialSubs = await snapshot(people.trial.id);
check(trialSubs.length === 2 && trialSubs[0].status === "expired" && trialSubs[0].source === "trial" && trialSubs[1].status === "active" && trialSubs[1].source === "admin", "trial: old row closed, new teacher row active");
const expSubs = await snapshot(people.expired.id);
check(expSubs.length === 2 && expSubs[0].status === "expired" && expSubs[1].status === "active", "lapsed right: closed and replaced");
check((await rows(db, "select count(*)::int n from public.subscriptions where user_id = $1 and status in ('active','past_due')", [people.trial.id]))[0].n === 1, "exactly one current right per user");

const paidNow = (await rows(db, "select current_period_end e, status, source from public.subscriptions where id = $1", [paidSub]))[0];
const deltaDays = (Date.parse(paidNow.e) - Date.parse(paidEndBefore)) / DAY;
check(deltaDays > 363 && deltaDays < 366 && paidNow.status === "active" && paidNow.source === "upgrade_request", "paid: end = old + (chosen − now), nothing else changed");
const freeNow = (await rows(db, "select current_period_end e from public.subscriptions where id = $1", [freeSub]))[0].e;
check(Math.abs(Date.parse(freeNow) - Date.parse(applied.find((r) => r.g_email === people.free.email).g_new_end)) < 1000 && Date.parse(freeNow) > Date.now() + 360 * DAY, "free: end = chosen date (the larger)");
check(JSON.stringify(await snapshot(people.freeLonger.id)).includes('"status":"active"') && (await snapshot(people.freeLonger.id)).length === 1, "free longer: untouched");
check((await snapshot(people.unlimited.id)).length === 1 && (await snapshot(people.unlimited.id))[0].current_period_end === null, "no end date: untouched");
check((await snapshot(people.paidHuge.id)).length === 1, "> 5 years: untouched");

const founderAfter = await snapshot(people.founder.id);
check(founderAfter.length === 1 && founderAfter[0].plan_id === "founder" && founderAfter[0].founder_status === "active" && founderAfter[0].founder_price_lock === true, "Founder keeps plan, status and price lock");
check(JSON.stringify(founderAfter) === JSON.stringify(founderBefore), "Founder row is byte-for-byte unchanged");
check((await profilePlan(people.founder.id)) === founderPlanBefore, "Founder profiles.plan unchanged");
for (const id of [owner.id, admin.id, plain.id]) check((await snapshot(id)).length === 0, "owner / admin / non-listed accounts get no subscription");

const events = (await rows(db, "select event_type, metadata from public.subscription_events where metadata->>'grant_batch_id' = $1", [batch]));
check(events.length === 8 && events.some((e) => e.event_type === "renewed") && events.some((e) => e.event_type === "expired") && events.some((e) => e.event_type === "activated"), "audit events written with batch id (8)");
const audit = await rows(db, "select action, count(*)::int n from public.membership_grants where batch_id = $1 group by action", [batch]);
check(audit.reduce((a, r) => a + r.n, 0) === applied.length, "every processed e-mail has an audit row");

const mails = await rows(db, "select o.user_id, o.payload, o.kind, o.category from public.member_email_outbox o where o.kind = 'grant_notice'");
const granted = ["none", "none2", "trial", "expired", "paid", "free"].map((k) => people[k].id).sort();
check(mails.length === 6 && mails.map((m) => m.user_id).sort().join() === granted.join(), "grant_notice queued only for new / replaced / extended rows");
check(mails.every((m) => m.category === "transactional" && m.payload.reason_line.includes("โรงเรียนทดสอบ") && m.payload.period_end), "grant_notice payload has reason line and end date");

// ---- idempotent re-run
const afterFirst = await rows(db, "select user_id, status, current_period_end from public.subscriptions order by id");
const second = (await as(owner.id, APPLY, args)).rows;
check(second.filter((r) => ["new", "replaced_trial", "extended_paid", "extended_free"].includes(r.g_action)).length === 0, "re-run: nothing granted twice");
check(second.filter((r) => r.g_action === "already_granted").length === 6, "re-run: 6 already granted");
const afterSecond = await rows(db, "select user_id, status, current_period_end from public.subscriptions order by id");
check(JSON.stringify(afterFirst) === JSON.stringify(afterSecond), "re-run changes no subscription");
check((await rows(db, "select count(*)::int n from public.member_email_outbox where kind = 'grant_notice'"))[0].n === 6, "re-run queues no more e-mail");

// ---- a teacher who signs up later gets in by pasting the same list again
const later = await member("later");
const third = (await as(owner.id, APPLY, [[...list, later.email], "school_pack", "โรงเรียนทดสอบ", UNTIL, 20, true])).rows;
check(third.filter((r) => r.g_action === "new").length === 1 && third.find((r) => r.g_action === "new").g_email === later.email, "re-run with the same list adds only the new teacher");

// ---- different reason / test reason
const t = (await as(owner.id, APPLY, [[people.none.email], "test", null, UNTIL, null, true])).rows;
check(t[0].g_action === "unchanged" || t[0].g_action === "extended_free", "test reason works on an existing grant");
const t2 = await member("test-target");
await as(owner.id, APPLY, [[t2.email], "test", null, UNTIL, null, true]);
check((await rows(db, "select count(*)::int n from public.member_email_outbox where user_id = $1", [t2.id]))[0].n === 0, "reason 'test' never queues e-mail");
const t3 = await member("quiet");
await as(owner.id, APPLY, [[t3.email], "comp", null, UNTIL, null, false]);
check((await rows(db, "select count(*)::int n from public.member_email_outbox where user_id = $1", [t3.id]))[0].n === 0, "checkbox off: no e-mail");

// ---- history + seats
const hist = (await as(owner.id, "select * from public.owner_membership_grant_history()")).rows;
check(hist.length >= 4 && hist.length <= 20 && hist[0].created_at >= hist[hist.length - 1].created_at, "history: newest first, at most 20");
const first = hist.find((h) => h.batch_id === batch);
check(first && first.total === applied.length && first.granted === 6 && first.emails_queued === 6 && Array.isArray(first.items) && first.items.length === applied.length, "history: counts and per-e-mail items");
const seats = (await as(owner.id, "select public.owner_grant_seats_used($1) n", ["  โรงเรียนทดสอบ "])).rows[0].n;
check(seats === 7, `seats used counts distinct teachers still active (got ${seats})`);

// ---- unique index: one current right per user is never broken by a grant
check((await rows(db, "select count(*)::int n from (select user_id from public.subscriptions where status in ('active','past_due') group by user_id having count(*) > 1) x"))[0].n === 0, "no user has two current rights");

// ---- rollback / re-apply
await db.exec(rollbackSql("095"));
check((await rows(db, verifyFile)).every((r) => r.ok === false), "after rollback verify is all false");
check((await rows(db, "select count(*)::int n from public.subscriptions where source = 'admin'"))[0].n > 0, "rollback leaves granted subscriptions in place");
await db.exec("alter table auth.users add column if not exists email_confirmed_at timestamptz"); // the stub auth.users has no such column; Supabase does
await db.exec(migrationSql("095"));
check((await rows(db, verifyFile)).every((r) => r.ok === true), "re-apply after rollback verifies");
console.log(`095 membership grants: ${passed}/${passed} checks passed`);
