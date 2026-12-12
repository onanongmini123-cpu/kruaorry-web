import { describe, expect, it } from "vitest";
import {
  DAY_MS,
  HOUR_MS,
  MAX_ATTEMPTS,
  idempotencyKey,
  isCustomerSendHour,
  ownerSummaryLines,
  processReminder,
  reasonLabel,
  reminderText,
  type Channel,
  type ClaimState,
  type Contact,
  type KnownRow,
  type ReminderDeps,
  type ReminderKey,
  type ReminderSub,
} from "../../../supabase/functions/membership-reminders/logic";

// Fake data only: no LINE or email is ever sent. The fake store mirrors migration 085's SQL rules
// (lease, per-channel sent_at, next_attempt_at, attempt cap, unreachable note without an attempt).

type Row = {
  line_sent_at: string | null; email_sent_at: string | null; attempts: number;
  completed: boolean; leasedUntil: number; nextAttemptAt: number | null; note: string | null; notedAt: number | null;
};

type WorldOpts = {
  line?: boolean[]; email?: boolean[];
  contact?: Partial<Contact>;
  emailEnabled?: boolean; lineEnabled?: boolean; paid?: boolean;
};

function fakeWorld(opts: WorldOpts = {}) {
  const rows = new Map<string, Row>();
  const sends: { channel: Channel; key: string; at: number }[] = [];
  const lineResults = [...(opts.line ?? [])];
  const emailResults = [...(opts.email ?? [])];
  const calls = { contact: 0, claim: 0, note: 0 };
  let clock = 0;
  const id = (k: ReminderKey) => `${k.subscriptionId}|${k.threshold}|${k.periodEnd}`;
  const fresh = (): Row => ({ line_sent_at: null, email_sent_at: null, attempts: 0, completed: false, leasedUntil: 0, nextAttemptAt: null, note: null, notedAt: null });
  const deps: ReminderDeps & { emailEnabled: boolean; lineEnabled: boolean } = {
    known(k): KnownRow | null {
      const r = rows.get(id(k));
      return r ? {
        completed: r.completed, attempts: r.attempts,
        nextAttemptAt: r.nextAttemptAt ? new Date(r.nextAttemptAt).toISOString() : null,
        claimedUntil: r.leasedUntil ? new Date(r.leasedUntil).toISOString() : null,
      } : null;
    },
    async claim(k, max) {
      calls.claim += 1;
      const r = rows.get(id(k)) ?? fresh();
      rows.set(id(k), r);
      if (r.completed || r.attempts >= max || r.leasedUntil > clock || (r.nextAttemptAt !== null && r.nextAttemptAt > clock)) return null;
      r.leasedUntil = clock + 300_000;
      r.attempts += 1;
      return { line_sent_at: r.line_sent_at, email_sent_at: r.email_sent_at, attempts: r.attempts } satisfies ClaimState;
    },
    async markSent(k, channel) {
      const r = rows.get(id(k))!;
      if (channel === "line") r.line_sent_at ??= new Date(clock).toISOString();
      else r.email_sent_at ??= new Date(clock).toISOString();
    },
    async finish(k, completed, note, retryAfterSeconds) {
      const r = rows.get(id(k))!;
      r.leasedUntil = 0;
      r.completed ||= completed;
      r.nextAttemptAt = completed ? null : clock + retryAfterSeconds * 1000;
      r.note = note;
    },
    async noteUnreachable(k, reason) {
      calls.note += 1;
      const r = rows.get(id(k)) ?? fresh();
      rows.set(id(k), r);
      if (!r.completed) { r.note = reason; r.notedAt = clock; }
    },
    async hasPaidMembership() { return opts.paid ?? false; },
    async contact() {
      calls.contact += 1;
      return {
        name: "ครูทดสอบ", email: "teacher@example.com", lineUserId: "U0123456789abcdef0123456789abcdef",
        planName: "Teacher Pro", renewalPrice: 699, ...opts.contact,
      };
    },
    emailEnabled: opts.emailEnabled ?? true,
    lineEnabled: opts.lineEnabled ?? true,
    async sendLine(_to, _text, key) { sends.push({ channel: "line", key, at: clock }); return lineResults.length ? lineResults.shift()! : true; },
    async sendEmail(_to, _subject, _text, key) { sends.push({ channel: "email", key, at: clock }); return emailResults.length ? emailResults.shift()! : true; },
  };
  return {
    deps, rows, sends, calls,
    setClock(t: number) { clock = t; },
    only(): Row { return [...rows.values()][0]; },
  };
}

const fmt = { until: () => "11 ธันวาคม 2569", site: "https://kruaorry.com" };
// 10:00 Bangkok on 10 Dec 2026 (a sending hour)
const NOW = Date.parse("2026-12-10T03:00:00Z");

function sub(over: Partial<ReminderSub> = {}, endsIn = DAY_MS - 60_000): ReminderSub {
  return {
    id: "sub-1", user_id: "user-1", plan_id: "teacher", source: "upgrade_request", billing_interval: "year",
    current_period_end: new Date(NOW + endsIn).toISOString(), approved_from_request_id: "req-1", ...over,
  };
}
const trialSub = (endsAt: number): ReminderSub => ({
  id: "trial-1", user_id: "user-t", plan_id: "teacher", source: "trial", billing_interval: "none",
  current_period_end: new Date(endsAt).toISOString(), approved_from_request_id: null,
});

async function run(w: ReturnType<typeof fakeWorld>, s: ReminderSub, at: number) {
  w.setClock(at);
  return processReminder(w.deps, s, at, fmt);
}

describe("delivery is recorded per channel", () => {
  it("both channels succeed → sent once each; later runs send nothing", async () => {
    const w = fakeWorld();
    expect(await run(w, sub(), NOW)).toMatchObject({ status: "done", completed: true, sentNow: ["line", "email"] });
    expect(await run(w, sub(), NOW + HOUR_MS)).toEqual({ status: "not_claimed" });
    expect(w.sends.map((s) => s.channel)).toEqual(["line", "email"]);
  });

  it("everything fails → nothing recorded as sent, retried after the delay (not before)", async () => {
    const w = fakeWorld({ line: [false], email: [false] });
    expect(await run(w, sub(), NOW)).toMatchObject({ status: "done", completed: false, sentNow: [], note: "line:send_failed;email:send_failed" });
    expect(w.only()).toMatchObject({ line_sent_at: null, email_sent_at: null, completed: false });
    expect(await run(w, sub(), NOW + 30 * 60_000)).toEqual({ status: "not_claimed" });
    expect(await run(w, sub(), NOW + HOUR_MS)).toMatchObject({ status: "done", completed: true, sentNow: ["line", "email"] });
  });

  it("partial success → only the failed channel is sent again", async () => {
    const w = fakeWorld({ line: [true], email: [false] });
    await run(w, sub(), NOW);
    expect(await run(w, sub(), NOW + HOUR_MS)).toMatchObject({ status: "done", completed: true, sentNow: ["email"], sentEver: ["line", "email"] });
    expect(w.sends.map((s) => s.channel)).toEqual(["line", "email", "email"]);
  });

  it("gives up after the attempt cap", async () => {
    const w = fakeWorld({ line: Array(10).fill(false), email: Array(10).fill(false) });
    const s = sub({}, 7 * DAY_MS - HOUR_MS);
    for (let h = 0; h < 48; h += 1) await run(w, s, NOW + h * HOUR_MS);
    expect(w.only().attempts).toBe(MAX_ATTEMPTS);
    expect(w.sends.length).toBe(MAX_ATTEMPTS * 2);
  });

  it("two runs at the same time → only the one holding the lease sends", async () => {
    const w = fakeWorld();
    w.setClock(NOW);
    const [a, b] = await Promise.all([processReminder(w.deps, sub(), NOW, fmt), processReminder(w.deps, sub(), NOW, fmt)]);
    expect([a.status, b.status].sort()).toEqual(["done", "not_claimed"]);
    expect(w.sends.map((s) => s.channel)).toEqual(["line", "email"]);
  });

  it("uses one stable idempotency key per reminder and channel across retries", async () => {
    const w = fakeWorld({ email: [false] });
    await run(w, sub(), NOW);
    await run(w, sub(), NOW + HOUR_MS);
    const keys = w.sends.filter((s) => s.channel === "email").map((s) => s.key);
    expect(keys.length).toBe(2);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBe(idempotencyKey({ subscriptionId: "sub-1", threshold: 1, periodEnd: sub().current_period_end }, "email"));
  });
});

describe("unreachable channels are never recorded as sent", () => {
  it.each([
    ["no email, LINE not linked", { contact: { email: null, lineUserId: null } }, ["line:not_linked", "email:no_address"]],
    ["email provider not configured, LINE not linked", { contact: { lineUserId: null }, emailEnabled: false }, ["line:not_linked", "email:provider_not_configured"]],
    ["LINE not configured, no email", { contact: { email: null }, lineEnabled: false }, ["line:provider_not_configured", "email:no_address"]],
  ] as const)("%s → reason stored, no attempt used", async (_label, opts, reasons) => {
    const w = fakeWorld(opts as WorldOpts);
    expect(await run(w, sub(), NOW)).toEqual({ status: "unreachable", reasons });
    expect(w.only()).toMatchObject({ line_sent_at: null, email_sent_at: null, completed: false, attempts: 0, note: reasons.join(";") });
    expect(w.sends).toEqual([]);
  });

  it("is sent once the provider is configured later", async () => {
    const w = fakeWorld({ contact: { lineUserId: null }, emailEnabled: false });
    expect((await run(w, sub(), NOW)).status).toBe("unreachable");
    w.deps.emailEnabled = true;
    expect(await run(w, sub(), NOW + HOUR_MS)).toMatchObject({ status: "done", completed: true, sentNow: ["email"] });
    expect(w.only().note).toBe("line:not_linked");
  });

  it("a reached customer with one unusable channel completes, keeping the reason for review", async () => {
    const w = fakeWorld({ emailEnabled: false });
    expect(await run(w, sub(), NOW)).toMatchObject({ status: "done", completed: true, sentEver: ["line"], note: "email:provider_not_configured" });
  });

  it("explains reasons in Thai for the owner", () => {
    expect(reasonLabel("line:not_linked;email:provider_not_configured")).toBe("ไม่ได้ผูก LINE, ยังไม่ตั้งค่าอีเมล");
    const [line] = ownerSummaryLines([{ name: "ครูเอ", isTrial: true, planName: "Teacher Pro", periodEnd: "x", lineSent: false, emailSent: false, note: "email:no_address" }], () => "12 ธ.ค.");
    expect(line).toContain("⚠️ ยังส่งไม่ได้");
    expect(line).toContain("ไม่มีอีเมล");
  });
});

describe("trials", () => {
  it("a member who has since paid gets no trial reminder", async () => {
    const w = fakeWorld({ paid: true });
    expect(await run(w, trialSub(NOW + 12 * HOUR_MS), NOW)).toEqual({ status: "skipped_paid" });
    expect(w.sends).toEqual([]);
  });
});

// ---- schedule simulation: the cron calls the function; the function decides --------------------

/** Bangkok wall-clock → epoch ms. */
const bkk = (y: number, mo: number, d: number, h: number, mi = 0) => Date.UTC(y, mo - 1, d, h - 7, mi);

/**
 * Runs the reminder function at the given cron times for one trial ending at `endsAt`, with the first
 * delivery failing on every channel. Returns the times a send was attempted (before the end).
 */
async function simulate(endsAt: number, cronTimes: number[], respectQuietHours: boolean) {
  const w = fakeWorld({ contact: { lineUserId: null }, email: [false] }); // trial: email only; 1st send fails
  const s = trialSub(endsAt);
  for (const t of cronTimes) {
    if (t >= endsAt) break;
    if (respectQuietHours && !isCustomerSendHour(t)) continue; // index.ts returns early in quiet hours
    await run(w, s, t);
  }
  const attempts = w.sends.map((x) => x.at);
  return { attempts, delivered: Boolean(w.only()?.email_sent_at), claims: w.calls.claim, contacts: w.calls.contact };
}

function cronTimes(fromMs: number, toMs: number, stepMs: number, offsetMs: number) {
  const out: number[] = [];
  for (let t = Math.ceil((fromMs - offsetMs) / stepMs) * stepMs + offsetMs; t <= toMs; t += stepMs) out.push(t);
  return out;
}

// Every trial end time across two days, in 15-minute steps (covers every hour of the day).
const ENDS = Array.from({ length: 2 * 24 * 4 }, (_, i) => bkk(2026, 12, 14, 0) + i * 15 * 60_000);

describe("schedule: a failed first send still gets a retry before the trial ends", () => {
  it("OLD schedule (once a day at 09:00) never gets a retry in before the trial ends", async () => {
    let noRetry = 0;
    for (const end of ENDS) {
      // 081 cron: 0 2 * * * UTC = 09:00 Bangkok
      const times = cronTimes(end - 3 * DAY_MS, end, DAY_MS, bkk(2026, 12, 1, 9) % DAY_MS);
      const r = await simulate(end, times, false);
      if (!r.delivered) noRetry += 1;
    }
    expect(noRetry).toBe(ENDS.length);
  });

  it("NEW schedule (hourly at :07, 08:00–20:59) delivers every one before the end, within the attempt cap", async () => {
    const minHoursLeftAtRetry: number[] = [];
    for (const end of ENDS) {
      const times = cronTimes(end - 3 * DAY_MS, end, HOUR_MS, 7 * 60_000);
      const r = await simulate(end, times, true);
      expect(r.delivered, `trial ending ${new Date(end).toISOString()}`).toBe(true);
      expect(r.attempts.length).toBeGreaterThanOrEqual(2);
      expect(r.attempts.length).toBeLessThanOrEqual(MAX_ATTEMPTS);
      // never messages a customer at night
      for (const t of r.attempts) expect(isCustomerSendHour(t)).toBe(true);
      // the cheap pre-check keeps lookups to the attempts actually made (+1 per waiting retry window at most)
      expect(r.contacts).toBeLessThanOrEqual(r.attempts.length);
      minHoursLeftAtRetry.push((end - r.attempts[1]) / HOUR_MS);
    }
    // the successful retry always lands with time to spare before access ends
    expect(Math.min(...minHoursLeftAtRetry)).toBeGreaterThan(11);
  });

  it("NEW schedule also gives monthly and yearly members their first reminder with a retry window", async () => {
    for (const [interval, firstThresholdDays] of [["month", 3], ["year", 7]] as const) {
      for (const end of ENDS.slice(0, 96)) {
        const w = fakeWorld({ line: [false], email: [false] });
        const s: ReminderSub = { ...sub({ billing_interval: interval }), current_period_end: new Date(end).toISOString() };
        for (const t of cronTimes(end - (firstThresholdDays + 1) * DAY_MS, end - (firstThresholdDays - 1) * DAY_MS, HOUR_MS, 7 * 60_000)) {
          if (isCustomerSendHour(t)) await run(w, s, t);
        }
        const firstRow = [...w.rows.values()][0];
        expect(firstRow.completed, `${interval} ${new Date(end).toISOString()}`).toBe(true);
      }
    }
  });
});

describe("reminderText: trial wording (round 6)", () => {
  const base = { isTrial: true, daysLeft: 1, until: "13 ธันวาคม 2569", planName: "Teacher Pro", renewalPrice: null, site: "https://kruaorry.com" };

  it("uses the Teacher Pro prices read from the plans table", () => {
    const r = reminderText({ ...base, trialPrices: { monthly: 89, yearly: 799 } });
    expect(r.subject).toBe("สิทธิ์ทดลอง Teacher Pro ใกล้หมดแล้วค่ะ");
    expect(r.body).toBe([
      "⏰ สิทธิ์ทดลอง Teacher Pro ของคุณครูจะหมดในอีก 1 วัน (13 ธันวาคม 2569)",
      "ใช้ต่อได้: รายเดือน 89 บาท หรือรายปี 799 บาท",
      "สมัครต่อ: https://kruaorry.com/membership",
      "ไม่ตัดเงินอัตโนมัติ เกมและผลงานที่สร้างไว้ยังอยู่ครบค่ะ 💜",
    ].join("\n"));
  });

  it("falls back to the older wording when the price cannot be read", () => {
    for (const trialPrices of [undefined, null, { monthly: 0, yearly: 699 }]) {
      const r = reminderText({ ...base, trialPrices });
      expect(r.subject).toBe("ทดลองใช้ KruAorry ใกล้หมดแล้ว");
      expect(r.body).toContain("ทดลองใช้ KruAorry จะหมดในอีก 1 วัน");
    }
  });

  it("paid memberships keep their wording", () => {
    const r = reminderText({ ...base, isTrial: false, renewalPrice: 699, trialPrices: { monthly: 79, yearly: 699 } });
    expect(r.subject).toBe("สิทธิ์ Teacher Pro ใกล้หมดอายุ");
    expect(r.body).toContain("ต่ออายุ 699 บาท");
  });
});
