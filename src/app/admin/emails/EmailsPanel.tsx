"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { friendlyErrorMessage, GENERIC_LOAD_ERROR } from "@/lib/userMessages";
import {
  EMAIL_KIND_LABEL, EMAIL_STATUS_LABEL, groupPreview, parsePreview, parseQueue, reasonText,
  type PreviewItem, type QueueItem,
} from "@/lib/memberEmails";
import styles from "../ownerPanel.module.css";

const when = (ts: string | null) => (ts ? new Date(ts).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }) : "—");

export function EmailsPanel() {
  const supabase = useMemo(() => createClient(), []);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewItem[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    const [status, prev, q] = await Promise.all([
      supabase.rpc("owner_lifecycle_emails_status"),
      supabase.rpc("owner_lifecycle_email_preview"),
      supabase.rpc("owner_member_email_queue"),
    ]);
    const failure = status.error ?? prev.error ?? q.error;
    if (failure) {
      setMessage(/function|schema cache|does not exist/i.test(failure.message)
        ? "ยังไม่ได้ติดตั้งฐานข้อมูลส่วนนี้ (migration 094) — ใช้งานได้หลัง apply แล้ว"
        : friendlyErrorMessage(failure, GENERIC_LOAD_ERROR));
    } else {
      const row = (Array.isArray(status.data) ? status.data[0] : status.data) as { enabled?: boolean; started_at?: string | null } | null;
      setEnabled(row?.enabled === true);
      setStartedAt(row?.started_at ?? null);
      setPreview(parsePreview(prev.data));
      setQueue(parseQueue(q.data));
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const groups = useMemo(() => groupPreview(preview), [preview]);
  const dueNow = preview.length;

  const flip = async (next: boolean) => {
    if (saving || enabled === null) return;
    if (next && !window.confirm(
      `เปิดอีเมลอัตโนมัติ?\nรอบแรกจะส่ง ${dueNow.toLocaleString("th-TH")} ฉบับ (ตามตารางด้านล่าง) ในช่วง 08:00–20:59 · คนละไม่เกิน 1 ฉบับต่อ 24 ชม.`,
    )) return;
    setSaving(true);
    const { error } = await supabase.rpc("owner_set_lifecycle_emails", { p_enabled: next });
    setSaving(false);
    if (error) {
      setMessage(friendlyErrorMessage(error, "เปลี่ยนสวิตช์ไม่สำเร็จ ลองอีกครั้ง"));
      return;
    }
    await load();
  };

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div>
          <Link href="/admin" className={styles.back}>← กลับหน้าแอดมิน</Link>
          <h1>อีเมลอัตโนมัติ</h1>
          <p className={styles.muted}>ส่งเฉพาะ 08:00–20:59 · คนละไม่เกิน 1 ฉบับต่อ 24 ชม.</p>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={() => void load()} disabled={loading}>รีเฟรช</button>
        </div>
      </header>

      {message && <p role="alert" className={styles.warning}>{message}</p>}

      <section className={styles.panel} aria-label="สวิตช์อีเมลอัตโนมัติ">
        <div className={styles.row}>
          <div>
            <h2>อีเมลอัตโนมัติ</h2>
            <span className={enabled ? styles.badgeOn : styles.badgeOff}>{enabled === null ? "กำลังโหลด…" : enabled ? "เปิดอยู่" : "ปิดอยู่"}</span>
            {startedAt ? <p className={styles.muted}>เปิดครั้งแรกเมื่อ {when(startedAt)} (อีเมลที่ผูกกับเวลาเริ่มจะนับจากวันนี้เป็นต้นไป)</p> : null}
          </div>
          <button
            type="button"
            className={enabled ? styles.button : styles.buttonPrimary}
            disabled={loading || saving || enabled === null}
            onClick={() => void flip(!enabled)}
          >
            {saving ? "กำลังบันทึก…" : enabled ? "ปิดอีเมลอัตโนมัติ" : "เปิดอีเมลอัตโนมัติ"}
          </button>
        </div>
        <p className={styles.muted}>ปิด = หยุดทั้งหมดของอีเมลแนะนำ (ไม่เข้าคิวใหม่ ไม่ส่งที่ค้าง) · อีเมล “เปิดสิทธิ์แล้ว” ยังส่งตามปกติ</p>
      </section>

      <section className={styles.panel} aria-label="ถ้าเปิดตอนนี้จะส่งอะไร">
        <h2>ถ้าเปิดตอนนี้จะส่งอะไร ({dueNow.toLocaleString("th-TH")} ฉบับ)</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>ชนิดอีเมล</th><th className={styles.num}>จำนวน</th><th>รายชื่อ</th></tr></thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.kind}>
                  <th scope="row">{group.label}</th>
                  <td className={styles.num}>{group.count.toLocaleString("th-TH")}</td>
                  <td>
                    {group.people.length === 0 ? <span className={styles.muted}>—</span> : (
                      <ul className={styles.names}>
                        {group.people.slice(0, 30).map((person, index) => (
                          <li key={`${group.kind}-${index}`}>{person.fullName ?? "(ไม่ระบุชื่อ)"} · {person.emailMasked ?? "—"}</li>
                        ))}
                        {group.people.length > 30 ? <li>และอีก {group.people.length - 30} ราย</li> : null}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel} aria-label="คิวอีเมลล่าสุด">
        <h2>คิวล่าสุด (50 แถว)</h2>
        {queue.length === 0 ? <p className={styles.muted}>ยังไม่มีอีเมลในคิว</p> : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>ชนิด</th><th>สถานะ</th><th>เวลา</th><th>เหตุผลที่ยังไม่ส่ง</th></tr></thead>
              <tbody>
                {queue.map((item, index) => (
                  <tr key={`${item.createdAt}-${index}`}>
                    <th scope="row">
                      {EMAIL_KIND_LABEL[item.kind] ?? item.kind}{item.isTest ? " (ทดสอบ)" : ""}
                      <span className={styles.sub}>{item.emailMasked ?? ""}</span>
                    </th>
                    <td>{EMAIL_STATUS_LABEL[item.status] ?? item.status}</td>
                    <td>{when(item.sentAt ?? item.createdAt)}</td>
                    <td>{item.status === "sent" ? "" : reasonText(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
