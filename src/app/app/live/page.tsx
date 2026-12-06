"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, ImageIcon, Pencil, Play, Plus, Printer, Share2, Sparkles, Trash2, Zap } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { LiveLangToggle } from "@/components/LiveLangToggle";
import { Button } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { fetchEntitlementsResult } from "@/lib/data";
import { entitlementLimit } from "@/lib/entitlement";
import { FALLBACK_MAX_PLAYERS, LIVE_QUIZ_FEATURE_ID, LIVE_QUIZ_SETS_FEATURE_ID, SAMPLE_SETS, type LiveQuizSet } from "@/lib/liveQuiz";
import { trackEvent } from "@/lib/analytics";
import { HUB_TABS, SETS_PREVIEW, nextHubTab, previewSets, useHubTab, type HubTab } from "@/lib/liveHubTabs";
import { deleteLiveQuizSet, listLiveQuizSets, saveLiveQuizSet } from "@/lib/liveQuizData";
import { copySharedSet, libraryStatus, myLibraryEntries, type MyLibraryEntry } from "@/lib/liveQuizLibrary";
import { PLAY_MODES, type PlayMode } from "@/lib/liveQuizModes";
import { liveText, type LiveText } from "@/lib/liveQuizText";
import { pictureUsage } from "@/lib/liveQuizMedia";
import { useLiveLang } from "@/lib/useLiveLang";
import { useLiveTheme } from "@/lib/useLiveTheme";
import { useLiveScoring } from "@/lib/useLiveScoring";
import { ThemePicker } from "@/components/live/ThemePicker";
import { QuizPrintView } from "@/components/live/QuizPrintView";
import { LiveQuizEditor, draftFromSet, type LiveQuizDraft } from "./LiveQuizEditor";
import { LiveQuizHost } from "./LiveQuizHost";
import { PicturePicker } from "./PicturePicker";
import { SoundPicker } from "./SoundPicker";
import { BoxesMode } from "./modes/BoxesMode";
import { LadderMode } from "./modes/ladder/LadderMode";
import { ladderText } from "./modes/ladder/ladderText";
import { CardsMode } from "./modes/CardsMode";
import { MatchMode } from "./modes/MatchMode";
import { WheelMode } from "./modes/WheelMode";
import { NamePickerTool, TeamMakerTool, type ClassTool } from "./tools/ClassTools";
import { MyHomework } from "./MyHomework";
import { CopyOffer, LibraryLiveStarter, TemplateOffer } from "./TemplateOffer";
import { SharePanel } from "./SharePanel";
import type { TeachingQuestionSet } from "@/lib/teachingSets";
import "./live.css";
import "./modes/modes.css";

export const dynamic = "force-dynamic";

type Screen =
  | { kind: "list" }
  | { kind: "edit"; draft: LiveQuizDraft }
  | { kind: "modes"; set: LiveQuizSet }
  /** "ladder" (บันไดดาว) is a team game on the screen, kept apart from PlayMode like on /games. */
  | { kind: "play"; set: LiveQuizSet; mode: PlayMode | "ladder"; round: number; libraryCode?: string }
  | { kind: "tool"; tool: ClassTool }
  | { kind: "print"; set: LiveQuizSet; from: "list" | "modes" };

const TOOLS: readonly ClassTool[] = ["picker", "teams"];
const TOOL_ICON: Record<ClassTool, string> = { picker: "🎯", teams: "👥" };

const MODE_ICON: Record<PlayMode, string> = { live: "⚡", wheel: "🎡", cards: "🃏", match: "🔗", boxes: "🎁" };

function modeCopy(mode: PlayMode, t: LiveText): { name: string; desc: string } {
  switch (mode) {
    case "live": return { name: t.modeLive, desc: t.modeLiveDesc };
    case "wheel": return { name: t.modeWheel, desc: t.modeWheelDesc };
    case "cards": return { name: t.modeCards, desc: t.modeCardsDesc };
    case "match": return { name: t.modeMatch, desc: t.modeMatchDesc };
    case "boxes": return { name: t.modeBoxes, desc: t.modeBoxesDesc };
  }
}

/** Free plans keep a few sets; null means no limit is shown (paid plans, or the limit is unknown). */
function setLimitFrom(features: Record<string, { enabled: boolean; limit: number | null }> | undefined): number | null {
  const grant = features?.[LIVE_QUIZ_SETS_FEATURE_ID];
  return grant?.enabled ? grant.limit : null;
}

export default function LiveQuizPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [lang, setLang] = useLiveLang();
  const [themeId, setThemeId] = useLiveTheme();
  const [scoring, setScoring] = useLiveScoring();
  const [sharing, setSharing] = useState<LiveQuizSet | null>(null);
  const [library, setLibrary] = useState<Map<string, MyLibraryEntry>>(() => new Map());
  const t = liveText(lang);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [sets, setSets] = useState<LiveQuizSet[]>([]);
  const [picturesOpen, setPicturesOpen] = useState<false | "files" | "sound">(false);
  const [maxPlayers, setMaxPlayers] = useState<number>(FALLBACK_MAX_PLAYERS);
  const [setLimit, setSetLimit] = useState<number | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: "list" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [homeworkKey, setHomeworkKey] = useState(0);
  const [hubTab, setHubTab] = useHubTab();
  const [showAllSets, setShowAllSets] = useState(false);
  const [homeworkCount, setHomeworkCount] = useState<number | null>(null);
  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "2-digit" }),
    [lang],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([listLiveQuizSets(supabase), fetchEntitlementsResult(supabase), myLibraryEntries(supabase)]).then(([list, entitlements, mine]) => {
      if (!active) return;
      // Before 071 there is no library; the hub works the same without it.
      setLibrary(mine.ok ? mine.value : new Map());
      const limit = entitlementLimit(entitlements.entitlements, LIVE_QUIZ_FEATURE_ID);
      if (limit !== null) setMaxPlayers(limit);
      setSetLimit(setLimitFrom(entitlements.entitlements?.features));
      if (!list.ok) {
        setStatus(list.missing ? "missing" : "error");
        return;
      }
      setSets(list.value);
      setStatus("ready");
    });
    return () => { active = false; };
  }, [supabase, reloadKey]);

  const addSample = async () => {
    setBusyId("sample");
    const sample = SAMPLE_SETS[lang];
    const result = await saveLiveQuizSet(supabase, { id: null, title: sample.title, questions: sample.questions });
    setBusyId(null);
    if (!result.ok) {
      setNotice(result.code === "limit" ? (setLimit !== null ? t.setLimitReached(setLimit) : t.setLimit) : t.saveError);
      return;
    }
    setSets((current) => [result.value, ...current]);
  };

  // A question set offered by a ready-to-teach page (/teach/...): save it, then pick how to play.
  const addTemplate = async (questionSet: TeachingQuestionSet, key: string) => {
    setBusyId(key);
    const result = await saveLiveQuizSet(supabase, { id: null, title: questionSet.saveTitle, questions: questionSet.questions });
    setBusyId(null);
    if (!result.ok) {
      setNotice(result.code === "limit" ? (setLimit !== null ? t.setLimitReached(setLimit) : t.setLimit) : t.saveError);
      return;
    }
    setSets((current) => [result.value, ...current]);
    router.replace("/app/live");
    setScreen({ kind: "modes", set: result.value });
  };

  // A set another teacher shared (/s/<code> or /games/<code> → /app/live?copy=<code>):
  // the server makes the copy (paid plans only), then the teacher picks how to play.
  const copyShared = async (code: string) => {
    setBusyId("copy");
    const result = await copySharedSet(supabase, code, t.copySuffix);
    if (!result.ok) {
      setBusyId(null);
      setNotice(result.code === "limit" ? (setLimit !== null ? t.setLimitReached(setLimit) : t.setLimit) : result.code === "paid" ? t.copyNeedsPlan : t.saveError);
      return;
    }
    const list = await listLiveQuizSets(supabase);
    setBusyId(null);
    trackEvent("shared_set_copy", { stage: "saved", authenticated: true });
    router.replace("/app/live");
    if (!list.ok) {
      setReloadKey((key) => key + 1);
      return;
    }
    setSets(list.value);
    const copied = list.value.find((set) => set.id === result.value);
    if (copied) setScreen({ kind: "modes", set: copied });
  };

  // "แข่งสด" on a library set page: play it live straight away; leaving goes back to that page.
  const startLibraryLive = useCallback((set: LiveQuizSet, code: string) => {
    trackEvent("library_live", { stage: "start", authenticated: true });
    setScreen({ kind: "play", set, mode: "live", round: 0, libraryCode: code });
  }, []);

  const atLimit = setLimit !== null && sets.length >= setLimit;
  const backToList = () => setScreen({ kind: "list" });

  const remove = async (id: string) => {
    setBusyId(id);
    const result = await deleteLiveQuizSet(supabase, id);
    setBusyId(null);
    setConfirmDelete(null);
    if (!result.ok) {
      setNotice(t.deleteError);
      return;
    }
    setSets((current) => current.filter((set) => set.id !== id));
  };

  if (screen.kind === "print") {
    const back = () => setScreen(screen.from === "modes" ? { kind: "modes", set: screen.set } : { kind: "list" });
    return (
      <main className="kru-live kru-live--print" lang={lang}>
        <QuizPrintView title={screen.set.title} questions={screen.set.questions} lang={lang} slug="own-set" onBack={back} />
      </main>
    );
  }

  if (screen.kind === "tool") {
    const toolProps = { lang, themeId, onLangChange: setLang, onThemeChange: setThemeId, onBack: backToList };
    return (
      <main className="kru-live kru-live--game" lang={lang}>
        {screen.tool === "picker" ? <NamePickerTool {...toolProps} /> : <TeamMakerTool {...toolProps} />}
      </main>
    );
  }

  if (screen.kind === "play") {
    const libraryCode = screen.libraryCode;
    const toModes = libraryCode
      ? () => router.push(`${lang === "en" ? "/en" : ""}/games/${libraryCode}`)
      : () => setScreen({ kind: "modes", set: screen.set });
    const common = { set: screen.set, lang, themeId, onLangChange: setLang, onBack: toModes };
    return (
      <main className="kru-live kru-live--game" lang={lang}>
        {screen.mode === "live" && (
          <LiveQuizHost
            key={screen.round}
            supabase={supabase}
            set={screen.set}
            libraryCode={libraryCode}
            lang={lang}
            themeId={themeId}
            scoring={scoring}
            onScoringChange={setScoring}
            onLangChange={setLang}
            onExit={toModes}
            onPlayAgain={() => setScreen({ kind: "play", set: screen.set, mode: "live", round: screen.round + 1, libraryCode })}
          />
        )}
        {screen.mode === "wheel" && <WheelMode {...common} />}
        {screen.mode === "cards" && <CardsMode {...common} />}
        {screen.mode === "match" && <MatchMode {...common} />}
        {screen.mode === "boxes" && <BoxesMode {...common} />}
        {/* Own sets: spare questions are the set's own question 11 onward, no borrowing (ครูเลือก 6 ธ.ค.). */}
        {screen.mode === "ladder" && <LadderMode {...common} />}
      </main>
    );
  }

  return (
    <div lang={lang}>
      <header className="kru-live-top">
        <div className="kru-live-top__inner">
          {/* In English the home and library links stay on the English site (เว็บ 2 ภาษา). */}
          <Link href={lang === "en" ? "/en" : "/"} className="kru-live-top__brand"><Mascot size={34} decorative /> KruAorry</Link>
          <div className="kru-live-top__right">
            <LiveLangToggle lang={lang} onChange={setLang} />
            <Link href={lang === "en" ? "/en" : "/"} className="kru-live-top__home">{t.home}</Link>
          </div>
        </div>
      </header>
      <main className="kru-live">
        {screen.kind === "edit" && (
          <LiveQuizEditor
            supabase={supabase}
            lang={lang}
            initial={screen.draft}
            otherSets={sets.filter((set) => set.id !== screen.draft.id)}
            limitMessage={setLimit !== null ? t.setLimitReached(setLimit) : null}
            onCancel={backToList}
            onSaved={(saved) => {
              // Saving does not touch the share link; keep showing it.
              const kept = { ...saved, shareCode: sets.find((set) => set.id === saved.id)?.shareCode ?? null };
              setSets((current) => [kept, ...current.filter((set) => set.id !== saved.id)]);
              setScreen({ kind: "modes", set: kept });
            }}
          />
        )}
        {screen.kind === "modes" && (
          <section className="kru-live-modes" aria-labelledby="live-modes-title">
            <div className="kru-live-modes__head">
              <h1 id="live-modes-title">{t.playTitle(screen.set.title)}</h1>
              <div className="kru-live-modes__headactions">
                <Button variant="secondary" icon={Printer} onClick={() => setScreen({ kind: "print", set: screen.set, from: "modes" })}>{t.printTitle}</Button>
                <Button variant="secondary" icon={Share2} onClick={() => setSharing(sets.find((set) => set.id === screen.set.id) ?? screen.set)}>{t.share}</Button>
                <Button variant="ghost" onClick={backToList}>{t.backToSets}</Button>
              </div>
            </div>
            <div className="kru-live-modes__themes">
              <h2>{t.chooseTheme}</h2>
              <ThemePicker value={themeId} onChange={setThemeId} lang={lang} label={t.themeLabel} />
            </div>
            <ul className="kru-live-modes__grid">
              {PLAY_MODES.map((mode) => {
                const copy = modeCopy(mode, t);
                return (
                  <li key={mode}>
                    <button
                      type="button"
                      className="kru-live-mode"
                      data-phones={mode === "live" ? "true" : "false"}
                      onClick={() => setScreen({ kind: "play", set: screen.set, mode, round: 0 })}
                    >
                      <span className="kru-live-mode__icon" aria-hidden="true">{MODE_ICON[mode]}</span>
                      <span className="kru-live-mode__name">{copy.name}</span>
                      <span className="kru-live-mode__desc">{copy.desc}</span>
                      <span className="kru-live-mode__tag">{mode === "live" ? t.withPhones : t.onScreen}</span>
                    </button>
                  </li>
                );
              })}
              <li>
                <button
                  type="button"
                  className="kru-live-mode"
                  data-phones="false"
                  onClick={() => setScreen({ kind: "play", set: screen.set, mode: "ladder", round: 0 })}
                >
                  <span className="kru-live-mode__icon" aria-hidden="true">⭐</span>
                  <span className="kru-live-mode__name">
                    {ladderText(lang).modeName} <span className="kru-live-mode__new">{lang === "en" ? "New" : "ใหม่"}</span>
                  </span>
                  <span className="kru-live-mode__desc">{ladderText(lang).modeDesc}</span>
                  <span className="kru-live-mode__tag">{t.onScreen}</span>
                </button>
              </li>
            </ul>
          </section>
        )}
        {screen.kind === "list" && (
          <section className="kru-live-home" aria-labelledby="live-home-title">
            <div className="kru-live-hero">
              <span className="kru-live-hero__icon" aria-hidden="true"><Zap size={26} /></span>
              <div>
                <h1 id="live-home-title">{t.hubTitle}</h1>
                <p>{t.hubIntro}</p>
                <p className="kru-live-hint">
                  <b>{t.capacity(maxPlayers)}</b>
                  {setLimit !== null && <> · <b>{t.setsUsed(Math.min(sets.length, setLimit), setLimit)}</b></>}
                  {(maxPlayers <= FALLBACK_MAX_PLAYERS || setLimit !== null) && <> · <Link href={lang === "en" ? "/en/membership" : "/membership"}>{setLimit !== null ? t.unlimitedUpsell : t.upsell}</Link></>}
                </p>
              </div>
            </div>

            {notice && <p className="kru-live-error" role="alert">{notice}</p>}

            {status === "loading" && <p role="status" className="kru-live-hint">{t.loading}</p>}
            {status === "missing" && <p className="kru-live-error">{t.missing}</p>}
            {status === "error" && (
              <p className="kru-live-error">
                {t.loadError} <button type="button" className="kru-live-link" onClick={() => { setStatus("loading"); setReloadKey((key) => key + 1); }}>{t.retry}</button>
              </p>
            )}

            {status === "ready" && (
              <>
                <Suspense fallback={null}>
                  <TemplateOffer t={t} busyId={busyId} disabled={atLimit} onAdd={addTemplate} />
                  <CopyOffer t={t} supabase={supabase} busyId={busyId} disabled={atLimit} onCopy={copyShared} />
                  <LibraryLiveStarter t={t} supabase={supabase} onStart={startLibraryLive} />
                </Suspense>
                <div className="kru-live-home__actions">
                  <Button icon={Plus} onClick={() => setScreen({ kind: "edit", draft: draftFromSet(null) })} disabled={atLimit}>{t.newSet}</Button>
                  {sets.length === 0 && (
                    <Button variant="secondary" icon={Sparkles} onClick={addSample} loading={busyId === "sample"} disabled={atLimit}>{t.trySample}</Button>
                  )}
                  <Button variant="ghost" icon={ImageIcon} onClick={() => setPicturesOpen("files")}>{t.myPictures}</Button>
                </div>
                {picturesOpen === "files" && (
                  <PicturePicker
                    supabase={supabase}
                    lang={lang}
                    title={t.myPictures}
                    mode="manage"
                    usage={pictureUsage(sets)}
                    onRecordSound={() => setPicturesOpen("sound")}
                    onClose={() => setPicturesOpen(false)}
                  />
                )}
                {picturesOpen === "sound" && (
                  <SoundPicker
                    supabase={supabase}
                    lang={lang}
                    title={t.recordSoundButton}
                    mode="manage"
                    usage={pictureUsage(sets)}
                    onClose={() => setPicturesOpen("files")}
                  />
                )}
                <p className="kru-live-libcta">
                  <Link href={lang === "en" ? "/en/games" : "/games"}>🌈 {t.libraryCta}</Link>
                </p>
                {atLimit && setLimit !== null && (
                  <p className="kru-live-upsell kru-live-upsell--light">
                    {t.setLimitReached(setLimit)} <Link href={lang === "en" ? "/en/membership" : "/membership"}>{t.unlimitedUpsell}</Link>
                  </p>
                )}
              </>
            )}

            <div className="kru-live-tabs" role="tablist" aria-label={t.tabsLabel} onKeyDown={(event) => {
              const next = nextHubTab(hubTab, event.key);
              if (!next) return;
              event.preventDefault();
              setHubTab(next);
              document.getElementById(`live-tab-${next}`)?.focus();
            }}>
              {HUB_TABS.map((id: HubTab) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`live-tab-${id}`}
                  className="kru-live-tab"
                  aria-selected={hubTab === id}
                  aria-controls={`live-panel-${id}`}
                  tabIndex={hubTab === id ? 0 : -1}
                  onClick={() => setHubTab(id)}
                >
                  {id === "sets" ? t.tabSets(status === "ready" ? sets.length : null) : id === "homework" ? t.tabHomework(homeworkCount) : t.tabTools}
                </button>
              ))}
            </div>

            <div role="tabpanel" id="live-panel-sets" aria-labelledby="live-tab-sets" className="kru-live-panel" hidden={hubTab !== "sets"}>
              {status === "ready" && (
                <>
                  {sets.length === 0 ? (
                    <p className="kru-live-empty">{t.empty}</p>
                  ) : (
                    <ul className="kru-live-sets">
                      {previewSets(sets, showAllSets).map((set) => (
                        <li key={set.id} className="kru-live-set">
                          <div className="kru-live-set__info">
                            <h2>{set.title}</h2>
                            <p>
                              {t.setMeta(set.questions.length, dateFormat.format(new Date(set.updatedAt)))}
                              {library.has(set.id) && (() => {
                                const status = libraryStatus(library.get(set.id)!);
                                return (
                                  <button type="button" className={`kru-live-libbadge kru-live-libbadge--${status}`} onClick={() => setSharing(set)}>
                                    {t.libBadge[status]}
                                  </button>
                                );
                              })()}
                            </p>
                          </div>
                          <div className="kru-live-set__actions">
                            <Button icon={Play} onClick={() => setScreen({ kind: "modes", set })} disabled={set.questions.length === 0}>
                              {t.play}
                            </Button>
                            <Button variant="secondary" icon={Printer} onClick={() => setScreen({ kind: "print", set, from: "list" })} disabled={set.questions.length === 0} aria-label={`${t.print} ${set.title}`}>
                              {t.print}
                            </Button>
                            <Button variant="secondary" icon={Share2} onClick={() => setSharing(set)} aria-label={`${t.share} ${set.title}`}>
                              {set.shareCode ? `${t.share} ✓` : t.share}
                            </Button>
                            <Button variant="secondary" icon={Pencil} onClick={() => setScreen({ kind: "edit", draft: draftFromSet(set) })}>
                              {t.edit}
                            </Button>
                            {confirmDelete === set.id ? (
                              <span className="kru-live-confirm">
                                {t.deleteAsk}
                                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(null)}>{t.keep}</Button>
                                <Button variant="secondary" size="sm" icon={Trash2} onClick={() => remove(set.id)} loading={busyId === set.id}>{t.remove}</Button>
                              </span>
                            ) : (
                              <button type="button" className="kru-live-icon kru-live-icon--danger" onClick={() => setConfirmDelete(set.id)} aria-label={t.deleteSet(set.title)}>
                                <Trash2 size={18} />
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {sets.length > SETS_PREVIEW && (
                    <button type="button" className="kru-live-more" aria-expanded={showAllSets} onClick={() => setShowAllSets((open) => !open)}>
                      {showAllSets ? t.showFewerSets(SETS_PREVIEW) : t.showAllSets(sets.length)}
                      {showAllSets ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
                    </button>
                  )}

                  <details className="kru-live-howto">
                    <summary>{t.howTo}</summary>
                    <ol>
                      {t.howToSteps.map((step) => <li key={step}>{step}</li>)}
                    </ol>
                  </details>
                </>
              )}
            </div>

            <div role="tabpanel" id="live-panel-homework" aria-labelledby="live-tab-homework" className="kru-live-panel" hidden={hubTab !== "homework"}>
              {status === "ready" && <MyHomework supabase={supabase} lang={lang} refreshKey={homeworkKey} showEmpty onCount={setHomeworkCount} />}
            </div>

            <div role="tabpanel" id="live-panel-tools" aria-labelledby="live-tab-tools" className="kru-live-panel" hidden={hubTab !== "tools"}>
              <section className="kru-live-tools" aria-labelledby="live-tools-title">
                <h2 id="live-tools-title">{t.toolsTitle}</h2>
                <p className="kru-live-hint">{t.toolsIntro}</p>
                <ul className="kru-live-modes__grid">
                  {TOOLS.map((tool) => (
                    <li key={tool}>
                      <button type="button" className="kru-live-mode" data-tool="true" onClick={() => setScreen({ kind: "tool", tool })}>
                        <span className="kru-live-mode__icon" aria-hidden="true">{TOOL_ICON[tool]}</span>
                        <span className="kru-live-mode__name">{tool === "picker" ? t.toolPicker : t.toolTeams}</span>
                        <span className="kru-live-mode__desc">{tool === "picker" ? t.toolPickerDesc : t.toolTeamsDesc}</span>
                        <span className="kru-live-mode__tag">{t.toolTag}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </section>
        )}
      </main>
      {sharing && (
        <SharePanel
          supabase={supabase}
          set={sharing}
          lang={lang}
          onChange={(code) => {
            setSets((current) => current.map((set) => (set.id === sharing.id ? { ...set, shareCode: code } : set)));
            setSharing({ ...sharing, shareCode: code });
          }}
          entry={library.get(sharing.id) ?? null}
          onLibraryChange={(entry, subject, grade) => {
            setLibrary((current) => {
              const next = new Map(current);
              if (entry) next.set(sharing.id, entry);
              else next.delete(sharing.id);
              return next;
            });
            if (subject && grade) {
              setSets((current) => current.map((set) => (set.id === sharing.id ? { ...set, subject, grade } : set)));
              setSharing({ ...sharing, subject, grade });
            }
          }}
          onClose={() => { setSharing(null); setHomeworkKey((key) => key + 1); }}
        />
      )}
    </div>
  );
}
