import React from "react";
import { SITE_EN } from "@/lib/siteText";

interface MascotProps {
  size?: number | string;
  decorative?: boolean;
  /** English pages (เว็บ 2 ภาษา) describe the picture in English. */
  lang?: "th" | "en";
  /** A description for this spot (SEO/screen readers); otherwise the generic mascot name. Ignored when decorative. */
  alt?: string;
}

export function Mascot({ size = 48, decorative = false, lang = "th", alt }: MascotProps) {
  const px = typeof size === "number" ? `${size}px` : size;
  return (
    <div style={{ width: px, height: px, borderRadius: "999px", flex: "0 0 auto", overflow: "hidden" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/mascot.png"
        alt={decorative ? "" : alt ?? (lang === "en" ? SITE_EN.media.mascot : "มาสคอตครูอรรี่")}
        aria-hidden={decorative || undefined}
        width={960}
        height={960}
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
    </div>
  );
}
