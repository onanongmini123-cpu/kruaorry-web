// membership-reminders — เตือนสมาชิกก่อนสิทธิ์หมดอายุ (เรียกวันละครั้งจาก pg_cron ผ่าน pg_net, migration 081)
//
// หลักการ
// - สิทธิ์ตัดเองอยู่แล้วเมื่อเลย current_period_end (membership_plan_for_user) ฟังก์ชันนี้แค่ "เตือน"
// - เตือนตามรอบบิล: รายปี 7 และ 1 วันก่อนหมด · รายเดือน 3 และ 1 วัน · ทดลอง (source='trial') 1 วัน
//   ถ้างานพลาดไปหลายวัน จะส่งแค่เกณฑ์ที่ใกล้ที่สุด ไม่ส่งซ้อน
// - ช่องทาง: LINE (ถ้าลูกค้าผูกไว้ใน line_customer_links) · อีเมลผ่าน Resend (ถ้ามี secret RESEND_API_KEY)
// - 085: บันทึก "ส่งแล้ว" แยกต่อช่องทาง หลังผู้ให้บริการรับคำขอเท่านั้น · ช่องทางที่ล้มเหลวจะลองใหม่รอบถัดไป
//   (สูงสุด 3 ครั้ง) · ต้องถือ lease ของแถวก่อนส่ง จึงไม่ส่งซ้ำเมื่อรันพร้อมกัน · ใส่ idempotency key ทุกช่องทาง
//   รายละเอียดอยู่ใน logic.ts
// - เจ้าของเว็บได้สรุปใน LINE 1 ข้อความต่อวัน เฉพาะวันที่มีคนใกล้หมด
// - เรียกซ้ำได้ปลอดภัย (ไม่มีข้อมูลรับเข้า และกันส่งซ้ำด้วยตาราง) จึงไม่ต้องมีรหัสลับ
// - "ส่งสำเร็จ" หมายถึงผู้ให้บริการ (LINE/Resend) รับคำขอแล้ว ไม่ได้ยืนยันว่าถึงกล่องผู้รับ
import { createClient } from "npm:@supabase/supabase-js@2";
import { DAY_MS, processReminder, type Channel, type ReminderDeps, type ReminderKey, type ReminderSub } from "./logic.ts";

const SITE = "https://kruaorry.com";
const EMAIL_FROM = Deno.env.get("REMINDER_EMAIL_FROM") ?? "KruAorry <noreply@auth.kruaorry.com>";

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

function rpcKey(key: ReminderKey) {
  return { p_subscription_id: key.subscriptionId, p_threshold_days: key.threshold, p_period_end: key.periodEnd };
}

const deps: ReminderDeps = {
  async claim(key) {
    const { data, error } = await supabase.rpc("claim_membership_reminder", rpcKey(key));
    if (error) { console.error("claim failed", error.message); return null; }
    const row = Array.isArray(data) ? data[0] : data;
    return row ?? null;
  },
  async markSent(key, channel: Channel) {
    const { error } = await supabase.rpc("mark_membership_reminder_sent", { ...rpcKey(key), p_channel: channel });
    if (error) throw new Error(`mark failed: ${error.message}`);
  },
  async finish(key, completed, err) {
    const { error } = await supabase.rpc("finish_membership_reminder", { ...rpcKey(key), p_completed: completed, p_error: err });
    if (error) console.error("finish failed", error.message);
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
    return {
      name: profile?.full_name ?? null,
      email: profile?.email ?? null,
      lineUserId,
      planName: plan?.name ?? sub.plan_id,
      renewalPrice: plan?.renewal_price_amount_thb ?? null,
    };
  },
  emailEnabled: Boolean(Deno.env.get("RESEND_API_KEY")),
  sendLine: (to, text, key) => linePush(to, text, key),
  sendEmail,
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const now = Date.now();
  const horizon = new Date(now + 8 * DAY_MS).toISOString();

  const { data: subs, error } = await supabase
    .from("subscriptions")
    .select("id,user_id,plan_id,source,billing_interval,current_period_end,approved_from_request_id")
    .in("status", ["active", "past_due"])
    .gt("current_period_end", new Date(now).toISOString())
    .lte("current_period_end", horizon);
  if (error) {
    console.error("load subscriptions failed", error.message);
    return Response.json({ ok: false }, { status: 500 });
  }

  const ownerLines: string[] = [];
  let sent = 0;
  for (const sub of (subs ?? []) as ReminderSub[]) {
    try {
      const outcome = await processReminder(deps, sub, now, { until: thaiDate, site: SITE });
      if (outcome.status !== "done") continue;
      sent += outcome.sentNow.length;
      // The owner hears about a reminder once (its first attempt) or when a retry finally gets through.
      if (outcome.firstAttempt || outcome.sentNow.length) ownerLines.push(outcome.ownerLine);
    } catch (e) {
      console.error("reminder error", String(e).slice(0, 200));
    }
  }

  if (ownerLines.length) {
    const day = new Date(now).toISOString().slice(0, 10);
    await linePush(
      Deno.env.get("LINE_OWNER_USER_ID") ?? "",
      `📋 สมาชิกใกล้หมดอายุวันนี้ ${ownerLines.length} คน\n${ownerLines.slice(0, 20).join("\n")}\nดูหลังบ้าน: ${SITE}/admin`,
      "owner-summary:" + day,
    );
  }

  return Response.json({ ok: true, checked: subs?.length ?? 0, sent });
});
