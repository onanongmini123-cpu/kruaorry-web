import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";
import { HtmlLang } from "./HtmlLang";

/*
 * English copies of the public pages (ครูเลือก 5 ธ.ค.: ใช้ได้ทั่วโลก ไทย + อังกฤษ, ลิงก์อังกฤษแยก
 * kruaorry.com/en/...; later the same day: เว็บ 2 ภาษาทั้งเว็บ): the home page, the resource library,
 * "เกมจากเพื่อนครู", sign-in and the legal pages.
 */

const title = "KruAorry — free classroom games for teachers";
const description = "Quiz games made by teachers: play on the board, run a live quiz on phones, or print a worksheet.";

export const metadata: Metadata = {
  title: { default: title, template: "%s | KruAorry" },
  description,
  openGraph: { title, description, type: "website", locale: "en_US", siteName: "KruAorry", images: [DEFAULT_SHARE_IMAGE] },
  twitter: { card: "summary", title, description, images: [DEFAULT_SHARE_IMAGE.url] },
};

export default function EnglishLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="en" style={{ display: "contents" }}>
      <HtmlLang lang="en" />
      {children}
    </div>
  );
}
