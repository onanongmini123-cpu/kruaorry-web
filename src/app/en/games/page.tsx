import type { Metadata } from "next";
import { LibraryHome, libraryHomeMetadata } from "../../games/LibraryHome";

export const dynamic = "force-dynamic";

export const metadata: Metadata = libraryHomeMetadata("en");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** The English library home (ครูเลือก 5 ธ.ค.: ลิงก์อังกฤษแยก /en). */
export default async function EnglishGamesPage({ searchParams }: Props) {
  return <LibraryHome raw={await searchParams} lang="en" />;
}
