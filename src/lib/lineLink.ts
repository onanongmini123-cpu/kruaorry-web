import { LINE_OA_URL } from "@/lib/config";
import { normalizeLineOaId } from "@/lib/lineSlipLink";

/** 087: link a member's LINE to their account with a one-time KL- code, for account reminders. */
export type LineLinkState = { linked: true } | { linked: false; code: string; expiresAt: string };

export const LINE_LINK_CODE_RE = /^KL-[A-HJ-NP-Z2-9]{8}$/;

export function parseLineLink(raw: unknown): LineLinkState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.linked === true) return { linked: true };
  if (r.linked === false && typeof r.code === "string" && LINE_LINK_CODE_RE.test(r.code) && typeof r.expires_at === "string") {
    return { linked: false, code: r.code, expiresAt: r.expires_at };
  }
  return null;
}

export function lineLinkMessage(code: string, lang: "th" | "en"): string {
  return lang === "en" ? `Link my KruAorry account ${code}` : `เชื่อมบัญชี KruAorry ${code}`;
}

/** LINE chat with the code already typed when the OA ID is known; otherwise the plain add-friend link. */
export function lineLinkSendHref(oaId: unknown, code: string, lang: "th" | "en"): { href: string; copyFirst: boolean } {
  const id = normalizeLineOaId(oaId);
  if (!id) return { href: LINE_OA_URL, copyFirst: true };
  return { href: `https://line.me/R/oaMessage/${id}/?${encodeURIComponent(lineLinkMessage(code, lang))}`, copyFirst: false };
}

export const LINE_ADD_FRIEND_URL = LINE_OA_URL;
