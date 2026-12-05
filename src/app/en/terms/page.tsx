import type { Metadata } from "next";
import Link from "next/link";
import { LINE_OA_URL } from "@/lib/config";
import { h2Style, LegalPage } from "../LegalPage";

// A translation of /terms (ครูเลือก 5 ธ.ค.: แปลตรงจากฉบับไทย). When /terms changes, change this page too.
export const metadata: Metadata = {
  title: "Terms of Use",
  description: "KruAorry terms of use: the service, your account, payments and plan upgrades, content and intellectual property.",
  alternates: { canonical: "/en/terms", languages: { th: "/terms", en: "/en/terms" } },
};

const line = <a href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">LINE Official Account</a>;

export default function EnglishTermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="Last updated: October 2026" thaiHref="/terms" thaiTitle="เงื่อนไขการใช้งาน">
      <section>
        <h2 style={h2Style}>1. About the service</h2>
        <p>
          KruAorry is a service that brings together teaching materials, Google templates and classroom tools for Thai teachers.
          Signing up is free, and there are paid plans that unlock more materials and tools.
        </p>
      </section>

      <section>
        <h2 style={h2Style}>2. Your account</h2>
        <p>
          You must give accurate information when you sign up, and you are responsible for keeping your account password safe.
          Do not share your account with anyone else.
        </p>
      </section>

      <section>
        <h2 style={h2Style}>3. Payments and plan upgrades</h2>
        <p>
          Please create an application and a reference number on the <Link href="/membership" lang="th">membership page</Link> first, then contact our team on {line} for the details and to report your payment.
          Our team grants access only after checking that the money has actually arrived and confirming it in the system.
        </p>
        <p style={{ marginTop: 8 }}>
          The price of 299 baht is for the first year of Founder access, which is limited (a final round of 10 more places, announced 5 December 2026) and counts only people whose payment our team has actually confirmed. Filling in an application, sending a payment slip or reporting a payment does not count toward a place and does not reserve one. Renewal for the following year costs 599 baht/year · The Teacher Pro plan costs 699 baht/year or 79 baht/month (from 5 December 2026). Teacher Pro members who joined before that date can renew for the following year at the old price of 599 baht, once.
        </p>
      </section>

      <section>
        <h2 style={h2Style}>4. Content and intellectual property</h2>
        <p>
          The teaching materials provided are for the personal and teaching use of the teacher using them only.
          They may not be resold or published for commercial purposes without permission.
        </p>
      </section>

      <section>
        <h2 style={h2Style}>5. Changes to these terms</h2>
        <p>Our team may update these terms of use from time to time. Continuing to use the service means you accept the updated terms.</p>
      </section>

      <section>
        <h2 style={h2Style}>6. Contact us</h2>
        <p>If you have questions about these terms of use, contact our team on {line}.</p>
      </section>
    </LegalPage>
  );
}
