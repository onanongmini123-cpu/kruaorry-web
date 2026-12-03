import { cache } from "react";
import { createAnonClient } from "@/lib/supabase/anon";
import { withTimeout } from "@/lib/asyncTimeout";
import { isShareCode } from "@/lib/liveQuiz";
import { fetchSharedLiveQuizSet, type SharedSet } from "@/lib/liveQuizData";

/** The shared set for a link code (null for unknown, switched-off or malformed links). */
export const loadSharedSet = cache(async (code: string): Promise<SharedSet | null> => {
  if (!isShareCode(code)) return null;
  const client = createAnonClient();
  if (!client) return null;
  const result = await withTimeout(fetchSharedLiveQuizSet(client, code), "shared live quiz set");
  if (!result.ok || !result.value.ok) return null;
  return result.value.value;
});
