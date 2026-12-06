"use client";

import { useState, type CSSProperties } from "react";
import { ClipboardCheck, FileDown, FileSpreadsheet, Gamepad2, Image as ImageIcon } from "lucide-react";
import type { PublicResource } from "./catalog";
import { SITE_EN } from "@/lib/siteText";

const ICONS = {
  web_app: Gamepad2,
  google_template: FileSpreadsheet,
  google_form: ClipboardCheck,
  file_download: FileDown,
} satisfies Record<PublicResource["deliveryMode"], typeof Gamepad2>;

interface PublicResourceCoverProps {
  title: string;
  url: string | null;
  deliveryMode: PublicResource["deliveryMode"];
  style?: CSSProperties;
  eager?: boolean;
  fallback?: "affordance" | "neutral";
  /** English pages (เว็บ 2 ภาษา) describe the picture in English. */
  lang?: "th" | "en";
}

export function PublicResourceCover({ title, url, deliveryMode, style, eager = false, fallback = "affordance", lang = "th" }: PublicResourceCoverProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const Icon = ICONS[deliveryMode];
  const showImage = Boolean(url) && failedUrl !== url;

  return (
    <div
      style={{
        width: "100%",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        color: "var(--purple-700)",
        background: "linear-gradient(135deg, var(--purple-100), var(--pink-50), var(--blue-100))",
        ...style,
      }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url ?? undefined}
          alt={lang === "en" ? SITE_EN.media.coverAlt(title) : `ภาพปก ${title}`}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(url)}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <span role="img" aria-label={lang === "en" ? SITE_EN.media.pictureFor(title) : `ภาพประกอบ ${title}`}>
          {fallback === "neutral"
            ? <ImageIcon size={38} strokeWidth={1.5} aria-hidden="true" />
            : <Icon size={42} strokeWidth={1.5} aria-hidden="true" />}
        </span>
      )}
    </div>
  );
}
