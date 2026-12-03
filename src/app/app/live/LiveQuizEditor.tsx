"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ClipboardPaste, Plus, Save, Trash2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import {
  CHOICE_STYLES,
  DEFAULT_SECONDS,
  LIVE_QUIZ_LIMITS,
  TIME_OPTIONS,
  blankQuestion,
  cleanQuestion,
  parsePastedQuestions,
  questionProblem,
  setProblem,
  type LiveQuestion,
  type LiveQuizSet,
} from "@/lib/liveQuiz";
import { saveLiveQuizSet } from "@/lib/liveQuizData";

export interface LiveQuizDraft {
  id: string | null;
  title: string;
  questions: LiveQuestion[];
}

/** Four choice boxes in the editor even when the saved question has fewer. */
function forEditing(question: LiveQuestion): LiveQuestion {
  const choices = [...question.choices];
  while (choices.length < LIVE_QUIZ_LIMITS.choicesMax) choices.push("");
  return { ...question, choices };
}

export function draftFromSet(set: LiveQuizSet | null): LiveQuizDraft {
  if (!set) return { id: null, title: "", questions: [blankQuestion()] };
  return { id: set.id, title: set.title, questions: set.questions.map(forEditing) };
}

const PASTE_EXAMPLE = [
  "คำถาม\tตัวเลือก 1\tตัวเลือก 2\tตัวเลือก 3\tตัวเลือก 4\tเฉลย\tเวลา",
  "5 + 7 = ?\t11\t12\t13\t14\t2\t20",
  "\"cat\" แปลว่าอะไร\tหมา\tแมว\t\t\tแมว",
].join("\n");

export function LiveQuizEditor({
  supabase,
  initial,
  onCancel,
  onSaved,
}: {
  supabase: SupabaseClient;
  initial: LiveQuizDraft;
  onCancel: () => void;
  onSaved: (set: LiveQuizSet) => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [questions, setQuestions] = useState<LiveQuestion[]>(initial.questions.map(forEditing));
  const [showPaste, setShowPaste] = useState(initial.id === null);
  const [pasteText, setPasteText] = useState("");
  const [pasteNote, setPasteNote] = useState<{ added: number; errors: { row: number; message: string }[] } | null>(null);
  const [problem, setProblemText] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = (index: number, change: Partial<LiveQuestion>) =>
    setQuestions((current) => current.map((question, i) => (i === index ? { ...question, ...change } : question)));

  const updateChoice = (index: number, choiceIndex: number, value: string) =>
    setQuestions((current) => current.map((question, i) => {
      if (i !== index) return question;
      const choices = [...question.choices];
      choices[choiceIndex] = value;
      return { ...question, choices };
    }));

  const move = (index: number, delta: number) =>
    setQuestions((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const remove = (index: number) =>
    setQuestions((current) => (current.length <= 1 ? [blankQuestion()] : current.filter((_, i) => i !== index)));

  const addBlank = () =>
    setQuestions((current) => [...current, blankQuestion(current[current.length - 1]?.seconds ?? DEFAULT_SECONDS)]);

  const addFromPaste = () => {
    const result = parsePastedQuestions(pasteText);
    setPasteNote({ added: result.questions.length, errors: result.errors });
    if (result.questions.length === 0) return;
    setQuestions((current) => {
      // Replace the single empty starter question instead of keeping it above the pasted ones.
      const keep = current.filter((question) => question.text.trim() || question.choices.some((choice) => choice.trim()));
      return [...keep, ...result.questions.map(forEditing)].slice(0, LIVE_QUIZ_LIMITS.questionsMax);
    });
    setPasteText("");
  };

  const save = async () => {
    const issue = setProblem(title, questions);
    setProblemText(issue);
    if (issue) return;
    setSaving(true);
    const result = await saveLiveQuizSet(supabase, { id: initial.id, title, questions: questions.map(cleanQuestion) });
    setSaving(false);
    if (!result.ok) {
      setProblemText(result.missing ? "ระบบเกมแข่งสดยังไม่เปิดใช้งาน" : result.message);
      return;
    }
    onSaved(result.value);
  };

  return (
    <section className="kru-live-edit" aria-labelledby="live-edit-title">
      <div className="kru-live-edit__head">
        <h1 id="live-edit-title">{initial.id ? "แก้ไขชุดคำถาม" : "สร้างชุดคำถามใหม่"}</h1>
        <div className="kru-live-edit__actions">
          <Button variant="ghost" onClick={onCancel} disabled={saving}>ยกเลิก</Button>
          <Button icon={Save} onClick={save} loading={saving}>บันทึก</Button>
        </div>
      </div>

      <label className="kru-field__label" htmlFor="live-title">ชื่อชุดคำถาม</label>
      <input
        id="live-title"
        className="kru-input kru-live-edit__title"
        value={title}
        maxLength={LIVE_QUIZ_LIMITS.titleMax}
        placeholder="เช่น คำศัพท์สัตว์ ป.3"
        onChange={(event) => setTitle(event.target.value)}
      />

      <div className="kru-live-paste">
        <button type="button" className="kru-live-paste__toggle" aria-expanded={showPaste} onClick={() => setShowPaste((open) => !open)}>
          <ClipboardPaste size={18} aria-hidden="true" /> วางคำถามจาก Excel / Google Sheets
        </button>
        {showPaste && (
          <div className="kru-live-paste__body">
            <p className="kru-live-hint">
              เรียงคอลัมน์: <b>คำถาม | ตัวเลือก 1 | ตัวเลือก 2 | ตัวเลือก 3 | ตัวเลือก 4 | เฉลย | เวลา (วินาที)</b><br />
              เฉลยใส่เลข 1-4 หรือพิมพ์คำตอบที่ถูกก็ได้ · ตัวเลือกใส่ 2-4 ช่อง · ไม่ใส่เวลา = {DEFAULT_SECONDS} วินาที<br />
              ลากคลุมตารางใน Excel แล้วกด Ctrl+C (Mac: ⌘+C) มาวางในช่องนี้
            </p>
            <textarea
              className="kru-input kru-live-paste__area"
              value={pasteText}
              placeholder={PASTE_EXAMPLE}
              onChange={(event) => setPasteText(event.target.value)}
              rows={6}
              aria-label="วางตารางคำถาม"
            />
            <div className="kru-live-paste__row">
              <Button variant="secondary" icon={Plus} onClick={addFromPaste} disabled={!pasteText.trim()}>เพิ่มคำถามจากที่วาง</Button>
              {pasteNote && (
                <span className="kru-live-hint" role="status">
                  เพิ่มแล้ว {pasteNote.added} ข้อ{pasteNote.errors.length > 0 ? ` · อ่านไม่ได้ ${pasteNote.errors.length} แถว` : ""}
                </span>
              )}
            </div>
            {pasteNote && pasteNote.errors.length > 0 && (
              <ul className="kru-live-paste__errors">
                {pasteNote.errors.slice(0, 8).map((error) => <li key={error.row}>แถว {error.row}: {error.message}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>

      <ol className="kru-live-qlist">
        {questions.map((question, index) => {
          const issue = problem ? questionProblem(cleanQuestion(question)) : null;
          return (
            <li key={index} className="kru-live-q" data-invalid={issue ? "true" : undefined}>
              <div className="kru-live-q__head">
                <b>ข้อ {index + 1}</b>
                <div className="kru-live-q__tools">
                  <label className="kru-live-q__time">
                    <span>เวลา</span>
                    <select className="kru-input" value={question.seconds} onChange={(event) => update(index, { seconds: Number(event.target.value) })}>
                      {TIME_OPTIONS.map((seconds) => <option key={seconds} value={seconds}>{seconds} วินาที</option>)}
                      {!TIME_OPTIONS.includes(question.seconds) && <option value={question.seconds}>{question.seconds} วินาที</option>}
                    </select>
                  </label>
                  <button type="button" className="kru-live-icon" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`เลื่อนข้อ ${index + 1} ขึ้น`}><ArrowUp size={18} /></button>
                  <button type="button" className="kru-live-icon" onClick={() => move(index, 1)} disabled={index === questions.length - 1} aria-label={`เลื่อนข้อ ${index + 1} ลง`}><ArrowDown size={18} /></button>
                  <button type="button" className="kru-live-icon kru-live-icon--danger" onClick={() => remove(index)} aria-label={`ลบข้อ ${index + 1}`}><Trash2 size={18} /></button>
                </div>
              </div>
              <textarea
                className="kru-input kru-live-q__text"
                value={question.text}
                maxLength={LIVE_QUIZ_LIMITS.textMax}
                rows={2}
                placeholder="พิมพ์คำถาม"
                aria-label={`คำถามข้อ ${index + 1}`}
                onChange={(event) => update(index, { text: event.target.value })}
              />
              <div className="kru-live-q__choices" role="radiogroup" aria-label={`ตัวเลือกข้อ ${index + 1} (เลือกคำตอบที่ถูก)`}>
                {question.choices.map((choice, choiceIndex) => {
                  const style = CHOICE_STYLES[choiceIndex];
                  const correct = question.answer === choiceIndex;
                  return (
                    <div key={choiceIndex} className="kru-live-choice" data-correct={correct ? "true" : undefined} style={{ ["--choice" as string]: style.color }}>
                      <span className="kru-live-choice__symbol" aria-hidden="true">{style.symbol}</span>
                      <input
                        className="kru-live-choice__input"
                        value={choice}
                        maxLength={LIVE_QUIZ_LIMITS.choiceMax}
                        placeholder={choiceIndex < 2 ? `ตัวเลือก ${choiceIndex + 1}` : `ตัวเลือก ${choiceIndex + 1} (ไม่ใส่ก็ได้)`}
                        aria-label={`ตัวเลือก ${choiceIndex + 1} ข้อ ${index + 1}`}
                        onChange={(event) => updateChoice(index, choiceIndex, event.target.value)}
                      />
                      <label className="kru-live-choice__correct">
                        <input
                          type="radio"
                          name={`answer-${index}`}
                          checked={correct}
                          onChange={() => update(index, { answer: choiceIndex })}
                        />
                        <span>ถูก</span>
                      </label>
                    </div>
                  );
                })}
              </div>
              {issue && <p className="kru-live-error">{issue}</p>}
            </li>
          );
        })}
      </ol>

      <div className="kru-live-edit__foot">
        <Button variant="secondary" icon={Plus} onClick={addBlank} disabled={questions.length >= LIVE_QUIZ_LIMITS.questionsMax}>เพิ่มข้อ</Button>
        <span className="kru-live-hint">{questions.length} / {LIVE_QUIZ_LIMITS.questionsMax} ข้อ</span>
      </div>
      {problem && <p className="kru-live-error" role="alert">{problem}</p>}
      <div className="kru-live-edit__actions kru-live-edit__actions--bottom">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>ยกเลิก</Button>
        <Button icon={Save} onClick={save} loading={saving}>บันทึกชุดคำถาม</Button>
      </div>
    </section>
  );
}
