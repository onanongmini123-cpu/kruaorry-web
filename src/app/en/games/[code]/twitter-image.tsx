import { SHARE_IMAGE_ALT_EN, renderShareImage } from "../../../games/[code]/shareImage";

export const alt = SHARE_IMAGE_ALT_EN;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Drawn once per set code and kept for a day (ISR), not on every request: the picture only shows
// the set's title and first question. No code is built ahead; each is drawn on its first request.
export const revalidate = 86400;
export function generateStaticParams(): { code: string }[] {
  return [];
}

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return renderShareImage(code, "en");
}
