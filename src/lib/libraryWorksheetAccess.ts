/*
 * Who may open, print and save as PDF the worksheet (and answer key) of a "เกมจากเพื่อนครู" set
 * (/games/<code>/print, /en/games/<code>/print). ครูกำหนด 6 ธ.ค.:
 *   - Teacher Pro, Founder, and a Teacher Pro trial that has not ended (a trial is a `teacher`
 *     subscription with an end date; once it ends the member's plan is `free` again);
 *   - site staff (owner, admin) always;
 *   - NOT the older plans (Plus, Lifetime, Teacher Pro แพ็กเดิม `teacher_pro`), free members or guests.
 * Everyone can still see the questions and play the game on screen, as before.
 *
 * The plan comes from public.get_my_entitlements() (public.membership_plan_for_user: the latest
 * active subscription whose period has not ended), so an ended trial is already `free` here.
 */

export const WORKSHEET_PLAN_IDS: readonly string[] = ["teacher", "founder"];

export interface WorksheetViewer {
  authenticated: boolean;
  role: "member" | "admin" | "owner" | null;
  planId: string | null;
}

/** What the worksheet page shows: the worksheet, or the Teacher Pro notice for whom. */
export type WorksheetAccess =
  | "allowed"
  /** Not signed in: log in or see the plan. */
  | "guest"
  /** Signed in without one of the plans above (free, ended trial, older plan): see the plan. */
  | "member"
  /** The plan could not be checked just now: try again (never shown the worksheet). */
  | "unknown";

export function canOpenLibraryWorksheet(viewer: WorksheetViewer): boolean {
  if (!viewer.authenticated) return false;
  if (viewer.role === "admin" || viewer.role === "owner") return true;
  return viewer.planId !== null && WORKSHEET_PLAN_IDS.includes(viewer.planId);
}

export function worksheetAccessFor(viewer: WorksheetViewer): WorksheetAccess {
  if (!viewer.authenticated) return "guest";
  return canOpenLibraryWorksheet(viewer) ? "allowed" : "member";
}
