import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { withTimeout } from "@/lib/asyncTimeout";
import { parseEmailPrefToken } from "@/lib/emailPrefs";

export const dynamic = "force-dynamic";

// One-click unsubscribe for the List-Unsubscribe header of lifecycle emails (RFC 8058): the mail app POSTs here.
// Only POST changes anything. A link scanner or a person opening this URL (GET) is sent to the confirm page
// instead, so a scan never unsubscribes anyone. The anon key is enough: email_pref_set needs the secret token.
export async function POST(request: NextRequest) {
  const token = parseEmailPrefToken(request.nextUrl.searchParams.get("token"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token) return NextResponse.json({ ok: false }, { status: 400, headers: { "cache-control": "no-store" } });
  if (!url || !key) return NextResponse.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  try {
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const result = await withTimeout(Promise.resolve(supabase.rpc("email_pref_set", { p_token: token, p_opt_out: true })), "unsubscribe", 4000);
    if (!result.ok || result.value.error) return NextResponse.json({ ok: false }, { status: 502, headers: { "cache-control": "no-store" } });
    // Same answer for an unknown token: nothing to learn about which tokens exist.
    return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}

export function GET(request: NextRequest) {
  const token = parseEmailPrefToken(request.nextUrl.searchParams.get("token"));
  const target = new URL("/email-preferences", request.nextUrl.origin);
  if (token) target.searchParams.set("token", token);
  return NextResponse.redirect(target, 307);
}
