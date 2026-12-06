// owner-daily-summary — สรุปยอดรายวันส่งเข้า LINE ของเจ้าของเว็บ ทุกคืน 21:00 น. (migration 084 · version 20261205130425)
//
// - ตัวเลขทั้งหมดมาจาก public.owner_daily_summary() (อ่านอย่างเดียว · วันตามเวลาไทย)
// - ส่ง 1 ข้อความต่อวัน: จองแถวใน owner_daily_summary_sent ก่อนส่ง → เรียกซ้ำกี่ครั้งก็ไม่ส่งเพิ่ม
//   จึงไม่ต้องมีรหัสลับ และไม่กินโควตา LINE เกินวันละ 1 ข้อความ
// - ไม่มีข้อมูลส่วนตัวของลูกค้าในข้อความ (มีแต่จำนวนและยอดเงิน)
import { createClient } from "npm:@supabase/supabase-js@2";
import { isSummaryTime } from "./time.ts";

const SITE = "https://kruaorry.com";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

export type Summary = {
  day: string;
  income_today_thb: number;
  payments_today: number;
  income_today_by_plan: { label: string; count: number; thb: number }[];
  income_month_thb: number;
  payments_month: number;
  new_signups_today: number;
  trials_started_today: number;
  trials_active: number;
  pending_requests: number;
  pending_paid_reported: number;
  paid_members_active: number;
  founder_remaining: number | null;
};

const baht = (n: number) => "฿" + Number(n ?? 0).toLocaleString("th-TH");

function thaiDay(day: string): string {
  return new Date(day + "T12:00:00+07:00").toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok", weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
}

export function formatSummary(s: Summary): string {
  const lines: string[] = [];
  lines.push(`📊 สรุปยอด KruAorry · ${thaiDay(s.day)}`);
  lines.push("");
  lines.push(`💰 เงินเข้าวันนี้ ${baht(s.income_today_thb)} (${s.payments_today} รายการ)`);
  for (const p of s.income_today_by_plan ?? []) {
    lines.push(`   • ${p.label} ${p.count} คน ${baht(p.thb)}`);
  }
  lines.push(`📅 รวมเดือนนี้ ${baht(s.income_month_thb)} (${s.payments_month} รายการ)`);
  lines.push("");
  lines.push(`👤 สมัครบัญชีใหม่ ${s.new_signups_today} คน`);
  lines.push(`🎁 เริ่มทดลองฟรี ${s.trials_started_today} คน (กำลังทดลองอยู่ ${s.trials_active})`);
  lines.push(`⭐ สมาชิกที่จ่ายเงินและใช้งานอยู่ ${s.paid_members_active} คน`);
  if (s.founder_remaining != null) lines.push(`🏅 Founder 299 เหลือ ${s.founder_remaining} ที่`);
  lines.push("");
  if (s.pending_requests > 0) {
    lines.push(`⏳ คำขอรอตรวจ ${s.pending_requests} รายการ (แจ้งโอนแล้ว ${s.pending_paid_reported})`);
    lines.push(`👉 ${SITE}/admin`);
  } else {
    lines.push("✅ ไม่มีคำขอค้างตรวจ");
  }
  return lines.join("\n");
}

async function linePush(to: string, text: string, retryKey: string): Promise<boolean> {
  const token = Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN");
  if (!token || !to) return false;
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "X-Line-Retry-Key": retryKey },
    body: JSON.stringify({ to, messages: [{ type: "text", text }] }),
  });
  if (!res.ok && res.status !== 409) console.error("LINE push failed", res.status, (await res.text()).slice(0, 200));
  return res.ok || res.status === 409;
}

async function retryKey(seed: string): Promise<string> {
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-1", new TextEncoder().encode("kruaorry-daily:" + seed)),
  ).slice(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const h = [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  // ก่อน 21:00 น. ไม่ทำอะไร: กันคนเรียก URL ล่วงหน้าแล้วจองสิทธิ์ส่งของวันนั้นด้วยยอดที่ยังไม่ครบวัน
  // (Codex ตรวจพบ 6 ธ.ค. 2569)
  if (!isSummaryTime(Date.now())) return Response.json({ sent: false, reason: "too early" });

  const { data, error } = await supabase.rpc("owner_daily_summary");
  if (error || !data) {
    console.error("owner_daily_summary failed", error?.message);
    return new Response("summary failed", { status: 500 });
  }
  const s = data as Summary;

  // จองวันนี้ก่อนส่ง — ถ้ามีแถวแล้วแปลว่าส่งไปแล้ว
  const { data: claimed, error: claimError } = await supabase
    .from("owner_daily_summary_sent")
    .upsert({ summary_day: s.day }, { onConflict: "summary_day", ignoreDuplicates: true })
    .select("summary_day");
  if (claimError) {
    console.error("claim failed", claimError.message);
    return new Response("claim failed", { status: 500 });
  }
  if (!claimed || claimed.length === 0) return Response.json({ sent: false, reason: "already sent", day: s.day });

  const owner = Deno.env.get("LINE_OWNER_USER_ID") ?? "";
  const ok = await linePush(owner, formatSummary(s), await retryKey(s.day));
  if (!ok) {
    // ปล่อยให้ลองใหม่ได้ถ้าส่งไม่สำเร็จ
    await supabase.from("owner_daily_summary_sent").delete().eq("summary_day", s.day);
    return new Response("push failed", { status: 502 });
  }
  return Response.json({ sent: true, day: s.day });
});
