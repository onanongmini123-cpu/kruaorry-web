import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { EnglishOffer } from "@/components/LangSwitch";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { Mascot } from "@/components/Mascot";
import { QuizPrintView } from "@/components/live/QuizPrintView";
import { choiceLetter, liveText, type LiveLang } from "@/lib/liveQuizText";
import { libraryText } from "@/lib/libraryText";
import { sharedSetPath } from "@/lib/libraryShare";
import { TeachPlay } from "../../teach/[slug]/TeachPlay";
import { loadPublicResourceViewer } from "../../resources/data";
import { loadSharedSet } from "./shared";
import "../../teach/[slug]/teach.css";
import { QuestionPicture, QuizImage } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";

/*
 * A set shared by private link: /s/<code> in Thai, /en/s/<code> in English (ครูเลือก 5 ธ.ค.).
 * Shared by link only, so never listed in search engines.
 */

export async function sharedSetMetadata(code: string, lang: LiveLang): Promise<Metadata> {
  const t = libraryText(lang);
  const set = await loadSharedSet(code);
  return {
    title: set ? t.sharedTitle(set.title) : t.sharedMissingTitle,
    description: set ? t.sharedDescription(set.questions.length) : undefined,
    robots: { index: false, follow: false },
  };
}

export async function SharedSetPage({ code, lang }: { code: string; lang: LiveLang }) {
  const t = liveText(lang);
  const words = libraryText(lang);
  const [set, viewer] = await Promise.all([loadSharedSet(code), loadPublicResourceViewer()]);

  if (!set) {
    return (
      <div className="kru-teach">
        <PublicTopBar actionHref={lang === "en" ? "/en/games" : "/resources"} actionLabel={lang === "en" ? words.libraryName : words.resources} />
        <main className="kru-teach__main">
          <div className="kru-card kru-teach__card kru-shared__missing">
            <Mascot size={72} decorative />
            <p>{t.sharedMissing}</p>
            <Link href="/app/live" className="kru-btn kru-btn--primary">{words.makeOwn}</Link>
          </div>
        </main>
      </div>
    );
  }

  // Copying needs a paid plan, paid in Thailand only for now: the English page leaves it out.
  const copyHref = lang === "th" ? `/app/live?copy=${code}` : null;
  const page = sharedSetPath(code, lang);
  return (
    <div className="kru-teach">
      <TrackOnMount event="shared_set_view" properties={{ lang }} />
      <PublicTopBar actionHref="/app/live" actionLabel={words.makeOwn} lang={{ current: lang, thHref: sharedSetPath(code, "th"), enHref: sharedSetPath(code, "en"), label: words.langNav }} />
      {lang === "th" && <EnglishOffer enHref={sharedSetPath(code, "en")} />}
      <main className="kru-teach__main">
        <header className="kru-teach__hero">
          <p className="kru-teach__eyebrow">{t.sharedKicker}</p>
          <h1>{set.title}</h1>
          <p className="kru-teach__lead">{t.sharedCount(set.questions.length)} · {words.sharedLead}</p>
          <nav className="kru-teach__jump" aria-label={words.shortcuts}>
            <a href="#play" className="kru-btn kru-btn--primary kru-btn--lg">{t.sharedPlay}</a>
            <Link href={`${page}/print`} className="kru-btn kru-btn--secondary kru-btn--lg"><Printer size={18} aria-hidden="true" />{t.printTitle}</Link>
            {copyHref && <a href={copyHref} className="kru-teach__textlink">{t.copyToMine}{words.paidTag}</a>}
          </nav>
        </header>

        <section className="kru-teach__section" id="play" aria-labelledby="shared-play-title">
          <div className="kru-teach__heading">
            <h2 id="shared-play-title">{t.sharedPlay}</h2>
            <p>{t.sharedPlayHint}</p>
          </div>
          <TeachPlay
            slug="shared"
            authenticated={viewer.authenticated}
            questionSets={[{ id: "shared", label: set.title, saveTitle: set.title, questions: set.questions, bestFor: ["boxes", "wheel", "cards", "match"] }]}
            save={copyHref ? {
              href: copyHref,
              title: t.copyToMine,
              hint: words.sharedCopyHint,
              button: viewer.authenticated ? t.copyAdd : t.copyToMineGuest,
            } : null}
            lang={lang}
          />
        </section>

        <section className="kru-teach__section kru-card kru-teach__card" aria-labelledby="shared-preview-title">
          <h2 id="shared-preview-title">{t.sharedPreview}</h2>
          <ol className="kru-shared__preview">
            {set.questions.slice(0, 3).map((question, index) => (
              <li key={index}>
                <p>
                  <QuestionPicture question={question} className="kru-pic kru-shared__pic" imageClassName="kru-fg-preview__photo" />
                  {question.snd && <SoundButton path={question.snd} label={words.listen} stopLabel={words.stopListen} variant="mini" className="kru-fg-preview__sound" />}
                  {question.text}
                </p>
                <ul>
                  {question.choices.map((choice, choiceIndex) => (
                    <li key={choiceIndex}><b>{choiceLetter(choiceIndex, lang)}.</b> {question.imgs?.[choiceIndex] && <QuizImage path={question.imgs[choiceIndex]} className="kru-fg-preview__img" />} {choice}{question.snds?.[choiceIndex] && <SoundButton path={question.snds[choiceIndex]} label={words.listen} stopLabel={words.stopListen} variant="mini" className="kru-fg-preview__sound" />}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          {set.questions.length > 3 && <p className="kru-teach__sheet-more">{words.moreQuestions(set.questions.length - 3)}</p>}
        </section>
      </main>
    </div>
  );
}

export async function sharedPrintMetadata(code: string, lang: LiveLang): Promise<Metadata> {
  const t = libraryText(lang);
  const set = await loadSharedSet(code);
  return { title: set ? t.printMetaTitle(set.title) : t.printMissing, robots: { index: false, follow: false } };
}

export async function SharedPrint({ code, lang, answers }: { code: string; lang: LiveLang; answers: boolean }) {
  const set = await loadSharedSet(code);
  if (!set) notFound();
  return (
    <QuizPrintView
      title={set.title}
      questions={set.questions}
      lang={lang}
      slug="shared"
      initialAnswers={answers}
      backHref={sharedSetPath(code, lang)}
    />
  );
}
