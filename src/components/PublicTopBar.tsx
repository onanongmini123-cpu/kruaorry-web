import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { LangSwitch } from "@/components/LangSwitch";
import type { LiveLang } from "@/lib/liveQuizText";
import "./PublicTopBar.css";

interface PublicTopBarProps {
  actionHref: string;
  actionLabel: string;
  /** ไทย | English beside the action link (the "เกมจากเพื่อนครู" pages only). */
  lang?: { current: LiveLang; thHref: string; enHref: string; label: string };
}

/** Brand link plus one account/navigation link, shared by the public resource pages. */
export function PublicTopBar({ actionHref, actionLabel, lang }: PublicTopBarProps) {
  const action = <Link href={actionHref} className="kru-topbar__action">{actionLabel}</Link>;
  return (
    <header className="kru-topbar">
      <div className="kru-topbar__inner">
        {/* The rest of the site is Thai, so the English pages' brand link goes to the English games home. */}
        {lang?.current === "en"
          ? <Link href="/en/games" className="kru-topbar__brand"><Mascot size={34} decorative /> KruAorry</Link>
          : <Link href="/" className="kru-topbar__brand"><Mascot size={34} /> KruAorry</Link>}
        {lang ? (
          <div className="kru-topbar__end">
            <LangSwitch {...lang} />
            {action}
          </div>
        ) : action}
      </div>
    </header>
  );
}
