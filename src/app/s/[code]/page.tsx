import type { Metadata } from "next";
import Link from "next/link";
import { Printer } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { Mascot } from "@/components/Mascot";
import { choiceLetter, liveText } from "@/lib/liveQuizText";
import { TeachPlay } from "../../teach/[slug]/TeachPlay";
import { loadPublicResourceViewer } from "../../resources/data";
import { loadSharedSet } from "./shared";
import "../../teach/[slug]/teach.css";
import { QuestionPicture, QuizImage } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const set = await loadSharedSet(code);
  return {
    title: set ? `${set.title} — ชุดคำถามที่ครูแชร์` : "ลิงก์ชุดคำถาม",
    description: set ? `${set.questions.length} ข้อ · เล่นบนจอได้ทันที พิมพ์เป็นใบงาน หรือคัดลอกไปแก้ใน KruAorry` : undefined,
    // Shared by link only: not listed in search engines.
    robots: { index: false, follow: false },
  };
}

export default async function SharedSetPage({ params }: Props) {
  const { code } = await params;
  const t = liveText("th");
  const [set, viewer] = await Promise.all([loadSharedSet(code), loadPublicResourceViewer()]);

  if (!set) {
    return (
      <div className="kru-teach">
        <PublicTopBar actionHref="/resources" actionLabel="คลังสื่อ" />
        <main className="kru-teach__main">
          <div className="kru-card kru-teach__card kru-shared__missing">
            <Mascot size={72} decorative />
            <p>{t.sharedMissing}</p>
            <Link href="/app/live" className="kru-btn kru-btn--primary">สร้างเกมเอง</Link>
          </div>
        </main>
      </div>
    );
  }

  const copyHref = `/app/live?copy=${code}`;
  return (
    <div className="kru-teach">
      <TrackOnMount event="shared_set_view" />
      <PublicTopBar actionHref="/app/live" actionLabel="สร้างเกมเอง" />
      <main className="kru-teach__main">
        <header className="kru-teach__hero">
          <p className="kru-teach__eyebrow">{t.sharedKicker}</p>
          <h1>{set.title}</h1>
          <p className="kru-teach__lead">{t.sharedCount(set.questions.length)} · เล่นบนจอ พิมพ์เป็นใบงานพร้อมเฉลย หรือคัดลอกไปแก้ในบัญชีของคุณครู</p>
          <nav className="kru-teach__jump" aria-label="ทางลัด">
            <a href="#play" className="kru-btn kru-btn--primary kru-btn--lg">{t.sharedPlay}</a>
            <Link href={`/s/${code}/print`} className="kru-btn kru-btn--secondary kru-btn--lg"><Printer size={18} aria-hidden="true" />{t.printTitle}</Link>
            <a href={copyHref} className="kru-teach__textlink">{t.copyToMine} (แพ็กเสียเงิน)</a>
          </nav>
        </header>

        <section className="kru-teach__section" id="play" aria-labelledby="shared-play-title">
          <div className="kru-teach__heading">
            <h2 id="shared-play-title">{t.sharedPlay}</h2>
            <p>{t.sharedPlayHint}</p>
          </div>
          <TeachPlay
            slug="shared"
            authenticated={viewer.authenticated}
            questionSets={[{ id: "shared", label: set.title, saveTitle: set.title, questions: set.questions, bestFor: ["boxes", "wheel", "cards", "match"] }]}
            save={{
              href: copyHref,
              title: t.copyToMine,
              hint: "เล่นบนจอและพิมพ์ใบงานได้ฟรี · คัดลอกไปแก้เป็นของตัวเองได้เมื่อใช้แพ็กเสียเงิน",
              button: viewer.authenticated ? t.copyAdd : t.copyToMineGuest,
            }}
          />
        </section>

        <section className="kru-teach__section kru-card kru-teach__card" aria-labelledby="shared-preview-title">
          <h2 id="shared-preview-title">{t.sharedPreview}</h2>
          <ol className="kru-shared__preview">
            {set.questions.slice(0, 3).map((question, index) => (
              <li key={index}>
                <p>
                  <QuestionPicture question={question} className="kru-pic kru-shared__pic" imageClassName="kru-fg-preview__photo" />
                  {question.snd && <SoundButton path={question.snd} label="ฟังเสียง" stopLabel="หยุดเสียง" variant="mini" className="kru-fg-preview__sound" />}
                  {question.text}
                </p>
                <ul>
                  {question.choices.map((choice, choiceIndex) => (
                    <li key={choiceIndex}><b>{choiceLetter(choiceIndex, "th")}.</b> {question.imgs?.[choiceIndex] && <QuizImage path={question.imgs[choiceIndex]} className="kru-fg-preview__img" />} {choice}{question.snds?.[choiceIndex] && <SoundButton path={question.snds[choiceIndex]} label="ฟังเสียง" stopLabel="หยุดเสียง" variant="mini" className="kru-fg-preview__sound" />}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          {set.questions.length > 3 && <p className="kru-teach__sheet-more">…และอีก {set.questions.length - 3} ข้อ</p>}
        </section>
      </main>
    </div>
  );
}
