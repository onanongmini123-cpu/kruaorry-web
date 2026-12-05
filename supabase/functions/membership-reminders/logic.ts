// membership-reminders — decision logic, free of Deno/npm imports so it can be unit-tested with fakes
// (src/lib/__tests__/membershipReminderLogic.test.ts). index.ts wires the real Supabase/LINE/Resend calls.
//
// Delivery model (085):
// - One row per (subscription, threshold, period_end) in membership_reminders_sent.
// - A run must first take a short lease on the row (claim_membership_reminder). Only one run can hold
//   the lease, so two runs at the same time never send the same reminder twice.
// - Each channel (LINE / email) has its own "sent at". A channel is marked only after the provider
//   accepted the request, so a failed channel is retried on a later run while a channel that already
//   succeeded is never sent again. Provider idempotency keys cover a crash between send and mark.
// - The lease is released at the end (finish). Attempts are capped; a stale lease expires by itself.

export const DAY_MS = 24 * 60 * 60 * 1000;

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

export interface ReminderDeps {
  /** Takes the lease. null = another run holds it, it is already complete, or attempts are used up. */
  claim(key: ReminderKey): Promise<ClaimState | null>;
  /** Records that the provider accepted this channel. Never un-marks. */
  markSent(key: ReminderKey, channel: Channel): Promise<void>;
  /** Releases the lease; completed = every reachable channel has been sent. */
  finish(key: ReminderKey, completed: boolean, error: string | null): Promise<void>;
  /** True when the member now holds an active paid (non-trial) membership. */
  hasPaidMembership(userId: string): Promise<boolean>;
  contact(sub: ReminderSub): Promise<{ name: string | null; email: string | null; lineUserId: string | null; planName: string; renewalPrice: number | null }>;
  /** Whether the email provider is configured at all (no key = email is not a reachable channel). */
  emailEnabled: boolean;
  sendLine(to: string, text: string, idempotencyKey: string): Promise<boolean>;
  sendEmail(to: string, subject: string, text: string, idempotencyKey: string): Promise<boolean>;
}

export function thresholdsFor(sub: Pick<ReminderSub, "source" | "billing_interval">): number[] {
  if (sub.source === "trial") return [1];
  if (sub.billing_interval === "month") return [3, 1];
  if (sub.billing_interval === "year") return [7, 1];
  return [];
}

/** เกณฑ์ที่ควรเตือนวันนี้ = เกณฑ์ที่เล็กที่สุดที่ daysLeft <= เกณฑ์ (ไม่ส่งเกณฑ์ใหญ่ซ้อนถ้าพลาดไปแล้ว) */
export function dueThreshold(daysLeft: number, thresholds: number[]): number | null {
  const due = thresholds.filter((t) => daysLeft <= t);
  return due.length ? Math.min(...due) : null;
}

export function idempotencyKey(key: ReminderKey, channel: Channel): string {
  return `reminder:${key.subscriptionId}:${key.threshold}:${key.periodEnd}:${channel}`;
}

export type ReminderOutcome =
  | { status: "not_due" }
  | { status: "skipped_paid" }
  | { status: "not_claimed" }
  | { status: "done"; firstAttempt: boolean; sentNow: Channel[]; sentEver: Channel[]; pending: Channel[]; ownerLine: string };

export function reminderText(input: { isTrial: boolean; daysLeft: number; until: string; planName: string; renewalPrice: number | null; site: string }): { subject: string; body: string } {
  const { isTrial, daysLeft, until, planName, renewalPrice, site } = input;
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
  const daysLeft = Math.ceil((new Date(sub.current_period_end).getTime() - now) / DAY_MS);
  const threshold = dueThreshold(daysLeft, thresholdsFor(sub));
  if (threshold === null) return { status: "not_due" };

  const isTrial = sub.source === "trial";
  // A trial whose member has since paid gets no "trial ending" reminder (activation normally cancels
  // the trial row; this also covers any row left active by mistake).
  if (isTrial && await deps.hasPaidMembership(sub.user_id)) return { status: "skipped_paid" };

  const key: ReminderKey = { subscriptionId: sub.id, threshold, periodEnd: sub.current_period_end };
  const state = await deps.claim(key);
  if (!state) return { status: "not_claimed" };

  const sentNow: Channel[] = [];
  let error: string | null = null;
  let reachable: Channel[] = [];
  let contactName: string | null = null;
  let planNameForOwner = sub.plan_id;
  try {
    const c = await deps.contact(sub);
    contactName = c.name;
    planNameForOwner = c.planName;
    reachable = [
      ...(c.lineUserId ? ["line" as const] : []),
      ...(c.email && deps.emailEnabled ? ["email" as const] : []),
    ];
    const { subject, body } = reminderText({
      isTrial, daysLeft, until: format.until(sub.current_period_end), planName: c.planName, renewalPrice: c.renewalPrice, site: format.site,
    });

    if (reachable.includes("line") && !state.line_sent_at) {
      if (await deps.sendLine(c.lineUserId as string, body, idempotencyKey(key, "line"))) {
        await deps.markSent(key, "line");
        sentNow.push("line");
      } else error = "line_failed";
    }
    if (reachable.includes("email") && !state.email_sent_at) {
      if (await deps.sendEmail(c.email as string, subject, body, idempotencyKey(key, "email"))) {
        await deps.markSent(key, "email");
        sentNow.push("email");
      } else error = error ? `${error},email_failed` : "email_failed";
    }
  } catch (e) {
    error = String(e).slice(0, 200);
  }

  const sentEver: Channel[] = [
    ...((state.line_sent_at || sentNow.includes("line")) ? ["line" as const] : []),
    ...((state.email_sent_at || sentNow.includes("email")) ? ["email" as const] : []),
  ];
  const pending = reachable.filter((c) => !sentEver.includes(c));
  const completed = error === null && pending.length === 0;
  await deps.finish(key, completed, error);

  const ch = sentEver.map((c) => (c === "line" ? "LINE" : "อีเมล")).join("+") || "ยังติดต่อไม่ได้";
  const ownerLine = `• ${contactName?.trim() || "(ไม่ระบุชื่อ)"} · ${isTrial ? "ทดลอง" : planNameForOwner} · เหลือ ${daysLeft} วัน · ${ch}${pending.length ? " (จะลองส่งใหม่)" : ""}`;
  return { status: "done", firstAttempt: state.attempts <= 1, sentNow, sentEver, pending, ownerLine };
}
