import type { Metadata } from "next";
import { SharedSetPage, sharedSetMetadata } from "../../../s/[code]/SharedSet";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return sharedSetMetadata(code, "en");
}

/** A set shared by link, in English (ครูเลือก 5 ธ.ค.). */
export default async function EnglishSharedSetRoute({ params }: Props) {
  const { code } = await params;
  return <SharedSetPage code={code} lang="en" />;
}
