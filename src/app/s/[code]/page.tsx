import type { Metadata } from "next";
import { SharedSetPage, sharedSetMetadata } from "./SharedSet";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return sharedSetMetadata(code, "th");
}

export default async function SharedSetRoute({ params }: Props) {
  const { code } = await params;
  return <SharedSetPage code={code} lang="th" />;
}
