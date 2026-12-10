import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// 089 in PGlite with small stand-ins for pg_net and the tables the triggers use. Local only.
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const m089 = read("supabase/migrations/20261210062008_089_line_alert_url_from_config.sql");
const rb089 = read("supabase/rollbacks/20261210062008_089_line_alert_url_from_config.rollback.sql");
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema net; create table net.calls (id serial, url text, body jsonb);
  create function net.http_post(url text, body jsonb default null, headers jsonb default null, timeout_milliseconds int default null)
    returns bigint language sql as $$ insert into net.calls (url, body) values (url, body) returning id $$;
  create table public.app_runtime_config (key text primary key, value text not null, updated_at timestamptz default now());
  create table public.upgrade_requests (id uuid primary key default gen_random_uuid(), status text default 'pending');
`);
await db.exec(m089);
await db.exec(`create trigger t after insert on public.upgrade_requests for each row execute function public.line_owner_alert_notify('new_request')`);
let passed = 0;
const calls = async () => (await db.query("select url, body from net.calls order by id")).rows;
const check = (c, m) => { assert.ok(c, m); passed++; };

await db.exec("insert into public.upgrade_requests default values");
check((await calls()).length === 0, "no config row = no LINE call (staging / copies stay quiet)");
await db.exec("insert into public.app_runtime_config values ('functions_base_url', 'https://evil.example.com/functions/v1')");
await db.exec("insert into public.upgrade_requests default values");
check((await calls()).length === 0, "a non-Supabase URL is ignored");
await db.exec("update public.app_runtime_config set value = 'https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1'");
await db.exec("insert into public.upgrade_requests default values");
const c = await calls();
check(c.length === 1 && c[0].url === "https://ghwpmtmbqtchsrnagoir.supabase.co/functions/v1/line-owner-alert", "production config → same URL as before");
check(c[0].body.event === "new_request" && /^[0-9a-f-]{36}$/.test(c[0].body.id), "same body as before");
await db.exec("drop table public.app_runtime_config");
await db.exec("insert into public.upgrade_requests default values");
check(true, "missing config table does not block the insert (exception swallowed)");
await db.exec(rb089);
await db.exec("insert into public.upgrade_requests default values");
check((await calls()).at(-1).url.endsWith("/line-owner-alert") && (await calls()).length === 2, "rollback restores the hard-coded URL");
console.log(`089 line alert URL from config: ${passed}/${passed} checks passed`);
