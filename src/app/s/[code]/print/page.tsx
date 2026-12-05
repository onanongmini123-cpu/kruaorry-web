import type { Metadata } from "next";
import { SharedPrint, sharedPrintMetadata } from "../SharedSet";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ answers?: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return sharedPrintMetadata(code, "th");
}

export default async function SharedSetPrintPage({ params, searchParams }: Props) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  return <SharedPrint code={code} lang="th" answers={query.answers === "1"} />;
}
