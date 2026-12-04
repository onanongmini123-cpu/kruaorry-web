import { Mascot } from "@/components/Mascot";
import { QuizImage } from "@/components/live/QuizImage";
import type { LiveQuestion } from "@/lib/liveQuiz";
import { choiceLetter, liveText, type LiveLang } from "@/lib/liveQuizText";
import "./quizWorksheet.css";

/**
 * A question set as a printable A4 multiple-choice worksheet, plus an optional answer key
 * on its own page. Pure markup: the same component prints a teacher's own set and a
 * shared set.
 */
export function QuizWorksheet({
  title,
  questions,
  lang,
  withAnswers,
}: {
  title: string;
  questions: readonly LiveQuestion[];
  lang: LiveLang;
  withAnswers: boolean;
}) {
  const t = liveText(lang);
  return (
    <>
      <article className="kru-qsheet" aria-label={`${t.sheetKicker}: ${title}`}>
        <header className="kru-qsheet__head">
          <Mascot size={48} decorative />
          <div>
            <p className="kru-qsheet__kicker">{t.sheetKicker}</p>
            <h1>{title}</h1>
          </div>
        </header>
        <p className="kru-qsheet__name">
          {t.sheetName} <span className="kru-qsheet__line kru-qsheet__line--long" /> {t.sheetClass} <span className="kru-qsheet__line" /> {t.sheetNumber} <span className="kru-qsheet__line kru-qsheet__line--short" />
          <span className="kru-qsheet__score">{t.sheetScore(questions.length)}</span>
        </p>
        <p className="kru-qsheet__instructions">{t.sheetInstructions}</p>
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
        <footer className="kru-qsheet__foot">KruAorry.com</footer>
      </article>

      {withAnswers && (
        <article className="kru-qsheet kru-qsheet--key" aria-label={`${t.answerKey}: ${title}`}>
          <header className="kru-qsheet__head">
            <Mascot size={48} decorative />
            <div>
              <p className="kru-qsheet__kicker">{t.answerKey} · {t.answerKeyNote}</p>
              <h1>{title}</h1>
            </div>
          </header>
          <ol className="kru-qsheet__key">
            {questions.map((question, index) => (
              <li key={index}>
                <b>{index + 1}.</b> <span className="kru-qsheet__keyletter">{choiceLetter(question.answer, lang)}</span>{" "}
                <span>{question.choices[question.answer]}</span>
              </li>
            ))}
          </ol>
          <footer className="kru-qsheet__foot">KruAorry.com</footer>
        </article>
      )}
    </>
  );
}
