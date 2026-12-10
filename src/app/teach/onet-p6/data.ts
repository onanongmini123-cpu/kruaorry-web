import { unstable_cache } from "next/cache";
import { createAnonClient } from "@/lib/supabase/anon";
import { withTimeout } from "@/lib/asyncTimeout";
import { listLibrary, type LibraryCard } from "@/lib/liveQuizLibrary";
import { isOnetP6Set } from "@/lib/onetP6";

/*
 * The O-NET ป.6 sets of "เกมจากเพื่อนครู", read on the server with the anonymous client through the
 * same public list visitors see (live_quiz_library_list: published, not hidden). The search also
 * matches question text, so only sets with "O-NET" in the title and grade ป.6 are kept.
 * Cached for an hour; a failed read is not kept (the next request tries again).
 */
async function readOnetSets(): Promise<LibraryCard[]> {
  const client = createAnonClient();
  if (!client) throw new Error("library unavailable: no Supabase configuration");
  const outcome = await withTimeout(listLibrary(client, { query: "O-NET", grade: "p6", sort: "new", limit: 100, lang: "th" }), "onet p6 sets");
  if (!outcome.ok || !outcome.value.ok) throw new Error("library unavailable");
  return outcome.value.value.cards.filter(isOnetP6Set);
}

const cachedOnetSets = unstable_cache(readOnetSets, ["onet-p6-sets-v1"], { revalidate: 3600 });

/** The sets, or null when the library cannot be read right now (the page then says so). */
export async function loadOnetP6Sets(): Promise<LibraryCard[] | null> {
  try {
    return await cachedOnetSets();
  } catch {
    return null;
  }
}
