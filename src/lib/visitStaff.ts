import { createClient } from "@/lib/supabase/server";
import { withTimeout } from "@/lib/asyncTimeout";
import { isPermanentAuthUser } from "@/lib/authIdentity";

const TIMEOUT_MS = 3000;

type CookieRequest = { cookies: { getAll(): Array<{ name: string }> } };

// Admins and the owner are not counted. Only a request that carries a Supabase session
// cookie is looked up; if that lookup fails the visit is not counted (staff never slip in).
export async function isStaffOrUnknown(request: CookieRequest): Promise<boolean> {
  const signedIn = request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name));
  if (!signedIn) return false;
  const supabase = await createClient();
  const auth = await withTimeout(supabase.auth.getUser(), "visit auth", TIMEOUT_MS);
  if (!auth.ok || auth.value.error) return true;
  const user = auth.value.data.user;
  if (!isPermanentAuthUser(user)) return false;
  const profile = await withTimeout(Promise.resolve(supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()), "visit role", TIMEOUT_MS);
  if (!profile.ok || profile.value.error) return true;
  const role = (profile.value.data as { role?: unknown } | null)?.role;
  // A missing or unfamiliar role is not safe to count as a regular member.
  return role !== "member";
}
