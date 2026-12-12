import Link from "next/link";
import { PublicTopBar } from "@/components/PublicTopBar";
import {
  QUESTION_MESSAGE,
  QUOTE_MESSAGE,
  SCHOOL_EMAIL,
  SCHOOL_LINE_ID,
  SCHOOL_LINE_URL,
  SCHOOL_PLANS,
  SCHOOL_PRICE_NOTE,
  SCHOOL_PRICE_NOTE_SHORT,
  SCHOOL_TEXT as T,
  formatBaht,
  lineOaMessageUrl,
  perTeacherLabel,
  planPrice,
  planQuoteMessage,
  principalMessage,
  schoolMailto,
  startingPrice,
} from "@/lib/schoolPack";
import { FeaturePreview } from "./FeaturePreview";
import { LineButton } from "./LineButton";
import { QuoteFillProvider } from "./QuoteFill";
import { PrincipalShare, PrintButton, PrintOpensDetails } from "./SchoolClient";

/**
 * แพ็กโรงเรียน (/school), รอบ 2: short on screen (hero, price list, benefits, steps, the principal
 * buttons), with every detail in ONE closed accordion at the end that opens for printing. Everything
 * shown comes from src/lib/schoolPack.ts. Contact: LINE, then email; no phone number anywhere.
 * `qrSvg` is the LINE QR code drawn at build time (no outside service).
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
    <QuoteFillProvider>
      <div className="kru-school-noprint">
        <PublicTopBar actionHref="/membership" actionLabel="สมัครสมาชิก" />
      </div>
      <PrintOpensDetails />
      <main className="kru-school">
        {/* จอ 1: hero */}
        <section className="kru-school-hero">
          <div className="kru-school-hero__copy">
            <p className="kru-school-print-only kru-school-brand">KruAorry Education · KruAorry.com</p>
            {pilotOpen && <span className="kru-school-pilot">{T.pilotBadge}</span>}
            <h1>{T.heading}</h1>
            <p className="kru-school-lead">{T.lead(startingPrice(pilotOpen))}</p>
            <div className="kru-school-actions kru-school-noprint">
              <LineButton href={quoteUrl} placement="hero" className="kru-school-line--lg">{T.heroLine}</LineButton>
              <PrintButton />
            </div>
            <ul className="kru-school-chips">
              {T.highlights.map((chip) => <li key={chip}>{chip}</li>)}
            </ul>
          </div>
          <div className="kru-school-hero__qr kru-school-noprint">{qr}</div>
        </section>

        {/* กระดาษ: ตารางราคาทั้งก้อนต่อจากหัวเรื่องทันที (ผอ. เห็นราคาก่อน) · ไม่แสดงบนจอ */}
        <PriceTable pilotOpen={pilotOpen} id="school-p-average" className="kru-school-print-only kru-school-average--print" />

        {/* จอ 2: ราคา */}
        <section className="kru-school-section kru-school-plans" aria-labelledby="school-plans">
          <h2 id="school-plans">{T.plansTitle}</h2>
          <ul className="kru-school-prices">
            {SCHOOL_PLANS.map((plan) => {
              const price = planPrice(plan, "pilot", pilotOpen);
              return (
                <li key={plan.id} className={plan.badge ? "is-featured" : undefined}>
                  <span className="kru-school-prices__name">
                    {plan.short}
                    {plan.badge && <em>{plan.badge}</em>}
                  </span>
                  <span className="kru-school-prices__price">
                    {pilotOpen && <s aria-label={`ราคาปกติ ${formatBaht(plan.regular)} บาท`}>{formatBaht(plan.regular)}</s>}
                    <strong>{formatBaht(price)}</strong>
                  </span>
                  <LineButton href={lineOaMessageUrl(planQuoteMessage(plan, "pilot", pilotOpen))} placement="plan_card" plan={plan.id} className="kru-school-line--sm kru-school-noprint">
                    <span className="kru-school-sr">{T.planButton} แพ็ก{plan.name}</span>
                  </LineButton>
                </li>
              );
            })}
          </ul>
          <p className="kru-school-note">{SCHOOL_PRICE_NOTE_SHORT}</p>
        </section>

        {/* จอ 2: ได้อะไร */}
        <section className="kru-school-section" aria-labelledby="school-benefits">
          <h2 id="school-benefits">{T.benefitsTitle}</h2>
          <p className="kru-school-hint kru-school-noprint">{T.previewHint}</p>
          <FeaturePreview />
        </section>

        {/* จอ 3: ขั้นตอน */}
        <section className="kru-school-section" aria-labelledby="school-steps">
          <h2 id="school-steps">{T.stepsTitle}</h2>
          <ol className="kru-school-flow">
            {T.steps.map((step) => (
              <li key={step.short}><span aria-hidden="true">{step.icon}</span>{step.short}</li>
            ))}
          </ol>
        </section>

        {/* จอ 3: ส่ง ผอ. */}
        <section className="kru-school-section kru-school-noprint" aria-labelledby="school-principal">
          <h2 id="school-principal">{T.principalTitle}</h2>
          <PrincipalShare message={principalMessage(pilotOpen)} />
        </section>

        {/* ท้ายหน้า: accordion เดียว ปิดไว้ (เปิดเองตอนพิมพ์) */}
        <details className="kru-school-details" id="school-details">
          <summary>{T.detailsTitle}</summary>
          <div className="kru-school-details__body">
            <section aria-labelledby="school-d-benefits">
              <h3 id="school-d-benefits">{T.benefitsDetailTitle}</h3>
              <ul className="kru-school-list">
                {T.benefits.map((item) => <li key={item.title}><strong>{item.title}</strong> · {item.detail}</li>)}
              </ul>
            </section>

            <PriceTable pilotOpen={pilotOpen} id="school-d-average" className="kru-school-average--screen" />

            <section aria-labelledby="school-d-steps">
              <h3 id="school-d-steps">{T.stepsDetailTitle}</h3>
              <ol className="kru-school-list kru-school-list--num">
                {T.steps.map((step) => <li key={step.short}>{step.detail}</li>)}
              </ol>
            </section>

            <section aria-labelledby="school-d-docs" className="kru-school-page2">
              <h3 id="school-d-docs">{T.documentsTitle}</h3>
              <p>{T.documents.join(" · ")}</p>
              <p className="kru-school-note">{T.documentsIssuer}</p>
            </section>

            <section aria-labelledby="school-d-conditions">
              <h3 id="school-d-conditions">{T.conditionsTitle}</h3>
              <ul className="kru-school-list">
                {T.conditions.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </section>

            <section aria-labelledby="school-d-paid">
              <h3 id="school-d-paid">{T.paidTitle}</h3>
              <p>{T.paidBody} <Link href="/membership" className="kru-school-noprint">ดูแพ็กรายคน →</Link></p>
            </section>

            <section aria-labelledby="school-d-faq">
              <h3 id="school-d-faq">{T.faqTitle}</h3>
              <dl className="kru-school-faq">
                {T.faq.map((item) => (
                  <div key={item.q}>
                    <dt>{item.q}</dt>
                    <dd>{item.a}</dd>
                  </div>
                ))}
              </dl>
              <p className="kru-school-noprint">
                <LineButton href={lineOaMessageUrl(QUESTION_MESSAGE)} placement="faq" className="kru-school-line--text">{T.faqMore}</LineButton>
              </p>
            </section>

            <section aria-labelledby="school-contact" className="kru-school-contact">
              <div>
                <h3 id="school-contact">{T.contactTitle}</h3>
                <p>{T.contactName}<br />LINE OA: {SCHOOL_LINE_ID}<br />{SCHOOL_EMAIL} · kruaorry.com/school</p>
                <div className="kru-school-actions kru-school-noprint">
                  <LineButton href={quoteUrl} placement="contact">{T.heroLine}</LineButton>
                  <LineButton href={SCHOOL_LINE_URL} placement="add_friend" className="kru-school-line--text">{T.addFriend}</LineButton>
                  <a href={schoolMailto()}>✉️ {T.email} {SCHOOL_EMAIL}</a>
                </div>
              </div>
              <div className="kru-school-print-only">{qr}</div>
            </section>
          </div>
        </details>
      </main>

      {/* แถบติดล่างจอบนมือถือ */}
      <div className="kru-school-sticky kru-school-noprint">
        <LineButton href={quoteUrl} placement="sticky" className="kru-school-line--block">{T.sticky}</LineButton>
      </div>
    </QuoteFillProvider>
  );
}

/** ราคาเฉลี่ยต่อคน: heading + table + notes as one block (kept together on paper). */
function PriceTable({ pilotOpen, id, className }: { pilotOpen: boolean; id: string; className: string }) {
  return (
    <section aria-labelledby={id} className={`kru-school-average ${className}`}>
      <h3 id={id}>{T.averageTitle}</h3>
      <table className="kru-school-table">
        <thead>
          <tr>
            <th scope="col">{T.tableHead.plan}</th>
            <th scope="col">{T.tableHead.regular}</th>
            {pilotOpen && <th scope="col">{T.tableHead.pilot}</th>}
            <th scope="col">{T.tableHead.each}</th>
          </tr>
        </thead>
        <tbody>
          {SCHOOL_PLANS.map((plan) => (
            <tr key={plan.id}>
              <th scope="row">{plan.name}</th>
              <td>{formatBaht(plan.regular)}</td>
              {pilotOpen && <td><strong>{formatBaht(plan.pilot)}</strong></td>}
              <td>{perTeacherLabel(plan, planPrice(plan, "pilot", pilotOpen))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="kru-school-note">{SCHOOL_PRICE_NOTE}</p>
      {pilotOpen && <p className="kru-school-note">{T.pilotRule}</p>}
    </section>
  );
}
