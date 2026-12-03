import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { WORD_TYPE_LABEL, teachingSetBySlug, teachingSetPath, type TeachingSet } from "@/lib/teachingSets";
import { PrintButton } from "./PrintButton";
import "./worksheet.css";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ answers?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const set = teachingSetBySlug(slug);
  return {
    title: set ? `ใบงาน${set.worksheet.title} ${set.gradeLabel}` : "ไม่พบใบงาน",
    // The ready-to-teach page is the one to find in search; this is its print view.
    robots: { index: false, follow: true },
    alternates: set ? { canonical: teachingSetPath(set) } : undefined,
  };
}

function Sheet({ set, answers }: { set: TeachingSet; answers: boolean }) {
  const { worksheet } = set;
  return (
    <article className="kru-sheet" aria-label={answers ? "เฉลย" : "ใบงาน"}>
      <header className="kru-sheet__head">
        <Mascot size={54} decorative />
        <div>
          <p className="kru-sheet__kicker">{answers ? "เฉลย" : "ใบงาน"}</p>
          <h1>{worksheet.title}</h1>
          <p className="kru-sheet__grade">ชั้นประถมศึกษาปีที่ {set.gradeLabel.replace(/^ป\./, "")}</p>
        </div>
      </header>
      {answers ? (
        <p className="kru-sheet__answers-note">สำหรับครู · คำอ่านเป็นคำอ่านโดยประมาณ ยอมรับคำอ่านที่ใกล้เคียงตามพจนานุกรมที่นักเรียนใช้</p>
      ) : (
        <p className="kru-sheet__name">ชื่อ <span className="kru-sheet__line kru-sheet__line--long" /> ชั้น {set.gradeLabel}/<span className="kru-sheet__line" /> เลขที่ <span className="kru-sheet__line" /></p>
      )}
      <p className="kru-sheet__instructions"><b>คำชี้แจง:</b> {worksheet.instructions}</p>
      <table className="kru-sheet__table">
        <thead>
          <tr><th>ที่</th><th>คำศัพท์ภาษาอังกฤษ</th><th>คำอ่าน</th><th>ประเภทของคำ</th><th>ความหมายภาษาไทย</th></tr>
        </thead>
        <tbody>
          {worksheet.rows.map((row, index) => (
            <tr key={row.word}>
              <td>{index + 1}</td>
              <td lang="en" className="kru-sheet__word">{row.word}</td>
              <td>{answers ? row.reading : ""}</td>
              <td>{answers ? WORD_TYPE_LABEL[row.type] : ""}</td>
              <td>{answers ? row.meaning : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="kru-sheet__hint"><b>คำใบ้:</b> {worksheet.hint}</p>
      <footer className="kru-sheet__foot">KruAorry.com · ชุดพร้อมสอน {set.shortTitle}</footer>
    </article>
  );
}

export default async function WorksheetPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const set = teachingSetBySlug(slug);
  if (!set) notFound();
  const withAnswers = query.answers === "1";
  const base = `${teachingSetPath(set)}/worksheet`;

  return (
    <div className="kru-sheet-page">
      <div className="kru-sheet-toolbar">
        <Link href={teachingSetPath(set)} className="kru-sheet-toolbar__back"><ArrowLeft size={17} aria-hidden="true" />กลับไปชุดพร้อมสอน</Link>
        <div className="kru-sheet-toolbar__actions">
          <PrintButton slug={set.slug} withAnswers={withAnswers} />
          <Link href={withAnswers ? base : `${base}?answers=1`} className="kru-btn kru-btn--secondary kru-btn--lg">
            {withAnswers ? "ซ่อนเฉลย" : "แสดงเฉลยด้วย"}
          </Link>
        </div>
        <p className="kru-sheet-toolbar__tip">กระดาษ A4 · ตั้งค่าพิมพ์ &quot;ขนาดจริง (100%)&quot; · ถ้ามีหัว/ท้ายกระดาษจากเบราว์เซอร์ ปิดได้ในตัวเลือกเพิ่มเติม</p>
      </div>
      <Sheet set={set} answers={false} />
      {withAnswers && <Sheet set={set} answers />}
    </div>
  );
}
