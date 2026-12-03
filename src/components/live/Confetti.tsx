"use client";

import "./themes.css";

/** A short burst of paper confetti; change `burst` to fire again. Same layout every render. */
export function Confetti({ burst, colors }: { burst: number; colors: readonly string[] }) {
  if (burst <= 0) return null;
  return (
    <div className="kru-confetti" key={burst} aria-hidden="true">
      {Array.from({ length: 44 }, (_, index) => {
        const left = (index * 37 + burst * 11) % 100;
        const delay = ((index * 13) % 10) / 25;
        const duration = 1.6 + ((index * 7) % 10) / 10;
        const size = 7 + (index % 4) * 3;
        const drift = ((index % 7) - 3) * 18;
        return (
          <span
            key={index}
            style={{
              left: `${left}%`,
              width: `${size}px`,
              height: `${size * (index % 2 ? 1.6 : 0.8)}px`,
              background: colors[index % colors.length],
              animationDelay: `${delay}s`,
              animationDuration: `${duration}s`,
              ["--drift" as string]: `${drift}px`,
              borderRadius: index % 3 === 0 ? "50%" : "2px",
            }}
          />
        );
      })}
    </div>
  );
}
