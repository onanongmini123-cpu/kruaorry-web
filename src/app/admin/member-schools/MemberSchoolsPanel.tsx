"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { friendlyErrorMessage, GENERIC_LOAD_ERROR } from "@/lib/userMessages";
import {
  DEFAULT_HIDDEN_DISTRICTS,
  filterMemberSchools,
  memberSchoolsCsv,
  parseMemberSchoolsReport,
  type MemberSchoolsReport,
} from "@/lib/memberSchool";
import styles from "./MemberSchoolsPanel.module.css";

const HIDDEN_KEY = "kruaorry:owner-hidden-districts:v1";

function readHidden(): string[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : DEFAULT_HIDDEN_DISTRICTS;
  } catch {
    return DEFAULT_HIDDEN_DISTRICTS;
  }
}

function writeHidden(list: string[]) {
  try {
    window.localStorage.setItem(HIDDEN_KEY, JSON.stringify(list));
  } catch {
    // Private mode: the choice lasts until the page closes.
  }
}

export function MemberSchoolsPanel() {
  const supabase = useMemo(() => createClient(), []);
  const [report, setReport] = useState<MemberSchoolsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [hidden, setHidden] = useState<string[]>(DEFAULT_HIDDEN_DISTRICTS);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await supabase.rpc("owner_member_schools");
    if (error) {
      setLoadError(/function|schema cache|does not exist/i.test(error.message)
        ? "ยังไม่ได้ติดตั้งฐานข้อมูลส่วนนี้ (migration 091) — ใช้งานได้หลัง apply แล้ว"
        : friendlyErrorMessage(error, GENERIC_LOAD_ERROR));
      setReport(null);
    } else {
      setReport(parseMemberSchoolsReport(data));
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setHidden(readHidden());
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const rows = useMemo(() => report?.items ?? [], [report]);
  const provinces = useMemo(() => [...new Set(rows.map((r) => r.province).filter(Boolean))].sort((a, b) => a.localeCompare(b, "th")), [rows]);
  const districts = useMemo(
    () => [...new Set(rows.filter((r) => !province || r.province === province).map((r) => r.districtOffice).filter((d): d is string => Boolean(d)))].sort((a, b) => a.localeCompare(b, "th")),
    [rows, province],
  );
  const shown = useMemo(() => filterMemberSchools(rows, { province, district, hiddenDistricts: hidden }), [rows, province, district, hidden]);
  const totals = useMemo(() => shown.reduce((t, r) => ({ members: t.members + r.members, paid: t.paid + r.paid, trial: t.trial + r.trial }), { members: 0, paid: 0, trial: 0 }), [shown]);

  const hideDistrict = (name: string) => {
    if (!name || hidden.includes(name)) return;
    const next = [...hidden, name];
    setHidden(next);
    writeHidden(next);
    if (district === name) setDistrict("");
  };
  const showDistrict = (name: string) => {
    const next = hidden.filter((d) => d !== name);
    setHidden(next);
    writeHidden(next);
  };

  const download = () => {
    const blob = new Blob([memberSchoolsCsv(shown)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `member-schools-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div>
          <Link href="/admin" className={styles.back}>← กลับหน้าแอดมิน</Link>
          <h1>โรงเรียนของสมาชิก</h1>
          <p className={styles.muted}>นับเฉพาะสมาชิกที่บอกโรงเรียนเอง · เห็นแค่ตัวเลขรวม ไม่มีชื่อหรืออีเมลสมาชิก</p>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={() => void load()} disabled={loading}>รีเฟรช</button>
          <button type="button" className={styles.buttonPrimary} onClick={download} disabled={loading || shown.length === 0}>ดาวน์โหลด CSV</button>
        </div>
      </header>

      {loadError && <p role="alert" className={styles.warning}>{loadError}</p>}

      <div className={styles.cards}>
        <div className={styles.metric}><span>โรงเรียนที่แสดง</span><strong>{shown.length.toLocaleString("th-TH")}</strong></div>
        <div className={styles.metric}><span>สมาชิกในตาราง</span><strong>{totals.members.toLocaleString("th-TH")}</strong></div>
        <div className={styles.metric}><span>Pro (จ่ายแล้ว)</span><strong>{totals.paid.toLocaleString("th-TH")}</strong></div>
        <div className={styles.metric}><span>ทดลองใช้</span><strong>{totals.trial.toLocaleString("th-TH")}</strong></div>
      </div>

      <div className={styles.filters}>
        <label>
          จังหวัด
          <select value={province} onChange={(e) => { setProvince(e.target.value); setDistrict(""); }}>
            <option value="">ทุกจังหวัด</option>
            {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>
          เขตพื้นที่
          <select value={district} onChange={(e) => setDistrict(e.target.value)}>
            <option value="">ทุกเขต</option>
            {districts.filter((d) => !hidden.includes(d)).map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <button type="button" className={styles.button} onClick={() => hideDistrict(district)} disabled={!district}>ซ่อนเขต</button>
      </div>

      {hidden.length > 0 && (
        <div className={styles.hidden}>
          <span>เขตที่ซ่อน:</span>
          {hidden.map((d) => (
            <button key={d} type="button" className={styles.chip} onClick={() => showDistrict(d)} aria-label={`แสดง ${d} อีกครั้ง`}>
              {d} ✕
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <p className={styles.muted}>กำลังโหลด…</p>
      ) : shown.length === 0 && !loadError ? (
        <p className={styles.muted}>ยังไม่มีสมาชิกบอกโรงเรียนในกลุ่มนี้</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">โรงเรียน</th>
                <th scope="col">จังหวัด</th>
                <th scope="col">เขตพื้นที่</th>
                <th scope="col" className={styles.num}>สมาชิก</th>
                <th scope="col" className={styles.num}>Pro</th>
                <th scope="col" className={styles.num}>ทดลอง</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.schoolId ?? `custom:${r.name}:${r.province}`}>
                  <th scope="row">
                    {r.name}
                    {r.custom && <small className={styles.tag}>พิมพ์เอง</small>}
                    {r.amphoe && <small className={styles.sub}>อ.{r.amphoe}</small>}
                  </th>
                  <td>{r.province}</td>
                  <td>{r.districtOffice ?? "—"}</td>
                  <td className={styles.num}>{r.members}</td>
                  <td className={styles.num}>{r.paid}</td>
                  <td className={styles.num}>{r.trial}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {report && <p className={styles.muted}>สมาชิกที่บอกโรงเรียนทั้งหมด {report.membersWithSchool.toLocaleString("th-TH")} คน</p>}
    </div>
  );
}
