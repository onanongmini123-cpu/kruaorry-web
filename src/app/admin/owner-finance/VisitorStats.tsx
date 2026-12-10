"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { OwnerVisitSummary } from "@/lib/ownerFinance";
import {
  lastDays, monthGrid, monthTotal, parseUsage, peakDay, shadeLevel, shiftMonth, thaiMonthLabel, thaiMonthShort, type UsageReport,
} from "@/lib/visitorStats";
import styles from "./VisitorStats.module.css";

const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const RANGES = [{ days: 30, label: "30 วัน" }, { days: 90, label: "90 วัน" }] as const;
const USAGE_RANGES = [{ days: 7, label: "7 วัน" }, { days: 30, label: "30 วัน" }, { days: 0, label: "ทั้งหมด" }] as const;
const fmt = (n: number) => n.toLocaleString("th-TH");
const shortDate = (date: string) => new Date(`${date}T12:00:00+07:00`).toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

/** Owner-only visitor charts: KPIs, vertical bars, month calendar, most-used resources (088). */
export function VisitorStats({ visits, supabase }: { visits: OwnerVisitSummary; supabase: SupabaseClient }) {
  const today = visits.days.at(-1)?.date ?? "";
  const [range, setRange] = useState<number>(30);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [usageRange, setUsageRange] = useState<number>(30);
  const [usage, setUsage] = useState<UsageReport | null | "error">(null);

  useEffect(() => {
    let active = true;
    void Promise.resolve(supabase.rpc("owner_resource_usage", { p_days: usageRange })).then(({ data, error }) => {
      if (active) setUsage(error ? "error" : parseUsage(data) ?? "error");
    });
    return () => { active = false; };
  }, [supabase, usageRange]);

  const shown = lastDays(visits.days, range);
  const max = Math.max(1, ...shown.map((d) => d.visitors));
  const peak = peakDay(visits.days);
  const firstMonth = visits.days.find((d) => d.visitors > 0)?.date.slice(0, 7) ?? month;
  const grid = monthGrid(visits.days, month, today);
  const monthMax = Math.max(1, ...grid.map((c) => c?.visitors ?? 0));
  const labelEvery = range > 30 ? 15 : 5;

  return <>
    <div className={styles.kpis}>
      <div><small>วันนี้</small><b>{fmt(visits.today)}</b></div>
      <div><small>7 วัน</small><b>{fmt(visits.last_7_days)}</b></div>
      <div><small>30 วัน</small><b>{fmt(visits.last_30_days)}</b></div>
      <div><small>วันที่มากที่สุด</small><b>{peak ? fmt(peak.visitors) : "-"}</b>{peak && <small>{shortDate(peak.date)}</small>}</div>
    </div>
    <div className={styles.card}>
      <div className={styles.tabs} role="group" aria-label="ช่วงเวลา">
        {RANGES.map((r) => <button key={r.days} type="button" aria-pressed={range === r.days} onClick={() => setRange(r.days)}>{r.label}</button>)}
      </div>
      <div className={styles.bars} role="img" aria-label={`จำนวนผู้เข้าชมแต่ละวัน ${range} วัน`}>
        {shown.map((d, i) => <div key={d.date} className={styles.col} title={`${shortDate(d.date)} · ${fmt(d.visitors)} คน`}>
          <span className={styles.val}>{d.visitors >= max * 0.25 && range <= 30 ? fmt(d.visitors) : ""}</span>
          <div className={`${styles.bar}${d.date === today ? ` ${styles.today}` : ""}`} style={{ height: `${Math.max(2, (d.visitors / max) * 100)}%` }} />
          <span className={styles.day}>{(shown.length - 1 - i) % labelEvery === 0 ? Number(d.date.slice(8)) : ""}</span>
        </div>)}
      </div>
    </div>

    <div className={styles.card}>
      <div className={styles.calHead}>
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} disabled={month <= firstMonth}>‹ {thaiMonthShort(shiftMonth(month, -1))}</button>
        <b>{thaiMonthLabel(month)}</b>
        <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= today.slice(0, 7)}>{thaiMonthShort(shiftMonth(month, 1))} ›</button>
      </div>
      <div className={styles.grid}>
        {WEEKDAYS.map((w) => <div key={w} className={styles.wd}>{w}</div>)}
        {grid.map((c, i) => c === null ? <div key={`b${i}`} /> : (
          <div key={c.date} className={`${styles.cell} ${c.future ? styles.future : styles[`s${shadeLevel(c.visitors ?? 0, monthMax)}`]}`}
            title={c.future ? undefined : `${shortDate(c.date)} · ${fmt(c.visitors ?? 0)} คน`}>
            <b>{c.day}</b><span>{c.future ? "" : fmt(c.visitors ?? 0)}</span>
          </div>
        ))}
      </div>
      <p className={styles.legend}>น้อย {[1, 2, 3, 4, 5].map((l) => <i key={l} className={styles[`s${l}`]} />)} มาก · รวมเดือนนี้ {fmt(monthTotal(visits.days, month))} คน</p>
    </div>

    <h3>สื่อที่ครูเปิดใช้บ่อย</h3>
    <p className={styles.muted}>นับเมื่อกด เริ่มเล่น / ดาวน์โหลด / เปิดเทมเพลต สำเร็จ · 1 คน 1 ครั้งต่อสื่อต่อวัน · ไม่นับแอดมิน</p>
    <div className={styles.card}>
      <div className={styles.tabs} role="group" aria-label="ช่วงเวลาสื่อยอดนิยม">
        {USAGE_RANGES.map((r) => <button key={r.days} type="button" aria-pressed={usageRange === r.days} onClick={() => setUsageRange(r.days)}>{r.label}</button>)}
      </div>
      {usage === null ? <p className={styles.muted}>กำลังโหลด…</p>
        : usage === "error" ? <p className={styles.muted}>ยังโหลดสถิติสื่อไม่ได้</p>
        : usage.items.length === 0 ? <p className={styles.muted}>ยังไม่มีข้อมูล · เริ่มนับตั้งแต่ติดตั้งระบบนับ</p>
        : <ol className={styles.top}>
          {usage.items.map((item, i) => <li key={item.id}>
            <span className={styles.rank}>{i + 1}</span>
            <span className={styles.name}>{item.slug ? <a href={`/resources/${item.slug}`}>{item.title}</a> : item.title}
              <em className={item.access_mode === "plans" ? styles.pro : styles.free}>{item.access_mode === "plans" ? "Pro" : "สื่อฟรี"}</em></span>
            <span className={styles.track}><i style={{ width: `${(item.users / usage.items[0].users) * 100}%` }} /></span>
            <b>{fmt(item.users)}</b>
          </li>)}
        </ol>}
      {usage && usage !== "error" && usage.since && <p className={styles.muted}>เริ่มนับ {shortDate(usage.since)}</p>}
    </div>
  </>;
}
