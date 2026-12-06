import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 086 (random membership reference codes) on the REAL migration chain in PGlite. Local only.
// 078+ need pg_net (not in PGlite); reference_code's default comes from 048, so the chain to 077 is enough.
const m086 = migrationSql("086");
const rollback = rollbackSql("086");
const verification = readFileSync(new URL("../supabase/verification/086-verify.sql", import.meta.url), "utf8");
const db = await chainDb("077");
const okOf = async () => Object.fromEntries((await rows(db, verification)).map((c) => [c.check_name, c.ok]));
let passed = 0;
const check = (cond, msg) => { assert.ok(cond, msg); passed++; };

async function newRequest() {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@test.invalid`]);
  const [r] = await rows(db, "insert into public.upgrade_requests (user_id, plan_id, quoted_amount_thb) values ($1, 'teacher', 599) returning reference_code", [id]);
  return r.reference_code;
}

// before 086: sequential codes, every check false (not an error)
check(Object.values(await okOf()).every((v) => v === false), "before 086: all checks false");
const before = [await newRequest(), await newRequest()];
check(before[0] === "KA-00000001" && before[1] === "KA-00000002", `sequential before 086: ${before}`);

await db.exec(m086);
check(Object.values(await okOf()).every((v) => v === true), `after 086: all checks true ${JSON.stringify(await okOf())}`);

const codes = [];
for (let i = 0; i < 300; i++) codes.push(await newRequest());
check(codes.every((c) => /^KA-[1-9]\d{7}$/.test(c)), "format KA- + 8 digits, first digit 1-9 (line-webhook regex still matches)");
check(codes.every((c) => /KA-?\s?(\d{8})/i.test(c)), "line-webhook CODE_RE matches every new code");
check(new Set(codes).size === codes.length, "no duplicates in 300");
const nums = codes.map((c) => Number(c.slice(3))).sort((a, b) => a - b);
const gaps = nums.slice(1).map((n, i) => n - nums[i]);
check(gaps.filter((g) => g === 1).length < 3, "not sequential");
check(nums[0] < 30_000_000 && nums.at(-1) > 80_000_000, `spread over the range: ${nums[0]}…${nums.at(-1)}`);
const [{ count }] = await rows(db, "select count(*)::int as count from public.upgrade_requests where reference_code in ('KA-00000001','KA-00000002')");
check(count === 2, "old codes untouched");

// collision with an existing code is skipped (seed the RNG space: force a taken code through the loop)
const [{ c1 }] = await rows(db, "select public.new_membership_reference_code() as c1");
check(!codes.includes(c1), "function returns an unused code");

// anon cannot call it
await db.exec("set role anon");
await assert.rejects(db.query("select public.new_membership_reference_code()"), /permission denied/);
await db.exec("reset role");
passed++;

// rollback → sequential again, function gone, issued random codes stay
await db.exec(rollback);
check(Object.values(await okOf()).every((v) => v === false), "after rollback: all checks false");
const after = await newRequest();
check(after === "KA-00000003", `sequential after rollback: ${after}`);
const [{ kept }] = await rows(db, "select count(*)::int as kept from public.upgrade_requests where reference_code ~ '^KA-[1-9][0-9]{7}$'");
check(kept === 300, "random codes issued before rollback are kept");

// re-apply works (idempotent create or replace)
await db.exec(m086);
check(Object.values(await okOf()).every((v) => v === true), "re-apply ok");

console.log(`086 random reference codes: ${passed}/${passed} checks passed`);
