import type { Metadata } from "next";
import { LibrarySetPage, librarySetMetadata } from "./LibrarySet";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return librarySetMetadata(code, "th");
}

export default async function LibrarySetRoute({ params }: Props) {
  const { code } = await params;
  return <LibrarySetPage code={code} lang="th" />;
}
