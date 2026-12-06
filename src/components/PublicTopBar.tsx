import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { LangSwitch } from "@/components/LangSwitch";
import type { LiveLang } from "@/lib/liveQuizText";
import "./PublicTopBar.css";

interface PublicTopBarProps {
  actionHref: string;
  actionLabel: string;
  /**
   * ไทย | English beside the action link (เกมจากเพื่อนครู and the resource library); TH | EN on phones.
   * The switch changes the language on this page itself; `thHref`/`enHref` are the two addresses of the
   * page (kept for callers and the /en links; the switch no longer opens them).
   */
  lang?: { current: LiveLang; thHref?: string; enHref?: string; label: string };
}

/** Brand link plus one account/navigation link, shared by the public resource pages. */
export function PublicTopBar({ actionHref, actionLabel, lang }: PublicTopBarProps) {
  const action = <Link href={actionHref} className="kru-topbar__action">{actionLabel}</Link>;
  return (
    <header className="kru-topbar">
      <div className="kru-topbar__inner">
        {/* English pages' brand link goes to the English home page (เว็บ 2 ภาษา). */}
        {lang?.current === "en"
          ? <Link href="/en" className="kru-topbar__brand"><Mascot size={34} decorative /> KruAorry</Link>
          : <Link href="/" className="kru-topbar__brand"><Mascot size={34} /> KruAorry</Link>}
        {lang ? (
          <div className="kru-topbar__end">
            <LangSwitch label={lang.label} shortOnPhones />
            {action}
          </div>
        ) : action}
      </div>
    </header>
  );
}
