import type { PublicAuthState } from "@/lib/publicAuthState";
import type { TeacherTrialStatus } from "@/lib/data";

export type TrialInviteAudience = "guest" | "eligible" | "unconfirmed" | "hidden";

/** Never claim that a trial is available until the member's status is known. */
export function trialInviteAudience(auth: PublicAuthState, status: TeacherTrialStatus | null): TrialInviteAudience {
  if (auth === "guest") return "guest";
  if (auth !== "member") return "hidden";
  if (status === "eligible" || status === "unconfirmed") return status;
  return "hidden";
}

export function trialInviteHref(audience: TrialInviteAudience, lang: "th" | "en"): string | null {
  if (audience === "hidden") return null;
  const prefix = lang === "en" ? "/en" : "";
  const membership = `${prefix}/membership?plan=teacher`;
  return audience === "guest"
    ? `${prefix}/login?mode=signup&next=${encodeURIComponent("/membership?plan=teacher")}`
    : membership;
}
