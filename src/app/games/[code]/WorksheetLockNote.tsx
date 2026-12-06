import Link from "next/link";
import { Lock } from "lucide-react";
import { libraryText } from "@/lib/libraryText";
import { libraryPath, librarySigninHref } from "@/lib/libraryShare";
import { proUpgradeHref } from "@/lib/upgradeFlow";
import { hrefInLang } from "@/lib/siteLang";
import type { WorksheetAccess } from "@/lib/libraryWorksheetAccess";
import type { LiveLang } from "@/lib/liveQuizText";

/*
 * "ใบงานสำหรับ Teacher Pro" (ครูกำหนด 6 ธ.ค.): what a visitor without the plan sees instead of the
 * worksheet, on the worksheet page and under the print button of a set. Only links: the plan link
 * opens the membership page with Teacher Pro picked (nothing is paid or sent until the member
 * chooses to apply there), and sign-in comes back to this game.
 */

/** The membership page with Teacher Pro picked, coming back to this game afterwards. */
export function worksheetPlanHref(code: string, lang: LiveLang): string {
  return hrefInLang(proUpgradeHref({ planId: "teacher", returnTo: libraryPath(code, lang) }), lang);
}

export function WorksheetLockNote({
  code,
  lang,
  access,
  retryHref,
  headingLevel = 2,
}: {
  code: string;
  lang: LiveLang;
  /** Who is asking (never "allowed": they get the worksheet). */
  access: Exclude<WorksheetAccess, "allowed">;
  /** The worksheet address to try again (worksheet page only). */
  retryHref?: string;
  headingLevel?: 1 | 2 | 3;
}) {
  const t = libraryText(lang);
  const Heading = `h${headingLevel}` as "h1" | "h2" | "h3";
  const plan = <Link href={worksheetPlanHref(code, lang)} className={`kru-btn ${access === "member" ? "kru-btn--primary" : "kru-btn--secondary"}`}>{t.worksheetSeePlan}</Link>;
  return (
    <div className="kru-fg-lock" role="region" aria-label={t.worksheetPanelLabel}>
      <Heading className="kru-fg-lock__title"><Lock size={18} aria-hidden="true" /> {t.worksheetLockTitle}</Heading>
      {access === "unknown" ? <p>{t.worksheetUnknown}</p> : <p>{t.worksheetLockText}</p>}
      <p className="kru-fg-lock__free">{t.worksheetLockPlay}</p>
      <div className="kru-fg-actions">
        {access === "unknown" && retryHref ? <a href={retryHref} className="kru-btn kru-btn--primary">{t.worksheetRetry}</a> : null}
        {access === "guest" ? <Link href={librarySigninHref(code, lang)} className="kru-btn kru-btn--primary">{t.worksheetSignIn}</Link> : null}
        {access !== "unknown" ? plan : null}
      </div>
    </div>
  );
}
