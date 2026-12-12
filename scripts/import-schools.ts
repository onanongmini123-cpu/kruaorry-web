/**
 * Turns the official OBEC school list (CSV) into SQL that upserts `public.schools` (migration 091).
 * See scripts/import-schools.README.md for where to download the file and how to run this.
 *
 *   node scripts/import-schools.ts <file.csv> [--out school-import-sql] [--batch 1000] [--per-file 5000]
 *                                  [--map obec_code="รหัสโรงเรียน"] [--source "data.go.th …"]
 *
 * It never connects to a database and never invents a school: every row written comes from the CSV.
 * Rows without a usable school code, name or province are skipped and counted.
 * No new libraries: a small CSV reader, and Node's own TextDecoder for UTF-8 / windows-874 (TIS-620).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type SchoolField = "obec_code" | "name" | "province" | "amphoe" | "district_office";

export type SchoolRow = {
  obec_code: string;
  name: string;
  province: string;
  amphoe: string | null;
  district_office: string | null;
};

/** Header names seen in OBEC / data.go.th exports, compared without spaces and case. */
export const HEADER_ALIASES: Record<SchoolField, string[]> = {
  obec_code: ["รหัสโรงเรียน", "รหัสสถานศึกษา", "รหัสโรงเรียน10หลัก", "รหัส10หลัก", "schoolid", "school_id", "schoolcode", "obec_code", "รหัสsmis", "smis"],
  name: ["ชื่อโรงเรียน", "ชื่อสถานศึกษา", "โรงเรียน", "schoolname", "school_name", "name", "ชื่อสถานศึกษา(ภาษาไทย)"],
  province: ["จังหวัด", "province", "provincename", "province_name", "ชื่อจังหวัด"],
  amphoe: ["อำเภอ", "อำเภอ/เขต", "เขต/อำเภอ", "district", "amphoe", "amphur", "ชื่ออำเภอ"],
  district_office: ["สังกัด", "เขตพื้นที่", "เขตพื้นที่การศึกษา", "สำนักงานเขตพื้นที่การศึกษา", "สพท", "สพท.", "area", "educationarea", "esa"],
};

const squash = (s: string) => s.replace(/[\s​﻿"]+/g, "").toLowerCase();

/** UTF-8 when the bytes are valid UTF-8, otherwise windows-874 (the usual Thai Excel export). */
export function decodeCsv(bytes: Uint8Array): { text: string; encoding: "utf-8" | "windows-874" } {
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, ""), encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("windows-874").decode(bytes), encoding: "windows-874" };
  }
}

function detectDelimiter(text: string): string {
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const counts = [",", "\t", ";"].map((d) => [d, firstLine.split(d).length - 1] as const);
  return counts.sort((a, b) => b[1] - a[1])[0][1] > 0 ? counts[0][0] : ",";
}

/** RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF, delimiter detected from the header. */
export function parseCsv(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === delimiter) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

/** Column index for each field, from the header row (and any --map overrides). */
export function mapHeaders(header: string[], overrides: Partial<Record<SchoolField, string>> = {}): Partial<Record<SchoolField, number>> {
  const keys = header.map(squash);
  const out: Partial<Record<SchoolField, number>> = {};
  for (const field of Object.keys(HEADER_ALIASES) as SchoolField[]) {
    const wanted = overrides[field] ? [overrides[field] as string] : HEADER_ALIASES[field];
    const index = wanted.map(squash).map((w) => keys.indexOf(w)).find((i) => i >= 0);
    if (index !== undefined) out[field] = index;
  }
  return out;
}

const clean = (v: string | undefined) => (v ?? "").replace(/\s+/g, " ").trim();

export function normalizeProvince(v: string): string {
  const s = clean(v).replace(/^(จังหวัด|จ\.)\s*/, "");
  return s === "กทม." || s === "กทม" ? "กรุงเทพมหานคร" : s;
}

export function normalizeAmphoe(v: string): string {
  return clean(v).replace(/^(อำเภอ|อ\.)\s*/, "");
}

/** One CSV line → a school, or the reason it was skipped. */
export function toSchoolRow(cells: string[], columns: Partial<Record<SchoolField, number>>): SchoolRow | { skip: string } {
  const get = (f: SchoolField) => (columns[f] === undefined ? "" : cells[columns[f] as number]);
  const code = clean(get("obec_code")).replace(/\D/g, "");
  const name = clean(get("name"));
  const province = normalizeProvince(get("province"));
  if (!/^[0-9]{6,12}$/.test(code)) return { skip: "no school code" };
  if (name.length < 2 || name.length > 200) return { skip: "no school name" };
  if (province.length < 2 || province.length > 60) return { skip: "no province" };
  const amphoe = normalizeAmphoe(get("amphoe")).slice(0, 80) || null;
  const district = clean(get("district_office")).slice(0, 120) || null;
  return { obec_code: code, name, province, amphoe, district_office: district };
}

export function sqlLiteral(v: string | null): string {
  if (v === null) return "null";
  return `'${v.replace(/[\u0000-\u001f]/g, " ").replace(/'/g, "''")}'`;
}

export function upsertSql(rows: SchoolRow[]): string {
  const values = rows
    .map((r) => `  (${[r.obec_code, r.name, r.province, r.district_office, r.amphoe].map(sqlLiteral).join(", ")})`)
    .join(",\n");
  return `insert into public.schools (obec_code, name, province, district_office, amphoe) values\n${values}\n` +
    "on conflict (obec_code) do update set\n" +
    "  name = excluded.name,\n" +
    "  province = excluded.province,\n" +
    "  district_office = coalesce(excluded.district_office, public.schools.district_office),\n" +
    "  amphoe = coalesce(excluded.amphoe, public.schools.amphoe);\n";
}

export type ImportResult = { rows: SchoolRow[]; skipped: Record<string, number>; duplicates: number; columns: Partial<Record<SchoolField, number>> };

export function readSchools(text: string, overrides: Partial<Record<SchoolField, string>> = {}): ImportResult {
  const [header = [], ...body] = parseCsv(text);
  const columns = mapHeaders(header, overrides);
  for (const required of ["obec_code", "name", "province"] as const) {
    if (columns[required] === undefined) {
      throw new Error(`Column for "${required}" not found. Headers: ${header.join(" | ")}. Use --map ${required}="<header>".`);
    }
  }
  const byCode = new Map<string, SchoolRow>();
  const skipped: Record<string, number> = {};
  let duplicates = 0;
  for (const cells of body) {
    const row = toSchoolRow(cells, columns);
    if ("skip" in row) { skipped[row.skip] = (skipped[row.skip] ?? 0) + 1; continue; }
    if (byCode.has(row.obec_code)) duplicates++;
    byCode.set(row.obec_code, row);
  }
  return { rows: [...byCode.values()], skipped, duplicates, columns };
}

function parseArgs(argv: string[]) {
  const args = { file: "", out: "school-import-sql", batch: 1000, perFile: 5000, source: "", map: {} as Partial<Record<SchoolField, string>> };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") args.out = argv[++i];
    else if (a === "--batch") args.batch = Number(argv[++i]);
    else if (a === "--per-file") args.perFile = Number(argv[++i]);
    else if (a === "--source") args.source = argv[++i];
    else if (a === "--map") {
      const [k, ...v] = argv[++i].split("=");
      if (!(k in HEADER_ALIASES)) throw new Error(`--map field must be one of ${Object.keys(HEADER_ALIASES).join(", ")}`);
      args.map[k as SchoolField] = v.join("=").replace(/^"|"$/g, "");
    } else if (!args.file) args.file = a;
  }
  if (!args.file) throw new Error("Usage: node scripts/import-schools.ts <file.csv> [--out dir]");
  if (!(args.batch > 0) || !(args.perFile >= args.batch)) throw new Error("--batch must be > 0 and --per-file >= --batch");
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const { text, encoding } = decodeCsv(readFileSync(resolve(args.file)));
  const result = readSchools(text, args.map);
  mkdirSync(args.out, { recursive: true });
  const stamp = new Date().toISOString();
  const files: string[] = [];
  for (let start = 0, part = 1; start < result.rows.length; start += args.perFile, part++) {
    const chunk = result.rows.slice(start, start + args.perFile);
    const statements: string[] = [];
    for (let i = 0; i < chunk.length; i += args.batch) statements.push(upsertSql(chunk.slice(i, i + args.batch)));
    const name = join(args.out, `schools-${String(part).padStart(3, "0")}.sql`);
    writeFileSync(name,
      `-- schools import part ${part}: rows ${start + 1}-${start + chunk.length} of ${result.rows.length}\n` +
      `-- from ${args.file}${args.source ? ` (source: ${args.source})` : ""}, made ${stamp}\n` +
      `-- Needs migration 091. Safe to run again (upsert on obec_code).\nbegin;\n${statements.join("\n")}commit;\n`);
    files.push(name);
  }
  console.log(`Read ${args.file} as ${encoding}.`);
  console.log(`Schools to upsert: ${result.rows.length}`);
  console.log(`Duplicate codes (last row kept): ${result.duplicates}`);
  for (const [reason, n] of Object.entries(result.skipped)) console.log(`Skipped (${reason}): ${n}`);
  console.log(`Columns used: ${JSON.stringify(result.columns)}`);
  console.log(files.length ? `Wrote ${files.length} file(s):\n  ${files.join("\n  ")}` : "Nothing written.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
