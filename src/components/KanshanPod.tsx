'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  HelpCircle,
  MessageCircleHeart,
  MessageSquareQuote,
  MessageSquareWarning,
  Moon,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  KanshanChatMessageRecord,
  ParagraphRecord,
  ReadingMemoryRecord,
  SignalType,
  TimeCapsuleRecord,
} from '@/lib/db';
import {
  FSM_TIMINGS,
  KANSHAN_ASSETS,
  KANSHAN_PRELOAD_ASSETS,
  KANSHAN_REST_FRAME_PATH,
  KANSHAN_SLEEPY_ASSETS,
  VALID_KANSHAN_STATES,
  type KanshanState,
} from '@/lib/fsm';
import type { ResolvedViewpointResponse } from '@/lib/zhihu';

function stripAssetQuery(url: string): string {
  return url.split('?')[0];
}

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
  agnesModel?: string;
  readingMemories: ReadingMemoryRecord[];
  chatMessages: KanshanChatMessageRecord[];
  isChatting: boolean;
  activeDrawerTab: 'chat' | 'resonance';
  showResonancePanel?: boolean;
  isMemoryPersistent: boolean;
  onChangeDrawerTab: (tab: 'chat' | 'resonance') => void;
  onSendChat: (message: string) => Promise<{ ok: boolean; error?: string }>;
  onTriggerSleepyPreview: () => void;
  onWakeFromSleepy: () => void;
  onCreateCapsule: (
    signalType: SignalType,
    content: string
  ) => Promise<{ ok: boolean; error?: string }>;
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
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
    composerActiveClass: 'border-rose-300 bg-rose-50 text-rose-700 ring-1 ring-rose-300 dark:border-rose-500/70 dark:bg-rose-950/70 dark:text-rose-300 dark:ring-rose-500/50',
    composerIdleClass:
      'border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50/50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-400/50 dark:hover:bg-rose-950/40 dark:hover:text-rose-300',
    Icon: Flame,
  },
  confused: {
    label: '疑惑',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    composerActiveClass: 'border-amber-300 bg-amber-50 text-amber-800 ring-1 ring-amber-300 dark:border-amber-500/70 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-500/50',
    composerIdleClass:
      'border-slate-200 bg-white text-slate-500 hover:border-amber-200 hover:bg-amber-50/50 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-amber-400/50 dark:hover:bg-amber-950/40 dark:hover:text-amber-300',
    Icon: HelpCircle,
  },
  debate: {
    label: '杠一下',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70',
    composerActiveClass:
      'border-indigo-300 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-300 dark:border-indigo-500/70 dark:bg-indigo-950/70 dark:text-indigo-300 dark:ring-indigo-500/50',
    composerIdleClass:
      'border-slate-200 bg-white text-slate-500 hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300',
    Icon: MessageSquareWarning,
  },
};

const QUICK_CHAT_CHIPS = [
  '聊聊当前这篇文章',
  '我之前看过哪些文章？',
  '今天有点累，陪我聊两句',
];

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

interface StageLayer {
  key: string;
  rawSrc: string;
  resolvedSrc: string;
  alt: string;
  ephemeralBlobUrl: boolean;
  isSleepySplit: boolean;
  isRestFrame: boolean;
  isFallbackSvg: boolean;
  stateAtCapture: KanshanState;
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
  agnesModel,
  readingMemories,
  chatMessages,
  isChatting,
  activeDrawerTab,
  showResonancePanel = true,
  isMemoryPersistent,
  onChangeDrawerTab,
  onSendChat,
  onTriggerSleepyPreview,
  onWakeFromSleepy,
  onCreateCapsule,
  onDeepZhida,
}: KanshanPodProps) {
  const [gifFailed, setGifFailed] = useState<Partial<Record<KanshanState, boolean>>>({});
  const [restFrameFailed, setRestFrameFailed] = useState(false);
  const [isRestFrameLocked, setIsRestFrameLocked] = useState(false);
  const [sleepyPhase, setSleepyPhase] = useState<'none' | 'entering' | 'holding' | 'waking'>('none');
  const [sleepyAssetFailed, setSleepyAssetFailed] = useState(false);
  const [gifPlayNonce, setGifPlayNonce] = useState(0);
  const [isMemoryExpanded, setIsMemoryExpanded] = useState(false);

  const [draftSignal, setDraftSignal] = useState<SignalType>('resonance');
  const [draftContent, setDraftContent] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);

  const prevKanshanStateRef = useRef<KanshanState>(kanshanState);
  const prevSleepyTransitionRef = useRef<KanshanState>(kanshanState);
  const sleepyEnterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepyWakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const justWokeRef = useRef(false);
  const blobCacheRef = useRef<Map<string, Blob>>(new Map());
  const staticBlobUrlRef = useRef<Map<string, string>>(new Map());
  const [displayedLayer, setDisplayedLayer] = useState<StageLayer>(() => ({
    key: 'initial-rest',
    rawSrc: KANSHAN_REST_FRAME_PATH,
    resolvedSrc: KANSHAN_REST_FRAME_PATH,
    alt: '刘看山 - 初始待机帧',
    ephemeralBlobUrl: false,
    isSleepySplit: false,
    isRestFrame: true,
    isFallbackSvg: false,
    stateAtCapture: kanshanState,
  }));
  const [pendingLayer, setPendingLayer] = useState<StageLayer | null>(null);
  const displayedLayerRef = useRef<StageLayer>(displayedLayer);
  displayedLayerRef.current = displayedLayer;
  const pendingLayerRef = useRef<StageLayer | null>(pendingLayer);
  pendingLayerRef.current = pendingLayer;
  const latestPendingKeyRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const isSleepy = kanshanState === 'SLEEPY';
  const asset = KANSHAN_ASSETS[kanshanState];
  const visibleCapsules = capsules.filter((cap) => cap.reader_alias !== '原帖精选评论');
  const useFallbackSvg = Boolean(gifFailed[kanshanState]);
  const charCount = Array.from(draftContent.trim()).length;
  const chatCharCount = Array.from(chatInput.trim()).length;

  useEffect(() => {
    setSubmitError(null);
  }, [activeParagraph?.id]);

  useEffect(() => {
    if (kanshanState !== 'SLEEPY') {
      setChatError(null);
    }
  }, [kanshanState]);

  // Upfront in-memory Blob preloader for all Kanshan GIFs and static rest/hold frames
  useEffect(() => {
    let cancelled = false;
    const blobCache = blobCacheRef.current;
    const staticUrls = staticBlobUrlRef.current;

    void Promise.allSettled(
      KANSHAN_PRELOAD_ASSETS.map(async (url) => {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok || cancelled) return;
        const blob = await res.blob();
        if (cancelled) return;
        blobCache.set(url, blob);
        if (stripAssetQuery(url).endsWith('.png') && !staticUrls.has(url)) {
          const objUrl = URL.createObjectURL(blob);
          staticUrls.set(url, objUrl);
          const prewarm = new window.Image();
          prewarm.src = objUrl;
        }
      })
    );

    return () => {
      cancelled = true;
      staticUrls.forEach((objUrl) => {
        URL.revokeObjectURL(objUrl);
      });
      staticUrls.clear();
      blobCache.clear();
      if (displayedLayerRef.current.ephemeralBlobUrl) {
        URL.revokeObjectURL(displayedLayerRef.current.resolvedSrc);
      }
      if (pendingLayerRef.current?.ephemeralBlobUrl) {
        URL.revokeObjectURL(pendingLayerRef.current.resolvedSrc);
      }
    };
  }, []);

  // Clear dedicated two-phase sleepy timers on unmount only.
  useEffect(() => {
    return () => {
      if (sleepyEnterTimerRef.current) clearTimeout(sleepyEnterTimerRef.current);
      if (sleepyWakeTimerRef.current) clearTimeout(sleepyWakeTimerRef.current);
    };
  }, []);

  // Two-phase SLEEPY choreography:
  // 1) Entering SLEEPY -> play enter.gif until head drops, then pause on hold.png.
  // 2) Leaving SLEEPY -> play wake.gif (second half) before handing back to the target state.
  useEffect(() => {
    const prevState = prevSleepyTransitionRef.current;
    prevSleepyTransitionRef.current = kanshanState;

    if (sleepyAssetFailed) {
      if (sleepyEnterTimerRef.current) {
        clearTimeout(sleepyEnterTimerRef.current);
        sleepyEnterTimerRef.current = null;
      }
      if (sleepyWakeTimerRef.current) {
        clearTimeout(sleepyWakeTimerRef.current);
        sleepyWakeTimerRef.current = null;
      }
      setSleepyPhase('none');
      return;
    }

    if (kanshanState === 'SLEEPY' && prevState !== 'SLEEPY') {
      if (sleepyWakeTimerRef.current) {
        clearTimeout(sleepyWakeTimerRef.current);
        sleepyWakeTimerRef.current = null;
      }
      if (sleepyEnterTimerRef.current) {
        clearTimeout(sleepyEnterTimerRef.current);
      }
      justWokeRef.current = false;
      setIsRestFrameLocked(false);
      setSleepyPhase('entering');
      setGifPlayNonce((n) => n + 1);
      sleepyEnterTimerRef.current = setTimeout(() => {
        sleepyEnterTimerRef.current = null;
        setSleepyPhase((cur) => (cur === 'entering' ? 'holding' : cur));
      }, FSM_TIMINGS.SLEEPY_ENTER_MS);
    } else if (prevState === 'SLEEPY' && kanshanState !== 'SLEEPY') {
      if (sleepyEnterTimerRef.current) {
        clearTimeout(sleepyEnterTimerRef.current);
        sleepyEnterTimerRef.current = null;
      }
      if (sleepyWakeTimerRef.current) {
        clearTimeout(sleepyWakeTimerRef.current);
      }
      setIsRestFrameLocked(false);
      setSleepyPhase('waking');
      setGifPlayNonce((n) => n + 1);
      sleepyWakeTimerRef.current = setTimeout(() => {
        sleepyWakeTimerRef.current = null;
        justWokeRef.current = true;
        setSleepyPhase('none');
        setGifPlayNonce((n) => n + 1);
      }, FSM_TIMINGS.SLEEPY_WAKE_MS);
    }
  }, [kanshanState, sleepyAssetFailed]);

  // Lock onto the initial resting frame briefly whenever switching non-sleepy GIF states,
  // and cycle IDLE playback with calm initial-frame rest intervals.
  useEffect(() => {
    if (sleepyPhase !== 'none' || (kanshanState === 'SLEEPY' && !sleepyAssetFailed)) {
      return;
    }

    let transitionTimer: ReturnType<typeof setTimeout> | null = null;
    let idlePlayTimer: ReturnType<typeof setTimeout> | null = null;
    let idleRestTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const prevState = prevKanshanStateRef.current;
    prevKanshanStateRef.current = kanshanState;

    const startIdleCadence = () => {
      if (cancelled || kanshanState !== 'IDLE') return;
      setIsRestFrameLocked(false);
      setGifPlayNonce((n) => n + 1);
      idlePlayTimer = setTimeout(() => {
        if (cancelled || kanshanState !== 'IDLE') return;
        setIsRestFrameLocked(true);
        idleRestTimer = setTimeout(() => {
          if (!cancelled && kanshanState === 'IDLE') {
            startIdleCadence();
          }
        }, FSM_TIMINGS.IDLE_REST_MS);
      }, FSM_TIMINGS.IDLE_PLAY_MS);
    };

    if (justWokeRef.current) {
      justWokeRef.current = false;
      if (kanshanState === 'IDLE') {
        startIdleCadence();
      } else {
        setIsRestFrameLocked(false);
        setGifPlayNonce((n) => n + 1);
      }
    } else if (prevState !== kanshanState) {
      setIsRestFrameLocked(true);
      transitionTimer = setTimeout(() => {
        if (cancelled) return;
        if (kanshanState === 'IDLE') {
          startIdleCadence();
        } else {
          setIsRestFrameLocked(false);
          setGifPlayNonce((n) => n + 1);
        }
      }, FSM_TIMINGS.TRANSITION_REST_MS);
    } else if (kanshanState === 'IDLE') {
      startIdleCadence();
    } else {
      setIsRestFrameLocked(false);
    }

    return () => {
      cancelled = true;
      if (transitionTimer) clearTimeout(transitionTimer);
      if (idlePlayTimer) clearTimeout(idlePlayTimer);
      if (idleRestTimer) clearTimeout(idleRestTimer);
    };
  }, [kanshanState, sleepyPhase, sleepyAssetFailed]);

  useEffect(() => {
    if (activeDrawerTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeDrawerTab, chatMessages.length, isChatting]);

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

  async function submitChatText(raw: string) {
    if (isSleepy) {
      setChatError('看山正在小憩打盹中，请先点击「唤醒看山」再发消息哦～');
      return;
    }
    const trimmed = raw.trim();
    if (!trimmed || isChatting) return;
    if (Array.from(trimmed).length > 400) {
      setChatError('消息不能超过 400 字哦，精简一下再发给我吧～');
      return;
    }
    setChatError(null);
    setChatInput('');
    const res = await onSendChat(trimmed);
    if (!res.ok) {
      setChatError(res.error || '发送失败，请稍后重试');
    }
  }

  function handleChatFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitChatText(chatInput);
  }

  const useSleepySplitStage = !useFallbackSvg && !sleepyAssetFailed && sleepyPhase !== 'none';
  const showRestFrame =
    !useSleepySplitStage && isRestFrameLocked && !restFrameFailed && !useFallbackSvg;

  let stageSrc = asset.gifPath;
  let stageKey = `${kanshanState}-${gifPlayNonce}`;
  let stageBadgeText = asset.badgeText;
  let stageAlt = `刘看山 - ${asset.badgeText}`;

  if (useFallbackSvg) {
    stageSrc = asset.fallbackSvgPath;
    stageKey = asset.fallbackSvgPath;
  } else if (useSleepySplitStage) {
    if (sleepyPhase === 'entering') {
      stageSrc = KANSHAN_SLEEPY_ASSETS.enterGifPath;
      stageKey = `sleepy-enter-${gifPlayNonce}`;
      stageBadgeText = '进入小憩';
      stageAlt = '刘看山 - 低头进入小憩';
    } else if (sleepyPhase === 'holding') {
      stageSrc = KANSHAN_SLEEPY_ASSETS.holdFramePath;
      stageKey = 'sleepy-hold';
      stageBadgeText = '小憩中';
      stageAlt = '刘看山 - 低头小憩定格';
    } else {
      stageSrc = KANSHAN_SLEEPY_ASSETS.wakeGifPath;
      stageKey = `sleepy-wake-${gifPlayNonce}`;
      stageBadgeText = '揉眼醒来';
      stageAlt = '刘看山 - 抬头醒来';
    }
  } else if (showRestFrame) {
    stageSrc = KANSHAN_REST_FRAME_PATH;
    stageKey = 'rest-frame';
    stageBadgeText = '小憩待机';
    stageAlt = '刘看山 - 初始待机帧';
  }

  // Stage double-buffering: keep previous visible frame painted until the next GIF/PNG
  // has been resolved from Blob memory cache and decoded offscreen.
  useEffect(() => {
    if (
      displayedLayerRef.current.rawSrc === stageSrc &&
      displayedLayerRef.current.key === stageKey
    ) {
      if (pendingLayerRef.current) {
        if (pendingLayerRef.current.ephemeralBlobUrl) {
          URL.revokeObjectURL(pendingLayerRef.current.resolvedSrc);
        }
        latestPendingKeyRef.current = null;
        setPendingLayer(null);
      }
      return;
    }

    if (
      pendingLayerRef.current?.rawSrc === stageSrc &&
      pendingLayerRef.current?.key === stageKey
    ) {
      return;
    }

    let resolvedSrc = stageSrc;
    let ephemeralBlobUrl = false;
    const cleanStagePath = stripAssetQuery(stageSrc);
    const cachedStaticUrl = cleanStagePath.endsWith('.png')
      ? staticBlobUrlRef.current.get(stageSrc)
      : undefined;
    const cachedGifBlob = cleanStagePath.endsWith('.gif')
      ? blobCacheRef.current.get(stageSrc)
      : undefined;

    if (cachedStaticUrl) {
      resolvedSrc = cachedStaticUrl;
    } else if (cachedGifBlob) {
      resolvedSrc = URL.createObjectURL(cachedGifBlob);
      ephemeralBlobUrl = true;
    }

    if (pendingLayerRef.current?.ephemeralBlobUrl) {
      URL.revokeObjectURL(pendingLayerRef.current.resolvedSrc);
    }

    const nextLayer: StageLayer = {
      key: stageKey,
      rawSrc: stageSrc,
      resolvedSrc,
      alt: stageAlt,
      ephemeralBlobUrl,
      isSleepySplit: useSleepySplitStage,
      isRestFrame: showRestFrame,
      isFallbackSvg: useFallbackSvg,
      stateAtCapture: kanshanState,
    };

    latestPendingKeyRef.current = stageKey;
    setPendingLayer(nextLayer);
  }, [
    stageSrc,
    stageKey,
    stageAlt,
    useSleepySplitStage,
    showRestFrame,
    useFallbackSvg,
    kanshanState,
  ]);

  function triggerLayerFallback(target: StageLayer) {
    if (target.isSleepySplit) {
      setSleepyAssetFailed(true);
    } else if (target.isRestFrame) {
      setRestFrameFailed(true);
    } else if (!target.isFallbackSvg) {
      setGifFailed((prev) => ({ ...prev, [target.stateAtCapture]: true }));
    }
  }

  function commitPendingLayer(target: StageLayer) {
    if (latestPendingKeyRef.current !== target.key) {
      if (target.ephemeralBlobUrl) {
        URL.revokeObjectURL(target.resolvedSrc);
      }
      return;
    }
    latestPendingKeyRef.current = null;
    const prev = displayedLayerRef.current;
    setDisplayedLayer(target);
    setPendingLayer(null);
    if (prev.ephemeralBlobUrl && prev.resolvedSrc !== target.resolvedSrc) {
      window.requestAnimationFrame(() => {
        URL.revokeObjectURL(prev.resolvedSrc);
      });
    }
  }

  function handlePendingLayerError(target: StageLayer) {
    if (target.ephemeralBlobUrl) {
      URL.revokeObjectURL(target.resolvedSrc);
    }
    if (latestPendingKeyRef.current === target.key) {
      latestPendingKeyRef.current = null;
      setPendingLayer(null);
    }
    triggerLayerFallback(target);
  }

  return (
    <aside className="kanshan-scroll flex flex-col gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-0.5">
      {/* Top Full-Width KanShan Animated Stage + Speech Bubble + Memory Chip */}
      <div className="shrink-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">看山同频舱</span>
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white transition-colors"
              style={{ backgroundColor: asset.accentColor }}
            >
              {stageBadgeText}
            </span>
          </div>

          <button
            type="button"
            onClick={kanshanState === 'SLEEPY' ? onWakeFromSleepy : onTriggerSleepyPreview}
            title="快捷键 Alt+S 让看山打个盹（持续 1~3 分钟）"
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-500 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-violet-400/50 dark:hover:bg-violet-950/60 dark:hover:text-violet-300"
          >
            <Moon className="h-3 w-3" />
            {kanshanState === 'SLEEPY' ? '唤醒看山' : 'Alt+S 瞌睡'}
          </button>
        </div>

        {/* Full-Width Square Stage Filling Right Sidebar (double-buffered for zero flicker) */}
        <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden border-y border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div
            className={`pointer-events-none absolute inset-4 rounded-full bg-gradient-to-b ${asset.glowClass} blur-xl`}
          />
          {/* Native <img> prevents Next.js image compression from stripping GIF frames */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={displayedLayer.key}
            src={displayedLayer.resolvedSrc}
            alt={displayedLayer.alt}
            decoding="sync"
            onError={() => triggerLayerFallback(displayedLayer)}
            className="relative z-10 h-full w-full object-contain select-none"
          />
          {pendingLayer && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={pendingLayer.key}
              src={pendingLayer.resolvedSrc}
              alt=""
              aria-hidden="true"
              decoding="sync"
              onLoad={(e) => {
                const img = e.currentTarget;
                const finish = () => commitPendingLayer(pendingLayer);
                if (typeof img.decode === 'function') {
                  img.decode().then(finish, finish);
                } else {
                  finish();
                }
              }}
              onError={() => handlePendingLayerError(pendingLayer)}
              className="pointer-events-none absolute inset-0 z-0 h-full w-full object-contain opacity-0 select-none"
            />
          )}
        </div>

        <div className="space-y-2.5 p-4 pt-3">
          {/* Speech Bubble */}
          <div className="rounded-xl border border-blue-100 bg-[#EBF3FF]/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-slate-200">
            {bubbleText}
          </div>

          {/* Long-Term Reading Memory Pill */}
          <div>
            <button
              type="button"
              onClick={() => setIsMemoryExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-[11px] text-slate-600 transition hover:border-[#0066FF]/30 hover:bg-[#EBF3FF]/40 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-sky-500/40 dark:hover:bg-sky-950/40"
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                <BookOpenCheck className="h-3.5 w-3.5 text-[#0066FF] dark:text-sky-400" />
                <span>
                  已记住 {readingMemories.length} 篇浏览文章
                </span>
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] text-slate-400 dark:bg-slate-900 dark:text-slate-400">
                  {isMemoryPersistent ? '账号持久化' : '本次会话记忆'}
                </span>
              </span>
              {isMemoryExpanded ? (
                <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>

            {isMemoryExpanded && (
              <div className="mt-1.5 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/50 p-2 dark:border-slate-800 dark:bg-slate-800/50">
                {readingMemories.length === 0 ? (
                  <p className="py-1 text-center text-[11px] text-slate-400 dark:text-slate-500">
                    浏览过的文章会自动记录在这里，方便看山在聊天时帮你回顾。
                  </p>
                ) : (
                  readingMemories.slice(0, 8).map((mem) => (
                    <div
                      key={mem.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] shadow-2xs dark:bg-slate-900"
                    >
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                        《{mem.article_title}》
                      </span>
                      <span className="shrink-0 text-[10px] text-slate-400">
                        {mem.view_count} 次
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Companion Drawer with Chat & Resonance Tabs */}
      <div className="flex min-h-[380px] shrink-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:min-h-[400px]">
        {/* Tab Bar (or standalone chat header when resonance panel is hidden for non-Zhihu self-imports) */}
        {showResonancePanel ? (
          <div className="grid grid-cols-2 border-b border-slate-100 bg-slate-50/60 p-1.5 dark:border-slate-800 dark:bg-slate-950/60">
            <button
              type="button"
              onClick={() => onChangeDrawerTab('chat')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                activeDrawerTab === 'chat'
                  ? 'bg-white text-[#0066FF] shadow-xs dark:bg-slate-800 dark:text-sky-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <MessageCircleHeart className="h-3.5 w-3.5" />
              和看山聊聊
            </button>
            <button
              type="button"
              onClick={() => onChangeDrawerTab('resonance')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                activeDrawerTab === 'resonance'
                  ? 'bg-white text-[#0066FF] shadow-xs dark:bg-slate-800 dark:text-sky-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              同频胶囊 & 观点
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-1.5 border-b border-slate-100 bg-slate-50/60 py-2.5 text-xs font-semibold text-[#0066FF] dark:border-slate-800 dark:bg-slate-950/60 dark:text-sky-400">
            <MessageCircleHeart className="h-3.5 w-3.5" />
            和看山聊聊
          </div>
        )}

        {!showResonancePanel || activeDrawerTab === 'chat' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Chat Message Stream */}
            <div className="kanshan-scroll flex-1 space-y-3 overflow-y-auto p-4">
              {chatMessages.length === 0 ? (
                <div className="rounded-xl border border-blue-100/80 bg-[#EBF3FF]/45 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-slate-200">
                  <div className="mb-1 flex items-center gap-1.5 font-bold text-[#0066FF] dark:text-sky-400">
                    <span>刘看山 · 官方伴读伙伴</span>
                    {agnesModel && (
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0066FF] dark:bg-slate-800 dark:text-sky-300">
                        {agnesModel}
                      </span>
                    )}
                  </div>
                  <p>
                    你好呀！我是刘看山，我会一直记住你在这个账号下读过的每一篇文章。无论是聊聊文章里的困惑、拆解观点，还是日常摸鱼吐槽，都可以直接发消息给我～
                  </p>
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const rawState = String(msg.kanshan_state || 'IDLE').toUpperCase() as KanshanState;
                  const msgState: KanshanState = VALID_KANSHAN_STATES.includes(rawState)
                    ? rawState
                    : 'IDLE';
                  const stateSpec = KANSHAN_ASSETS[msgState];

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      {!isUser && (
                        <div className="mb-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">刘看山</span>
                          <span
                            className="rounded-full px-1.5 py-0.2 text-[9px] font-semibold text-white"
                            style={{ backgroundColor: stateSpec.accentColor }}
                          >
                            {stateSpec.badgeText}
                          </span>
                        </div>
                      )}
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                          isUser
                            ? 'rounded-tr-sm bg-[#0066FF] text-white'
                            : 'rounded-tl-sm border border-slate-200/80 bg-slate-50 text-slate-800 dark:border-slate-700/80 dark:bg-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  );
                })
              )}

              {isChatting && (
                <div className="flex items-start">
                  <div className="rounded-2xl rounded-tl-sm border border-blue-100 bg-[#EBF3FF]/50 px-3.5 py-2 text-xs text-[#0066FF] dark:border-sky-800/50 dark:bg-sky-950/50 dark:text-sky-300">
                    看山正在翻小本本思考回复…
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Quick Starter Chips + Chat Input */}
            <div className="border-t border-slate-100 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              {isSleepy && (
                <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50/80 px-3 py-2 text-[11px] text-violet-900 dark:border-violet-700/60 dark:bg-violet-950/50 dark:text-violet-200">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Moon className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                    看山正在小憩打盹，暂时无法接收消息
                  </span>
                  <button
                    type="button"
                    onClick={onWakeFromSleepy}
                    className="shrink-0 rounded-full bg-violet-600 px-2.5 py-0.5 text-[10px] font-semibold text-white transition hover:bg-violet-700"
                  >
                    唤醒看山
                  </button>
                </div>
              )}

              <div className="mb-2 flex flex-wrap gap-1.5">
                {QUICK_CHAT_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isChatting || isSleepy}
                    onClick={() => void submitChatText(chip)}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-[#0066FF]/40 hover:bg-[#EBF3FF]/50 hover:text-[#0066FF] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-500/50 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <form onSubmit={handleChatFormSubmit} className="space-y-1.5">
                <div className="flex items-end gap-2">
                  <textarea
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    disabled={isChatting || isSleepy}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void submitChatText(chatInput);
                      }
                    }}
                    rows={2}
                    maxLength={420}
                    placeholder={
                      isSleepy
                        ? '看山正在小憩打盹，先点击「唤醒看山」再聊天哦…'
                        : '和看山聊聊天，或问我「之前看过哪些文章」…（Enter 发送）'
                    }
                    className="min-h-[44px] flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none focus:ring-2 focus:ring-[#0066FF]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-900 dark:disabled:text-slate-500"
                  />
                  <button
                    type="submit"
                    disabled={isChatting || isSleepy || chatCharCount === 0}
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-[#0066FF] px-3.5 text-xs font-semibold text-white transition hover:bg-[#005CE6] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    发送
                  </button>
                </div>

                <div className="flex items-center justify-between text-[10px]">
                  <span className={chatError ? 'font-medium text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}>
                    {chatError || 'Enter 发送 · Shift+Enter 换行'}
                  </span>
                  <span
                    className={
                      chatCharCount > 400 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'
                    }
                  >
                    {chatCharCount} / 400
                  </span>
                </div>
              </form>
            </div>
          </div>
        ) : (
          <div className="kanshan-scroll flex-1 space-y-4 overflow-y-auto p-5">
            {!activeParagraph ? (
              <div className="py-8 text-center">
                <Sparkles className="mx-auto mb-2 h-8 w-8 text-[#0066FF]/40 dark:text-sky-400/50" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">尚未选中段落</p>
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  点击左侧任意段落旁的「共鸣 / 疑惑 / 杠一下」，即可打捞跨时空知友批注与站内高赞观点。
                </p>
              </div>
            ) : (
              <>
                {/* Active Paragraph AI Summary */}
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/60">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span>第 {activeParagraph.seq_index + 1} 段 · AI 凝练总结</span>
                      {paragraphSummarySource === 'agnes' && (
                        <span className="rounded-full bg-[#EBF3FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#0066FF] dark:bg-[#0066FF]/20 dark:text-sky-300">
                          Agnes 3.0 Flash
                        </span>
                      )}
                    </span>
                    <span>{visibleCapsules.length} 只时间胶囊</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {paragraphSummary || '正在为你凝练本段核心观点…'}
                  </p>
                </div>

                {/* Upper Drawer: Time Capsules */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      打开知友的时间胶囊
                    </h3>
                    {isQuerying && (
                      <span className="text-[11px] font-medium text-[#0066FF] dark:text-sky-400">打捞中…</span>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {visibleCapsules.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
                        这一段还没有时间胶囊，成为第一位封存思考的人吧！
                      </p>
                    ) : (
                      visibleCapsules.map((cap) => {
                        const meta = SIGNAL_META[cap.signal_type] || SIGNAL_META.resonance;
                        const Icon = meta.Icon;
                        return (
                          <div
                            key={cap.id}
                            className="animate-fade-slide-up rounded-xl border border-slate-200/70 bg-slate-50/50 p-3 transition hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-slate-700 dark:hover:bg-slate-800"
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {cap.is_verified_zhihu === 1 && (
                                  <BadgeCheck className="h-3.5 w-3.5 text-[#0066FF] dark:text-sky-400" />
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
                            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{cap.content}</p>
                            <div className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500">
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
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">留下我的时间胶囊</span>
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
                      className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none focus:ring-2 focus:ring-[#0066FF]/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />

                    {submitError && (
                      <p className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">{submitError}</p>
                    )}

                    <div className="mt-2 flex items-center justify-between">
                      <span
                        className={`text-[11px] ${
                          charCount > 140 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'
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
                <section className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <MessageSquareQuote className="h-3.5 w-3.5 text-[#0066FF] dark:text-sky-400" />
                      站内高赞观点
                    </h3>
                    {viewpoint && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          viewpoint.mode === 'offline_demo'
                            ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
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
                          ? 'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-200'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300'
                      }`}
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>
                        {viewpoint.api_error || viewpoint.quota_warning || viewpoint.api_notice}
                      </span>
                    </div>
                  )}

                  {viewpoint && (
                    <div className="grid grid-cols-1 gap-2.5">
                      <div className="rounded-xl border border-blue-200/70 bg-[#EBF3FF]/45 p-3 dark:border-sky-800/50 dark:bg-sky-950/35">
                        <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#0066FF] dark:text-sky-400">
                          <span>知乎高赞观点 #1</span>
                          {articleSourceUrl && (
                            <a
                              href={articleSourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 font-normal text-slate-400 hover:text-[#0066FF] dark:hover:text-sky-400"
                            >
                              原帖出处
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                          “{viewpoint.support_quote}”
                        </p>
                        <div className="mt-1.5 text-right text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          —— {viewpoint.support_author}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700/80 dark:bg-slate-800/60">
                        <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          <span>知乎高赞观点 #2</span>
                          {articleSourceUrl && (
                            <a
                              href={articleSourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 font-normal text-slate-400 hover:text-[#0066FF] dark:hover:text-sky-400"
                            >
                              原帖出处
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                          “{viewpoint.counter_quote}”
                        </p>
                        <div className="mt-1.5 text-right text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          —— {viewpoint.counter_author}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Manual Tier 3 Zhihu Zhida Trigger */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      今日直答额度：{viewpoint?.zhida_used_today ?? 0} /{' '}
                      {viewpoint?.zhida_daily_limit ?? 80}
                      {demoMode ? '（离线演示）' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={onDeepZhida}
                      disabled={isQuerying}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#0066FF]/30 bg-[#EBF3FF]/60 px-2.5 py-1.5 text-[11px] font-semibold text-[#0066FF] transition hover:bg-[#0066FF] hover:text-white disabled:opacity-50 dark:border-sky-500/40 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-[#0066FF] dark:hover:text-white"
                    >
                      <Zap className="h-3 w-3" />
                      深度全网思辨提炼
                    </button>
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
