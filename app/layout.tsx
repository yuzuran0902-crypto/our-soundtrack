import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OUR SOUNDTRACK｜私たちを構成する音楽。",
  description: "大切な人と好きなアーティスト、いちばん好きな曲、思い出を共有する音楽サービス。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="antialiased">{children}</body>
    </html>
  );
}
