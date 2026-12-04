"use client";

import { useEffect, useState } from "react";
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
import "../../app/live/live.css";
import "../../app/live/modes/modes.css";

type ScreenMode = Exclude<PlayMode, "live">;

const SCREEN_MODES: { mode: ScreenMode; icon: string; name: string; desc: string }[] = [
  { mode: "boxes", icon: "🎁", name: "กล่องปริศนา", desc: "แบ่งทีม เปิดกล่องทีละใบ ครูให้แต้ม" },
  { mode: "wheel", icon: "🎡", name: "วงล้อสุ่มคำถาม", desc: "หมุนสุ่มข้อ ทั้งห้องช่วยกันตอบ" },
  { mode: "cards", icon: "🃏", name: "บัตรคำพลิก", desc: "ทวนทีละใบ พลิกดูคำตอบ" },
  { mode: "match", icon: "🔗", name: "จับคู่", desc: "จับคู่คำถามกับคำตอบให้ครบ" },
];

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
}: {
  slug: string;
  questionSets: Pick<TeachingQuestionSet, "id" | "label" | "saveTitle" | "questions" | "bestFor">[];
  authenticated: boolean;
  save?: SaveOffer | null;
  live?: LiveOffer | null;
}) {
  // The page and its questions are Thai, so the game starts in Thai whatever the browser language.
  const [lang, setLang] = useState<LiveLang>("th");
  const [themeId] = useLiveTheme();
  const [chosenId, setChosenId] = useState(questionSets[0]?.id ?? "");
  const [playing, setPlaying] = useState<ScreenMode | null>(null);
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

  const open = (mode: ScreenMode) => {
    trackEvent("teaching_set_play", { slug, mode, stage: chosen.id });
    setPlaying(mode);
  };

  const common = { set, lang, themeId, onLangChange: setLang, onBack: () => setPlaying(null) };

  return (
    <div className="kru-teachplay">
      {questionSets.length > 1 && <div className="kru-teachplay__sets" role="radiogroup" aria-label="ชุดคำถาม">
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
      <p className="kru-teachplay__sample">ตัวอย่างข้อ 1: <b>{chosen.questions[0]?.text}</b></p>

      <ul className="kru-teachplay__modes">
        {live && (
          <li>
            <a
              href={live.href}
              className="kru-teachplay__phones"
              onClick={() => trackEvent("library_live", { stage: "click", authenticated })}
            >
              <span className="kru-teachplay__icon" aria-hidden="true">📱</span>
              <span className="kru-teachplay__name">แข่งสด</span>
              <span className="kru-teachplay__desc">นักเรียนตอบจากมือถือ ใส่รหัส 6 หลัก{authenticated ? "" : " · เข้าสู่ระบบก่อน (สมัครฟรี)"}</span>
              <span className="kru-teachplay__tag">ใช้มือถือ</span>
            </a>
          </li>
        )}
        {SCREEN_MODES.map((item) => (
          <li key={item.mode}>
            <button type="button" onClick={() => open(item.mode)} data-best={chosen.bestFor.includes(item.mode) ? "true" : "false"}>
              <span className="kru-teachplay__icon" aria-hidden="true">{item.icon}</span>
              <span className="kru-teachplay__name">{item.name}</span>
              <span className="kru-teachplay__desc">{item.desc}</span>
              {chosen.bestFor.includes(item.mode) && <span className="kru-teachplay__best">เหมาะกับชุดนี้</span>}
            </button>
          </li>
        ))}
      </ul>

      {save !== null && <div className="kru-teachplay__live">
        <Smartphone size={22} aria-hidden="true" />
        <div>
          <b>{save?.title ?? "อยากให้เด็กตอบจากมือถือ หรือเก็บชุดนี้ไว้แก้เอง?"}</b>
          <p>{save?.hint ?? `เพิ่มชุดคำถามนี้เข้า "สร้างเกมเอง" ของคุณครู แล้วเปิดห้องแข่งสดหรือแก้คำถามได้ · บัญชีฟรีเก็บได้ 5 ชุด${authenticated ? "" : " (ยังไม่มีบัญชี สมัครฟรีได้ที่หน้าเข้าสู่ระบบ)"}`}</p>
        </div>
        <a
          className="kru-btn kru-btn--secondary"
          href={save?.href ?? `/app/live?template=${encodeURIComponent(slug)}`}
          onClick={() => trackEvent(save ? "shared_set_copy" : "teaching_set_save", { slug, stage: chosen.id, authenticated })}
        >
          {save?.button ?? (authenticated ? "เพิ่มเข้าเกมของฉัน" : "เข้าสู่ระบบแล้วเพิ่มชุดนี้")}
        </a>
      </div>}

      {playing && (
        <div className="kru-teachplay__stage" role="dialog" aria-modal="true" aria-label={chosen.label}>
          {playing === "boxes" && <BoxesMode {...common} />}
          {playing === "wheel" && <WheelMode {...common} />}
          {playing === "cards" && <CardsMode {...common} />}
          {playing === "match" && <MatchMode {...common} />}
        </div>
      )}
    </div>
  );
}
