// membership-reminders — เตือนสมาชิกก่อนสิทธิ์หมดอายุ (เรียกวันละครั้งจาก pg_cron ผ่าน pg_net, migration 081)
//
// หลักการ
// - สิทธิ์ตัดเองอยู่แล้วเมื่อเลย current_period_end (membership_plan_for_user) ฟังก์ชันนี้แค่ "เตือน"
// - เตือนตามรอบบิล: รายปี 7 และ 1 วันก่อนหมด · รายเดือน 3 และ 1 วัน · ทดลอง (source='trial') 1 วัน
// - ส่งครั้งเดียวต่อ (subscription, เกณฑ์, รอบหมดอายุ) — บันทึกใน membership_reminders_sent ก่อนส่ง
//   ถ้างานพลาดไปหลายวัน จะส่งแค่เกณฑ์ที่ใกล้ที่สุด ไม่ส่งซ้อน
// - ช่องทาง: LINE (ถ้าลูกค้าผูกไว้ใน line_customer_links) · อีเมลผ่าน Resend (ถ้ามี secret RESEND_API_KEY)
// - เจ้าของเว็บได้สรุปใน LINE 1 ข้อความต่อวัน เฉพาะวันที่มีคนใกล้หมด
// - เรียกซ้ำได้ปลอดภัย (ไม่มีข้อมูลรับเข้า และกันส่งซ้ำด้วยตาราง) จึงไม่ต้องมีรหัสลับ
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://kruaorry.com";
const DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL_FROM = Deno.env.get("REMINDER_EMAIL_FROM") ?? "KruAorry <noreply@auth.kruaorry.com>";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

type Sub = {
  id: string;
  user_id: string;
  plan_id: string;
  source: string;
  billing_interval: string;
  current_period_end: string;
  approved_from_request_id: string | null;
};

export function thresholdsFor(sub: Pick<Sub, "source" | "billing_interval">): number[] {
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

function thaiDate(ts: string): string {
  return new Date(ts).toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok", day: "numeric", month: "long", year: "numeric",
  });
}

async function linePush(to: string, text: string, retryKey?: string): Promise<boolean> {
  const token = Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN");
  if (!token || !to) return false;
  const headers: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  if (retryKey) headers["X-Line-Retry-Key"] = retryKey;
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST", headers, body: JSON.stringify({ to, messages: [{ type: "text", text }] }),
  });
  if (!res.ok && res.status !== 409) console.error("LINE push failed", res.status, (await res.text()).slice(0, 200));
  return res.ok;
}

async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !to) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, text }),
  });
  if (!res.ok) console.error("Resend failed", res.status, (await res.text()).slice(0, 200));
  return res.ok;
}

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

  for (const sub of (subs ?? []) as Sub[]) {
    try {
      const daysLeft = Math.ceil((new Date(sub.current_period_end).getTime() - now) / DAY_MS);
      const t = dueThreshold(daysLeft, thresholdsFor(sub));
      if (t === null) continue;

      // จองสิทธิ์ส่งก่อน (unique) — ถ้ามีแล้ว = เคยส่งแล้ว ข้าม
      const { data: claimed, error: claimErr } = await supabase
        .from("membership_reminders_sent")
        .upsert(
          { subscription_id: sub.id, threshold_days: t, period_end: sub.current_period_end },
          { onConflict: "subscription_id,threshold_days,period_end", ignoreDuplicates: true },
        )
        .select("subscription_id");
      if (claimErr) { console.error("claim failed", claimErr.message); continue; }
      if (!claimed || claimed.length === 0) continue;

      const [{ data: profile }, { data: plan }] = await Promise.all([
        supabase.from("profiles").select("full_name,email").eq("id", sub.user_id).maybeSingle(),
        supabase.from("plans").select("name,renewal_price_amount_thb").eq("id", sub.plan_id).maybeSingle(),
      ]);
      const planName = plan?.name ?? sub.plan_id;
      const until = thaiDate(sub.current_period_end);
      const isTrial = sub.source === "trial";
      const price = plan?.renewal_price_amount_thb;

      const body = isTrial
        ? `⏰ ทดลองใช้ KruAorry จะหมดในอีก ${daysLeft} วัน (${until})\nถ้าชอบ สมัครต่อได้ที่ ${SITE}/membership 💜`
        : `⏰ สิทธิ์ ${planName} ของคุณจะหมดในอีก ${daysLeft} วัน (${until})${price ? `\nต่ออายุ ${price} บาท` : ""}\nต่ออายุได้ที่ ${SITE}/membership ขอบคุณที่ใช้ KruAorry นะคะ 💜`;

      let link: { line_user_id: string } | null = null;
      if (sub.approved_from_request_id) {
        const r = await supabase.from("line_customer_links").select("line_user_id")
          .eq("request_id", sub.approved_from_request_id).maybeSingle();
        link = r.data;
      }
      const viaLine = link ? await linePush(link.line_user_id, body) : false;
      const viaEmail = profile?.email
        ? await sendEmail(profile.email, isTrial ? "ทดลองใช้ KruAorry ใกล้หมดแล้ว" : `สิทธิ์ ${planName} ใกล้หมดอายุ`, body)
        : false;

      await supabase.from("membership_reminders_sent")
        .update({ via_line: viaLine, via_email: viaEmail })
        .eq("subscription_id", sub.id).eq("threshold_days", t).eq("period_end", sub.current_period_end);

      sent++;
      const ch = [viaLine ? "LINE" : null, viaEmail ? "อีเมล" : null].filter(Boolean).join("+") || "ยังติดต่อไม่ได้";
      ownerLines.push(`• ${profile?.full_name?.trim() || "(ไม่ระบุชื่อ)"} · ${isTrial ? "ทดลอง" : planName} · เหลือ ${daysLeft} วัน · ${ch}`);
    } catch (e) {
      console.error("reminder error", String(e).slice(0, 200));
    }
  }

  if (ownerLines.length) {
    const day = new Date(now).toISOString().slice(0, 10);
    await linePush(
      Deno.env.get("LINE_OWNER_USER_ID") ?? "",
      `📋 สมาชิกใกล้หมดอายุวันนี้ ${ownerLines.length} คน\n${ownerLines.slice(0, 20).join("\n")}\nดูหลังบ้าน: ${SITE}/admin`,
      await crypto.subtle.digest("SHA-1", new TextEncoder().encode("owner-summary:" + day)).then((b) => {
        const h = [...new Uint8Array(b)].slice(0, 16);
        h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80;
        const x = h.map((n) => n.toString(16).padStart(2, "0")).join("");
        return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
      }),
    );
  }

  return Response.json({ ok: true, checked: subs?.length ?? 0, sent });
});
