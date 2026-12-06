import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { QuizPrintView } from "@/components/live/QuizPrintView";
import { Mascot } from "@/components/Mascot";
import { PublicTopBar } from "@/components/PublicTopBar";
import { libraryText } from "@/lib/libraryText";
import { libraryHomePath, libraryPath } from "@/lib/libraryShare";
import type { LiveLang } from "@/lib/liveQuizText";
import { loadLibrarySet, loadWorksheetAccess } from "../../data";
import { WorksheetLockNote } from "../WorksheetLockNote";
import "../../games.css";

/**
 * The worksheet of a library set: /games/<code>/print in Thai, /en/games/<code>/print in English.
 * Teacher Pro, Founder, a running Teacher Pro trial and site staff get the worksheet and answer
 * key; everyone else gets "ใบงานสำหรับ Teacher Pro" instead (ครูกำหนด 6 ธ.ค.). This is decided here
 * on the server for every request, the direct address and ?answers=1 alike, and the questions are
 * never sent to a visitor who is shown the notice.
 */

export async function libraryPrintMetadata(code: string, lang: LiveLang): Promise<Metadata> {
  const t = libraryText(lang);
  const loaded = await loadLibrarySet(code);
  const set = loaded.state === "ok" ? loaded.value : null;
  return { title: set ? t.printMetaTitle(set.title) : t.printMissing, robots: { index: false, follow: false } };
}

export async function LibraryPrint({ code, lang, answers }: { code: string; lang: LiveLang; answers: boolean }) {
  const [loaded, access] = await Promise.all([loadLibrarySet(code), loadWorksheetAccess()]);
  const set = loaded.state === "ok" ? loaded.value : null;
  if (!set) notFound();
  if (access !== "allowed") {
    const t = libraryText(lang);
    const back = libraryPath(set.code, lang);
    return (
      <div className="kru-fg" lang={lang}>
        <PublicTopBar actionHref={libraryHomePath(lang)} actionLabel={t.libraryName} />
        <main className="kru-fg__main">
          <Link href={back} className="kru-fg-back"><ArrowLeft size={18} aria-hidden="true" /> {t.worksheetBack}</Link>
          <div className="kru-fg-lockpage">
            <Mascot size={72} decorative />
            <p className="kru-fg-lockpage__set">{set.title}</p>
            <WorksheetLockNote code={set.code} lang={lang} access={access} retryHref={`${back}/print${answers ? "?answers=1" : ""}`} headingLevel={1} />
          </div>
        </main>
      </div>
    );
  }
  return (
    <QuizPrintView
      title={set.title}
      questions={set.questions}
      lang={lang}
      slug={`library-${set.code}`}
      initialAnswers={answers}
      backHref={libraryPath(set.code, lang)}
    />
  );
}
