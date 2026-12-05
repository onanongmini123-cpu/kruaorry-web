import type { Metadata } from "next";
import { LibraryPrint, libraryPrintMetadata } from "./LibraryPrint";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ answers?: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return libraryPrintMetadata(code, "th");
}

export default async function LibrarySetPrintPage({ params, searchParams }: Props) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  return <LibraryPrint code={code} lang="th" answers={query.answers === "1"} />;
}
