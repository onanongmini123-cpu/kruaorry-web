// line-webhook — รับข้อความจากแชต LINE OA @202btsbl
// 087: รหัส KL-xxxxxxxx ผูก LINE กับบัญชี · "ยกเลิกแจ้งเตือน" / บล็อก = เลิกแจ้งเตือน
// ถ้าลูกค้าพิมพ์รหัสคำขอ (KA-xxxxxxxx · ตั้งแต่ 086 เป็นเลขสุ่ม เดาไม่ได้) → จำ LINE ของลูกค้าไว้กับคำขอ แล้วตอบสั้นๆ (reply ฟรี ไม่นับโควตา)
// ข้อความอื่นไม่ยุ่ง — ครูแชตตอบเองได้ตามปกติ
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://kruaorry.com";
const CODE_RE = /KA-?\s?(\d{8})/i;
// 087: รหัสผูก LINE กับบัญชี (คนทดลองใช้ ฯลฯ) — KL- + 8 ตัว (ไม่มี I O 0 1)
const LINK_RE = /KL-?\s?([A-HJ-NP-Z2-9]{8})/i;
const STOP_RE = /^\s*ยกเลิกแจ้งเตือน\s*$/;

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
  // 087: บล็อก OA = เลิกส่งแจ้งเตือนเรื่องบัญชีทาง LINE
  if (ev?.type === "unfollow") {
    const id: string | undefined = ev.source?.userId;
    if (id && /^U[0-9a-f]{32}$/.test(id)) await supabase.rpc("unlink_line_user", { p_line_user_id: id });
    return;
  }
  if (ev?.type !== "message" || ev.message?.type !== "text") return;
  const lineUserId: string | undefined = ev.source?.userId;
  const replyToken: string | undefined = ev.replyToken;
  if (!lineUserId || !replyToken || !/^U[0-9a-f]{32}$/.test(lineUserId)) return;
  const text = String(ev.message.text ?? "");

  if (STOP_RE.test(text)) {
    const { data: n } = await supabase.rpc("unlink_line_user", { p_line_user_id: lineUserId });
    await reply(replyToken, n
      ? "ยกเลิกแจ้งเตือนทาง LINE แล้วค่ะ 🙏\nยังใช้งาน KruAorry ได้ตามปกติ และยังได้รับอีเมลเรื่องบัญชีตามเดิมค่ะ"
      : "ตอนนี้ LINE นี้ไม่ได้รับแจ้งเตือนจาก KruAorry อยู่แล้วค่ะ");
    return;
  }

  const link = text.match(LINK_RE);
  if (link) {
    const linkCode = `KL-${link[1].toUpperCase()}`;
    const { data: result, error } = await supabase.rpc("consume_line_link_code", { p_code: linkCode, p_line_user_id: lineUserId });
    if (error) { console.error("link code failed", error.code); return; }
    const messages: Record<string, string> = {
      linked: "เชื่อม LINE กับบัญชี KruAorry เรียบร้อยแล้วค่ะ ✅\nครูอรรี่จะแจ้งเตือนในแชตนี้ก่อนสิทธิ์ทดลองหรือสมาชิกหมด 1 วันนะคะ\n(ไม่อยากรับ พิมพ์ \"ยกเลิกแจ้งเตือน\" ได้ทุกเมื่อค่ะ)",
      already: "LINE นี้เชื่อมกับบัญชีนี้อยู่แล้วค่ะ ✅",
      used: `รหัส ${linkCode} ถูกใช้ไปแล้วค่ะ\nกลับไปที่หน้าสมาชิกบน ${SITE} เพื่อดูสถานะหรือรับรหัสใหม่ได้เลยค่ะ`,
      expired: `รหัส ${linkCode} หมดอายุแล้วค่ะ\nเปิดหน้าสมาชิกบน ${SITE} อีกครั้งเพื่อรับรหัสใหม่นะคะ`,
      not_found: `ยังไม่พบรหัส ${linkCode} ในระบบค่ะ\nรบกวนคัดลอกรหัสจากหน้าสมาชิกบน ${SITE} อีกครั้งนะคะ`,
    };
    await reply(replyToken, messages[String(result)] ?? messages.not_found);
    return;
  }

  const m = text.match(CODE_RE);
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
