"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui";
import { trackEvent } from "@/lib/analytics";
import type { LiveQuestion } from "@/lib/liveQuiz";
import { liveText, type LiveLang } from "@/lib/liveQuizText";
import { WORKSHEET_MODES, worksheetBlock, type WorksheetMode } from "@/lib/worksheetModes";
import { QuizWorksheet } from "./QuizWorksheet";

/** Toolbar (back, print, answer key, worksheet kinds) around a printable question set. */
export function QuizPrintView({
  title,
  questions,
  lang,
  slug,
  initialAnswers = false,
  onBack,
  backHref,
}: {
  title: string;
  questions: readonly LiveQuestion[];
  lang: LiveLang;
  /** For analytics only: which set was printed (never a student detail). */
  slug: string;
  initialAnswers?: boolean;
  onBack?: () => void;
  backHref?: string;
}) {
  const t = liveText(lang);
  const [withAnswers, setWithAnswers] = useState(initialAnswers);
  const [picked, setPicked] = useState<WorksheetMode[]>(["choice"]);
  const [withWordBank, setWithWordBank] = useState(true);
  const blocks = useMemo(() => new Map(WORKSHEET_MODES.map((mode) => [mode, worksheetBlock(mode, questions)])), [questions]);
  // Printed in the fixed order (choice, fill, write, match, true/false), whatever order they were ticked in.
  const modes = WORKSHEET_MODES.filter((mode) => picked.includes(mode) && !blocks.get(mode));
  const shownModes: WorksheetMode[] = modes.length ? modes : ["choice"];
  const blockedNotes = [...new Set(WORKSHEET_MODES.map((mode) => blocks.get(mode)).filter((block) => block != null))];

  function toggle(mode: WorksheetMode) {
    setPicked((current) => {
      if (!current.includes(mode)) return [...current, mode];
      const next = current.filter((item) => item !== mode);
      // Always keep at least one kind ticked: an empty worksheet prints nothing useful.
      return next.some((item) => !blocks.get(item)) ? next : current;
    });
  }

  return (
    <div className="kru-qsheet-page" lang={lang}>
      <div className="kru-qsheet-toolbar">
        <div className="kru-qsheet-toolbar__row">
          {onBack && <Button variant="ghost" icon={ArrowLeft} onClick={onBack}>{t.backToSet}</Button>}
          {backHref && <a className="kru-btn kru-btn--ghost" href={backHref}><ArrowLeft size={18} aria-hidden="true" />{t.backToSet}</a>}
          <Button
            size="lg"
            icon={Printer}
            onClick={() => {
              trackEvent("worksheet_print", { slug, stage: withAnswers ? "answers" : "worksheet", mode: shownModes.join("+") });
              window.print();
            }}
          >
            {t.printButton(withAnswers)}
          </Button>
          <Button variant="secondary" size="lg" onClick={() => setWithAnswers((value) => !value)}>
            {withAnswers ? t.printHideAnswers : t.printShowAnswers}
          </Button>
        </div>
        <div className="kru-qsheet-modes" role="group" aria-label={t.sheetModesLabel}>
          <span className="kru-qsheet-modes__label">{t.sheetModesLabel}</span>
          {WORKSHEET_MODES.map((mode) => {
            const block = blocks.get(mode);
            const on = !block && shownModes.includes(mode);
            return (
              <button
                key={mode}
                type="button"
                className="kru-qsheet-mode"
                aria-pressed={on}
                disabled={Boolean(block)}
                title={block ? t.sheetModeBlocked[block] : undefined}
                onClick={() => toggle(mode)}
              >
                <span aria-hidden="true">{on ? "☑" : "☐"}</span>
                {t.sheetModeName[mode]}
              </button>
            );
          })}
          {shownModes.includes("fill") && (
            <label className="kru-qsheet-bank">
              <input type="checkbox" checked={withWordBank} onChange={(event) => setWithWordBank(event.target.checked)} />
              {t.sheetWordBankToggle}
            </label>
          )}
        </div>
        {blockedNotes.map((block) => (
          <p key={block} className="kru-qsheet-blocked">
            {WORKSHEET_MODES.filter((mode) => blocks.get(mode) === block).map((mode) => t.sheetModeName[mode]).join(", ")}: {t.sheetModeBlocked[block]}
          </p>
        ))}
        <p className="kru-qsheet-toolbar__tip">{t.sheetModesTip} · {t.printTip}</p>
      </div>
      <QuizWorksheet title={title} questions={questions} lang={lang} withAnswers={withAnswers} modes={shownModes} withWordBank={withWordBank} />
    </div>
  );
}
