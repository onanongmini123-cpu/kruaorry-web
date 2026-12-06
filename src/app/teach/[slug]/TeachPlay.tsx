"use client";

import { useCallback, useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import type { LiveQuizSet } from "@/lib/liveQuiz";
import type { PlayMode } from "@/lib/liveQuizModes";
import { trackEvent } from "@/lib/analytics";
import type { LiveLang } from "@/lib/liveQuizText";
import type { TeachingQuestionSet } from "@/lib/teachingSets";
import { useLiveTheme } from "@/lib/useLiveTheme";
import { BoxesMode } from "../../app/live/modes/BoxesMode";
import { CardsMode } from "../../app/live/modes/CardsMode";
import { MatchMode } from "../../app/live/modes/MatchMode";
import { WheelMode } from "../../app/live/modes/WheelMode";
import { LadderMode } from "../../app/live/modes/ladder/LadderMode";
import { borrowSpares } from "../../app/live/modes/ladder/borrowSpares";
import { ladderText } from "../../app/live/modes/ladder/ladderText";
import type { LibraryGrade, LibrarySubject } from "@/lib/liveQuizLibrary";
import "../../app/live/live.css";
import "../../app/live/modes/modes.css";

type ScreenMode = Exclude<PlayMode, "live">;
/** บันไดดาว: a team game on the screen, kept apart from the play modes of "สร้างเกมเอง". */
type Playing = ScreenMode | "ladder";

const SCREEN_MODES: { mode: ScreenMode; icon: string }[] = [
  { mode: "boxes", icon: "🎁" },
  { mode: "wheel", icon: "🎡" },
  { mode: "cards", icon: "🃏" },
  { mode: "match", icon: "🔗" },
];

// Thai on the Thai pages; English on /en/games and /en/s (ครูเลือก 5 ธ.ค.).
const WORDS = {
  th: {
    modes: {
      boxes: { name: "กล่องปริศนา", desc: "แบ่งทีม เปิดกล่องทีละใบ ครูให้แต้ม" },
      wheel: { name: "วงล้อสุ่มคำถาม", desc: "หมุนสุ่มข้อ ทั้งห้องช่วยกันตอบ" },
      cards: { name: "บัตรคำพลิก", desc: "ทวนทีละใบ พลิกดูคำตอบ" },
      match: { name: "จับคู่", desc: "จับคู่คำถามกับคำตอบให้ครบ" },
    } as Record<ScreenMode, { name: string; desc: string }>,
    sets: "ชุดคำถาม",
    sample: "ตัวอย่างข้อ 1: ",
    live: "แข่งสด",
    liveDesc: "นักเรียนตอบจากมือถือ ใส่รหัส 6 หลัก",
    liveGuest: " · เข้าสู่ระบบก่อน (สมัครฟรี)",
    liveTag: "ใช้มือถือ",
    best: "เหมาะกับชุดนี้",
    saveTitle: "อยากให้เด็กตอบจากมือถือ หรือเก็บชุดนี้ไว้แก้เอง?",
    saveHint: (authenticated: boolean) => `เพิ่มชุดคำถามนี้เข้า "สร้างเกมเอง" ของคุณครู แล้วเปิดห้องแข่งสดหรือแก้คำถามได้ · บัญชีฟรีเก็บได้ 5 ชุด${authenticated ? "" : " (ยังไม่มีบัญชี สมัครฟรีได้ที่หน้าเข้าสู่ระบบ)"}`,
    saveButton: (authenticated: boolean) => (authenticated ? "เพิ่มเข้าเกมของฉัน" : "เข้าสู่ระบบแล้วเพิ่มชุดนี้"),
  },
  en: {
    modes: {
      boxes: { name: "Mystery boxes", desc: "Teams open boxes one by one, the teacher gives points" },
      wheel: { name: "Spin the wheel", desc: "Spin for a question, the whole class answers" },
      cards: { name: "Flashcards", desc: "Review card by card, flip for the answer" },
      match: { name: "Matching", desc: "Match every question to its answer" },
    } as Record<ScreenMode, { name: string; desc: string }>,
    sets: "Question sets",
    sample: "Question 1: ",
    live: "Live quiz",
    liveDesc: "Students join on phones with a 6-digit code",
    liveGuest: " · sign in first (free)",
    liveTag: "Phones",
    best: "Good fit",
    saveTitle: "Want students to answer on phones, or keep this set to edit?",
    saveHint: (authenticated: boolean) => `Add this set to "Make your own" to open a live quiz or edit the questions · a free account keeps 5 sets${authenticated ? "" : " (no account yet? sign up free on the sign-in page)"}`,
    saveButton: (authenticated: boolean) => (authenticated ? "Add to my games" : "Sign in and add this set"),
  },
};

/** A "แข่งสด" card before the on-screen games: students answer on their phones (teacher signs in). */
export interface LiveOffer {
  href: string;
}

export interface SaveOffer {
  href: string;
  title: string;
  hint: string;
  button: string;
}

/**
 * Question sets played on the teacher's screen with no account: used by ready-to-teach
 * pages and by shared-set links. `save` replaces the default "add to my games" box; `null` hides it.
 */
export function TeachPlay({
  slug,
  questionSets,
  authenticated,
  save,
  live,
  lang: pageLang = "th",
  spareSource,
}: {
  slug: string;
  questionSets: Pick<TeachingQuestionSet, "id" | "label" | "saveTitle" | "questions" | "bestFor">[];
  authenticated: boolean;
  save?: SaveOffer | null;
  live?: LiveOffer | null;
  /** The page's language; the game starts in it whatever the browser language. */
  lang?: LiveLang;
  /** A library set: บันไดดาว may borrow spare questions from sets of the same subject and grade. */
  spareSource?: { code: string; title: string; subject: LibrarySubject; grade: LibraryGrade } | null;
}) {
  const [lang, setLang] = useState<LiveLang>(pageLang);
  const w = WORDS[pageLang];
  const [themeId] = useLiveTheme();
  const [chosenId, setChosenId] = useState(questionSets[0]?.id ?? "");
  const [playing, setPlaying] = useState<Playing | null>(null);
  const loadSpares = useCallback(() => (spareSource ? borrowSpares(spareSource) : Promise.resolve([])), [spareSource]);
  const chosen = questionSets.find((set) => set.id === chosenId) ?? questionSets[0];

  // The game covers the page; the page underneath should not scroll with it.
  useEffect(() => {
    if (!playing) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [playing]);

  if (!chosen) return null;
  const set: LiveQuizSet = { id: `teach-${slug}-${chosen.id}`, title: chosen.saveTitle, questions: chosen.questions, updatedAt: "" };

  const open = (mode: Playing) => {
    trackEvent("teaching_set_play", { slug, mode, stage: chosen.id });
    setPlaying(mode);
  };

  const common = { set, lang, themeId, onLangChange: setLang, onBack: () => setPlaying(null) };

  return (
    <div className="kru-teachplay">
      {questionSets.length > 1 && <div className="kru-teachplay__sets" role="radiogroup" aria-label={w.sets}>
        {questionSets.map((questionSet) => (
          <button
            key={questionSet.id}
            type="button"
            role="radio"
            aria-checked={questionSet.id === chosen.id}
            onClick={() => setChosenId(questionSet.id)}
          >
            {questionSet.label}
          </button>
        ))}
      </div>}
      <p className="kru-teachplay__sample">{w.sample}<b>{chosen.questions[0]?.text}</b></p>

      <ul className="kru-teachplay__modes">
        {live && (
          <li>
            <a
              href={live.href}
              className="kru-teachplay__phones"
              onClick={() => trackEvent("library_live", { stage: "click", authenticated })}
            >
              <span className="kru-teachplay__icon" aria-hidden="true">📱</span>
              <span className="kru-teachplay__name">{w.live}</span>
              <span className="kru-teachplay__desc">{w.liveDesc}{authenticated ? "" : w.liveGuest}</span>
              <span className="kru-teachplay__tag">{w.liveTag}</span>
            </a>
          </li>
        )}
        {SCREEN_MODES.map((item) => (
          <li key={item.mode}>
            <button type="button" onClick={() => open(item.mode)} data-best={chosen.bestFor.includes(item.mode) ? "true" : "false"}>
              <span className="kru-teachplay__icon" aria-hidden="true">{item.icon}</span>
              <span className="kru-teachplay__name">{w.modes[item.mode].name}</span>
              <span className="kru-teachplay__desc">{w.modes[item.mode].desc}</span>
              {chosen.bestFor.includes(item.mode) && <span className="kru-teachplay__best">{w.best}</span>}
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="kru-teachplay__ladder" onClick={() => open("ladder")} data-best="false">
            <span className="kru-teachplay__icon" aria-hidden="true">⭐</span>
            <span className="kru-teachplay__name">{ladderText(pageLang).modeName}</span>
            <span className="kru-teachplay__desc">{ladderText(pageLang).modeDesc}</span>
            <span className="kru-teachplay__tag">{pageLang === "en" ? "New" : "ใหม่"}</span>
          </button>
        </li>
      </ul>

      {save !== null && <div className="kru-teachplay__live">
        <Smartphone size={22} aria-hidden="true" />
        <div>
          <b>{save?.title ?? w.saveTitle}</b>
          <p>{save?.hint ?? w.saveHint(authenticated)}</p>
        </div>
        <a
          className="kru-btn kru-btn--secondary"
          href={save?.href ?? `/app/live?template=${encodeURIComponent(slug)}`}
          onClick={() => trackEvent(save ? "shared_set_copy" : "teaching_set_save", { slug, stage: chosen.id, authenticated })}
        >
          {save?.button ?? w.saveButton(authenticated)}
        </a>
      </div>}

      {playing && (
        <div className="kru-teachplay__stage" role="dialog" aria-modal="true" aria-label={chosen.label}>
          {playing === "boxes" && <BoxesMode {...common} />}
          {playing === "wheel" && <WheelMode {...common} />}
          {playing === "cards" && <CardsMode {...common} />}
          {playing === "match" && <MatchMode {...common} />}
          {playing === "ladder" && <LadderMode {...common} loadSpares={spareSource ? loadSpares : undefined} />}
        </div>
      )}
    </div>
  );
}
