"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Pencil, Plus, RotateCcw, Shuffle, Sparkles } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { CLASS_LIMITS, namesToText, parseNames, splitTeams, teamCountFor, teamsToText, type ClassList, type TeamSplit } from "@/lib/classLists";
import { randomId } from "@/lib/liveQuiz";
import { pickIndex } from "@/lib/liveQuizModes";
import { playSfx } from "@/lib/liveQuizSound";
import { liveText, type LiveLang, type LiveText } from "@/lib/liveQuizText";
import { AVATARS, answerVars, avatar, liveTheme, type LiveTheme, type LiveThemeId } from "@/lib/liveQuizThemes";
import { useClassLists } from "@/lib/useClassLists";
import { ModeFrame } from "../modes/ModeFrame";
import "./tools.css";

/** Classroom tools that need a class list but no question set. */
export type ClassTool = "picker" | "teams";

interface ToolProps {
  lang: LiveLang;
  themeId: LiveThemeId;
  onLangChange: (lang: LiveLang) => void;
  onThemeChange: (theme: LiveThemeId) => void;
  onBack: () => void;
}

interface Draft { id: string | null; name: string; text: string }

/** Class lists, the chosen class and who is absent today (absence is not saved). */
function useClassroom(t: LiveText) {
  const [lists, saveLists] = useClassLists();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [absent, setAbsent] = useState<Record<string, number[]>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const current: ClassList | null = lists.find((list) => list.id === chosenId) ?? lists[0] ?? null;
  const away = new Set(current ? absent[current.id] ?? [] : []);
  const presentIndexes = current ? current.names.map((_, index) => index).filter((index) => !away.has(index)) : [];

  const toggleAbsent = (index: number) => {
    if (!current) return;
    const list = absent[current.id] ?? [];
    setAbsent({ ...absent, [current.id]: list.includes(index) ? list.filter((item) => item !== index) : [...list, index] });
  };

  const openEditor = (list: ClassList | null) => {
    setDraftError(null);
    setConfirmDelete(false);
    setDraft(list
      ? { id: list.id, name: list.name, text: namesToText(list.names) }
      : { id: null, name: t.classNameDefault(lists.length + 1), text: "" });
  };

  const saveDraft = () => {
    if (!draft) return;
    const names = parseNames(draft.text);
    if (names.length === 0) {
      setDraftError(t.namesEmpty);
      return;
    }
    if (names.length > CLASS_LIMITS.names) {
      setDraftError(t.namesTooMany(CLASS_LIMITS.names));
      return;
    }
    const id = draft.id ?? randomId();
    const name = draft.name.trim() || t.classNameDefault(lists.length + 1);
    const next = draft.id
      ? lists.map((list) => (list.id === id ? { id, name, names } : list))
      : [...lists, { id, name, names }].slice(-CLASS_LIMITS.lists);
    saveLists(next);
    setAbsent({ ...absent, [id]: [] });
    setChosenId(id);
    setDraft(null);
  };

  const deleteDraft = () => {
    if (!draft?.id) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    saveLists(lists.filter((list) => list.id !== draft.id));
    setChosenId(null);
    setDraft(null);
  };

  const addSample = () => {
    const id = randomId();
    saveLists([...lists, { id, name: t.sampleClassName, names: [...t.sampleNames] }].slice(-CLASS_LIMITS.lists));
    setChosenId(id);
  };

  return {
    lists, current, away, presentIndexes, draft, draftError, confirmDelete,
    choose: setChosenId, toggleAbsent, openEditor, setDraft, saveDraft, deleteDraft, closeEditor: () => setDraft(null), addSample,
  };
}

type Classroom = ReturnType<typeof useClassroom>;

function ClassBar({ room, t }: { room: Classroom; t: LiveText }) {
  const { lists, current } = room;
  if (!current) return null;
  return (
    <div className="kru-class-bar">
      <div className="kru-class-bar__row">
        <span className="kru-class-bar__label">{t.classes}</span>
        {lists.map((list) => (
          <button
            key={list.id}
            type="button"
            className="kru-class-chip"
            aria-pressed={list.id === current.id}
            onClick={() => room.choose(list.id)}
          >
            {list.name}
          </button>
        ))}
        <button type="button" className="kru-class-chip kru-class-chip--add" onClick={() => room.openEditor(null)} disabled={lists.length >= CLASS_LIMITS.lists}>
          <Plus size={16} aria-hidden="true" /> {t.addClass}
        </button>
        <button type="button" className="kru-mode-btn kru-class-bar__edit" onClick={() => room.openEditor(current)}>
          <Pencil size={16} aria-hidden="true" /> {t.editClass}
        </button>
      </div>
      <details className="kru-class-roll">
        <summary>{t.presentCount(room.presentIndexes.length, current.names.length)}</summary>
        <ul>
          {current.names.map((name, index) => {
            const isAway = room.away.has(index);
            return (
              <li key={`${index}-${name}`}>
                <button type="button" aria-pressed={!isAway} aria-label={t.absentToggle(name, isAway)} onClick={() => room.toggleAbsent(index)}>
                  {name}
                </button>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}

function ClassEditor({ room, t }: { room: Classroom; t: LiveText }) {
  const { draft } = room;
  if (!draft) return null;
  const count = parseNames(draft.text).length;
  return (
    <div
      className="kru-mode-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t.editClass}
      onKeyDown={(event) => { if (event.key === "Escape") room.closeEditor(); }}
    >
      <form className="kru-class-editor" onSubmit={(event) => { event.preventDefault(); room.saveDraft(); }}>
        <label className="kru-class-editor__field">
          <span>{t.className}</span>
          <input
            value={draft.name}
            maxLength={CLASS_LIMITS.listNameMax}
            onChange={(event) => room.setDraft({ ...draft, name: event.target.value })}
          />
        </label>
        <label className="kru-class-editor__field">
          <span>{t.namesLabel}</span>
          <textarea
            rows={10}
            value={draft.text}
            placeholder={t.namesPlaceholder}
            onChange={(event) => room.setDraft({ ...draft, text: event.target.value })}
            autoFocus
          />
        </label>
        <p className="kru-class-editor__count">{t.namesCount(count)}</p>
        {room.draftError && <p className="kru-class-editor__error" role="alert">{room.draftError}</p>}
        <div className="kru-class-editor__actions">
          <button type="submit" className="kru-mode-btn kru-mode-btn--primary">{t.save}</button>
          <button type="button" className="kru-mode-btn" onClick={room.closeEditor}>{t.cancel}</button>
          {draft.id && (
            <button type="button" className="kru-mode-btn kru-class-editor__delete" onClick={room.deleteDraft}>
              {room.confirmDelete ? t.classDeleteConfirm : t.classDelete}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function NoClass({ room, t }: { room: Classroom; t: LiveText }) {
  return (
    <div className="kru-class-empty">
      <Mascot size={88} decorative />
      <h2>{t.noClassTitle}</h2>
      <p>{t.noClassHint}</p>
      <div className="kru-class-empty__actions">
        <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={() => room.openEditor(null)}>
          <Plus size={20} aria-hidden="true" /> {t.addClass}
        </button>
        <button type="button" className="kru-mode-btn kru-mode-btn--big" onClick={room.addSample}>
          <Sparkles size={20} aria-hidden="true" /> {t.useSampleClass}
        </button>
      </div>
    </div>
  );
}

/** A name rolls through the class and lands on one student. */
export function NamePickerTool({ lang, themeId, onLangChange, onThemeChange, onBack }: ToolProps) {
  const t = liveText(lang);
  const theme = liveTheme(themeId);
  const room = useClassroom(t);
  const { current } = room;
  const [picked, setPicked] = useState<Record<string, number[]>>({});
  const [shown, setShown] = useState<{ listId: string; index: number; final: boolean } | null>(null);
  const [rolling, setRolling] = useState(false);
  const [noRepeat, setNoRepeat] = useState(true);
  const [burst, setBurst] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rollRef = useRef<() => void>(() => undefined);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const pickedHere = current ? picked[current.id] ?? [] : [];
  const pool = room.presentIndexes.filter((index) => !noRepeat || !pickedHere.includes(index));
  const display = current && shown && shown.listId === current.id ? shown : null;

  const roll = () => {
    if (!current || rolling || pool.length === 0) return;
    const listId = current.id;
    const final = pool[pickIndex(pool.length)];
    const faces = room.presentIndexes.length > 1 ? room.presentIndexes : pool;
    const steps = 16;
    let step = 0;
    setRolling(true);
    const tick = () => {
      step += 1;
      if (step >= steps) {
        setShown({ listId, index: final, final: true });
        setRolling(false);
        setPicked((all) => ({ ...all, [listId]: [...(all[listId] ?? []).filter((index) => index !== final), final] }));
        playSfx("fanfare");
        setBurst((value) => value + 1);
        return;
      }
      setShown({ listId, index: faces[pickIndex(faces.length)], final: false });
      playSfx("spinTick");
      timer.current = setTimeout(tick, 45 + step * step * 1.3);
    };
    tick();
  };

  // The space bar (or Enter) picks, unless the teacher is typing or on a button.
  useEffect(() => {
    rollRef.current = roll;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, button, summary, [contenteditable='true'], [role='dialog']")) return;
      event.preventDefault();
      rollRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const reset = () => {
    if (!current) return;
    setPicked({ ...picked, [current.id]: [] });
    setShown(null);
  };

  return (
    <ModeFrame
      title={current?.name ?? t.toolPicker}
      modeName={`🎯 ${t.toolPicker}`}
      lang={lang}
      theme={theme}
      burst={burst}
      onLangChange={onLangChange}
      onThemeChange={onThemeChange}
      onBack={onBack}
      status={current ? <span className="kru-live-chip">{t.remainingN(pool.length)}</span> : null}
    >
      {!current ? <NoClass room={room} t={t} /> : (
        <div className="kru-picker">
          <ClassBar room={room} t={t} />
          <div className="kru-picker__stage" data-rolling={rolling ? "true" : "false"} data-final={display?.final ? "true" : "false"} aria-live="polite">
            {display ? (
              <>
                <span className="kru-picker__avatar" aria-hidden="true">{avatar(display.index)}</span>
                <span className="kru-picker__name" key={display.final ? `final-${display.index}` : undefined}>{current.names[display.index]}</span>
              </>
            ) : (
              <>
                <span className="kru-picker__avatar" aria-hidden="true">{theme.emoji}</span>
                <span className="kru-picker__hint">{pool.length === 0 && room.presentIndexes.length > 0 ? t.allPicked : t.pressToPick}</span>
              </>
            )}
          </div>
          <div className="kru-picker__controls">
            <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={roll} disabled={rolling || pool.length === 0}>
              <Shuffle size={22} aria-hidden="true" /> {t.pickName}
            </button>
            <label className="kru-mode-check">
              <input type="checkbox" checked={noRepeat} onChange={(event) => setNoRepeat(event.target.checked)} />
              {t.noRepeat}
            </label>
            <button type="button" className="kru-mode-btn" onClick={reset} disabled={rolling || pickedHere.length === 0}>
              <RotateCcw size={18} aria-hidden="true" /> {t.startOver}
            </button>
          </div>
          {pool.length === 0 && room.presentIndexes.length > 0 && display && <p className="kru-picker__done">{t.allPicked}</p>}
          {pickedHere.length > 0 && (
            <div className="kru-picker__history">
              <span>{t.pickedSoFar}</span>
              <ol>
                {pickedHere.map((index, order) => (
                  <li key={index} style={answerVars(theme, order)}>
                    <span aria-hidden="true">{avatar(index)}</span> {current.names[index]}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
      <ClassEditor room={room} t={t} />
    </ModeFrame>
  );
}

/** Random teams (or pairs) from the students who are here today. */
export function TeamMakerTool({ lang, themeId, onLangChange, onThemeChange, onBack }: ToolProps) {
  const t = liveText(lang);
  const theme = liveTheme(themeId);
  const room = useClassroom(t);
  const { current } = room;
  const [by, setBy] = useState<TeamSplit>("teams");
  const [amounts, setAmounts] = useState({ teams: 4, size: 4 });
  const [result, setResult] = useState<{ listId: string; teams: string[][]; round: number } | null>(null);
  const [burst, setBurst] = useState(0);
  const [copied, setCopied] = useState(false);

  const present = current ? room.presentIndexes.map((index) => current.names[index]) : [];
  const amount = by === "teams" ? amounts.teams : amounts.size;
  const count = teamCountFor(present.length, by, amount);
  const shownTeams = current && result && result.listId === current.id ? result.teams : null;
  const limits = by === "teams" ? { min: 2, max: Math.max(2, Math.min(CLASS_LIMITS.teamsMax, present.length)) } : { min: 2, max: 20 };

  const change = (delta: number) => {
    const next = Math.min(limits.max, Math.max(limits.min, amount + delta));
    setAmounts({ ...amounts, [by]: next });
  };

  const make = () => {
    if (!current || present.length === 0) return;
    setResult({ listId: current.id, teams: splitTeams(present, count), round: (result?.round ?? 0) + 1 });
    setCopied(false);
    playSfx("reveal");
    setBurst((value) => value + 1);
  };

  const copy = async () => {
    if (!shownTeams) return;
    try {
      await navigator.clipboard.writeText(teamsToText(shownTeams, t.teamN));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ModeFrame
      title={current?.name ?? t.toolTeams}
      modeName={`👥 ${t.toolTeams}`}
      lang={lang}
      theme={theme}
      burst={burst}
      onLangChange={onLangChange}
      onThemeChange={onThemeChange}
      onBack={onBack}
      status={current ? <span className="kru-live-chip">{t.teamsSummary(count, present.length)}</span> : null}
    >
      {!current ? <NoClass room={room} t={t} /> : (
        <div className="kru-teams">
          <ClassBar room={room} t={t} />
          <div className="kru-teams__controls">
            <div className="kru-teams__split" role="radiogroup" aria-label={t.splitBy}>
              <span>{t.splitBy}</span>
              {(["teams", "size"] as const).map((option) => (
                <button key={option} type="button" role="radio" aria-checked={by === option} onClick={() => setBy(option)}>
                  {option === "teams" ? t.byTeams : t.bySize}
                </button>
              ))}
            </div>
            <div className="kru-teams__stepper">
              <button type="button" onClick={() => change(-1)} disabled={amount <= limits.min} aria-label={t.fewer}>−</button>
              <output aria-live="polite">{amount}</output>
              <button type="button" onClick={() => change(1)} disabled={amount >= limits.max} aria-label={t.more}>+</button>
            </div>
            <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={make} disabled={present.length === 0}>
              <Shuffle size={22} aria-hidden="true" /> {shownTeams ? t.shuffleAgain : t.makeTeams}
            </button>
            {shownTeams && (
              <button type="button" className="kru-mode-btn" onClick={copy}>
                {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />} {copied ? t.copied : t.copyTeams}
              </button>
            )}
          </div>
          {shownTeams ? (
            <ol className="kru-teams__grid" key={result?.round} data-many={shownTeams.length > 8 ? "true" : "false"}>
              {shownTeams.map((team, teamIndex) => (
                <li key={teamIndex} style={{ ...answerVars(theme, teamIndex), animationDelay: `${teamIndex * 70}ms` }}>
                  <h3>
                    <span aria-hidden="true">{AVATARS[teamIndex % AVATARS.length]}</span> {t.teamN(teamIndex + 1)}
                    <small>{t.namesCount(team.length)}</small>
                  </h3>
                  <ul>
                    {team.map((name, nameIndex) => (
                      <li key={`${nameIndex}-${name}`} style={{ animationDelay: `${200 + teamIndex * 70 + nameIndex * 60}ms` }}>{name}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          ) : (
            <TeamsPreview theme={theme} count={count} t={t} />
          )}
        </div>
      )}
      <ClassEditor room={room} t={t} />
    </ModeFrame>
  );
}

function TeamsPreview({ theme, count, t }: { theme: LiveTheme; count: number; t: LiveText }) {
  return (
    <ol className="kru-teams__grid kru-teams__grid--preview" aria-hidden="true" data-many={count > 8 ? "true" : "false"}>
      {Array.from({ length: Math.min(count, 12) }, (_, index) => (
        <li key={index} style={answerVars(theme, index)}>
          <h3><span>{AVATARS[index % AVATARS.length]}</span> {t.teamN(index + 1)}</h3>
          <p>?</p>
        </li>
      ))}
    </ol>
  );
}
