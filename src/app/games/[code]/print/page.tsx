import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuizPrintView } from "@/components/live/QuizPrintView";
import { loadLibrarySet } from "../../data";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ answers?: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const loaded = await loadLibrarySet(code);
  const set = loaded.state === "ok" ? loaded.value : null;
  return { title: set ? `ใบงาน: ${set.title}` : "ไม่พบใบงาน", robots: { index: false, follow: false } };
}

export default async function LibrarySetPrintPage({ params, searchParams }: Props) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  const loaded = await loadLibrarySet(code);
  const set = loaded.state === "ok" ? loaded.value : null;
  if (!set) notFound();
  return (
    <QuizPrintView
      title={set.title}
      questions={set.questions}
      lang="th"
      slug={`library-${set.code}`}
      initialAnswers={query.answers === "1"}
      backHref={`/games/${set.code}`}
    />
  );
}
