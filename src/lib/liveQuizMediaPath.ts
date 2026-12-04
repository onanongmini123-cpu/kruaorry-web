/**
 * Uploaded "สร้างเกมเอง" files: name rules and public address only, so any page (server or
 * client) can show a picture or play a sound without pulling in the upload code.
 *
 * Files live in the PUBLIC bucket `live-quiz-media` under opaque names: pictures (075)
 * `q/<random uuid v4>.webp|.jpg`, sounds (076) `q/<random uuid v4>.mp3` - the name never
 * reveals who uploaded it.
 */

export const LIVE_QUIZ_MEDIA_BUCKET = "live-quiz-media";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const MEDIA_PATH = new RegExp(`^q/${UUID}\\.(webp|jpg)$`);
const SOUND_PATH = new RegExp(`^q/${UUID}\\.mp3$`);

export type MediaKind = "picture" | "sound";

/** A picture: same rule as public.live_quiz_media_path_ok (075). */
export function isMediaPath(value: unknown): value is string {
  return typeof value === "string" && MEDIA_PATH.test(value);
}

/** A sound: same rule as public.live_quiz_sound_path_ok (076). */
export function isSoundPath(value: unknown): value is string {
  return typeof value === "string" && SOUND_PATH.test(value);
}

/** Which kind of uploaded file a path names, or null for anything that is not one of ours. */
export function mediaKind(value: unknown): MediaKind | null {
  if (isMediaPath(value)) return "picture";
  if (isSoundPath(value)) return "sound";
  return null;
}

function publicUrl(path: string): string | null {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  if (!base) return null;
  return `${base}/storage/v1/object/public/${LIVE_QUIZ_MEDIA_BUCKET}/${path}`;
}

/** Public address of an uploaded picture, or null for anything that is not one of ours. */
export function mediaUrl(path: unknown): string | null {
  return isMediaPath(path) ? publicUrl(path) : null;
}

/** Public address of an uploaded sound, or null for anything that is not one of ours. */
export function soundUrl(path: unknown): string | null {
  return isSoundPath(path) ? publicUrl(path) : null;
}
