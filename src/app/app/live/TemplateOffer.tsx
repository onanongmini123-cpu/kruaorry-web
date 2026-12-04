"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpenCheck, Copy, Plus } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import { isShareCode, type LiveQuizSet } from "@/lib/liveQuiz";
import { fetchSharedLiveQuizSet } from "@/lib/liveQuizData";
import { getLibrarySet } from "@/lib/liveQuizLibrary";
import type { LiveText } from "@/lib/liveQuizText";
import { teachingSetBySlug, type TeachingQuestionSet } from "@/lib/teachingSets";

/** Shown when a teacher arrives from a ready-to-teach page (/app/live?template=<slug>). */
export function TemplateOffer({
  t,
  busyId,
  disabled,
  onAdd,
}: {
  t: LiveText;
  busyId: string | null;
  disabled: boolean;
  onAdd: (questionSet: TeachingQuestionSet, busyKey: string) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const slug = params.get("template");
  const set = slug ? teachingSetBySlug(slug) : null;
  if (!set) return null;
  return (
    <section className="kru-live-template" aria-label={t.templateTitle(set.shortTitle)}>
      <BookOpenCheck size={24} aria-hidden="true" />
      <div className="kru-live-template__text">
        <b>{t.templateTitle(set.shortTitle)}</b>
        <p>{t.templateHint}</p>
      </div>
      <div className="kru-live-template__actions">
        {set.questionSets.map((questionSet) => {
          const key = `template-${questionSet.id}`;
          return (
            <Button key={key} icon={Plus} onClick={() => onAdd(questionSet, key)} loading={busyId === key} disabled={disabled || (busyId !== null && busyId !== key)}>
              {t.templateAdd(questionSet.label)}
            </Button>
          );
        })}
        <Button variant="ghost" onClick={() => router.replace("/app/live")}>{t.templateLater}</Button>
      </div>
    </section>
  );
}

/**
 * A live game from a "เกมจากเพื่อนครู" set without copying it (/app/live?live=<code>, migration
 * 074): loads the published set and hands it to the page, which opens the room.
 */
export function LibraryLiveStarter({
  t,
  supabase,
  onStart,
}: {
  t: LiveText;
  supabase: SupabaseClient;
  onStart: (set: LiveQuizSet, code: string) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const code = params.get("live");
  const [missing, setMissing] = useState<string | null>(null);
  const started = useRef<string | null>(null);

  useEffect(() => {
    if (!isShareCode(code) || started.current === code) return;
    started.current = code;
    let active = true;
    void getLibrarySet(supabase, code).then((result) => {
      if (!active) return;
      const set = result.ok ? result.value : null;
      if (!set) {
        setMissing(code);
        return;
      }
      onStart({ id: `library-${code}`, title: set.title, questions: set.questions, updatedAt: "" }, code);
    });
    return () => { active = false; };
  }, [code, supabase, onStart]);

  if (!isShareCode(code) || missing !== code) return null;
  return (
    <section className="kru-live-template" aria-live="polite">
      <Copy size={24} aria-hidden="true" />
      <div className="kru-live-template__text"><p>{t.sharedMissing}</p></div>
      <div className="kru-live-template__actions">
        <Button variant="ghost" onClick={() => router.replace("/app/live")}>{t.close}</Button>
      </div>
    </section>
  );
}

/** Shown when a teacher arrives from a shared set's "copy to edit" (/app/live?copy=<code>). */
export function CopyOffer({
  t,
  supabase,
  busyId,
  disabled,
  onCopy,
}: {
  t: LiveText;
  supabase: SupabaseClient;
  busyId: string | null;
  disabled: boolean;
  onCopy: (code: string) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const code = params.get("copy");
  const [shared, setShared] = useState<{ code: string; set: { title: string; count: number; canCopy: boolean | null } | null } | null>(null);

  useEffect(() => {
    if (!isShareCode(code)) return;
    let active = true;
    // A library set ("เกมจากเพื่อนครู") or a private share link: both use the same code format.
    (async () => {
      const library = await getLibrarySet(supabase, code);
      if (library.ok && library.value) {
        const set = library.value;
        if (active) setShared({ code, set: { title: set.title, count: set.questions.length, canCopy: set.canCopy } });
        return;
      }
      const result = await fetchSharedLiveQuizSet(supabase, code);
      const set = result.ok ? result.value : null;
      if (active) setShared({ code, set: set ? { title: set.title, count: set.questions.length, canCopy: null } : null });
    })();
    return () => { active = false; };
  }, [code, supabase]);

  if (!isShareCode(code) || !shared || shared.code !== code) return null;
  if (!shared.set) {
    return (
      <section className="kru-live-template" aria-live="polite">
        <Copy size={24} aria-hidden="true" />
        <div className="kru-live-template__text"><p>{t.sharedMissing}</p></div>
        <div className="kru-live-template__actions">
          <Button variant="ghost" onClick={() => router.replace("/app/live")}>{t.close}</Button>
        </div>
      </section>
    );
  }
  const set = shared.set;
  const upgrade = `/membership?returnTo=${encodeURIComponent(`/app/live?copy=${code}`)}`;
  return (
    <section className="kru-live-template" aria-label={t.copyTitle(set.title)}>
      <Copy size={24} aria-hidden="true" />
      <div className="kru-live-template__text">
        <b>{t.copyTitle(set.title)}</b>
        <p>{t.sharedCount(set.count)} · {set.canCopy === false ? t.copyNeedsPlan : t.copyToMineHint}</p>
      </div>
      <div className="kru-live-template__actions">
        {set.canCopy === false ? (
          <a className="kru-btn kru-btn--primary" href={upgrade}>{t.seePlans}</a>
        ) : (
          <Button icon={Plus} onClick={() => onCopy(code)} loading={busyId === "copy"} disabled={disabled || (busyId !== null && busyId !== "copy")}>
            {t.copyAdd}
          </Button>
        )}
        <Button variant="ghost" onClick={() => router.replace("/app/live")}>{t.templateLater}</Button>
      </div>
    </section>
  );
}
