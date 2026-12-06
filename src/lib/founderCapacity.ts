/** 5 ธ.ค. 2569 (migration 080): ปิดรอบสุดท้าย — เดิม 100 · ใช้ไป 29 + รับเพิ่ม 10 = 39 ต้องตรงกับ get_founder_capacity() */
export const FOUNDER_CAPACITY_LIMIT = 39;

export interface FounderCapacity {
  used: number;
  capacity: number;
  remaining: number;
  isFull: boolean;
}

export function normalizeFounderCapacity(value: unknown): FounderCapacity | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;

  const candidate = row as Record<string, unknown>;
  const used = Number(candidate.used);
  const capacity = Number(candidate.capacity);
  const remaining = Number(candidate.remaining);
  const isFull = candidate.is_full;

  if (!Number.isInteger(used) || used < 0) return null;
  if (!Number.isInteger(capacity) || capacity <= 0) return null;
  if (!Number.isInteger(remaining) || remaining < 0) return null;
  if (typeof isFull !== "boolean") return null;

  return {
    used,
    capacity,
    remaining,
    isFull,
  };
}

/** Neutral public copy. The exact seat count stays in the back office. */
export const FOUNDER_LIMIT_NOTICE = "รอบสุดท้าย จำนวนจำกัด";
export const FOUNDER_FULL_NOTICE = "สิทธิ์ราคาเปิดตัวครบแล้ว";

/**
 * What visitors and members see about Founder availability: never the used
 * or remaining count, never a progress bar. A full offer is still stated
 * plainly because the price is no longer available.
 */
export function founderPublicNotice(capacity: Pick<FounderCapacity, "isFull">, lang: "th" | "en" = "th"): string {
  if (lang === "en") return capacity.isFull ? "The launch price is fully taken" : "Final round, limited places";
  return capacity.isFull ? FOUNDER_FULL_NOTICE : FOUNDER_LIMIT_NOTICE;
}

export const FOUNDER_FULL_BADGE = "เต็มแล้ว";

/** Below this many places left the card says how many remain; above it, only the neutral limit. */
export const FOUNDER_LOW_SEATS_THRESHOLD = 20;

/**
 * The badge on the Founder plan card. Normally the neutral limit text; when
 * only a few places are left (20 or fewer) it says how many remain, and when
 * none are left it says it is full. The used count is never shown.
 */
export function founderSeatsBadge(capacity: Pick<FounderCapacity, "isFull" | "remaining">, lang: "th" | "en" = "th"): string {
  if (lang === "en") {
    if (capacity.isFull || capacity.remaining <= 0) return "Full";
    return capacity.remaining <= FOUNDER_LOW_SEATS_THRESHOLD
      ? `${capacity.remaining} ${capacity.remaining === 1 ? "place" : "places"} left`
      : "Final round, limited places";
  }
  if (capacity.isFull || capacity.remaining <= 0) return FOUNDER_FULL_BADGE;
  return capacity.remaining <= FOUNDER_LOW_SEATS_THRESHOLD ? `เหลืออีก ${capacity.remaining} ที่` : FOUNDER_LIMIT_NOTICE;
}
