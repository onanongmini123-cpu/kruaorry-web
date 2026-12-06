"use client";

import type { LiveQuestion } from "@/lib/liveQuiz";
import { getLibrarySet, listLibrary, type LibraryGrade, type LibrarySubject } from "@/lib/liveQuizLibrary";
import { pickBorrowed } from "@/lib/starLadder";
import { createClient } from "@/lib/supabase/client";

/**
 * บันไดดาว spare questions for a library set: questions from up to three other published sets of
 * the same subject and grade (sets whose title starts the same way first). Never throws; an empty
 * list means "no spares" and the game says so. Gives up after `timeoutMs`.
 */
export async function borrowSpares(
  source: { code: string; title: string; subject: LibrarySubject; grade: LibraryGrade },
  limit = 12,
  timeoutMs = 6000,
): Promise<LiveQuestion[]> {
  const work = (async () => {
    const supabase = createClient();
    const listed = await listLibrary(supabase, { subject: source.subject, grade: source.grade, sort: "popular", limit: 24 });
    if (!listed.ok) return [];
    const prefix = (title: string) => title.split(/[:：]/)[0].trim();
    const own = prefix(source.title);
    const others = listed.value.cards
      .filter((card) => card.code !== source.code)
      .sort((a, b) => Number(prefix(b.title) === own) - Number(prefix(a.title) === own))
      .slice(0, 3);
    const sets = await Promise.all(others.map(async (card) => {
      const loaded = await getLibrarySet(supabase, card.code);
      return loaded.ok && loaded.value ? { title: loaded.value.title, questions: loaded.value.questions } : null;
    }));
    return pickBorrowed(source.title, sets.filter((set): set is { title: string; questions: LiveQuestion[] } => set !== null), limit);
  })();
  const timeout = new Promise<LiveQuestion[]>((resolve) => setTimeout(() => resolve([]), timeoutMs));
  try {
    return await Promise.race([work, timeout]);
  } catch {
    return [];
  }
}
