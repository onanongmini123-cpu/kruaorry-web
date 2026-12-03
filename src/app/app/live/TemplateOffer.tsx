"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpenCheck, Copy, Plus } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui";
import { isShareCode, type LiveQuestion } from "@/lib/liveQuiz";
import { fetchSharedLiveQuizSet, type SharedSet } from "@/lib/liveQuizData";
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
  onCopy: (title: string, questions: LiveQuestion[]) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const code = params.get("copy");
  const [shared, setShared] = useState<{ code: string; set: SharedSet | null } | null>(null);

  useEffect(() => {
    if (!isShareCode(code)) return;
    let active = true;
    fetchSharedLiveQuizSet(supabase, code).then((result) => {
      if (active) setShared({ code, set: result.ok ? result.value : null });
    });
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
  return (
    <section className="kru-live-template" aria-label={t.copyTitle(set.title)}>
      <Copy size={24} aria-hidden="true" />
      <div className="kru-live-template__text">
        <b>{t.copyTitle(set.title)}</b>
        <p>{t.sharedCount(set.questions.length)} · {t.copyToMineHint}</p>
      </div>
      <div className="kru-live-template__actions">
        <Button icon={Plus} onClick={() => onCopy(set.title, set.questions)} loading={busyId === "copy"} disabled={disabled || (busyId !== null && busyId !== "copy")}>
          {t.copyAdd}
        </Button>
        <Button variant="ghost" onClick={() => router.replace("/app/live")}>{t.templateLater}</Button>
      </div>
    </section>
  );
}
