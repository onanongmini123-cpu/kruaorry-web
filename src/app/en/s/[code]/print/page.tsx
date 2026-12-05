import type { Metadata } from "next";
import { SharedPrint, sharedPrintMetadata } from "../../../../s/[code]/SharedSet";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ answers?: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return sharedPrintMetadata(code, "en");
}

/** The English worksheet of a set shared by link (ครูเลือก 5 ธ.ค.). */
export default async function EnglishSharedSetPrintPage({ params, searchParams }: Props) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  return <SharedPrint code={code} lang="en" answers={query.answers === "1"} />;
}
