"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { BookOpenCheck, Plus } from "lucide-react";
import { Button } from "@/components/ui";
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
