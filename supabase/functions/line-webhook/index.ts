// line-webhook — รับข้อความจากแชต LINE OA @202btsbl
// ถ้าลูกค้าพิมพ์รหัสคำขอ (KA-xxxxxxxx · ตั้งแต่ 086 เป็นเลขสุ่ม เดาไม่ได้) → จำ LINE ของลูกค้าไว้กับคำขอ แล้วตอบสั้นๆ (reply ฟรี ไม่นับโควตา)
// ข้อความอื่นไม่ยุ่ง — ครูแชตตอบเองได้ตามปกติ
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://kruaorry.com";
const CODE_RE = /KA-?\s?(\d{8})/i;

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

async function validSignature(raw: string, signature: string | null): Promise<boolean> {
  const secret = Deno.env.get("LINE_CHANNEL_SECRET");
  if (!secret || !signature) return false;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const expected = btoa(String.fromCharCode(...mac));
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

async function reply(replyToken: string, text: string) {
  const res = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${Deno.env.get("LINE_CHANNEL_ACCESS_TOKEN")}`,
    },
    body: JSON.stringify({ replyToken, messages: [{ type: "text", text }] }),
  });
  if (!res.ok) console.error("LINE reply failed", res.status, (await res.text()).slice(0, 300));
}

// deno-lint-ignore no-explicit-any
async function handleEvent(ev: any) {
  if (ev?.type !== "message" || ev.message?.type !== "text") return;
  const lineUserId: string | undefined = ev.source?.userId;
  const replyToken: string | undefined = ev.replyToken;
  if (!lineUserId || !replyToken || !/^U[0-9a-f]{32}$/.test(lineUserId)) return;

  const m = String(ev.message.text ?? "").match(CODE_RE);
  if (!m) return; // ไม่ใช่รหัสคำขอ — ปล่อยให้ครูตอบเอง
  const code = `KA-${m[1]}`;

  const { data: r } = await supabase
    .from("upgrade_requests")
    .select("id,status")
    .eq("reference_code", code)
    .maybeSingle();
  if (!r) {
    await reply(replyToken, `ยังไม่พบรหัส ${code} ในระบบค่ะ\nรบกวนตรวจสอบรหัสในหน้าสมัครสมาชิกอีกครั้ง หรือพิมพ์สอบถามครูในแชตนี้ได้เลยค่ะ`);
    return;
  }
  if (r.status === "declined") {
    await reply(replyToken, `คำขอ ${code} ถูกยกเลิกแล้วค่ะ\nหากมีข้อสงสัย พิมพ์สอบถามครูในแชตนี้ได้เลยค่ะ`);
    return;
  }
  if (r.status === "approved") {
    await reply(replyToken, `คำขอ ${code} เปิดสิทธิ์เรียบร้อยแล้วค่ะ 🎉\nเข้าสู่ระบบแล้วใช้งานได้เลยที่ ${SITE}/app`);
    return;
  }

  // pending → ผูก LINE กับคำขอ (ผูกได้ครั้งเดียว)
  const { data: existing } = await supabase
    .from("line_customer_links")
    .select("line_user_id")
    .eq("request_id", r.id)
    .maybeSingle();
  if (existing && existing.line_user_id !== lineUserId) {
    await reply(replyToken, `รหัส ${code} ถูกผูกกับ LINE อื่นไว้แล้วค่ะ\nถ้าเป็นคำขอของคุณ รอครูตรวจสอบในแชตนี้สักครู่นะคะ`);
    return;
  }
  if (!existing) {
    const { error } = await supabase
      .from("line_customer_links")
      .insert({ request_id: r.id, line_user_id: lineUserId });
    if (error && error.code !== "23505") {
      console.error("link insert failed", error.code, error.message);
      return;
    }
  }
  await reply(replyToken, `ได้รับรหัส ${code} แล้วค่ะ 🙏\nครูกำลังตรวจสลิป เมื่อเปิดสิทธิ์เรียบร้อยจะแจ้งในแชตนี้ทันทีค่ะ`);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const raw = await req.text();
  if (!(await validSignature(raw, req.headers.get("x-line-signature")))) {
    return new Response("bad signature", { status: 401 });
  }
  try {
    const body = JSON.parse(raw);
    for (const ev of body.events ?? []) {
      try {
        await handleEvent(ev);
      } catch (e) {
        console.error("event error", String(e).slice(0, 300));
      }
    }
  } catch (e) {
    console.error("webhook error", String(e).slice(0, 300));
  }
  return new Response("ok");
});
