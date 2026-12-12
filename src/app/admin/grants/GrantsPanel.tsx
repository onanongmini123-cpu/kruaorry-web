"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { friendlyErrorMessage, GENERIC_LOAD_ERROR } from "@/lib/userMessages";
import {
  GRANT_MAX_EMAILS, GRANT_REASONS, buildSchoolSummary, countGrants, defaultGrantUntil, grantDateProblem, grantLabel,
  isGranting, parseEmailList, parseGridRows, parseHistory, thaiDay,
  type GrantReason, type GrantRow, type HistoryBatch,
} from "@/lib/membershipGrants";
import styles from "../ownerPanel.module.css";

const reasonLabel = (value: string) => GRANT_REASONS.find((r) => r.value === value)?.label ?? value;

export function GrantsPanel() {
  const supabase = useMemo(() => createClient(), []);
  const [text, setText] = useState("");
  const [reason, setReason] = useState<GrantReason>("school_pack");
  const [school, setSchool] = useState("");
  const [until, setUntil] = useState(() => defaultGrantUntil());
  const [seats, setSeats] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [preview, setPreview] = useState<GrantRow[] | null>(null);
  const [result, setResult] = useState<GrantRow[] | null>(null);
  const [seatsUsed, setSeatsUsed] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryBatch[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const emails = useMemo(() => parseEmailList(text), [text]);
  const seatsNumber = seats.trim() === "" ? null : Number(seats);
  const rows = result ?? preview;
  const counts = useMemo(() => (rows ? countGrants(rows) : null), [rows]);
  const schoolName = school.trim();

  const formProblem = (() => {
    if (emails.length === 0) return "วางอีเมลอย่างน้อย 1 รายการ";
    if (emails.length > GRANT_MAX_EMAILS) return `ใส่ได้ไม่เกิน ${GRANT_MAX_EMAILS} อีเมลต่อครั้ง (ตอนนี้ ${emails.length})`;
    if (reason === "school_pack" && !schoolName) return "แพ็กโรงเรียนต้องใส่ชื่อโรงเรียน";
    if (seatsNumber !== null && (!Number.isInteger(seatsNumber) || seatsNumber < 1 || seatsNumber > 10000)) return "จำนวนที่นั่งไม่ถูกต้อง";
    return grantDateProblem(until);
  })();

  const loadHistory = useCallback(async () => {
    const { data, error } = await supabase.rpc("owner_membership_grant_history");
    if (error) {
      setMessage(/function|schema cache|does not exist/i.test(error.message)
        ? "ยังไม่ได้ติดตั้งฐานข้อมูลส่วนนี้ (migration 095) — ใช้งานได้หลัง apply แล้ว"
        : friendlyErrorMessage(error, GENERIC_LOAD_ERROR));
      return;
    }
    setHistory(parseHistory(data));
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadHistory(), 0);
    return () => window.clearTimeout(timer);
  }, [loadHistory]);

  const rpcArgs = () => ({
    p_emails: emails, p_reason: reason, p_school: schoolName || null, p_until_date: until, p_seats: seatsNumber, p_send_email: sendEmail,
  });
  const refreshSeats = useCallback(async () => {
    if (reason !== "school_pack" || !schoolName) { setSeatsUsed(null); return; }
    const { data } = await supabase.rpc("owner_grant_seats_used", { p_school: schoolName });
    setSeatsUsed(typeof data === "number" ? data : null);
  }, [supabase, reason, schoolName]);

  const edit = (apply: () => void) => { apply(); setPreview(null); setResult(null); setMessage(null); setCopied(false); };

  const runPreview = async () => {
    if (busy || formProblem) return;
    setBusy(true); setMessage(null); setResult(null); setCopied(false);
    const { data, error } = await supabase.rpc("owner_preview_membership_grants", rpcArgs());
    setBusy(false);
    if (error) { setPreview(null); setMessage(friendlyErrorMessage(error, "ตรวจรายชื่อไม่สำเร็จ ลองอีกครั้ง")); return; }
    setPreview(parseGridRows(data));
    void refreshSeats();
  };

  const grantCount = preview ? preview.filter((r) => isGranting(r.action)).length : 0;
  const apply = async () => {
    if (busy || !preview || grantCount === 0) return;
    if (!window.confirm(`ยืนยันให้สิทธิ์ Teacher Pro ${grantCount} คน ถึง ${thaiDay(`${until}T12:00:00+07:00`)}?${sendEmail && reason !== "test" ? "\nจะส่งอีเมลแจ้งครูด้วย" : ""}`)) return;
    setBusy(true); setMessage(null);
    const { data, error } = await supabase.rpc("owner_apply_membership_grants", rpcArgs());
    setBusy(false);
    if (error) { setMessage(friendlyErrorMessage(error, "ให้สิทธิ์ไม่สำเร็จ ไม่มีอะไรเปลี่ยน ลองอีกครั้ง")); return; }
    setResult(parseGridRows(data));
    setPreview(null);
    void refreshSeats();
    void loadHistory();
  };

  const copySummary = async () => {
    if (!rows) return;
    try {
      await navigator.clipboard.writeText(buildSchoolSummary(rows, schoolName || null, until));
      setCopied(true);
    } catch {
      setMessage("คัดลอกไม่สำเร็จ ลองกดค้างที่ข้อความเอง");
    }
  };

  const overSeats = seatsNumber !== null && seatsUsed !== null && counts ? seatsUsed + (result ? 0 : grantCount) > seatsNumber : false;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div>
          <Link href="/admin" className={styles.back}>← กลับหน้าแอดมิน</Link>
          <h1>ให้สิทธิ์ Teacher Pro เป็นกลุ่ม</h1>
          <p className={styles.muted}>แพ็กโรงเรียน · ครูแกนนำ · จ่ายนอกระบบ · แจกฟรี · วางรายชื่อเดิมซ้ำได้ ไม่ต่อเวลาซ้ำ</p>
        </div>
      </header>

      {message ? <div className={styles.warning} role="status">{message}</div> : null}

      <section className={styles.panel} aria-label="ฟอร์มให้สิทธิ์">
        <label className={styles.field}>
          อีเมลครู (คั่นด้วยบรรทัดใหม่ จุลภาค หรือเว้นวรรค · สูงสุด {GRANT_MAX_EMAILS})
          <textarea value={text} onChange={(e) => edit(() => setText(e.target.value))} inputMode="email" autoCapitalize="none" spellCheck={false} />
        </label>
        <p className={styles.muted}>พบ {emails.length.toLocaleString("th-TH")} อีเมล</p>
        <div className={styles.formGrid}>
          <label className={styles.field}>
            เหตุผล
            <select value={reason} onChange={(e) => edit(() => setReason(e.target.value as GrantReason))}>
              {GRANT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            ชื่อโรงเรียน/หมายเหตุ{reason === "school_pack" ? " (จำเป็น)" : ""}
            <input value={school} maxLength={120} onChange={(e) => edit(() => setSchool(e.target.value))} />
          </label>
          <label className={styles.field}>
            ใช้ได้ถึงวันที่ (หมดสิ้นวันนั้น)
            <input type="date" value={until} onChange={(e) => edit(() => setUntil(e.target.value))} />
          </label>
          <label className={styles.field}>
            จำนวนที่นั่งของแพ็ก (ไม่บังคับ)
            <input type="number" inputMode="numeric" min={1} max={10000} value={seats} onChange={(e) => edit(() => setSeats(e.target.value))} />
          </label>
        </div>
        <label className={styles.check}>
          <input type="checkbox" checked={sendEmail} disabled={reason === "test"} onChange={(e) => edit(() => setSendEmail(e.target.checked))} />
          ส่งอีเมลแจ้งครู{reason === "test" ? " (ปิดไว้เมื่อเป็นการทดสอบ)" : ""}
        </label>
        {formProblem && emails.length > 0 ? <p className={styles.bad} role="alert">{formProblem}</p> : null}
        <div className={styles.actions}>
          <button type="button" className={styles.buttonPrimary} disabled={busy || Boolean(formProblem)} onClick={() => void runPreview()}>
            {busy && !preview && !result ? "กำลังตรวจ…" : "ตรวจรายชื่อ"}
          </button>
        </div>
      </section>

      {rows && counts ? (
        <section className={styles.panel} aria-label={result ? "ผลการให้สิทธิ์" : "ผลล่วงหน้า"}>
          <h2>{result ? "ให้สิทธิ์เรียบร้อยแล้ว" : "ผลล่วงหน้า (ยังไม่เปลี่ยนอะไร)"}</h2>
          <p className={styles.muted}>
            ได้ Pro ใหม่ {counts.granted} · ต่อ/ขยายเวลา {counts.extended} · ไม่เปลี่ยน/ได้รับแล้ว {counts.unchanged} · ยังไม่ได้สมัคร {counts.notFound} · ข้าม {counts.skipped}
            {counts.unconfirmed ? ` · ยังไม่ยืนยันอีเมล ${counts.unconfirmed}` : ""}
          </p>
          {seatsNumber !== null && reason === "school_pack" && seatsUsed !== null ? (
            <p className={overSeats ? styles.bad : styles.ok} role="status">
              ใช้แล้ว {seatsUsed + (result ? 0 : grantCount)}/{seatsNumber} ที่นั่ง{overSeats ? " — เกินจำนวนที่นั่ง (เป็นแค่คำเตือน ไม่บล็อก)" : ""}
            </p>
          ) : null}
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>อีเมล</th><th>ผล</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.email}-${i}`}>
                    <th scope="row">
                      {r.email}
                      {r.fullName ? <span className={styles.sub}>{r.fullName}</span> : null}
                    </th>
                    <td>
                      {grantLabel(r)}
                      {isGranting(r.action) && r.confirmed === false ? <span className={styles.tag}>ยังไม่ยืนยันอีเมล</span> : null}
                      {r.willEmail ? <span className={styles.sub}>จะส่งอีเมลแจ้ง</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.actions}>
            {!result ? (
              <button type="button" className={styles.buttonPrimary} disabled={busy || grantCount === 0} onClick={() => void apply()}>
                {busy ? "กำลังให้สิทธิ์…" : `ยืนยันให้สิทธิ์ ${grantCount} คน`}
              </button>
            ) : null}
            <button type="button" className={styles.button} onClick={() => void copySummary()}>{copied ? "คัดลอกแล้ว ✓" : "คัดลอกสรุป"}</button>
          </div>
        </section>
      ) : null}

      <section className={styles.panel} aria-label="ประวัติ">
        <h2>ประวัติ 20 ชุดล่าสุด</h2>
        {history.length === 0 ? <p className={styles.muted}>ยังไม่มีประวัติ</p> : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>เมื่อ</th><th>เหตุผล / โรงเรียน</th><th className={styles.num}>ได้สิทธิ์ / ทั้งหมด</th><th className={styles.num}>อีเมล</th></tr></thead>
              <tbody>
                {history.map((b) => (
                  <tr key={b.batchId}>
                    <th scope="row">{new Date(b.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" })}</th>
                    <td>{reasonLabel(b.reason)}{b.schoolName ? <span className={styles.sub}>{b.schoolName} · ถึง {b.until}{b.seats ? ` · ${b.seats} ที่นั่ง` : ""}</span> : <span className={styles.sub}>ถึง {b.until}</span>}</td>
                    <td className={styles.num}>{b.granted}/{b.total}</td>
                    <td className={styles.num}>{b.emailsQueued}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={styles.muted}>ถอนสิทธิ์ครูที่ได้สิทธิ์ใหม่จากหน้านี้ ให้เปลี่ยนเป็น &quot;ฟรี&quot; ในหน้าสมาชิก ห้ามทำกับครูที่จ่ายรายคนหรือ Founder</p>
      </section>
    </div>
  );
}
