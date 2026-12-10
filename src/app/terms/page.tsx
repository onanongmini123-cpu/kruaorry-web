import type { Metadata } from "next";
import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { LINE_OA_URL } from "@/lib/config";

export const metadata: Metadata = {
  title: "เงื่อนไขการใช้งาน",
  description: "เงื่อนไขการใช้งาน KruAorry: บริการ บัญชีผู้ใช้ การชำระเงินและการอัปเกรดแพ็กเกจ เนื้อหาและทรัพย์สินทางปัญญา",
  alternates: { canonical: "/terms", languages: { th: "/terms", en: "/en/terms", "x-default": "/terms" } },
};

export default function TermsPage() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "var(--sp-8) var(--sp-5)" }}>
      <Link href="/" style={{ minHeight: "var(--tap-min)", display: "inline-flex", alignItems: "center", gap: 10, textDecoration: "none", color: "inherit" }}>
        <Mascot size={32} />
        <span style={{ fontFamily: "var(--font-display)", fontWeight: "var(--fw-bold)" }}>KruAorry</span>
      </Link>
      <h1 style={{ marginTop: "var(--sp-7)", fontSize: "var(--fs-30)" }}>เงื่อนไขการใช้งาน</h1>
      <p style={{ marginTop: "var(--sp-3)", color: "var(--text-muted)" }}>ปรับปรุงล่าสุด: ตุลาคม 2569</p>

      <div style={{ marginTop: "var(--sp-7)", display: "grid", gap: "var(--sp-6)", fontSize: "var(--fs-16)", lineHeight: "var(--lh-loose)" }}>
        <section>
          <h2 style={{ fontSize: "var(--fs-20)", marginBottom: 8 }}>1. เกี่ยวกับบริการ</h2>
          <p>
            KruAorry เป็นบริการรวบรวมสื่อการสอน เทมเพลต Google และเครื่องมือในห้องเรียนสำหรับครูไทย
            สมัครสมาชิกได้ฟรี และมีแพ็กเกจแบบชำระเงินสำหรับปลดล็อกสื่อและเครื่องมือเพิ่มเติม
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: "var(--fs-20)", marginBottom: 8 }}>2. บัญชีผู้ใช้</h2>
          <p>
            คุณต้องให้ข้อมูลที่ถูกต้องเมื่อสมัครสมาชิก และรับผิดชอบในการรักษาความปลอดภัยของรหัสผ่านบัญชีของคุณ
            ห้ามแชร์บัญชีกับผู้อื่น
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: "var(--fs-20)", marginBottom: 8 }}>3. การชำระเงินและการอัปเกรดแพ็กเกจ</h2>
          <p>
            กรุณาสร้างใบสมัครและเลขอ้างอิงที่หน้า <Link href="/membership">สมัครสมาชิก</Link> ก่อน จึงติดต่อทีมงานทาง <a href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">LINE Official Account</a> เพื่อรับรายละเอียดและแจ้งชำระ
            ทีมงานจะออกสิทธิ์หลังตรวจยอดเงินเข้าจริงและกดยืนยันในระบบแล้วเท่านั้น
          </p>
          <p style={{ marginTop: 8 }}>
            ราคา 299 บาทใช้สำหรับปีแรกของสิทธิ์ Founder มีจำนวนจำกัด (รอบสุดท้ายรับเพิ่ม 10 ที่ ประกาศ 5 ธ.ค. 2569) นับเฉพาะผู้ที่ทีมงานยืนยันการชำระจริงสำเร็จ การกรอกใบสมัคร การส่งสลิป หรือการแจ้งชำระยังไม่นับสิทธิ์และไม่จองสิทธิ์ การต่ออายุปีถัดไปมีราคา 599 บาท/ปี · แพ็ก Teacher Pro ราคา 699 บาท/ปี หรือ 79 บาท/เดือน (ตั้งแต่ 5 ธ.ค. 2569) สมาชิก Teacher Pro ที่สมัครก่อนวันดังกล่าวต่ออายุปีถัดไปได้ในราคาเดิม 599 บาท 1 ครั้ง
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: "var(--fs-20)", marginBottom: 8 }}>4. เนื้อหาและทรัพย์สินทางปัญญา</h2>
          <p>
            สื่อการสอนที่ให้บริการมีไว้สำหรับการใช้งานส่วนตัวและการสอนของครูผู้ใช้งานเท่านั้น
            ห้ามนำไปจำหน่ายต่อหรือเผยแพร่เพื่อการค้าโดยไม่ได้รับอนุญาต
          </p>
        </section>

        <section>
          <h2 style={{ fontSize: "var(--fs-20)", marginBottom: 8 }}>5. การเปลี่ยนแปลงเงื่อนไข</h2>
          <p>ทีมงานอาจปรับปรุงเงื่อนไขการใช้งานนี้เป็นครั้งคราว การใช้งานต่อเนื่องถือว่ายอมรับเงื่อนไขที่ปรับปรุงแล้ว</p>
        </section>

        <section>
          <h2 style={{ fontSize: "var(--fs-20)", marginBottom: 8 }}>6. ติดต่อเรา</h2>
          <p>หากมีข้อสงสัยเกี่ยวกับเงื่อนไขการใช้งาน ติดต่อทีมงานผ่าน <a href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">LINE Official Account</a></p>
        </section>
      </div>
    </main>
  );
}
