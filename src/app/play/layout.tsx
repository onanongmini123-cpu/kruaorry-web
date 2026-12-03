import type { Metadata, Viewport } from "next";

// Students open this page from a room PIN; it is not a search destination.
export const metadata: Metadata = {
  title: "เข้าร่วมเกมแข่งสด",
  description: "ใส่รหัสห้อง 6 หลักจากหน้าจอของคุณครู แล้วตอบคำถามจากมือถือ",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#46318b",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
