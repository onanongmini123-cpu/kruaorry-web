import { YouTubeClickToPlay } from "@/components/YouTubeClickToPlay";
import { isYouTubeVideoId } from "@/lib/youtube";
import { SITE_EN } from "@/lib/siteText";

/**
 * "How to play" video under the resource summary. Renders nothing for a
 * missing or malformed id, so a resource without a video looks exactly as it
 * did before.
 */
export function HowToPlayVideo({ videoId, resourceTitle, lang = "th" }: { videoId: string | null; resourceTitle: string; lang?: "th" | "en" }) {
  if (!isYouTubeVideoId(videoId)) return null;
  return (
    <section className="kru-card kru-detail__section kru-detail__video" aria-labelledby="how-to-play-video-heading">
      <h2 id="how-to-play-video-heading">{lang === "en" ? SITE_EN.media.videoHeading : "วิดีโอแนะนำวิธีเล่น"}</h2>
      <YouTubeClickToPlay videoId={videoId} title={lang === "en" ? SITE_EN.media.videoTitle(resourceTitle) : `วิดีโอแนะนำวิธีเล่น ${resourceTitle}`} lang={lang} />
    </section>
  );
}
