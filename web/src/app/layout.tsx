import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://rome8890.github.io"),
  title: "NVC Connect Dojo · 실시간 연애 NVC 화상 도장",
  description:
    "썸·연애에서 호구 안 되고 매력적으로 진심을 전하는 실시간 NVC 화상 시뮬레이터 — 자칼 언어 팩폭 감지, 0비용 기린 교정안, 상호성 듀얼 레이더",
  openGraph: {
    title: "NVC Connect Dojo · 실시간 연애 NVC 화상 도장",
    description:
      "입력 없이 1클릭 체험! 자칼 언어 실시간 교정 & 0비용 연애 NVC 연습 도장",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="dark">
      <body className="min-h-screen bg-[#09090f] text-zinc-100 antialiased selection:bg-violet-500/30 selection:text-violet-100">
        {children}
      </body>
    </html>
  );
}
