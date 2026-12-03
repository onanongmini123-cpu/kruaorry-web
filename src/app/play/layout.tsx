import type { Metadata, Viewport } from "next";

// Students open this page from a room PIN; it is not a search destination.
export const metadata: Metadata = {
  title: "เข้าร่วมเกมแข่งสด · Join a live quiz",
  description: "ใส่รหัสห้อง 6 หลักจากหน้าจอของคุณครู แล้วตอบคำถามจากมือถือ · Enter the 6-digit room code from your teacher's screen.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#f6f3ff",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
