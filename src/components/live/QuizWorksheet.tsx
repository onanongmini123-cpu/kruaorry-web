import { Mascot } from "@/components/Mascot";
import { QuestionPicture, QuizImage } from "@/components/live/QuizImage";
import type { LiveQuestion } from "@/lib/liveQuiz";
import { choiceLetter, liveText, type LiveLang, type LiveText } from "@/lib/liveQuizText";
import {
  WRITE_INLINE_MAX,
  WRITE_REPEATS,
  answerText,
  matchGroups,
  matchLetter,
  normalizeModes,
  trueFalseItems,
  wordBank,
  worksheetTotal,
  type WorksheetMode,
} from "@/lib/worksheetModes";
import "./quizWorksheet.css";

type Props = {
  title: string;
  questions: readonly LiveQuestion[];
  lang: LiveLang;
  withAnswers: boolean;
  /** Kinds of worksheet, each printed as its own part. Default: multiple choice only. */
  modes?: readonly WorksheetMode[];
  /** Fill-in part: print a box of the answers to choose from. */
  withWordBank?: boolean;
};

/**
 * A question set as a printable A4 worksheet, plus an optional answer key on its own page.
 * Kinds (ครูเลือก 5 ธ.ค. 2569): multiple choice, fill in, trace & write, matching, true/false.
 * Pure markup: the same component prints a teacher's own set, a shared set and a library set.
 */
export function QuizWorksheet({ title, questions, lang, withAnswers, modes = ["choice"], withWordBank = true }: Props) {
  const t = liveText(lang);
  const parts = normalizeModes(modes, questions);
  const single = parts.length === 1 && parts[0] === "choice";
  return (
    <>
      <article className="kru-qsheet" aria-label={`${t.sheetKicker}: ${title}`}>
        <SheetHead kicker={t.sheetKicker} title={title} />
        <p className="kru-qsheet__name">
          {t.sheetName} <span className="kru-qsheet__line kru-qsheet__line--long" /> {t.sheetClass} <span className="kru-qsheet__line" /> {t.sheetNumber} <span className="kru-qsheet__line kru-qsheet__line--short" />
          <span className="kru-qsheet__score">{t.sheetScore(worksheetTotal(parts, questions))}</span>
        </p>
        {single ? (
          <>
            <p className="kru-qsheet__instructions">{t.sheetInstructions}</p>
            <ChoicePart questions={questions} lang={lang} />
          </>
        ) : (
          parts.map((mode, index) => (
            <section key={mode} className="kru-qsheet__part" data-mode={mode}>
              <h2 className="kru-qsheet__parthead">
                <span>{t.sheetPart(index + 1)}</span>
                {t.sheetModeName[mode]}
              </h2>
              <PartBody mode={mode} title={title} questions={questions} lang={lang} t={t} withWordBank={withWordBank} />
            </section>
          ))
        )}
        <footer className="kru-qsheet__foot">KruAorry.com</footer>
      </article>

      {withAnswers && (
        <article className="kru-qsheet kru-qsheet--key" aria-label={`${t.answerKey}: ${title}`}>
          <SheetHead kicker={`${t.answerKey} · ${t.answerKeyNote}`} title={title} />
          {single ? (
            <ChoiceKey questions={questions} lang={lang} />
          ) : (
            parts.map((mode, index) => (
              <section key={mode} className="kru-qsheet__part" data-mode={mode}>
                <h2 className="kru-qsheet__parthead">
                  <span>{t.sheetPart(index + 1)}</span>
                  {t.sheetModeName[mode]}
                </h2>
                <PartKey mode={mode} title={title} questions={questions} lang={lang} t={t} />
              </section>
            ))
          )}
          <footer className="kru-qsheet__foot">KruAorry.com</footer>
        </article>
      )}
    </>
  );
}

function SheetHead({ kicker, title }: { kicker: string; title: string }) {
  return (
    <header className="kru-qsheet__head">
      <Mascot size={48} decorative />
      <div>
        <p className="kru-qsheet__kicker">{kicker}</p>
        <h1>{title}</h1>
      </div>
    </header>
  );
}

/** Question line shared by the written kinds: number, picture, words. */
function QuestionLine({ number, question }: { number: number; question: LiveQuestion }) {
  return (
    <span className="kru-qsheet__qline">
      <b>{number}.</b>
      <QuestionPicture question={question} className="kru-qsheet__pic kru-qsheet__pic--sm" imageClassName="kru-qsheet__thumb" eager />
      <span>{question.text}</span>
    </span>
  );
}

type PartProps = { mode: WorksheetMode; title: string; questions: readonly LiveQuestion[]; lang: LiveLang; t: LiveText };

function PartBody({ mode, title, questions, lang, t, withWordBank }: PartProps & { withWordBank: boolean }) {
  switch (mode) {
    case "choice":
      return (
        <>
          <p className="kru-qsheet__partnote">{t.sheetInstructions}</p>
          <ChoicePart questions={questions} lang={lang} />
        </>
      );
    case "fill": {
      const bank = withWordBank ? wordBank(title, questions) : null;
      return (
        <>
          <p className="kru-qsheet__partnote">{bank ? t.sheetFillBankInstructions : t.sheetFillInstructions}</p>
          {bank && (
            <p className="kru-qsheet__bank">
              <b>{t.sheetWordBank}</b> {bank.words.join(" · ")}
              {bank.repeats && <small> ({t.sheetWordBankRepeats})</small>}
            </p>
          )}
          <ol className="kru-qsheet__rows">
            {questions.map((question, index) => (
              <li key={index} className="kru-qsheet__fill">
                <QuestionLine number={index + 1} question={question} />
                <span className="kru-qsheet__blank" aria-hidden="true" />
              </li>
            ))}
          </ol>
        </>
      );
    }
    case "write":
      return (
        <>
          <p className="kru-qsheet__partnote">{t.sheetWriteInstructions}</p>
          <ol className="kru-qsheet__rows">
            {questions.map((question, index) => {
              const answer = answerText(question);
              const inline = [...answer].length <= WRITE_INLINE_MAX;
              return (
                <li key={index} className="kru-qsheet__write">
                  <QuestionLine number={index + 1} question={question} />
                  <span className="kru-qsheet__guides" data-inline={inline ? "true" : "false"}>
                    <span className="kru-qsheet__guide kru-qsheet__guide--trace">
                      <span className="kru-qsheet__trace">{answer}</span>
                    </span>
                    {Array.from({ length: WRITE_REPEATS }, (_, copy) => (
                      <span key={copy} className="kru-qsheet__guide" aria-hidden="true" />
                    ))}
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      );
    case "match": {
      const groups = matchGroups(title, questions);
      return (
        <>
          <p className="kru-qsheet__partnote">{t.sheetMatchInstructions}</p>
          {groups.map((group, groupIndex) => (
            <div key={groupIndex} className="kru-qsheet__matchgroup">
              {groups.length > 1 && <p className="kru-qsheet__grouplabel">{t.sheetMatchGroup(groupIndex + 1)}</p>}
              <div className="kru-qsheet__match">
                {group.left.map((questionIndex, row) => {
                  const rightIndex = group.right[row];
                  return (
                    <div key={row} className="kru-qsheet__matchrow">
                      <span className="kru-qsheet__matchcell">
                        <QuestionLine number={row + 1} question={questions[questionIndex]} />
                        <span className="kru-qsheet__dot" aria-hidden="true" />
                      </span>
                      <span className="kru-qsheet__matchgap" aria-hidden="true" />
                      <span className="kru-qsheet__matchcell kru-qsheet__matchcell--right">
                        <span className="kru-qsheet__dot" aria-hidden="true" />
                        <b>{matchLetter(row, lang)}.</b> {answerText(questions[rightIndex])}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      );
    }
    case "truefalse":
      return (
        <>
          <p className="kru-qsheet__partnote">{t.sheetTrueFalseInstructions}</p>
          <ol className="kru-qsheet__rows">
            {trueFalseItems(title, questions).map((item) => (
              <li key={item.index} className="kru-qsheet__tf">
                <QuestionLine number={item.index + 1} question={questions[item.index]} />
                <span className="kru-qsheet__shown">→ {item.shown}</span>
                <span className="kru-qsheet__boxes">
                  <span>☐ {t.sheetTrue}</span>
                  <span>☐ {t.sheetFalse}</span>
                </span>
              </li>
            ))}
          </ol>
        </>
      );
  }
}

function ChoicePart({ questions, lang }: { questions: readonly LiveQuestion[]; lang: LiveLang }) {
  return (
    <ol className="kru-qsheet__list">
      {questions.map((question, index) => (
        <li key={index}>
          <p className="kru-qsheet__q">
            <b>{index + 1}.</b>
            {question.pic && !question.img && <span className="kru-qsheet__pic" aria-hidden="true">{question.pic}</span>}
            <span>{question.text}</span>
          </p>
          {question.img && <QuizImage path={question.img} className="kru-qsheet__photo" eager />}
          <ul className="kru-qsheet__choices" data-long={question.choices.some((choice) => choice.length > 28) ? "true" : "false"} data-pics={question.imgs?.some(Boolean) ? "true" : undefined}>
            {question.choices.map((choice, choiceIndex) => (
              <li key={choiceIndex}>
                <span className="kru-qsheet__bubble" aria-hidden="true">○</span>
                <b>{choiceLetter(choiceIndex, lang)}.</b>
                {question.imgs?.[choiceIndex] && <QuizImage path={question.imgs[choiceIndex]} className="kru-qsheet__img" eager />}
                {choice}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function ChoiceKey({ questions, lang }: { questions: readonly LiveQuestion[]; lang: LiveLang }) {
  return (
    <ol className="kru-qsheet__key">
      {questions.map((question, index) => (
        <li key={index}>
          <b>{index + 1}.</b> <span className="kru-qsheet__keyletter">{choiceLetter(question.answer, lang)}</span>{" "}
          <span>{question.choices[question.answer]}</span>
        </li>
      ))}
    </ol>
  );
}

function PartKey({ mode, title, questions, lang, t }: PartProps) {
  switch (mode) {
    case "choice":
      return <ChoiceKey questions={questions} lang={lang} />;
    case "fill":
    case "write":
      return (
        <ol className="kru-qsheet__key">
          {questions.map((question, index) => (
            <li key={index}>
              <b>{index + 1}.</b> <span>{answerText(question)}</span>
            </li>
          ))}
        </ol>
      );
    case "match": {
      const groups = matchGroups(title, questions);
      return (
        <div className="kru-qsheet__matchkey">
          {groups.map((group, groupIndex) => (
            <p key={groupIndex}>
              {groups.length > 1 && <b>{t.sheetMatchGroup(groupIndex + 1)}: </b>}
              {group.left
                .map((questionIndex, row) => `${row + 1}–${matchLetter(group.right.indexOf(questionIndex), lang)}`)
                .join(" · ")}
            </p>
          ))}
        </div>
      );
    }
    case "truefalse":
      return (
        <ol className="kru-qsheet__key">
          {trueFalseItems(title, questions).map((item) => (
            <li key={item.index}>
              <b>{item.index + 1}.</b>{" "}
              <span className="kru-qsheet__keyletter">{item.correct ? `✓ ${t.sheetTrue}` : `✗ ${t.sheetFalse}`}</span>{" "}
              {!item.correct && (
                <span>
                  {t.sheetCorrectIs}: {answerText(questions[item.index])}
                </span>
              )}
            </li>
          ))}
        </ol>
      );
  }
}
