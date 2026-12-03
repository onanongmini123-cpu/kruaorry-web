import type { Metadata } from "next";
import { AdminLibraryPanel } from "./AdminLibraryPanel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "เกมจากเพื่อนครู · หลังบ้าน" };

// The /admin layout already lets only admins and the owner in; every action is checked again by the database.
export default function AdminLibraryPage() {
  return <AdminLibraryPanel />;
}
