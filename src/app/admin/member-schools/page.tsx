import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isPermanentAuthUser } from "@/lib/authIdentity";
import { MemberSchoolsPanel } from "./MemberSchoolsPanel";

export const dynamic = "force-dynamic";

/**
 * โรงเรียนของสมาชิก (owner only). The role is checked here on the server before anything renders,
 * and the 091 RPC `owner_member_schools` checks `is_owner()` again in the database.
 */
export default async function MemberSchoolsPage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !isPermanentAuthUser(user)) redirect("/login?next=%2Fadmin%2Fmember-schools");
  const { data: profile, error: roleError } = await supabase.from("profiles")
    .select("role").eq("id", user.id).maybeSingle();
  if (roleError || profile?.role !== "owner") redirect("/admin");
  return <MemberSchoolsPanel />;
}
