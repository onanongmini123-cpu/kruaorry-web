// The REAL migration chain (all files up to `upTo`) in PGlite, with tiny stand-ins for what PGlite cannot
// load: pg_net (net.http_post records its calls in net.calls) and pg_cron (cron.job / schedule / unschedule).
// the `create extension pg_net / pg_cron` lines are the only text removed. Local only: it never talks to a remote database.
import { readFileSync } from "node:fs";
import { chainDb, migrationFiles, migrationName } from "./real-chain.mjs";

const MIGRATIONS = new URL("../../supabase/migrations/", import.meta.url);

export async function stubbedChain(upTo) {
  const db = await chainDb("077");
  await db.exec(`create schema net; create table net.calls (id serial, url text, body jsonb);
    create function net.http_post(url text, body jsonb default null, headers jsonb default null, timeout_milliseconds int default null)
      returns bigint language sql as $$ insert into net.calls (url, body) values (url, body) returning id $$;
    create schema cron; create table cron.job (jobid serial, jobname text, schedule text, command text);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (n, s, c) returning jobid $$;
    create function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname = n returning true $$;`);
  const first = migrationName("077");
  const last = migrationName(upTo);
  for (const file of migrationFiles) {
    if (file <= first) continue;
    if (file > last) break;
    const sql = readFileSync(new URL(file, MIGRATIONS), "utf8").replace(/create extension[^;]*\b(pg_net|pg_cron)\b[^;]*;/gi, "");
    try {
      await db.exec(sql);
    } catch (error) {
      throw new Error(`migration ${file} failed: ${String(error?.message ?? error).split("\n")[0]}`);
    }
  }
  return db;
}
