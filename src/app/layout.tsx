import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '看山同频舱 · 知乎灵魂共振器',
  description:
    '知乎黑客松 S3 赛道 02（AI × 陪伴与交互）—— 段落级跨时空知友批注漂流瓶、站内高赞观点对照与 6 状态刘看山同频伴读舱',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-[#F6F8FA] text-slate-900 antialiased selection:bg-[#0066FF]/15 selection:text-[#0066FF]">
        {children}
      </body>
    </html>
  );
}
