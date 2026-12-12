// member-emails — decision logic and email texts, free of Deno/npm imports so they can be unit-tested with fakes
// (src/lib/__tests__/memberEmailsLogic.test.ts). index.ts wires the real Supabase / Resend calls.
//
// Delivery model (migration 094, same shape as 085):
// - The queue is public.member_email_outbox. A row is leased by claim_member_emails (which itself refuses lifecycle rows when
//   the switch is off or outside 08:00-20:59 Bangkok), so two runs at once never send the same row.
// - Before every lifecycle email the condition is checked again (lifecycle_email_still_due): not paid yet, not opted out, still
//   inside its time window... If it no longer holds the row is cancelled and nothing is sent.
// - "Sent" = Resend accepted the request (Idempotency-Key = dedupe_key). 429 = defer: not sent, no attempt used.
// - Transactional rows (request_approved, grant_notice) and test rows do not depend on the switch or the hour.

export const SUPPORT_EMAIL = "hello@kruaorry.com";
export const TEST_PREFIX = "[ทดสอบ] ";
export const PLACEHOLDER_TOKEN = "00000000-0000-4000-8000-000000000000";

export type EmailKind =
  | "request_approved" | "grant_notice"
  | "trial_welcome" | "trial_mid" | "trial_expired" | "trial_last" | "request_nudge1" | "request_nudge2";

export type QueueRow = {
  id: string;
  kind: EmailKind;
  category: "transactional" | "lifecycle";
  user_id: string | null;
  to_email: string;
  payload: Record<string, unknown>;
  dedupe_key: string;
  is_test: boolean;
  attempts: number;
  unsubscribe_token: string | null;
  full_name: string | null;
};

export type RenderOptions = { site: string; thaiDate: (ts: string) => string };

export type Rendered = { subject: string; text: string };

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const baht = (n: number) => n.toLocaleString("en-US");

export function unsubscribeUrl(site: string, token: string | null): string {
  return `${site}/email-preferences?token=${token ?? PLACEHOLDER_TOKEN}`;
}

export function oneClickUnsubscribeUrl(site: string, token: string | null): string {
  return `${site}/api/email/unsubscribe?token=${token ?? PLACEHOLDER_TOKEN}`;
}

const SIGN = "ครูอรรี่ · KruAorry.com";
const ASK = "สอบถาม: ตอบกลับอีเมลนี้ หรือ LINE @202btsbl";

/** Context only the database can give for the transactional email about an approved request. */
export type ApprovedContext = { planLabel: string; periodEnd: string | null; reference: string; amountThb: number | null };

/**
 * The subject and plain-text body of one queued email. null = the data needed is missing (for example the
 * price could not be read): the email must not be sent.
 */
export function renderEmail(row: Pick<QueueRow, "kind" | "payload" | "unsubscribe_token" | "is_test">, opts: RenderOptions, approved?: ApprovedContext | null): Rendered | null {
  const { site, thaiDate } = opts;
  const p = row.payload;
  const optOut = `\nไม่ต้องการรับอีเมลแนะนำแบบนี้: ${unsubscribeUrl(site, row.unsubscribe_token)}`;
  const monthly = num(p.monthly);
  const yearly = num(p.yearly);
  const trialEnds = str(p.trial_ends);
  let out: Rendered | null = null;

  switch (row.kind) {
    case "request_approved": {
      if (!approved) return null;
      out = {
        subject: `เปิดสิทธิ์ ${approved.planLabel} ให้คุณครูแล้วค่ะ 🎉`,
        text: [
          "สวัสดีค่ะคุณครู 👋",
          "",
          `ครูอรรี่ตรวจการชำระเงินเรียบร้อย และเปิดสิทธิ์ ${approved.planLabel} ให้แล้วค่ะ`,
          ...(approved.periodEnd ? [`ใช้ได้ถึงวันที่ ${thaiDate(approved.periodEnd)}`] : []),
          `เลขอ้างอิง ${approved.reference}${approved.amountThb != null ? ` · ยอด ${baht(approved.amountThb)} บาท` : ""}`,
          "",
          `เริ่มใช้งาน: ${site}/app`,
          "",
          "ไม่ตัดเงินอัตโนมัติ ก่อนหมดอายุจะมีข้อความเตือนล่วงหน้าค่ะ",
          "ขอบคุณที่สนับสนุน KruAorry นะคะ 💜",
          "",
          SIGN,
          ASK,
        ].join("\n"),
      };
      break;
    }
    case "grant_notice": {
      const reason = str(p.reason_line);
      const until = str(p.period_end);
      if (!reason || !until) return null;
      out = {
        subject: "คุณครูได้รับสิทธิ์ Teacher Pro แล้วค่ะ 🎉",
        text: [
          "สวัสดีค่ะคุณครู 👋",
          "",
          reason,
          `ตอนนี้บัญชีของคุณครูใช้ Teacher Pro ได้ครบทุกอย่าง ถึงวันที่ ${thaiDate(until)}`,
          "",
          `เริ่มใช้งาน: ${site}/app`,
          "เข้าสู่ระบบด้วยอีเมลนี้ได้เลย ไม่มีค่าใช้จ่ายเพิ่มค่ะ",
          "",
          SIGN,
          ASK,
        ].join("\n"),
      };
      break;
    }
    case "trial_welcome": {
      if (!trialEnds) return null;
      out = {
        subject: "เริ่มใช้ Teacher Pro: 3 อย่างที่ลองได้ในคาบถัดไป 🎮",
        text: [
          "สวัสดีค่ะคุณครู 👋 ครูอรรี่เองค่ะ",
          "",
          `ตอนนี้คุณครูใช้ Teacher Pro ได้ครบทุกอย่าง ถึงวันที่ ${thaiDate(trialEnds)}`,
          "ลอง 3 อย่างนี้ในคาบถัดไปได้เลยค่ะ",
          "",
          "1) เกมแข่งสด: เปิดเกมขึ้นจอ ให้นักเรียนตอบผ่านมือถือพร้อมกัน",
          "2) การบ้านออนไลน์: ส่งลิงก์ให้นักเรียนทำที่บ้าน เห็นคะแนนทันที",
          "3) ไวท์บอร์ดครู: เขียนสอนหน้าห้อง ใส่รูปและตารางได้",
          "",
          `เริ่มที่นี่: ${site}/app`,
          "",
          "ติดตรงไหน ตอบกลับอีเมลนี้ หรือทัก LINE @202btsbl ได้เลยค่ะ 💜",
          SIGN,
        ].join("\n") + optOut,
      };
      break;
    }
    case "trial_mid": {
      if (!trialEnds) return null;
      out = {
        subject: "ยังไม่ได้ลองเกมแข่งสด? ใช้แค่ 10 นาทีในคาบพรุ่งนี้ 🏁",
        text: [
          "สวัสดีค่ะคุณครู 👋",
          "",
          `สิทธิ์ทดลอง Teacher Pro ของคุณครูใช้ได้ถึงวันที่ ${thaiDate(trialEnds)}`,
          "ก่อนหมดเวลา ครูอรรี่ชวนลองเกมแข่งสดสักครั้งค่ะ นักเรียนเข้าเล่นจากมือถือได้เลย ไม่ต้องสมัครบัญชี",
          "",
          "วิธีเริ่ม:",
          "1) เปิดหน้าเกมแข่งสด แล้วกด \"ลองชุดตัวอย่าง\" (หรือ \"สร้างชุดคำถามใหม่\")",
          "2) กด \"เริ่มเกม\" ที่ชุดคำถาม แล้วเปิดหน้าจอนี้บนโปรเจกเตอร์",
          "3) นักเรียนใส่รหัสห้อง 6 หลักกับชื่อเล่นบนมือถือ ครบแล้วกด \"เริ่มเกม\" ได้เลยค่ะ",
          "",
          `เริ่มที่นี่: ${site}/app/live`,
          "",
          SIGN,
        ].join("\n") + optOut,
      };
      break;
    }
    case "trial_expired": {
      if (monthly == null || yearly == null) return null;
      out = {
        subject: "สิทธิ์ทดลอง Teacher Pro หมดแล้ว ใช้ต่อได้ง่าย ๆ ค่ะ 💜",
        text: [
          "สวัสดีค่ะคุณครู 👋",
          "",
          "สิทธิ์ทดลอง Teacher Pro ของคุณครูหมดแล้วค่ะ ⏰",
          "เกมและผลงานที่สร้างไว้ยังอยู่ครบ บัญชีกลับเป็นสมาชิกฟรี และไม่มีการตัดเงินอัตโนมัติ",
          "",
          "ถ้าอยากใช้ต่อ",
          `• รายเดือน ${baht(monthly)} บาท`,
          `• รายปี ${baht(yearly)} บาท`,
          "",
          `สมัครต่อ: ${site}/membership`,
          "สแกน QR โอนเงิน แล้วอัปโหลดสลิปในเว็บได้เลย ไม่ต้องแอดไลน์ค่ะ",
          "",
          SIGN,
          ASK,
        ].join("\n") + optOut,
      };
      break;
    }
    case "trial_last": {
      if (monthly == null || yearly == null) return null;
      out = {
        subject: "ผลงานของคุณครูยังอยู่ครบ กลับมาใช้ Pro ได้ทุกเมื่อค่ะ",
        text: [
          "สวัสดีค่ะคุณครู 👋",
          "",
          "ครูอรรี่แวะมาบอกเป็นครั้งสุดท้ายค่ะ 😊",
          "เกมและผลงานที่คุณครูสร้างไว้ช่วงทดลองยังอยู่ครบในบัญชี",
          "",
          "ถ้าอยากกลับมาใช้เกมแข่งสด การบ้านออนไลน์ และสื่อ Pro ทั้งหมด",
          `สมัครได้ที่ ${site}/membership`,
          `รายเดือน ${baht(monthly)} บาท · รายปี ${baht(yearly)} บาท · ไม่ตัดเงินอัตโนมัติ`,
          "",
          "ถ้ายังไม่สะดวก ใช้สมาชิกฟรีต่อได้ตามปกติค่ะ",
          "ขอถามสั้น ๆ ข้อเดียว: อะไรทำให้ยังไม่สมัครต่อคะ ตอบกลับอีเมลนี้ได้เลย ครูอรรี่อ่านทุกฉบับค่ะ 💜",
          "",
          SIGN,
        ].join("\n") + optOut,
      };
      break;
    }
    case "request_nudge1":
    case "request_nudge2": {
      const plan = str(p.plan);
      const reference = str(p.reference);
      const amount = num(p.amount);
      if (!plan || !reference) return null;
      out = row.kind === "request_nudge1"
        ? {
            subject: `คำขอ ${plan} ของคุณครูยังรออยู่ค่ะ (${reference})`,
            text: [
              "สวัสดีค่ะคุณครู 👋",
              "",
              `คุณครูกดขอสมัคร ${plan} ไว้${amount != null ? ` (ยอด ${baht(amount)} บาท · เลขอ้างอิง ${reference})` : ` (เลขอ้างอิง ${reference})`}`,
              "แต่ระบบยังไม่ได้รับสลิปค่ะ เลยแวะมาบอกเผื่อติดขั้นตอนตรงไหน",
              "",
              "ทำต่อได้ใน 2 ขั้น",
              `1) เปิด ${site}/membership แล้วสแกน QR โอนเงิน`,
              "2) อัปโหลดสลิปในหน้าเดียวกัน ไม่ต้องแอดไลน์",
              "",
              "ถ้าโอนแล้วแต่อัปโหลดไม่ได้ ตอบกลับอีเมลนี้พร้อมแนบสลิปได้เลยค่ะ 💜",
              "",
              `${SIGN} · LINE @202btsbl`,
            ].join("\n") + optOut,
          }
        : {
            subject: `ยังสนใจ ${plan} อยู่ไหมคะ (${reference})`,
            text: [
              "สวัสดีค่ะคุณครู 👋",
              "",
              `คำขอสมัคร ${plan} ของคุณครู (เลขอ้างอิง ${reference}) ยังเปิดรออยู่ค่ะ`,
              `ถ้ายังสนใจ ทำต่อได้ที่ ${site}/membership ใช้เวลาไม่ถึง 2 นาที`,
              "",
              "ถ้าเปลี่ยนใจแล้วไม่เป็นไรเลยค่ะ ไม่ต้องทำอะไร ครูอรรี่จะไม่ส่งอีเมลเรื่องคำขอนี้อีก",
              "มีคำถามเรื่องราคาหรือการใช้งาน ตอบกลับอีเมลนี้ได้เลยค่ะ 💜",
              "",
              `${SIGN} · LINE @202btsbl`,
            ].join("\n") + optOut,
          };
      break;
    }
    default:
      return null;
  }
  if (out && row.is_test) out = { ...out, subject: TEST_PREFIX + out.subject };
  return out;
}

export type SendResult = { status: "ok" } | { status: "rate_limited" } | { status: "error"; note: string };

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
  /** Lifecycle emails carry List-Unsubscribe (one click); transactional ones do not. */
  unsubscribe: { mailto: string; url: string } | null;
};

export type Outcome = "sent" | "retry" | "cancelled" | "defer";

export interface QueueDeps {
  /** Rows leased for this run (the database already refused lifecycle rows when the switch is off or it is the wrong hour). */
  claim(limit: number): Promise<QueueRow[]>;
  finish(id: string, outcome: Outcome, note: string | null): Promise<void>;
  /** Re-check of a lifecycle row's condition (paid? opted out? window?). */
  stillDue(dedupeKey: string): Promise<boolean>;
  approvedContext(row: QueueRow): Promise<ApprovedContext | null>;
  send(email: OutgoingEmail): Promise<SendResult>;
  emailEnabled: boolean;
}

export const MAX_PER_RUN = 40;

export type RunSummary = { claimed: number; sent: number; cancelled: number; retried: number; deferred: number; skippedNoProvider: boolean };

export async function processQueue(deps: QueueDeps, opts: RenderOptions): Promise<RunSummary> {
  const summary: RunSummary = { claimed: 0, sent: 0, cancelled: 0, retried: 0, deferred: 0, skippedNoProvider: false };
  // No provider configured: do not even lease rows (nothing is lost, they wait).
  if (!deps.emailEnabled) return { ...summary, skippedNoProvider: true };
  const rows = await deps.claim(MAX_PER_RUN);
  summary.claimed = rows.length;
  let rateLimited = false;
  for (const row of rows) {
    if (rateLimited) {
      // Resend said 429 earlier in this run: give the rest back untouched for the next round.
      await deps.finish(row.id, "defer", "rate_limited_earlier_in_run");
      summary.deferred++;
      continue;
    }
    try {
      if (row.category === "lifecycle" && !row.is_test && !(await deps.stillDue(row.dedupe_key))) {
        await deps.finish(row.id, "cancelled", "no_longer_due");
        summary.cancelled++;
        continue;
      }
      const approved = row.kind === "request_approved" ? await deps.approvedContext(row) : null;
      const rendered = renderEmail(row, opts, approved);
      if (!rendered) {
        await deps.finish(row.id, "cancelled", "missing_data");
        summary.cancelled++;
        continue;
      }
      const isLifecycle = row.category === "lifecycle";
      const result = await deps.send({
        to: row.to_email,
        subject: rendered.subject,
        text: rendered.text,
        idempotencyKey: row.dedupe_key,
        unsubscribe: isLifecycle
          ? { mailto: `mailto:${SUPPORT_EMAIL}?subject=unsubscribe`, url: oneClickUnsubscribeUrl(opts.site, row.unsubscribe_token) }
          : null,
      });
      if (result.status === "ok") {
        await deps.finish(row.id, "sent", null);
        summary.sent++;
      } else if (result.status === "rate_limited") {
        rateLimited = true;
        await deps.finish(row.id, "defer", "rate_limited");
        summary.deferred++;
      } else {
        await deps.finish(row.id, "retry", result.note);
        summary.retried++;
      }
    } catch (e) {
      await deps.finish(row.id, "retry", `error:${String(e).slice(0, 120)}`);
      summary.retried++;
    }
  }
  return summary;
}

/** Bangkok is UTC+7 all year. */
export function bangkokHour(now: number): number {
  return new Date(now + 7 * 3600_000).getUTCHours();
}

/** Slip cleanup runs once a day, in the 03:xx run. */
export function isCleanupHour(now: number): boolean {
  return bangkokHour(now) === 3;
}
