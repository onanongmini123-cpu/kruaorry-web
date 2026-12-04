import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { cache } from "react";
import { Mascot } from "@/components/Mascot";
import { withTimeout } from "@/lib/asyncTimeout";
import { openHomework, type HomeworkInfo } from "@/lib/liveQuizHomework";
import { homeworkText } from "@/lib/liveQuizHomeworkText";
import { createAnonClient } from "@/lib/supabase/anon";
import { HomeworkPlay } from "./HomeworkPlay";
import "./hw.css";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

export const viewport: Viewport = { themeColor: "#120e16" };

type Load = { state: "ok"; info: HomeworkInfo } | { state: "notfound" } | { state: "missing" } | { state: "failed" };

/** The homework as a student (anyone) sees it. */
const loadHomework = cache(async (code: string): Promise<Load> => {
  const client = createAnonClient();
  if (!client) return { state: "failed" };
  const result = await withTimeout(openHomework(client, code), "homework open");
  if (!result.ok) return { state: "failed" };
  if (!result.value.ok) return result.value.code === "missing" ? { state: "missing" } : { state: "failed" };
  return result.value.value ? { state: "ok", info: result.value.value } : { state: "notfound" };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const loaded = await loadHomework(code);
  return {
    title: loaded.state === "ok" ? `การบ้าน: ${loaded.info.title}` : "การบ้าน",
    // Shared with a class by link or code only: never in search engines.
    robots: { index: false, follow: false },
  };
}

export default async function HomeworkPage({ params }: Props) {
  const { code } = await params;
  const loaded = await loadHomework(code);
  if (loaded.state === "ok") return <HomeworkPlay info={loaded.info} />;

  const t = homeworkText("th");
  const message = loaded.state === "missing" ? t.missing : loaded.state === "notfound" ? t.notFound : t.sendFailed;
  return (
    <div className="kru-hw">
      <header className="kru-hw__bar">
        <div className="kru-hw__bar-in">
          <div className="kru-hw__from"><Mascot size={30} decorative /><span>KruAorry · {t.brand}</span></div>
        </div>
      </header>
      <main className="kru-hw__main">
        <div className="kru-hw__center">
          <span className="kru-hw__hero" aria-hidden="true">🔎</span>
          <h1>{message}</h1>
          <Link href="/play" className="kru-hw__btn" style={{ textDecoration: "none" }}>{t.homeworkCode}</Link>
        </div>
      </main>
    </div>
  );
}
