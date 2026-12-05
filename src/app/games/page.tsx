import type { Metadata } from "next";
import { LibraryHome, libraryHomeMetadata } from "./LibraryHome";

export const dynamic = "force-dynamic";

export const metadata: Metadata = libraryHomeMetadata("th");

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function GamesPage({ searchParams }: Props) {
  return <LibraryHome raw={await searchParams} lang="th" />;
}
