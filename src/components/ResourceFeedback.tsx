"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Flag, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { createClient } from "@/lib/supabase/client";
import { LINE_OA_URL } from "@/lib/config";
import { collectIssueContext } from "@/lib/issueContext";
import { issueOptions } from "@/lib/resourceIssues";
import { fetchResourceIssueContextReadiness } from "@/lib/membershipSchemaReadiness";
import {
  deleteMyResourceReview,
  fetchMyResourceReview,
  fetchResourceReviews,
  submitResourceIssue,
  upsertMyResourceReview,
  type ResourceIssueCategory,
  type ResourceReview,
} from "@/lib/data";

type Props = {
  /** "en" on the English member area (/en/app). */
  lang?: "th" | "en";
  resourceId: string;
  authenticated: boolean;
  canInteract: boolean;
  initialAverage?: number | null;
  initialCount?: number;
};

/* The words of this section: Thai exactly as before, and English for /en/app (เว็บ 2 ภาษา). */
const FEEDBACK_TH = {
  reviewLength: "รีวิวต้องมี 3–1,000 ตัวอักษร",
  reviewSaved: "บันทึกรีวิวแล้ว และส่งให้ทีมงานตรวจสอบก่อนเผยแพร่",
  confirmDelete: "ต้องการลบรีวิวของคุณใช่ไหม",
  reviewDeleted: "ลบรีวิวแล้ว",
  reportLength: "กรุณาอธิบายปัญหา 5–1,000 ตัวอักษร",
  reportSent: "ส่งรายงานให้แอดมินแล้ว ขอบคุณที่ช่วยแจ้งปัญหาค่ะ",
  title: "รีวิวจากสมาชิก",
  noScore: "ยังไม่มีคะแนน",
  score: (average: string, count: number) => `${average} จาก 5 · ${count} รีวิว`,
  problem: "พบปัญหา?",
  problemLine: "พบปัญหา? แจ้งทาง LINE",
  reportTitle: " แจ้งปัญหาเกี่ยวกับสื่อนี้",
  reportType: "ประเภทปัญหา",
  reportDetails: "รายละเอียด",
  reportPlaceholder: "บอกอาการที่พบ เพื่อให้ทีมงานตรวจสอบได้เร็วขึ้น",
  sendReport: "ส่งรายงาน",
  cancel: "ยกเลิก",
  editRating: "แก้ไขคะแนนของคุณ",
  rate: "ให้คะแนนสื่อนี้",
  stars: (n: number) => `${n} ดาว`,
  yourReview: "รีวิวของคุณ",
  reviewPlaceholder: "สื่อนี้ช่วยในการสอนอย่างไร",
  saveEdit: "บันทึกการแก้ไข",
  sendReview: "ส่งรีวิว",
  deleteReview: "ลบรีวิว",
  signInFirst: "เข้าสู่ระบบและมีสิทธิ์ใช้สื่อนี้ก่อน จึงจะให้คะแนนหรือรายงานปัญหาได้",
  noAccess: "บัญชีของคุณยังไม่มีสิทธิ์ใช้สื่อนี้ จึงยังเขียนรีวิวไม่ได้",
  context: "รีวิวที่ผ่านการดูแลจะแสดงต่อสาธารณะในชื่อกลาง “สมาชิก KruAorry” โดยไม่เปิดเผยชื่อหรือรูปโปรไฟล์ ส่วนการเขียนรีวิวและรายงานปัญหาสงวนไว้สำหรับสมาชิกที่เข้าสู่ระบบและมีสิทธิ์ใช้สื่อนี้",
  loading: "กำลังโหลดรีวิว...",
  empty: "ยังไม่มีรีวิว เป็นคนแรกที่แชร์ประสบการณ์ใช้สื่อนี้ได้เลย",
  showing: (shown: number, total: number) => `แสดง ${shown} รีวิวล่าสุด จากทั้งหมด ${total} รีวิว`,
  /** English pages only: the shared helpers return their own Thai message. */
  saveFailed: "",
  reportFailed: "",
  reviewerName: (name: string) => name,
};

const FEEDBACK_EN: typeof FEEDBACK_TH = {
  reviewLength: "A review needs 3 to 1,000 characters.",
  reviewSaved: "Review saved. The team checks it before it is published.",
  confirmDelete: "Delete your review?",
  reviewDeleted: "Review deleted.",
  reportLength: "Please describe the problem in 5 to 1,000 characters.",
  reportSent: "Your report was sent to the team. Thank you for letting us know.",
  title: "Reviews from members",
  noScore: "No ratings yet",
  score: (average: string, count: number) => `${average} out of 5 · ${count} ${count === 1 ? "review" : "reviews"}`,
  problem: "Found a problem?",
  problemLine: "Found a problem? Tell us on LINE",
  reportTitle: " Report a problem with this resource",
  reportType: "Problem",
  reportDetails: "Details",
  reportPlaceholder: "Tell us what happened so the team can check it quickly",
  sendReport: "Send report",
  cancel: "Cancel",
  editRating: "Change your rating",
  rate: "Rate this resource",
  stars: (n: number) => `${n} ${n === 1 ? "star" : "stars"}`,
  yourReview: "Your review",
  reviewPlaceholder: "How did this resource help your teaching?",
  saveEdit: "Save changes",
  sendReview: "Send review",
  deleteReview: "Delete review",
  signInFirst: "Log in and have access to this resource to rate it or report a problem.",
  noAccess: "Your account doesn't have access to this resource yet, so you can't review it.",
  context: "Approved reviews are shown publicly as “KruAorry member”, without your name or picture. Only signed-in members with access to this resource can write reviews and report problems.",
  loading: "Loading reviews…",
  empty: "No reviews yet. Be the first to share how you used this resource.",
  showing: (shown: number, total: number) => `Showing the latest ${shown} of ${total} reviews`,
  saveFailed: "Something went wrong. Please try again.",
  reportFailed: "We couldn't send your report. Please try again.",
  reviewerName: (name: string) => (name === "สมาชิก KruAorry" ? "KruAorry member" : name),
};

/** A message in both languages, so one already on screen follows the in-place ไทย | English switch. */
type Words = Record<"th" | "en", string>;
const words = (pick: (d: typeof FEEDBACK_TH) => string): Words => ({ th: pick(FEEDBACK_TH), en: pick(FEEDBACK_EN) });

export function ResourceFeedback({
  lang = "th",
  resourceId,
  authenticated,
  canInteract,
  initialAverage = null,
  initialCount = 0,
}: Props) {
  const en = lang === "en";
  const T = en ? FEEDBACK_EN : FEEDBACK_TH;
  const supabase = useMemo(() => createClient(), []);
  const [reviews, setReviews] = useState<ResourceReview[]>([]);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [hasOwnReview, setHasOwnReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Words | null>(null);
  const [error, setError] = useState<Words | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<ResourceIssueCategory>("cannot_open");
  // Extra categories and automatic context need migration 054; until the
  // marker is seen the form offers exactly what an older database accepts.
  const [extendedReports, setExtendedReports] = useState(false);
  const [reportDetails, setReportDetails] = useState("");
  const [reporting, setReporting] = useState(false);
  const canSubmitFeedback = authenticated && canInteract;

  // Ask once the page is shown, so the category list is already final by the
  // time someone opens the report form (it must not change under their finger).
  useEffect(() => {
    if (!canSubmitFeedback) return;
    let active = true;
    void fetchResourceIssueContextReadiness(supabase).then((readiness) => {
      if (!active || readiness !== "ready") return;
      setExtendedReports(true);
      setReportCategory((current) => (current === "cannot_open" ? "cannot_play" : current));
    });
    return () => { active = false; };
  }, [canSubmitFeedback, supabase]);

  const fetchSnapshot = useCallback(async () => {
    const rows = await fetchResourceReviews(supabase, resourceId);
    const ownReview = canSubmitFeedback
      ? await fetchMyResourceReview(supabase, resourceId)
      : null;
    return { rows, ownReview };
  }, [canSubmitFeedback, resourceId, supabase]);

  const applySnapshot = useCallback((snapshot: Awaited<ReturnType<typeof fetchSnapshot>>) => {
    setReviews(snapshot.rows);
    if (snapshot.ownReview) {
      setRating(snapshot.ownReview.rating);
      setBody(snapshot.ownReview.body);
      setHasOwnReview(true);
    } else {
      setHasOwnReview(false);
    }
    setLoading(false);
  }, []);

  const reload = useCallback(async () => {
    applySnapshot(await fetchSnapshot());
  }, [applySnapshot, fetchSnapshot]);

  useEffect(() => {
    let active = true;
    void fetchSnapshot().then((snapshot) => {
      if (active) applySnapshot(snapshot);
    });
    return () => { active = false; };
  }, [applySnapshot, fetchSnapshot]);

  // The catalog summary is database-derived across every visible review.
  // The list below is intentionally capped to the latest 20, so deriving the
  // headline from the rendered slice would under-count popular resources.
  const calculatedCount = initialCount;
  const calculatedAverage = initialAverage;

  const saveReview = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setError(null);
    const trimmed = body.trim();
    if (trimmed.length < 3 || trimmed.length > 1000) {
      setError(words((d) => d.reviewLength));
      return;
    }
    setSaving(true);
    const saveError = await upsertMyResourceReview(supabase, resourceId, rating, trimmed);
    setSaving(false);
    if (saveError) {
      setError({ th: saveError, en: FEEDBACK_EN.saveFailed });
      return;
    }
    setHasOwnReview(true);
    setMessage(words((d) => d.reviewSaved));
    await reload();
  };

  const deleteReview = async () => {
    if (!window.confirm(T.confirmDelete)) return;
    setSaving(true);
    setError(null);
    const deleteError = await deleteMyResourceReview(supabase, resourceId);
    setSaving(false);
    if (deleteError) return setError({ th: deleteError, en: FEEDBACK_EN.saveFailed });
    setHasOwnReview(false);
    setRating(5);
    setBody("");
    setMessage(words((d) => d.reviewDeleted));
    await reload();
  };

  const sendReport = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const trimmed = reportDetails.trim();
    if (trimmed.length < 5 || trimmed.length > 1000) {
      setError(words((d) => d.reportLength));
      return;
    }
    setReporting(true);
    const reportError = await submitResourceIssue(
      supabase,
      resourceId,
      reportCategory,
      trimmed,
      extendedReports ? collectIssueContext() : undefined,
    );
    setReporting(false);
    if (reportError) return setError({ th: reportError, en: FEEDBACK_EN.reportFailed });
    setReportDetails("");
    setReportOpen(false);
    setMessage(words((d) => d.reportSent));
  };

  return (
    <section id="feedback" className="kru-feedback" aria-labelledby={`reviews-${resourceId}`}>
      <div className="kru-feedback__heading">
        <div>
          <h2 id={`reviews-${resourceId}`}>{T.title}</h2>
          <p>{calculatedAverage === null ? T.noScore : T.score(calculatedAverage.toFixed(1), calculatedCount)}</p>
        </div>
        {canSubmitFeedback && (
          <Button
            type="button"
            variant="ghost"
            icon={Flag}
            onClick={() => setReportOpen((open) => !open)}
            aria-expanded={reportOpen}
          >
            {T.problem}
          </Button>
        )}
        {!canSubmitFeedback && (
          <a className="kru-btn kru-btn--ghost" href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            {T.problemLine}
          </a>
        )}
      </div>

      {reportOpen && canSubmitFeedback && (
        <form className="kru-feedback__report" onSubmit={sendReport}>
          <div className="kru-feedback__report-title"><AlertTriangle size={18} aria-hidden="true" />{T.reportTitle}</div>
          <label>{T.reportType}
            <select value={reportCategory} onChange={(event) => setReportCategory(event.target.value as ResourceIssueCategory)}>
              {issueOptions(extendedReports, lang).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label>{T.reportDetails}
            <textarea value={reportDetails} maxLength={1000} rows={4} onChange={(event) => setReportDetails(event.target.value)} placeholder={T.reportPlaceholder} />
          </label>
          <div className="kru-feedback__actions">
            <Button type="submit" loading={reporting}>{T.sendReport}</Button>
            <Button type="button" variant="ghost" onClick={() => setReportOpen(false)}>{T.cancel}</Button>
          </div>
        </form>
      )}

      {canSubmitFeedback ? (
        <form className="kru-feedback__form" onSubmit={saveReview}>
          <fieldset>
            <legend>{hasOwnReview ? T.editRating : T.rate}</legend>
            <div className="kru-feedback__stars">
              {[1, 2, 3, 4, 5].map((value) => (
                <label key={value} title={T.stars(value)}>
                  <input type="radio" name={`rating-${resourceId}`} value={value} checked={rating === value} onChange={() => setRating(value)} />
                  <Star size={28} fill={rating >= value ? "currentColor" : "none"} aria-hidden="true" />
                  <span className="kru-visually-hidden">{T.stars(value)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label>{T.yourReview}
            <textarea value={body} maxLength={1000} rows={4} onChange={(event) => setBody(event.target.value)} placeholder={T.reviewPlaceholder} />
          </label>
          <div className="kru-feedback__actions">
            <Button type="submit" loading={saving}>{hasOwnReview ? T.saveEdit : T.sendReview}</Button>
            {hasOwnReview && <Button type="button" variant="ghost" icon={Trash2} disabled={saving} onClick={() => void deleteReview()}>{T.deleteReview}</Button>}
          </div>
        </form>
      ) : !authenticated ? (
        <p className="kru-feedback__notice">{T.signInFirst}</p>
      ) : (
        <p className="kru-feedback__notice">{T.noAccess}</p>
      )}

      <p className="kru-feedback__context">
        {T.context}
      </p>

      {error && <p role="alert" className="kru-feedback__error">{error[lang]}</p>}
      {message && <p role="status" className="kru-feedback__success">{message[lang]}</p>}

      <div className="kru-feedback__list" aria-busy={loading}>
        {loading ? <p>{T.loading}</p> : reviews.length === 0 ? (
          <p>{T.empty}</p>
        ) : reviews.map((review) => (
          <article key={review.id} className="kru-feedback__review">
            <ProfileAvatar supabase={supabase} avatarPath={review.reviewerAvatarPath} name={T.reviewerName(review.reviewerName)} size={42} lang={lang} />
            <div>
              <div className="kru-feedback__review-meta"><strong>{T.reviewerName(review.reviewerName)}</strong><span aria-label={T.stars(review.rating)}>{"★".repeat(review.rating)}<span aria-hidden="true" className="kru-feedback__empty-stars">{"★".repeat(5 - review.rating)}</span></span></div>
              <p>{review.body}</p>
            </div>
          </article>
        ))}
      </div>
      {!loading && initialCount > reviews.length && (
        <p className="kru-feedback__context">{T.showing(reviews.length, initialCount)}</p>
      )}

      <style jsx>{`
        .kru-feedback { margin-top: var(--sp-10); display: grid; gap: var(--sp-6); }
        .kru-feedback__heading { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); flex-wrap: wrap; }
        .kru-feedback__heading h2 { font-size: var(--fs-24); }
        .kru-feedback__heading p { margin-top: 4px; color: var(--text-muted); }
        .kru-feedback__form, .kru-feedback__report { padding: var(--sp-6); display: grid; gap: var(--sp-5); border: 1px solid var(--border-subtle); border-radius: var(--r-card); background: var(--surface-card); }
        .kru-feedback__report { background: var(--status-warning-bg); }
        .kru-feedback__report-title { display: flex; align-items: center; gap: 8px; font-weight: var(--fw-semibold); }
        fieldset { margin: 0; padding: 0; border: 0; }
        legend, label { display: grid; gap: 7px; color: var(--text-body); font-size: var(--fs-14); font-weight: var(--fw-semibold); }
        textarea, select { width: 100%; min-height: 48px; padding: 12px 14px; border: 1px solid var(--border-default); border-radius: var(--r-md); background: var(--white); color: var(--text-strong); font: inherit; font-weight: var(--fw-regular); resize: vertical; }
        textarea:focus, select:focus { outline: 0; box-shadow: var(--ring-focus); }
        .kru-feedback__stars { margin-top: 9px; display: flex; gap: 2px; color: #d28a00; }
        .kru-feedback__stars label { width: 44px; height: 44px; display: grid; place-items: center; cursor: pointer; color: #d28a00; }
        .kru-feedback__stars input { position: absolute; opacity: 0; }
        .kru-feedback__stars label:has(input:focus-visible) { border-radius: var(--r-pill); box-shadow: var(--ring-focus); }
        .kru-feedback__actions { display: flex; gap: var(--sp-3); flex-wrap: wrap; }
        .kru-feedback__notice, .kru-feedback__list > p { padding: var(--sp-5); border-radius: var(--r-md); background: var(--surface-sunken); color: var(--text-muted); }
        .kru-feedback__context { color: var(--text-muted); font-size: var(--fs-14); line-height: 1.65; }
        .kru-feedback__error, .kru-feedback__success { padding: var(--sp-4); border-radius: var(--r-md); }
        .kru-feedback__error { background: var(--status-danger-bg); color: var(--status-danger-fg); }
        .kru-feedback__success { background: var(--status-success-bg); color: var(--status-success-fg); }
        .kru-feedback__list { display: grid; gap: var(--sp-4); }
        .kru-feedback__review { padding: var(--sp-5); display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--sp-4); border: 1px solid var(--border-subtle); border-radius: var(--r-card); background: var(--surface-card); }
        .kru-feedback__review-meta { display: flex; justify-content: space-between; gap: var(--sp-3); flex-wrap: wrap; color: #b56f00; }
        .kru-feedback__review-meta strong { color: var(--text-strong); }
        .kru-feedback__review p { margin-top: var(--sp-2); color: var(--text-body); white-space: pre-wrap; overflow-wrap: anywhere; }
        .kru-feedback__empty-stars { color: var(--border-default); }
        .kru-visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
        @media (max-width: 560px) {
          .kru-feedback__heading :global(.kru-btn) { width: 100%; }
          .kru-feedback__actions :global(.kru-btn) { flex: 1 1 160px; }
        }
      `}</style>
    </section>
  );
}
