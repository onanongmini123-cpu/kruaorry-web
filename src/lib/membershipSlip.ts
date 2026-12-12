import type { SupabaseClient } from "@supabase/supabase-js";
import { fitLongestSide } from "@/lib/imageWebp";

// Web slip upload (migration 093). The picture goes straight from the browser to the private
// `membership-slips` bucket (no server CPU), then `submit_membership_web_slip` records it.
// Pure helpers are unit-tested; the canvas / network parts run in the browser only.

export const SLIP_BUCKET = "membership-slips";
export const SLIP_MAX_ATTEMPTS = 3;
export const SLIP_MAX_SOURCE_BYTES = 10 * 1024 * 1024;
export const SLIP_MAX_SIDE = 1600;
export const SLIP_JPEG_QUALITY = 0.8;

export type SlipFailure = "open" | "limit" | "closed" | "network";

/** `{user_id}/{request_id}/{uuid}.jpg`: the same shape the storage policy and the RPC accept. */
export function slipObjectPath(userId: string, requestId: string, fileId: string): string {
  return `${userId}/${requestId}/${fileId}.jpg`;
}

/** Why a slip could not be sent, from the server's message or a thrown error. Never shows server text. */
export function classifySlipFailure(error: unknown): SlipFailure {
  const message = String((error as { message?: unknown } | null)?.message ?? error ?? "").toLowerCase();
  if (message.includes("slip limit")) return "limit";
  if (message.includes("no longer pending") || message.includes("application not found")) return "closed";
  if (message.includes("cannot open") || message.includes("too large") || message.includes("not an image")) return "open";
  return "network";
}

export function slipAttemptsLeft(attempts: number): number {
  return Math.max(0, SLIP_MAX_ATTEMPTS - Math.max(0, attempts));
}

class SlipOpenError extends Error {
  constructor(reason: string) {
    super(`cannot open: ${reason}`);
  }
}

/** Long side at most 1600px, JPEG ~0.8. Throws a "cannot open" error for huge or unreadable pictures. */
export async function compressSlipToJpeg(file: File): Promise<Blob> {
  if (file.size > SLIP_MAX_SOURCE_BYTES) throw new SlipOpenError("too large");
  if (file.type && !file.type.startsWith("image/")) throw new SlipOpenError("not an image");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new SlipOpenError("unreadable");
  }
  try {
    const { width, height } = fitLongestSide(bitmap.width, bitmap.height, SLIP_MAX_SIDE);
    if (width === 0) throw new SlipOpenError("empty");
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new SlipOpenError("no canvas");
    // A transparent PNG screenshot would turn black as a JPEG: paint white first.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", SLIP_JPEG_QUALITY));
    if (!blob || blob.type !== "image/jpeg" || blob.size === 0) throw new SlipOpenError("encode");
    return blob;
  } finally {
    bitmap.close();
  }
}

export interface WebSlipStatus {
  attempts: number;
  lastUploadedAt: string | null;
}

export async function fetchMyWebSlipStatus(supabase: SupabaseClient, requestId: string): Promise<WebSlipStatus | null> {
  const { data, error } = await supabase.rpc("my_membership_web_slip_status", { p_request_id: requestId });
  if (error) return null;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    attempts: Number(row?.attempts ?? 0) || 0,
    lastUploadedAt: typeof row?.last_uploaded_at === "string" ? row.last_uploaded_at : null,
  };
}

export interface UploadedSlip {
  attempt: number;
  uploadedAt: string;
}

/** Compress, upload (never overwrite), then record. Throws; classify with classifySlipFailure. */
export async function uploadMembershipSlip(
  supabase: SupabaseClient,
  input: { userId: string; requestId: string; file: File },
): Promise<UploadedSlip> {
  const blob = await compressSlipToJpeg(input.file);
  const path = slipObjectPath(input.userId, input.requestId, crypto.randomUUID());
  const upload = await supabase.storage.from(SLIP_BUCKET).upload(path, blob, {
    contentType: "image/jpeg",
    upsert: false,
    cacheControl: "0",
  });
  if (upload.error) throw new Error(upload.error.message || "upload failed");
  const { data, error } = await supabase.rpc("submit_membership_web_slip", { p_request_id: input.requestId, p_path: path });
  if (error) throw new Error(error.message || "submit failed");
  const row = Array.isArray(data) ? data[0] : data;
  return {
    attempt: Number(row?.slip_attempt ?? 1) || 1,
    uploadedAt: typeof row?.slip_uploaded_at === "string" ? row.slip_uploaded_at : new Date().toISOString(),
  };
}
