/*
 * Teacher Pro limits for the whiteboard (ข้อ 7 ของงานไวท์บอร์ด). OFF in รอบ 1: every signed-in
 * member, free accounts included, gets everything. ครูอรรี่ turns it on later (roughly 16 ม.ค. 2570)
 * by changing WHITEBOARD_GATING to true. The plan is read in the browser from the member's own
 * entitlements; it only decides what is shown (the board has no secret content).
 */

export const WHITEBOARD_GATING = false;

/** Pages a free account may have when gating is on. */
export const FREE_PAGE_LIMIT = 3;

/** Templates a free account may insert when gating is on: 4 per tab (คณิต · วิทย์ · ภาษา). */
export const FREE_TEMPLATES: readonly (readonly string[])[] = [
  ["place", "nl", "clock", "box"],
  ["cycle", "table", "venn", "kwl"],
  ["wbox", "th4b", "en4b", "kwl"],
];

/** Plans that count as Teacher Pro for the whiteboard (same as library worksheets). */
export const WHITEBOARD_PRO_PLANS: readonly string[] = ["teacher", "founder"];

export interface WhiteboardLimits {
  /** Max pages, or null for no limit. */
  maxPages: number | null;
  canUseTemplate: (tab: number, id: string) => boolean;
  /** The small "kruaorry.com" mark on saved pictures and prints. */
  exportLogo: boolean;
}

/** What this member may do. With gating off, everything is open (the logo still shows, as in รอบ 1). */
export function whiteboardLimits(gating: boolean, isPro: boolean): WhiteboardLimits {
  if (!gating) return { maxPages: null, canUseTemplate: () => true, exportLogo: true };
  if (isPro) return { maxPages: null, canUseTemplate: () => true, exportLogo: false };
  return {
    maxPages: FREE_PAGE_LIMIT,
    canUseTemplate: (tab, id) => (FREE_TEMPLATES[tab] ?? []).includes(id),
    exportLogo: true,
  };
}

/** True when the member's plan (from get_my_entitlements) is Teacher Pro. */
export function isWhiteboardPro(planId: string | null | undefined): boolean {
  return typeof planId === "string" && WHITEBOARD_PRO_PLANS.includes(planId);
}

/** True when one more page may be added. */
export function canAddPage(pageCount: number, limits: WhiteboardLimits): boolean {
  return limits.maxPages === null || pageCount < limits.maxPages;
}

/**
 * The test mode /whiteboard?wbdemo=1 (opens the board without signing in, for checking a
 * Preview). Only when the build allows it (NEXT_PUBLIC_WB_DEMO is "1" everywhere except the
 * production build) and never on kruaorry.com itself, so it cannot work on the real site.
 */
export function whiteboardDemoAllowed(search: string, hostname: string, buildFlag: string | undefined): boolean {
  if (buildFlag !== "1") return false;
  if (/(^|\.)kruaorry\.com$/i.test(hostname)) return false;
  return new URLSearchParams(search).get("wbdemo") === "1";
}
