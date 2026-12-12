import type { Metadata } from "next";
import { LINE_OA_URL } from "@/lib/config";
import { h2Style, LegalPage } from "../LegalPage";

// A translation of /privacy (ครูเลือก 5 ธ.ค.: แปลตรงจากฉบับไทย). When /privacy changes, change this page too.
export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "KruAorry privacy policy: the data we keep, payments, the providers we use and your rights.",
  alternates: { canonical: "/en/privacy", languages: { th: "/privacy", en: "/en/privacy", "x-default": "/privacy" } },
};

const line = <a href={LINE_OA_URL} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">LINE Official Account</a>;

export default function EnglishPrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="Last updated: December 2026" thaiTitle="นโยบายความเป็นส่วนตัว">
      <section>
        <h2 style={h2Style}>The data we keep</h2>
        <p>When you sign up, we keep your email and your name, to create your account and to contact you about your account.</p>
        <p style={{ marginTop: 8 }}>
          When you use the app, we keep usage data, such as the materials you have hearted as favourites and the requests you send in the system (ideas for new materials, plan upgrade requests),
          so that these features work.
        </p>
        <p style={{ marginTop: 8 }}>
          The website uses a cookie called kru_vid, a random code that lasts 30 days, to count the views of each material without identifying you. It does not store your name, email or IP address, and it is not used to follow what you do across other websites.
        </p>
        <p style={{ marginTop: 8 }}>
          If you add a profile picture, it is stored privately and opened only with a temporary link for your own account. If you write a review, its text and rating wait for our team to check them before they are shown publicly under the general name “KruAorry member”, without your name, email or profile picture. Problem reports are shown only to our back-office team.
        </p>
      </section>

      <section>
        <h2 style={h2Style}>Payments</h2>
        <p>
          KruAorry does not keep your credit card details or bank account number. You can send proof of payment in two ways: upload a slip image on the membership page (see “Uploaded slip images” below), or send it directly to our team through {line}.
        </p>
        <p style={{ marginTop: 8 }}>
          In the membership system we keep only the application reference number, the plan applied for, the amount, the status, the date and time the payment was received, the payment reference, and a record of which administrator confirmed it, so that we can grant membership, prevent a payment from being confirmed twice, and check records later.
        </p>
      </section>

      <section>
        <h2 style={h2Style}>Uploaded slip images</h2>
        <p>If you upload a slip on the membership page, the image is resized and kept privately. It is used only to check the payment, can be seen only by the website administrators, and is deleted automatically within 30 days after the check is finished.</p>
      </section>

      <section>
        <h2 style={h2Style}>Tips emails</h2>
        <p>Besides emails about your account and your application, we may send emails with tips on using KruAorry, such as how to start the trial or a reminder when your trial is about to end. You can unsubscribe from tips emails with the link at the bottom of every one of them.</p>
      </section>

      <section>
        <h2 style={h2Style}>The providers we use</h2>
        <p>We use Supabase to store account data and the database, Vercel to host the website, and Resend to send email. Every provider has its own security measures.</p>
      </section>

      <section>
        <h2 style={h2Style}>Your rights</h2>
        <p>You can ask us to correct or delete your account data by contacting our team on {line}.</p>
      </section>

      <section>
        <h2 style={h2Style}>Contact us</h2>
        <p>If you have questions about this privacy policy, contact our team on {line}.</p>
      </section>
    </LegalPage>
  );
}
