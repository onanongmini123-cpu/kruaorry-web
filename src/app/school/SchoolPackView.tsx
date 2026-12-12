import Link from "next/link";
import { PublicTopBar } from "@/components/PublicTopBar";
import { LineAddFriendCard } from "@/app/membership/LineAddFriendCard";
import {
  QUESTION_MESSAGE,
  QUOTE_MESSAGE,
  SCHOOL_EMAIL,
  SCHOOL_LINE_ID,
  SCHOOL_PLANS,
  SCHOOL_PRICE_NOTE,
  SCHOOL_TEXT as T,
  formatBaht,
  lineOaMessageUrl,
  perTeacher,
  principalMessage,
  schoolMailto,
} from "@/lib/schoolPack";
import { LineButton } from "./LineButton";
import { PlanCards, PrincipalMessage, PrintButton } from "./SchoolClient";

/**
 * แพ็กโรงเรียน (/school). Everything shown comes from src/lib/schoolPack.ts. Contact: LINE, then
 * email; no phone number anywhere. `qrSvg` is the LINE QR code drawn at build time (no outside service).
 */
export function SchoolPackView({ pilotOpen, qrSvg }: { pilotOpen: boolean; qrSvg: string }) {
  const quoteUrl = lineOaMessageUrl(QUOTE_MESSAGE);
  const qr = (
    <figure className="kru-school-qr">
      <span dangerouslySetInnerHTML={{ __html: qrSvg }} />
      <figcaption>{T.qrCaption}<br /><strong>{SCHOOL_LINE_ID}</strong></figcaption>
    </figure>
  );
  return (
    <>
      <div className="kru-school-noprint">
        <PublicTopBar actionHref="/membership" actionLabel="สมัครสมาชิก" />
      </div>
      <main className="kru-school">
        {/* 1. หัวหน้า */}
        <section className="kru-school-hero">
          <div className="kru-school-hero__copy">
            <p className="kru-school-print-only kru-school-brand">KruAorry Education · KruAorry.com</p>
            {pilotOpen && <span className="kru-school-pilot">{T.pilotBadge}</span>}
            <h1>{T.heading}</h1>
            <p className="kru-school-lead">{T.lead}</p>
            <div className="kru-school-actions kru-school-noprint">
              <LineButton href={quoteUrl} placement="hero" className="kru-school-line--lg">{T.heroLine}</LineButton>
              <PrintButton />
            </div>
          </div>
          <div className="kru-school-hero__qr kru-school-noprint">{qr}</div>
          <ul className="kru-school-highlights">
            {T.highlights.map((item) => (
              <li key={item.big}><strong>{item.big}</strong><span>{item.small}</span></li>
            ))}
          </ul>
        </section>

        {/* 2. ครูทุกคนในแพ็กได้ */}
        <section className="kru-school-section" aria-labelledby="school-benefits">
          <h2 id="school-benefits">{T.benefitsTitle}</h2>
          <ul className="kru-school-benefits">
            {T.benefits.map((item) => (
              <li key={item.title}><strong>{item.title}</strong><span>{item.detail}</span></li>
            ))}
          </ul>
          <p className="kru-school-more kru-school-noprint">
            ดูตัวอย่างได้ที่ <Link href="/games">เกมจากเพื่อนครู</Link> · <Link href="/resources">คลังสื่อ</Link> · <Link href="/whiteboard">ไวท์บอร์ดครู</Link>
          </p>
        </section>

        {/* 3. เลือกแพ็กตามจำนวนครู */}
        <section className="kru-school-section" aria-labelledby="school-plans">
          <h2 id="school-plans">{T.plansTitle}</h2>
          <p className="kru-school-sub">{T.plansLead}</p>
          <div className="kru-school-noprint"><PlanCards pilotOpen={pilotOpen} /></div>
          {/* The paper copy shows every price at once, like the A4 sheet. */}
          <table className="kru-school-table kru-school-print-only">
            <thead>
              <tr>
                <th scope="col">{T.tableHead.plan}</th>
                <th scope="col">{T.tableHead.regular}</th>
                {pilotOpen && <th scope="col">{T.tableHead.pilot}</th>}
                <th scope="col">{T.tableHead.each}</th>
              </tr>
            </thead>
            <tbody>
              {SCHOOL_PLANS.map((plan) => {
                const price = pilotOpen ? plan.pilot : plan.regular;
                const each = perTeacher(plan, price);
                return (
                  <tr key={plan.id}>
                    <th scope="row">{plan.name}</th>
                    <td>{pilotOpen ? <s>{formatBaht(plan.regular)}</s> : formatBaht(plan.regular)}</td>
                    {pilotOpen && <td><strong>{formatBaht(plan.pilot)}</strong></td>}
                    <td>{each === null ? "ครูทุกคนในโรงเรียน" : formatBaht(each)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="kru-school-note">{SCHOOL_PRICE_NOTE}</p>
          {pilotOpen && <p className="kru-school-note">{T.pilotBadge} (แล้วแต่อย่างใดถึงก่อน)</p>}
        </section>

        {/* 4. ใช้ก่อน จ่ายทีหลัง */}
        <section className="kru-school-section" aria-labelledby="school-steps">
          <h2 id="school-steps">{T.stepsTitle}</h2>
          <ol className="kru-school-steps">
            {T.steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
          <h3 className="kru-school-h3">{T.documentsTitle}</h3>
          <p className="kru-school-docs">{T.documents.join(" · ")}</p>
          <p className="kru-school-sub">{T.documentsIssuer}</p>
        </section>

        {/* 5. คุณครูอยากให้โรงเรียนใช้? */}
        <section className="kru-school-section kru-school-noprint" aria-labelledby="school-principal">
          <h2 id="school-principal">{T.principalTitle}</h2>
          <div className="kru-school-principal">
            <div className="kru-school-principal__box">
              <p className="kru-school-sub">{T.principalLead}</p>
              <PrincipalMessage message={principalMessage(pilotOpen)} />
            </div>
            <aside className="kru-school-paid">
              <strong>{T.paidTitle}</strong>
              <p>{T.paidBody}</p>
              <Link href="/membership">ดูแพ็กรายคน →</Link>
            </aside>
          </div>
        </section>

        {/* 6. เงื่อนไขแพ็ก */}
        <section className="kru-school-section" aria-labelledby="school-conditions">
          <h2 id="school-conditions">{T.conditionsTitle}</h2>
          <ul className="kru-school-list">
            {T.conditions.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>
        {/* 7. คำถามที่พบบ่อย */}
        <section className="kru-school-section kru-school-noprint" aria-labelledby="school-faq">
          <h2 id="school-faq">{T.faqTitle}</h2>
          <div className="kru-school-faq">
            {T.faq.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
          <p className="kru-school-faq__more">
            <LineButton href={lineOaMessageUrl(QUESTION_MESSAGE)} placement="faq" className="kru-school-line--text">{T.faqMore}</LineButton>
          </p>
        </section>

        {/* 8. ติดต่อขอใบเสนอราคา */}
        <section className="kru-school-section kru-school-contact" aria-labelledby="school-contact">
          <div>
            <h2 id="school-contact">{T.contactTitle}</h2>
            <p className="kru-school-sub kru-school-noprint">{T.contactLead}</p>
            <p className="kru-school-print-only">{T.contactName}<br />LINE OA: {SCHOOL_LINE_ID}<br />{SCHOOL_EMAIL} · kruaorry.com/school</p>
            <div className="kru-school-actions kru-school-noprint">
              <LineButton href={quoteUrl} placement="contact" className="kru-school-line--lg">{T.heroLine}</LineButton>
              <a className="kru-btn kru-btn--secondary" href={schoolMailto()}>✉️ {T.email} {SCHOOL_EMAIL}</a>
            </div>
          </div>
          <div className="kru-school-contact__qr kru-school-print-only">{qr}</div>
        </section>
        <div className="kru-school-noprint kru-school-addfriend">
          <LineAddFriendCard lang="th" track={{ name: "school_line_click", properties: { placement: "add_friend" } }} />
        </div>
      </main>

      {/* แถบติดล่างจอบนมือถือ */}
      <div className="kru-school-sticky kru-school-noprint">
        <LineButton href={quoteUrl} placement="sticky" className="kru-school-line--block">{T.sticky}</LineButton>
      </div>
    </>
  );
}
