"use client";

import { useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui";
import { trackEvent } from "@/lib/analytics";
import type { LiveQuestion } from "@/lib/liveQuiz";
import { liveText, type LiveLang } from "@/lib/liveQuizText";
import { QuizWorksheet } from "./QuizWorksheet";

/** Toolbar (back, print, answer key on/off) around a printable question set. */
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
              trackEvent("worksheet_print", { slug, stage: withAnswers ? "answers" : "worksheet" });
              window.print();
            }}
          >
            {t.printButton(withAnswers)}
          </Button>
          <Button variant="secondary" size="lg" onClick={() => setWithAnswers((value) => !value)}>
            {withAnswers ? t.printHideAnswers : t.printShowAnswers}
          </Button>
        </div>
        <p className="kru-qsheet-toolbar__tip">{t.printTip}</p>
      </div>
      <QuizWorksheet title={title} questions={questions} lang={lang} withAnswers={withAnswers} />
    </div>
  );
}
