"use client";

import { SCORING_STORAGE_KEY, isScoringMode } from "@/lib/liveQuiz";
import { createPersistedChoice } from "@/lib/usePersistedChoice";

/** The teacher's scoring choice for the live quiz, remembered per browser. */
export const useLiveScoring = createPersistedChoice(SCORING_STORAGE_KEY, isScoringMode, "speed");
