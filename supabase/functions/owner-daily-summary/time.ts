// เวลาที่ยอมให้ส่งสรุปยอดรายวัน (ไม่มี import ของ Deno/npm เพื่อให้เทสต์ใน vitest ได้)
// cron เรียกตอน 14:00 UTC = 21:00 น. เวลาไทย · คนนอกเรียก URL ก่อนเวลาไม่ได้ผล (ไม่จองสิทธิ์ส่งของวันนั้น)
export const SUMMARY_FROM_HOUR_BKK = 21;

/** Bangkok is UTC+7 all year. True from 21:00 until midnight Bangkok time. */
export function isSummaryTime(now: number): boolean {
  return new Date(now + 7 * 3600_000).getUTCHours() >= SUMMARY_FROM_HOUR_BKK;
}
