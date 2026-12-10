import { unstable_cache } from "next/cache";
import { createAnonClient } from "@/lib/supabase/anon";
import { withTimeout } from "@/lib/asyncTimeout";

/*
 * The /membership page as a search result (ครูสั่ง 10 ธ.ค. 2569: เปิดให้ Google เก็บหน้าสมัครสมาชิก).
 * Its title, description and the short server-rendered intro under the H1. The prices are read
 * from the plans table (Teacher Pro: price_amount_thb per year, monthly_price_amount_thb per
 * month, migration 082), never written here; without them the wording simply leaves the price out.
 */

export interface TeacherProPricing {
  yearly: number;
  monthly: number;
}

export const MEMBERSHIP_TITLE = "สมัครสมาชิก Teacher Pro ทดลองฟรี 7 วัน | KruAorry";
export const MEMBERSHIP_H1 = "สมัครสมาชิก Teacher Pro — ทดลองฟรี 7 วัน";

const baht = (amount: number) => amount.toLocaleString("en-US");

/** "699 บาท/ปี หรือ 79 บาท/เดือน" from the plans table, or null. */
export function teacherProPriceText(pricing: TeacherProPricing | null): string | null {
  return pricing ? `${baht(pricing.yearly)} บาท/ปี หรือ ${baht(pricing.monthly)} บาท/เดือน` : null;
}

export function membershipDescription(pricing: TeacherProPricing | null): string {
  const price = teacherProPriceText(pricing);
  return [
    "สื่อการสอน เกมติว NT/O-NET ใบงาน และเครื่องมือครู ใช้ได้ไม่จำกัด",
    price,
    "ทดลองฟรี 7 วัน หมดแล้วไม่ตัดเงินอัตโนมัติ",
  ].filter(Boolean).join(" ");
}

/** The intro under the H1: one sentence, three things members get, price and trial. No links. */
export const MEMBERSHIP_INTRO = {
  lead: "Teacher Pro คือสมาชิกที่ใช้สื่อการสอน เกม ใบงาน และเครื่องมือครูของ KruAorry ได้ไม่จำกัด",
  points: [
    "เกมติว NT และ O-NET พร้อมเกมฝึกในห้องเรียน",
    "สื่อการสอน ใบงาน และเทมเพลตเอกสารครูทุกชิ้น",
    "ดาวน์โหลดไฟล์ไปใช้และพิมพ์ได้",
  ],
  trial: "ทดลองฟรี 7 วัน ครั้งเดียวต่อบัญชี หมดแล้วไม่ตัดเงินอัตโนมัติ",
} as const;

function positiveInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

/** Teacher Pro's yearly and monthly price from the public plans table, or null when unreadable. */
export function parseTeacherProPricing(row: unknown): TeacherProPricing | null {
  if (!row || typeof row !== "object") return null;
  const record = row as Record<string, unknown>;
  const yearly = positiveInteger(record.price_amount_thb);
  const monthly = positiveInteger(record.monthly_price_amount_thb);
  return yearly && monthly ? { yearly, monthly } : null;
}

async function readTeacherProPricing(): Promise<TeacherProPricing | null> {
  const client = createAnonClient();
  if (!client) return null;
  const outcome = await withTimeout(
    Promise.resolve(client.from("plans").select("price_amount_thb, monthly_price_amount_thb").eq("id", "teacher").maybeSingle()),
    "teacher pro pricing",
  );
  if (!outcome.ok || outcome.value.error) return null;
  return parseTeacherProPricing(outcome.value.data);
}

const cachedTeacherProPricing = unstable_cache(
  async () => {
    const pricing = await readTeacherProPricing();
    // Throwing keeps a failed read out of the cache, so the next request tries again.
    if (!pricing) throw new Error("pricing unavailable");
    return pricing;
  },
  ["teacher-pro-pricing-v1"],
  { revalidate: 3600, tags: ["plans"] },
);

/** Shared for an hour (cleared at once by /api/admin/refresh-public); null when it cannot be read. */
export async function loadTeacherProPricing(): Promise<TeacherProPricing | null> {
  try {
    return await cachedTeacherProPricing();
  } catch {
    return null;
  }
}
