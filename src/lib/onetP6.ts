import type { LibraryCard, LibrarySubject } from "@/lib/liveQuizLibrary";
import type { FaqEntry } from "@/lib/resourceSeo";

/*
 * /teach/onet-p6 "ติว O-NET ป.6" (ครูอรรี่สั่ง 10 ธ.ค. 2569). Every date and link the page shows
 * lives here, so next year only this file changes. Dates are from the สทศ. (NIETS) announcement for
 * ปีการศึกษา 2569; the page tells teachers to check the latest at niets.or.th.
 */
export const ONET_P6 = {
  academicYear: "2569",
  /** Exam day (Thai date, Asia/Bangkok). */
  examDate: "2027-01-30",
  examDateLabel: "เสาร์ 30 ม.ค. 2570",
  examFormat: "กระดาษ-ดินสอ",
  schedule: [
    { time: "09.00–10.00 น.", subject: "คณิตศาสตร์" },
    { time: "10.30–12.00 น.", subject: "ภาษาไทย" },
    { time: "13.30–14.30 น.", subject: "วิทยาศาสตร์" },
    { time: "15.00–16.00 น.", subject: "ภาษาอังกฤษ" },
  ],
  seatAnnouncementLabel: "8 ม.ค. 2570",
  resultsLabel: "11 มี.ค. 2570",
  sourceUrl: "https://www.niets.or.th",
} as const;

/**
 * The printable 30-day study plan, uploaded by ครูอรรี่ as a resource for signed-in members (free
 * account). Empty = not uploaded: the page hides that section (and its FAQ) and uses the temporary copy.
 */
export const ONET_P6_PLAN_SLUG = "onet-p6-30-day-plan";

/** What the plan file holds, shown in the plan section and its FAQ answer. */
export const ONET_P6_PLAN_SUMMARY = "แยกรายวิชา วิชาละ 1 หน้า ทุกช่องมีรหัสเกมติว + ตารางจดคะแนนห้อง";

/**
 * Title, description and H1. While the 30-day plan is not uploaded (ONET_P6_PLAN_SLUG empty) they
 * leave the plan out (ครูอรรี่ 10 ธ.ค. 2569: ปรับชั่วคราว); with a slug they are the wording asked for.
 */
export function onetP6Copy(planAvailable: boolean): { title: string; description: string; h1: string } {
  return planAvailable
    ? {
        title: "ติว O-NET ป.6 ฟรี เกมติว 4 วิชา + ตารางติว 30 วัน | KruAorry",
        description: "ติว O-NET ป.6 ปีการศึกษา 2569 (สอบ 30 ม.ค. 2570) เกมติวฟรีคณิต ไทย วิทย์ อังกฤษ เล่นบนจอหรือมือถือนักเรียน พร้อมตารางติว 30 วันก่อนสอบแบบพิมพ์ได้",
        h1: "ติว O-NET ป.6 — เกมติวฟรี 4 วิชา + ตารางติว 30 วันก่อนสอบ",
      }
    : {
        title: "ติว O-NET ป.6 ฟรี เกมติว 4 วิชา + วันสอบ 2570 | KruAorry",
        description: "ติว O-NET ป.6 ปีการศึกษา 2569 (สอบ 30 ม.ค. 2570) เกมติวฟรีคณิต ไทย วิทย์ อังกฤษ เล่นบนจอหรือมือถือนักเรียน พร้อมตารางเวลาสอบและวันประกาศผล",
        h1: "ติว O-NET ป.6 — เกมติวฟรี 4 วิชา + วันสอบ O-NET ป.6",
      };
}

/** Resource pages (not games) the "อยากได้มากกว่านี้" cards point to, and that link back here. */
export const ONET_P6_MORE_RESOURCES = [
  { slug: "onet-tiw-r7k2", title: "เกมติว O-NET 1,000 ข้อ", note: "คลังข้อสอบ ป.6 ม.3 ม.6 วิชาละ 1,000 ข้อ 7 เกม" },
  { slug: "word-city-onet-p6-3cdg", title: "เกมติวคำศัพท์ O-NET ป.6", note: "คำศัพท์ O-NET ป.6 1,000 คำ" },
] as const;

export const ONET_P6_PATH = "/teach/onet-p6";

/** The four exam subjects, in exam order, as library subjects. */
export const ONET_P6_SUBJECTS: readonly { id: LibrarySubject; label: string }[] = [
  { id: "math", label: "คณิตศาสตร์" },
  { id: "thai", label: "ภาษาไทย" },
  { id: "science", label: "วิทยาศาสตร์" },
  { id: "english", label: "ภาษาอังกฤษ" },
];

/** Is this library set an O-NET ป.6 set (grade p6 and "O-NET" in its title)? */
export function isOnetP6Set(set: { grade: string; title: string }): boolean {
  return set.grade === "p6" && /o-net/i.test(set.title);
}

/** "ติว O-NET ป.6 คณิต: การอ่านกราฟเส้น" → "การอ่านกราฟเส้น"; other titles stay as they are. */
export function onetTopicName(title: string): string {
  const match = /^\s*ติว\s*O-NET\s*ป\.6\s*[^:：]{0,20}[:：]\s*(.+)$/i.exec(title);
  return (match ? match[1] : title).trim();
}

export interface OnetTopic {
  code: string;
  topic: string;
  questionCount: number;
}

/** The sets grouped by the four exam subjects (others left out), topics in A–Z (Thai) order. */
export function groupOnetSets(cards: readonly LibraryCard[]): { id: LibrarySubject; label: string; topics: OnetTopic[] }[] {
  const sets = cards.filter(isOnetP6Set);
  return ONET_P6_SUBJECTS.map(({ id, label }) => ({
    id,
    label,
    topics: sets
      .filter((set) => set.subject === id)
      .map((set) => ({ code: set.code, topic: onetTopicName(set.title), questionCount: set.questionCount }))
      .sort((a, b) => a.topic.localeCompare(b.topic, "th")),
  }));
}

/** Whole days from `now` (Thai date) to the exam day; null on or after exam day (the countdown hides). */
export function daysUntilOnetExam(now: Date, examDate: string = ONET_P6.examDate): number | null {
  const today = new Date(`${now.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" })}T00:00:00Z`);
  const exam = new Date(`${examDate}T00:00:00Z`);
  const days = Math.round((exam.getTime() - today.getTime()) / 86_400_000);
  return days > 0 ? days : null;
}

/** The FAQ: every answer repeats what the sections above say (dates, what is free, the plan). */
export function onetP6Faq(planAvailable: boolean): FaqEntry[] {
  const subjects = ONET_P6.schedule.map((row) => `${row.subject} ${row.time}`).join(" · ");
  const faq: FaqEntry[] = [
    {
      question: "สอบ O-NET ป.6 วันไหน",
      answer: `ปีการศึกษา ${ONET_P6.academicYear} สอบวัน${ONET_P6.examDateLabel} แบบ${ONET_P6.examFormat}: ${subjects} ประกาศเลขที่นั่งสอบ ${ONET_P6.seatAnnouncementLabel} (อ้างอิงประกาศ สทศ. ตรวจสอบล่าสุดที่ niets.or.th)`,
    },
    {
      question: "ประกาศผล O-NET ป.6 วันไหน",
      answer: `ประกาศผลวันที่ ${ONET_P6.resultsLabel} (อ้างอิงประกาศ สทศ. ตรวจสอบล่าสุดที่ niets.or.th)`,
    },
    {
      question: "เกมติว O-NET ป.6 ใช้ฟรีไหม",
      answer: "เกมติวทุกชุดในหน้านี้เปิดเล่นบนจอหน้าห้องได้ฟรี ไม่ต้องสมัคร ถ้าจะให้นักเรียนตอบผ่านมือถือ (แข่งสด) ครูต้องเข้าสู่ระบบด้วยบัญชีฟรี ส่วนการพิมพ์ชุดคำถามเป็นใบงานใช้ได้กับสมาชิก Teacher Pro (ทดลองฟรี 7 วัน)",
    },
    {
      question: "นักเรียนเล่นบนมือถือได้ไหม",
      answer: "ได้ ครูเปิดแข่งสดจากหน้าเกม (เข้าสู่ระบบด้วยบัญชีฟรี) แล้วนักเรียนใส่รหัส 6 หลักบนมือถือเพื่อตอบ ถ้านักเรียนไม่มีมือถือ ครูเปิดเล่นบนจอหน้าห้องได้เลย",
    },
  ];
  if (planAvailable) {
    faq.push({
      question: "ตารางติว 30 วันโหลดยังไง",
      answer: `กดปุ่มดาวน์โหลดในหัวข้อตารางติว 30 วันก่อนสอบ แล้วสมัครบัญชีฟรี (หรือเข้าสู่ระบบ) ก็ดาวน์โหลดไปพิมพ์ได้ ${ONET_P6_PLAN_SUMMARY}`,
    });
  }
  return faq;
}
