import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { asRole, chainDb, migrationSql, rollbackSql, rows } from "./lib/real-chain.mjs";

// 068 on the REAL migration chain (001-067) in PGlite, with Supabase-like roles.
// Local only, no remote database.
const m068 = migrationSql("068");
const rollback = rollbackSql("068");
const verification = readFileSync(new URL("../supabase/verification/068-verify.sql", import.meta.url), "utf8");

const db = await chainDb("067");
// Supabase's auth.users has this column; the PGlite bootstrap keeps a minimal table.
await db.exec("alter table auth.users add column if not exists email_confirmed_at timestamptz");

const checks = async () => rows(db, verification);
for (const check of await checks()) assert.equal(check.ok, false, `before 068: ${check.check_name} is false, not an error`);

for (let run = 0; run < 2; run += 1) await db.exec(m068);
for (const check of await checks()) assert.equal(check.ok, true, `verification: ${check.check_name}`);

async function addUser(label, role, confirmed) {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, $3)", [id, `${label}@test.invalid`, confirmed ? new Date().toISOString() : null]);
  await db.exec("set session_replication_role = replica");
  await db.query("update public.profiles set role = $2 where id = $1", [id, role]);
  await db.exec("set session_replication_role = origin");
  return id;
}
const owner = await addUser("owner", "owner", true);
const admin = await addUser("admin", "admin", true);
const member = await addUser("member", "member", true);
const pending = await addUser("pending", "member", false);
const pending2 = await addUser("pending2", "member", false);

async function denied(promise, pattern, label) {
  let caught;
  try { await promise; } catch (error) { caught = error; }
  assert.ok(caught, `${label}: expected an error`);
  assert.match(String(caught?.message ?? caught), pattern, label);
}
const list = (role, uid) => asRole(db, role, uid, () => rows(db, "select * from public.admin_unconfirmed_member_ids()"));

for (const uid of [owner, admin]) {
  const result = await list("authenticated", uid);
  assert.deepEqual(result.map((row) => row.user_id).sort(), [pending, pending2].sort(), "staff see exactly the unconfirmed accounts");
  assert.deepEqual(Object.keys(result[0]).sort(), ["signed_up_at", "user_id"], "only id and sign-up time are returned");
}
await denied(list("authenticated", member), /Only staff/, "a member is refused");
await denied(list("authenticated", pending), /Only staff/, "an unconfirmed member is refused");
await denied(list("anon", null), /permission denied/, "anon cannot execute");

// Confirming an account removes it from the list.
await db.query("update auth.users set email_confirmed_at = now() where id = $1", [pending]);
assert.deepEqual((await list("authenticated", owner)).map((row) => row.user_id), [pending2]);

// Rollback: function gone, verification false (not an error), forward again works.
await db.exec(rollback);
for (const check of await checks()) assert.equal(check.ok, false, `after rollback: ${check.check_name}`);
await db.exec(m068);
for (const check of await checks()) assert.equal(check.ok, true, `re-apply: ${check.check_name}`);

console.log("068 admin_unconfirmed_member_ids: all checks passed");
