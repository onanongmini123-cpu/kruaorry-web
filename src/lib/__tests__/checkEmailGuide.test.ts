import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHECK_EMAIL_TIPS, CONFIRMATION_EMAIL_SENDER, CONFIRMATION_EMAIL_SUBJECT } from "../checkEmailGuide";

const loginPage = readFileSync(new URL("../../app/login/LoginForm.tsx", import.meta.url), "utf8");
const authWords = readFileSync(new URL("../authText.ts", import.meta.url), "utf8");

describe("check-your-email guide", () => {
  it("names the sender and the Thai subject the confirmation e-mail now uses", () => {
    expect(CONFIRMATION_EMAIL_SENDER).toBe("KruAorry");
    expect(CONFIRMATION_EMAIL_SUBJECT).toBe("ยืนยันอีเมลเพื่อเริ่มใช้ KruAorry.com");
    expect(CHECK_EMAIL_TIPS[0].detail).toContain(CONFIRMATION_EMAIL_SUBJECT);
  });

  it("points Gmail users to Promotions/Updates/Spam and Outlook users to Junk", () => {
    const text = CHECK_EMAIL_TIPS.map((tip) => `${tip.title} ${tip.detail}`).join(" ");
    expect(text).toContain("โปรโมชัน");
    expect(text).toContain("สแปม");
    expect(text).toContain("Junk");
    expect(text).toContain("ส่งอีเมลยืนยันอีกครั้ง");
  });

  it("is shown in the confirmation help box and leads with 'check your e-mail' after sign-up", () => {
    expect(loginPage).toContain("<CheckEmailGuide email={email} lang={lang} />");
    expect(loginPage).toContain("setJustSignedUp(true);");
    expect(loginPage).toContain("t.checkEmailTitle");
    expect(authWords).toContain("เช็กอีเมลของคุณ");
  });
});
