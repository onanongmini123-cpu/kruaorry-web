/** What the confirmation e-mail looks like, so a new member knows what to look for. */
export const CONFIRMATION_EMAIL_SENDER = "KruAorry";
export const CONFIRMATION_EMAIL_SUBJECT = "ยืนยันอีเมลเพื่อเริ่มใช้ KruAorry.com";

export interface CheckEmailTip {
  title: string;
  detail: string;
}

/** Where the confirmation e-mail usually lands, in the order a teacher should look. */
export const CHECK_EMAIL_TIPS: readonly CheckEmailTip[] = [
  {
    title: "กล่องจดหมายหลัก",
    detail: `หาอีเมลจาก ${CONFIRMATION_EMAIL_SENDER} ชื่อเรื่อง "${CONFIRMATION_EMAIL_SUBJECT}" แล้วกดปุ่ม "ยืนยันอีเมลของฉัน"`,
  },
  {
    title: "Gmail",
    detail: 'ดูแท็บ "โปรโมชัน" หรือ "อัปเดต" และโฟลเดอร์ "สแปม"',
  },
  {
    title: "Hotmail / Outlook / iCloud",
    detail: 'ดูโฟลเดอร์ "อีเมลขยะ" (Junk)',
  },
  {
    title: "ยังไม่เจอใน 5 นาที",
    detail: "ตรวจว่าพิมพ์อีเมลถูก แล้วกดส่งอีเมลยืนยันอีกครั้งด้านล่าง",
  },
];
