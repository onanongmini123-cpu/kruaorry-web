import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuizPrintView } from "@/components/live/QuizPrintView";
import { libraryText } from "@/lib/libraryText";
import { libraryPath } from "@/lib/libraryShare";
import type { LiveLang } from "@/lib/liveQuizText";
import { loadLibrarySet } from "../../data";

/** The worksheet of a library set: /games/<code>/print in Thai, /en/games/<code>/print in English. */

export async function libraryPrintMetadata(code: string, lang: LiveLang): Promise<Metadata> {
  const t = libraryText(lang);
  const loaded = await loadLibrarySet(code);
  const set = loaded.state === "ok" ? loaded.value : null;
  return { title: set ? t.printMetaTitle(set.title) : t.printMissing, robots: { index: false, follow: false } };
}

export async function LibraryPrint({ code, lang, answers }: { code: string; lang: LiveLang; answers: boolean }) {
  const loaded = await loadLibrarySet(code);
  const set = loaded.state === "ok" ? loaded.value : null;
  if (!set) notFound();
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
