"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Copy, Flag, Heart, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { trackEvent } from "@/lib/analytics";
import {
  REPORT_REASONS,
  REPORT_REASON_TEXT,
  countLibraryPlay,
  likeLibrarySet,
  reportLibrarySet,
  type ReportReason,
} from "@/lib/liveQuizLibrary";
import { ShareButton } from "./ShareSheet";

export interface CopyOffer {
  href: string;
  label: string;
  note: string | null;
}

/** Share, like, print, copy and report for one library set. Counts one play per visit. */
export function LibraryActions({
  code,
  title,
  cover,
  liked: initialLiked,
  likes: initialLikes,
  authenticated,
  copy,
}: {
  code: string;
  title: string;
  cover: string;
  liked: boolean;
  likes: number;
  authenticated: boolean;
  copy: CopyOffer | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [liked, setLiked] = useState(initialLiked);
  const [likes, setLikes] = useState(initialLikes);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<{ text: string; warn: boolean } | null>(null);
  const loginHref = `/login?next=${encodeURIComponent(`/games/${code}`)}`;

  useEffect(() => {
    const key = `kru-fg-played:${code}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Private mode: count anyway.
    }
    void countLibraryPlay(supabase, code);
  }, [supabase, code]);

  const toggleLike = async () => {
    if (busy) return;
    setBusy(true);
    const next = !liked;
    const result = await likeLibrarySet(supabase, code, next);
    setBusy(false);
    if (!result.ok) {
      setMessage({ text: result.code === "signin" ? "เข้าสู่ระบบก่อนกดถูกใจนะคะ" : "กดถูกใจไม่สำเร็จ ลองอีกครั้ง", warn: true });
      return;
    }
    setLiked(next);
    setLikes(result.value);
    trackEvent("library_like", { on: next });
  };

  const sendReport = async () => {
    if (!reason || busy) return;
    setBusy(true);
    const result = await reportLibrarySet(supabase, code, reason, note);
    setBusy(false);
    if (!result.ok) {
      setMessage({ text: "ส่งรายงานไม่สำเร็จ ลองอีกครั้ง", warn: true });
      return;
    }
    trackEvent("library_report", { reason });
    setReporting(false);
    setReason(null);
    setNote("");
    setMessage({ text: "ขอบคุณค่ะ ครูอรรี่จะตรวจชุดนี้ให้", warn: false });
  };

  return (
    <>
      <div className="kru-fg-actions">
        <ShareButton code={code} title={title} cover={cover} />
        {authenticated ? (
          <button type="button" className="kru-btn kru-btn--secondary kru-fg-like" aria-pressed={liked} onClick={toggleLike} disabled={busy}>
            <Heart size={18} aria-hidden="true" /> {liked ? "ถูกใจแล้ว" : "ถูกใจ"} · {likes}
          </button>
        ) : (
          <Link href={loginHref} className="kru-btn kru-btn--secondary kru-fg-like" aria-pressed={false}>
            <Heart size={18} aria-hidden="true" /> ถูกใจ · {likes}
          </Link>
        )}
        <Link href={`/games/${code}/print`} className="kru-btn kru-btn--secondary">
          <Printer size={18} aria-hidden="true" /> พิมพ์ใบงาน
        </Link>
        {copy && (
          <Link href={copy.href} className="kru-btn kru-btn--primary" onClick={() => trackEvent("shared_set_copy", { stage: "click", authenticated })}>
            <Copy size={18} aria-hidden="true" /> {copy.label}
          </Link>
        )}
        {authenticated ? (
          <button type="button" className="kru-btn kru-btn--ghost" onClick={() => setReporting((open) => !open)} aria-expanded={reporting}>
            <Flag size={18} aria-hidden="true" /> รายงาน
          </button>
        ) : null}
      </div>
      {copy?.note && <p className="kru-fg-note">{copy.note}</p>}
      {reporting && (
        <div className="kru-fg-report">
          <fieldset>
            <legend>ชุดนี้มีปัญหาอะไรคะ?</legend>
            {REPORT_REASONS.map((value) => (
              <label key={value} className="kru-fg-pick">
                <input type="radio" name="report-reason" value={value} checked={reason === value} onChange={() => setReason(value)} />
                {REPORT_REASON_TEXT[value]}
              </label>
            ))}
          </fieldset>
          <textarea value={note} onChange={(event) => setNote(event.target.value.slice(0, 500))} placeholder="บอกเพิ่มได้ เช่น ข้อ 3 เฉลยผิด (ไม่บังคับ)" aria-label="รายละเอียดเพิ่มเติม" />
          <div className="kru-fg-actions">
            <button type="button" className="kru-btn kru-btn--primary" onClick={sendReport} disabled={!reason || busy}>ส่งรายงาน</button>
            <button type="button" className="kru-btn kru-btn--ghost" onClick={() => setReporting(false)}>ยกเลิก</button>
          </div>
        </div>
      )}
      {message && <p className={`kru-fg-msg${message.warn ? " kru-fg-msg--warn" : ""}`} role="status">{message.text}</p>}
    </>
  );
}
