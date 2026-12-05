import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '看山同频舱 · 知乎灵魂共振器',
  description:
    '知乎黑客松 S3 赛道 02（AI × 陪伴与交互）—— 段落级跨时空知友批注漂流瓶、站内高赞观点对照与 6 状态刘看山同频伴读舱',
};

const THEME_INIT_SCRIPT = `(function(){try{var k='kanshan_theme_v1';var s=localStorage.getItem(k);var d=s==='dark'||(s!=='light'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light';}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[#F6F8FA] text-slate-900 antialiased transition-colors duration-200 selection:bg-[#0066FF]/15 selection:text-[#0066FF] dark:bg-[#0B1120] dark:text-slate-100 dark:selection:bg-[#0066FF]/30 dark:selection:text-sky-200">
        {children}
      </body>
    </html>
  );
}
