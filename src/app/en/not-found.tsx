import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { Button } from "@/components/ui";
import { SITE_EN } from "@/lib/siteText";

// The English pages' "not found" (เว็บ 2 ภาษา): the same page as the Thai one, in English.
export default function EnglishNotFound() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "var(--sp-5)", textAlign: "center" }}>
      <Mascot size={72} lang="en" />
      <h1 style={{ marginTop: "var(--sp-6)", fontSize: "var(--fs-30)" }}>{SITE_EN.notFound.title}</h1>
      <p style={{ marginTop: "var(--sp-3)", color: "var(--text-muted)", maxWidth: 420 }}>
        {SITE_EN.notFound.text}
      </p>
      <Link href="/en" style={{ marginTop: "var(--sp-7)" }}>
        <Button size="lg">{SITE_EN.notFound.home}</Button>
      </Link>
    </div>
  );
}
