import { MemberArea } from "./MemberArea";

export const dynamic = "force-dynamic";

/** พื้นที่สมาชิก (Thai). The English page (/en/app) is the same member area in English. */
export default function TeacherAppPage() {
  return <MemberArea lang="th" />;
}
