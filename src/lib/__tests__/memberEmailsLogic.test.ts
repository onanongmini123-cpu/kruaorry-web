import { describe, expect, it } from "vitest";
import {
  PLACEHOLDER_TOKEN, TEST_PREFIX, isCleanupHour, oneClickUnsubscribeUrl, processQueue, renderEmail,
  type ApprovedContext, type EmailKind, type Outcome, type OutgoingEmail, type QueueDeps, type QueueRow, type SendResult,
} from "../../../supabase/functions/member-emails/logic";

// Fake data only: no email is ever sent. The fake queue mirrors migration 094's rules (lease, defer, retry).

const opts = { site: "https://kruaorry.com", thaiDate: (ts: string) => `วันที่(${ts.slice(0, 10)})` };
const TOKEN = "11111111-2222-4333-8444-555555555555";

const payloads: Record<EmailKind, Record<string, unknown>> = {
  request_approved: { request_id: "r1" },
  grant_notice: { reason_line: "ครูอรรี่เปิดสิทธิ์ Teacher Pro ให้คุณครูแล้วค่ะ", period_end: "2027-12-12T00:00:00Z" },
  trial_welcome: { trial_ends: "2026-12-19T00:00:00Z" },
  trial_mid: { trial_ends: "2026-12-19T00:00:00Z" },
  trial_expired: { monthly: 79, yearly: 699 },
  trial_last: { monthly: 79, yearly: 699 },
  request_nudge1: { plan: "Teacher Pro", amount: 699, reference: "KA-12345678" },
  request_nudge2: { plan: "Teacher Pro", amount: 699, reference: "KA-12345678" },
};
const approved: ApprovedContext = { planLabel: "Teacher Pro", periodEnd: "2027-12-12T00:00:00Z", reference: "KA-12345678", amountThb: 699 };
const LIFECYCLE: EmailKind[] = ["trial_welcome", "trial_mid", "trial_expired", "trial_last", "request_nudge1", "request_nudge2"];
const ALL = Object.keys(payloads) as EmailKind[];

const row = (kind: EmailKind, over: Partial<QueueRow> = {}): QueueRow => ({
  id: `id-${kind}`, kind, category: LIFECYCLE.includes(kind) ? "lifecycle" : "transactional", user_id: "u1", to_email: "t@example.test",
  payload: payloads[kind], dedupe_key: `${kind}:1`, is_test: false, attempts: 1, unsubscribe_token: TOKEN, full_name: null, ...over,
});
const render = (kind: EmailKind, over: Partial<QueueRow> = {}) => renderEmail(row(kind, over), opts, kind === "request_approved" ? approved : null);

describe("email texts", () => {
  it("every kind renders with a subject and a plain-text body", () => {
    for (const kind of ALL) {
      const r = render(kind);
      expect(r, kind).not.toBeNull();
      expect(r!.subject.length, kind).toBeGreaterThan(5);
      expect(r!.text, kind).toContain("KruAorry");
    }
  });

  it("subjects follow the brief", () => {
    expect(render("request_approved")!.subject).toBe("เปิดสิทธิ์ Teacher Pro ให้คุณครูแล้วค่ะ 🎉");
    expect(render("grant_notice")!.subject).toBe("คุณครูได้รับสิทธิ์ Teacher Pro แล้วค่ะ 🎉");
    expect(render("trial_welcome")!.subject).toBe("เริ่มใช้ Teacher Pro: 3 อย่างที่ลองได้ในคาบถัดไป 🎮");
    expect(render("trial_mid")!.subject).toBe("ยังไม่ได้ลองเกมแข่งสด? ใช้แค่ 10 นาทีในคาบพรุ่งนี้ 🏁");
    expect(render("trial_expired")!.subject).toBe("สิทธิ์ทดลอง Teacher Pro หมดแล้ว ใช้ต่อได้ง่าย ๆ ค่ะ 💜");
    expect(render("trial_last")!.subject).toBe("ผลงานของคุณครูยังอยู่ครบ กลับมาใช้ Pro ได้ทุกเมื่อค่ะ");
    expect(render("request_nudge1")!.subject).toBe("คำขอ Teacher Pro ของคุณครูยังรออยู่ค่ะ (KA-12345678)");
    expect(render("request_nudge2")!.subject).toBe("ยังสนใจ Teacher Pro อยู่ไหมคะ (KA-12345678)");
  });

  it("request_approved: plan, date, reference and amount; no person name; start link /app", () => {
    const t = render("request_approved")!.text;
    expect(t).toContain("เปิดสิทธิ์ Teacher Pro ให้แล้วค่ะ");
    expect(t).toContain("ใช้ได้ถึงวันที่ วันที่(2027-12-12)");
    expect(t).toContain("เลขอ้างอิง KA-12345678 · ยอด 699 บาท");
    expect(t).toContain("เริ่มใช้งาน: https://kruaorry.com/app");
    expect(t).toContain("สวัสดีค่ะคุณครู 👋");
    expect(t).not.toContain("ไม่ต้องการรับอีเมลแนะนำ");
    expect(renderEmail(row("request_approved"), opts, null)).toBeNull();
    expect(renderEmail(row("request_approved"), opts, { ...approved, periodEnd: null })!.text).not.toContain("ใช้ได้ถึงวันที่");
  });

  it("prices come from the payload (the plans table), never from the text", () => {
    const t = render("trial_expired", { payload: { monthly: 89, yearly: 799 } })!.text;
    expect(t).toContain("• รายเดือน 89 บาท");
    expect(t).toContain("• รายปี 799 บาท");
    expect(t).not.toMatch(/\b79\b|\b699\b/);
    expect(render("trial_last", { payload: { monthly: 89, yearly: 799 } })!.text).toContain("รายเดือน 89 บาท · รายปี 799 บาท · ไม่ตัดเงินอัตโนมัติ");
  });

  it("no readable price = the expired / last email is not rendered (so it is not sent)", () => {
    expect(render("trial_expired", { payload: { monthly: null, yearly: 699 } })).toBeNull();
    expect(render("trial_last", { payload: {} })).toBeNull();
  });

  it("every lifecycle email ends with the unsubscribe line; transactional ones do not", () => {
    for (const kind of ALL) {
      const t = render(kind)!.text;
      const has = t.includes(`ไม่ต้องการรับอีเมลแนะนำแบบนี้: https://kruaorry.com/email-preferences?token=${TOKEN}`);
      expect(has, kind).toBe(LIFECYCLE.includes(kind));
    }
  });

  it("test rows are marked [ทดสอบ] and use a placeholder token", () => {
    const r = render("trial_welcome", { is_test: true, unsubscribe_token: null })!;
    expect(r.subject.startsWith(TEST_PREFIX)).toBe(true);
    expect(r.text).toContain(PLACEHOLDER_TOKEN);
  });

  it("rules of content: no phone numbers, no discount words, no direct Pro-game links, only allowed site paths", () => {
    for (const kind of ALL) {
      const { subject, text } = render(kind)!;
      const all = `${subject}\n${text}`;
      expect(all, kind).not.toMatch(/tel:|\b0\d{1,2}[- ]?\d{3}[- ]?\d{4}\b/);
      expect(all, kind).not.toMatch(/ลดราคา|ส่วนลด|โปรโมชัน|โปรโมชั่น/);
      const paths = [...all.matchAll(/https:\/\/kruaorry\.com(\/[a-z/-]*)/g)].map((m) => m[1]);
      for (const p of paths) expect(["/app", "/app/live", "/games", "/whiteboard", "/membership", "/email-preferences"], `${kind} ${p}`).toContain(p);
      expect(all, kind).not.toMatch(/\/games\/[a-z]/);
    }
  });

  it("trial_mid steps use the real button names of /app/live", () => {
    const t = render("trial_mid")!.text;
    expect(t).toContain("\"ลองชุดตัวอย่าง\"");
    expect(t).toContain("\"เริ่มเกม\"");
    expect(t).toContain("https://kruaorry.com/app/live");
  });

  it("unsubscribe links point to the site", () => {
    expect(oneClickUnsubscribeUrl("https://kruaorry.com", TOKEN)).toBe(`https://kruaorry.com/api/email/unsubscribe?token=${TOKEN}`);
  });
});

type Fake = {
  rows: QueueRow[];
  outcomes: Map<string, { outcome: Outcome; note: string | null }>;
  sent: OutgoingEmail[];
  deps: QueueDeps;
};

function fake(rows: QueueRow[], opts2: { due?: (key: string) => boolean; results?: SendResult[]; emailEnabled?: boolean; throwOn?: string } = {}): Fake {
  const outcomes = new Map<string, { outcome: Outcome; note: string | null }>();
  const sent: OutgoingEmail[] = [];
  const results = [...(opts2.results ?? [])];
  const leased = new Set<string>();
  const deps: QueueDeps = {
    emailEnabled: opts2.emailEnabled ?? true,
    claim: async (limit) => {
      const out = rows.filter((r) => !leased.has(r.id) && !outcomes.has(r.id)).slice(0, limit);
      out.forEach((r) => leased.add(r.id));
      return out;
    },
    finish: async (id, outcome, note) => { outcomes.set(id, { outcome, note }); },
    stillDue: async (key) => (opts2.due ? opts2.due(key) : true),
    approvedContext: async () => approved,
    send: async (email) => {
      if (opts2.throwOn && email.idempotencyKey === opts2.throwOn) throw new Error("boom");
      sent.push(email);
      return results.shift() ?? { status: "ok" };
    },
  };
  return { rows, outcomes, sent, deps };
}

describe("processQueue", () => {
  it("sends a due email once with the dedupe key as Idempotency-Key, reply-to handled by the sender, unsubscribe headers on lifecycle only", async () => {
    const f = fake([row("trial_welcome"), row("request_approved")]);
    const s = await processQueue(f.deps, opts);
    expect(s).toMatchObject({ claimed: 2, sent: 2 });
    const life = f.sent.find((e) => e.idempotencyKey === "trial_welcome:1")!;
    expect(life.unsubscribe).toEqual({ mailto: "mailto:hello@kruaorry.com?subject=unsubscribe", url: `https://kruaorry.com/api/email/unsubscribe?token=${TOKEN}` });
    expect(f.sent.find((e) => e.idempotencyKey === "request_approved:1")!.unsubscribe).toBeNull();
    // running again finds nothing (the rows are finished / leased): no second send
    const again = await processQueue(f.deps, opts);
    expect(again.claimed).toBe(0);
    expect(f.sent).toHaveLength(2);
  });

  it("two overlapping runs never send the same row twice", async () => {
    const f = fake([row("trial_mid"), row("trial_last", { dedupe_key: "trial_last:1", id: "b" })]);
    const [a, b] = await Promise.all([processQueue(f.deps, opts), processQueue(f.deps, opts)]);
    expect(a.sent + b.sent).toBe(2);
    expect(new Set(f.sent.map((e) => e.idempotencyKey)).size).toBe(f.sent.length);
  });

  it("re-checks lifecycle rows and cancels the ones no longer due; transactional and test rows skip the re-check", async () => {
    const f = fake([row("trial_expired"), row("request_approved"), row("trial_welcome", { is_test: true, id: "t", dedupe_key: "test-1" })], { due: () => false });
    const s = await processQueue(f.deps, opts);
    expect(f.outcomes.get("id-trial_expired")).toEqual({ outcome: "cancelled", note: "no_longer_due" });
    expect(f.outcomes.get("id-request_approved")!.outcome).toBe("sent");
    expect(f.outcomes.get("t")!.outcome).toBe("sent");
    expect(s).toMatchObject({ sent: 2, cancelled: 1 });
  });

  it("missing data (for example no price) cancels the row instead of sending", async () => {
    const f = fake([row("trial_expired", { payload: { monthly: null, yearly: null } })]);
    await processQueue(f.deps, opts);
    expect(f.sent).toHaveLength(0);
    expect(f.outcomes.get("id-trial_expired")).toEqual({ outcome: "cancelled", note: "missing_data" });
  });

  it("429: the row is deferred (not sent, no attempt used) and the rest of the run is handed back untouched", async () => {
    const f = fake([row("trial_welcome"), row("trial_mid", { id: "m", dedupe_key: "trial_mid:1" }), row("trial_last", { id: "l", dedupe_key: "trial_last:1" })], { results: [{ status: "rate_limited" }] });
    const s = await processQueue(f.deps, opts);
    expect(f.sent).toHaveLength(1);
    expect(f.outcomes.get("id-trial_welcome")).toEqual({ outcome: "defer", note: "rate_limited" });
    expect(f.outcomes.get("m")!.outcome).toBe("defer");
    expect(f.outcomes.get("l")!.outcome).toBe("defer");
    expect(s).toMatchObject({ sent: 0, deferred: 3 });
  });

  it("a provider error or a thrown error is a retry with the reason, never 'sent'", async () => {
    const f = fake([row("trial_welcome"), row("trial_mid", { id: "m", dedupe_key: "trial_mid:1" })], { results: [{ status: "error", note: "resend_500" }], throwOn: "trial_mid:1" });
    const s = await processQueue(f.deps, opts);
    expect(f.outcomes.get("id-trial_welcome")).toEqual({ outcome: "retry", note: "resend_500" });
    expect(f.outcomes.get("m")!.outcome).toBe("retry");
    expect(f.outcomes.get("m")!.note).toContain("error:");
    expect(s).toMatchObject({ sent: 0, retried: 2 });
  });

  it("no provider key: nothing is leased", async () => {
    const f = fake([row("trial_welcome")], { emailEnabled: false });
    const s = await processQueue(f.deps, opts);
    expect(s).toMatchObject({ claimed: 0, skippedNoProvider: true });
    expect(f.outcomes.size).toBe(0);
  });

  it("at most 40 per run", async () => {
    const rows = Array.from({ length: 55 }, (_, i) => row("trial_welcome", { id: `x${i}`, dedupe_key: `k${i}` }));
    const f = fake(rows);
    const s = await processQueue(f.deps, opts);
    expect(s.claimed).toBe(40);
    expect(f.sent).toHaveLength(40);
  });

  it("the slip cleanup runs in the 03:xx Bangkok run only", () => {
    expect(isCleanupHour(Date.parse("2026-12-12T20:37:00Z"))).toBe(true); // 03:37 Bangkok
    expect(isCleanupHour(Date.parse("2026-12-12T05:37:00Z"))).toBe(false);
  });
});
