"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { WorksheetAccess } from "@/lib/libraryWorksheetAccess";
import { BIRTHDAY_KIT_LESSONS as L, genericSteps, isTextPicture, type KitWord } from "./data";

type Tab = "cards" | "games" | "slides" | "sheets" | "steps";
type GameMode = "listen" | "pic" | "match";
type QuizState = { answer: KitWord; options: KitWord[]; done: boolean; pick: number | null };
type MatchState = { left: KitWord[]; right: KitWord[]; sel: ["e" | "t", string] | null; done: Set<string> };

const TABS: { id: Tab; label: string }[] = [
  { id: "cards", label: "🃏 บัตรคำ + เสียง" },
  { id: "games", label: "🎮 เกมทบทวน" },
  { id: "slides", label: "🖥️ สไลด์สอน" },
  { id: "sheets", label: "📝 ใบงาน" },
  { id: "steps", label: "📋 ลำดับการสอน" },
];

function shuffle<T>(items: readonly T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Reads aloud with the voice on the teacher's own device (it differs between phones and computers). */
function say(text: string) {
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/\.\.\./g, ", "));
    u.lang = "en-US";
    u.rate = 0.8;
    const voices = synth.getVoices();
    const voice = voices.find((v) => /en-US/i.test(v.lang)) ?? voices.find((v) => /^en/i.test(v.lang));
    if (voice) u.voice = voice;
    synth.speak(u);
  } catch {
    /* no speech on this device */
  }
}

function Pic({ picture, big }: { picture: string; big?: boolean }) {
  const text = isTextPicture(picture);
  return <div className={`kru-kit__pic${text ? " is-text" : ""}${big ? " is-big" : ""}`} aria-hidden="true">{picture}</div>;
}

function pool(cur: number): KitWord[] {
  let p: KitWord[] = [...L[cur].words];
  if (p.length < 4) p = p.concat(L[(cur + 1) % L.length].words, L[(cur + L.length - 1) % L.length].words);
  return p;
}

function newQuiz(cur: number): QuizState {
  const words = L[cur].words;
  const answer = words[Math.floor(Math.random() * words.length)];
  const others = shuffle(pool(cur).filter((w) => w[0] !== answer[0] && w[2] !== answer[2])).slice(0, 3);
  return { answer, options: shuffle([answer, ...others]), done: false, pick: null };
}

function newMatch(cur: number): MatchState {
  const v = shuffle(L[cur].words).slice(0, 6);
  return { left: shuffle(v), right: shuffle(v), sel: null, done: new Set() };
}

export function BirthdayKit({ access }: { access: WorksheetAccess }) {
  const member = access === "allowed";
  const [cur, setCur] = useState(0);
  const [tab, setTab] = useState<Tab>("cards");
  const lesson = L[cur];
  const panelRef = useRef<HTMLElement>(null);

  const choose = (i: number) => { setCur(i); };
  const goTab = (t: Tab) => { setTab(t); panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  useEffect(() => { try { window.speechSynthesis.getVoices(); } catch { /* none */ } }, []);

  return (
    <>
      <div className="kru-kit__start">
        <button type="button" className="kru-btn kru-btn--primary kru-btn--lg" onClick={() => goTab("cards")}>เริ่มสอนคาบนี้</button>
        <button type="button" className="kru-btn kru-btn--secondary kru-btn--lg" onClick={() => goTab("sheets")}>ใบงาน</button>
      </div>

      <section className="kru-kit__lessons" aria-labelledby="kit-lessons">
        <h2 id="kit-lessons">เลือกคาบที่จะสอน</h2>
        <div className="kru-kit__chips" role="group" aria-label="คาบ">
          {L.map((l, i) => (
            <button key={l.title} type="button" className="kru-kit__chip" aria-pressed={i === cur} onClick={() => choose(i)}>
              <small>คาบที่ {i + 1}{i === 0 ? " · ฟรีครบ" : ""}</small>
              <b lang="en">{l.title}</b>
            </button>
          ))}
        </div>
      </section>

      <section className="kru-kit__panel" ref={panelRef} aria-labelledby="kit-lesson-title">
        <div className="kru-kit__ph">
          <div>
            <h2 id="kit-lesson-title">คาบที่ {cur + 1} <span lang="en">{lesson.title}</span></h2>
            <p>{lesson.method} · 60 นาที · ใบงานที่ 5.{cur + 1} {lesson.sheet}</p>
          </div>
          {member && <span className="kru-kit__badge">สมาชิก · ใช้ได้ทุกอย่าง</span>}
        </div>
        <div className="kru-kit__tabs" role="tablist" aria-label="เครื่องมือของคาบนี้">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" className="kru-kit__tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
        <div className="kru-kit__body" role="tabpanel">
          {tab === "cards" && <CardsTab key={cur} cur={cur} />}
          {tab === "games" && <GamesTab key={cur} cur={cur} />}
          {tab === "slides" && <SlidesTab key={cur} cur={cur} member={member} access={access} />}
          {tab === "sheets" && <SheetsTab key={cur} cur={cur} member={member} access={access} />}
          {tab === "steps" && <StepsTab cur={cur} />}
        </div>
      </section>
    </>
  );
}

function CardsTab({ cur }: { cur: number }) {
  const lesson = L[cur];
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const timers = useRef<number[]>([]);
  useEffect(() => () => { timers.current.forEach((t) => window.clearTimeout(t)); }, []);
  const playAll = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = lesson.words.map((w, i) => window.setTimeout(() => say(w[0]), i * 1600));
  };
  const tap = (i: number) => {
    setFlipped((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i); else { next.add(i); say(lesson.words[i][0]); }
      return next;
    });
  };
  return (
    <>
      <div className="kru-kit__bar">
        <button type="button" className="kru-btn kru-btn--primary" onClick={playAll}>▶ ฟังทั้งหมด</button>
        <span className="kru-kit__note">แตะบัตรเพื่อฟังเสียง แตะอีกครั้งเพื่อซ่อนความหมาย</span>
      </div>
      <div className="kru-kit__cards">
        {lesson.words.map((w, i) => (
          <button key={w[0]} type="button" className={`kru-kit__fc${flipped.has(i) ? " is-flip" : ""}`} onClick={() => tap(i)}>
            <Pic picture={w[2]} />
            <div className="kru-kit__w" lang="en">{w[0]}</div>
            <div className="kru-kit__th">{flipped.has(i) ? w[1] : ""}</div>
          </button>
        ))}
      </div>
      <div className="kru-kit__lang">
        <b>ประโยคหลัก</b>
        {lesson.sentences.map((s) => (
          <div key={s}><span lang="en">{s}</span><button type="button" className="kru-kit__say" aria-label={`ฟัง ${s}`} onClick={() => say(s)}>🔊</button></div>
        ))}
      </div>
    </>
  );
}

function GamesTab({ cur }: { cur: number }) {
  const [mode, setMode] = useState<GameMode>("listen");
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [quiz, setQuiz] = useState<QuizState>(() => newQuiz(cur));
  const [match, setMatch] = useState<MatchState>(() => newMatch(cur));

  const nextQuiz = useCallback((m: GameMode) => {
    const q = newQuiz(cur);
    setQuiz(q);
    if (m === "listen") window.setTimeout(() => say(q.answer[0]), 150);
  }, [cur]);

  const pickMode = (m: GameMode) => {
    setMode(m);
    if (m === "match") setMatch(newMatch(cur)); else nextQuiz(m);
  };

  const answer = (i: number) => {
    if (quiz.done) return;
    setQuiz({ ...quiz, done: true, pick: i });
    say(quiz.answer[0]);
  };

  const tapMatch = (side: "e" | "t", key: string) => {
    setMatch((m) => {
      if (m.sel && m.sel[0] !== side) {
        const done = new Set(m.done);
        if (m.sel[1] === key) { done.add(key); say(key); }
        return { ...m, sel: null, done };
      }
      return { ...m, sel: [side, key] };
    });
  };

  const modes: [GameMode, string, string][] = [
    ["listen", "ฟังแล้วเลือกภาพ", "ครูกดฟัง ทั้งห้องชี้ภาพ"],
    ["pic", "ดูภาพ ทายคำ", "เห็นภาพ เลือกคำอังกฤษ"],
    ["match", "จับคู่คำ–ความหมาย", "แตะคำ แล้วแตะความหมาย"],
  ];

  return (
    <>
      <div className="kru-kit__modes">
        {modes.map(([m, name, desc]) => (
          <button key={m} type="button" className="kru-kit__mode" aria-pressed={mode === m} onClick={() => pickMode(m)}><b>{name}</b><small>{desc}</small></button>
        ))}
      </div>
      <div className="kru-kit__stage">
        <div className="kru-kit__score">
          {(["A", "B"] as const).map((team, i) => (
            <span key={team} className="kru-kit__team">ทีม {team} {score[i]}
              <button type="button" aria-label={`ให้แต้มทีม ${team}`} onClick={() => setScore((s) => (i === 0 ? [s[0] + 1, s[1]] : [s[0], s[1] + 1]))}>+1</button>
            </span>
          ))}
        </div>
        {mode === "match" ? (
          <>
            <div className="kru-kit__match">
              {match.left.map((w, i) => {
                const r = match.right[i];
                return [
                  <button key={`e${w[0]}`} type="button" lang="en" className={`kru-kit__opt${match.done.has(w[0]) ? " is-done" : ""}${match.sel?.[0] === "e" && match.sel[1] === w[0] ? " is-sel" : ""}`} onClick={() => tapMatch("e", w[0])}>{w[0]}</button>,
                  <button key={`t${r[0]}`} type="button" className={`kru-kit__opt${match.done.has(r[0]) ? " is-done" : ""}${match.sel?.[0] === "t" && match.sel[1] === r[0] ? " is-sel" : ""}`} onClick={() => tapMatch("t", r[0])}>{r[1]}</button>,
                ];
              })}
            </div>
            {match.done.size === match.left.length && (
              <><p className="kru-kit__q">เก่งมาก! 🎉</p><button type="button" className="kru-btn kru-btn--primary kru-kit__next" onClick={() => setMatch(newMatch(cur))}>เล่นอีกรอบ</button></>
            )}
          </>
        ) : (
          <>
            {mode === "listen"
              ? <button type="button" className="kru-btn kru-btn--primary kru-kit__next" onClick={() => say(quiz.answer[0])}>🔊 ฟังอีกครั้ง</button>
              : <div className="kru-kit__q"><Pic picture={quiz.answer[2]} big /></div>}
            <div className="kru-kit__opts">
              {quiz.options.map((o, i) => {
                const state = quiz.done ? (o === quiz.answer ? " is-ok" : quiz.pick === i ? " is-no" : "") : "";
                return (
                  <button key={o[0]} type="button" className={`kru-kit__opt${mode === "listen" ? " is-pic" : ""}${state}`} lang={mode === "listen" ? undefined : "en"} onClick={() => answer(i)}>
                    {mode === "listen" ? (isTextPicture(o[2]) ? <span className="kru-kit__optText">{o[2]}</span> : o[2]) : o[0]}
                  </button>
                );
              })}
            </div>
            {quiz.done && (
              <><p className="kru-kit__q" lang="en">{quiz.answer[0]} = {quiz.answer[1]}</p>
                <button type="button" className="kru-btn kru-btn--primary kru-kit__next" onClick={() => nextQuiz(mode)}>ข้อต่อไป →</button></>
            )}
          </>
        )}
      </div>
    </>
  );
}

type Slide = { label: string; body: ReactNode };

function useDeck(cur: number): Slide[] {
  return useMemo(() => {
    const l = L[cur];
    const pics = (words: readonly KitWord[]) => words.map((w) => (isTextPicture(w[2]) ? <b key={w[0]} className="kru-kit__slideTag">{w[2]}</b> : <span key={w[0]}>{w[2]}</span>));
    const d: Slide[] = [
      { label: "หน้าแรก", body: <div><p>คาบที่ {cur + 1} · Birthday food</p><h3 lang="en">{l.title}</h3><p>วันนี้เราจะเรียนคำศัพท์ {l.words.length} คำ และฝึกพูดประโยคใหม่</p></div> },
      { label: "ชวนทาย", body: <div><h3>Let&apos;s guess!</h3><p>นี่คืออะไร? ทายเป็นภาษาอังกฤษ</p><div className="kru-kit__slideRow">{pics(l.words.slice(0, 6))}</div></div> },
      ...l.words.map((w) => ({ label: `คำศัพท์: ${w[0]}`, body: <SlideWord word={w} /> })),
      { label: "ประโยคหลัก", body: <div><h3>Let&apos;s talk!</h3><div className="kru-kit__dlg" lang="en">{l.sentences.map((s) => <div key={s}>{s}</div>)}</div></div> },
      { label: "ฝึกพูด", body: <div><h3>Your turn!</h3><p>จับคู่กับเพื่อน ผลัดกันถาม–ตอบ</p><div className="kru-kit__slideRow">{pics(l.words.slice(0, 3))}</div></div> },
      { label: "สรุป", body: <div><h3>Great job! ⭐</h3><p>วันนี้เราเรียน: <span lang="en">{l.words.map((w) => w[0]).join(", ")}</span></p><p>ใบงานที่ 5.{cur + 1} {l.sheet}</p></div> },
    ];
    return d;
  }, [cur]);
}

function SlideWord({ word }: { word: KitWord }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <Pic picture={word[2]} />
      <div className="kru-kit__slideW" lang="en">{word[0]}</div>
      <button type="button" className="kru-kit__rev" onClick={() => say(word[0])}>🔊 ฟัง</button>{" "}
      <button type="button" className="kru-kit__rev" onClick={() => setShown(true)}>{shown ? word[1] : "ดูความหมาย"}</button>
    </div>
  );
}

function LockNote({ what, access }: { what: string; access: WorksheetAccess }) {
  return (
    <div className="kru-kit__locked">
      <span className="kru-kit__lockIcon" aria-hidden="true">🔒</span>
      <b>{what} สำหรับสมาชิก</b>
      <span>คาบที่ 1 เปิดดูฟรี · สมาชิกใช้ได้ครบ 13 คาบ</span>
      {access === "unknown"
        ? <span>ตรวจสอบสิทธิ์ไม่สำเร็จ ลองโหลดหน้าใหม่อีกครั้ง</span>
        : <div className="kru-kit__lockActions">
            <Link href="/membership" className="kru-btn kru-btn--primary">ดูแผนสมาชิก</Link>
            {access === "guest" && <Link href="/login?next=%2Fteach%2Frise-p3-birthday-food" className="kru-btn kru-btn--secondary">เข้าสู่ระบบ</Link>}
          </div>}
    </div>
  );
}

function SlidesTab({ cur, member, access }: { cur: number; member: boolean; access: WorksheetAccess }) {
  const deck = useDeck(cur);
  const [si, setSi] = useState(0);
  const [full, setFull] = useState(false);
  const locked = !member && cur > 0;
  const n = deck.length;
  const i = Math.min(si, n - 1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setSi((s) => (s + 1) % n);
      else if (e.key === "ArrowLeft") setSi((s) => (s - 1 + n) % n);
      else if (e.key === "Escape") setFull(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [n]);

  const slide = (
    <div className="kru-kit__slide">
      {deck[i].body}
      <span className="kru-kit__pg">{i + 1}/{n}</span>
      {locked && <LockNote what={`สไลด์คาบที่ ${cur + 1}`} access={access} />}
    </div>
  );

  return (
    <>
      <div className="kru-kit__deck">
        <div>
          {slide}
          <div className="kru-kit__dctl">
            <button type="button" className="kru-btn kru-btn--secondary" onClick={() => setSi((s) => (s - 1 + n) % n)}>← ก่อนหน้า</button>
            <button type="button" className="kru-btn kru-btn--secondary" onClick={() => setSi((s) => (s + 1) % n)}>ถัดไป →</button>
            {!locked && <button type="button" className="kru-btn kru-btn--primary" onClick={() => setFull(true)}>⛶ เต็มจอ</button>}
          </div>
        </div>
        <div className="kru-kit__thumbs">
          {deck.map((s, k) => (
            <button key={`${k}-${s.label}`} type="button" aria-current={k === i} onClick={() => setSi(k)}>{k + 1}. {s.label}</button>
          ))}
        </div>
      </div>
      <p className="kru-kit__note">สไลด์สร้างจากคำศัพท์และประโยคของคาบนี้ ใช้ปุ่มลูกศรบนคีย์บอร์ดเปลี่ยนหน้าได้</p>
      {full && !locked && (
        <div className="kru-kit__full" role="dialog" aria-label="สไลด์เต็มจอ">
          <button type="button" className="kru-btn kru-btn--primary kru-kit__x" onClick={() => setFull(false)}>✕ ปิด</button>
          {slide}
        </div>
      )}
    </>
  );
}

function SheetsTab({ cur, member, access }: { cur: number; member: boolean; access: WorksheetAccess }) {
  const lesson = L[cur];
  const [showAns, setShowAns] = useState(false);
  const words = lesson.words.slice(0, 8);
  const bank = useMemo(() => shuffle(L[cur].words.slice(0, 8).map((w) => w[0])), [cur]);
  return (
    <div className="kru-kit__sheets">
      <div className="kru-kit__slist">
        {L.map((l, i) => (
          <div key={l.title} className={`kru-kit__srow${i === cur ? " is-cur" : ""}`}>
            <span>ใบงานที่ 5.{i + 1} <span lang="en">{l.sheet}</span></span>
            {!member && <span className="kru-kit__lock">🔒 สมาชิก</span>}
          </div>
        ))}
      </div>
      <div>
        <div className={`kru-kit__paper${member && showAns ? " is-ans" : ""}`}>
          <h4>ใบงานที่ 5.{cur + 1} <span lang="en">{lesson.sheet}</span></h4>
          <p>ชื่อ ........................ ชั้น ป.3/.... เลขที่ ....</p>
          <p><b>คำสั่ง</b> <span lang="en">Look and write.</span> ดูภาพแล้วเขียนคำศัพท์</p>
          <div className="kru-kit__wb" lang="en">{bank.join(" / ")}</div>
          <div className="kru-kit__grid">
            {words.map((w) => <div key={w[0]}><Pic picture={w[2]} /><small lang="en">{member && showAns ? w[0] : ""}</small></div>)}
          </div>
          {!member && <LockNote what="พิมพ์ใบงาน + เฉลย" access={access} />}
        </div>
        {member && (
          <div className="kru-kit__dctl">
            <button type="button" className="kru-btn kru-btn--primary" onClick={() => window.print()}>🖨️ พิมพ์ใบงาน</button>
            <button type="button" className="kru-btn kru-btn--secondary" onClick={() => setShowAns((v) => !v)}>{showAns ? "ซ่อนเฉลย" : "ดูเฉลย"}</button>
          </div>
        )}
      </div>
    </div>
  );
}

function StepsTab({ cur }: { cur: number }) {
  const lesson = L[cur];
  const steps = lesson.steps ?? genericSteps(cur);
  return (
    <>
      <ol className="kru-teach__steps">
        {steps.map((s) => (
          <li key={s[1]}><span className="kru-teach__minutes">{s[0]} นาที</span><div><h3>{s[1]}</h3><p>{s[2]}</p></div></li>
        ))}
      </ol>
      <div className="kru-kit__obj">
        <h3>คาบนี้เด็กจะทำได้</h3>
        <ul>
          <li>อ่านออกเสียงและบอกความหมายคำศัพท์ {lesson.words.length} คำ</li>
          <li>พูดถาม–ตอบตามประโยค <span lang="en">{lesson.sentences[0].replace(/^A: /, "")}</span></li>
        </ul>
      </div>
    </>
  );
}
