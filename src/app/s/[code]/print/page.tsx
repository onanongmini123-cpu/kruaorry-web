import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuizPrintView } from "@/components/live/QuizPrintView";
import { loadSharedSet } from "../shared";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ answers?: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const set = await loadSharedSet(code);
  return { title: set ? `ใบงาน: ${set.title}` : "ไม่พบใบงาน", robots: { index: false, follow: false } };
}

export default async function SharedSetPrintPage({ params, searchParams }: Props) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  const set = await loadSharedSet(code);
  if (!set) notFound();
  return (
    <QuizPrintView
      title={set.title}
      questions={set.questions}
      lang="th"
      slug="shared"
      initialAnswers={query.answers === "1"}
      backHref={`/s/${code}`}
    />
  );
}
