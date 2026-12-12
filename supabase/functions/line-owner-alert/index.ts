// line-owner-alert — ส่งแจ้งเตือนเข้า LINE ของเจ้าของเว็บ KruAorry
// เรียกจาก trigger ในฐานข้อมูล (pg_net) ด้วย body {event, id}
// ปลอดภัยโดยไม่ต้องมีรหัสลับร่วม:
//   - ไม่เชื่อข้อมูลใน body: อ่านแถวจริงจากฐานข้อมูลเอง
//   - ส่งเฉพาะเหตุการณ์ที่เพิ่งเกิด (ไม่เกิน 15 นาที)
//   - X-Line-Retry-Key คงที่ต่อ event+id → LINE ไม่ส่งซ้ำ
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://kruaorry.com";
const FRESH_MS = 15 * 60 * 1000;

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

async function retryKey(seed: string): Promise<string> {
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-1", new TextEncoder().encode("kruaorry-line:" + seed)),
  ).slice(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x50; // version 5
  hash[8] = (hash[8] & 0x3f) | 0x80; // variant
  const h = [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function isFresh(ts: string | null | undefined): boolean {
  if (!ts) return false;
  const t = new Date(ts).getTime();
  return Number.isFinite(t) && Date.now() - t <= FRESH_MS;
}

function baht(n: number | null | undefined): string {
  return n == null ? "-" : "฿" + n.toLocaleString("th-TH");
}

async function memberName(userId: string | null): Promise<string> {
  if (!userId) return "-";
  const { data } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return data?.full_name?.trim() || "(ไม่ระบุชื่อ)";
}

async function planName(planId: string | null): Promise<string> {
  if (!planId) return "-";
  const { data } = await supabase.from("plans").select("name").eq("id", planId).maybeSingle();
  return data?.name || planId;
}

function thaiDate(ts: string | null | undefined): string {
  if (!ts) return "-";
  return new Date(ts).toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// แจ้งลูกค้า (ส่งหา LINE ของลูกค้าที่ผูกรหัสคำขอไว้) — ไม่มีชื่อ/อีเมลในข้อความ
async function buildCustomerNotice(id: string): Promise<{ to: string; text: string } | null> {
  const { data: r } = await supabase
    .from("upgrade_requests")
    .select("id,plan_id,status,resolved_at,reference_code")
    .eq("id", id)
    .maybeSingle();
  if (!r || r.status !== "approved" || !isFresh(r.resolved_at)) return null;
  const { data: link } = await supabase
    .from("line_customer_links")
    .select("line_user_id,approved_notice_sent_at")
    .eq("request_id", id)
    .maybeSingle();
  if (!link || link.approved_notice_sent_at) return null;
  const [plan, sub] = await Promise.all([
    planName(r.plan_id),
    supabase.from("subscriptions").select("current_period_end").eq("approved_from_request_id", id)
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const until = sub.data?.current_period_end ? `\nใช้งานได้ถึง: ${thaiDate(sub.data.current_period_end)}` : "";
  return {
    to: link.line_user_id,
    text: `🎉 เปิดสิทธิ์ ${plan} เรียบร้อยแล้วค่ะ\nรหัสคำขอ: ${r.reference_code}${until}\nเข้าสู่ระบบแล้วใช้งานได้เลยที่ ${SITE}/app\nขอบคุณที่สนับสนุน KruAorry นะคะ 💜`,
  };
}

async function buildMessage(event: string, id: string): Promise<string | null> {
  if (event === "new_request" || event === "payment_reported") {
    const { data: r } = await supabase
      .from("upgrade_requests")
      .select("id,user_id,plan_id,status,created_at,reference_code,quoted_amount_thb,payment_reported_at")
      .eq("id", id)
      .maybeSingle();
    if (!r) return null;
    const when = event === "new_request" ? r.created_at : r.payment_reported_at;
    if (!isFresh(when)) return null;
    const [name, plan] = await Promise.all([memberName(r.user_id), planName(r.plan_id)]);
    const head = event === "new_request" ? "🔔 คำขอสมัครสมาชิกใหม่" : "💰 ลูกค้าแจ้งโอนเงินแล้ว รอตรวจสลิป";
    return `${head}\nชื่อ: ${name}\nแผน: ${plan} ${baht(r.quoted_amount_thb)}\nรหัสคำขอ: ${r.reference_code ?? "-"}\nเปิดหลังบ้าน: ${SITE}/admin`;
  }
  if (event === "web_slip_uploaded") {
    // 093: id = membership_web_slips.id · ครั้งแรกของยอดนั้น · อ่านจากฐานเอง ไม่เชื่อ body
    const { data: slip } = await supabase
      .from("membership_web_slips")
      .select("id,request_id,user_id,plan_id,quoted_amount_thb,uploaded_at,attempt_no")
      .eq("id", id)
      .maybeSingle();
    if (!slip || slip.attempt_no !== 1 || !isFresh(slip.uploaded_at)) return null;
    const { data: req } = await supabase
      .from("upgrade_requests")
      .select("status,reference_code")
      .eq("id", slip.request_id)
      .maybeSingle();
    if (!req || req.status !== "pending") return null;
    const [name, plan] = await Promise.all([memberName(slip.user_id), planName(slip.plan_id)]);
    return `📎 ลูกค้าอัปโหลดสลิปบนเว็บ รอตรวจ\nชื่อ: ${name}\nแผน: ${plan} ${baht(slip.quoted_amount_thb)}\nรหัสคำขอ: ${req.reference_code ?? "-"}\nเปิดหลังบ้าน: ${SITE}/admin`;
  }
  if (event === "issue_report") {
    const { data: rep } = await supabase
      .from("resource_issue_reports")
      .select("id,resource_id,category,created_at")
      .eq("id", id)
      .maybeSingle();
    if (!rep || !isFresh(rep.created_at)) return null;
    const { data: res } = await supabase.from("resources").select("title").eq("id", rep.resource_id).maybeSingle();
    return `⚠️ มีคนแจ้งปัญหาสื่อ\nสื่อ: ${res?.title ?? "-"}\nหมวด: ${rep.category ?? "-"}\nเปิดหลังบ้าน: ${SITE}/admin`;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  let body: { event?: unknown; id?: unknown };
  try {
    body = await req.json();
  } catch {
    return new Response("bad json", { status: 400 });
  }
  const event = typeof body.event === "string" ? body.event : "";
  const id = typeof body.id === "string" ? body.id : "";
  const uuidOk = /^[0-9a-f-]{36}$/i.test(id);
  // ไม่มี event "test" สาธารณะแล้ว (6 ธ.ค. 2569 — Codex พบว่าคนนอกเปลี่ยน id ยิงข้อความทดสอบรัว ๆ ได้)
  // event ที่รับมีแต่เหตุการณ์จริงที่อ่านซ้ำจากฐาน และต้องเกิดไม่เกิน 15 นาที
  if (!["new_request", "payment_reported", "issue_report", "request_approved", "web_slip_uploaded"].includes(event)) {
    return new Response("unknown event", { status: 400 });
  }
  if (!uuidOk) return new Response("bad id", { status: 400 });

  try {
    let to = Deno.env.get("LINE_OWNER_USER_ID");
    let text: string | null;
    if (event === "request_approved") {
      const notice = await buildCustomerNotice(id);
      text = notice?.text ?? null;
      if (notice) to = notice.to;
    } else {
      text = await buildMessage(event, id);
    }
    if (!text) return Response.json({ sent: false, reason: "skipped" });

    const seed = `${event}:${id}`;
    const res = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN")}`,
        "X-Line-Retry-Key": await retryKey(seed),
      },
      body: JSON.stringify({
        to,
        messages: [{ type: "text", text }],
      }),
    });
    if (res.status === 409) return Response.json({ sent: false, reason: "duplicate" });
    if (!res.ok) {
      console.error("LINE push failed", res.status, (await res.text()).slice(0, 300));
      return Response.json({ sent: false, reason: "line_error", status: res.status });
    }
    if (event === "request_approved") {
      await supabase.from("line_customer_links")
        .update({ approved_notice_sent_at: new Date().toISOString() }).eq("request_id", id);
    }
    return Response.json({ sent: true });
  } catch (e) {
    console.error("line-owner-alert error", String(e).slice(0, 300));
    return Response.json({ sent: false, reason: "error" });
  }
});
