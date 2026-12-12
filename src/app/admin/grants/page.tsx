import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isPermanentAuthUser } from "@/lib/authIdentity";
import { GrantsPanel } from "./GrantsPanel";

export const dynamic = "force-dynamic";

/** ให้สิทธิ์ Teacher Pro เป็นกลุ่ม (owner only): checked on the server first; every RPC checks is_owner() again in the database. */
export default async function AdminGrantsPage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !isPermanentAuthUser(user)) redirect("/login?next=%2Fadmin%2Fgrants");
  const { data: profile, error: roleError } = await supabase.from("profiles")
    .select("role").eq("id", user.id).maybeSingle();
  if (roleError || profile?.role !== "owner") redirect("/admin");
  return <GrantsPanel />;
}
