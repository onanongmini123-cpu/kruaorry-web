export const TEACHER_PRO_DISPLAY_NAME = "Teacher Pro";
export const LEGACY_TEACHER_PRO_DISPLAY_NAME = "Teacher Pro (แพ็กเดิม)";

/**
 * `teacher` remains the canonical database and entitlement id. Only its
 * customer-facing name changes, so historical rows and RLS relationships do
 * not need a data migration.
 */
export function planDisplayName(planId: string, storedName?: string | null): string {
  if (planId === "teacher") return TEACHER_PRO_DISPLAY_NAME;
  // `teacher_pro` is a retired, non-saleable entitlement. It must remain
  // visibly distinct from the saleable `teacher` id now labelled Teacher Pro.
  if (planId === "teacher_pro") return LEGACY_TEACHER_PRO_DISPLAY_NAME;
  const normalized = storedName?.trim();
  if (normalized) return normalized;
  if (planId === "founder") return "Founder 100";
  if (planId === "plus") return "Plus";
  if (planId === "lifetime") return "Lifetime";
  if (planId === "free") return "Free";
  return planId;
}

const THAI_LETTERS = /[\u0E00-\u0E7F]/;

/**
 * The plan name on the English pages (เว็บ 2 ภาษา). The plans table keeps the Thai name ("ฟรี"
 * for free), so English pages use fixed English names for the known plans, and never show a
 * stored Thai name: a plan with one falls back to the name made from its id.
 */
export function planDisplayNameEn(planId: string, storedName?: string | null): string {
  if (planId === "free") return "Free";
  if (planId === "teacher_pro") return "Teacher Pro (old plan)";
  const name = planDisplayName(planId, storedName);
  if (!THAI_LETTERS.test(name)) return name;
  const fromId = planDisplayName(planId);
  return THAI_LETTERS.test(fromId) ? planId : fromId;
}

export function planDisplayNames(planIds: readonly string[], storedNames: readonly string[]): string[] {
  // resource_catalog can omit names for hidden legacy plans while still
  // returning every required id. Only pair by index when both arrays have the
  // same shape; otherwise derive conservative labels from ids so a hidden plan
  // cannot shift "Teacher" onto the wrong entitlement.
  const aligned = planIds.length === storedNames.length;
  return [...new Set(planIds.map((planId, index) => (
    planDisplayName(planId, aligned ? storedNames[index] : null)
  )))];
}

/**
 * Short audience for a Pro resource, shown to visitors and members. The full
 * list of plan names (including Founder 100 and the retired Plus / Lifetime /
 * legacy Teacher Pro) is only for the admin console.
 *   - any Teacher-family plan (with or without Founder 100) -> "Teacher Pro"
 *   - Founder 100 only                                      -> "Founder 100"
 */
export function planAudienceLabel(planNames: readonly string[]): string | null {
  const names = planNames.map((name) => name.trim()).filter(Boolean);
  if (names.length === 0) return null;
  const founder = names.some((name) => /founder/i.test(name));
  const teacherFamily = names.some((name) => !/founder/i.test(name));
  if (founder && !teacherFamily) return "Founder 100";
  return TEACHER_PRO_DISPLAY_NAME;
}
