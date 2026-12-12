import type { Metadata } from "next";
import { EmailPreferences } from "./EmailPreferences";

export const metadata: Metadata = {
  title: "ตั้งค่าอีเมล · KruAorry",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Client-rendered: the token in the link is read in the browser, so the page itself stays static (no server work).
export default function EmailPreferencesPage() {
  return <EmailPreferences />;
}
