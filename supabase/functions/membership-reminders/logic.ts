// membership-reminders — decision logic, free of Deno/npm imports so it can be unit-tested with fakes
// (src/lib/__tests__/membershipReminderLogic.test.ts). index.ts wires the real Supabase/LINE/Resend calls.
//
// Delivery model (085):
// - Runs every hour (cron minute 7) but only messages customers 08:00–20:59 Bangkok time.
// - One row per (subscription, threshold, period_end) in membership_reminders_sent.
// - A run must take a short lease on the row (claim_membership_reminder) before sending, so two runs at
//   the same time never send the same reminder twice.
// - Each channel (LINE / email) has its own "sent at", written only after the provider accepted the
//   request: a failed channel is retried later (RETRY_DELAYS_S, max MAX_ATTEMPTS) while a channel that
//   succeeded is never sent again. Provider idempotency keys cover a crash between send and record.
// - Unreachable (no email, LINE not linked, provider not configured): nothing is recorded as sent, the
//   reason is stored (note_membership_reminder_unreachable) and no attempt is used, so it is sent as soon
//   as a channel becomes available.
// - "Sent" = the provider accepted the request. It does not prove the message reached the inbox.

export const DAY_MS = 24 * 60 * 60 * 1000;
export const HOUR_MS = 60 * 60 * 1000;
export const MAX_ATTEMPTS = 4;
/** Wait before the 2nd, 3rd and 4th attempt (seconds). */
export const RETRY_DELAYS_S = [3600, 2 * 3600, 4 * 3600];
/** Customers are only messaged between these Bangkok hours (inclusive start, exclusive end). */
export const SEND_HOURS_BKK = { from: 8, to: 21 };
/** Hard cap on reminders handled in one run (keeps one invocation small). */
export const MAX_PER_RUN = 100;

export type Channel = "line" | "email";

export type ReminderSub = {
  id: string;
  user_id: string;
  plan_id: string;
  source: string;
  billing_interval: string;
  current_period_end: string;
  approved_from_request_id: string | null;
};

export type ClaimState = { line_sent_at: string | null; email_sent_at: string | null; attempts: number };

export type ReminderKey = { subscriptionId: string; threshold: number; periodEnd: string };

export type TrialPrices = { monthly: number; yearly: number };

export type Contact = {
  name: string | null; email: string | null; lineUserId: string | null; planName: string; renewalPrice: number | null;
  /** Teacher Pro prices read from the plans table (trial reminder only). null / missing = use the older wording. */
  trialPrices?: TrialPrices | null;
};

export type KnownRow = { completed: boolean; attempts: number; nextAttemptAt: string | null; claimedUntil: string | null };

export interface ReminderDeps {
  /** Row already stored for this reminder (prefetched once per run), to skip work without extra queries. */
  known(key: ReminderKey): KnownRow | null;
  /** Takes the lease. null = complete, attempts used up, not yet time to retry, or another run holds it. */
  claim(key: ReminderKey, maxAttempts: number): Promise<ClaimState | null>;
  /** Records that the provider accepted this channel. Never un-marks. */
  markSent(key: ReminderKey, channel: Channel): Promise<void>;
  /** Releases the lease. Not completed → retried after retryAfterSeconds. note = reasons, kept for review. */
  finish(key: ReminderKey, completed: boolean, note: string | null, retryAfterSeconds: number): Promise<void>;
  /** No channel can be used right now: store the reason only (not sent, no attempt used). */
  noteUnreachable(key: ReminderKey, reason: string): Promise<void>;
  /** True when the member now holds an active paid (non-trial) membership. */
  hasPaidMembership(userId: string): Promise<boolean>;
  contact(sub: ReminderSub): Promise<Contact>;
  /** Whether the email provider is configured (no key = email is not a usable channel right now). */
  emailEnabled: boolean;
  /** Whether LINE is configured (no token = LINE is not a usable channel right now). */
  lineEnabled: boolean;
  sendLine(to: string, text: string, idempotencyKey: string): Promise<boolean>;
  sendEmail(to: string, subject: string, text: string, idempotencyKey: string): Promise<boolean>;
}

export function thresholdsFor(sub: Pick<ReminderSub, "source" | "billing_interval">): number[] {
  if (sub.source === "trial") return [1];
  if (sub.billing_interval === "month") return [3, 1];
  if (sub.billing_interval === "year") return [7, 1];
  return [];
}

/** เกณฑ์ที่ควรเตือนตอนนี้ = เกณฑ์ที่เล็กที่สุดที่ daysLeft <= เกณฑ์ (ไม่ส่งเกณฑ์ใหญ่ซ้อนถ้าพลาดไปแล้ว) */
export function dueThreshold(daysLeft: number, thresholds: number[]): number | null {
  const due = thresholds.filter((t) => daysLeft <= t);
  return due.length ? Math.min(...due) : null;
}

/** Bangkok is UTC+7 all year. */
export function bangkokHour(now: number): number {
  return new Date(now + 7 * HOUR_MS).getUTCHours();
}

export function isCustomerSendHour(now: number): boolean {
  const h = bangkokHour(now);
  return h >= SEND_HOURS_BKK.from && h < SEND_HOURS_BKK.to;
}

export function retryDelaySeconds(attemptsSoFar: number): number {
  return RETRY_DELAYS_S[Math.min(Math.max(attemptsSoFar, 1), RETRY_DELAYS_S.length) - 1];
}

export function idempotencyKey(key: ReminderKey, channel: Channel): string {
  return `reminder:${key.subscriptionId}:${key.threshold}:${key.periodEnd}:${channel}`;
}

/** Which channels can be used right now, and why the others cannot. */
export function usableChannels(c: Contact, deps: Pick<ReminderDeps, "emailEnabled" | "lineEnabled">): { usable: Channel[]; reasons: string[] } {
  const usable: Channel[] = [];
  const reasons: string[] = [];
  if (!c.lineUserId) reasons.push("line:not_linked");
  else if (!deps.lineEnabled) reasons.push("line:provider_not_configured");
  else usable.push("line");
  if (!c.email) reasons.push("email:no_address");
  else if (!deps.emailEnabled) reasons.push("email:provider_not_configured");
  else usable.push("email");
  return { usable, reasons };
}

export type ReminderOutcome =
  | { status: "not_due" }
  | { status: "skipped_paid" }
  | { status: "unreachable"; reasons: string[] }
  | { status: "not_claimed" }
  | { status: "done"; completed: boolean; sentNow: Channel[]; sentEver: Channel[]; pending: Channel[]; note: string | null };

export function reminderText(input: { isTrial: boolean; daysLeft: number; until: string; planName: string; renewalPrice: number | null; site: string; trialPrices?: TrialPrices | null }): { subject: string; body: string } {
  const { isTrial, daysLeft, until, planName, renewalPrice, site, trialPrices } = input;
  if (isTrial && trialPrices && trialPrices.monthly > 0 && trialPrices.yearly > 0) {
    return {
      subject: "สิทธิ์ทดลอง Teacher Pro ใกล้หมดแล้วค่ะ",
      body: [
        `⏰ สิทธิ์ทดลอง Teacher Pro ของคุณครูจะหมดในอีก ${daysLeft} วัน (${until})`,
        `ใช้ต่อได้: รายเดือน ${trialPrices.monthly.toLocaleString("en-US")} บาท หรือรายปี ${trialPrices.yearly.toLocaleString("en-US")} บาท`,
        `สมัครต่อ: ${site}/membership`,
        "ไม่ตัดเงินอัตโนมัติ เกมและผลงานที่สร้างไว้ยังอยู่ครบค่ะ 💜",
      ].join("\n"),
    };
  }
  if (isTrial) {
    return {
      subject: "ทดลองใช้ KruAorry ใกล้หมดแล้ว",
      body: `⏰ ทดลองใช้ KruAorry จะหมดในอีก ${daysLeft} วัน (${until})\nถ้าชอบ สมัครต่อได้ที่ ${site}/membership 💜`,
    };
  }
  return {
    subject: `สิทธิ์ ${planName} ใกล้หมดอายุ`,
    body: `⏰ สิทธิ์ ${planName} ของคุณจะหมดในอีก ${daysLeft} วัน (${until})${renewalPrice ? `\nต่ออายุ ${renewalPrice} บาท` : ""}\nต่ออายุได้ที่ ${site}/membership ขอบคุณที่ใช้ KruAorry นะคะ 💜`,
  };
}

export async function processReminder(
  deps: ReminderDeps,
  sub: ReminderSub,
  now: number,
  format: { until: (ts: string) => string; site: string },
): Promise<ReminderOutcome> {
  const msLeft = new Date(sub.current_period_end).getTime() - now;
  if (!(msLeft > 0)) return { status: "not_due" };
  const daysLeft = Math.ceil(msLeft / DAY_MS);
  const threshold = dueThreshold(daysLeft, thresholdsFor(sub));
  if (threshold === null) return { status: "not_due" };

  const key: ReminderKey = { subscriptionId: sub.id, threshold, periodEnd: sub.current_period_end };
  // Cheap skip before any lookup: finished, out of attempts, waiting for its retry time, or leased.
  const row = deps.known(key);
  if (row && (row.completed || row.attempts >= MAX_ATTEMPTS
    || (row.nextAttemptAt && Date.parse(row.nextAttemptAt) > now)
    || (row.claimedUntil && Date.parse(row.claimedUntil) > now))) {
    return { status: "not_claimed" };
  }
  const isTrial = sub.source === "trial";
  // A trial whose member has since paid gets no "trial ending" reminder (activation normally cancels
  // the trial row; this also covers any row left active by mistake).
  if (isTrial && await deps.hasPaidMembership(sub.user_id)) return { status: "skipped_paid" };
  const contact = await deps.contact(sub);
  const { usable, reasons } = usableChannels(contact, deps);
  if (usable.length === 0) {
    await deps.noteUnreachable(key, reasons.join(";"));
    return { status: "unreachable", reasons };
  }

  const state = await deps.claim(key, MAX_ATTEMPTS);
  if (!state) return { status: "not_claimed" };

  const sentNow: Channel[] = [];
  const notes = [...reasons];
  try {
    const { subject, body } = reminderText({
      isTrial, daysLeft, until: format.until(sub.current_period_end), planName: contact.planName, renewalPrice: contact.renewalPrice, site: format.site, trialPrices: contact.trialPrices ?? null,
    });
    if (usable.includes("line") && !state.line_sent_at) {
      if (await deps.sendLine(contact.lineUserId as string, body, idempotencyKey(key, "line"))) {
        await deps.markSent(key, "line");
        sentNow.push("line");
      } else notes.push("line:send_failed");
    }
    if (usable.includes("email") && !state.email_sent_at) {
      if (await deps.sendEmail(contact.email as string, subject, body, idempotencyKey(key, "email"))) {
        await deps.markSent(key, "email");
        sentNow.push("email");
      } else notes.push("email:send_failed");
    }
  } catch (e) {
    notes.push(`error:${String(e).slice(0, 120)}`);
  }

  const sentEver: Channel[] = [
    ...((state.line_sent_at || sentNow.includes("line")) ? ["line" as const] : []),
    ...((state.email_sent_at || sentNow.includes("email")) ? ["email" as const] : []),
  ];
  const pending = usable.filter((c) => !sentEver.includes(c));
  // Complete only when something actually reached a provider and nothing usable is still owed.
  const completed = sentEver.length > 0 && pending.length === 0;
  const note = notes.length ? notes.join(";") : null;
  await deps.finish(key, completed, note, retryDelaySeconds(state.attempts));
  return { status: "done", completed, sentNow, sentEver, pending, note };
}

/** Thai labels for stored reasons, for the owner's summary. */
export function reasonLabel(note: string | null): string {
  if (!note) return "";
  const map: Record<string, string> = {
    "line:not_linked": "ไม่ได้ผูก LINE",
    "line:provider_not_configured": "ยังไม่ตั้งค่า LINE",
    "email:no_address": "ไม่มีอีเมล",
    "email:provider_not_configured": "ยังไม่ตั้งค่าอีเมล",
    "line:send_failed": "ส่ง LINE ไม่สำเร็จ",
    "email:send_failed": "ส่งอีเมลไม่สำเร็จ",
  };
  return note.split(";").map((r) => map[r] ?? (r.startsWith("error:") ? "ระบบขัดข้อง" : r)).join(", ");
}

export type SummaryRow = {
  name: string | null;
  isTrial: boolean;
  planName: string;
  periodEnd: string;
  lineSent: boolean;
  emailSent: boolean;
  note: string | null;
};

/** One line per reminder handled today, so the owner can follow up the ones that did not get through. */
export function ownerSummaryLines(rows: SummaryRow[], until: (ts: string) => string): string[] {
  return rows.map((r) => {
    const ch = [r.lineSent ? "LINE" : null, r.emailSent ? "อีเมล" : null].filter(Boolean).join("+");
    const status = ch ? `ส่งแล้ว ${ch}` : "⚠️ ยังส่งไม่ได้";
    const why = reasonLabel(r.note);
    return `• ${r.name?.trim() || "(ไม่ระบุชื่อ)"} · ${r.isTrial ? "ทดลอง" : r.planName} · หมด ${until(r.periodEnd)} · ${status}${why ? ` (${why})` : ""}`;
  });
}
