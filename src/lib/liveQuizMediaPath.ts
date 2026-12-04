/**
 * Uploaded "สร้างเกมเอง" pictures (migration 075): name rules and public address only, so any
 * page (server or client) can show a picture without pulling in the upload code.
 *
 * Files live in the PUBLIC bucket `live-quiz-media` under opaque names
 * `q/<random uuid v4>.webp|.jpg` - the name never reveals who uploaded it.
 */

export const LIVE_QUIZ_MEDIA_BUCKET = "live-quiz-media";

const MEDIA_PATH = /^q\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(webp|jpg)$/;

/** Same rule as public.live_quiz_media_path_ok (075). */
export function isMediaPath(value: unknown): value is string {
  return typeof value === "string" && MEDIA_PATH.test(value);
}

/** Public address of an uploaded picture, or null for anything that is not one of ours. */
export function mediaUrl(path: unknown): string | null {
  if (!isMediaPath(path)) return null;
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  if (!base) return null;
  return `${base}/storage/v1/object/public/${LIVE_QUIZ_MEDIA_BUCKET}/${path}`;
}
