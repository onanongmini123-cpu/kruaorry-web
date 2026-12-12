import { SOCIAL_LINKS } from "@/lib/socialLinks";

/*
 * แพ็กโรงเรียน Teacher Pro (/school, รอบ 1, 12 ธ.ค. 2569). The ONE source for the page: prices,
 * conditions, steps, FAQ and every LINE message. ครูอรรี่อนุมัติตัวเลขและข้อความแล้ว: change them
 * here only, with her say-so. The page is static, so nothing here may be a number that changes daily.
 * Contact is LINE first, email second; never a phone number.
 */

/** ราคานำร่องเปิดอยู่ไหม. ครูสั่งปิดเอง (no automatic date check: the page is built once). */
export const SCHOOL_PILOT_OPEN = true;
/** The last day of the pilot price (shown as "31 มี.ค. 2570"). */
export const SCHOOL_PILOT_UNTIL = "2027-03-31";
export const SCHOOL_PILOT_UNTIL_LABEL = "31 มี.ค. 2570";
/** The short form for the hero badge (รอบ 2: "ราคานำร่อง ถึง 31 มี.ค. 70"). */
export const SCHOOL_PILOT_UNTIL_SHORT = "31 มี.ค. 70";
export const SCHOOL_PILOT_RULE = `3 โรงเรียนแรก หรือถึง ${SCHOOL_PILOT_UNTIL_LABEL}`;

/** One teacher buying Teacher Pro alone (the existing plan; not changed here). */
export const TEACHER_PRO_SINGLE_PRICE = 699;

export const SCHOOL_PATH = "/school";

export type SchoolPlanId = "s10" | "s25" | "s50" | "unlimited";

export interface SchoolPlan {
  id: SchoolPlanId;
  /** Seats; null = every teacher in the school. */
  seats: number | null;
  name: string;
  /** The row label in the price list ("ครู ≤10 คน"). */
  short: string;
  regular: number;
  pilot: number;
  badge?: string;
}

export const SCHOOL_PLANS: readonly SchoolPlan[] = [
  { id: "s10", seats: 10, name: "ครูไม่เกิน 10 คน", short: "ครู ≤10 คน", regular: 6900, pilot: 4990 },
  { id: "s25", seats: 25, name: "ครูไม่เกิน 25 คน", short: "ครู ≤25 คน", regular: 12900, pilot: 9900, badge: "ยอดนิยม" },
  { id: "s50", seats: 50, name: "ครูไม่เกิน 50 คน", short: "ครู ≤50 คน", regular: 19900, pilot: 16900 },
  { id: "unlimited", seats: null, name: "ไม่จำกัดจำนวนครู", short: "ไม่จำกัด", regular: 29900, pilot: 24900 },
];

export type PriceKind = "pilot" | "regular";

/** The price shown for a plan: the pilot price only while the pilot is open. */
export function planPrice(plan: SchoolPlan, kind: PriceKind, pilotOpen = SCHOOL_PILOT_OPEN): number {
  return kind === "pilot" && pilotOpen ? plan.pilot : plan.regular;
}

/** Baht per teacher per year, rounded to whole baht; null for the unlimited plan. */
export function perTeacher(plan: SchoolPlan, price: number): number | null {
  return plan.seats ? Math.round(price / plan.seats) : null;
}

export function formatBaht(value: number): string {
  return value.toLocaleString("en-US");
}

/** "เฉลี่ยคนละ 396 บาท/ปี" or, for the unlimited plan, "ครูทุกคนในโรงเรียน". */
export function perTeacherLabel(plan: SchoolPlan, price: number): string {
  const each = perTeacher(plan, price);
  return each === null ? "ครูทุกคนในโรงเรียน" : `เฉลี่ยคนละ ${formatBaht(each)} บาท/ปี`;
}

/** "338–499": the cheapest and dearest per-teacher price of the plans with a seat count. */
export function perTeacherRange(kind: PriceKind, pilotOpen = SCHOOL_PILOT_OPEN): string {
  const values = SCHOOL_PLANS.map((plan) => perTeacher(plan, planPrice(plan, kind, pilotOpen))).filter((v): v is number => v !== null);
  return `${formatBaht(Math.min(...values))}–${formatBaht(Math.max(...values))}`;
}

/** The price kind the page starts on. */
export function defaultPriceKind(pilotOpen = SCHOOL_PILOT_OPEN): PriceKind {
  return pilotOpen ? "pilot" : "regular";
}

/** The cheapest price on show: "เริ่ม 4,990 บาท/ปี" in the hero. */
export function startingPrice(pilotOpen = SCHOOL_PILOT_OPEN): number {
  return Math.min(...SCHOOL_PLANS.map((plan) => planPrice(plan, "pilot", pilotOpen)));
}

/**
 * The numbers on the school-pack card under Teacher Pro (pricing + membership wizard). Everything is
 * worked out from SCHOOL_PLANS and TEACHER_PRO_SINGLE_PRICE, on the prices on show now: pilot while
 * SCHOOL_PILOT_OPEN, regular after. Per-teacher prices and the saving are rounded DOWN, so the card
 * never claims more than a full pack gives.
 */
export interface SchoolPackSavings {
  kind: PriceKind;
  single: number;
  minEach: number;
  maxEach: number;
  maxSavingPercent: number;
  example: { teachers: number; singleTotal: number; pack: number; save: number };
}

export function schoolPackSavings(pilotOpen = SCHOOL_PILOT_OPEN, single = TEACHER_PRO_SINGLE_PRICE): SchoolPackSavings {
  const kind = defaultPriceKind(pilotOpen);
  const seated = SCHOOL_PLANS.filter((plan): plan is SchoolPlan & { seats: number } => plan.seats !== null);
  const each = seated.map((plan) => Math.floor(planPrice(plan, kind, pilotOpen) / plan.seats));
  const minEach = Math.min(...each);
  const smallest = seated.reduce((a, b) => (b.seats < a.seats ? b : a));
  const pack = planPrice(smallest, kind, pilotOpen);
  return {
    kind,
    single,
    minEach,
    maxEach: Math.max(...each),
    maxSavingPercent: Math.floor(((single - minEach) * 100) / single),
    example: { teachers: smallest.seats, singleTotal: smallest.seats * single, pack, save: smallest.seats * single - pack },
  };
}

/** The one short line under the price list (รอบ 2); the full SCHOOL_PRICE_NOTE sits in the details. */
export const SCHOOL_PRICE_NOTE_SHORT = `รายคน ${TEACHER_PRO_SINGLE_PRICE} บาท/ปี · ยืนราคา 30 วัน`;

export const SCHOOL_PRICE_NOTE = `สมัครรายคน ${TEACHER_PRO_SINGLE_PRICE} บาท/คน/ปี · ราคาสุทธิ ไม่ต้องบวก VAT · ใบเสนอราคายืนราคา 30 วัน`;

/* ---------- LINE and email ---------- */

const LINE_LINK = SOCIAL_LINKS.find((link) => link.network === "line");
if (!LINE_LINK) throw new Error("socialLinks.ts has no LINE account");
/** "https://line.me/R/ti/p/@202btsbl" (from socialLinks.ts, not typed again). */
export const SCHOOL_LINE_URL = LINE_LINK.url;
/** "@202btsbl" */
export const SCHOOL_LINE_ID = SCHOOL_LINE_URL.slice(SCHOOL_LINE_URL.lastIndexOf("/") + 1);
/** What the QR code opens: the LINE OA's add/chat page. */
export const SCHOOL_LINE_QR_URL = SCHOOL_LINE_URL;
export const SCHOOL_EMAIL = "hello@kruaorry.com";

/** Opens a chat with the LINE OA with `text` already typed (the teacher still presses send). */
export function lineOaMessageUrl(text: string): string {
  return `https://line.me/R/oaMessage/${SCHOOL_LINE_ID}/?text=${encodeURIComponent(text)}`;
}

/** Opens LINE's "share to a friend or group" with `text` typed. */
export function lineShareUrl(text: string): string {
  return `https://line.me/R/share?text=${encodeURIComponent(text)}`;
}

const QUOTE_FIELDS = "ชื่อโรงเรียน:\nจังหวัด:\nจำนวนครู:\nชื่อผู้ติดต่อ:";

export const QUOTE_MESSAGE = `ขอใบเสนอราคาแพ็กโรงเรียน KruAorry\n${QUOTE_FIELDS}`;
export const QUESTION_MESSAGE = "สอบถามแพ็กโรงเรียน KruAorry";

/** The message a plan card's button types, naming the plan and the price on screen. */
export function planQuoteMessage(plan: SchoolPlan, kind: PriceKind, pilotOpen = SCHOOL_PILOT_OPEN): string {
  const pilot = kind === "pilot" && pilotOpen;
  return `ขอใบเสนอราคา แพ็ก${plan.name} (${pilot ? "ราคานำร่อง" : "ราคาปกติ"} ${formatBaht(planPrice(plan, kind, pilotOpen))} บาท)\n${QUOTE_FIELDS}`;
}

/**
 * A signed-in member who saved their school gets "ชื่อโรงเรียน:" and "จังหวัด:" filled in the
 * quote message (รอบ โรงเรียนของสมาชิก). Only empty field lines are filled; nothing else changes.
 */
export function fillQuoteFields(message: string, school: { name: string; province: string } | null): string {
  if (!school?.name) return message;
  const clean = (v: string) => v.replace(/\s+/g, " ").trim();
  let out = message.replace(/^(ชื่อโรงเรียน|ชื่อสถาบัน):$/m, (_, label: string) => `${label}: ${clean(school.name)}`);
  if (school.province) out = out.replace(/^จังหวัด:$/m, `จังหวัด: ${clean(school.province)}`);
  return out;
}

const OA_MESSAGE_PREFIX = `https://line.me/R/oaMessage/${SCHOOL_LINE_ID}/?text=`;

/** Same as fillQuoteFields, for a LINE OA link built with lineOaMessageUrl. Other links are returned as they are. */
export function fillQuoteHref(href: string, school: { name: string; province: string } | null): string {
  if (!school?.name || !href.startsWith(OA_MESSAGE_PREFIX)) return href;
  let text: string;
  try {
    text = decodeURIComponent(href.slice(OA_MESSAGE_PREFIX.length));
  } catch {
    return href;
  }
  if (!/^(ชื่อโรงเรียน|ชื่อสถาบัน):$/m.test(text)) return href;
  return lineOaMessageUrl(fillQuoteFields(text, school));
}

/* ---------- รอบ 5: who is buying (โรงเรียนรัฐ / โรงเรียนเอกชน / สถาบันกวดวิชา) ---------- */

/** Same prices for all three; only the buying steps and the quote message differ. รัฐ is the default. */
export type SchoolSegment = "public" | "private" | "tutor";
export const SCHOOL_SEGMENTS: readonly { id: SchoolSegment; label: string }[] = [
  { id: "public", label: "โรงเรียนรัฐ" },
  { id: "private", label: "โรงเรียนเอกชน" },
  { id: "tutor", label: "สถาบันกวดวิชา" },
];
export const DEFAULT_SCHOOL_SEGMENT: SchoolSegment = "public";

/** `?type=private` / `?type=tutor` pick that chip; anything else is โรงเรียนรัฐ. */
export function parseSchoolSegment(search: string | null | undefined): SchoolSegment {
  const type = new URLSearchParams(search ?? "").get("type");
  return type === "private" || type === "tutor" ? type : DEFAULT_SCHOOL_SEGMENT;
}

/** The address for a segment: /school, /school?type=private, /school?type=tutor. */
export function schoolSegmentPath(segment: SchoolSegment): string {
  return segment === DEFAULT_SCHOOL_SEGMENT ? SCHOOL_PATH : `${SCHOOL_PATH}?type=${segment}`;
}

type SchoolStep = { icon: string; short: string; detail: string };

const PREPAID_STEPS: readonly SchoolStep[] = [
  { icon: "📄", short: "ใบเสนอราคา", detail: "ขอใบเสนอราคา (ยืนราคา 30 วัน) ได้ภายใน 1 วันทำการ" },
  { icon: "🏦", short: "โอนเงิน", detail: "โอนเงินตามใบเสนอราคา พร้อมส่งรายชื่ออีเมลครู (ครูสมัครบัญชีฟรีก่อน)" },
  { icon: "🔓", short: "เปิดสิทธิ์ภายใน 1 วันทำการ", detail: "เปิดสิทธิ์ให้ครูภายใน 1 วันทำการหลังได้รับเงิน รับใบเสร็จในนามร้าน" },
];

/** The buying steps for a segment (รัฐ: the 4 steps, ใช้ก่อน จ่ายทีหลัง · เอกชน/กวดวิชา: 3 steps, โอนแล้วเปิดสิทธิ์). */
export function schoolSteps(segment: SchoolSegment): readonly SchoolStep[] {
  return segment === "public" ? SCHOOL_TEXT.steps : PREPAID_STEPS;
}

export function schoolStepsDetailTitle(segment: SchoolSegment): string {
  return segment === "public" ? SCHOOL_TEXT.stepsDetailTitle : "ขั้นตอนโดยละเอียด (โอนแล้วเปิดสิทธิ์)";
}

/**
 * The quote message for a segment. เอกชน: "(โรงเรียนเอกชน)" at the end of the first line.
 * กวดวิชา: "ชื่อสถาบัน:" and "จำนวนติวเตอร์:". Messages without the quote fields stay as they are.
 */
export function segmentQuoteMessage(message: string, segment: SchoolSegment): string {
  if (segment === "public" || !/^ชื่อโรงเรียน:$/m.test(message)) return message;
  if (segment === "private") return message.replace(/^([^\n]*)/, "$1 (โรงเรียนเอกชน)");
  return message.replace(/^ชื่อโรงเรียน:$/m, "ชื่อสถาบัน:").replace(/^จำนวนครู:$/m, "จำนวนติวเตอร์:");
}

/** segmentQuoteMessage for a LINE OA link; other links are returned as they are. */
export function segmentQuoteHref(href: string, segment: SchoolSegment): string {
  if (segment === "public" || !href.startsWith(OA_MESSAGE_PREFIX)) return href;
  let text: string;
  try {
    text = decodeURIComponent(href.slice(OA_MESSAGE_PREFIX.length));
  } catch {
    return href;
  }
  const next = segmentQuoteMessage(text, segment);
  return next === text ? href : lineOaMessageUrl(next);
}

export const SCHOOL_MAIL_SUBJECT = "ขอใบเสนอราคาแพ็กโรงเรียน KruAorry";
export const SCHOOL_MAIL_BODY = "ชื่อโรงเรียน:\nจังหวัด:\nจำนวนครู:\nชื่อผู้ติดต่อ:\nเบอร์โทร:\n";

export function schoolMailto(): string {
  return `mailto:${SCHOOL_EMAIL}?subject=${encodeURIComponent(SCHOOL_MAIL_SUBJECT)}&body=${encodeURIComponent(SCHOOL_MAIL_BODY)}`;
}

/** The six things a teacher gets; each icon opens a preview (รอบ 3). Reported as `feature`. */
export type SchoolFeatureId = "games" | "create" | "live" | "homework" | "share" | "whiteboard";

/** Where a LINE button sits (reported with school_line_click); `preview_<feature>` is the button in a preview. */
export type LinePlacement = "hero" | "plan_card" | "faq" | "sticky" | "share_principal" | "add_friend" | "contact" | `preview_${SchoolFeatureId}`;

/** The preview picture (public/school, 1200×750, a screenshot with made-up names only). */
export function featurePreviewSrc(id: SchoolFeatureId): string {
  return `/school/preview-${id}.webp`;
}

/** "ราคานำร่อง ถึง 31 มี.ค. 70" */
const PILOT_BADGE = `ราคานำร่อง ถึง ${SCHOOL_PILOT_UNTIL_SHORT}`;

/* ---------- words on the page ---------- */

export const SCHOOL_TEXT = {
  pageTitle: "แพ็กโรงเรียน Teacher Pro | KruAorry",
  pageDescription: "ให้ครูทั้งโรงเรียนใช้เกม สื่อการสอน และเครื่องมือห้องเรียน Pro ของ KruAorry ได้ทั้งปีในราคาเดียว ใช้ก่อนจ่ายทีหลังตามขั้นตอนพัสดุ ขอใบเสนอราคาทาง LINE",
  pilotBadge: PILOT_BADGE,
  /** The full pilot rule, in the details and on paper. */
  pilotRule: `ราคานำร่อง: ${SCHOOL_PILOT_RULE} (แล้วแต่อย่างใดถึงก่อน)`,
  heading: "ครูทั้งโรงเรียน ใช้ Pro ทั้งปี",
  /** "เริ่ม 4,990 บาท/ปี · ไม่ต้องบวก VAT" */
  lead: (price: number) => `เริ่ม ${formatBaht(price)} บาท/ปี · ไม่ต้องบวก VAT`,
  heroLine: "ทัก LINE ขอใบเสนอราคา",
  qrCaption: "สแกนเพื่อทัก LINE",
  print: "PDF ส่ง ผอ.",
  email: "ส่งอีเมล",
  highlights: ["12 เดือน", "2 วันทำการ", "อนุบาล–ม.6"],
  plansTitle: "ราคาต่อปี (บาท)",
  planButton: "ขอใบเสนอราคา",
  benefitsTitle: "ครูทุกคนได้",
  benefits: [
    { id: "games", icon: "🎮", short: "เกม+สื่อ Pro", title: "เกมและสื่อ Pro ทั้งหมด", detail: "เปิดสอนบนจอ และดาวน์โหลดได้", preview: "เปิดสอนบนจอได้ทันที ดาวน์โหลดได้" },
    { id: "create", icon: "✏️", short: "สร้างเกมเอง", title: "สร้างเกมเองไม่จำกัด", detail: "ใส่คำถาม รูป และเสียงของครูเอง", preview: "ใส่คำถาม รูป เสียงของครูเอง" },
    { id: "live", icon: "🏁", short: "เกมแข่งสด", title: "เกมแข่งสดในห้องเรียน", detail: "นักเรียนเล่นพร้อมกันสูงสุด 60 คน", preview: "นักเรียนเล่นพร้อมกันได้ 60 คน" },
    { id: "homework", icon: "📝", short: "การบ้านออนไลน์", title: "การบ้านออนไลน์", detail: "เปิดพร้อมกันไม่จำกัด งานละ 200 คน", preview: "สั่งงานไม่จำกัด งานละ 200 คน" },
    { id: "share", icon: "🤝", short: "แบ่งปันในโรงเรียน", title: "แบ่งปันในโรงเรียน", detail: "คัดลอกเกมของเพื่อนครูไปแก้ใช้ต่อ", preview: "คัดลอกเกมเพื่อนครูไปแก้ใช้ต่อ" },
    { id: "whiteboard", icon: "🖍️", short: "ไวท์บอร์ดครู", title: "ไวท์บอร์ดครู", detail: "เขียนสอนหน้าห้อง ใส่รูป ตารางหลักเลข ฯลฯ", preview: "เขียนสอนหน้าห้องได้ทุกวิชา" },
  ] as { id: SchoolFeatureId; icon: string; short: string; title: string; detail: string; preview: string }[],
  previewHint: "แตะดูตัวอย่าง",
  previewClose: "ปิด",
  previewPrev: "ก่อนหน้า",
  previewNext: "ถัดไป",
  stepsTitle: "ขั้นตอนจัดซื้อ",
  steps: [
    { icon: "📄", short: "ใบเสนอราคา", detail: "ขอใบเสนอราคา (ยืนราคา 30 วัน) ได้ภายใน 1 วันทำการ" },
    { icon: "🧾", short: "ใบสั่งซื้อ", detail: "โรงเรียนออกใบสั่งซื้อ พร้อมรายชื่ออีเมลครู (ครูสมัครบัญชีฟรีก่อน)" },
    { icon: "🔓", short: "เปิดสิทธิ์ 2 วัน", detail: "เปิดสิทธิ์ให้ครูภายใน 2 วันทำการ ใช้ได้ทันที" },
    { icon: "💳", short: "ชำระภายใน 30 วัน", detail: "ตรวจรับแล้วชำระภายใน 30 วัน รับใบเสร็จในนามร้าน" },
  ],
  principalTitle: "คุณครูอยากให้โรงเรียนใช้?",
  copy: "คัดลอกข้อความส่ง ผอ.",
  copied: "คัดลอกแล้ว ✓",
  shareLine: "ส่งให้ ผอ.",
  /** The one accordion at the end, closed at first, opened for printing. */
  detailsTitle: "รายละเอียด & คำถามที่พบบ่อย",
  benefitsDetailTitle: "สิ่งที่ครูได้",
  averageTitle: "ราคาเฉลี่ยต่อคน",
  tableHead: { plan: "จำนวนครู", regular: "ราคาปกติ", pilot: "ราคานำร่อง", each: "เฉลี่ยต่อครู/ปี" },
  stepsDetailTitle: "ขั้นตอนโดยละเอียด (ใช้ก่อน จ่ายทีหลัง)",
  documentsTitle: "เอกสารที่ออกให้",
  documents: ["ใบเสนอราคา", "ใบส่งของ/ใบแจ้งหนี้", "ใบเสร็จรับเงิน", "สำเนาทะเบียนพาณิชย์"],
  documentsIssuer: "ในนาม \"ใบงานและสื่อการสอน by ครูอรรี่\" / Kru Aorry Education",
  paidTitle: "จ่าย Teacher Pro เองไปแล้ว?",
  paidBody: "เมื่อโรงเรียนซื้อแพ็ก บัญชีของคุณครูจะย้ายเข้าแพ็กโรงเรียน และต่อเวลาที่เหลือให้ ไม่เสียสิทธิ์ที่จ่ายไปแล้ว",
  conditionsTitle: "เงื่อนไขแพ็ก",
  conditions: [
    "ครูทดลอง Teacher Pro ฟรี 7 วันได้ก่อนตัดสินใจ",
    "ใช้งาน 12 เดือน นับจากวันเปิดสิทธิ์",
    "ครูย้ายเข้า–ออก สลับชื่อได้ ไม่เกินจำนวนที่นั่ง",
    "แพ็กไม่จำกัด ใช้ได้เฉพาะครูในโรงเรียนนั้น",
    "ครูที่สมัครรายคนอยู่แล้ว ย้ายเข้าแพ็กได้ และต่อเวลาที่เหลือให้",
    "หมดอายุแล้วไม่ต่อ บัญชีกลับเป็นสมาชิกฟรี ผลงานไม่หาย",
  ],
  faqTitle: "คำถามที่พบบ่อย",
  faq: [
    { q: "ต้องติดตั้งโปรแกรมไหม", a: "ไม่ต้อง ใช้ผ่านเบราว์เซอร์ได้ทั้งคอม แท็บเล็ต มือถือ และจอทีวีห้องเรียน" },
    { q: "นักเรียนต้องมีบัญชีไหม", a: "ไม่ต้อง นักเรียนเข้าเกมแข่งสดด้วยรหัสห้องหรือสแกน QR" },
    { q: "ใช้วิชาอะไรได้บ้าง", a: "หลายวิชา ตั้งแต่อนุบาลถึง ม.6 และมีชุดติว O-NET / NT / RT" },
    { q: "จ่ายด้วยเงินงบประมาณได้ไหม", a: "ได้ มีเอกสารสำหรับงานพัสดุครบ" },
    { q: "หักภาษี ณ ที่จ่ายได้ไหม", a: "ได้ ยอดตั้งแต่ 10,000 บาทหัก 1% และออกหนังสือรับรองในนามผู้ประกอบการ" },
    { q: "ครูที่จ่ายรายคนแล้วเสียเปรียบไหม", a: "ไม่เสียเปรียบ ย้ายเข้าแพ็กโรงเรียนได้ และต่อเวลาที่เหลือให้" },
    { q: "ลองก่อนได้ไหม", a: "ได้ ครูแต่ละคนทดลอง Teacher Pro ฟรี 7 วัน ไม่ตัดเงินอัตโนมัติ" },
    { q: "โรงเรียนเอกชน / สถาบันกวดวิชาซื้อได้ไหม", a: "ได้ ราคาเดียวกัน โอนแล้วเปิดสิทธิ์ภายใน 1 วันทำการ" },
    { q: "สถาบันกวดวิชานำใบงานไปทำชีทได้ไหม", a: "ใช้สอนและแจกนักเรียนของสถาบันได้ · ห้ามขายแยก ห้ามรวมเล่มขาย ห้ามลบโลโก้ KruAorry · ห้ามส่งต่อนอกสถาบัน" },
  ],
  faqMore: "มีคำถามอื่น ถามครูอรรี่ทาง LINE",
  contactTitle: "ติดต่อขอใบเสนอราคา",
  contactName: "ครูอรรี่ · KruAorry Education",
  addFriend: `เพิ่มเพื่อน LINE ${SCHOOL_LINE_ID}`,
  sticky: "ทัก LINE ขอใบเสนอราคา",
} as const;

/** The ready-made message for the principal, with the per-teacher range from the prices above. */
export function principalMessage(pilotOpen = SCHOOL_PILOT_OPEN): string {
  return [
    "เรียน ท่าน ผอ. ค่ะ/ครับ",
    `ขอเสนอ KruAorry.com เว็บเกมและสื่อการสอนที่ครูใช้ในห้องเรียน มีแพ็กโรงเรียนให้ครูทุกคนใช้ได้ทั้งปี เฉลี่ยคนละ ${perTeacherRange(defaultPriceKind(pilotOpen), pilotOpen)} บาท ใช้ก่อนจ่ายทีหลังตามขั้นตอนพัสดุ รายละเอียดอยู่ที่ kruaorry.com/school สอบถาม/ขอใบเสนอราคาได้ที่ LINE ${SCHOOL_LINE_ID} ค่ะ/ครับ`,
  ].join("\n");
}
