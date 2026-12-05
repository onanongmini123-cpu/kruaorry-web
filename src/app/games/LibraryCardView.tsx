import Link from "next/link";
import { Heart, Play } from "lucide-react";
import { SUBJECT_INFO, gradeLabel, type LibraryCard, type LibraryPreview } from "@/lib/liveQuizLibrary";
import { hasThai, libraryText } from "@/lib/libraryText";
import { libraryPath } from "@/lib/libraryShare";
import { choiceLetter, type LiveLang } from "@/lib/liveQuizText";
import { compactCount } from "./libraryParams";
import { QuizImage } from "@/components/live/QuizImage";

export function SubjectChips({ card, lang = "th" }: { card: Pick<LibraryCard, "subject" | "grade">; lang?: LiveLang }) {
  const info = SUBJECT_INFO[card.subject];
  return (
    <span className="kru-fg-chips">
      <b className={`kru-fg-tone-${info.tone}`}>{info[lang]}</b>
      <b className="kru-fg-grade">{gradeLabel(card.grade, lang)}</b>
    </span>
  );
}

export function CardStats({ card, lang = "th" }: { card: Pick<LibraryCard, "plays" | "likes">; lang?: LiveLang }) {
  const t = libraryText(lang);
  return (
    <span className="kru-fg-stats">
      <span title={t.playsTitle}><Play size={13} fill="currentColor" aria-hidden="true" /> {compactCount(card.plays)}<span className="kru-fg-sr">{t.playsSr}</span></span>
      <span title={t.likesTitle}><Heart size={13} aria-hidden="true" /> {compactCount(card.likes)}<span className="kru-fg-sr">{t.likesSr}</span></span>
    </span>
  );
}

/** The first question drawn like the game's question screen: picture, question, answer cards. */
export function GameThumb({ preview, lang = "th" }: { preview: LibraryPreview; lang?: LiveLang }) {
  return (
    <span className={`kru-fg-thumb${preview.pic ? "" : " kru-fg-thumb--nopic"}`}>
      {preview.pic ? <span className="kru-fg-thumb__pic">{preview.pic}</span> : null}
      <span className="kru-fg-thumb__q">{preview.text}</span>
      <span className={`kru-fg-thumb__choices${preview.choices.length === 3 ? " kru-fg-thumb__choices--3" : ""}`}>
        {preview.choices.map((choice, index) => (
          <span key={index} className={`kru-fg-thumb__c kru-fg-thumb__c--${index}`}>
            <b>{choiceLetter(index, lang)}</b>
            <span>{choice}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

/** On the English pages: sets written in Thai say so, until each set carries its own language. */
function cardIsThai(card: LibraryCard): boolean {
  return hasThai(card.title) || (card.preview ? hasThai(card.preview.text) || card.preview.choices.some(hasThai) : false);
}

export function LibraryCardView({ card, rank, compact = false, lang = "th" }: { card: LibraryCard; rank?: number; compact?: boolean; lang?: LiveLang }) {
  const t = libraryText(lang);
  const tone = SUBJECT_INFO[card.subject].tone;
  return (
    <Link href={libraryPath(card.code, lang)} className={`kru-fg-card${compact ? " kru-fg-card--rail" : ""}`}>
      <span className={`kru-fg-cover kru-fg-bg-${tone}`} aria-hidden="true">
        {card.coverImg
          ? <QuizImage path={card.coverImg} className="kru-fg-cover__img" />
          : card.preview ? <GameThumb preview={card.preview} lang={lang} /> : <span className="kru-fg-cover__pic">{card.cover}</span>}
        {rank ? <em className="kru-fg-rank">#{rank}</em> : null}
      </span>
      <span className="kru-fg-card__body">
        <SubjectChips card={card} lang={lang} />
        <span className="kru-fg-card__title">{card.title}</span>
        <span className="kru-fg-meta">
          {t.questionCount(card.questionCount)}{card.creatorName ? ` · ${card.creatorName}` : ""}
          {lang === "en" && cardIsThai(card) ? <b className="kru-fg-langtag">{t.inThai}</b> : null}
        </span>
        <CardStats card={card} lang={lang} />
      </span>
    </Link>
  );
}
