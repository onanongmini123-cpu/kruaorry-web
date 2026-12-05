import { SHARE_IMAGE_ALT_EN, renderShareImage } from "../../../games/[code]/shareImage";

export const alt = SHARE_IMAGE_ALT_EN;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return renderShareImage(code, "en");
}
