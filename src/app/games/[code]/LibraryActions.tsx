"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Copy, Flag, Heart, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { trackEvent } from "@/lib/analytics";
import {
  REPORT_REASONS,
  countLibraryPlay,
  likeLibrarySet,
  reportLibrarySet,
  type ReportReason,
} from "@/lib/liveQuizLibrary";
import { libraryText } from "@/lib/libraryText";
import { libraryPath, librarySigninHref } from "@/lib/libraryShare";
import type { LiveLang } from "@/lib/liveQuizText";
import type { WorksheetAccess } from "@/lib/libraryWorksheetAccess";
import { ShareButton } from "./ShareSheet";
import { WorksheetLockNote } from "./WorksheetLockNote";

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
  worksheet,
  lang = "th",
}: {
  code: string;
  title: string;
  cover: string;
  liked: boolean;
  likes: number;
  authenticated: boolean;
  copy: CopyOffer | null;
  /**
   * May this visitor open the worksheet (checked on the server)? Without the plan the print button
   * stays, and shows "ใบงานสำหรับ Teacher Pro" here instead of opening the worksheet. The worksheet
   * page checks again on the server, so this only saves a trip.
   */
  worksheet: WorksheetAccess;
  lang?: LiveLang;
}) {
  const t = libraryText(lang);
  const supabase = useMemo(() => createClient(), []);
  const [liked, setLiked] = useState(initialLiked);
  const [likes, setLikes] = useState(initialLikes);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [printNote, setPrintNote] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<{ text: string; warn: boolean } | null>(null);
  const loginHref = librarySigninHref(code, lang);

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
      setMessage({ text: result.code === "signin" ? t.likeSignin : t.likeFailed, warn: true });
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
      setMessage({ text: t.reportFailed, warn: true });
      return;
    }
    trackEvent("library_report", { reason });
    setReporting(false);
    setReason(null);
    setNote("");
    setMessage({ text: t.reportThanks, warn: false });
  };

  return (
    <>
      <div className="kru-fg-actions">
        <ShareButton code={code} title={title} cover={cover} lang={lang} />
        {authenticated ? (
          <button type="button" className="kru-btn kru-btn--secondary kru-fg-like" aria-pressed={liked} onClick={toggleLike} disabled={busy}>
            <Heart size={18} aria-hidden="true" /> {liked ? t.liked : t.like} · {likes}
          </button>
        ) : (
          <Link href={loginHref} className="kru-btn kru-btn--secondary kru-fg-like" aria-pressed={false}>
            <Heart size={18} aria-hidden="true" /> {t.like} · {likes}
          </Link>
        )}
        {worksheet === "allowed" ? (
          <Link href={`${libraryPath(code, lang)}/print`} className="kru-btn kru-btn--secondary">
            <Printer size={18} aria-hidden="true" /> {t.print}
          </Link>
        ) : (
          <button type="button" className="kru-btn kru-btn--secondary" aria-expanded={printNote} aria-controls="kru-fg-print-note" onClick={() => { setPrintNote((open) => !open); if (!printNote) trackEvent("worksheet_print", { slug: `library-${code}`, stage: "locked" }); }}>
            <Printer size={18} aria-hidden="true" /> {t.print}
          </button>
        )}
        {copy && (
          <Link href={copy.href} className="kru-btn kru-btn--primary" onClick={() => trackEvent("shared_set_copy", { stage: "click", authenticated })}>
            <Copy size={18} aria-hidden="true" /> {copy.label}
          </Link>
        )}
        {authenticated ? (
          <button type="button" className="kru-btn kru-btn--ghost" onClick={() => setReporting((open) => !open)} aria-expanded={reporting}>
            <Flag size={18} aria-hidden="true" /> {t.report}
          </button>
        ) : null}
      </div>
      {printNote && worksheet !== "allowed" && (
        <div id="kru-fg-print-note" className="kru-fg-actions-note">
          <WorksheetLockNote code={code} lang={lang} access={worksheet} retryHref={`${libraryPath(code, lang)}/print`} headingLevel={3} />
        </div>
      )}
      {copy?.note && <p className="kru-fg-note">{copy.note}</p>}
      {reporting && (
        <div className="kru-fg-report">
          <fieldset>
            <legend>{t.reportQuestion}</legend>
            {REPORT_REASONS.map((value) => (
              <label key={value} className="kru-fg-pick">
                <input type="radio" name="report-reason" value={value} checked={reason === value} onChange={() => setReason(value)} />
                {t.reportReasons[value]}
              </label>
            ))}
          </fieldset>
          <textarea value={note} onChange={(event) => setNote(event.target.value.slice(0, 500))} placeholder={t.reportPlaceholder} aria-label={t.reportNoteLabel} />
          <div className="kru-fg-actions">
            <button type="button" className="kru-btn kru-btn--primary" onClick={sendReport} disabled={!reason || busy}>{t.sendReport}</button>
            <button type="button" className="kru-btn kru-btn--ghost" onClick={() => setReporting(false)}>{t.cancel}</button>
          </div>
        </div>
      )}
      {message && <p className={`kru-fg-msg${message.warn ? " kru-fg-msg--warn" : ""}`} role="status">{message.text}</p>}
    </>
  );
}
