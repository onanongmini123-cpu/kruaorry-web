/** Owner page visitor charts (10 Dec 2026): bar chart, month calendar and top resources. Pure helpers. */
export interface DayCount { date: string; visitors: number }

export function lastDays(days: DayCount[], n: number): DayCount[] {
  return days.slice(Math.max(0, days.length - n));
}

export function peakDay(days: DayCount[]): DayCount | null {
  return days.reduce<DayCount | null>((best, d) => (d.visitors > 0 && (!best || d.visitors > best.visitors) ? d : best), null);
}

/** 0 = none … 5 = most, relative to the busiest day shown. */
export function shadeLevel(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  const r = value / max;
  return r < 0.1 ? 1 : r < 0.25 ? 2 : r < 0.5 ? 3 : r < 0.8 ? 4 : 5;
}

export interface CalendarCell { date: string; day: number; visitors: number | null; future: boolean }

/** Weeks start on Sunday (Thai calendars). Leading blanks are null. `visitors` is null when there is no data (future). */
export function monthGrid(days: DayCount[], month: string, today: string): Array<CalendarCell | null> {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDate = new Map(days.map((d) => [d.date, d.visitors]));
  const cells: Array<CalendarCell | null> = Array.from({ length: first.getUTCDay() }, () => null);
  for (let d = 1; d <= count; d++) {
    const date = `${month}-${String(d).padStart(2, "0")}`;
    const future = date > today;
    cells.push({ date, day: d, visitors: future ? null : byDate.get(date) ?? 0, future });
  }
  return cells;
}

export function monthTotal(days: DayCount[], month: string): number {
  return days.filter((d) => d.date.startsWith(month)).reduce((s, d) => s + d.visitors, 0);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const THAI_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const THAI_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
export const thaiMonthLabel = (month: string) => { const [y, m] = month.split("-").map(Number); return `${THAI_MONTHS[m - 1]} ${y + 543}`; };
export const thaiMonthShort = (month: string) => THAI_MONTHS_SHORT[Number(month.split("-")[1]) - 1];

export interface UsageItem { id: string; slug: string | null; title: string; access_mode: string; users: number }
export interface UsageReport { since: string | null; items: UsageItem[] }

export function parseUsage(value: unknown): UsageReport | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { since?: unknown; items?: unknown };
  if (!Array.isArray(v.items)) return null;
  const items = v.items.filter((i): i is UsageItem => !!i && typeof i === "object"
    && typeof (i as UsageItem).id === "string" && typeof (i as UsageItem).title === "string"
    && typeof (i as UsageItem).access_mode === "string" && Number.isSafeInteger((i as UsageItem).users));
  return { since: typeof v.since === "string" ? v.since : null, items };
}
