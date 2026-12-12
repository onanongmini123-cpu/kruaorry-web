import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isPermanentAuthUser } from "@/lib/authIdentity";
import { EmailsPanel } from "./EmailsPanel";

export const dynamic = "force-dynamic";

/** อีเมลอัตโนมัติ (owner only): checked on the server first; every RPC checks is_owner() again in the database. */
export default async function AdminEmailsPage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !isPermanentAuthUser(user)) redirect("/login?next=%2Fadmin%2Femails");
  const { data: profile, error: roleError } = await supabase.from("profiles")
    .select("role").eq("id", user.id).maybeSingle();
  if (roleError || profile?.role !== "owner") redirect("/admin");
  return <EmailsPanel />;
}
