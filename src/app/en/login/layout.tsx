import type { Metadata } from "next";

// Like /login: an account page, not a search destination (it stays crawlable so the noindex tag is seen).
export const metadata: Metadata = {
  title: "Sign in or create a free teacher account",
  robots: { index: false, follow: true },
  alternates: { languages: { th: "/login", en: "/en/login" } },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
