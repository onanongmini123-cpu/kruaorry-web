"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LiveQuestion, LiveQuizSet } from "@/lib/liveQuiz";
import { playSfx } from "@/lib/liveQuizSound";
import { liveTheme, answerVars, type LiveTheme, type LiveThemeId } from "@/lib/liveQuizThemes";
import { choiceLetter, liveText, type LiveLang } from "@/lib/liveQuizText";
import {
  EXTRA_SECONDS,
  LADDER_TOP,
  MAX_TEAMS,
  MIN_TEAMS,
  NO_ANSWER,
  SAFE_STEP,
  applyRound,
  cutKeep,
  finalRanking,
  leaders,
  newTeams,
  pollPercents,
  recordOrder,
  requestProblem,
  splitQuestions,
  starsAt,
  tieBreakSurvivors,
  type LadderTeam,
  type Lifeline,
  type TeamResult,
} from "@/lib/starLadder";
import { QuestionPicture, QuizImage } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";
import { SpeakButton } from "@/components/live/SpeakButton";
import { ModeFrame } from "../ModeFrame";
import { LIFELINE_ICON, TEAM_COLORS, ladderText } from "./ladderText";
import "./ladder.css";

/*
 * บันไดดาว (ครูเลือก 6 ธ.ค. 2569): หน้าจอแบบ A (คำถามใหญ่ + บันไดด้านขวา) · ทุกทีมตอบข้อเดียวกัน
 * พร้อมกัน · ครูคุมเครื่องเดียว เด็กชูป้าย ก/ข/ค/ง · บันทึกคำตอบครบทุกทีมก่อนเฉลย
 * Nothing is stored; the game lives in this component's state.
 */

type Step = "ask" | "record" | "reveal";

interface Round {
  kind: "main" | "tie";
  /** Main: 0-based question number. Tie: 1-based tie-break count. */
  index: number;
  question: LiveQuestion;
  /** Teams answering this round (all teams in a main round; tied teams in a tie-break). */
  contenders: number[];
  requests: Record<number, Lifeline>;
  answers: (number | undefined)[];
  groupIndex: number;
  /** 🔄: the spare question each team got. */
  swaps: Record<number, LiveQuestion>;
  /** ✂️: choices that stay. */
  cut: number[] | null;
  /** 🙋: hands per choice. */
  poll: number[];
  step: Step;
  results: TeamResult[] | null;
  before: LadderTeam[] | null;
  /** Tie-break: who is still in after the reveal. */
  survivors: number[] | null;
}

export function LadderMode({
  set,
  lang,
  themeId,
  onLangChange,
  onBack,
  loadSpares,
}: {
  set: LiveQuizSet;
  lang: LiveLang;
  themeId: LiveThemeId;
  onLangChange: (lang: LiveLang) => void;
  onBack: () => void;
  /** Spare questions borrowed from other sets (same subject and grade); optional. */
  loadSpares?: () => Promise<LiveQuestion[]>;
}) {
  const w = ladderText(lang);
  const t = liveText(lang);
  const theme = liveTheme(themeId);

  const [borrowed, setBorrowed] = useState<LiveQuestion[] | null>(loadSpares ? null : []);
  const { main, spares } = useMemo(() => splitQuestions(set.questions, borrowed ?? []), [set.questions, borrowed]);
  const ownSpares = useMemo(() => splitQuestions(set.questions).spares.length, [set.questions]);

  const [stage, setStage] = useState<"setup" | "play" | "end">("setup");
  const [teamCount, setTeamCount] = useState(3);
  const [names, setNames] = useState<string[]>(() => [...ladderText(lang).defaultNames]);
  const [teams, setTeams] = useState<LadderTeam[]>([]);
  const [spareIndex, setSpareIndex] = useState(0);
  const [round, setRound] = useState<Round | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [extraLeft, setExtraLeft] = useState<number | null>(null);
  const [winners, setWinners] = useState<number[]>([]);
  const [shared, setShared] = useState(false);
  const [burst, setBurst] = useState(0);
  const [showLadder, setShowLadder] = useState(false);
  const tieCount = useRef(0);
  const mainRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!loadSpares) return;
    let live = true;
    loadSpares()
      .then((questions) => { if (live) setBorrowed(questions); })
      .catch(() => { if (live) setBorrowed([]); });
    return () => { live = false; };
  }, [loadSpares]);

  // Question countdown.
  useEffect(() => {
    if (!round || round.step !== "ask" || timeLeft <= 0) return;
    const id = setTimeout(() => {
      setTimeLeft((value) => value - 1);
      if (timeLeft <= 6 && timeLeft > 1) playSfx("tick");
      if (timeLeft === 1) playSfx("pop");
    }, 1000);
    return () => clearTimeout(id);
  }, [round, timeLeft]);

  // ⏱️ extra 30 seconds.
  useEffect(() => {
    if (extraLeft === null || extraLeft <= 0) return;
    const id = setTimeout(() => {
      setExtraLeft((value) => (value === null ? null : value - 1));
      if (extraLeft <= 6 && extraLeft > 1) playSfx("tick");
      if (extraLeft === 1) playSfx("pop");
    }, 1000);
    return () => clearTimeout(id);
  }, [extraLeft]);

  // Each new step starts at the top (phones scroll the game area).
  const stepKey = round ? `${round.kind}-${round.index}-${round.step}-${round.groupIndex}` : stage;
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [stepKey]);

  const sparesLeft = spares.length - spareIndex;
  const teamName = (index: number) => w.teamLabel(teams[index]?.name ?? names[index] ?? String(index + 1));

  // ----- game flow -----
  const beginMain = (index: number, current: LadderTeam[]) => {
    const question = main[index];
    setRound({
      kind: "main", index, question, contenders: current.map((_, team) => team), requests: {}, answers: [],
      groupIndex: 0, swaps: {}, cut: null, poll: question.choices.map(() => 0), step: "ask", results: null, before: null, survivors: null,
    });
    setTimeLeft(Math.max(5, question.seconds || 30));
    setExtraLeft(null);
    playSfx("start");
  };

  const beginTie = (contenders: number[], index: number) => {
    const question = spares[index];
    tieCount.current += 1;
    setSpareIndex(index + 1);
    setRound({
      kind: "tie", index: tieCount.current, question, contenders, requests: {}, answers: [],
      groupIndex: 0, swaps: {}, cut: null, poll: question.choices.map(() => 0), step: "ask", results: null, before: null, survivors: null,
    });
    setTimeLeft(Math.max(5, question.seconds || 30));
    setExtraLeft(null);
    playSfx("start");
  };

  const start = () => {
    const chosen = names.slice(0, teamCount).map((name, index) => name.trim() || w.defaultNames[index]);
    const fresh = newTeams(chosen);
    setTeams(fresh);
    setSpareIndex(0);
    tieCount.current = 0;
    setWinners([]);
    setShared(false);
    setStage("play");
    beginMain(0, fresh);
  };

  const groups = useMemo(() => {
    if (!round) return [];
    return recordOrder(teams.length, round.requests)
      .map((group) => ({ ...group, teams: group.teams.filter((team) => round.contenders.includes(team)) }))
      .filter((group) => group.teams.length > 0);
  }, [round, teams.length]);
  const group = round && round.step === "record" ? groups[round.groupIndex] : undefined;

  const toggleRequest = (team: number, lifeline: Lifeline) => {
    if (!round || round.kind !== "main" || round.step !== "ask") return;
    const requests = { ...round.requests };
    if (requests[team] === lifeline) delete requests[team];
    else {
      if (requestProblem(teams, requests, team, lifeline, sparesLeft, round.question.choices.length)) return;
      requests[team] = lifeline;
    }
    setRound({ ...round, requests });
    playSfx("flip");
  };

  /** Opens the lifeline of the group that is now being recorded (marks it used). */
  const openGroup = (current: Round, index: number): Round => {
    const next = { ...current, groupIndex: index };
    const opening = groups[index];
    if (!opening || opening.group === "plain") return next;
    const used = (team: number) => setTeams((list) => list.map((item, i) => (i === team && !item.used.includes(current.requests[team]) ? { ...item, used: [...item.used, current.requests[team]] } : item)));
    if (opening.group === "time") {
      opening.teams.forEach(used);
      setExtraLeft(EXTRA_SECONDS);
    }
    if (opening.group === "swap") {
      const team = opening.teams[0];
      if (!next.swaps[team] && spareIndex < spares.length) {
        next.swaps = { ...next.swaps, [team]: spares[spareIndex] };
        setSpareIndex(spareIndex + 1);
      }
      used(team);
    }
    if (opening.group === "info") {
      const team = opening.teams[0];
      if (current.requests[team] === "cut" && !next.cut) next.cut = cutKeep(current.question.answer, current.question.choices.length);
      used(team);
    }
    playSfx("reveal");
    return next;
  };

  const holdUp = () => {
    if (!round) return;
    setTimeLeft(0);
    setRound(openGroup({ ...round, step: "record" }, 0));
  };

  const setAnswer = (team: number, choice: number) => {
    if (!round || !group?.teams.includes(team)) return;
    const answers = [...round.answers];
    answers[team] = choice;
    setRound({ ...round, answers });
    playSfx("pop");
  };

  const confirmGroup = () => {
    if (!round || !group) return;
    if (!group.teams.every((team) => round.answers[team] !== undefined)) return;
    if (round.groupIndex + 1 < groups.length) {
      setExtraLeft(null);
      setRound(openGroup(round, round.groupIndex + 1));
      return;
    }
    reveal();
  };

  const reveal = () => {
    if (!round) return;
    setExtraLeft(null);
    const correctFor = teams.map((_, team) => round.swaps[team]?.answer ?? round.question.answer);
    if (round.kind === "main") {
      const { teams: moved, results } = applyRound(teams, round.answers, correctFor);
      setRound({ ...round, step: "reveal", results, before: teams });
      setTeams(moved);
      if (results.some((result) => result.correct)) {
        playSfx("correct");
        setBurst((value) => value + 1);
      } else playSfx("wrong");
      return;
    }
    const survivors = tieBreakSurvivors(round.contenders, round.answers, round.question.answer);
    const results = round.contenders.map((team) => ({ team, from: teams[team].step, to: teams[team].step, correct: round.answers[team] === round.question.answer }));
    setRound({ ...round, step: "reveal", results, survivors, before: teams });
    playSfx(results.some((result) => result.correct) ? "correct" : "wrong");
  };

  const undo = () => {
    if (!round || round.step !== "reveal") return;
    if (round.before) setTeams(round.before);
    setRound({ ...round, step: "record", results: null, survivors: null, before: null, groupIndex: Math.max(0, groups.length - 1) });
  };

  const finish = (winning: number[], isShared: boolean) => {
    setWinners(winning);
    setShared(isShared);
    setStage("end");
    setRound(null);
    playSfx("fanfare");
    setBurst((value) => value + 1);
  };

  const next = () => {
    if (!round) return;
    if (round.kind === "main") {
      if (round.index + 1 < main.length) {
        beginMain(round.index + 1, teams);
        return;
      }
      const top = leaders(teams);
      if (top.length === 1) finish(top, false);
      else if (spareIndex < spares.length) beginTie(top, spareIndex);
      else finish(top, true);
      return;
    }
    const left = round.survivors ?? round.contenders;
    if (left.length === 1) finish(left, false);
    else if (spareIndex < spares.length) beginTie(left, spareIndex);
    else finish(left, true);
  };

  const nextLabel = () => {
    if (!round) return "";
    if (round.kind === "main") {
      if (round.index + 1 < main.length) return w.next(round.index + 2, main.length);
      return leaders(teams).length > 1 && spareIndex < spares.length ? w.toTie : w.toResults;
    }
    const left = round.survivors ?? round.contenders;
    return left.length > 1 && spareIndex < spares.length ? w.toTie : w.toResults;
  };

  // ----- pieces -----
  const status = stage === "play" && round ? (
    <span className="kru-live-chip">{round.kind === "main" ? w.questionOf(round.index + 1, main.length) : w.tieRound(round.index)}</span>
  ) : null;

  const ladder = (
    <LadderColumn
      teams={teams}
      title={w.ladder}
      start={w.start0}
      highlight={round?.step === "reveal" ? round.results?.map((result) => result.team) ?? [] : []}
    />
  );

  return (
    <ModeFrame title={set.title} modeName={`⭐ ${w.modeName}`} lang={lang} theme={theme} burst={burst} onLangChange={onLangChange} onBack={onBack} status={status}>
      <div className="kru-ladder" data-stage={stage}>
        {stage === "setup" && (
          <Setup
            w={w}
            teamCount={teamCount}
            names={names}
            mainCount={main.length}
            spareCount={borrowed === null ? null : spares.length}
            borrowedCount={borrowed === null ? 0 : spares.length - ownSpares}
            onTeamCount={setTeamCount}
            onName={(index, value) => setNames((list) => list.map((item, i) => (i === index ? value : item)))}
            onStart={start}
          />
        )}

        {stage === "play" && round && (
          <>
            <div className="kru-ladder__main" ref={mainRef}>
              <div className="kru-ladder__phase">
                <span data-step={round.step}>{round.step === "ask" ? w.phaseAsk : round.step === "record" ? w.phaseRecord : w.phaseReveal}</span>
                <span className="kru-ladder__spares">{w.spares(sparesLeft)}</span>
                <button type="button" className="kru-mode-btn kru-ladder__ladderbtn" onClick={() => setShowLadder(true)}>{w.ladderButton}</button>
              </div>

              {round.step === "ask" && (
                <>
                  <TeamChips w={w} teams={teams} round={round} sparesLeft={sparesLeft} onToggle={toggleRequest} />
                  <QuestionBlock
                    w={w} t={t} question={round.question}
                    note={round.kind === "main" ? w.sameQuestion : w.tieQuestion}
                    timer={timeLeft} timeUp={timeLeft <= 0} big
                  />
                  <Choices lang={lang} theme={theme} question={round.question} />
                  <div className="kru-ladder__foot">
                    <p className="kru-ladder__hint">{round.kind === "main" ? w.askHint : w.tieQuestion}</p>
                    <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={holdUp}>{w.holdUp}</button>
                  </div>
                </>
              )}

              {round.step === "record" && group && (
                <>
                  <GroupPanel
                    w={w} t={t} lang={lang} theme={theme} round={round} group={group.group} teamsInGroup={group.teams}
                    teamName={teamName} extraLeft={extraLeft}
                    onPoll={(choice, delta) => setRound({ ...round, poll: round.poll.map((value, i) => (i === choice ? Math.max(0, value + delta) : value)) })}
                  />
                  <div className="kru-ladder__rows">
                    {round.contenders.map((team) => (
                      <RecordRow
                        key={team}
                        w={w} lang={lang} theme={theme} team={team} name={teamName(team)}
                        active={group.teams.includes(team)}
                        question={round.swaps[team] ?? round.question}
                        keep={round.cut && round.requests[team] === "cut" && group.teams.includes(team) ? round.cut : null}
                        answer={round.answers[team]}
                        waiting={round.requests[team] && round.answers[team] === undefined ? w.waitFor[round.requests[team]] : null}
                        onAnswer={(choice) => setAnswer(team, choice)}
                      />
                    ))}
                  </div>
                  <div className="kru-ladder__foot">
                    <p className="kru-ladder__hint">{round.kind === "main" ? w.recordOrderHint : w.tieQuestion}</p>
                    {(() => {
                      const done = group.teams.filter((team) => round.answers[team] !== undefined).length;
                      const ready = done === group.teams.length;
                      const last = round.groupIndex + 1 >= groups.length;
                      const allDone = round.contenders.filter((team) => round.answers[team] !== undefined).length;
                      return (
                        <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={confirmGroup} disabled={!ready}>
                          {last ? (ready ? w.reveal : w.revealLocked(allDone, round.contenders.length)) : ready ? w.nextGroup : w.groupLocked(done, group.teams.length)}
                        </button>
                      );
                    })()}
                  </div>
                </>
              )}

              {round.step === "reveal" && (
                <>
                  <QuestionBlock compact w={w} t={t} question={round.question} note={round.kind === "main" ? w.questionOf(round.index + 1, main.length) : w.tieRound(round.index)} revealed />
                  <Choices lang={lang} theme={theme} question={round.question} correct={round.question.answer} />
                  <Results w={w} lang={lang} round={round} teams={teams} teamName={teamName} />
                  <div className="kru-ladder__foot">
                    <button type="button" className="kru-mode-btn" onClick={undo}>{w.undo}</button>
                    <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={next}>{nextLabel()}</button>
                  </div>
                </>
              )}
            </div>
            <aside className="kru-ladder__side" data-open={showLadder ? "true" : "false"}>
              {ladder}
              <button type="button" className="kru-mode-btn kru-ladder__sideclose" onClick={() => setShowLadder(false)}>{w.closeLadder}</button>
            </aside>
          </>
        )}

        {stage === "end" && (
          <div className="kru-ladder__end">
            <h2>{shared ? w.sharedWin(winners.map(teamName).join(" · ")) : w.winner(winners.map(teamName).join(" · "))}</h2>
            {shared && <p className="kru-ladder__hint">{w.sharedWhy}</p>}
            <ol className="kru-ladder__rank">
              {finalRanking(teams).map((team) => (
                <li key={team} data-win={winners.includes(team) ? "true" : "false"}>
                  <TeamDot team={team} />
                  <span>{teamName(team)}</span>
                  <b>{w.stars(starsAt(teams[team].step).toLocaleString())}</b>
                </li>
              ))}
            </ol>
            <div className="kru-mode-done__actions">
              <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={() => setStage("setup")}>{w.playAgain}</button>
              <button type="button" className="kru-mode-btn" onClick={onBack}>{w.backToModes}</button>
            </div>
            <div className="kru-ladder__endladder">{ladder}</div>
          </div>
        )}
      </div>
    </ModeFrame>
  );
}

type Words = ReturnType<typeof ladderText>;
type LiveWords = ReturnType<typeof liveText>;

function TeamDot({ team, size }: { team: number; size?: number }) {
  return (
    <span className="kru-ladder__dot" style={{ background: TEAM_COLORS[team], ...(size ? { width: size, height: size } : {}) }} aria-hidden="true">
      {team + 1}
    </span>
  );
}

function Setup({
  w, teamCount, names, mainCount, spareCount, borrowedCount, onTeamCount, onName, onStart,
}: {
  w: Words; teamCount: number; names: string[]; mainCount: number; spareCount: number | null; borrowedCount: number;
  onTeamCount: (n: number) => void; onName: (index: number, value: string) => void; onStart: () => void;
}) {
  const counts = Array.from({ length: MAX_TEAMS - MIN_TEAMS + 1 }, (_, i) => MIN_TEAMS + i);
  return (
    <div className="kru-ladder__setup">
      <h2>{w.setupTitle}</h2>
      <p>{w.setupLead}</p>
      <div className="kru-ladder__counts" role="radiogroup" aria-label={w.teams}>
        <span>{w.teams}</span>
        {counts.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={teamCount === n} onClick={() => onTeamCount(n)}>{n}</button>
        ))}
      </div>
      <div className="kru-ladder__names">
        {names.slice(0, teamCount).map((name, index) => (
          <label key={index}>
            <TeamDot team={index} />
            <input value={name} maxLength={16} onChange={(event) => onName(index, event.target.value)} aria-label={w.teamName(index + 1)} />
          </label>
        ))}
      </div>
      <ul className="kru-ladder__facts">
        <li>{mainCount < 10 ? w.shortSet(mainCount) : w.rounds(mainCount)}</li>
        <li>{spareCount === null ? w.sparesLoading : spareCount === 0 ? w.sparesNone : w.spares(spareCount)}{spareCount !== null && borrowedCount > 0 ? ` · ${w.sparesBorrowed(borrowedCount)}` : ""}</li>
      </ul>
      <ul className="kru-ladder__rules">
        {w.rules.map((rule) => <li key={rule}>{rule}</li>)}
      </ul>
      <button type="button" className="kru-mode-btn kru-mode-btn--primary kru-mode-btn--big" onClick={onStart} disabled={mainCount === 0 || spareCount === null}>{w.start}</button>
    </div>
  );
}

function TeamChips({
  w, teams, round, sparesLeft, onToggle,
}: {
  w: Words; teams: LadderTeam[]; round: Round; sparesLeft: number; onToggle: (team: number, lifeline: Lifeline) => void;
}) {
  return (
    <div className="kru-ladder__teams">
      {teams.map((team, index) => {
        const inRound = round.contenders.includes(index);
        const asked = round.requests[index];
        return (
          <div key={index} className="kru-ladder__team" data-out={inRound ? "false" : "true"} data-asked={asked ? "true" : "false"}>
            <div className="kru-ladder__teamhead">
              <TeamDot team={index} />
              <span className="kru-ladder__teamname">{w.teamLabel(team.name)}</span>
              <b>{w.stars(starsAt(team.step).toLocaleString())}{team.step >= SAFE_STEP ? " 🛟" : ""}</b>
            </div>
            {round.kind === "main" && (
              <div className="kru-ladder__lifelines">
                {(["cut", "ask", "time", "swap"] as Lifeline[]).map((lifeline) => {
                  const problem = asked === lifeline ? null : requestProblem(teams, round.requests, index, lifeline, sparesLeft, round.question.choices.length);
                  const used = team.used.includes(lifeline);
                  return (
                    <button
                      key={lifeline}
                      type="button"
                      className="kru-ladder__life"
                      data-state={asked === lifeline ? "asked" : used ? "used" : problem ? "blocked" : "ready"}
                      disabled={Boolean(problem) || (Boolean(asked) && asked !== lifeline)}
                      onClick={() => onToggle(index, lifeline)}
                      title={problem ? `${w.lifeline[lifeline]}: ${w.problem[problem]}` : w.lifeline[lifeline]}
                      aria-pressed={asked === lifeline}
                      aria-label={`${w.teamLabel(team.name)} · ${w.lifeline[lifeline]}${problem ? ` (${w.problem[problem]})` : ""}`}
                    >
                      <span aria-hidden="true">{LIFELINE_ICON[lifeline]}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {asked && <p className="kru-ladder__asked">{w.requested(`${LIFELINE_ICON[asked]} ${w.lifeline[asked]}`)}</p>}
          </div>
        );
      })}
    </div>
  );
}

function QuestionBlock({
  w, t, question, note, timer, timeUp, big, revealed, compact,
}: {
  w: Words; t: LiveWords; question: LiveQuestion; note: string;
  timer?: number; timeUp?: boolean; big?: boolean; revealed?: boolean; compact?: boolean;
}) {
  const hideText = question.listen && question.snd && !revealed;
  return (
    <div className="kru-ladder__qrow">
      <div className="kru-ladder__q" data-big={big ? "true" : "false"} data-compact={compact ? "true" : "false"}>
        <p className="kru-ladder__qnote">{note}</p>
        <QuestionPicture question={{ pic: question.pic, img: question.img }} className="kru-ladder__qpic" imageClassName="kru-ladder__qphoto" eager />
        <div className="kru-ladder__qtextrow">
          {question.snd && <SoundButton path={question.snd} label={t.playSound} stopLabel={t.stopSound} variant="big" autoStopKey={question.text} />}
          <h2 className="kru-ladder__qtext">{hideText ? t.listenPrompt : question.text}</h2>
          {!hideText && <SpeakButton text={question.text} label={t.speakLabel} stopLabel={t.stopSpeaking} />}
        </div>
      </div>
      {timer !== undefined && (
        <div className="kru-ladder__timer" data-up={timeUp ? "true" : "false"} role="timer" aria-live="off">
          {timeUp ? w.timeUp : timer}
        </div>
      )}
    </div>
  );
}

function Choices({
  lang, theme, question, correct, keep, compact,
}: {
  lang: LiveLang; theme: LiveTheme; question: LiveQuestion; correct?: number; keep?: number[] | null; compact?: boolean;
}) {
  return (
    <ul className="kru-ladder__choices" data-compact={compact ? "true" : "false"}>
      {question.choices.map((choice, index) => {
        const gone = keep ? !keep.includes(index) : false;
        const state = correct === undefined ? undefined : index === correct ? "right" : "dim";
        return (
          <li key={index} style={answerVars(theme, index)} data-state={state} data-gone={gone ? "true" : "false"}>
            <span className="kru-ladder__letter">{choiceLetter(index, lang)}</span>
            {question.imgs?.[index] && <QuizImage path={question.imgs[index]} className="kru-ladder__cimg" eager />}
            <span className="kru-ladder__ctext">{choice}</span>
            {question.snds?.[index] && <SoundButton path={question.snds[index]} label="🔊" stopLabel="■" variant="mini" autoStopKey={question.text} />}
            {state === "right" && <span className="kru-ladder__ok">✓</span>}
          </li>
        );
      })}
    </ul>
  );
}

function GroupPanel({
  w, t, lang, theme, round, group, teamsInGroup, teamName, extraLeft, onPoll,
}: {
  w: Words; t: LiveWords; lang: LiveLang; theme: LiveTheme; round: Round; group: "plain" | "time" | "swap" | "info";
  teamsInGroup: number[]; teamName: (team: number) => string; extraLeft: number | null; onPoll: (choice: number, delta: number) => void;
}) {
  const names = teamsInGroup.map(teamName).join(" · ");
  if (group === "time") {
    return (
      <div className="kru-ladder__panel">
        <QuestionBlock compact w={w} t={t} question={round.question} note={`${w.groupTitle.time} · ${w.extraFor(names)}`} timer={extraLeft ?? 0} timeUp={(extraLeft ?? 0) <= 0} />
        <Choices lang={lang} theme={theme} question={round.question} compact />
        {(extraLeft ?? 0) <= 0 && <p className="kru-ladder__hint">{w.extraDone}</p>}
      </div>
    );
  }
  if (group === "swap") {
    const team = teamsInGroup[0];
    const question = round.swaps[team] ?? round.question;
    return (
      <div className="kru-ladder__panel" data-kind="swap">
        <QuestionBlock compact w={w} t={t} question={question} note={w.swapFor(teamName(team))} />
        <Choices lang={lang} theme={theme} question={question} compact />
      </div>
    );
  }
  if (group === "info") {
    const team = teamsInGroup[0];
    if (round.requests[team] === "cut") {
      return (
        <div className="kru-ladder__panel" data-kind="cut">
          <QuestionBlock compact w={w} t={t} question={round.question} note={w.cutFor(teamName(team))} />
          <Choices lang={lang} theme={theme} question={round.question} keep={round.cut} compact />
        </div>
      );
    }
    const percents = pollPercents(round.poll);
    return (
      <div className="kru-ladder__panel" data-kind="ask">
        <QuestionBlock compact w={w} t={t} question={round.question} note={w.askFor(teamName(team))} />
        <p className="kru-ladder__hint">{w.askHow}</p>
        <ul className="kru-ladder__poll">
          {round.question.choices.map((choice, index) => (
            <li key={index} style={answerVars(theme, index)}>
              <span className="kru-ladder__letter">{choiceLetter(index, lang)}</span>
              <span className="kru-ladder__ctext">{choice}</span>
              <span className="kru-ladder__bar"><span style={{ width: `${percents[index]}%` }} /></span>
              <b>{percents[index]}%</b>
              <button type="button" className="kru-mode-btn" onClick={() => onPoll(index, -1)} aria-label={`− ${choiceLetter(index, lang)}`}>−</button>
              <span className="kru-ladder__count">{round.poll[index]}</span>
              <button type="button" className="kru-mode-btn" onClick={() => onPoll(index, 1)} aria-label={`+ ${choiceLetter(index, lang)}`}>+</button>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="kru-ladder__panel" data-kind="plain">
      <QuestionBlock compact w={w} t={t} question={round.question} note={round.kind === "main" ? w.groupTitle.plain : w.tieQuestion} />
      <Choices lang={lang} theme={theme} question={round.question} compact />
    </div>
  );
}

function RecordRow({
  w, lang, theme, team, name, active, question, keep, answer, waiting, onAnswer,
}: {
  w: Words; lang: LiveLang; theme: LiveTheme; team: number; name: string; active: boolean; question: LiveQuestion;
  keep: number[] | null; answer: number | undefined; waiting: string | null; onAnswer: (choice: number) => void;
}) {
  const status = answer === undefined ? (waiting ?? w.waiting) : answer === NO_ANSWER ? w.noCard : w.recorded(choiceLetter(answer, lang));
  return (
    <div className="kru-ladder__row" data-active={active ? "true" : "false"} data-done={answer !== undefined ? "true" : "false"}>
      <TeamDot team={team} />
      <span className="kru-ladder__rowname">{name}</span>
      <div className="kru-ladder__rowbtns">
        {question.choices.map((_, index) => (
          <button
            key={index}
            type="button"
            style={answerVars(theme, index)}
            aria-pressed={answer === index}
            disabled={!active || (keep ? !keep.includes(index) : false)}
            onClick={() => onAnswer(index)}
            aria-label={`${name} ${choiceLetter(index, lang)}`}
          >
            {choiceLetter(index, lang)}
          </button>
        ))}
        <button type="button" className="kru-ladder__none" aria-pressed={answer === NO_ANSWER} disabled={!active} onClick={() => onAnswer(NO_ANSWER)}>{w.noAnswer}</button>
      </div>
      <span className="kru-ladder__rowstatus" data-done={answer !== undefined ? "true" : "false"}>{status}</span>
    </div>
  );
}

function Results({
  w, lang, round, teams, teamName,
}: {
  w: Words; lang: LiveLang; round: Round; teams: LadderTeam[]; teamName: (team: number) => string;
}) {
  if (!round.results) return null;
  return (
    <div className="kru-ladder__results">
      {round.kind === "tie" && round.survivors && round.survivors.length === round.contenders.length && !round.results.some((r) => r.correct) && (
        <p className="kru-ladder__hint">{w.allWrongStay}</p>
      )}
      {round.results.map((result) => {
        const answer = round.answers[result.team];
        const said = answer === undefined || answer === NO_ANSWER ? w.notAnswered : w.answered(choiceLetter(answer, lang));
        const swap = round.swaps[result.team];
        let line: string;
        if (round.kind === "tie") line = `${result.correct ? "✓" : "✗"} ${said} · ${round.survivors?.includes(result.team) ? w.stayIn : w.out}`;
        else if (result.correct) line = `✓ ${said} · ${w.up}`;
        else line = `✗ ${said} · ${w.wrongTo(result.to === SAFE_STEP && result.from >= SAFE_STEP)}`;
        return (
          <div key={result.team} className="kru-ladder__result" data-correct={result.correct ? "true" : "false"}>
            <div className="kru-ladder__teamhead">
              <TeamDot team={result.team} />
              <span className="kru-ladder__teamname">{teamName(result.team)}</span>
              <b>{w.stars(starsAt(teams[result.team].step).toLocaleString())}{teams[result.team].step >= SAFE_STEP ? " 🛟" : ""}</b>
            </div>
            <p>{line}</p>
            {swap && <p className="kru-ladder__swapnote">{w.swapAnswer(choiceLetter(swap.answer, lang))}</p>}
          </div>
        );
      })}
    </div>
  );
}

function LadderColumn({ teams, title, start, highlight }: { teams: LadderTeam[]; title: string; start: string; highlight: number[] }) {
  const rows = Array.from({ length: LADDER_TOP + 1 }, (_, i) => LADDER_TOP - i);
  return (
    <div className="kru-ladder__column">
      <h3>{title}</h3>
      <ol>
        {rows.map((step) => (
          <li key={step} data-safe={step === SAFE_STEP ? "true" : "false"} data-top={step === LADDER_TOP ? "true" : "false"} data-start={step === 0 ? "true" : "false"}>
            <span className="kru-ladder__stepno">{step > 0 ? step : ""}</span>
            <span className="kru-ladder__stepval">{step === 0 ? `${start} ★ 0` : `★ ${starsAt(step).toLocaleString()}`}{step === SAFE_STEP ? " 🛟" : step === LADDER_TOP ? " 🏆" : ""}</span>
            <span className="kru-ladder__stepdots">
              {teams.map((team, index) => (team.step === step ? (
                <span key={index} data-moved={highlight.includes(index) ? "true" : "false"}><TeamDot team={index} /></span>
              ) : null))}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
