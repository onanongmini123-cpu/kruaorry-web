// membership-reminders — เตือนสมาชิกก่อนสิทธิ์หมดอายุ (pg_cron ทุกชั่วโมงนาทีที่ 7 ผ่าน pg_net, migration 081 → 085)
//
// หลักการ
// - สิทธิ์ตัดเองอยู่แล้วเมื่อเลย current_period_end (membership_plan_for_user) ฟังก์ชันนี้แค่ "เตือน"
// - เตือนตามรอบบิล: รายปี 7 และ 1 วันก่อนหมด · รายเดือน 3 และ 1 วัน · ทดลอง (source='trial') 1 วัน
// - ส่งหาลูกค้าเฉพาะ 08:00–20:59 น. เวลาไทย · ช่องทางที่ล้มเหลวลองใหม่ 1/2/4 ชม. ต่อมา (สูงสุด 4 ครั้ง)
// - ติดต่อไม่ได้ (ไม่มีอีเมล/ไม่ผูก LINE/ยังไม่ตั้งค่า) → เก็บเหตุผล ไม่นับว่าส่งแล้ว รอส่งเมื่อพร้อม
// - เจ้าของเว็บได้สรุปใน LINE วันละ 1 ข้อความ (รอบ 20:07 น.) เฉพาะวันที่มีการเตือน พร้อมเหตุผลรายที่ยังส่งไม่ได้
// - เรียกซ้ำ/พร้อมกันได้ปลอดภัย (lease + บันทึกต่อช่องทาง + idempotency key) จึงไม่ต้องมีรหัสลับ
// - "ส่งสำเร็จ" = ผู้ให้บริการ (LINE/Resend) รับคำขอแล้ว ไม่ได้ยืนยันว่าถึงกล่องผู้รับ
// - ก่อน apply 085: RPC ยังไม่มี → claim/note ล้มเหลว → ไม่ส่งอะไรและไม่บันทึกอะไร (ปลอดภัยต่อการ deploy ก่อน)
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  DAY_MS, MAX_PER_RUN, bangkokHour, isCustomerSendHour, ownerSummaryLines, processReminder,
  type Channel, type KnownRow, type ReminderDeps, type ReminderKey, type ReminderSub, type SummaryRow,
} from "./logic.ts";

const SITE = "https://kruaorry.com";
const EMAIL_FROM = Deno.env.get("REMINDER_EMAIL_FROM") ?? "KruAorry <noreply@auth.kruaorry.com>";
const OWNER_SUMMARY_HOUR_BKK = 20;

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

function thaiDate(ts: string): string {
  return new Date(ts).toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok", day: "numeric", month: "long", year: "numeric",
  });
}

async function uuidFrom(seed: string): Promise<string> {
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(seed)))].slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.map((n) => n.toString(16).padStart(2, "0")).join("");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

async function linePush(to: string, text: string, seed?: string): Promise<boolean> {
  const token = Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN");
  if (!token || !to) return false;
  const headers: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  if (seed) headers["X-Line-Retry-Key"] = await uuidFrom(seed);
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST", headers, body: JSON.stringify({ to, messages: [{ type: "text", text }] }),
  });
  if (!res.ok && res.status !== 409) console.error("LINE push failed", res.status, (await res.text()).slice(0, 200));
  // 409 = LINE already accepted this retry key earlier → counts as sent.
  return res.ok || res.status === 409;
}

async function sendEmail(to: string, subject: string, text: string, idempotencyKey: string): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !to) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, text }),
  });
  if (!res.ok) console.error("Resend failed", res.status, (await res.text()).slice(0, 200));
  return res.ok;
}

const keyId = (k: ReminderKey) => `${k.subscriptionId}|${k.threshold}|${new Date(k.periodEnd).getTime()}`;
const rpcKey = (key: ReminderKey) => ({ p_subscription_id: key.subscriptionId, p_threshold_days: key.threshold, p_period_end: key.periodEnd });

function makeDeps(known: Map<string, KnownRow>): ReminderDeps {
  return {
    known: (key) => known.get(keyId(key)) ?? null,
    async claim(key, maxAttempts) {
      const { data, error } = await supabase.rpc("claim_membership_reminder", { ...rpcKey(key), p_max_attempts: maxAttempts });
      if (error) { console.error("claim failed", error.message); return null; }
      const row = Array.isArray(data) ? data[0] : data;
      return row ?? null;
    },
    async markSent(key, channel: Channel) {
      const { error } = await supabase.rpc("mark_membership_reminder_sent", { ...rpcKey(key), p_channel: channel });
      if (error) throw new Error(`mark failed: ${error.message}`);
    },
    async finish(key, completed, note, retryAfterSeconds) {
      const { error } = await supabase.rpc("finish_membership_reminder", {
        ...rpcKey(key), p_completed: completed, p_note: note, p_retry_after_seconds: retryAfterSeconds,
      });
      if (error) console.error("finish failed", error.message);
    },
    async noteUnreachable(key, reason) {
      const { error } = await supabase.rpc("note_membership_reminder_unreachable", { ...rpcKey(key), p_reason: reason });
      if (error) console.error("note failed", error.message);
    },
    async hasPaidMembership(userId) {
      const { count } = await supabase.from("subscriptions").select("id", { count: "exact", head: true })
        .eq("user_id", userId).neq("source", "trial").in("status", ["active", "past_due"])
        .or(`current_period_end.is.null,current_period_end.gt.${new Date().toISOString()}`);
      return (count ?? 0) > 0;
    },
    async contact(sub: ReminderSub) {
      const [{ data: profile }, { data: plan }] = await Promise.all([
        supabase.from("profiles").select("full_name,email").eq("id", sub.user_id).maybeSingle(),
        supabase.from("plans").select("name,renewal_price_amount_thb").eq("id", sub.plan_id).maybeSingle(),
      ]);
      let lineUserId: string | null = null;
      if (sub.approved_from_request_id) {
        const r = await supabase.from("line_customer_links").select("line_user_id")
          .eq("request_id", sub.approved_from_request_id).maybeSingle();
        lineUserId = r.data?.line_user_id ?? null;
      }
      // 087: LINE ที่ผูกกับบัญชีโดยตรง (คนทดลองใช้ส่งรหัส KL-) · ก่อน 087 ตารางไม่มี = ข้ามไปเงียบๆ
      if (!lineUserId) {
        const u = await supabase.from("line_user_links").select("line_user_id")
          .eq("user_id", sub.user_id).is("unlinked_at", null).maybeSingle();
        lineUserId = u.error ? null : u.data?.line_user_id ?? null;
      }
      // 087: ลูกค้าพิมพ์ "ยกเลิกแจ้งเตือน" หรือบล็อก OA → ไม่ส่งทาง LINE (อีเมลยังส่งตามเดิม)
      if (lineUserId) {
        const o = await supabase.from("line_optouts").select("line_user_id").eq("line_user_id", lineUserId).maybeSingle();
        if (!o.error && o.data) lineUserId = null;
      }
      return {
        name: profile?.full_name ?? null,
        email: profile?.email ?? null,
        lineUserId,
        planName: plan?.name ?? sub.plan_id,
        renewalPrice: plan?.renewal_price_amount_thb ?? null,
      };
    },
    emailEnabled: Boolean(Deno.env.get("RESEND_API_KEY")),
    lineEnabled: Boolean(Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN")),
    sendLine: (to, text, key) => linePush(to, text, key),
    sendEmail,
  };
}

/** The owner's once-a-day list (20:07 run): every reminder touched today, with reasons for the ones not sent. */
async function sendOwnerSummary(now: number): Promise<void> {
  const dayStartBkk = new Date(Math.floor((now + 7 * 3600_000) / DAY_MS) * DAY_MS - 7 * 3600_000).toISOString();
  const { data } = await supabase
    .from("membership_reminders_sent")
    .select("subscription_id,period_end,line_sent_at,email_sent_at,last_error,last_attempt_at,noted_at,completed_at")
    .or(`last_attempt_at.gte.${dayStartBkk},noted_at.gte.${dayStartBkk}`)
    .limit(50);
  if (!data?.length) return;
  const rows: SummaryRow[] = [];
  for (const r of data) {
    const { data: sub } = await supabase.from("subscriptions").select("user_id,source,plan_id").eq("id", r.subscription_id).maybeSingle();
    if (!sub) continue;
    const [{ data: profile }, { data: plan }] = await Promise.all([
      supabase.from("profiles").select("full_name").eq("id", sub.user_id).maybeSingle(),
      supabase.from("plans").select("name").eq("id", sub.plan_id).maybeSingle(),
    ]);
    rows.push({
      name: profile?.full_name ?? null, isTrial: sub.source === "trial", planName: plan?.name ?? sub.plan_id,
      periodEnd: r.period_end, lineSent: Boolean(r.line_sent_at), emailSent: Boolean(r.email_sent_at), note: r.last_error,
    });
  }
  if (!rows.length) return;
  const day = new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
  await linePush(
    Deno.env.get("LINE_OWNER_USER_ID") ?? "",
    `📋 เตือนสมาชิกใกล้หมดอายุวันนี้ ${rows.length} ราย\n${ownerSummaryLines(rows, thaiDate).slice(0, 20).join("\n")}\nดูหลังบ้าน: ${SITE}/admin`,
    "owner-summary:" + day,
  );
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const now = Date.now();
  // Quiet hours: no customer messages and no database work at all.
  if (!isCustomerSendHour(now)) return Response.json({ ok: true, quiet: true });

  const horizon = new Date(now + 8 * DAY_MS).toISOString();
  const { data: subs, error } = await supabase
    .from("subscriptions")
    .select("id,user_id,plan_id,source,billing_interval,current_period_end,approved_from_request_id")
    .in("status", ["active", "past_due"])
    .gt("current_period_end", new Date(now).toISOString())
    .lte("current_period_end", horizon)
    .order("current_period_end", { ascending: true })
    .limit(MAX_PER_RUN);
  if (error) {
    console.error("load subscriptions failed", error.message);
    return Response.json({ ok: false }, { status: 500 });
  }

  // One query for the stored state of every candidate, so finished/waiting ones cost nothing more.
  const known = new Map<string, KnownRow>();
  const ids = (subs ?? []).map((s) => s.id);
  if (ids.length) {
    const { data: rows } = await supabase.from("membership_reminders_sent")
      .select("subscription_id,threshold_days,period_end,completed_at,attempts,next_attempt_at,claimed_until")
      .in("subscription_id", ids);
    for (const r of rows ?? []) {
      known.set(`${r.subscription_id}|${r.threshold_days}|${new Date(r.period_end).getTime()}`, {
        completed: Boolean(r.completed_at), attempts: r.attempts ?? 0, nextAttemptAt: r.next_attempt_at ?? null, claimedUntil: r.claimed_until ?? null,
      });
    }
  }

  const deps = makeDeps(known);
  const counts: Record<string, number> = {};
  for (const sub of (subs ?? []) as ReminderSub[]) {
    try {
      const outcome = await processReminder(deps, sub, now, { until: thaiDate, site: SITE });
      counts[outcome.status] = (counts[outcome.status] ?? 0) + 1;
    } catch (e) {
      console.error("reminder error", String(e).slice(0, 200));
    }
  }

  if (bangkokHour(now) === OWNER_SUMMARY_HOUR_BKK) await sendOwnerSummary(now);
  return Response.json({ ok: true, checked: subs?.length ?? 0, counts });
});
