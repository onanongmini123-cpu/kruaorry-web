import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { withTimeout } from "@/lib/asyncTimeout";
import { bangkokDate, isLikelyBot, isVisitorId, newVisitorId, viewerDayKey, VISITOR_COOKIE } from "@/lib/siteVisit";
import { isStaffOrUnknown } from "@/lib/visitStaff";

/**
 * 088: count "this resource was opened/downloaded" for the owner's "ใช้บ่อย" list.
 * Runs AFTER the response is sent (next/server `after`), so opening a resource is never slower
 * and never fails because of counting. Stored: resource id + a daily HMAC key (same as 065);
 * never the IP, e-mail, user id or user agent. Bots, prefetches, admins and the owner are skipped.
 * Without the secret or service key (preview, local) nothing is recorded.
 */
export function scheduleResourceUse(resourceId: string): void {
  // Never let counting break the response (e.g. outside a request scope in tests).
  try { after(() => recordResourceUse(resourceId)); } catch { /* not counted */ }
}

async function recordResourceUse(resourceId: string): Promise<void> {
  try {
    const h = await headers();
    if (isLikelyBot(h.get("user-agent"))) return;
    if (/prefetch|prerender/i.test(`${h.get("sec-purpose") ?? ""} ${h.get("purpose") ?? ""}`)) return;
    const secret = process.env.VISIT_HASH_SECRET;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret || !url || !serviceKey) return;
    const jar = await cookies();
    if (await isStaffOrUnknown({ cookies: jar })) return;
    const existing = jar.get(VISITOR_COOKIE)?.value;
    // No visitor cookie yet: a one-off id still counts this open once.
    const visitorId = isVisitorId(existing) ? existing : newVisitorId();
    const key = viewerDayKey(secret, visitorId, bangkokDate());
    const service = createSupabaseClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    await withTimeout(Promise.resolve(service.rpc("record_resource_use", { p_resource_id: resourceId.toLowerCase(), p_viewer_day_key: key })), "resource use", 3000);
  } catch {
    // Counting is best effort.
  }
}
