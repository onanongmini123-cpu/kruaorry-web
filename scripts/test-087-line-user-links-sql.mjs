import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 087 (link LINE to an account with a one-time KL- code) on the real chain in PGlite. Local only.
// 079's line_customer_links needs pg_net for its trigger, so only its table is recreated here.
const db = await chainDb("077");
await db.exec(`create table public.line_customer_links (request_id uuid primary key, line_user_id text not null, linked_at timestamptz default now());`);
await db.exec(migrationSql("087"));
let passed = 0;
const check = (c, m) => { assert.ok(c, m); passed++; };
const LINE_A = "U" + "a".repeat(32), LINE_B = "U" + "b".repeat(32);

async function user() {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@test.invalid`]);
  return id;
}
const myLink = (id) => asRole(db, "authenticated", id, async () => (await rows(db, "select public.my_line_link() as r"))[0].r);
const consume = async (code, line) => (await rows(db, "select public.consume_line_link_code($1, $2) as r", [code, line]))[0].r;

const u1 = await user();
const first = await myLink(u1);
check(first.linked === false && /^KL-[A-HJ-NP-Z2-9]{8}$/.test(first.code), `code format ${first.code}`);
check((await myLink(u1)).code === first.code, "same open code is returned again (no new row each page load)");

// browsers cannot touch tables or service functions
for (const sql of ["select * from public.line_link_codes", "select * from public.line_user_links", "select public.consume_line_link_code('KL-AAAAAAAA', '" + LINE_A + "')", "select public.unlink_line_user('" + LINE_A + "')"]) {
  await assert.rejects(asRole(db, "authenticated", u1, () => db.query(sql)), /permission denied/, sql);
  passed++;
}
await assert.rejects(asRole(db, "anon", null, () => db.query("select public.my_line_link()")), /permission denied/);
passed++;

check(await consume("KL-ZZZZZZZZ", LINE_A) === "not_found", "unknown code");
check(await consume("not a code", LINE_A) === "not_found", "garbage");
check(await consume(first.code, "bad-id") === "not_found", "bad LINE id");
check(await consume(first.code, LINE_A) === "linked", "linked");
check(await consume(first.code, LINE_A) === "already", "same LINE again = already");
check(await consume(first.code, LINE_B) === "used", "someone else with the used code = used (no takeover)");
check((await myLink(u1)).linked === true && !("code" in (await myLink(u1))), "page shows linked, no code");

// expired code
const u2 = await user();
const c2 = (await myLink(u2)).code;
await db.query("update public.line_link_codes set expires_at = now() - interval '1 minute' where code = $1", [c2]);
check(await consume(c2, LINE_B) === "expired", "expired");
const c2b = (await myLink(u2)).code;
check(c2b !== c2, "a fresh code replaces the expired one");

// same LINE moving to another account unlinks the old one
check(await consume(c2b, LINE_A) === "linked", "LINE A moves to u2");
const active = await rows(db, "select user_id from public.line_user_links where line_user_id = $1 and unlinked_at is null", [LINE_A]);
check(active.length === 1 && active[0].user_id === u2, "only one active account per LINE");

// stop / block
const n = (await rows(db, "select public.unlink_line_user($1) as n", [LINE_A]))[0].n;
check(n === 1, "unlinked 1");
check((await rows(db, "select count(*)::int c from public.line_optouts where line_user_id = $1", [LINE_A]))[0].c === 1, "opt-out recorded");
check((await myLink(u2)).linked === false, "page offers a new code after stopping");
const c2c = (await myLink(u2)).code;
check(await consume(c2c, LINE_A) === "linked", "sending a new code opts back in");
check((await rows(db, "select count(*)::int c from public.line_optouts")).at(0).c === 0, "opt-out cleared on re-link");

// rate cap: 10 new codes a day
const u3 = await user();
for (let i = 0; i < 10; i++) { await myLink(u3); await db.query("update public.line_link_codes set used_at = now() where user_id = $1", [u3]); }
await assert.rejects(myLink(u3), /too many codes/);
passed++;

// rollback
await db.exec(rollbackSql("087"));
check((await rows(db, "select to_regclass('public.line_user_links') is null as gone")).at(0).gone, "rollback drops tables");
check((await rows(db, "select count(*)::int c from public.line_customer_links")).at(0).c === 0, "079 table untouched by rollback");
await db.exec(migrationSql("087"));
check(true, "re-apply ok");
console.log(`087 LINE user links: ${passed}/${passed} checks passed`);
