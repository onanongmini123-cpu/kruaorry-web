// Owner page /admin/emails: labels and parsing for the queue and the "what would be sent" preview (migration 094).

export const EMAIL_KIND_LABEL: Readonly<Record<string, string>> = {
  trial_welcome: "ยินดีต้อนรับผู้ทดลอง",
  trial_mid: "ชวนลองเกมแข่งสด (กลางทดลอง)",
  trial_expired: "ทดลองหมดแล้ว",
  trial_last: "ทดลองหมด (ครั้งสุดท้าย)",
  request_nudge1: "คำขอรอสลิป (ครั้งที่ 1)",
  request_nudge2: "คำขอรอสลิป (ครั้งที่ 2)",
  request_approved: "เปิดสิทธิ์แล้ว (ทำรายการ)",
  grant_notice: "แจ้งให้สิทธิ์ (ทำรายการ)",
};

export const EMAIL_STATUS_LABEL: Readonly<Record<string, string>> = {
  queued: "รอส่ง",
  sent: "ส่งแล้ว",
  cancelled: "ยกเลิก",
  failed: "ส่งไม่สำเร็จ",
};

/** Order the preview table the way the brief lists them. */
export const LIFECYCLE_KIND_ORDER = ["trial_welcome", "trial_mid", "trial_expired", "trial_last", "request_nudge1", "request_nudge2"] as const;

export type PreviewItem = { kind: string; fullName: string | null; emailMasked: string | null };
export type PreviewGroup = { kind: string; label: string; count: number; people: PreviewItem[] };

export function parsePreview(data: unknown): PreviewItem[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row) => {
    const r = row as { kind?: unknown; full_name?: unknown; email_masked?: unknown };
    if (typeof r.kind !== "string") return [];
    return [{
      kind: r.kind,
      fullName: typeof r.full_name === "string" && r.full_name.trim() ? r.full_name : null,
      emailMasked: typeof r.email_masked === "string" ? r.email_masked : null,
    }];
  });
}

/** Every lifecycle kind appears (with 0 when nobody is due), so the owner sees the whole picture. */
export function groupPreview(items: PreviewItem[]): PreviewGroup[] {
  return LIFECYCLE_KIND_ORDER.map((kind) => {
    const people = items.filter((item) => item.kind === kind);
    return { kind, label: EMAIL_KIND_LABEL[kind] ?? kind, count: people.length, people };
  });
}

export type QueueItem = {
  kind: string; status: string; isTest: boolean; emailMasked: string | null;
  createdAt: string; sentAt: string | null; attempts: number; reason: string | null;
};

export function parseQueue(data: unknown): QueueItem[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row) => {
    const r = row as Record<string, unknown>;
    if (typeof r.kind !== "string" || typeof r.status !== "string" || typeof r.created_at !== "string") return [];
    return [{
      kind: r.kind, status: r.status, isTest: r.is_test === true,
      emailMasked: typeof r.email_masked === "string" ? r.email_masked : null,
      createdAt: r.created_at, sentAt: typeof r.sent_at === "string" ? r.sent_at : null,
      attempts: typeof r.attempts === "number" ? r.attempts : 0,
      reason: typeof r.reason === "string" ? r.reason : null,
    }];
  });
}

export function reasonText(item: QueueItem): string {
  if (item.reason?.startsWith("resend_")) return `ผู้ให้บริการตอบ ${item.reason.slice(7)}`;
  if (item.reason === "no_longer_due") return "ไม่เข้าเงื่อนไขแล้วตอนจะส่ง";
  if (item.reason === "missing_data") return "ข้อมูลไม่ครบ (เช่น อ่านราคาไม่ได้)";
  if (item.reason === "rate_limited" || item.reason === "rate_limited_earlier_in_run") return "ผู้ให้บริการขอให้รอ";
  return item.reason ?? "";
}
