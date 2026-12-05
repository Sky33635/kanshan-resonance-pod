'use client';

import React, { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import QRCode from 'qrcode';
import { Check, Copy, Download, Sparkles, X } from 'lucide-react';
import type { ArticleRecord, ParagraphRecord } from '@/lib/db';
import { KANSHAN_ASSETS } from '@/lib/fsm';

interface ResonanceShareModalProps {
  isOpen: boolean;
  article: ArticleRecord | null;
  highlightedParagraphs: ParagraphRecord[];
  onClose: () => void;
}

export default function ResonanceShareModal({
  isOpen,
  article,
  highlightedParagraphs,
  onClose,
}: ResonanceShareModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [idleGifFailed, setIdleGifFailed] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !article?.id) return;
    let cancelled = false;
    const shareUrl = `${window.location.origin}/?article=${encodeURIComponent(article.id)}`;
    void QRCode.toDataURL(shareUrl, {
      width: 160,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, article?.id]);

  if (!isOpen || !article) return null;

  const primaryQuote =
    highlightedParagraphs[0]?.content ||
    '在看山同频舱点亮了属于自己的思考坐标，与跨时空的知友隔空击掌。';

  const matchedReaders = Math.max(
    article.active_readers_count,
    highlightedParagraphs.reduce(
      (sum, p) => sum + p.resonance_count + p.confused_count + p.debate_count,
      12
    )
  );

  const shareCopyText = `我在「看山同频舱」精读了 ${article.author_name} 的长文《${article.title}》，与 ${matchedReaders} 位知友产生了跨时空共鸣。\n\n最击中我的一段话：\n「${primaryQuote.slice(0, 90)}${primaryQuote.length > 90 ? '…' : ''}」\n\n#看山同频舱 #知乎灵魂共振器 #知乎黑客松S3`;

  async function handleDownloadPng() {
    if (!cardRef.current || isExporting) return;
    setIsExporting(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
      });
      const link = document.createElement('a');
      link.download = `kanshan-resonance-${article?.id || 'card'}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setIsExporting(false);
    }
  }

  async function handleCopyText() {
    try {
      await navigator.clipboard.writeText(shareCopyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard failure
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-slate-950/75">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#0066FF] dark:text-sky-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">《知乎同频共振卡》预览</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Exportable Poster Card */}
        <div
          ref={cardRef}
          className="overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-[#F0F7FF] via-white to-[#EBF3FF] p-6 shadow-inner"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0066FF] px-3 py-1 text-[11px] font-semibold text-white">
              看山同频舱 · 灵魂共振卡
            </span>
            <span className="text-xs font-medium text-slate-500">
              已点亮 {Math.max(1, highlightedParagraphs.length)} 处高光段落
            </span>
          </div>

          <h3 className="mt-4 text-lg font-bold leading-snug text-slate-900">
            {article.title}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            答主：{article.author_name} · {article.author_badge}
          </p>

          <blockquote className="mt-4 rounded-xl border-l-4 border-[#0066FF] bg-white/90 p-4 text-xs leading-relaxed text-slate-700 shadow-2xs">
            “{primaryQuote.slice(0, 140)}
            {primaryQuote.length > 140 ? '…' : ''}”
          </blockquote>

          <div className="mt-5 flex items-center justify-between border-t border-blue-100 pt-4">
            <div className="flex items-center gap-3">
              {/* Reserved 72px x 72px transparent KanShan idle.gif slot */}
              <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-xl bg-white/70 p-1 shadow-2xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    idleGifFailed
                      ? KANSHAN_ASSETS.IDLE.fallbackSvgPath
                      : KANSHAN_ASSETS.IDLE.gifPath
                  }
                  alt="刘看山同频插画"
                  onError={() => setIdleGifFailed(true)}
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <div className="text-sm font-bold text-[#0066FF]">
                  {matchedReaders.toLocaleString()} 位同频知友
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  曾在这篇文章里留下共鸣与思考
                </div>
              </div>
            </div>

            {/* Scannable QR Code linking to current article */}
            <div className="flex flex-col items-center">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1">
                {qrDataUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={qrDataUrl}
                    alt="扫码同频阅读"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="h-full w-full animate-pulse rounded bg-slate-100" />
                )}
              </div>
              <span className="mt-1 text-[9px] text-slate-400">扫码同频阅读</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isExporting}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0066FF] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#005CE6] disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {isExporting ? '正在渲染高清海报…' : '下载高清 PNG 海报'}
          </button>

          <button
            type="button"
            onClick={handleCopyText}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                已复制知乎想法文案
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                复制知乎想法推荐文案
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
