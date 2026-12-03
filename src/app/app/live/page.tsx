"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Play, Plus, Sparkles, Trash2, Zap } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { LiveLangToggle } from "@/components/LiveLangToggle";
import { Button } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { fetchEntitlementsResult } from "@/lib/data";
import { entitlementLimit } from "@/lib/entitlement";
import { FALLBACK_MAX_PLAYERS, LIVE_QUIZ_FEATURE_ID, SAMPLE_SETS, type LiveQuizSet } from "@/lib/liveQuiz";
import { deleteLiveQuizSet, listLiveQuizSets, saveLiveQuizSet } from "@/lib/liveQuizData";
import { liveText } from "@/lib/liveQuizText";
import { useLiveLang } from "@/lib/useLiveLang";
import { LiveQuizEditor, draftFromSet, type LiveQuizDraft } from "./LiveQuizEditor";
import { LiveQuizHost } from "./LiveQuizHost";
import "./live.css";

export const dynamic = "force-dynamic";

type Screen =
  | { kind: "list" }
  | { kind: "edit"; draft: LiveQuizDraft }
  | { kind: "game"; set: LiveQuizSet; round: number };

export default function LiveQuizPage() {
  const supabase = useMemo(() => createClient(), []);
  const [lang, setLang] = useLiveLang();
  const t = liveText(lang);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [sets, setSets] = useState<LiveQuizSet[]>([]);
  const [maxPlayers, setMaxPlayers] = useState<number>(FALLBACK_MAX_PLAYERS);
  const [screen, setScreen] = useState<Screen>({ kind: "list" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "2-digit" }),
    [lang],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([listLiveQuizSets(supabase), fetchEntitlementsResult(supabase)]).then(([list, entitlements]) => {
      if (!active) return;
      const limit = entitlementLimit(entitlements.entitlements, LIVE_QUIZ_FEATURE_ID);
      if (limit !== null) setMaxPlayers(limit);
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
      setNotice(result.code === "limit" ? t.setLimit : t.saveError);
      return;
    }
    setSets((current) => [result.value, ...current]);
  };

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

  if (screen.kind === "game") {
    return (
      <main className="kru-live kru-live--game" lang={lang}>
        <LiveQuizHost
          key={screen.round}
          supabase={supabase}
          set={screen.set}
          lang={lang}
          onLangChange={setLang}
          onExit={() => setScreen({ kind: "list" })}
          onPlayAgain={() => setScreen({ kind: "game", set: screen.set, round: screen.round + 1 })}
        />
      </main>
    );
  }

  return (
    <div lang={lang}>
      <header className="kru-live-top">
        <div className="kru-live-top__inner">
          <Link href="/" className="kru-live-top__brand"><Mascot size={34} decorative /> KruAorry</Link>
          <div className="kru-live-top__right">
            <LiveLangToggle lang={lang} onChange={setLang} />
            <Link href="/" className="kru-live-top__home">{t.home}</Link>
          </div>
        </div>
      </header>
      <main className="kru-live">
        {screen.kind === "edit" ? (
          <LiveQuizEditor
            supabase={supabase}
            lang={lang}
            initial={screen.draft}
            onCancel={() => setScreen({ kind: "list" })}
            onSaved={(saved) => {
              setSets((current) => [saved, ...current.filter((set) => set.id !== saved.id)]);
              setScreen({ kind: "list" });
            }}
          />
        ) : (
          <section className="kru-live-home" aria-labelledby="live-home-title">
            <div className="kru-live-hero">
              <span className="kru-live-hero__icon" aria-hidden="true"><Zap size={26} /></span>
              <div>
                <h1 id="live-home-title">{t.title}</h1>
                <p>{t.intro} <b>kruaorry.com/play</b></p>
                <p className="kru-live-hint">
                  <b>{t.capacity(maxPlayers)}</b>
                  {maxPlayers <= FALLBACK_MAX_PLAYERS && <> · <Link href="/membership">{t.upsell}</Link></>}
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
                <div className="kru-live-home__actions">
                  <Button icon={Plus} onClick={() => setScreen({ kind: "edit", draft: draftFromSet(null) })}>{t.newSet}</Button>
                  {sets.length === 0 && (
                    <Button variant="secondary" icon={Sparkles} onClick={addSample} loading={busyId === "sample"}>{t.trySample}</Button>
                  )}
                </div>

                {sets.length === 0 ? (
                  <p className="kru-live-empty">{t.empty}</p>
                ) : (
                  <ul className="kru-live-sets">
                    {sets.map((set) => (
                      <li key={set.id} className="kru-live-set">
                        <div className="kru-live-set__info">
                          <h2>{set.title}</h2>
                          <p>{t.setMeta(set.questions.length, dateFormat.format(new Date(set.updatedAt)))}</p>
                        </div>
                        <div className="kru-live-set__actions">
                          <Button icon={Play} onClick={() => setScreen({ kind: "game", set, round: 0 })} disabled={set.questions.length === 0}>
                            {t.start}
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

                <details className="kru-live-howto">
                  <summary>{t.howTo}</summary>
                  <ol>
                    {t.howToSteps.map((step) => <li key={step}>{step}</li>)}
                  </ol>
                </details>
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
