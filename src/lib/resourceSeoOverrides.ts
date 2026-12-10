/*
 * Search-result wording for resource pages that rank but are rarely clicked (Search Console,
 * 27 พ.ย.–7 ธ.ค. 2569; ครูอรรี่สั่ง 10 ธ.ค.). Keyed by resource id, so the page's URL, slug,
 * canonical and its own title on screen stay as they are; only <title>, meta description and the
 * share card change. Each line starts with the words people searched, and says only what the
 * page itself says. "ใช้ฟรีเพียงสมัครสมาชิก" = access_mode "authenticated" (is_free);
 * "สำหรับสมาชิก Teacher Pro" = access_mode "plans". The site name is added by the layout's template.
 */
export interface ResourceSeoOverride {
  /** The search query this wording was written for (for review only). */
  query: string;
  title: string;
  description: string;
}

export const RESOURCE_SEO_OVERRIDES: Readonly<Record<string, ResourceSeoOverride>> = {
  // /resources/gradebook-sheets · authenticated, is_free
  "2ae7d422-33d3-4232-a8e1-95814ad1950b": {
    query: "สมุดบันทึกคะแนน",
    title: "สมุดบันทึกคะแนน Google Sheets ตัดเกรดอัตโนมัติ ใช้ฟรี",
    description: "สมุดบันทึกคะแนน Google Sheets 1 รายวิชา คะแนนเก็บ 8 หน่วย กลางภาค ปลายภาค รวม 100 ตัดเกรดอัตโนมัติ รองรับ ร/มส/มผ มีกราฟ ค่าเฉลี่ย S.D. ใช้ฟรีเพียงสมัครสมาชิก",
  },
  // /resources/sentence-builders · plans (Teacher Pro)
  "3539c31d-decf-4746-b23c-988470278504": {
    query: "sentence builders",
    title: "Sentence Builders เกมเรียงประโยคภาษาอังกฤษ ป.3–ป.6",
    description: "Sentence Builders เกมเรียงประโยคภาษาอังกฤษ S+V+O ป.3–ป.6 ฝึกประธาน กริยา กรรม ด้วยเกม 6 แบบ แบบทดสอบ 10–100 ข้อ สำหรับสมาชิก Teacher Pro ทดลองฟรี 7 วัน",
  },
  // /resources/student-savings · authenticated, is_free
  "0848e6bc-627d-4d52-9bc4-aab42208b243": {
    query: "สมุดออมทรัพย์นักเรียน",
    title: "สมุดออมทรัพย์นักเรียน Google Sheets ฝาก-ถอน ใช้ฟรี",
    description: "สมุดออมทรัพย์นักเรียน Google Sheets บันทึกฝาก-ถอนทั้งห้องในไฟล์เดียว ยอดคงเหลือคำนวณอัตโนมัติ สร้าง PDF สมุดบัญชีรายคนพิมพ์ให้ผู้ปกครองเซ็น ใช้ฟรีเพียงสมัครสมาชิก",
  },
  // /resources/sports-day-docs · authenticated, is_free
  "b0cd5ff1-147f-4eb5-adc9-a33b80cde268": {
    query: "กำหนดการ/คำกล่าว/พิธีกร กีฬาสี",
    title: "กำหนดการกีฬาสี บทพิธีกร คำกล่าว สูจิบัตร Google Docs",
    description: "กำหนดการกีฬาสี 1 วัน บทพิธีกรครบทุกช่วง คำกล่าวรายงาน คำกล่าวเปิด-ปิด คำปฏิญาณนักกีฬา สูจิบัตร A4 พร้อมพิมพ์ ใน Google Docs แก้ไขได้ ใช้ฟรีเพียงสมัครสมาชิก",
  },
};

export function resourceSeoOverride(resourceId: string): ResourceSeoOverride | null {
  return RESOURCE_SEO_OVERRIDES[resourceId.toLowerCase()] ?? null;
}
