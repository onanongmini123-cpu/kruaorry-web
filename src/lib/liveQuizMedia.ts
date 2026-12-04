import type { SupabaseClient } from "@supabase/supabase-js";
import { withTimeout } from "@/lib/asyncTimeout";
import { compressImageForUpload } from "@/lib/imageWebp";
import { LIVE_QUIZ_MEDIA_BUCKET, isMediaPath } from "@/lib/liveQuizMediaPath";

export { LIVE_QUIZ_MEDIA_BUCKET, isMediaPath, mediaUrl } from "@/lib/liveQuizMediaPath";

/**
 * Teachers' own pictures for "สร้างเกมเอง" (migration 075).
 *
 * Files live in the PUBLIC bucket `live-quiz-media` (students play without signing in) under
 * opaque names `q/<random uuid v4>.webp|.jpg`: the name never reveals who uploaded it. The
 * database decides who may upload (own files only, plan limit: free 10, paid 300) and checks
 * every saved question so only these names - never outside links - end up in a set.
 */

/** Longest side after shrinking: sharp on a classroom TV, ~50-120 kB as WebP. */
export const LIVE_QUIZ_MEDIA_MAX_SIDE = 960;
/** Mirrors the bucket's file_size_limit (075). */
export const LIVE_QUIZ_MEDIA_MAX_BYTES = 300 * 1024;
/** Camera originals are shrunk in the browser; refuse anything absurd before reading it. */
export const LIVE_QUIZ_MEDIA_MAX_SOURCE_BYTES = 25 * 1024 * 1024;
export const LIVE_QUIZ_MEDIA_FEATURE_ID = "live_quiz.media_max";
/** The teacher ticked "no student faces or real names" once on this device. */
export const LIVE_QUIZ_MEDIA_CONSENT_KEY = "kruaorry.liveQuiz.pictureConsent";

export interface MediaQuota {
  used: number;
  max: number;
}

export type MediaResult<T> = { ok: true; value: T } | { ok: false; code: "auth" | "quota" | "type" | "size" | "network" | "error" };

export function quotaLeft(quota: MediaQuota | null): number {
  if (!quota) return 0;
  return Math.max(0, quota.max - quota.used);
}

export async function fetchMediaQuota(supabase: SupabaseClient): Promise<MediaResult<MediaQuota>> {
  const result = await withTimeout(Promise.resolve(supabase.rpc("live_quiz_media_quota").maybeSingle()), "picture quota");
  if (!result.ok) return { ok: false, code: "network" };
  const { data, error } = result.value as { data: { used?: unknown; max?: unknown } | null; error: { code?: string } | null };
  if (error) return { ok: false, code: error.code === "42501" ? "auth" : "error" };
  const used = Number(data?.used);
  const max = Number(data?.max);
  if (!Number.isFinite(used) || !Number.isFinite(max)) return { ok: false, code: "error" };
  return { ok: true, value: { used, max } };
}

export interface MyPicture {
  path: string;
  createdAt: string;
  bytes: number;
}

/** The signed-in teacher's own pictures, newest first (storage only lists the owner's files). */
export async function listMyPictures(supabase: SupabaseClient): Promise<MediaResult<MyPicture[]>> {
  const result = await withTimeout(
    Promise.resolve(supabase.storage.from(LIVE_QUIZ_MEDIA_BUCKET).list("q", { limit: 1000, sortBy: { column: "created_at", order: "desc" } })),
    "my pictures",
  );
  if (!result.ok) return { ok: false, code: "network" };
  const { data, error } = result.value;
  if (error || !data) return { ok: false, code: "error" };
  const pictures: MyPicture[] = [];
  for (const item of data) {
    const path = `q/${item.name}`;
    if (!isMediaPath(path)) continue;
    const size = Number((item.metadata as { size?: unknown } | null)?.size);
    pictures.push({ path, createdAt: item.created_at ?? "", bytes: Number.isFinite(size) ? size : 0 });
  }
  return { ok: true, value: pictures };
}

function newMediaPath(extension: "webp" | "jpg"): string {
  return `q/${crypto.randomUUID()}.${extension}`;
}

/** Shrinks the picture in the browser, then uploads it. The database enforces the plan limit. */
export async function uploadPicture(supabase: SupabaseClient, file: File): Promise<MediaResult<string>> {
  if (!/^image\/(jpeg|png|webp|gif|heic|heif|avif|bmp)$/i.test(file.type || "")) return { ok: false, code: "type" };
  if (file.size <= 0 || file.size > LIVE_QUIZ_MEDIA_MAX_SOURCE_BYTES) return { ok: false, code: "size" };
  let image;
  try {
    image = await compressImageForUpload(file, LIVE_QUIZ_MEDIA_MAX_SIDE, 0.8, 0.82, { longestSide: true });
  } catch {
    return { ok: false, code: "type" };
  }
  if (image.blob.size > LIVE_QUIZ_MEDIA_MAX_BYTES) {
    // A very detailed photo: try once more, smaller.
    try {
      image = await compressImageForUpload(file, 720, 0.7, 0.72, { longestSide: true });
    } catch {
      return { ok: false, code: "type" };
    }
    if (image.blob.size > LIVE_QUIZ_MEDIA_MAX_BYTES) return { ok: false, code: "size" };
  }
  const path = newMediaPath(image.extension);
  const result = await withTimeout(
    Promise.resolve(supabase.storage.from(LIVE_QUIZ_MEDIA_BUCKET).upload(path, image.blob, {
      contentType: image.contentType,
      cacheControl: "31536000",
      upsert: false,
    })),
    "picture upload",
    20000,
  );
  if (!result.ok) return { ok: false, code: "network" };
  const { error } = result.value;
  if (error) {
    const message = `${(error as { message?: string }).message ?? ""} ${(error as { statusCode?: string }).statusCode ?? ""}`;
    // Over the plan limit the insert policy refuses the row (403 / row-level security).
    return { ok: false, code: /row-level security|403|Unauthorized/i.test(message) ? "quota" : "error" };
  }
  return { ok: true, value: path };
}

export async function deletePicture(supabase: SupabaseClient, path: string): Promise<MediaResult<true>> {
  if (!isMediaPath(path)) return { ok: false, code: "error" };
  const result = await withTimeout(Promise.resolve(supabase.storage.from(LIVE_QUIZ_MEDIA_BUCKET).remove([path])), "picture delete");
  if (!result.ok) return { ok: false, code: "network" };
  const { data, error } = result.value;
  if (error || !data || data.length === 0) return { ok: false, code: "error" };
  return { ok: true, value: true };
}

/** Every picture path a question uses (question picture first, then choice pictures). */
export function picturesInQuestion(question: { img?: string; imgs?: (string | null)[] }): string[] {
  const found: string[] = [];
  if (isMediaPath(question.img)) found.push(question.img);
  for (const path of question.imgs ?? []) if (isMediaPath(path)) found.push(path);
  return found;
}

/** How many of the teacher's sets use each picture (for "ใช้ใน n ชุด" and safe deleting). */
export function pictureUsage(sets: readonly { questions: readonly { img?: string; imgs?: (string | null)[] }[] }[]): Map<string, number> {
  const usage = new Map<string, number>();
  for (const set of sets) {
    const inSet = new Set<string>();
    for (const question of set.questions) for (const path of picturesInQuestion(question)) inSet.add(path);
    for (const path of inSet) usage.set(path, (usage.get(path) ?? 0) + 1);
  }
  return usage;
}
