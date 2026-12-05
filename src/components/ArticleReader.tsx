'use client';

import React from 'react';
import {
  BookOpen,
  Check,
  ExternalLink,
  Flame,
  HelpCircle,
  MessageSquareWarning,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ArticleRecord, ParagraphRecord, SignalType } from '@/lib/db';

interface ArticleHeaderProps {
  article: ArticleRecord;
  isFollowingAuthor: boolean;
  onToggleFollowAuthor: () => void;
}

export function ArticleHeader({
  article,
  isFollowingAuthor,
  onToggleFollowAuthor,
}: ArticleHeaderProps) {
  return (
    <header className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
            article.is_prewarmed
              ? 'bg-[#EBF3FF] text-[#0066FF] dark:bg-[#0066FF]/20 dark:text-sky-300'
              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          {article.is_prewarmed ? '预热精选长文' : '自定义长文'}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <Users className="h-3 w-3 text-[#0066FF] dark:text-sky-400" />
          {article.active_readers_count.toLocaleString()} 位知友已留下一束同频信号
        </span>
      </div>

      <h1 className="text-2xl font-bold leading-snug tracking-tight text-slate-900 dark:text-slate-50 sm:text-[26px]">
        {article.title}
      </h1>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0066FF] to-sky-400 text-sm font-bold text-white shadow-sm">
            {article.author_name.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {article.author_name}
            </div>
            <div className="truncate text-xs text-slate-500 dark:text-slate-400">
              {article.author_badge || '知乎答主'}
            </div>
          </div>
        </div>

        <div className="flex w-[86px] shrink-0 items-center sm:w-[96px]">
          <button
            type="button"
            onClick={onToggleFollowAuthor}
            title={isFollowingAuthor ? '已关注，点击取消关注' : '关注作者'}
            className={
              isFollowingAuthor
                ? 'flex w-full items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-200/80 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700'
                : 'flex w-full items-center justify-center gap-1 rounded-lg border border-[#0066FF] bg-[#0066FF] px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#005CE6] active:scale-95'
            }
          >
            {isFollowingAuthor ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>已关注</span>
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5 shrink-0" />
                <span>关注</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

interface ArticleReaderProps {
  article: ArticleRecord | null;
  paragraphs: ParagraphRecord[];
  activeParagraphId: string | null;
  litParagraphIds: string[];
  userSignals: Record<string, SignalType[]>;
  onSelectParagraph: (paragraph: ParagraphRecord) => void;
  onToggleSignal: (paragraph: ParagraphRecord, signalType: SignalType) => void;
  onOpenShareModal: () => void;
}

const SIGNAL_BUTTONS: Array<{
  type: SignalType;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  activeClass: string;
  idleClass: string;
  countKey: 'resonance_count' | 'confused_count' | 'debate_count';
}> = [
  {
    type: 'resonance',
    label: '共鸣',
    Icon: Flame,
    activeClass: 'border-rose-500 bg-rose-500 text-white shadow-xs',
    idleClass:
      'border-slate-200/90 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-rose-400/60 dark:hover:bg-rose-950/50 dark:hover:text-rose-300',
    countKey: 'resonance_count',
  },
  {
    type: 'confused',
    label: '疑惑',
    Icon: HelpCircle,
    activeClass: 'border-amber-500 bg-amber-500 text-white shadow-xs',
    idleClass:
      'border-slate-200/90 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-amber-400/60 dark:hover:bg-amber-950/50 dark:hover:text-amber-300',
    countKey: 'confused_count',
  },
  {
    type: 'debate',
    label: '杠一下',
    Icon: MessageSquareWarning,
    activeClass: 'border-indigo-500 bg-indigo-500 text-white shadow-xs',
    idleClass:
      'border-slate-200/90 bg-white text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-indigo-400/60 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-300',
    countKey: 'debate_count',
  },
];

export default function ArticleReader({
  article,
  paragraphs,
  activeParagraphId,
  litParagraphIds,
  userSignals,
  onSelectParagraph,
  onToggleSignal,
  onOpenShareModal,
}: ArticleReaderProps) {
  if (!article) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <BookOpen className="mx-auto mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
        <p className="text-base font-medium text-slate-600 dark:text-slate-300">正在加载知乎精选长文…</p>
      </div>
    );
  }

  const litCount = litParagraphIds.length;
  const shareUnlocked = litCount >= 3;

  return (
    <article className="space-y-6">
      {/* Continuous Paragraph Stream with Left Signal Rail */}
      <div className="rounded-2xl border border-slate-200/80 bg-white px-3 py-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:px-5 sm:py-7">
        <div className="mb-5 flex items-center justify-end border-b border-slate-100 pb-3 dark:border-slate-800">
          <span className="hidden shrink-0 text-xs text-slate-400 dark:text-slate-500 sm:inline">
            共 {paragraphs.length} 段
          </span>
        </div>

        <div className="space-y-3">
          {paragraphs.map((paragraph, idx) => {
            const isActive = paragraph.id === activeParagraphId;
            const toggledSignals = userSignals[paragraph.id] ?? [];
            const isLit = toggledSignals.length > 0 || litParagraphIds.includes(paragraph.id);

            return (
              <section
                key={paragraph.id}
                onClick={() => onSelectParagraph(paragraph)}
                className={`group flex cursor-pointer items-stretch gap-4 rounded-xl border px-3 py-4 transition-all duration-150 sm:gap-5 sm:px-4 ${
                  isActive
                    ? 'border-[#0066FF]/40 bg-[#EBF3FF]/35 shadow-2xs dark:border-sky-500/50 dark:bg-[#0066FF]/15'
                    : isLit
                      ? 'border-blue-100 bg-blue-50/20 hover:border-[#0066FF]/30 dark:border-sky-900/70 dark:bg-sky-950/30 dark:hover:border-sky-500/40'
                      : 'border-transparent hover:border-slate-200/70 hover:bg-slate-50/60 dark:hover:border-slate-700/80 dark:hover:bg-slate-800/50'
                }`}
              >
                {/* Left Vertical Signal Lamp Rail */}
                <div
                  className="flex w-[96px] shrink-0 flex-col items-center justify-center gap-2 sm:w-[108px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  {SIGNAL_BUTTONS.map(({ type, label, Icon, activeClass, idleClass, countKey }) => {
                    const isSelected = toggledSignals.includes(type);
                    const count = paragraph[countKey];
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => onToggleSignal(paragraph, type)}
                        title={isSelected ? '已点击，再次点击取消' : `点亮「${label}」`}
                        className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs leading-tight font-medium transition active:scale-95 ${
                          isSelected ? activeClass : idleClass
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          {label}
                        </span>
                        <span
                          className={`text-[11px] font-semibold tabular-nums ${
                            isSelected ? 'text-white/95' : 'text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Right Continuous Paragraph Body */}
                <div className="min-w-0 flex-1 border-l border-slate-100/90 pl-4 dark:border-slate-800 sm:pl-5">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      第 {idx + 1} 段
                    </span>
                    {isLit && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        已点亮
                      </span>
                    )}
                  </div>
                  <div className="space-y-2.5 text-[16px] leading-[1.85] text-slate-800 dark:text-slate-200">
                    {paragraph.content.split('\n').map((line, lineIdx) => (
                      <p key={lineIdx}>{line}</p>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        {/* Bottom Original Zhihu Link Bar */}
        {Boolean(article.source_url || article.is_prewarmed) && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {article.source_url ? (
              <>
                <span>本文精读内容来自知乎原帖</span>
                <a
                  href={article.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[#0066FF] transition hover:underline dark:text-sky-400"
                >
                  前往查看知乎原文：{article.source_url}
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </>
            ) : (
              <span>
                本文为看山同频舱精选深度专栏；通过右上角「解析新文章」导入真实知乎帖子后，原文链接将显示于此处。
              </span>
            )}
          </div>
        )}
      </div>

      {/* End-of-article Resonance Share Card CTA */}
      <footer
        className={`rounded-2xl border p-6 transition-all ${
          shareUnlocked
            ? 'border-[#0066FF]/30 bg-gradient-to-r from-[#EBF3FF] via-white to-sky-50 shadow-sm dark:border-sky-500/40 dark:from-[#0066FF]/20 dark:via-slate-900 dark:to-sky-950/60'
            : 'border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900'
        }`}
      >
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0066FF] px-2.5 py-0.5 text-xs font-semibold text-white">
                <Sparkles className="h-3 w-3" />
                {shareUnlocked ? '同频共振彩蛋已解锁！' : '同频阅读进度'}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                已点亮 {litCount} / 3 个段落
              </span>
            </div>
            <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-slate-100">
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
