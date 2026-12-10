import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Heart, Play } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { TrialInvite } from "@/components/TrialInvite";
import { EnglishOffer } from "@/components/LangSwitch";
import { Mascot } from "@/components/Mascot";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { choiceLetter, type LiveLang } from "@/lib/liveQuizText";
import { SUBJECT_INFO, gradeLabel, type LibrarySet } from "@/lib/liveQuizLibrary";
import { libraryText, setHasThai, type LibraryText } from "@/lib/libraryText";
import { libraryHomePath, libraryPath } from "@/lib/libraryShare";
import { TeachPlay, type SaveOffer } from "../../teach/[slug]/TeachPlay";
import { loadPublicResourceViewer } from "../../resources/data";
import { loadLibrarySet, loadWorksheetAccess } from "../data";
import { SubjectChips } from "../LibraryCardView";
import { compactCount } from "../libraryParams";
import { LibraryActions, type CopyOffer } from "./LibraryActions";
import { LibraryHomework } from "./LibraryHomework";
import { SignupBanner } from "./SignupBanner";
import "../../teach/[slug]/teach.css";
import "../games.css";
import { ONET_P6_PATH, isOnetP6Set } from "@/lib/onetP6";
import { breadcrumbListJsonLd, jsonLdScript } from "@/lib/resourceSeo";
import { QuestionPicture, QuizImage } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";

/*
 * One "เกมจากเพื่อนครู" set: /games/<code> in Thai, /en/games/<code> in English (ครูเลือก 5 ธ.ค.).
 */

export async function librarySetMetadata(code: string, lang: LiveLang): Promise<Metadata> {
  const t = libraryText(lang);
  const loaded = await loadLibrarySet(code);
  const set = loaded.state === "ok" ? loaded.value : null;
  if (!set) return { title: t.setMissingTitle, robots: { index: false, follow: false } };
  const subject = SUBJECT_INFO[set.subject][lang];
  const grade = gradeLabel(set.grade, lang);
  const title = t.setMetaTitle(set.title, subject, grade);
  const description = t.setMetaDescription(set.questionCount, subject, grade);
  const path = libraryPath(set.code, lang);
  // A set written in Thai is one page for search engines: the Thai page. Its English copy
  // (English buttons, Thai questions) stays out of search results but keeps its links.
  const thai = setHasThai(set);
  const languages = thai ? undefined : { th: libraryPath(set.code, "th"), en: libraryPath(set.code, "en"), "x-default": libraryPath(set.code, "th") };
  return {
    title,
    description,
    alternates: { canonical: path, languages },
    ...(lang === "en" && thai ? { robots: { index: false, follow: true } } : {}),
    // The name and picture LINE / Facebook show when the link is pasted. The picture comes
    // from opengraph-image.tsx / twitter-image.tsx next to this page.
    openGraph: { type: "website", locale: lang === "en" ? "en_US" : "th_TH", siteName: "KruAorry", title, description, url: path },
    twitter: { card: "summary_large_image", title, description },
  };
}

function copyOffer(set: LibrarySet, authenticated: boolean, lang: LiveLang, t: LibraryText): { button: CopyOffer | null; save: SaveOffer | null } {
  const live = `/app/live?copy=${set.code}`;
  if (set.isMine) return { button: null, save: null };
  if (set.canCopy) {
    return {
      button: { href: live, label: t.copyEdit, note: null },
      save: { href: live, title: t.copyEditTitle, hint: t.copyEditHint, button: t.copyEdit },
    };
  }
  // Copying needs a paid plan, which is paid in Thailand only for now (ครูเลือก 5 ธ.ค.: ยังไม่รับเงินต่างชาติ):
  // the English page offers what is free and says nothing about plans.
  if (lang === "en") return { button: null, save: null };
  if (authenticated) {
    const upgrade = `/membership?returnTo=${encodeURIComponent(`/games/${set.code}`)}`;
    return {
      button: { href: upgrade, label: "คัดลอกไปแก้ (แพ็กเสียเงิน)", note: "เล่นบนจอได้ฟรี · พิมพ์ใบงานได้เมื่อใช้ Teacher Pro · คัดลอกไปแก้ได้เมื่อใช้แพ็กเสียเงิน" },
      save: { href: upgrade, title: "อยากเก็บชุดนี้ไว้แก้เอง?", hint: "คัดลอกชุดของเพื่อนครูไปแก้ได้เมื่อใช้แพ็กเสียเงิน · เล่นบนจอยังใช้ได้ฟรี", button: "ดูแพ็กสมาชิก" },
    };
  }
  return {
    button: { href: live, label: "เข้าสู่ระบบเพื่อคัดลอก", note: "เล่นบนจอได้ฟรีไม่ต้องสมัคร · พิมพ์ใบงานได้เมื่อใช้ Teacher Pro · คัดลอกไปแก้ได้เมื่อใช้แพ็กเสียเงิน" },
    save: { href: live, title: "อยากเก็บชุดนี้ไว้แก้เอง?", hint: "คัดลอกไปแก้ได้เมื่อใช้แพ็กเสียเงิน (ต้องเข้าสู่ระบบก่อน)", button: "เข้าสู่ระบบ" },
  };
}

export async function LibrarySetPage({ code, lang }: { code: string; lang: LiveLang }) {
  const t = libraryText(lang);
  const [loaded, viewer, worksheet] = await Promise.all([loadLibrarySet(code), loadPublicResourceViewer(), loadWorksheetAccess()]);
  const home = libraryHomePath(lang);

  if (loaded.state !== "ok") {
    return (
      <div className="kru-fg">
        <PublicTopBar actionHref={home} actionLabel={t.libraryName} />
        <main className="kru-fg__main">
          <div className="kru-fg-empty">
            <Mascot size={72} decorative />
            <p>{loaded.state === "missing" ? t.libraryMissing : t.setFailed}</p>
            <Link href={home} className="kru-btn kru-btn--primary">{t.goLibrary}</Link>
          </div>
        </main>
      </div>
    );
  }
  const set = loaded.value;
  if (!set) notFound();

  const info = SUBJECT_INFO[set.subject];
  const offer = copyOffer(set, viewer.authenticated, lang, t);
  const thHref = libraryPath(set.code, "th");
  const enHref = libraryPath(set.code, "en");
  return (
    <div className="kru-fg kru-teach">
      <TrackOnMount event="library_set_view" properties={{ subject: set.subject, grade: set.grade, lang }} />
      <PublicTopBar actionHref="/app/live" actionLabel={t.makeOwn} lang={{ current: lang, thHref, enHref, label: t.langNav }} />
      {lang === "th" && <EnglishOffer />}
      {!viewer.authenticated && <SignupBanner code={set.code} lang={lang} />}
      <main className="kru-fg__main">
        <TrialInvite lang={lang} />
        <Link href={home} className="kru-fg-back"><ChevronLeft size={18} aria-hidden="true" /> {t.libraryName}</Link>
        {lang === "th" && isOnetP6Set(set) && (
          <>
            {/* O-NET ป.6 sets belong to the ติว O-NET ป.6 page (หน้า SEO 10 ธ.ค. 2569). */}
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbListJsonLd([
              { name: "KruAorry", path: "/" },
              { name: "ติว O-NET ป.6", path: ONET_P6_PATH },
              { name: set.title, path: libraryPath(set.code, "th") },
            ])) }} />
            <Link href={ONET_P6_PATH} className="kru-fg-back kru-fg-onet-back">← ดูเกมติว O-NET ป.6 ทั้งหมด</Link>
          </>
        )}

        <header className="kru-fg-set">
          <span className={`kru-fg-set__cover kru-fg-bg-${info.tone}`} aria-hidden="true">{set.cover}</span>
          <div>
            <SubjectChips card={set} lang={lang} />
            <h1>{set.title}</h1>
            <p className="kru-fg-set__meta">
              <span>{t.questionCount(set.questionCount)}{set.creatorName ? t.byCreator(set.creatorName) : ""}</span>
              <span><Play size={14} fill="currentColor" aria-hidden="true" /> {t.played(compactCount(set.plays))}</span>
              <span><Heart size={14} aria-hidden="true" /> {compactCount(set.likes)}</span>
            </p>
          </div>
          <LibraryActions code={set.code} title={set.title} cover={set.cover} liked={set.liked} likes={set.likes} authenticated={viewer.authenticated} copy={offer.button} worksheet={worksheet} lang={lang} />
          {set.isMine && <p className="kru-fg-note">{t.mineNoteBefore}<Link href="/app/live">{t.makeOwn}</Link>{t.mineNoteAfter}</p>}
        </header>

        <section className="kru-teach__section" id="play" aria-labelledby="lib-play-title">
          <div className="kru-teach__heading">
            <h2 id="lib-play-title">{t.playTitle}</h2>
            <p>{t.playHint}</p>
          </div>
          <TeachPlay
            slug={`library-${set.code}`}
            authenticated={viewer.authenticated}
            questionSets={[{ id: "library", label: set.title, saveTitle: set.title, questions: set.questions, bestFor: ["boxes", "wheel", "cards", "match"] }]}
            save={offer.save}
            live={{ href: `/app/live?live=${set.code}` }}
            lang={lang}
            spareSource={{ code: set.code, title: set.title, subject: set.subject, grade: set.grade }}
          />
        </section>

        <LibraryHomework code={set.code} title={set.title} authenticated={viewer.authenticated} lang={lang} />

        <section className="kru-fg-box" aria-labelledby="lib-preview-title">
          <h2 id="lib-preview-title">{t.previewTitle}</h2>
          <ol className="kru-fg-preview">
            {set.questions.slice(0, 3).map((question, index) => (
              <li key={index}>
                <p>
                  <QuestionPicture question={question} className="kru-pic kru-fg-preview__pic" imageClassName="kru-fg-preview__photo" />
                  {question.snd && <SoundButton path={question.snd} label={t.listen} stopLabel={t.stopListen} variant="mini" className="kru-fg-preview__sound" />}
                  {question.listen && <span className="kru-fg-preview__listen">{t.listenTag}</span>}
                  {question.text}
                </p>
                <ul>
                  {question.choices.map((choice, choiceIndex) => (
                    <li key={choiceIndex}><b>{choiceLetter(choiceIndex, lang)}.</b> {question.imgs?.[choiceIndex] && <QuizImage path={question.imgs[choiceIndex]} className="kru-fg-preview__img" />} {choice}{question.snds?.[choiceIndex] && <SoundButton path={question.snds[choiceIndex]} label={t.listen} stopLabel={t.stopListen} variant="mini" className="kru-fg-preview__sound" />}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          {set.questions.length > 3 && <p className="kru-fg-sub">{t.moreQuestions(set.questions.length - 3)} · <Link href={`${libraryPath(set.code, lang)}/print?answers=1`}>{worksheet === "allowed" ? t.seeAllWithAnswers : t.seeAllWithAnswersPro}</Link></p>}
        </section>
      </main>
    </div>
  );
}
