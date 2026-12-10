import type { ReactElement } from "react";
import { SOCIAL_LINKS, type SocialNetwork } from "@/lib/socialLinks";

/* Simple one-colour marks (drawn here, no extra library); the name next to each says which it is. */
const ICONS: Record<SocialNetwork, ReactElement> = {
  facebook: <path d="M14 8.5V6.8c0-.8.2-1.3 1.4-1.3H17V2.6c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v1.9H8v3.2h2.6V22H14v-10.3h2.6l.4-3.2H14z" />,
  youtube: <path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15.1V8.9l5.2 3.1L10 15.1z" />,
  tiktok: <path d="M16.6 2h-3.2v13.3a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V9.2a6.1 6.1 0 1 0 5.2 6V8.6a7.4 7.4 0 0 0 4.4 1.4V6.8a4.4 4.4 0 0 1-4.4-4.4V2z" />,
  line: <path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.3 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.5s5.9-3.5 8.1-6C21.6 14.3 22 12.7 22 11c0-4.4-4.5-8-10-8zM8.3 13.4H6.4a.5.5 0 0 1-.5-.5V9.1a.5.5 0 0 1 1 0v3.3h1.4a.5.5 0 0 1 0 1zm2 -.5a.5.5 0 0 1-1 0V9.1a.5.5 0 0 1 1 0v3.8zm4.6 0a.5.5 0 0 1-.9.3l-2-2.6v2.3a.5.5 0 0 1-1 0V9.1a.5.5 0 0 1 .9-.3l2 2.7V9.1a.5.5 0 0 1 1 0v3.8zm3.1-2.4a.5.5 0 0 1 0 1h-1.4v.9h1.4a.5.5 0 0 1 0 1h-1.9a.5.5 0 0 1-.5-.5V9.1a.5.5 0 0 1 .5-.5h1.9a.5.5 0 0 1 0 1h-1.4v.9H18z" />,
};

/**
 * KruAorry's Facebook, YouTube, TikTok and LINE OA for the footer: icon + name, opens a new tab,
 * each target at least 44px tall, wraps on narrow phones instead of widening the page.
 */
export function SocialLinks({ lang = "th" }: { lang?: "th" | "en" }) {
  return (
    <ul className="kru-social" aria-label={lang === "en" ? "KruAorry on social media" : "ติดตามครูอรรี่"}>
      {SOCIAL_LINKS.map((link) => (
        <li key={link.network}>
          <a href={link.url} target="_blank" rel="noopener" aria-label={link.label[lang]} title={link.label[lang]} className={`kru-social__link kru-social__link--${link.network}`}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false">{ICONS[link.network]}</svg>
            <span>{link.name}</span>
          </a>
        </li>
      ))}
      <style>{`
        .kru-social { list-style: none; margin: var(--sp-3) 0 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: var(--sp-2); max-width: 100%; }
        .kru-social__link { min-height: 44px; min-width: 44px; display: inline-flex; align-items: center; gap: 8px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--border-subtle); background: var(--surface-card, #fff); color: var(--text-default, inherit); font-size: var(--fs-14, 14px); font-weight: 600; text-decoration: none; }
        .kru-social__link:hover { border-color: var(--purple-300); color: var(--purple-700); }
        .kru-social__link:focus-visible { outline: 3px solid var(--purple-500); outline-offset: 2px; }
        .kru-social__link--facebook svg { color: #1877f2; }
        .kru-social__link--youtube svg { color: #ff0000; }
        .kru-social__link--tiktok svg { color: #111; }
        .kru-social__link--line svg { color: #06c755; }
        @media (max-width: 360px) { .kru-social__link { padding: 0 11px; gap: 6px; } }
      `}</style>
    </ul>
  );
}
