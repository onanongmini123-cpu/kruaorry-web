"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ExternalLink, Eye, EyeOff, RefreshCw, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { choiceLetter } from "@/lib/liveQuizText";
import {
  REJECT_REASONS,
  REJECT_REASON_TEXT,
  REPORT_REASON_TEXT,
  SUBJECT_INFO,
  coverFromQuestions,
  gradeLabel,
  libraryOpenReports,
  libraryPublished,
  libraryQueue,
  resolveLibraryReport,
  reviewLibrarySet,
  setLibraryHidden,
  type OpenReport,
  type PublishedItem,
  type QueueItem,
  type RejectReason,
} from "@/lib/liveQuizLibrary";
import "./adminLibrary.css";
import { QuizImage } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";

type Tab = "queue" | "reports" | "published";

const dateTime = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateTime.format(date);
};

function Chips({ subject, grade }: Pick<QueueItem, "subject" | "grade">) {
  const info = SUBJECT_INFO[subject];
  return (
    <span className="kru-alib-chips">
      <b className={`kru-alib-tone-${info.tone}`}>{info.pic} {info.th}</b>
      <b>{gradeLabel(grade)}</b>
    </span>
  );
}

function QueueCard({ item, supabase, onDone }: { item: QueueItem; supabase: SupabaseClient; onDone: (message: string) => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState<RejectReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (approve: boolean) => {
    if (busy) return;
    if (!approve && !reason) return;
    setBusy(true);
    setError(null);
    const result = approve
      ? await reviewLibrarySet(supabase, item.setId, { approve: true })
      : await reviewLibrarySet(supabase, item.setId, { approve: false, reason: reason!, note });
    setBusy(false);
    if (!result.ok) {
      setError(result.code === "notfound" ? "ชุดนี้ถูกตรวจไปแล้วหรือเจ้าของถอนออก กดรีเฟรช" : "บันทึกไม่สำเร็จ ลองอีกครั้ง");
      return;
    }
    onDone(approve ? `อนุมัติ "${item.title}" แล้ว ขึ้นคลังทันที` : `แจ้งเจ้าของชุด "${item.title}" แล้ว`);
  };

  return (
    <article className="kru-alib-card">
      <header className="kru-alib-card__head">
        <span className="kru-alib-cover" aria-hidden="true">
          {coverFromQuestions(item.questions)
            ? <QuizImage path={coverFromQuestions(item.questions)} className="kru-alib-coverimg" />
            : item.questions.find((q) => q.pic)?.pic ?? SUBJECT_INFO[item.subject].pic}
        </span>
        <div>
          <Chips subject={item.subject} grade={item.grade} />
          <h2>{item.title}</h2>
          <p className="kru-alib-muted">
            {item.questions.length} ข้อ · ส่งเมื่อ {formatDate(item.submittedAt)} · {item.ownerName || "ไม่ระบุชื่อ"}{item.ownerEmail ? ` (${item.ownerEmail})` : ""}
          </p>
          <p className="kru-alib-muted">ชื่อที่โชว์ในคลัง: {item.creatorName ? <b>{item.creatorName}</b> : "ไม่โชว์ชื่อ"}</p>
          {item.isUpdate && <p className="kru-alib-flag">ฉบับแก้ไขของชุดที่อยู่ในคลังแล้ว{item.publishedTitle && item.publishedTitle !== item.title ? ` (เดิม: ${item.publishedTitle})` : ""} · ระหว่างนี้ฉบับเดิมยังอยู่ในคลัง</p>}
        </div>
      </header>

      <ol className="kru-alib-questions">
        {item.questions.map((question, index) => (
          <li key={index}>
            <p>{question.pic && !question.img && <span className="kru-alib-pic" aria-hidden="true">{question.pic}</span>}{question.text}</p>
            {question.img && <QuizImage path={question.img} className="kru-alib-photo" />}
            {question.snd && (
              <p className="kru-alib-sound">
                <SoundButton path={question.snd} label="ฟังเสียงคำถาม" stopLabel="หยุดเสียง" variant="mini" /> เสียงคำถาม{question.listen ? " · 🎧 ฝึกฟัง (เด็กไม่เห็นตัวหนังสือ)" : ""}
              </p>
            )}
            <ul>
              {question.choices.map((choice, choiceIndex) => (
                <li key={choiceIndex} className={choiceIndex === question.answer ? "is-answer" : ""}>
                  <b>{choiceLetter(choiceIndex, "th")}.</b> {question.imgs?.[choiceIndex] && <QuizImage path={question.imgs[choiceIndex]} className="kru-alib-img" />} {choice}{choiceIndex === question.answer ? " ✓" : ""}{question.snds?.[choiceIndex] && <SoundButton path={question.snds[choiceIndex]} label="ฟังเสียงตัวเลือก" stopLabel="หยุดเสียง" variant="mini" className="kru-alib-choicesound" />}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      {rejecting ? (
        <div className="kru-alib-reject">
          <p className="kru-alib-label">เหตุผลที่ยังไม่ผ่าน (เลือก 1 ข้อ)</p>
          <div className="kru-alib-reasons">
            {REJECT_REASONS.map((value) => (
              <button key={value} type="button" className={reason === value ? "is-on" : ""} aria-pressed={reason === value} onClick={() => setReason(value)}>
                {REJECT_REASON_TEXT[value].th}
              </button>
            ))}
          </div>
          <textarea value={note} onChange={(event) => setNote(event.target.value.slice(0, 500))} placeholder="บอกเพิ่มให้เจ้าของชุด (ไม่บังคับ) เช่น ข้อ 4 คำตอบที่ถูกคือ ข." aria-label="หมายเหตุถึงเจ้าของชุด" />
          <div className="kru-alib-actions">
            <button type="button" className="kru-btn kru-btn--danger" onClick={() => decide(false)} disabled={!reason || busy}>ยืนยัน ไม่อนุมัติ</button>
            <button type="button" className="kru-btn kru-btn--ghost" onClick={() => setRejecting(false)} disabled={busy}>ยกเลิก</button>
          </div>
        </div>
      ) : (
        <div className="kru-alib-actions">
          <button type="button" className="kru-btn kru-btn--primary" onClick={() => decide(true)} disabled={busy}><Check size={18} aria-hidden="true" /> อนุมัติ ขึ้นคลัง</button>
          <button type="button" className="kru-btn kru-btn--secondary" onClick={() => setRejecting(true)} disabled={busy}><X size={18} aria-hidden="true" /> ไม่อนุมัติ</button>
        </div>
      )}
      {error && <p className="kru-alib-error" role="alert">{error}</p>}
    </article>
  );
}

/** `client` is for local previews only; the page passes nothing and the browser client is used. */
export function AdminLibraryPanel({ client }: { client?: SupabaseClient } = {}) {
  const supabase = useMemo(() => client ?? createClient(), [client]);
  const [tab, setTab] = useState<Tab>("queue");
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [reports, setReports] = useState<OpenReport[] | null>(null);
  const [published, setPublished] = useState<PublishedItem[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Bumping the key reloads the three lists (after a decision or on "รีเฟรช").
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let active = true;
    void Promise.all([libraryQueue(supabase), libraryOpenReports(supabase), libraryPublished(supabase)]).then(([q, r, p]) => {
      if (!active) return;
      if (!q.ok || !r.ok || !p.ok) {
        const missing = [q, r, p].some((result) => !result.ok && result.code === "missing");
        setState(missing ? "missing" : "error");
        return;
      }
      setQueue(q.value);
      setReports(r.value);
      setPublished(p.value);
      setState("ready");
    });
    return () => { active = false; };
  }, [supabase, reloadKey]);

  const refresh = () => {
    setState("loading");
    setReloadKey((key) => key + 1);
  };

  const done = (message: string) => {
    setNotice(message);
    setReloadKey((key) => key + 1);
  };

  const hide = async (setId: string, hidden: boolean, title: string) => {
    setBusyId(setId);
    const result = await setLibraryHidden(supabase, setId, hidden);
    setBusyId(null);
    if (!result.ok) {
      setNotice("ทำรายการไม่สำเร็จ ลองอีกครั้ง");
      return;
    }
    done(hidden ? `นำ "${title}" ออกจากคลังแล้ว` : `นำ "${title}" กลับเข้าคลังแล้ว`);
  };

  const keep = async (report: OpenReport) => {
    setBusyId(report.reportId);
    const result = await resolveLibraryReport(supabase, report.reportId);
    setBusyId(null);
    if (!result.ok) {
      setNotice("ทำรายการไม่สำเร็จ ลองอีกครั้ง");
      return;
    }
    done(`ปิดรายงานของ "${report.title}" แล้ว ชุดยังอยู่ในคลัง`);
  };

  const reportSets = new Set((reports ?? []).map((report) => report.setId)).size;

  return (
    <div className="kru-alib">
      <header className="kru-alib-top">
        <Link href="/admin" className="kru-alib-back"><ChevronLeft size={18} aria-hidden="true" /> หลังบ้าน</Link>
        <h1>เกมจากเพื่อนครู</h1>
        <div className="kru-alib-top__actions">
          <Link href="/games" target="_blank" className="kru-btn kru-btn--ghost kru-btn--sm"><ExternalLink size={16} aria-hidden="true" /> ดูคลัง</Link>
          <button type="button" className="kru-btn kru-btn--secondary kru-btn--sm" onClick={refresh}><RefreshCw size={16} aria-hidden="true" /> รีเฟรช</button>
        </div>
      </header>

      <nav className="kru-alib-tabs" aria-label="รายการ">
        <button type="button" className={tab === "queue" ? "is-on" : ""} onClick={() => setTab("queue")}>รอตรวจ <span>{queue?.length ?? "–"}</span></button>
        <button type="button" className={tab === "reports" ? "is-on" : ""} onClick={() => setTab("reports")}>ถูกรายงาน <span>{reports ? reportSets : "–"}</span></button>
        <button type="button" className={tab === "published" ? "is-on" : ""} onClick={() => setTab("published")}>อยู่ในคลัง <span>{published?.length ?? "–"}</span></button>
      </nav>

      {notice && <p className="kru-alib-notice" role="status">{notice} <button type="button" onClick={() => setNotice(null)} aria-label="ปิด"><X size={14} aria-hidden="true" /></button></p>}
      {state === "loading" && <p className="kru-alib-muted">กำลังโหลด…</p>}
      {state === "missing" && <p className="kru-alib-error">ฐานข้อมูลยังไม่มีคลังนี้ (ต้องลง migration 071 ก่อน)</p>}
      {state === "error" && <p className="kru-alib-error">โหลดไม่สำเร็จ <button type="button" className="kru-btn kru-btn--ghost kru-btn--sm" onClick={refresh}>ลองอีกครั้ง</button></p>}

      {state === "ready" && tab === "queue" && (
        queue && queue.length > 0 ? (
          <div className="kru-alib-list">
            {queue.map((item) => <QueueCard key={`${item.setId}-${item.submittedAt}`} item={item} supabase={supabase} onDone={done} />)}
          </div>
        ) : <p className="kru-alib-empty">ไม่มีชุดรอตรวจ 🎉</p>
      )}

      {state === "ready" && tab === "reports" && (
        reports && reports.length > 0 ? (
          <ul className="kru-alib-rows">
            {reports.map((report) => (
              <li key={report.reportId} className="kru-alib-row">
                <div>
                  <a href={`/games/${report.code}`} target="_blank" rel="noopener noreferrer"><b>{report.title}</b> <ExternalLink size={13} aria-hidden="true" /></a>
                  <p className="kru-alib-muted">{REPORT_REASON_TEXT[report.reason]}{report.note ? ` · "${report.note}"` : ""} · {formatDate(report.createdAt)}</p>
                </div>
                <div className="kru-alib-actions">
                  <button type="button" className="kru-btn kru-btn--secondary kru-btn--sm" onClick={() => keep(report)} disabled={busyId !== null}>เก็บไว้ ปิดรายงาน</button>
                  <button type="button" className="kru-btn kru-btn--danger kru-btn--sm" onClick={() => hide(report.setId, true, report.title)} disabled={busyId !== null}><EyeOff size={16} aria-hidden="true" /> นำออกจากคลัง</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="kru-alib-empty">ไม่มีรายงานค้าง</p>
      )}

      {state === "ready" && tab === "published" && (
        published && published.length > 0 ? (
          <ul className="kru-alib-rows">
            {published.map((item) => (
              <li key={item.setId} className={`kru-alib-row${item.hidden ? " is-hidden" : ""}`}>
                <div>
                  <a href={`/games/${item.code}`} target="_blank" rel="noopener noreferrer"><b>{item.title}</b> <ExternalLink size={13} aria-hidden="true" /></a>
                  <p className="kru-alib-muted">
                    <Chips subject={item.subject} grade={item.grade} /> {item.questionCount} ข้อ · เล่น {item.plays} · ถูกใจ {item.likes}
                    {item.openReports > 0 ? ` · รายงาน ${item.openReports}` : ""}{item.hidden ? " · ถูกนำออกอยู่" : ""}
                  </p>
                </div>
                <div className="kru-alib-actions">
                  {item.hidden ? (
                    <button type="button" className="kru-btn kru-btn--secondary kru-btn--sm" onClick={() => hide(item.setId, false, item.title)} disabled={busyId !== null}><Eye size={16} aria-hidden="true" /> นำกลับเข้าคลัง</button>
                  ) : (
                    <button type="button" className="kru-btn kru-btn--ghost kru-btn--sm" onClick={() => hide(item.setId, true, item.title)} disabled={busyId !== null}><EyeOff size={16} aria-hidden="true" /> นำออก</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="kru-alib-empty">ยังไม่มีชุดในคลัง</p>
      )}
    </div>
  );
}
