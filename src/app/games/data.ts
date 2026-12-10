import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAnonClient } from "@/lib/supabase/anon";
import { createClient } from "@/lib/supabase/server";
import { withTimeout } from "@/lib/asyncTimeout";
import { getLibrarySet, libraryCovers, libraryPreviews, listLibrary, type LibraryCard, type LibraryPreview, type LibraryQuery, type LibrarySet } from "@/lib/liveQuizLibrary";
import { type WorksheetAccess } from "@/lib/libraryWorksheetAccess";
import { loadViewerWorksheetAccess } from "@/app/resources/data";

export type LibraryLoad<T> = { state: "ok"; value: T } | { state: "missing" } | { state: "failed" };

async function readLibraryList(query: LibraryQuery): Promise<LibraryLoad<{ cards: LibraryCard[]; total: number }>> {
  const client = createAnonClient();
  if (!client) return { state: "failed" };
  const result = await withTimeout(listLibrary(client, query), "library list");
  if (!result.ok) return { state: "failed" };
  if (!result.value.ok) return result.value.code === "missing" ? { state: "missing" } : { state: "failed" };
  const { cards, total } = result.value.value;
  // Card covers: the first question drawn as a small game screen. Without it the emoji cover stays.
  // 075: an uploaded cover picture wins over the drawn preview.
  const codes = cards.map((card) => card.code);
  const [previews, covers] = await Promise.all([
    withTimeout(libraryPreviews(client, codes), "library previews", 3000),
    withTimeout(libraryCovers(client, codes), "library covers", 3000),
  ]);
  const byCode = previews.ok ? previews.value : new Map<string, LibraryPreview>();
  const coverByCode = covers.ok ? covers.value : new Map<string, string>();
  return {
    state: "ok",
    value: {
      cards: cards.map((card) => ({ ...card, preview: byCode.get(card.code) ?? null, coverImg: coverByCode.get(card.code) ?? null })),
      total,
    },
  };
}

class LibraryListUnavailable extends Error {}

/**
 * The /games lists are the same for every visitor, so each filter combination is read once an hour
 * (play counts and new sets may lag by up to an hour). A failed read throws inside the cache so it
 * is never kept, and the page tries again on the next visit.
 */
const readLibraryListCached = unstable_cache(
  async (query: LibraryQuery) => {
    const result = await readLibraryList(query);
    if (result.state === "failed") throw new LibraryListUnavailable("library list unavailable");
    return result;
  },
  ["library-list-v1"],
  { revalidate: 3600, tags: ["library"] },
);

export async function loadLibraryList(query: LibraryQuery): Promise<LibraryLoad<{ cards: LibraryCard[]; total: number }>> {
  try {
    return await readLibraryListCached(query);
  } catch {
    return { state: "failed" };
  }
}

/** One library set as the current visitor sees it (liked / can copy depend on who is signed in). */
export const loadLibrarySet = cache(async (code: string): Promise<LibraryLoad<LibrarySet | null>> => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return { state: "failed" };
  const client = await createClient();
  const result = await withTimeout(getLibrarySet(client, code), "library set");
  if (!result.ok) return { state: "failed" };
  if (!result.value.ok) return result.value.code === "missing" ? { state: "missing" } : { state: "failed" };
  return { state: "ok", value: result.value.value };
});

/**
 * May this visitor open the worksheet of a set? Checked on the server for every worksheet page
 * (libraryWorksheetAccess.ts has the rule). A failed check never opens the worksheet: it is
 * "unknown" for a signed-in member (try again) and "guest" when no member could be read.
 * It is the same session read as the page's member state (resources/data.ts), so /games/<code>
 * asks for the sign-in, profile and plan once, not twice.
 */
export const loadWorksheetAccess = cache((): Promise<WorksheetAccess> => loadViewerWorksheetAccess());

/**
 * Every published "เกมจากเพื่อนครู" set for the sitemap: its code and when it was published, and
 * which of them are written in English (084). Codes only, no previews. Null when the list cannot be
 * read, so the sitemap simply leaves the sets out for that request.
 */
export async function loadLibrarySitemap(): Promise<{ sets: { code: string; publishedAt: string }[]; english: Set<string> } | null> {
  const client = createAnonClient();
  if (!client) return null;
  const all = async (lang: "en" | null) => {
    const cards: LibraryCard[] = [];
    // 60 per call (the list's own cap); stops at the total, at an empty page, or after 2,000 sets.
    for (let offset = 0; offset < 2000; offset += 60) {
      const result = await withTimeout(listLibrary(client, { sort: "new", limit: 60, offset, lang, strictLang: true }), "library sitemap");
      if (!result.ok || !result.value.ok) return null;
      cards.push(...result.value.value.cards);
      if (result.value.value.cards.length === 0 || cards.length >= result.value.value.total) break;
    }
    return cards;
  };
  const [sets, english] = await Promise.all([all(null), all("en")]);
  if (!sets) return null;
  return {
    sets: sets.map((card) => ({ code: card.code, publishedAt: card.publishedAt })),
    // Without the English list (a database before 084, or an error) no English pages are listed:
    // never the noindex English copies of Thai sets.
    english: new Set((english ?? []).map((card) => card.code)),
  };
}
