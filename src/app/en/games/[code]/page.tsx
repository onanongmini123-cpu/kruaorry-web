import type { Metadata } from "next";
import { LibrarySetPage, librarySetMetadata } from "../../../games/[code]/LibrarySet";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return librarySetMetadata(code, "en");
}

/** One library set in English (ครูเลือก 5 ธ.ค.: ลิงก์อังกฤษแยก /en). */
export default async function EnglishLibrarySetRoute({ params }: Props) {
  const { code } = await params;
  return <LibrarySetPage code={code} lang="en" />;
}
