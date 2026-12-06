import type { ReactNode } from "react";
import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { LangButton } from "@/components/LangSwitch";

/**
 * The English terms and privacy pages (ใช้ได้ทั่วโลก ขั้น 5, ครูเลือก "แปลตรงจากฉบับไทย"). They are
 * translations of /terms and /privacy, laid out like them; the Thai text is the one that applies.
 * Its Thai title shows the Thai text here, at the same address (เว็บ 2 ภาษา แบบ Kahoot).
 */
export function LegalPage({ title, updated, thaiTitle, children }: {
  title: string;
  updated: string;
  thaiTitle: string;
  children: ReactNode;
}) {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "var(--sp-8) var(--sp-5)" }}>
      <Link href="/en/games" style={{ minHeight: "var(--tap-min)", display: "inline-flex", alignItems: "center", gap: 10, textDecoration: "none", color: "inherit" }}>
        <Mascot size={32} decorative />
        <span style={{ fontFamily: "var(--font-display)", fontWeight: "var(--fw-bold)" }}>KruAorry</span>
      </Link>
      <h1 style={{ marginTop: "var(--sp-7)", fontSize: "var(--fs-30)" }}>{title}</h1>
      <p style={{ marginTop: "var(--sp-3)", color: "var(--text-muted)" }}>{updated}</p>
      <p style={{ marginTop: "var(--sp-4)", padding: "10px 14px", borderRadius: "var(--r-md)", background: "var(--surface-brand-wash)", fontSize: "var(--fs-14)" }}>
        This is an English translation of our Thai page. If the two differ, the Thai version applies:{" "}
        <LangButton to="th" className="kru-langlink">{thaiTitle}</LangButton>
      </p>
      <div style={{ marginTop: "var(--sp-7)", display: "grid", gap: "var(--sp-6)", fontSize: "var(--fs-16)", lineHeight: "var(--lh-loose)" }}>
        {children}
      </div>
    </main>
  );
}

export const h2Style = { fontSize: "var(--fs-20)", marginBottom: 8 } as const;
