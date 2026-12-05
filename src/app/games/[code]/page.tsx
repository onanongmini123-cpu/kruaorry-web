import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Heart, Play } from "lucide-react";
import { PublicTopBar } from "@/components/PublicTopBar";
import { Mascot } from "@/components/Mascot";
import { TrackOnMount } from "@/components/analytics/TrackOnMount";
import { choiceLetter } from "@/lib/liveQuizText";
import { SUBJECT_INFO, gradeLabel, type LibrarySet } from "@/lib/liveQuizLibrary";
import { TeachPlay, type SaveOffer } from "../../teach/[slug]/TeachPlay";
import { loadPublicResourceViewer } from "../../resources/data";
import { loadLibrarySet } from "../data";
import { SubjectChips } from "../LibraryCardView";
import { compactCount } from "../libraryParams";
import { LibraryActions, type CopyOffer } from "./LibraryActions";
import { LibraryHomework } from "./LibraryHomework";
import { SignupBanner } from "./SignupBanner";
import "../../teach/[slug]/teach.css";
import "../games.css";
import { QuestionPicture, QuizImage } from "@/components/live/QuizImage";
import { SoundButton } from "@/components/live/SoundButton";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const loaded = await loadLibrarySet(code);
  const set = loaded.state === "ok" ? loaded.value : null;
  if (!set) return { title: "ไม่พบชุดคำถาม", robots: { index: false, follow: false } };
  const subject = SUBJECT_INFO[set.subject].th;
  const title = `${set.title} — ${subject} ${gradeLabel(set.grade)} | เกมจากเพื่อนครู`;
  const description = `${set.questionCount} ข้อ · ${subject} ${gradeLabel(set.grade)} · เปิดเล่นบนจอได้ทันที ไม่ต้องสมัคร กล่องปริศนา วงล้อ บัตรคำ จับคู่ หรือพิมพ์เป็นใบงาน`;
  return {
    title,
    description,
    alternates: { canonical: `/games/${set.code}` },
    // The name and picture LINE / Facebook show when the link is pasted. The picture comes
    // from opengraph-image.tsx / twitter-image.tsx next to this page.
    openGraph: { type: "website", locale: "th_TH", siteName: "KruAorry", title, description, url: `/games/${set.code}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

function copyOffer(set: LibrarySet, authenticated: boolean): { button: CopyOffer | null; save: SaveOffer | null } {
  const live = `/app/live?copy=${set.code}`;
  if (set.isMine) return { button: null, save: null };
  if (set.canCopy) {
    return {
      button: { href: live, label: "คัดลอกไปแก้", note: null },
      save: { href: live, title: "อยากแก้คำถามเอง?", hint: "คัดลอกชุดนี้เข้า \"สร้างเกมเอง\" ของคุณครู แล้วแก้ได้ตามใจ ชุดต้นฉบับของเพื่อนครูไม่เปลี่ยน", button: "คัดลอกไปแก้" },
    };
  }
  if (authenticated) {
    const upgrade = `/membership?returnTo=${encodeURIComponent(`/games/${set.code}`)}`;
    return {
      button: { href: upgrade, label: "คัดลอกไปแก้ (แพ็กเสียเงิน)", note: "เล่นบนจอและพิมพ์ใบงานได้ฟรี · คัดลอกไปแก้ได้เมื่อใช้แพ็กเสียเงิน" },
      save: { href: upgrade, title: "อยากเก็บชุดนี้ไว้แก้เอง?", hint: "คัดลอกชุดของเพื่อนครูไปแก้ได้เมื่อใช้แพ็กเสียเงิน · เล่นบนจอและพิมพ์ใบงานยังใช้ได้ฟรี", button: "ดูแพ็กสมาชิก" },
    };
  }
  return {
    button: { href: live, label: "เข้าสู่ระบบเพื่อคัดลอก", note: "เล่นบนจอและพิมพ์ใบงานได้ฟรีไม่ต้องสมัคร · คัดลอกไปแก้ได้เมื่อใช้แพ็กเสียเงิน" },
    save: { href: live, title: "อยากเก็บชุดนี้ไว้แก้เอง?", hint: "คัดลอกไปแก้ได้เมื่อใช้แพ็กเสียเงิน (ต้องเข้าสู่ระบบก่อน)", button: "เข้าสู่ระบบ" },
  };
}

export default async function LibrarySetPage({ params }: Props) {
  const { code } = await params;
  const [loaded, viewer] = await Promise.all([loadLibrarySet(code), loadPublicResourceViewer()]);

  if (loaded.state !== "ok") {
    return (
      <div className="kru-fg">
        <PublicTopBar actionHref="/games" actionLabel="เกมจากเพื่อนครู" />
        <main className="kru-fg__main">
          <div className="kru-fg-empty">
            <Mascot size={72} decorative />
            <p>{loaded.state === "missing" ? "คลัง \"เกมจากเพื่อนครู\" กำลังจะเปิดเร็ว ๆ นี้" : "โหลดชุดคำถามไม่สำเร็จ ลองรีเฟรชอีกครั้ง"}</p>
            <Link href="/games" className="kru-btn kru-btn--primary">ไปที่เกมจากเพื่อนครู</Link>
          </div>
        </main>
      </div>
    );
  }
  const set = loaded.value;
  if (!set) notFound();

  const info = SUBJECT_INFO[set.subject];
  const offer = copyOffer(set, viewer.authenticated);
  return (
    <div className="kru-fg kru-teach">
      <TrackOnMount event="library_set_view" properties={{ subject: set.subject, grade: set.grade }} />
      <PublicTopBar actionHref="/app/live" actionLabel="สร้างเกมเอง" />
      {!viewer.authenticated && <SignupBanner code={set.code} />}
      <main className="kru-fg__main">
        <Link href="/games" className="kru-fg-back"><ChevronLeft size={18} aria-hidden="true" /> เกมจากเพื่อนครู</Link>

        <header className="kru-fg-set">
          <span className={`kru-fg-set__cover kru-fg-bg-${info.tone}`} aria-hidden="true">{set.cover}</span>
          <div>
            <SubjectChips card={set} />
            <h1>{set.title}</h1>
            <p className="kru-fg-set__meta">
              <span>{set.questionCount} ข้อ{set.creatorName ? ` · โดย ${set.creatorName}` : ""}</span>
              <span><Play size={14} fill="currentColor" aria-hidden="true" /> เล่น {compactCount(set.plays)} ครั้ง</span>
              <span><Heart size={14} aria-hidden="true" /> {compactCount(set.likes)}</span>
            </p>
          </div>
          <LibraryActions code={set.code} title={set.title} cover={set.cover} liked={set.liked} likes={set.likes} authenticated={viewer.authenticated} copy={offer.button} />
          {set.isMine && <p className="kru-fg-note">ชุดนี้เป็นของคุณครูเอง · แก้ไขได้ที่ <Link href="/app/live">สร้างเกมเอง</Link> แล้วกดแชร์เพื่อส่งอัปเดต</p>}
        </header>

        <section className="kru-teach__section" id="play" aria-labelledby="lib-play-title">
          <div className="kru-teach__heading">
            <h2 id="lib-play-title">เลือกเกม แล้วเล่นได้ทันที</h2>
            <p>แข่งสด: นักเรียนตอบจากมือถือ · เกมอื่นเล่นบนจอ ไม่ต้องสมัคร ไม่ต้องใช้มือถือนักเรียน</p>
          </div>
          <TeachPlay
            slug={`library-${set.code}`}
            authenticated={viewer.authenticated}
            questionSets={[{ id: "library", label: set.title, saveTitle: set.title, questions: set.questions, bestFor: ["boxes", "wheel", "cards", "match"] }]}
            save={offer.save}
            live={{ href: `/app/live?live=${set.code}` }}
          />
        </section>

        <LibraryHomework code={set.code} title={set.title} authenticated={viewer.authenticated} />

        <section className="kru-fg-box" aria-labelledby="lib-preview-title">
          <h2 id="lib-preview-title">ตัวอย่างคำถาม</h2>
          <ol className="kru-fg-preview">
            {set.questions.slice(0, 3).map((question, index) => (
              <li key={index}>
                <p>
                  <QuestionPicture question={question} className="kru-pic kru-fg-preview__pic" imageClassName="kru-fg-preview__photo" />
                  {question.snd && <SoundButton path={question.snd} label="ฟังเสียง" stopLabel="หยุดเสียง" variant="mini" className="kru-fg-preview__sound" />}
                  {question.listen && <span className="kru-fg-preview__listen">🎧 ฝึกฟัง · </span>}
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
          {set.questions.length > 3 && <p className="kru-fg-sub">…และอีก {set.questions.length - 3} ข้อ · <Link href={`/games/${set.code}/print?answers=1`}>ดูทั้งหมดพร้อมเฉลย</Link></p>}
        </section>
      </main>
    </div>
  );
}
