import { cache } from "react";
import { createAnonClient } from "@/lib/supabase/anon";
import { createClient } from "@/lib/supabase/server";
import { withTimeout } from "@/lib/asyncTimeout";
import { getLibrarySet, listLibrary, type LibraryCard, type LibraryQuery, type LibrarySet } from "@/lib/liveQuizLibrary";

export type LibraryLoad<T> = { state: "ok"; value: T } | { state: "missing" } | { state: "failed" };

export async function loadLibraryList(query: LibraryQuery): Promise<LibraryLoad<{ cards: LibraryCard[]; total: number }>> {
  const client = createAnonClient();
  if (!client) return { state: "failed" };
  const result = await withTimeout(listLibrary(client, query), "library list");
  if (!result.ok) return { state: "failed" };
  if (!result.value.ok) return result.value.code === "missing" ? { state: "missing" } : { state: "failed" };
  return { state: "ok", value: result.value.value };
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
