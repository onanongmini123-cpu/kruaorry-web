"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ClipboardPaste, ImagePlus, Plus, Save, Trash2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import { SpeakButton } from "@/components/live/SpeakButton";
import { PicturePicker } from "./PicturePicker";
import {
  CHOICE_COLORS,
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
import {
  LIBRARY_GRADES,
  LIBRARY_SUBJECTS,
  SUBJECT_INFO,
  gradeLabel,
  isLibraryGrade,
  isLibrarySubject,
  type LibraryGrade,
  type LibrarySubject,
} from "@/lib/liveQuizLibrary";
import { choiceLetter, liveText, type LiveLang } from "@/lib/liveQuizText";

export interface LiveQuizDraft {
  id: string | null;
  title: string;
  questions: LiveQuestion[];
  subject?: string | null;
  grade?: string | null;
}

/** Four choice boxes in the editor even when the saved question has fewer. */
function forEditing(question: LiveQuestion): LiveQuestion {
  const choices = [...question.choices];
  while (choices.length < LIVE_QUIZ_LIMITS.choicesMax) choices.push("");
  return { ...question, choices };
}

export function draftFromSet(set: LiveQuizSet | null): LiveQuizDraft {
  if (!set) return { id: null, title: "", questions: [blankQuestion()] };
  return { id: set.id, title: set.title, questions: set.questions.map(forEditing), subject: set.subject ?? null, grade: set.grade ?? null };
}

export function LiveQuizEditor({
  supabase,
  lang,
  initial,
  limitMessage,
  onCancel,
  onSaved,
}: {
  supabase: SupabaseClient;
  lang: LiveLang;
  initial: LiveQuizDraft;
  /** Shown when the plan's set limit stops a new set (free accounts). */
  limitMessage: string | null;
  onCancel: () => void;
  onSaved: (set: LiveQuizSet) => void;
}) {
  const t = liveText(lang);
  const [title, setTitle] = useState(initial.title);
  const [subject, setSubject] = useState<LibrarySubject | "">(isLibrarySubject(initial.subject) ? initial.subject : "");
  const [grade, setGrade] = useState<LibraryGrade | "">(isLibraryGrade(initial.grade) ? initial.grade : "");
  const [questions, setQuestions] = useState<LiveQuestion[]>(initial.questions.map(forEditing));
  const [showPaste, setShowPaste] = useState(initial.id === null);
  const [pasteText, setPasteText] = useState("");
  const [pasteNote, setPasteNote] = useState<{ added: number; errors: { row: number; message: string }[] } | null>(null);
  const [checked, setChecked] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerFor, setPickerFor] = useState<number | null>(null);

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
    const result = parsePastedQuestions(pasteText, DEFAULT_SECONDS, lang);
    setPasteNote({ added: result.questions.length, errors: result.errors });
    if (result.questions.length === 0) return;
    setQuestions((current) => {
      // Replace the single empty starter question instead of keeping it above the pasted ones.
      const keep = current.filter((question) => question.text.trim() || question.choices.some((choice) => choice.trim()));
      return [...keep, ...result.questions.map(forEditing)].slice(0, LIVE_QUIZ_LIMITS.questionsMax);
    });
    setPasteText("");
  };

  const problem = checked ? setProblem(title, questions, lang) : null;

  const save = async () => {
    setChecked(true);
    setSaveError(null);
    if (setProblem(title, questions, lang)) return;
    setSaving(true);
    const result = await saveLiveQuizSet(supabase, {
      id: initial.id,
      title,
      questions: questions.map(cleanQuestion),
      subject: subject || null,
      grade: grade || null,
    });
    setSaving(false);
    if (!result.ok) {
      setSaveError(result.code === "missing" ? t.missing : result.code === "limit" ? (limitMessage ?? t.setLimit) : t.saveError);
      return;
    }
    onSaved(result.value);
  };

  return (
    <section className="kru-live-edit" aria-labelledby="live-edit-title">
      <div className="kru-live-edit__head">
        <h1 id="live-edit-title">{initial.id ? t.editTitle : t.newTitle}</h1>
        <div className="kru-live-edit__actions">
          <Button variant="ghost" onClick={onCancel} disabled={saving}>{t.cancel}</Button>
          <Button icon={Save} onClick={save} loading={saving}>{t.save}</Button>
        </div>
      </div>

      <label className="kru-field__label" htmlFor="live-title">{t.setName}</label>
      <input
        id="live-title"
        className="kru-input kru-live-edit__title"
        value={title}
        maxLength={LIVE_QUIZ_LIMITS.titleMax}
        placeholder={t.setNamePlaceholder}
        onChange={(event) => setTitle(event.target.value)}
      />

      <fieldset className="kru-live-tags">
        <legend className="kru-field__label">{t.editorSubjectGrade}</legend>
        <div className="kru-live-tags__row">
        <select className="kru-input" value={subject} onChange={(event) => setSubject(isLibrarySubject(event.target.value) ? event.target.value : "")} aria-label={t.libSubject}>
          <option value="">{t.libSubject}: {t.anyGrade}</option>
          {LIBRARY_SUBJECTS.map((value) => <option key={value} value={value}>{SUBJECT_INFO[value].pic} {SUBJECT_INFO[value][lang]}</option>)}
        </select>
        <select className="kru-input" value={grade} onChange={(event) => setGrade(isLibraryGrade(event.target.value) ? event.target.value : "")} aria-label={t.libGrade}>
          <option value="">{t.libGrade}: {t.anyGrade}</option>
          {LIBRARY_GRADES.map((value) => <option key={value} value={value}>{gradeLabel(value, lang)}</option>)}
        </select>
        </div>
      </fieldset>

      <div className="kru-live-paste">
        <button type="button" className="kru-live-paste__toggle" aria-expanded={showPaste} onClick={() => setShowPaste((open) => !open)}>
          <ClipboardPaste size={18} aria-hidden="true" /> {t.pasteToggle}
        </button>
        {showPaste && (
          <div className="kru-live-paste__body">
            <p className="kru-live-hint">
              {t.pasteColumnsLabel} <b>{t.pasteColumns}</b><br />
              {t.pasteAnswerHint(DEFAULT_SECONDS)}<br />
              {t.pasteCopyHint}
            </p>
            <textarea
              className="kru-input kru-live-paste__area"
              value={pasteText}
              placeholder={t.pasteExample}
              onChange={(event) => setPasteText(event.target.value)}
              rows={6}
              aria-label={t.pasteArea}
            />
            <div className="kru-live-paste__row">
              <Button variant="secondary" icon={Plus} onClick={addFromPaste} disabled={!pasteText.trim()}>{t.pasteAdd}</Button>
              {pasteNote && <span className="kru-live-hint" role="status">{t.pasteResult(pasteNote.added, pasteNote.errors.length)}</span>}
            </div>
            {pasteNote && pasteNote.errors.length > 0 && (
              <ul className="kru-live-paste__errors">
                {pasteNote.errors.slice(0, 8).map((error) => <li key={error.row}>{t.pasteRow(error.row, error.message)}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>

      <ol className="kru-live-qlist">
        {questions.map((question, index) => {
          const issue = checked ? questionProblem(cleanQuestion(question), lang) : null;
          const number = index + 1;
          return (
            <li key={index} className="kru-live-q" data-invalid={issue ? "true" : undefined}>
              <div className="kru-live-q__head">
                <b className="kru-live-q__number">{t.questionN(number)}</b>
                <div className="kru-live-q__tools">
                  <label className="kru-live-q__time">
                    <span>{t.time}</span>
                    <select className="kru-input" value={question.seconds} onChange={(event) => update(index, { seconds: Number(event.target.value) })}>
                      {TIME_OPTIONS.map((seconds) => <option key={seconds} value={seconds}>{t.seconds(seconds)}</option>)}
                      {!TIME_OPTIONS.includes(question.seconds) && <option value={question.seconds}>{t.seconds(question.seconds)}</option>}
                    </select>
                  </label>
                  <button type="button" className="kru-live-icon" onClick={() => move(index, -1)} disabled={index === 0} aria-label={t.moveUp(number)}><ArrowUp size={18} /></button>
                  <button type="button" className="kru-live-icon" onClick={() => move(index, 1)} disabled={index === questions.length - 1} aria-label={t.moveDown(number)}><ArrowDown size={18} /></button>
                  <button type="button" className="kru-live-icon kru-live-icon--danger" onClick={() => remove(index)} aria-label={t.deleteQuestion(number)}><Trash2 size={18} /></button>
                </div>
              </div>
              <div className="kru-live-q__body">
                <button
                  type="button"
                  className="kru-live-q__pic"
                  data-empty={question.pic ? "false" : "true"}
                  onClick={() => setPickerFor(index)}
                  aria-label={question.pic ? `${t.changePicture} ${question.pic}` : t.addPicture}
                  title={question.pic ? t.changePicture : t.addPicture}
                >
                  {question.pic
                    ? <span className="kru-pic" aria-hidden="true">{question.pic}</span>
                    : <><ImagePlus size={22} aria-hidden="true" /><span>{t.addPicture}</span></>}
                </button>
                <textarea
                  className="kru-input kru-live-q__text"
                  value={question.text}
                  maxLength={LIVE_QUIZ_LIMITS.textMax}
                  rows={2}
                  placeholder={t.questionPlaceholder}
                  aria-label={t.questionLabel(number)}
                  onChange={(event) => update(index, { text: event.target.value })}
                />
                {question.text.trim() && <SpeakButton text={question.text} label={t.speakLabel} stopLabel={t.stopSpeaking} size={20} />}
              </div>
              <div className="kru-live-q__choices" role="radiogroup" aria-label={t.choicesGroup(number)}>
                {question.choices.map((choice, choiceIndex) => {
                  const palette = CHOICE_COLORS[choiceIndex];
                  const correct = question.answer === choiceIndex;
                  return (
                    <div
                      key={choiceIndex}
                      className="kru-live-choice"
                      data-correct={correct ? "true" : undefined}
                      style={{ ["--choice" as string]: palette.color, ["--choice-soft" as string]: palette.soft }}
                    >
                      <span className="kru-live-choice__letter" aria-hidden="true">{choiceLetter(choiceIndex, lang)}</span>
                      <input
                        className="kru-live-choice__input"
                        value={choice}
                        maxLength={LIVE_QUIZ_LIMITS.choiceMax}
                        placeholder={t.choicePlaceholder(choiceIndex + 1, choiceIndex >= 2)}
                        aria-label={t.choiceLabel(choiceIndex + 1, number)}
                        onChange={(event) => updateChoice(index, choiceIndex, event.target.value)}
                      />
                      <label className="kru-live-choice__correct">
                        <input
                          type="radio"
                          name={`answer-${index}`}
                          checked={correct}
                          onChange={() => update(index, { answer: choiceIndex })}
                        />
                        <span>{t.correct}</span>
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
        <Button variant="secondary" icon={Plus} onClick={addBlank} disabled={questions.length >= LIVE_QUIZ_LIMITS.questionsMax}>{t.addQuestion}</Button>
        <span className="kru-live-hint">{t.questionCount(questions.length, LIVE_QUIZ_LIMITS.questionsMax)}</span>
      </div>
      {(problem || saveError) && <p className="kru-live-error" role="alert">{problem ?? saveError}</p>}
      {pickerFor !== null && questions[pickerFor] && (
        <PicturePicker
          lang={lang}
          title={t.pictureFor(pickerFor + 1)}
          value={questions[pickerFor].pic}
          onPick={(picture) => {
            update(pickerFor, { pic: picture });
            setPickerFor(null);
          }}
          onClose={() => setPickerFor(null)}
        />
      )}
      <div className="kru-live-edit__actions kru-live-edit__actions--bottom">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>{t.cancel}</Button>
        <Button icon={Save} onClick={save} loading={saving}>{t.saveSet}</Button>
      </div>
    </section>
  );
}
