import type { LiveQuestion } from "@/lib/liveQuiz";
import type { PlayMode } from "@/lib/liveQuizModes";

/**
 * ชุดพร้อมสอน: one topic with everything a teacher needs for tomorrow's lesson
 * (lesson steps, games already in the library, a printable worksheet with answers,
 * and question sets that play on screen without an account). The content lives in
 * code so it ships with the site and needs no database change.
 */

export type WordType = "noun" | "verb" | "adjective";

export const WORD_TYPE_LABEL: Readonly<Record<WordType, string>> = Object.freeze({
  noun: "noun (คำนาม)",
  verb: "verb (คำกริยา)",
  adjective: "adjective (คำคุณศัพท์)",
});

export interface WorksheetRow {
  word: string;
  /** Thai spelling of the sound, as P.3 dictionaries show it (approximate). */
  reading: string;
  type: WordType;
  /** Meaning for the answer key. */
  meaning: string;
  /** Short meaning for quiz choices. */
  short: string;
  /** Picture for the word-type quiz (never on the meaning quiz: it would give the answer away). */
  pic?: string;
}

export type TeachingTool = PlayMode | "game" | "worksheet" | "picker" | "teams";

export interface TeachingStep {
  minutes: number;
  title: string;
  detail: string;
  tools: TeachingTool[];
}

export interface TeachingQuestionSet {
  id: string;
  /** Shown on the page. */
  label: string;
  /** Title when a teacher saves it to their own games. */
  saveTitle: string;
  questions: LiveQuestion[];
  /** Ways to play that suit this set best. */
  bestFor: PlayMode[];
}

export interface TeachingSet {
  slug: string;
  title: string;
  shortTitle: string;
  subject: string;
  gradeLabel: string;
  minutes: number;
  /** One or two sentences for search results and the page intro. */
  summary: string;
  objectives: string[];
  materials: string[];
  steps: TeachingStep[];
  /** Library resources (by slug) that teach the same topic. */
  gameSlugs: string[];
  worksheet: { title: string; instructions: string; hint: string; rows: WorksheetRow[] };
  questionSets: TeachingQuestionSet[];
  /** For classrooms where students have no phones. */
  oneScreenTips: string[];
  keywords: string[];
}

const TYPE_CHOICES: readonly WordType[] = ["noun", "verb", "adjective"];

/** "farmer เป็นคำชนิดใด?" with noun / verb / adjective to choose from. */
export function typeQuestions(rows: readonly WorksheetRow[], seconds = 20): LiveQuestion[] {
  return rows.map((row) => ({
    text: `${row.word} เป็นคำชนิดใด?`,
    choices: TYPE_CHOICES.map((type) => WORD_TYPE_LABEL[type]),
    answer: TYPE_CHOICES.indexOf(row.type),
    seconds,
    ...(row.pic ? { pic: row.pic } : {}),
  }));
}

/**
 * "farmer แปลว่าอะไร?" with three other words' meanings as distractors. The distractors
 * and the position of the right answer are fixed, so every class sees the same quiz.
 */
export function meaningQuestions(rows: readonly WorksheetRow[], seconds = 20): LiveQuestion[] {
  const count = rows.length;
  return rows.map((row, index) => {
    const others = [3, 6, 11].map((offset) => rows[(index + offset) % count].short).filter((text) => text !== row.short);
    const unique = [...new Set(others)].slice(0, 3);
    const position = (index * 3) % (unique.length + 1);
    const choices = [...unique.slice(0, position), row.short, ...unique.slice(position)];
    return { text: `${row.word} แปลว่าอะไร?`, choices, answer: position, seconds };
  });
}

const WORD_DETECTIVE_ROWS: WorksheetRow[] = [
  { word: "farmer", reading: "ฟาร์-เมอร์", type: "noun", meaning: "ชาวนา, เกษตรกร", short: "ชาวนา", pic: "🧑‍🌾" },
  { word: "carry", reading: "แคร์-รี่", type: "verb", meaning: "ถือ, แบก, หิ้ว", short: "ถือ แบก", pic: "📦" },
  { word: "thirsty", reading: "เธิร์ส-ตี้", type: "adjective", meaning: "กระหายน้ำ, หิวน้ำ", short: "กระหายน้ำ", pic: "🥤" },
  { word: "kitchen", reading: "คิช-เช่น", type: "noun", meaning: "ห้องครัว", short: "ห้องครัว", pic: "🍳" },
  { word: "climb", reading: "ไคลม์", type: "verb", meaning: "ปีน", short: "ปีน", pic: "🧗" },
  { word: "noisy", reading: "นอย-ซี่", type: "adjective", meaning: "เสียงดัง, หนวกหู", short: "เสียงดัง", pic: "📢" },
  { word: "library", reading: "ไล-บรา-รี่", type: "noun", meaning: "ห้องสมุด", short: "ห้องสมุด", pic: "📚" },
  { word: "draw", reading: "ดรอว์", type: "verb", meaning: "วาด (ภาพ)", short: "วาดภาพ", pic: "🎨" },
  { word: "careful", reading: "แคร์-ฟุล", type: "adjective", meaning: "ระมัดระวัง", short: "ระมัดระวัง", pic: "⚠️" },
  { word: "bicycle", reading: "ไบ-ซิ-เคิล", type: "noun", meaning: "จักรยาน", short: "จักรยาน", pic: "🚲" },
  { word: "listen", reading: "ลิส-เซิน", type: "verb", meaning: "ฟัง", short: "ฟัง", pic: "👂" },
  { word: "gentle", reading: "เจน-เทิล", type: "adjective", meaning: "อ่อนโยน, นุ่มนวล", short: "อ่อนโยน", pic: "🕊️" },
  { word: "butterfly", reading: "บัท-เทอร์-ฟลาย", type: "noun", meaning: "ผีเสื้อ", short: "ผีเสื้อ", pic: "🦋" },
  { word: "borrow", reading: "บอ-โร่ว์", type: "verb", meaning: "ยืม", short: "ยืม", pic: "🤝" },
  { word: "famous", reading: "เฟ-มัส", type: "adjective", meaning: "มีชื่อเสียง", short: "มีชื่อเสียง", pic: "🌟" },
];

export const TEACHING_SETS: readonly TeachingSet[] = Object.freeze([
  {
    slug: "word-types-p3",
    title: "ชนิดของคำภาษาอังกฤษ noun · verb · adjective",
    shortTitle: "ชนิดของคำ ป.3",
    subject: "ภาษาอังกฤษ",
    gradeLabel: "ป.3",
    minutes: 50,
    summary: "ชุดพร้อมสอนเรื่องชนิดของคำ (noun, verb, adjective) ป.3 สำหรับ 1 คาบ 50 นาที มีลำดับการสอน เกมเปิดหน้าห้อง ใบงานนักสืบคำศัพท์พร้อมเฉลย และเกมเช็กความเข้าใจที่เล่นบนจอได้ทันที",
    objectives: [
      "บอกได้ว่าคำศัพท์เป็น noun, verb หรือ adjective",
      "ใช้พจนานุกรมหาคำอ่านและความหมายภาษาไทยได้",
      "อ่านออกเสียงคำศัพท์ 15 คำในใบงานได้",
    ],
    materials: [
      "จอทีวีหรือโปรเจกเตอร์ 1 จอ",
      "ใบงานนักสืบคำศัพท์ (พิมพ์ A4 จากหน้านี้)",
      "พจนานุกรมอังกฤษ–ไทย (ใช้คู่ละ 1 เล่มได้)",
      "มือถือนักเรียน ไม่บังคับ ใช้เฉพาะตอนแข่งสด",
    ],
    steps: [
      { minutes: 5, title: "ทวนคำศัพท์", detail: "เปิดบัตรคำ \"ความหมายคำศัพท์\" ครูอ่าน นักเรียนอ่านตาม แล้วพลิกดูความหมาย", tools: ["cards"] },
      { minutes: 10, title: "รู้จัก noun · verb · adjective", detail: "noun = คน สัตว์ สิ่งของ สถานที่ · verb = คำแสดงการกระทำ · adjective = คำบอกลักษณะ ใช้เกม Noun Town ช่วยอธิบายคำนาม", tools: ["game"] },
      { minutes: 15, title: "ใบงานนักสืบคำศัพท์", detail: "นักเรียนทำเป็นคู่ เปิดพจนานุกรมหาคำอ่าน ชนิดของคำ และความหมาย ใช้ตัวแบ่งทีมจับคู่ให้", tools: ["worksheet", "teams"] },
      { minutes: 15, title: "แข่งทีมทายชนิดของคำ", detail: "เปิดกล่องปริศนาบนจอ (ไม่ต้องใช้มือถือ) หรือแข่งสดผ่านมือถือด้วยชุด \"ชนิดของคำ\"", tools: ["boxes", "live"] },
      { minutes: 5, title: "เช็กท้ายคาบ", detail: "สุ่มชื่อ 3–5 คนให้บอกชนิดของคำ แล้วเฉลยใบงานบนจอ", tools: ["picker", "worksheet"] },
    ],
    gameSlugs: ["noun-town", "verb-sports-day", "adjective-world-tour"],
    worksheet: {
      title: "นักสืบคำศัพท์ภาษาอังกฤษ",
      instructions: "เปิดพจนานุกรมเพื่อค้นหาคำอ่าน ประเภทของคำ และความหมายภาษาไทย",
      hint: "ประเภทของคำ เช่น noun (คำนาม), verb (คำกริยา), adjective (คำคุณศัพท์)",
      rows: WORD_DETECTIVE_ROWS,
    },
    questionSets: [
      {
        id: "types",
        label: "ชนิดของคำ (15 ข้อ)",
        saveTitle: "ชนิดของคำ ป.3 — noun verb adjective",
        questions: typeQuestions(WORD_DETECTIVE_ROWS),
        bestFor: ["boxes", "wheel", "live"],
      },
      {
        id: "meanings",
        label: "ความหมายคำศัพท์ (15 ข้อ)",
        saveTitle: "ความหมายคำศัพท์ ป.3 — นักสืบคำศัพท์",
        questions: meaningQuestions(WORD_DETECTIVE_ROWS),
        bestFor: ["cards", "match", "live"],
      },
    ],
    oneScreenTips: [
      "แบ่ง 2–4 ทีมด้วยตัวแบ่งทีม แล้วเปิดกล่องปริศนา ทีมช่วยกันตอบ ครูกดให้แต้มบนจอ",
      "หมุนวงล้อสุ่มคำ ให้ทั้งห้องชูนิ้ว 1 = noun, 2 = verb, 3 = adjective ครูเห็นคำตอบทุกคนในครั้งเดียว",
      "ใบงานทำเป็นคู่ ใช้พจนานุกรมคู่ละเล่ม",
    ],
    keywords: ["ชนิดของคำ ป.3", "noun verb adjective", "ใบงานภาษาอังกฤษ ป.3 พร้อมเฉลย", "เกมคำศัพท์ภาษาอังกฤษ ป.3", "นักสืบคำศัพท์"],
  },
]);

export function teachingSetBySlug(slug: string): TeachingSet | null {
  return TEACHING_SETS.find((set) => set.slug === slug) ?? null;
}

export function isTeachingSetSlug(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9-]{1,60}$/.test(value) && teachingSetBySlug(value) !== null;
}

export function teachingSetPath(set: Pick<TeachingSet, "slug">): string {
  return `/teach/${set.slug}`;
}
