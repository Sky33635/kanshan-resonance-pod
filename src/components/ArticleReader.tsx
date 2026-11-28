'use client';

import React from 'react';
import {
  BookOpen,
  ExternalLink,
  Flame,
  HelpCircle,
  MessageSquareWarning,
  Sparkles,
  Users,
} from 'lucide-react';
import type { ArticleRecord, ParagraphRecord, SignalType } from '@/lib/db';

interface ArticleReaderProps {
  article: ArticleRecord | null;
  paragraphs: ParagraphRecord[];
  activeParagraphId: string | null;
  litParagraphIds: string[];
  onTriggerSignal: (paragraph: ParagraphRecord, signalType: SignalType) => void;
  onOpenShareModal: () => void;
}

export default function ArticleReader({
  article,
  paragraphs,
  activeParagraphId,
  litParagraphIds,
  onTriggerSignal,
  onOpenShareModal,
}: ArticleReaderProps) {
  if (!article) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center shadow-sm">
        <BookOpen className="mx-auto mb-3 h-10 w-10 text-slate-300" />
        <p className="text-base font-medium text-slate-600">正在加载知乎精选长文…</p>
      </div>
    );
  }

  const litCount = litParagraphIds.length;
  const shareUnlocked = litCount >= 3;

  return (
    <article className="space-y-6">
      {/* Editorial Article Header */}
      <header className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              article.is_prewarmed
                ? 'bg-[#EBF3FF] text-[#0066FF]'
                : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            {article.is_prewarmed ? '预热精选长文' : '实时指纹解析'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
            <Users className="h-3 w-3 text-[#0066FF]" />
            {article.active_readers_count.toLocaleString()} 位知友已留下一束同频信号
          </span>
          {article.source_url && (
            <a
              href={article.source_url}
              target="_blank"
              rel="noreferrer"
              className="ml-auto inline-flex items-center gap-1 text-xs text-slate-400 transition hover:text-[#0066FF]"
            >
              知乎原文
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <h1 className="text-2xl font-bold leading-snug tracking-tight text-slate-900 sm:text-[26px]">
          {article.title}
        </h1>

        <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#0066FF] to-sky-400 text-sm font-bold text-white shadow-sm">
            {article.author_name.slice(0, 1)}
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-800">{article.author_name}</div>
            <div className="text-xs text-slate-500">{article.author_badge || '知乎答主'}</div>
          </div>
        </div>
      </header>

      {/* Paragraph Stream with Floating Signal Lamps */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-8">
        <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-3">
          <p className="text-xs font-medium text-slate-500">
            点击任意段落旁的信号灯（共鸣 / 疑惑 / 杠一下），看山将为你打捞同段落时空胶囊与正反观点对照
          </p>
          <span className="hidden text-xs text-slate-400 sm:inline">
            共 {paragraphs.length} 段
          </span>
        </div>

        <div className="space-y-5">
          {paragraphs.map((paragraph, idx) => {
            const isActive = paragraph.id === activeParagraphId;
            const isLit = litParagraphIds.includes(paragraph.id);

            return (
              <section
                key={paragraph.id}
                onClick={() => onTriggerSignal(paragraph, 'resonance')}
                className={`group relative cursor-pointer rounded-xl border p-4 transition-all duration-200 sm:p-5 ${
                  isActive
                    ? 'border-[#0066FF]/45 bg-[#EBF3FF]/45 shadow-sm ring-2 ring-[#0066FF]/10'
                    : isLit
                      ? 'border-blue-200/70 bg-blue-50/25 hover:border-[#0066FF]/35'
                      : 'border-transparent bg-slate-50/60 hover:border-slate-200 hover:bg-white hover:shadow-sm'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                    <span
                      className={`inline-block h-1.5 w-1.5 rounded-full ${
                        isActive
                          ? 'bg-[#0066FF]'
                          : isLit
                            ? 'bg-emerald-500'
                            : 'bg-slate-300 group-hover:bg-[#0066FF]/60'
                      }`}
                    />
                    段落 #{idx + 1} · 指纹 {paragraph.id.slice(-8)}
                  </span>

                  {isLit && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      已点亮
                    </span>
                  )}
                </div>

                <p className="text-[16px] leading-[1.85] text-slate-800">{paragraph.content}</p>

                {/* Signal Lamp Action Bar */}
                <div
                  className={`mt-4 flex flex-wrap items-center gap-2 transition-opacity duration-150 ${
                    isActive
                      ? 'opacity-100'
                      : 'opacity-85 group-hover:opacity-100'
                  }`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onTriggerSignal(paragraph, 'resonance')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-200/80 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 shadow-2xs transition hover:border-rose-300 hover:bg-rose-50 active:scale-95"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    共鸣
                    <span className="rounded-full bg-rose-50 px-1.5 py-0.2 text-[11px] font-semibold text-rose-700">
                      {paragraph.resonance_count}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onTriggerSignal(paragraph, 'confused')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-white px-3 py-1.5 text-xs font-medium text-amber-700 shadow-2xs transition hover:border-amber-300 hover:bg-amber-50 active:scale-95"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    疑惑
                    <span className="rounded-full bg-amber-50 px-1.5 py-0.2 text-[11px] font-semibold text-amber-800">
                      {paragraph.confused_count}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onTriggerSignal(paragraph, 'debate')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/80 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50 active:scale-95"
                  >
                    <MessageSquareWarning className="h-3.5 w-3.5" />
                    杠一下
                    <span className="rounded-full bg-indigo-50 px-1.5 py-0.2 text-[11px] font-semibold text-indigo-800">
                      {paragraph.debate_count}
                    </span>
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {/* End-of-article Resonance Share Card CTA */}
      <footer
        className={`rounded-2xl border p-6 transition-all ${
          shareUnlocked
            ? 'border-[#0066FF]/30 bg-gradient-to-r from-[#EBF3FF] via-white to-sky-50 shadow-sm'
            : 'border-slate-200/80 bg-white shadow-sm'
        }`}
      >
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0066FF] px-2.5 py-0.5 text-xs font-semibold text-white">
                <Sparkles className="h-3 w-3" />
                {shareUnlocked ? '同频共振彩蛋已解锁！' : '同频阅读进度'}
              </span>
              <span className="text-xs font-medium text-slate-500">
                已点亮 {litCount} / 3 个段落
              </span>
            </div>
            <h3 className="mt-2 text-base font-bold text-slate-900">
              {shareUnlocked
                ? '你已与这篇长文产生深度同频，生成专属《知乎同频共振卡》吧！'
                : '点亮任意 3 个段落即可解锁共振彩蛋，也可以随时预览并导出分享卡'}
            </h3>
          </div>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#0066FF] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#005CE6] active:scale-95"
          >
            <Sparkles className="h-4 w-4" />
            生成同频共振卡
          </button>
        </div>
      </footer>
    </article>
  );
}
