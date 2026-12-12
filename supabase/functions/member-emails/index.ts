// member-emails — อีเมลถึงสมาชิก (pg_cron ทุกชั่วโมงนาทีที่ 37 + trigger เรียกทันทีเมื่อมีอีเมลทำรายการใหม่, migration 094)
//
// ทุกรอบ: (1) สวิตช์เปิด → เข้าคิวอีเมลอัตโนมัติที่ถึงกำหนด (2) ส่งคิวที่ค้าง (3) วันละครั้ง (03:xx) ลบสลิปที่หมดอายุเก็บ
// ไม่เชื่อ body: อ่านทุกอย่างจากฐานข้อมูลเอง · เรียกซ้ำ/พร้อมกันได้ปลอดภัย (lease + Idempotency-Key = dedupe_key) จึงไม่ต้องมีรหัสลับ
// - lifecycle ส่งเฉพาะสวิตช์เปิด + 08:00-20:59 เวลาไทย (ฐานข้อมูลเป็นคนกั้นตอน claim) · อีเมลทำรายการและแถวทดสอบส่งได้ทุกเวลา
// - ก่อนส่ง lifecycle ทุกฉบับตรวจเงื่อนไขซ้ำ ไม่เข้าเงื่อนไขแล้ว = ยกเลิกแถว
// - Resend 429 = รอรอบถัดไป (ไม่นับว่าส่งแล้ว ไม่นับครั้ง) · "ส่งแล้ว" = Resend รับคำขอแล้ว ไม่ได้ยืนยันว่าถึงกล่องผู้รับ
// - ก่อน apply 094: RPC ยังไม่มี → ไม่ส่งอะไรและไม่ล้ม (deploy ก่อนได้อย่างปลอดภัย)
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  SUPPORT_EMAIL, isCleanupHour, processQueue,
  type ApprovedContext, type Outcome, type OutgoingEmail, type QueueDeps, type QueueRow, type SendResult,
} from "./logic.ts";

const SITE = "https://kruaorry.com";
const EMAIL_FROM = Deno.env.get("REMINDER_EMAIL_FROM") ?? "KruAorry <noreply@auth.kruaorry.com>";
const SLIP_BUCKET = "membership-slips";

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

function planLabel(planId: string, storedName: string | null): string {
  if (planId === "teacher") return "Teacher Pro";
  if (planId === "founder") return "Founder";
  return storedName?.trim() || planId;
}

async function sendEmail(email: OutgoingEmail): Promise<SendResult> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { status: "error", note: "provider_not_configured" };
  const headers: Record<string, string> = {};
  if (email.unsubscribe) {
    headers["List-Unsubscribe"] = `<${email.unsubscribe.url}>, <${email.unsubscribe.mailto}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "Idempotency-Key": email.idempotencyKey },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [email.to],
      reply_to: SUPPORT_EMAIL,
      subject: email.subject,
      text: email.text,
      ...(Object.keys(headers).length ? { headers } : {}),
    }),
  });
  if (res.ok) return { status: "ok" };
  const body = (await res.text()).slice(0, 160);
  if (res.status === 429) return { status: "rate_limited" };
  console.error("Resend failed", res.status, body);
  return { status: "error", note: `resend_${res.status}` };
}

const deps: QueueDeps = {
  emailEnabled: Boolean(Deno.env.get("RESEND_API_KEY")),
  async claim(limit) {
    const { data, error } = await supabase.rpc("claim_member_emails", { p_limit: limit });
    if (error) { console.error("claim failed", error.message); return []; }
    return (data ?? []) as QueueRow[];
  },
  async finish(id: string, outcome: Outcome, note: string | null) {
    const { error } = await supabase.rpc("finish_member_email", { p_id: id, p_outcome: outcome, p_note: note });
    if (error) console.error("finish failed", error.message);
  },
  async stillDue(dedupeKey: string) {
    const { data, error } = await supabase.rpc("lifecycle_email_still_due", { p_dedupe_key: dedupeKey });
    if (error) throw new Error(`recheck failed: ${error.message}`);
    return data === true;
  },
  async approvedContext(row: QueueRow): Promise<ApprovedContext | null> {
    const requestId = typeof row.payload.request_id === "string" ? row.payload.request_id : null;
    if (!requestId) return null;
    const { data: r } = await supabase.from("upgrade_requests")
      .select("plan_id,reference_code,quoted_amount_thb,payment_confirmed_amount_thb,status")
      .eq("id", requestId).maybeSingle();
    if (!r || r.status !== "approved") return null;
    const [{ data: plan }, { data: sub }] = await Promise.all([
      supabase.from("plans").select("name").eq("id", r.plan_id).maybeSingle(),
      supabase.from("subscriptions").select("current_period_end").eq("approved_from_request_id", requestId)
        .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    return {
      planLabel: planLabel(r.plan_id, plan?.name ?? null),
      periodEnd: sub?.current_period_end ?? null,
      reference: r.reference_code ?? "-",
      amountThb: r.payment_confirmed_amount_thb ?? r.quoted_amount_thb ?? null,
    };
  },
  send: sendEmail,
};

/** A7: delete slip files of requests closed 30+ days ago and orphans older than 24h, through the Storage API. */
async function cleanupSlips(): Promise<{ deleted: number }> {
  const { data, error } = await supabase.rpc("membership_slip_cleanup_candidates", { p_limit: 200 });
  if (error || !Array.isArray(data) || data.length === 0) return { deleted: 0 };
  const paths = (data as { path: string }[]).map((r) => r.path);
  const { error: removeError } = await supabase.storage.from(SLIP_BUCKET).remove(paths);
  if (removeError) { console.error("slip cleanup failed", removeError.message); return { deleted: 0 }; }
  await supabase.rpc("mark_membership_slips_deleted", { p_paths: paths });
  return { deleted: paths.length };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  try {
    // (1) queue what is due (the RPC itself does nothing while the switch is off)
    const enqueue = await supabase.rpc("enqueue_lifecycle_emails");
    if (enqueue.error) console.error("enqueue skipped", enqueue.error.message);
    // (2) send
    const summary = await processQueue(deps, { site: SITE, thaiDate });
    // (3) once a day
    const cleanup = isCleanupHour(Date.now()) ? await cleanupSlips() : { deleted: 0 };
    return Response.json({ ok: true, queued: enqueue.data ?? 0, ...summary, slips_deleted: cleanup.deleted });
  } catch (e) {
    console.error("member-emails error", String(e).slice(0, 300));
    return Response.json({ ok: false }, { status: 500 });
  }
});
