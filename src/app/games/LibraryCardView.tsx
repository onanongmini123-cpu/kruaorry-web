import Link from "next/link";
import { Heart, Play } from "lucide-react";
import { SUBJECT_INFO, gradeLabel, type LibraryCard, type LibraryPreview } from "@/lib/liveQuizLibrary";
import { compactCount } from "./libraryParams";
import { QuizImage } from "@/components/live/QuizImage";

export function SubjectChips({ card }: { card: Pick<LibraryCard, "subject" | "grade"> }) {
  const info = SUBJECT_INFO[card.subject];
  return (
    <span className="kru-fg-chips">
      <b className={`kru-fg-tone-${info.tone}`}>{info.th}</b>
      <b className="kru-fg-grade">{gradeLabel(card.grade)}</b>
    </span>
  );
}

export function CardStats({ card }: { card: Pick<LibraryCard, "plays" | "likes"> }) {
  return (
    <span className="kru-fg-stats">
      <span title="จำนวนครั้งที่เปิดเล่น"><Play size={13} fill="currentColor" aria-hidden="true" /> {compactCount(card.plays)}<span className="kru-fg-sr"> ครั้งที่เล่น</span></span>
      <span title="ถูกใจ"><Heart size={13} aria-hidden="true" /> {compactCount(card.likes)}<span className="kru-fg-sr"> ถูกใจ</span></span>
    </span>
  );
}

const CHOICE_LETTERS = ["ก", "ข", "ค", "ง"];

/** The first question drawn like the game's question screen: picture, question, answer cards. */
export function GameThumb({ preview }: { preview: LibraryPreview }) {
  return (
    <span className={`kru-fg-thumb${preview.pic ? "" : " kru-fg-thumb--nopic"}`}>
      {preview.pic ? <span className="kru-fg-thumb__pic">{preview.pic}</span> : null}
      <span className="kru-fg-thumb__q">{preview.text}</span>
      <span className={`kru-fg-thumb__choices${preview.choices.length === 3 ? " kru-fg-thumb__choices--3" : ""}`}>
        {preview.choices.map((choice, index) => (
          <span key={index} className={`kru-fg-thumb__c kru-fg-thumb__c--${index}`}>
            <b>{CHOICE_LETTERS[index]}</b>
            <span>{choice}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

export function LibraryCardView({ card, rank, compact = false }: { card: LibraryCard; rank?: number; compact?: boolean }) {
  const tone = SUBJECT_INFO[card.subject].tone;
  return (
    <Link href={`/games/${card.code}`} className={`kru-fg-card${compact ? " kru-fg-card--rail" : ""}`}>
      <span className={`kru-fg-cover kru-fg-bg-${tone}`} aria-hidden="true">
        {card.coverImg
          ? <QuizImage path={card.coverImg} className="kru-fg-cover__img" />
          : card.preview ? <GameThumb preview={card.preview} /> : <span className="kru-fg-cover__pic">{card.cover}</span>}
        {rank ? <em className="kru-fg-rank">#{rank}</em> : null}
      </span>
      <span className="kru-fg-card__body">
        <SubjectChips card={card} />
        <span className="kru-fg-card__title">{card.title}</span>
        <span className="kru-fg-meta">{card.questionCount} ข้อ{card.creatorName ? ` · ${card.creatorName}` : ""}</span>
        <CardStats card={card} />
      </span>
    </Link>
  );
}
