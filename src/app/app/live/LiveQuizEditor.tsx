"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ClipboardPaste, ImagePlus, Plus, Save, Star, Trash2, Volume2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import { QuizImage } from "@/components/live/QuizImage";
import { SpeakButton } from "@/components/live/SpeakButton";
import { PicturePicker, type PickedPicture } from "./PicturePicker";
import { SoundPicker, type PickedSound } from "./SoundPicker";
import { SoundButton } from "@/components/live/SoundButton";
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
import { pictureUsage } from "@/lib/liveQuizMedia";
import { isMediaPath, isSoundPath } from "@/lib/liveQuizMediaPath";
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
  const pad = (list: (string | null)[] | undefined) => {
    if (!list) return undefined;
    const padded = [...list];
    while (padded.length < LIVE_QUIZ_LIMITS.choicesMax) padded.push(null);
    return padded;
  };
  const imgs = pad(question.imgs);
  const snds = pad(question.snds);
  return { ...question, choices, ...(imgs ? { imgs } : {}), ...(snds ? { snds } : {}) };
}

/** The question whose picture is the set's library cover: the starred one, else the first. */
function coverIndex(questions: readonly LiveQuestion[]): number {
  const starred = questions.findIndex((question) => question.cover && isMediaPath(question.img));
  return starred >= 0 ? starred : questions.findIndex((question) => isMediaPath(question.img));
}

export function draftFromSet(set: LiveQuizSet | null): LiveQuizDraft {
  if (!set) return { id: null, title: "", questions: [blankQuestion()] };
  return { id: set.id, title: set.title, questions: set.questions.map(forEditing), subject: set.subject ?? null, grade: set.grade ?? null };
}

export function LiveQuizEditor({
  supabase,
  lang,
  initial,
  otherSets = [],
  limitMessage,
  onCancel,
  onSaved,
}: {
  supabase: SupabaseClient;
  lang: LiveLang;
  initial: LiveQuizDraft;
  /** The teacher's other saved sets (to show where each picture is used). */
  otherSets?: readonly LiveQuizSet[];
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
  const [pickerFor, setPickerFor] = useState<{ question: number; choice: number | null } | null>(null);
  const [soundFor, setSoundFor] = useState<{ question: number; choice: number | null } | null>(null);
  const usage = useMemo(() => pictureUsage([...otherSets, { questions }]), [otherSets, questions]);
  const cover = coverIndex(questions);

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

  const pickPicture = (target: { question: number; choice: number | null }, picked: PickedPicture) =>
    setQuestions((current) => current.map((question, i) => {
      if (i !== target.question) return question;
      if (target.choice === null) {
        if (picked && "img" in picked) return { ...question, img: picked.img, pic: undefined };
        if (picked && "pic" in picked) return { ...question, pic: picked.pic, img: undefined, cover: undefined };
        return { ...question, pic: undefined, img: undefined, cover: undefined };
      }
      const imgs = [...(question.imgs ?? question.choices.map(() => null))];
      while (imgs.length < question.choices.length) imgs.push(null);
      imgs[target.choice] = picked && "img" in picked ? picked.img : null;
      return { ...question, imgs };
    }));

  const pickSound = (target: { question: number; choice: number | null }, picked: PickedSound) =>
    setQuestions((current) => current.map((question, i) => {
      if (i !== target.question) return question;
      if (target.choice === null) {
        // No question sound = no listening mode (the text would be hidden with nothing to hear).
        return picked ? { ...question, snd: picked.snd } : { ...question, snd: undefined, listen: undefined };
      }
      const snds = [...(question.snds ?? question.choices.map(() => null))];
      while (snds.length < question.choices.length) snds.push(null);
      snds[target.choice] = picked ? picked.snd : null;
      return { ...question, snds };
    }));

  /** A picture or sound was deleted for good: nothing in this draft may keep pointing at it. */
  const forgetPicture = (path: string) =>
    setQuestions((current) => current.map((question) => {
      const imgs = question.imgs?.map((img) => (img === path ? null : img));
      const snds = question.snds?.map((snd) => (snd === path ? null : snd));
      let next: LiveQuestion = { ...question, ...(imgs ? { imgs } : {}), ...(snds ? { snds } : {}) };
      if (question.img === path) next = { ...next, img: undefined, cover: undefined };
      if (question.snd === path) next = { ...next, snd: undefined, listen: undefined };
      return next;
    }));

  const makeCover = (index: number) =>
    setQuestions((current) => current.map((question, i) => ({ ...question, cover: i === index ? true : undefined })));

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
                <div className="kru-live-q__picwrap">
                  <button
                    type="button"
                    className="kru-live-q__pic"
                    data-empty={question.pic || isMediaPath(question.img) ? "false" : "true"}
                    data-photo={isMediaPath(question.img) ? "true" : undefined}
                    onClick={() => setPickerFor({ question: index, choice: null })}
                    aria-label={question.pic || question.img ? `${t.changePicture}${question.pic ? ` ${question.pic}` : ""}` : t.addPicture}
                    title={question.pic || question.img ? t.changePicture : t.addPicture}
                  >
                    {isMediaPath(question.img)
                      ? <QuizImage path={question.img} />
                      : question.pic
                        ? <span className="kru-pic" aria-hidden="true">{question.pic}</span>
                        : <><ImagePlus size={22} aria-hidden="true" /><span>{t.addPicture}</span></>}
                  </button>
                  {isMediaPath(question.img) && (
                    cover === index
                      ? <span className="kru-live-q__cover" title={t.coverHint}><Star size={12} fill="currentColor" aria-hidden="true" /> {t.coverBadge}</span>
                      : (
                        <button type="button" className="kru-live-q__star" onClick={() => makeCover(index)} aria-label={t.makeCover} title={t.makeCover}>
                          <Star size={14} aria-hidden="true" />
                        </button>
                      )
                  )}
                </div>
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
              <div className="kru-live-q__sound">
                {isSoundPath(question.snd) ? (
                  <>
                    <SoundButton path={question.snd} label={t.playSound} stopLabel={t.stopSound} variant="chip" text={t.questionSound} />
                    <button type="button" className="kru-live-q__soundedit" onClick={() => setSoundFor({ question: index, choice: null })}>
                      {t.changeSoundHint}
                    </button>
                  </>
                ) : (
                  <button type="button" className="kru-live-q__soundadd" onClick={() => setSoundFor({ question: index, choice: null })}>
                    <Volume2 size={16} aria-hidden="true" /> {t.addSound}
                  </button>
                )}
                <label className="kru-live-q__listen" data-disabled={isSoundPath(question.snd) ? undefined : "true"} title={isSoundPath(question.snd) ? undefined : t.listenNeedsSound}>
                  <input
                    type="checkbox"
                    checked={question.listen === true && isSoundPath(question.snd)}
                    disabled={!isSoundPath(question.snd)}
                    onChange={(event) => update(index, { listen: event.target.checked ? true : undefined })}
                  />
                  <span>{t.listenToggle}</span>
                </label>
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
                      <button
                        type="button"
                        className="kru-live-choice__pic"
                        data-empty={isMediaPath(question.imgs?.[choiceIndex]) ? "false" : "true"}
                        onClick={() => setPickerFor({ question: index, choice: choiceIndex })}
                        aria-label={isMediaPath(question.imgs?.[choiceIndex]) ? t.changeChoicePicture(choiceIndex + 1) : t.addChoicePicture(choiceIndex + 1)}
                        title={isMediaPath(question.imgs?.[choiceIndex]) ? t.changeChoicePicture(choiceIndex + 1) : t.addChoicePicture(choiceIndex + 1)}
                      >
                        {isMediaPath(question.imgs?.[choiceIndex])
                          ? <QuizImage path={question.imgs?.[choiceIndex]} />
                          : <ImagePlus size={16} aria-hidden="true" />}
                      </button>
                      <input
                        className="kru-live-choice__input"
                        value={choice}
                        maxLength={LIVE_QUIZ_LIMITS.choiceMax}
                        placeholder={t.choicePlaceholder(choiceIndex + 1, choiceIndex >= 2)}
                        aria-label={t.choiceLabel(choiceIndex + 1, number)}
                        onChange={(event) => updateChoice(index, choiceIndex, event.target.value)}
                      />
                      {isSoundPath(question.snds?.[choiceIndex]) ? (
                        <span className="kru-live-choice__sound">
                          <SoundButton path={question.snds?.[choiceIndex]} label={t.playSound} stopLabel={t.stopSound} variant="mini" />
                          <button
                            type="button"
                            className="kru-live-choice__soundedit"
                            onClick={() => setSoundFor({ question: index, choice: choiceIndex })}
                            aria-label={t.changeChoiceSound(choiceIndex + 1)}
                            title={t.changeChoiceSound(choiceIndex + 1)}
                          >
                            •••
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="kru-live-choice__soundadd"
                          onClick={() => setSoundFor({ question: index, choice: choiceIndex })}
                          aria-label={t.addChoiceSound(choiceIndex + 1)}
                          title={t.addChoiceSound(choiceIndex + 1)}
                        >
                          <Volume2 size={16} aria-hidden="true" />+
                        </button>
                      )}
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
      {pickerFor !== null && questions[pickerFor.question] && (
        <PicturePicker
          supabase={supabase}
          lang={lang}
          title={pickerFor.choice === null ? t.pictureFor(pickerFor.question + 1) : t.choicePictureFor(pickerFor.question + 1, pickerFor.choice + 1)}
          value={pickerFor.choice === null
            ? { pic: questions[pickerFor.question].pic, img: questions[pickerFor.question].img }
            : { img: questions[pickerFor.question].imgs?.[pickerFor.choice] ?? null }}
          allowEmoji={pickerFor.choice === null}
          usage={usage}
          onPick={(picked) => {
            pickPicture(pickerFor, picked);
            setPickerFor(null);
          }}
          onDeleted={forgetPicture}
          onClose={() => setPickerFor(null)}
        />
      )}
      {soundFor !== null && questions[soundFor.question] && (
        <SoundPicker
          supabase={supabase}
          lang={lang}
          title={soundFor.choice === null ? t.soundFor(soundFor.question + 1) : t.choiceSoundFor(soundFor.question + 1, soundFor.choice + 1)}
          value={soundFor.choice === null ? questions[soundFor.question].snd ?? null : questions[soundFor.question].snds?.[soundFor.choice] ?? null}
          usage={usage}
          onPick={(picked) => {
            pickSound(soundFor, picked);
            setSoundFor(null);
          }}
          onDeleted={forgetPicture}
          onClose={() => setSoundFor(null)}
        />
      )}
      <div className="kru-live-edit__actions kru-live-edit__actions--bottom">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>{t.cancel}</Button>
        <Button icon={Save} onClick={save} loading={saving}>{t.saveSet}</Button>
      </div>
    </section>
  );
}
