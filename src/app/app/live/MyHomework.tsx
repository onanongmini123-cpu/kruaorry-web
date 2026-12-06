"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Backpack } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { myHomework, type HomeworkSummary } from "@/lib/liveQuizHomework";
import { formatDue, homeworkText } from "@/lib/liveQuizHomeworkText";
import type { LiveLang } from "@/lib/liveQuizText";

/**
 * "การบ้านของฉัน" on the สร้างเกมเอง hub. Shown once the teacher has given homework; with
 * `showEmpty` (the hub's homework tab) an empty list says how to give one. `onCount` tells the
 * tab how many there are.
 */
export function MyHomework({
  supabase,
  lang,
  refreshKey,
  showEmpty = false,
  onCount,
}: {
  supabase: SupabaseClient;
  lang: LiveLang;
  refreshKey: number;
  showEmpty?: boolean;
  onCount?: (count: number) => void;
}) {
  const t = homeworkText(lang);
  const [items, setItems] = useState<HomeworkSummary[]>([]);

  useEffect(() => {
    let active = true;
    void myHomework(supabase).then((result) => {
      // Before 073 (or on an error) the hub simply has no homework list.
      if (!active) return;
      const next = result.ok ? result.value : [];
      setItems(next);
      onCount?.(next.length);
    });
    return () => { active = false; };
  }, [supabase, refreshKey, onCount]);

  if (items.length === 0) return showEmpty ? <p className="kru-live-empty">{t.noHomework}</p> : null;
  return (
    <section className="kru-live-hw" aria-labelledby="live-hw-title">
      <h2 id="live-hw-title"><Backpack size={20} aria-hidden="true" /> {t.myHomework}</h2>
      <ul className="kru-live-hw__list">
        {items.map((item) => (
          <li key={item.code} className="kru-live-hw__item">
            <div className="kru-live-hw__info">
              <b>{item.title}</b>
              <span>
                <em className={`kru-live-hw__badge${item.isOpen ? " is-open" : ""}`}>{item.isOpen ? t.open : t.closedBadge}</em>
                {" "}{t.studentsN(item.students, item.maxStudents)} · {t.dueShort(formatDue(item.dueAt, lang))} · {t.codeIs(item.code)}
              </span>
            </div>
            <Link className="kru-btn kru-btn--secondary kru-btn--sm" href={`/app/live/homework/${item.code}`}>
              <BarChart3 size={16} aria-hidden="true" /> {t.seeResults}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
