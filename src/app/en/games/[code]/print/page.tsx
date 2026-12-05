import type { Metadata } from "next";
import { LibraryPrint, libraryPrintMetadata } from "../../../../games/[code]/print/LibraryPrint";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ answers?: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return libraryPrintMetadata(code, "en");
}

/** The English worksheet of a library set (ครูเลือก 5 ธ.ค.). */
export default async function EnglishLibrarySetPrintPage({ params, searchParams }: Props) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  return <LibraryPrint code={code} lang="en" answers={query.answers === "1"} />;
}
