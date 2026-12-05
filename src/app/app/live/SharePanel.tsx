"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Backpack, Check, Copy, ExternalLink, Globe2, Link2, Link2Off, Lock, Send, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import { HomeworkForm } from "@/components/live/HomeworkForm";
import { trackEvent } from "@/lib/analytics";
import type { LiveQuizSet } from "@/lib/liveQuiz";
import { shareLiveQuizSet } from "@/lib/liveQuizData";
import {
  LIBRARY_GRADES,
  LIBRARY_SUBJECTS,
  REJECT_REASON_TEXT,
  SUBJECT_INFO,
  gradeLabel,
  isLibraryGrade,
  isLibrarySubject,
  libraryStatus,
  submitToLibrary,
  withdrawFromLibrary,
  type LibraryGrade,
  type LibrarySubject,
  type MyLibraryEntry,
} from "@/lib/liveQuizLibrary";
import { liveText, type LiveLang, type LiveText } from "@/lib/liveQuizText";
import { libraryPath, sharedSetPath } from "@/lib/libraryShare";

/** The private link to a set, in the teacher's language: /s/<code> or /en/s/<code>. */
export function shareUrl(code: string, lang: LiveLang = "th"): string {
  const origin = typeof window === "undefined" ? "https://kruaorry.com" : window.location.origin;
  return `${origin}${sharedSetPath(code, lang)}`;
}

type Way = "private" | "library" | "students";

function PrivateLink({
  t,
  lang,
  supabase,
  set,
  onChange,
}: {
  t: LiveText;
  lang: LiveLang;
  supabase: SupabaseClient;
  set: LiveQuizSet;
  onChange: (code: string | null) => void;
}) {
  const code = set.shareCode ?? null;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const url = code ? shareUrl(code, lang) : "";

  useEffect(() => {
    if (!url) return;
    let active = true;
    QRCode.toDataURL(url, { margin: 1, width: 200, color: { dark: "#1d1640", light: "#ffffff" } })
      .then((data) => { if (active) setQr(data); })
      .catch(() => { if (active) setQr(null); });
    return () => { active = false; };
  }, [url]);

  const toggle = async (on: boolean) => {
    setBusy(true);
    setMessage(null);
    const result = await shareLiveQuizSet(supabase, set.id, on);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.code === "missing" ? t.missing : t.shareError);
      return;
    }
    if (on) trackEvent("share_link_create");
    else setMessage(t.shareStopped);
    setCopied(false);
    onChange(result.value);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const lineHref = `https://line.me/R/msg/text/?${encodeURIComponent(`${set.title}\n${url}`)}`;

  return (
    <div className="kru-live-way__body">
      <p className="kru-live-hint">{t.shareIntro}</p>
      {code ? (
        <>
          <p className="kru-live-share__on"><Link2 size={18} aria-hidden="true" /> {t.shareOn}</p>
          <div className="kru-live-share__link">
            <input className="kru-input" value={url} readOnly aria-label={t.shareTitle} onFocus={(event) => event.target.select()} />
            <Button icon={copied ? Check : Copy} onClick={copy}>{copied ? t.shareCopied : t.shareCopy}</Button>
          </div>
          <div className="kru-live-share__more">
            <a className="kru-btn kru-btn--secondary" href={lineHref} target="_blank" rel="noopener noreferrer">{t.shareLine}</a>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr && <img src={qr} alt={t.shareQr} width={120} height={120} className="kru-live-share__qr" />}
          </div>
          <div className="kru-live-picker__foot">
            <Button variant="ghost" icon={Link2Off} onClick={() => toggle(false)} loading={busy}>{t.shareStop}</Button>
          </div>
        </>
      ) : (
        <div>
          <Button icon={Link2} onClick={() => toggle(true)} loading={busy}>{t.shareMake}</Button>
        </div>
      )}
      {message && <p className="kru-live-hint" role="status">{message}</p>}
    </div>
  );
}

function LibraryForm({
  t,
  lang,
  supabase,
  set,
  entry,
  onLibraryChange,
}: {
  t: LiveText;
  lang: LiveLang;
  supabase: SupabaseClient;
  set: LiveQuizSet;
  entry: MyLibraryEntry | null;
  onLibraryChange: (entry: MyLibraryEntry | null, subject?: LibrarySubject, grade?: LibraryGrade) => void;
}) {
  const startSubject = entry?.subject ?? (isLibrarySubject(set.subject) ? set.subject : null);
  const startGrade = entry?.grade ?? (isLibraryGrade(set.grade) ? set.grade : null);
  const [subject, setSubject] = useState<LibrarySubject | "">(startSubject ?? "");
  const [grade, setGrade] = useState<LibraryGrade | "">(startGrade ?? "");
  const [showName, setShowName] = useState(entry ? entry.creatorName !== null : true);
  const [name, setName] = useState(entry?.creatorName ?? "");
  const [busy, setBusy] = useState<"send" | "withdraw" | null>(null);
  const [message, setMessage] = useState<{ text: string; warn: boolean } | null>(null);

  const status = entry ? libraryStatus(entry) : null;
  const changedSinceApproval = Boolean(
    entry?.published && entry.approvedAt && status === "published" && new Date(set.updatedAt).getTime() > new Date(entry.approvedAt).getTime(),
  );

  const send = async () => {
    if (!subject || !grade) {
      setMessage({ text: t.libNeedSubject, warn: true });
      return;
    }
    setBusy("send");
    setMessage(null);
    const creatorName = showName && name.trim() ? name.trim() : null;
    const result = await submitToLibrary(supabase, { setId: set.id, subject, grade, creatorName });
    setBusy(null);
    if (!result.ok) {
      setMessage({ text: result.code === "missing" ? t.missing : t.shareError, warn: true });
      return;
    }
    trackEvent("library_submit", { update: Boolean(entry?.published) });
    setMessage({ text: t.libSent, warn: false });
    onLibraryChange({
      setId: set.id,
      code: result.value,
      published: entry?.published ?? false,
      hidden: entry?.hidden ?? false,
      reviewStatus: "pending",
      rejectReason: null,
      rejectNote: null,
      approvedAt: entry?.approvedAt ?? null,
      subject,
      grade,
      creatorName,
      plays: entry?.plays ?? 0,
      likes: entry?.likes ?? 0,
    }, subject, grade);
  };

  const withdraw = async () => {
    setBusy("withdraw");
    setMessage(null);
    const result = await withdrawFromLibrary(supabase, set.id);
    setBusy(null);
    if (!result.ok) {
      setMessage({ text: t.shareError, warn: true });
      return;
    }
    setMessage({ text: t.libWithdrawn, warn: false });
    onLibraryChange(null);
  };

  const sendLabel = status === "rejected" ? t.libSubmitAgain : entry?.published ? t.libSubmitUpdate : t.libSubmit;

  return (
    <div className="kru-live-way__body">
      {entry && status && (
        <div className={`kru-live-libstatus kru-live-libstatus--${status}`} role="status">
          <b>{status === "pending" ? t.libPending : status === "rejected" ? t.libRejected : status === "hidden" ? t.libHidden : t.libPublished}</b>
          {status === "pending" && <p>{t.libPendingHint}</p>}
          {status === "rejected" && (
            <p>
              {entry.rejectReason ? REJECT_REASON_TEXT[entry.rejectReason][lang] : ""}
              {entry.rejectNote ? ` · ${entry.rejectNote}` : ""}
              <br />{t.libRejectedHint}
            </p>
          )}
          {entry.published && (
            <p>
              {t.libStats(entry.plays, entry.likes)} ·{" "}
              <a href={libraryPath(entry.code, lang)} target="_blank" rel="noopener noreferrer">{t.libOpen} <ExternalLink size={13} aria-hidden="true" /></a>
            </p>
          )}
          {changedSinceApproval && <p>{t.libChanged}</p>}
        </div>
      )}

      <div className="kru-live-libform">
        <label>
          <span>{t.libSubject}</span>
          <select className="kru-input" value={subject} onChange={(event) => setSubject(isLibrarySubject(event.target.value) ? event.target.value : "")}>
            <option value="">{t.libChoose}</option>
            {LIBRARY_SUBJECTS.map((value) => <option key={value} value={value}>{SUBJECT_INFO[value].pic} {SUBJECT_INFO[value][lang]}</option>)}
          </select>
        </label>
        <label>
          <span>{t.libGrade}</span>
          <select className="kru-input" value={grade} onChange={(event) => setGrade(isLibraryGrade(event.target.value) ? event.target.value : "")}>
            <option value="">{t.libChoose}</option>
            {LIBRARY_GRADES.map((value) => <option key={value} value={value}>{gradeLabel(value, lang)}</option>)}
          </select>
        </label>
        <label className="kru-live-libform__toggle">
          <input type="checkbox" checked={showName} onChange={(event) => setShowName(event.target.checked)} />
          <span>{t.libShowName}</span>
        </label>
        {showName && (
          <label className="kru-live-libform__wide">
            <span>{t.libName}</span>
            <input className="kru-input" value={name} maxLength={40} placeholder={t.libNamePlaceholder} onChange={(event) => setName(event.target.value)} />
          </label>
        )}
      </div>
      <p className="kru-live-libnote">{t.libReviewNote}</p>
      <div className="kru-live-share__more">
        <Button icon={Send} onClick={send} loading={busy === "send"} disabled={busy !== null}>{sendLabel}</Button>
        {entry && <Button variant="ghost" onClick={withdraw} loading={busy === "withdraw"} disabled={busy !== null}>{t.libWithdraw}</Button>}
      </div>
      {message && <p className={`kru-live-hint${message.warn ? " kru-live-hint--warn" : ""}`} role="status">{message.text}</p>}
    </div>
  );
}

/** The share window: a private link, the "เกมจากเพื่อนครู" library, or homework for students. */
export function SharePanel({
  supabase,
  set,
  lang,
  entry,
  onChange,
  onLibraryChange,
  onClose,
}: {
  supabase: SupabaseClient;
  set: LiveQuizSet;
  lang: LiveLang;
  entry: MyLibraryEntry | null;
  onChange: (code: string | null) => void;
  onLibraryChange: (entry: MyLibraryEntry | null, subject?: LibrarySubject, grade?: LibraryGrade) => void;
  onClose: () => void;
}) {
  const t = liveText(lang);
  const [way, setWay] = useState<Way>(entry ? "library" : "private");

  const option = (value: Way, icon: React.ReactNode, title: string, hint: string, tone: string, soon = false) => (
    <button
      type="button"
      className={`kru-live-way${way === value ? " is-on" : ""}`}
      aria-pressed={way === value}
      onClick={() => setWay(value)}
    >
      <span className={`kru-live-way__icon kru-live-way__icon--${tone}`}>{icon}</span>
      <span className="kru-live-way__text">
        <b>{title}{soon && <em className="kru-live-way__soon">{t.comingSoon}</em>}</b>
        <small>{hint}</small>
      </span>
      {way === value && <Check size={20} className="kru-live-way__check" aria-hidden="true" />}
    </button>
  );

  return (
    <div className="kru-live-picker__backdrop" role="dialog" aria-modal="true" aria-label={t.shareTitle} onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
      <div className="kru-live-picker kru-live-share">
        <div className="kru-live-picker__head">
          <h2>{t.shareTitle}</h2>
          <button type="button" className="kru-live-icon" onClick={onClose} aria-label={t.close}><X size={20} aria-hidden="true" /></button>
        </div>
        <p className="kru-live-share__set"><b>{set.questions[0]?.pic ? `${set.questions[0].pic} ` : ""}{set.title}</b> · {t.sharedCount(set.questions.length)}</p>

        <div className="kru-live-ways">
          {option("private", <Lock size={22} aria-hidden="true" />, t.sharePrivate, t.sharePrivateHint, "purple")}
          {option("library", <Globe2 size={22} aria-hidden="true" />, t.shareLibrary, t.shareLibraryHint, "green")}
          {option("students", <Backpack size={22} aria-hidden="true" />, t.shareStudents, t.shareStudentsHint, "amber")}
        </div>

        {way === "private" && <PrivateLink t={t} lang={lang} supabase={supabase} set={set} onChange={onChange} />}
        {way === "library" && <LibraryForm t={t} lang={lang} supabase={supabase} set={set} entry={entry} onLibraryChange={onLibraryChange} />}
        {way === "students" && <div className="kru-live-way__body"><HomeworkForm supabase={supabase} source={{ setId: set.id }} title={set.title} lang={lang} /></div>}
      </div>
    </div>
  );
}
