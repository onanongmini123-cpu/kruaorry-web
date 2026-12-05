import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { Button } from "@/components/ui";

// The English pages' "not found" (เว็บ 2 ภาษา): the same page as the Thai one, in English.
export default function EnglishNotFound() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "var(--sp-5)", textAlign: "center" }}>
      <Mascot size={72} lang="en" />
      <h1 style={{ marginTop: "var(--sp-6)", fontSize: "var(--fs-30)" }}>Page not found</h1>
      <p style={{ marginTop: "var(--sp-3)", color: "var(--text-muted)", maxWidth: 420 }}>
        The page you are looking for may have moved or does not exist.
      </p>
      <Link href="/en" style={{ marginTop: "var(--sp-7)" }}>
        <Button size="lg">Back to the home page</Button>
      </Link>
    </div>
  );
}
