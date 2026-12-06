import { MemberArea } from "@/app/app/MemberArea";

export const dynamic = "force-dynamic";

/**
 * พื้นที่สมาชิก in English (ครูเลือก 6 ธ.ค.: แปลหน้าเดิม หน้าตาเหมือนเดิม): the same member area as /app,
 * with English words. Signed-in only (the proxy sends a guest to /en/login).
 */
export default function EnglishMemberAreaPage() {
  return <MemberArea lang="en" />;
}
