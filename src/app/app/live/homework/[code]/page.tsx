"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CalendarClock, ChevronLeft, Download, Eye, Lock, LockOpen, Printer, Trash2, X } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { LiveLangToggle } from "@/components/LiveLangToggle";
import { HomeworkShare } from "@/components/live/HomeworkForm";
import { Button } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import {
  HOMEWORK_MAX_DAYS,
  dateInputValue,
  deleteHomework,
  dueFromDateInput,
  homeworkCsv,
  homeworkResults,
  questionStats,
  removeHomeworkAttempt,
  sortAttempts,
  updateHomework,
  type AttemptSort,
  type HomeworkAttempt,
  type HomeworkResults,
} from "@/lib/liveQuizHomework";
import { formatDue, formatSent, homeworkText } from "@/lib/liveQuizHomeworkText";
import { useLiveLang } from "@/lib/useLiveLang";
import "../../live.css";
import "./results.css";

export default function HomeworkResultsPage() {
  const params = useParams<{ code: string }>();
  const code = typeof params?.code === "string" ? params.code : "";
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [lang, setLang] = useLiveLang();
  const t = homeworkText(lang);
  const [status, setStatus] = useState<"loading" | "ready" | "none" | "missing" | "error">("loading");
  const [results, setResults] = useState<HomeworkResults | null>(null);
  const [sort, setSort] = useState<AttemptSort>("number");
  const [open, setOpen] = useState<string | null>(null);
  const [editingDue, setEditingDue] = useState(false);
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [today] = useState(() => new Date());

  useEffect(() => {
    let active = true;
    void homeworkResults(supabase, code).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setStatus(result.code === "missing" ? "missing" : "error");
        return;
      }
      setResults(result.value);
      setStatus(result.value ? "ready" : "none");
    });
    return () => { active = false; };
  }, [supabase, code, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);

  const change = async (what: string, run: () => Promise<{ ok: boolean }>) => {
    setBusy(what);
    setNotice(null);
    const result = await run();
    setBusy(null);
    if (!result.ok) {
      setNotice(t.updateFailed);
      return false;
    }
    reload();
    return true;
  };

  const header = (
    <header className="kru-live-top">
      <div className="kru-live-top__inner">
        <Link href="/" className="kru-live-top__brand"><Mascot size={34} decorative /> KruAorry</Link>
        <div className="kru-live-top__right">
          <LiveLangToggle lang={lang} onChange={setLang} />
        </div>
      </div>
    </header>
  );

  if (status !== "ready" || !results) {
    return (
      <div lang={lang}>
        {header}
        <main className="kru-live kru-hwr">
          <Link href="/app/live" className="kru-hwr__back"><ChevronLeft size={18} aria-hidden="true" /> {t.back}</Link>
          <p className={status === "loading" ? "kru-live-hint" : "kru-live-error"} role="status">
            {status === "loading" ? t.loading : status === "missing" ? t.missing : status === "none" ? t.notYours : t.updateFailed}
          </p>
        </main>
      </div>
    );
  }

  const stats = questionStats(results);
  const attempts = sortAttempts(results.attempts, sort);
  const average = results.attempts.length > 0
    ? (results.attempts.reduce((sum, attempt) => sum + attempt.score, 0) / results.attempts.length).toFixed(1)
    : null;
  const total = results.questions.length;

  const downloadCsv = () => {
    const csv = homeworkCsv(
      results,
      { number: t.csvNumber, nickname: t.csvNickname, score: t.csvScore, time: t.csvTime, replays: t.csvReplays },
      (iso) => formatSent(iso, lang),
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `homework-${results.code}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const saveDue = async () => {
    const dueAt = dueFromDateInput(due);
    if (!dueAt) {
      setNotice(t.badDate);
      return;
    }
    if (await change("due", () => updateHomework(supabase, results.code, { dueAt: dueAt.toISOString() }))) setEditingDue(false);
  };

  const max = dateInputValue(new Date(today.getTime() + (HOMEWORK_MAX_DAYS - 1) * 864e5));

  return (
    <div lang={lang}>
      {header}
      <main className="kru-live kru-hwr">
        <Link href="/app/live" className="kru-hwr__back"><ChevronLeft size={18} aria-hidden="true" /> {t.back}</Link>

        <section className="kru-hwr__head">
          <p className="kru-hwr__kicker">{t.resultsTitle}</p>
          <h1>{results.title}</h1>
          <p className="kru-hwr__meta">
            <em className={`kru-live-hw__badge${results.isOpen ? " is-open" : ""}`}>{results.isOpen ? t.open : t.closedBadge}</em>
            <span>{results.showAnswers ? t.practiceMode : t.testMode}</span>
            <span><CalendarClock size={15} aria-hidden="true" /> {t.dueShort(formatDue(results.dueAt, lang))}</span>
            <span>{t.codeIs(results.code)}</span>
          </p>
          <div className="kru-hwr__actions">
            {results.isOpen ? (
              <Button variant="secondary" icon={Lock} loading={busy === "close"} onClick={() => change("close", () => updateHomework(supabase, results.code, { closed: true }))}>{t.close}</Button>
            ) : (
              <Button variant="secondary" icon={LockOpen} loading={busy === "open"} onClick={async () => {
                setBusy("open");
                setNotice(null);
                const result = await updateHomework(supabase, results.code, { closed: false });
                setBusy(null);
                if (!result.ok) setNotice(result.code === "limit" ? t.limitFree : result.code === "invalid" ? t.badDate : t.updateFailed);
                else reload();
              }}>{t.reopen}</Button>
            )}
            <Button variant="secondary" icon={CalendarClock} onClick={() => { setEditingDue((on) => !on); setDue(dateInputValue(new Date(results.dueAt))); }}>{t.changeDue}</Button>
            <Button variant="secondary" icon={Download} onClick={downloadCsv} disabled={results.attempts.length === 0}>{t.downloadCsv}</Button>
            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>{t.print}</Button>
          </div>
          {editingDue && (
            <div className="kru-hwr__due">
              <input className="kru-input" type="date" min={dateInputValue(today)} max={max} value={due} onChange={(event) => setDue(event.target.value)} aria-label={t.dueDate} />
              <Button loading={busy === "due"} onClick={saveDue}>{t.save}</Button>
            </div>
          )}
          {notice && <p className="kru-live-error" role="alert">{notice}</p>}
        </section>

        {results.isOpen && (
          <details className="kru-hwr__share">
            <summary>{t.copyLink} · QR · {t.homeworkCode}</summary>
            <HomeworkShare code={results.code} title={results.title} lang={lang} compact />
          </details>
        )}

        <section className="kru-hwr__stats" aria-label={t.resultsTitle}>
          <div><b>{results.attempts.length}/{results.maxStudents}</b><span>{t.sentLabel}</span></div>
          <div><b>{average ? `${average}/${total}` : "–"}</b><span>{average ? t.averageLabel : t.noAttempts}</span></div>
        </section>

        <section className="kru-hwr__box" aria-labelledby="hwr-students">
          <div className="kru-hwr__box-head">
            <h2 id="hwr-students">{t.studentsTitle}</h2>
            <label className="kru-hwr__sort">
              {t.sortBy}
              <select className="kru-input" value={sort} onChange={(event) => setSort(event.target.value as AttemptSort)}>
                <option value="number">{t.sortNumber}</option>
                <option value="name">{t.sortName}</option>
                <option value="score">{t.sortScore}</option>
                <option value="time">{t.sortTime}</option>
              </select>
            </label>
          </div>
          {attempts.length === 0 ? (
            <p className="kru-live-hint">{t.noAttempts}</p>
          ) : (
            <div className="kru-hwr__table-wrap">
              <table className="kru-hwr__table">
                <thead>
                  <tr>
                    <th scope="col">{t.colNumber}</th>
                    <th scope="col">{t.colName}</th>
                    <th scope="col">{t.colScore}</th>
                    <th scope="col">{t.colTime}</th>
                    <th scope="col">{t.colReplays}</th>
                    <th scope="col" className="kru-hwr__noprint"><span className="kru-hwr__sr">{t.answersOf("")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((attempt) => (
                    <AttemptRow
                      key={attempt.id}
                      attempt={attempt}
                      results={results}
                      lang={lang}
                      open={open === attempt.id}
                      onToggle={() => setOpen((current) => (current === attempt.id ? null : attempt.id))}
                      confirming={confirm === attempt.id}
                      busy={busy === attempt.id}
                      onRemove={async () => {
                        if (confirm !== attempt.id) {
                          setConfirm(attempt.id);
                          return;
                        }
                        setConfirm(null);
                        await change(attempt.id, () => removeHomeworkAttempt(supabase, attempt.id));
                      }}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="kru-hwr__box" aria-labelledby="hwr-questions">
          <h2 id="hwr-questions">{t.perQuestion}</h2>
          <p className="kru-live-hint">{t.perQuestionHint}</p>
          <ol className="kru-hwr__questions">
            {results.questions.map((question, index) => {
              const stat = stats[index];
              return (
                <li key={index} className={stat.percent < 50 && results.attempts.length > 0 ? "is-low" : ""}>
                  <div className="kru-hwr__qtext">
                    <span><span className="kru-hwr__qno">{index + 1}.</span> {question.pic ? `${question.pic} ` : ""}{question.text}</span>
                    <small>{t.answerIs}: {question.answer + 1}. {question.choices[question.answer]}</small>
                  </div>
                  <div className="kru-hwr__bar" aria-hidden="true"><i style={{ width: `${stat.percent}%` }} /></div>
                  <b className="kru-hwr__pct">{stat.percent}%</b>
                  <span className="kru-hwr__count">{t.rightOf(stat.right, results.attempts.length)}</span>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="kru-hwr__danger kru-hwr__noprint">
          {confirm === "delete" ? (
            <span className="kru-live-confirm">
              {t.deleteConfirm}
              <Button variant="ghost" size="sm" icon={X} onClick={() => setConfirm(null)}>{lang === "th" ? "ยกเลิก" : "Cancel"}</Button>
              <Button variant="secondary" size="sm" icon={Trash2} loading={busy === "delete"} onClick={async () => {
                setBusy("delete");
                const result = await deleteHomework(supabase, results.code);
                setBusy(null);
                if (result.ok) router.push("/app/live");
                else setNotice(t.updateFailed);
              }}>{t.deleteHomework}</Button>
            </span>
          ) : (
            <Button variant="ghost" icon={Trash2} onClick={() => setConfirm("delete")}>{t.deleteHomework}</Button>
          )}
        </div>
      </main>
    </div>
  );
}

function AttemptRow({
  attempt,
  results,
  lang,
  open,
  onToggle,
  confirming,
  busy,
  onRemove,
}: {
  attempt: HomeworkAttempt;
  results: HomeworkResults;
  lang: "th" | "en";
  open: boolean;
  onToggle: () => void;
  confirming: boolean;
  busy: boolean;
  onRemove: () => void;
}) {
  const t = homeworkText(lang);
  const low = attempt.total > 0 && attempt.score / attempt.total < 0.5;
  return (
    <>
      <tr>
        <td>{attempt.studentNo ?? "–"}</td>
        <td className="kru-hwr__name">{attempt.nickname}</td>
        <td><b className={low ? "kru-hwr__low" : undefined}>{attempt.score}/{attempt.total}</b></td>
        <td>{formatSent(attempt.submittedAt, lang)}</td>
        <td>{attempt.replays > 0 ? attempt.replays : "–"}</td>
        <td className="kru-hwr__noprint">
          <button type="button" className="kru-live-icon" aria-expanded={open} onClick={onToggle} aria-label={t.answersOf(attempt.nickname)}>
            <Eye size={18} aria-hidden="true" />
          </button>
        </td>
      </tr>
      {open && (
        <tr className="kru-hwr__detail">
          <td colSpan={6}>
            <ol className="kru-hwr__answers">
              {results.questions.map((question, index) => {
                const pick = attempt.answers[index];
                const right = pick === question.answer;
                return (
                  <li key={index} className={right ? "is-right" : "is-wrong"}>
                    <span aria-hidden="true">{right ? "✅" : "❌"}</span>
                    <span>
                      <b>{t.questionNo(index + 1)}</b>{" "}
                      {pick === null || pick === undefined ? t.skipped : question.choices[pick] ?? ""}
                      {!right && <small>{t.answerIs}: {question.choices[question.answer]}</small>}
                    </span>
                  </li>
                );
              })}
            </ol>
            <Button variant="ghost" size="sm" icon={Trash2} loading={busy} onClick={onRemove}>{confirming ? t.removeConfirm : t.remove}</Button>
          </td>
        </tr>
      )}
    </>
  );
}
