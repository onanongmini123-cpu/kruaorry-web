import { describe, expect, it } from "vitest";
import {
  DAY_MS,
  idempotencyKey,
  processReminder,
  type Channel,
  type ClaimState,
  type ReminderDeps,
  type ReminderKey,
  type ReminderSub,
} from "../../../supabase/functions/membership-reminders/logic";

// Fake data only: no LINE or email is ever sent. The fake store mirrors 085's SQL rules
// (lease, per-channel sent_at, attempt cap) so the function's decisions can be checked end to end.
type Row = ClaimState & { completed: boolean; leased: boolean; lastError: string | null };

function fakeWorld(opts: { line?: boolean[]; email?: boolean[]; lineUser?: string | null; email_?: string | null; emailEnabled?: boolean; paid?: boolean; maxAttempts?: number } = {}) {
  const rows = new Map<string, Row>();
  const sends: { channel: Channel; key: string }[] = [];
  const lineResults = [...(opts.line ?? [])];
  const emailResults = [...(opts.email ?? [])];
  const id = (k: ReminderKey) => `${k.subscriptionId}|${k.threshold}|${k.periodEnd}`;
  const max = opts.maxAttempts ?? 3;
  const deps: ReminderDeps = {
    async claim(k) {
      const r = rows.get(id(k)) ?? { line_sent_at: null, email_sent_at: null, attempts: 0, completed: false, leased: false, lastError: null };
      rows.set(id(k), r);
      if (r.completed || r.leased || r.attempts >= max) return null;
      r.leased = true;
      r.attempts += 1;
      return { line_sent_at: r.line_sent_at, email_sent_at: r.email_sent_at, attempts: r.attempts };
    },
    async markSent(k, channel) {
      const r = rows.get(id(k))!;
      if (channel === "line") r.line_sent_at ??= "now";
      else r.email_sent_at ??= "now";
    },
    async finish(k, completed, error) {
      const r = rows.get(id(k))!;
      r.leased = false;
      r.completed ||= completed;
      r.lastError = completed ? null : error;
    },
    async hasPaidMembership() { return opts.paid ?? false; },
    async contact() {
      return {
        name: "ครูทดสอบ",
        email: opts.email_ === undefined ? "teacher@example.com" : opts.email_,
        lineUserId: opts.lineUser === undefined ? "U0123456789abcdef0123456789abcdef" : opts.lineUser,
        planName: "Teacher Pro",
        renewalPrice: 699,
      };
    },
    emailEnabled: opts.emailEnabled ?? true,
    async sendLine(_to, _text, key) { sends.push({ channel: "line", key }); return lineResults.length ? lineResults.shift()! : true; },
    async sendEmail(_to, _subject, _text, key) { sends.push({ channel: "email", key }); return emailResults.length ? emailResults.shift()! : true; },
  };
  return { deps, rows, sends };
}

const NOW = Date.parse("2026-12-10T02:00:00Z");
const fmt = { until: () => "11 ธันวาคม 2569", site: "https://kruaorry.com" };
const yearly: ReminderSub = {
  id: "sub-1", user_id: "user-1", plan_id: "teacher", source: "upgrade_request", billing_interval: "year",
  current_period_end: new Date(NOW + 1 * DAY_MS - 60_000).toISOString(), approved_from_request_id: "req-1",
};
const trial: ReminderSub = { ...yearly, id: "sub-t", source: "trial", billing_interval: "none", approved_from_request_id: null };

describe("membership reminders: delivery is recorded per channel", () => {
  it("both channels succeed → sent once each, a re-run sends nothing", async () => {
    const w = fakeWorld();
    const first = await processReminder(w.deps, yearly, NOW, fmt);
    expect(first).toMatchObject({ status: "done", sentNow: ["line", "email"], pending: [] });
    const again = await processReminder(w.deps, yearly, NOW, fmt);
    expect(again).toEqual({ status: "not_claimed" });
    expect(w.sends.map((s) => s.channel)).toEqual(["line", "email"]);
  });

  it("everything fails → nothing is recorded as sent, the next run tries again", async () => {
    const w = fakeWorld({ line: [false], email: [false] });
    const first = await processReminder(w.deps, yearly, NOW, fmt);
    expect(first).toMatchObject({ status: "done", sentNow: [], pending: ["line", "email"] });
    const row = [...w.rows.values()][0];
    expect(row).toMatchObject({ line_sent_at: null, email_sent_at: null, completed: false, leased: false, lastError: "line_failed,email_failed" });
    const retry = await processReminder(w.deps, yearly, NOW, fmt);
    expect(retry).toMatchObject({ status: "done", sentNow: ["line", "email"], pending: [], firstAttempt: false });
  });

  it("partial success → the retry sends only the channel that failed", async () => {
    const w = fakeWorld({ line: [true], email: [false] });
    await processReminder(w.deps, yearly, NOW, fmt);
    const retry = await processReminder(w.deps, yearly, NOW, fmt);
    expect(retry).toMatchObject({ status: "done", sentNow: ["email"], sentEver: ["line", "email"], pending: [] });
    expect(w.sends.map((s) => s.channel)).toEqual(["line", "email", "email"]);
  });

  it("gives up after the attempt cap", async () => {
    const w = fakeWorld({ line: [false, false, false, false], email: [false, false, false, false] });
    for (let i = 0; i < 3; i += 1) await processReminder(w.deps, yearly, NOW, fmt);
    expect(await processReminder(w.deps, yearly, NOW, fmt)).toEqual({ status: "not_claimed" });
    expect(w.sends.length).toBe(6);
  });

  it("two runs at the same time → only the one holding the lease sends", async () => {
    const w = fakeWorld();
    const [a, b] = await Promise.all([
      processReminder(w.deps, yearly, NOW, fmt),
      processReminder(w.deps, yearly, NOW, fmt),
    ]);
    expect([a.status, b.status].sort()).toEqual(["done", "not_claimed"]);
    expect(w.sends.map((s) => s.channel)).toEqual(["line", "email"]);
  });

  it("uses a stable idempotency key per reminder and channel", async () => {
    const w = fakeWorld({ email: [false] });
    await processReminder(w.deps, yearly, NOW, fmt);
    await processReminder(w.deps, yearly, NOW, fmt);
    const emailKeys = w.sends.filter((s) => s.channel === "email").map((s) => s.key);
    expect(new Set(emailKeys).size).toBe(1);
    expect(emailKeys[0]).toBe(idempotencyKey({ subscriptionId: "sub-1", threshold: 1, periodEnd: yearly.current_period_end }, "email"));
  });

  it("unreachable channels are not pending (no LINE link, email provider off)", async () => {
    const w = fakeWorld({ lineUser: null, emailEnabled: false });
    const r = await processReminder(w.deps, yearly, NOW, fmt);
    expect(r).toMatchObject({ status: "done", sentNow: [], pending: [] });
    expect([...w.rows.values()][0].completed).toBe(true);
    expect(w.sends).toEqual([]);
  });

  it("is not due outside the thresholds", async () => {
    const w = fakeWorld();
    const far = { ...yearly, current_period_end: new Date(NOW + 20 * DAY_MS).toISOString() };
    expect(await processReminder(w.deps, far, NOW, fmt)).toEqual({ status: "not_due" });
  });
});

describe("membership reminders: trials", () => {
  it("a trial that has not been paid for gets its one 'ending' reminder", async () => {
    const w = fakeWorld({ lineUser: null });
    const r = await processReminder(w.deps, trial, NOW, fmt);
    expect(r).toMatchObject({ status: "done", sentNow: ["email"] });
  });

  it("a member who has since paid gets no trial reminder", async () => {
    const w = fakeWorld({ paid: true });
    expect(await processReminder(w.deps, trial, NOW, fmt)).toEqual({ status: "skipped_paid" });
    expect(w.sends).toEqual([]);
  });
});
