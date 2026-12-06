import type { LiveLang } from "@/lib/liveQuizText";
import { REPORT_REASON_TEXT, type ReportReason } from "@/lib/liveQuizLibrary";
import { SITE_EN } from "@/lib/siteText";

/**
 * Thai / English wording for the public "เกมจากเพื่อนครู" pages (ครูเลือก 5 ธ.ค.: ใช้ได้ทั่วโลก ไทย + อังกฤษ).
 * Thai pages live at /games, /s; the English copies at /en/games, /en/s. The Thai text is the
 * wording those pages already had, word for word.
 */

const th = {
  // Catalogue
  metaTitle: "เกมจากเพื่อนครู — เลือกเกม แล้วกดเล่นได้เลย",
  metaDescription: "เกมพร้อมเล่น ไทย อังกฤษ คณิต วิทย์ สังคม ศิลปะ เลือกแล้วเปิดเล่นบนจอได้ทันที กล่องปริศนา วงล้อ บัตรคำ จับคู่ · สมาชิก Teacher Pro พิมพ์เป็นใบงานได้",
  libraryName: "เกมจากเพื่อนครู",
  tagline: "เลือกเกม แล้วกดเล่นได้เลย",
  searchPlaceholder: "วันนี้สอนเรื่องอะไรดี?",
  searchLabel: "ค้นหาชุดคำถาม",
  search: "ค้นหา",
  subjectNav: "เลือกวิชา",
  allSubjects: "ทั้งหมด",
  gradeNav: "เลือกชั้น",
  allGrades: "ทุกชั้น",
  inviteTitle: "อยากแชร์ชุดคำถามของคุณครูบ้าง?",
  inviteText: "สร้างชุดใน \"สร้างเกมเอง\" แล้วกด แชร์ → ส่งเข้า \"เกมจากเพื่อนครู\" ครูอรรี่จะตรวจก่อนขึ้นคลัง",
  makeOwn: "สร้างเกมเอง",
  libraryMissing: "คลัง \"เกมจากเพื่อนครู\" กำลังจะเปิดเร็ว ๆ นี้",
  libraryFailed: "โหลดคลังไม่สำเร็จ ลองรีเฟรชอีกครั้ง",
  libraryEmpty: "ยังไม่มีชุดในคลัง เป็นคนแรกที่แชร์ให้เพื่อนครูไหมคะ?",
  popular: "🔥 ยอดนิยมสัปดาห์นี้",
  newest: "✨ ใหม่ล่าสุด",
  seeAll: "ดูทั้งหมด",
  resultsFor: (query: string) => `ผลค้นหา "${query}"`,
  allSets: "ชุดคำถามทั้งหมด",
  setCount: (n: number) => `${n} ชุด`,
  sortNav: "เรียงลำดับ",
  sortNew: "ใหม่ล่าสุด",
  sortPopular: "ยอดนิยม",
  noMatch: "ยังไม่มีชุดที่ตรงกับที่เลือก ลองเปลี่ยนวิชา ชั้น หรือคำค้นดูนะคะ",
  pagerNav: "หน้า",
  previous: "ก่อนหน้า",
  next: "ถัดไป",
  pageOf: (page: number, pages: number) => `หน้า ${page} / ${pages}`,

  // Cards
  playsTitle: "จำนวนครั้งที่เปิดเล่น",
  playsSr: " ครั้งที่เล่น",
  likesTitle: "ถูกใจ",
  likesSr: " ถูกใจ",
  questionCount: (n: number) => `${n} ข้อ`,
  inThai: "",

  // One set
  setMissingTitle: "ไม่พบชุดคำถาม",
  setMetaTitle: (title: string, subject: string, grade: string) => `${title} — ${subject} ${grade} | เกมจากเพื่อนครู`,
  setMetaDescription: (n: number, subject: string, grade: string) => `${n} ข้อ · ${subject} ${grade} · เปิดเล่นบนจอได้ทันที ไม่ต้องสมัคร กล่องปริศนา วงล้อ บัตรคำ จับคู่ · สมาชิก Teacher Pro พิมพ์เป็นใบงานได้`,
  setFailed: "โหลดชุดคำถามไม่สำเร็จ ลองรีเฟรชอีกครั้ง",
  goLibrary: "ไปที่เกมจากเพื่อนครู",
  byCreator: (name: string) => ` · โดย ${name}`,
  played: (count: string) => `เล่น ${count} ครั้ง`,
  mineNoteBefore: "ชุดนี้เป็นของคุณครูเอง · แก้ไขได้ที่ ",
  mineNoteAfter: " แล้วกดแชร์เพื่อส่งอัปเดต",
  playTitle: "เลือกเกม แล้วเล่นได้ทันที",
  playHint: "แข่งสด: นักเรียนตอบจากมือถือ · เกมอื่นเล่นบนจอ ไม่ต้องสมัคร ไม่ต้องใช้มือถือนักเรียน",
  previewTitle: "ตัวอย่างคำถาม",
  listen: "ฟังเสียง",
  stopListen: "หยุดเสียง",
  listenTag: "🎧 ฝึกฟัง · ",
  moreQuestions: (n: number) => `…และอีก ${n} ข้อ`,
  seeAllWithAnswers: "ดูทั้งหมดพร้อมเฉลย",
  seeAllWithAnswersPro: "ดูทั้งหมดพร้อมเฉลย (Teacher Pro)",

  // Copy to "สร้างเกมเอง"
  copyEdit: "คัดลอกไปแก้",
  copyEditTitle: "อยากแก้คำถามเอง?",
  copyEditHint: "คัดลอกชุดนี้เข้า \"สร้างเกมเอง\" ของคุณครู แล้วแก้ได้ตามใจ ชุดต้นฉบับของเพื่อนครูไม่เปลี่ยน",

  // Actions
  share: "แชร์",
  like: "ถูกใจ",
  liked: "ถูกใจแล้ว",
  print: "พิมพ์ใบงาน",
  report: "รายงาน",
  likeSignin: "เข้าสู่ระบบก่อนกดถูกใจนะคะ",
  likeFailed: "กดถูกใจไม่สำเร็จ ลองอีกครั้ง",
  reportFailed: "ส่งรายงานไม่สำเร็จ ลองอีกครั้ง",
  reportThanks: "ขอบคุณค่ะ ครูอรรี่จะตรวจชุดนี้ให้",
  reportQuestion: "ชุดนี้มีปัญหาอะไรคะ?",
  reportPlaceholder: "บอกเพิ่มได้ เช่น ข้อ 3 เฉลยผิด (ไม่บังคับ)",
  reportNoteLabel: "รายละเอียดเพิ่มเติม",
  sendReport: "ส่งรายงาน",
  cancel: "ยกเลิก",
  reportReasons: REPORT_REASON_TEXT as Readonly<Record<ReportReason, string>>,

  // Share sheet
  shareTitle: "แชร์เกมนี้ให้เพื่อนครู",
  close: "ปิด",
  shareSub: "kruaorry.com · กดเล่นได้เลย ไม่ต้องสมัคร",
  copyLink: "คัดลอกลิงก์",
  copied: "คัดลอกแล้ว",
  moreApps: "อื่น ๆ",
  linkLabel: "ลิงก์เกมนี้",
  copyShort: "คัดลอก",
  copiedShort: "คัดลอกแล้ว ✓",
  copyManualHint: "กดค้างที่ลิงก์ แล้วเลือก “คัดลอก”",
  copiedHint: "คัดลอกลิงก์แล้ว วางในแชตได้เลย",

  // Shared-by-link sets (/s)
  sharedTitle: (title: string) => `${title} — เกมจาก KruAorry`,
  sharedMissingTitle: "ลิงก์ชุดคำถาม",
  sharedDescription: (n: number) => `${n} ข้อ · เล่นบนจอได้ทันที พิมพ์เป็นใบงาน หรือคัดลอกไปแก้ใน KruAorry`,
  sharedLead: "เล่นบนจอ พิมพ์เป็นใบงานพร้อมเฉลย หรือคัดลอกไปแก้ในบัญชีของคุณครู",
  shortcuts: "ทางลัด",
  paidTag: " (แพ็กเสียเงิน)",
  sharedCopyHint: "เล่นบนจอและพิมพ์ใบงานได้ฟรี · คัดลอกไปแก้เป็นของตัวเองได้เมื่อใช้แพ็กเสียเงิน",
  resources: "คลังสื่อ",

  // Print
  printMetaTitle: (title: string) => `ใบงาน: ${title}`,
  printMissing: "ไม่พบใบงาน",

  // Worksheets are for Teacher Pro (ครูกำหนด 6 ธ.ค.)
  worksheetLockTitle: "ใบงานสำหรับ Teacher Pro",
  worksheetLockText: "พิมพ์และบันทึกใบงานพร้อมเฉลยเป็น PDF ได้เมื่อใช้ Teacher Pro, Founder หรือช่วงทดลอง Teacher Pro ฟรี 7 วัน",
  worksheetLockPlay: "เล่นเกมนี้บนจอได้ฟรีเหมือนเดิม",
  worksheetUnknown: "ยังตรวจสอบสิทธิ์ของบัญชีไม่ได้ ลองใหม่อีกครั้งนะคะ",
  worksheetSeePlan: "ดูแพ็ก Teacher Pro",
  worksheetSignIn: "เข้าสู่ระบบ",
  worksheetRetry: "ลองอีกครั้ง",
  worksheetBack: "กลับไปเล่นเกม",
  worksheetPanelLabel: "ใบงานสำหรับ Teacher Pro",

  // Language switch
  langNav: "ภาษา",
};

export type LibraryText = typeof th;

const en: LibraryText = {
  metaTitle: "Teacher Games — free classroom quiz games, ready to play",
  metaDescription: "Free quiz games made by teachers: English, maths, science, social studies, art. Play on the board right away as mystery boxes, a spinning wheel, flashcards or matching, or run a live quiz on phones. Teacher Pro members can also print worksheets.",
  libraryName: SITE_EN.common.teacherGames,
  tagline: "Pick a game and play right away — free",
  searchPlaceholder: "What are you teaching today?",
  searchLabel: "Search question sets",
  search: "Search",
  subjectNav: "Choose a subject",
  allSubjects: "All",
  gradeNav: "Choose a grade",
  allGrades: "All grades",
  inviteTitle: "Made a great quiz? Share it with other teachers",
  inviteText: "Create a set in \"Make your own\", tap Share → send it to \"Teacher Games\". KruAorry checks every set before it goes live.",
  makeOwn: "Make your own",
  libraryMissing: "\"Teacher Games\" is opening soon",
  libraryFailed: "Couldn't load the games. Please refresh the page.",
  libraryEmpty: "No sets yet. Be the first teacher to share one!",
  popular: "🔥 Popular this week",
  newest: "✨ Newest",
  seeAll: "See all",
  resultsFor: (query: string) => `Results for "${query}"`,
  allSets: "All question sets",
  setCount: (n: number) => (n === 1 ? "1 set" : `${n} sets`),
  sortNav: "Sort",
  sortNew: "Newest",
  sortPopular: "Most played",
  noMatch: "Nothing matches yet. Try another subject, grade or word.",
  pagerNav: "Pages",
  previous: "Previous",
  next: "Next",
  pageOf: (page: number, pages: number) => `Page ${page} of ${pages}`,

  playsTitle: "Times played",
  playsSr: " plays",
  likesTitle: "Likes",
  likesSr: " likes",
  questionCount: (n: number) => (n === 1 ? "1 question" : `${n} questions`),
  inThai: "In Thai",

  setMissingTitle: "Question set not found",
  setMetaTitle: (title: string, subject: string, grade: string) => `${title} — ${subject} ${grade} | Teacher Games`,
  setMetaDescription: (n: number, subject: string, grade: string) => `${n} questions · ${subject} ${grade} · Play on the board right away, no sign-up: mystery boxes, spinning wheel, flashcards, matching. Teacher Pro members can print a worksheet.`,
  setFailed: "Couldn't load this set. Please refresh the page.",
  goLibrary: "Go to Teacher Games",
  byCreator: (name: string) => ` · by ${name}`,
  played: (count: string) => (count === "1" ? "played 1 time" : `played ${count} times`),
  mineNoteBefore: "This is your own set · edit it in ",
  mineNoteAfter: ", then tap Share to send the update",
  playTitle: "Pick a game mode and play now",
  playHint: "Live quiz: students answer on phones · Other modes run on the board — no sign-up, no student phones",
  previewTitle: "Sample questions",
  listen: "Listen",
  stopListen: "Stop",
  listenTag: "🎧 Listening · ",
  moreQuestions: (n: number) => `…and ${n} more`,
  seeAllWithAnswers: "See all with answers",
  seeAllWithAnswersPro: "See all with answers (Teacher Pro)",

  copyEdit: "Copy to edit",
  copyEditTitle: "Want to change the questions?",
  copyEditHint: "Copy this set into \"Make your own\" and edit it however you like. The original stays as it is.",

  share: "Share",
  like: "Like",
  liked: "Liked",
  print: "Print worksheet",
  report: "Report",
  likeSignin: "Please sign in to like a set.",
  likeFailed: "Couldn't save your like. Please try again.",
  reportFailed: "Couldn't send the report. Please try again.",
  reportThanks: "Thank you! KruAorry will check this set.",
  reportQuestion: "What is wrong with this set?",
  reportPlaceholder: "Tell us more, e.g. the answer to question 3 is wrong (optional)",
  reportNoteLabel: "More details",
  sendReport: "Send report",
  cancel: "Cancel",
  reportReasons: {
    wrong_answer: "An answer is marked wrong",
    unsuitable: "Not suitable for children",
    copyright: "Copied from someone else's work",
    other: "Something else",
  },

  shareTitle: "Share this game with other teachers",
  close: "Close",
  shareSub: "kruaorry.com · play right away, no sign-up",
  copyLink: "Copy link",
  copied: "Copied",
  moreApps: "More",
  linkLabel: "Link to this game",
  copyShort: "Copy",
  copiedShort: "Copied ✓",
  copyManualHint: "Press and hold the link, then choose \"Copy\"",
  copiedHint: "Link copied. Paste it into any chat.",

  sharedTitle: (title: string) => `${title} — a game from KruAorry`,
  sharedMissingTitle: "Shared question set",
  sharedDescription: (n: number) => `${n} questions · Play on the board right away or print a worksheet`,
  sharedLead: "Play on the board or print a worksheet with an answer key",
  shortcuts: "Shortcuts",
  paidTag: "",
  sharedCopyHint: "",
  resources: "KruAorry",

  printMetaTitle: (title: string) => `Worksheet: ${title}`,
  printMissing: "Worksheet not found",

  worksheetLockTitle: "Worksheets are for Teacher Pro",
  worksheetLockText: "Printing and saving the worksheet and answer key as a PDF comes with Teacher Pro, Founder or the free 7-day Teacher Pro trial.",
  worksheetLockPlay: "Playing this game on the board stays free.",
  worksheetUnknown: "We couldn't check your account just now. Please try again.",
  worksheetSeePlan: "See Teacher Pro",
  worksheetSignIn: "Log in",
  worksheetRetry: "Try again",
  worksheetBack: "Back to the game",
  worksheetPanelLabel: "Worksheets are for Teacher Pro",

  langNav: "Language",
};

export function libraryText(lang: LiveLang): LibraryText {
  return lang === "en" ? en : th;
}

const THAI_LETTERS = /[฀-๿]/;

/** True when the text has any Thai letter (used to tell which sets are written in Thai). */
export function hasThai(text: string | null | undefined): boolean {
  return THAI_LETTERS.test(text ?? "");
}

/** True when a set's name, questions or answers have Thai in them. */
export function setHasThai(set: { title: string; questions: readonly { text: string; choices: readonly string[] }[] }): boolean {
  return hasThai(set.title) || set.questions.some((question) => hasThai(question.text) || question.choices.some(hasThai));
}

/**
 * Whether a Thai page should offer its English copy. Many Thai teachers run their browser in
 * English, so an English first language is not enough: the offer is only for browsers with no
 * Thai in their language list and a clock that is not on Thai time.
 */
export function offersEnglish(languages: readonly string[], timeZone: string | undefined): boolean {
  if (languages.some((language) => language.toLowerCase().startsWith("th"))) return false;
  if (timeZone === "Asia/Bangkok") return false;
  return languages.length > 0;
}
