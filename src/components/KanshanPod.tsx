'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Clock,
  ExternalLink,
  Flame,
  HelpCircle,
  MessageSquareQuote,
  MessageSquareWarning,
  Moon,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { ParagraphRecord, SignalType, TimeCapsuleRecord } from '@/lib/db';
import { KANSHAN_ASSETS, type KanshanState } from '@/lib/fsm';
import type { ResolvedViewpointResponse } from '@/lib/zhihu';

interface KanshanPodProps {
  kanshanState: KanshanState;
  bubbleText: string;
  activeParagraph: ParagraphRecord | null;
  paragraphSummary?: string | null;
  paragraphSummarySource?: 'agnes' | 'local' | null;
  articleSourceUrl?: string;
  capsules: TimeCapsuleRecord[];
  viewpoint: ResolvedViewpointResponse | null;
  isQuerying: boolean;
  demoMode: boolean;
  onTriggerSleepyPreview: () => void;
  onWakeFromSleepy: () => void;
  onCreateCapsule: (signalType: SignalType, content: string) => Promise<{ ok: boolean; error?: string }>;
  onDeepZhida: () => void;
}

const SIGNAL_META: Record<
  SignalType,
  {
    label: string;
    badgeClass: string;
    composerActiveClass: string;
    composerIdleClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  resonance: {
    label: '共鸣',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    composerActiveClass: 'border-rose-300 bg-rose-50 text-rose-700 ring-1 ring-rose-300',
    composerIdleClass:
      'border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50/50 hover:text-rose-600',
    Icon: Flame,
  },
  confused: {
    label: '疑惑',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    composerActiveClass: 'border-amber-300 bg-amber-50 text-amber-800 ring-1 ring-amber-300',
    composerIdleClass:
      'border-slate-200 bg-white text-slate-500 hover:border-amber-200 hover:bg-amber-50/50 hover:text-amber-700',
    Icon: HelpCircle,
  },
  debate: {
    label: '杠一下',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    composerActiveClass:
      'border-indigo-300 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-300',
    composerIdleClass:
      'border-slate-200 bg-white text-slate-500 hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700',
    Icon: MessageSquareWarning,
  },
};

function tierLabel(viewpoint: ResolvedViewpointResponse): string {
  switch (viewpoint.tier_used) {
    case 'L1_prewarmed_cache':
      return 'L1 预热缓存 · 0 额度';
    case 'L2_zhihu_search':
      return 'L2 知乎搜索即时拼装';
    case 'L3_zhihu_zhida':
      return 'L3 知乎直答深度提炼';
    case 'agnes_ai':
      return 'Agnes AI · 实时思辨提炼';
    case 'offline_demo_fallback':
      return '离线演示模式（Demo Fallback）';
  }
}

export default function KanshanPod({
  kanshanState,
  bubbleText,
  activeParagraph,
  paragraphSummary,
  paragraphSummarySource,
  articleSourceUrl,
  capsules,
  viewpoint,
  isQuerying,
  demoMode,
  onTriggerSleepyPreview,
  onWakeFromSleepy,
  onCreateCapsule,
  onDeepZhida,
}: KanshanPodProps) {
  const [gifFailed, setGifFailed] = useState<Partial<Record<KanshanState, boolean>>>({});
  const [draftSignal, setDraftSignal] = useState<SignalType>('resonance');
  const [draftContent, setDraftContent] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const asset = KANSHAN_ASSETS[kanshanState];
  const useFallbackSvg = Boolean(gifFailed[kanshanState]);
  const charCount = Array.from(draftContent.trim()).length;

  useEffect(() => {
    setSubmitError(null);
  }, [activeParagraph?.id]);

  async function handleSubmitCapsule(e: React.FormEvent) {
    e.preventDefault();
    if (!activeParagraph || isSubmitting) return;
    setSubmitError(null);

    if (charCount === 0) {
      setSubmitError('先写下一句不超过 140 字的真实想法再封存吧～');
      return;
    }
    if (charCount > 140) {
      setSubmitError(`批注不能超过 140 字（当前 ${charCount} 字）`);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onCreateCapsule(draftSignal, draftContent);
      if (res.ok) {
        setDraftContent('');
      } else {
        setSubmitError(res.error || '封存失败，请稍后重试');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <aside className="flex flex-col gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]">
      {/* Top KanShan 160x160 Transparent Stage + Speech Bubble */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">看山同频舱</span>
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
              style={{ backgroundColor: asset.accentColor }}
            >
              {asset.badgeText}
            </span>
          </div>

          <button
            type="button"
            onClick={kanshanState === 'SLEEPY' ? onWakeFromSleepy : onTriggerSleepyPreview}
            title="快捷键 Alt+S 让看山打个盹（持续 1~3 分钟）"
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-500 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
          >
            <Moon className="h-3 w-3" />
            {kanshanState === 'SLEEPY' ? '唤醒看山' : 'Alt+S 瞌睡'}
          </button>
        </div>

        {/* Fixed 160px x 160px Transparent Stage Container */}
        <div className="relative mx-auto my-2 flex h-[160px] w-[160px] items-center justify-center rounded-2xl bg-transparent">
          <div
            className={`pointer-events-none absolute inset-2 rounded-full bg-gradient-to-b ${asset.glowClass} blur-xl`}
          />
          {/* Native <img> prevents Next.js image compression from stripping GIF frames */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={useFallbackSvg ? asset.fallbackSvgPath : asset.gifPath}
            src={useFallbackSvg ? asset.fallbackSvgPath : asset.gifPath}
            alt={`刘看山 - ${asset.badgeText}`}
            onError={() => {
              if (!useFallbackSvg) {
                setGifFailed((prev) => ({ ...prev, [kanshanState]: true }));
              }
            }}
            className="relative z-10 h-full w-full object-contain select-none"
          />
        </div>

        {/* Speech Bubble */}
        <div className="mt-3 rounded-xl border border-blue-100 bg-[#EBF3FF]/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
          {bubbleText}
        </div>
      </div>

      {/* Scrollable Resonance Drawer */}
      <div className="kanshan-scroll flex-1 space-y-4 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        {!activeParagraph ? (
          <div className="py-8 text-center">
            <Sparkles className="mx-auto mb-2 h-8 w-8 text-[#0066FF]/40" />
            <p className="text-sm font-medium text-slate-700">尚未选中段落</p>
            <p className="mt-1 text-xs text-slate-400">
              点击左侧任意段落旁的「共鸣 / 疑惑 / 杠一下」，即可打捞跨时空知友批注与站内高赞观点。
            </p>
          </div>
        ) : (
          <>
            {/* Active Paragraph AI Summary */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span>第 {activeParagraph.seq_index + 1} 段 · AI 凝练总结</span>
                  {paragraphSummarySource === 'agnes' && (
                    <span className="rounded-full bg-[#EBF3FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#0066FF]">
                      Agnes 2.5 Flash
                    </span>
                  )}
                </span>
                <span>{capsules.length} 只时间胶囊</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                {paragraphSummary || '正在为你凝练本段核心观点…'}
              </p>
            </div>

            {/* Upper Drawer: Time Capsules */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  打开知友的时间胶囊
                </h3>
                {isQuerying && (
                  <span className="text-[11px] font-medium text-[#0066FF]">打捞中…</span>
                )}
              </div>

              <div className="space-y-2.5">
                {capsules.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    这一段还没有时间胶囊，成为第一位封存思考的人吧！
                  </p>
                ) : (
                  capsules.map((cap) => {
                    const meta = SIGNAL_META[cap.signal_type] || SIGNAL_META.resonance;
                    const Icon = meta.Icon;
                    return (
                      <div
                        key={cap.id}
                        className="animate-fade-slide-up rounded-xl border border-slate-200/70 bg-slate-50/50 p-3 transition hover:border-slate-300 hover:bg-white"
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                            {cap.is_verified_zhihu === 1 && (
                              <BadgeCheck className="h-3.5 w-3.5 text-[#0066FF]" />
                            )}
                            {cap.reader_alias}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                          >
                            <Icon className="h-2.5 w-2.5" />
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700">{cap.content}</p>
                        <div className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-400">
                          <Clock className="h-2.5 w-2.5" />
                          <span>{cap.created_at}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Capsule Composer (<= 140 chars + sensitive filter) */}
              <form
                onSubmit={handleSubmitCapsule}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">投递我的时间胶囊</span>
                  <div className="flex items-center gap-1">
                    {(['resonance', 'confused', 'debate'] as SignalType[]).map((st) => {
                      const meta = SIGNAL_META[st];
                      const Icon = meta.Icon;
                      const active = draftSignal === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setDraftSignal(st)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                            active ? meta.composerActiveClass : meta.composerIdleClass
                          }`}
                        >
                          <Icon className="h-2.5 w-2.5" />
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <textarea
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  rows={2}
                  maxLength={160}
                  placeholder="写下读到这一段的真实想法（≤ 140 字），封存给下一位路过的知友…"
                  className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none focus:ring-2 focus:ring-[#0066FF]/10"
                />

                {submitError && (
                  <p className="mt-1.5 text-[11px] font-medium text-rose-600">{submitError}</p>
                )}

                <div className="mt-2 flex items-center justify-between">
                  <span
                    className={`text-[11px] ${
                      charCount > 140 ? 'font-semibold text-rose-600' : 'text-slate-400'
                    }`}
                  >
                    {charCount} / 140 字
                  </span>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0066FF] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#005CE6] disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    {isSubmitting ? '封存中…' : '封存胶囊'}
                  </button>
                </div>
              </form>
            </section>

            {/* Lower Drawer: 站内高赞观点 */}
            <section className="space-y-2.5 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <MessageSquareQuote className="h-3.5 w-3.5 text-[#0066FF]" />
                  站内高赞观点
                </h3>
                {viewpoint && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      viewpoint.mode === 'offline_demo'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {tierLabel(viewpoint)} · {viewpoint.latency_ms}ms
                  </span>
                )}
              </div>

              {(viewpoint?.api_error || viewpoint?.quota_warning || viewpoint?.api_notice) && (
                <div
                  className={`flex items-start gap-2 rounded-xl border p-2.5 text-[11px] leading-relaxed ${
                    viewpoint.api_error || viewpoint.quota_warning
                      ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    {viewpoint.api_error || viewpoint.quota_warning || viewpoint.api_notice}
                  </span>
                </div>
              )}

              {viewpoint && (
                <div className="grid grid-cols-1 gap-2.5">
                  <div className="rounded-xl border border-blue-200/70 bg-[#EBF3FF]/45 p-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#0066FF]">
                      <span>知乎高赞观点 #1</span>
                      {articleSourceUrl && (
                        <a
                          href={articleSourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-normal text-slate-400 hover:text-[#0066FF]"
                        >
                          原帖出处
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      “{viewpoint.support_quote}”
                    </p>
                    <div className="mt-1.5 text-right text-[11px] font-medium text-slate-600">
                      —— {viewpoint.support_author}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span>知乎高赞观点 #2</span>
                      {articleSourceUrl && (
                        <a
                          href={articleSourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-normal text-slate-400 hover:text-[#0066FF]"
                        >
                          原帖出处
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      “{viewpoint.counter_quote}”
                    </p>
                    <div className="mt-1.5 text-right text-[11px] font-medium text-slate-600">
                      —— {viewpoint.counter_author}
                    </div>
                  </div>
                </div>
              )}

              {/* Manual Tier 3 Zhihu Zhida Trigger */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400">
                  今日直答额度：{viewpoint?.zhida_used_today ?? 0} /{' '}
                  {viewpoint?.zhida_daily_limit ?? 80}
                  {demoMode ? '（离线演示）' : ''}
                </span>
                <button
                  type="button"
                  onClick={onDeepZhida}
                  disabled={isQuerying}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#0066FF]/30 bg-[#EBF3FF]/60 px-2.5 py-1.5 text-[11px] font-semibold text-[#0066FF] transition hover:bg-[#0066FF] hover:text-white disabled:opacity-50"
                >
                  <Zap className="h-3 w-3" />
                  深度全网思辨提炼
                </button>
              </div>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
