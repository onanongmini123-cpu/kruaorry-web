"use client";

import { decorSpot, type LiveTheme } from "@/lib/liveQuizThemes";
import "./themes.css";

/** Animated scenery behind the game (CSS + emoji only). Purely decorative. */
export function ThemeBackdrop({ theme }: { theme: LiveTheme }) {
  const items = [...theme.decor, ...theme.decor];
  return (
    <div className={`kru-backdrop kru-backdrop--${theme.backdrop}`} aria-hidden="true">
      {theme.backdrop === "stars" && <><span className="kru-backdrop__stars" /><span className="kru-backdrop__stars kru-backdrop__stars--far" /></>}
      {theme.backdrop === "bubbles" && Array.from({ length: 14 }, (_, index) => {
        const spot = decorSpot(index + 3, 14);
        return (
          <span
            key={`b${index}`}
            className="kru-backdrop__bubble"
            style={{ left: `${spot.left}%`, width: `${10 + (index % 5) * 6}px`, animationDelay: `${spot.delay}s`, animationDuration: `${spot.duration + 4}s` }}
          />
        );
      })}
      {items.map((emoji, index) => {
        const spot = decorSpot(index, items.length);
        return (
          <span
            key={`d${index}`}
            className="kru-backdrop__item"
            style={{
              left: `${spot.left}%`,
              top: `${spot.top}%`,
              fontSize: `${Math.round(28 * spot.scale)}px`,
              animationDelay: `${spot.delay}s`,
              animationDuration: `${spot.duration}s`,
            }}
          >
            {emoji}
          </span>
        );
      })}
      {theme.backdrop === "candy" && (
        <svg className="kru-backdrop__ground" viewBox="0 0 1200 160" preserveAspectRatio="none">
          <path d="M0 160 C 200 40, 400 40, 600 120 S 1000 40, 1200 100 L1200 160 Z" fill="#ffd1e8" />
          <path d="M0 160 C 250 90, 450 100, 650 140 S 1000 90, 1200 130 L1200 160 Z" fill="#ffe7a8" />
        </svg>
      )}
      {theme.backdrop === "bubbles" && (
        <svg className="kru-backdrop__ground" viewBox="0 0 1200 160" preserveAspectRatio="none">
          <path d="M0 160 L0 110 Q 300 70 600 115 T 1200 100 L1200 160 Z" fill="#f5d9a3" />
          <path d="M80 120 q -20 -60 10 -110 M110 120 q 25 -50 -5 -95 M1080 118 q -25 -55 8 -105 M1110 118 q 20 -45 -6 -90" stroke="#2f9e7a" strokeWidth="10" fill="none" strokeLinecap="round" />
        </svg>
      )}
      {theme.backdrop === "leaves" && (
        <svg className="kru-backdrop__ground" viewBox="0 0 1200 160" preserveAspectRatio="none">
          <path d="M0 160 C 150 60, 350 60, 500 130 S 850 60, 1200 110 L1200 160 Z" fill="#3f8f3a" />
          <path d="M0 160 C 200 110, 420 110, 620 150 S 1000 110, 1200 140 L1200 160 Z" fill="#2f6f2a" />
        </svg>
      )}
    </div>
  );
}
