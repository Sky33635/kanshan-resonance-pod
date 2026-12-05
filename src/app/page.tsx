'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  BookMarked,
  LogIn,
  Moon,
  PlusCircle,
  Radio,
  Sparkles,
  Sun,
} from 'lucide-react';
import ArticleImportModal from '@/components/ArticleImportModal';
import ArticleReader, { ArticleHeader } from '@/components/ArticleReader';
import KanshanPod from '@/components/KanshanPod';
import ResonanceShareModal from '@/components/ResonanceShareModal';
import ZhihuAuthPromptModal from '@/components/ZhihuAuthPromptModal';
import type {
  ArticleRecord,
  KanshanChatMessageRecord,
  ParagraphRecord,
  ReadingMemoryRecord,
  SignalType,
  TimeCapsuleRecord,
} from '@/lib/db';
import {
  FSM_TIMINGS,
  getGreetingBubble,
  getRandomSleepyDurationMs,
  getResonanceResultBubble,
  getSignalReceivedBubble,
  KANSHAN_ASSETS,
  VALID_KANSHAN_STATES,
  type KanshanState,
} from '@/lib/fsm';
import type { ResolvedViewpointResponse, ZhihuRuntimeStatus } from '@/lib/zhihu';
import { isZhihuInternalUrl } from '@/lib/text';

interface AuthStatus {
  authenticated: boolean;
  user: { uid?: string; name: string; badge: string; isDemo?: boolean } | null;
  oauthConfigured: boolean;
}

const USER_SIGNALS_STORAGE_KEY = 'kanshan_user_signals_v1';
const FOLLOWED_AUTHORS_STORAGE_KEY = 'kanshan_followed_authors_v1';
const PENDING_FOLLOW_SESSION_KEY = 'kanshan_pending_follow_author_v1';
const THEME_STORAGE_KEY = 'kanshan_theme_v1';

function createEphemeralSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function getArticleAuthorKey(article: ArticleRecord | null): string | null {
  if (!article) return null;
  if (article.author_name && article.author_name !== '知乎答主') {
    return `author:${article.author_name}`;
  }
  return `article_author:${article.id}`;
}

export default function HomePage() {
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [currentArticle, setCurrentArticle] = useState<ArticleRecord | null>(null);
  const [paragraphs, setParagraphs] = useState<ParagraphRecord[]>([]);
  const [activeParagraph, setActiveParagraph] = useState<ParagraphRecord | null>(null);
  const [userSignals, setUserSignals] = useState<Record<string, SignalType[]>>({});
  const [paragraphSummary, setParagraphSummary] = useState<string | null>(null);
  const [paragraphSummarySource, setParagraphSummarySource] = useState<'agnes' | 'local' | null>(null);
  const [capsules, setCapsules] = useState<TimeCapsuleRecord[]>([]);
  const [viewpoint, setViewpoint] = useState<ResolvedViewpointResponse | null>(null);
  const [isQuerying, setIsQuerying] = useState(false);

  const [kanshanState, setKanshanState] = useState<KanshanState>('GREETING');
  const [bubbleText, setBubbleText] = useState<string>(KANSHAN_ASSETS.GREETING.defaultBubble);
  const [demoMode, setDemoMode] = useState<boolean>(true);
  const [runtimeStatus, setRuntimeStatus] = useState<ZhihuRuntimeStatus | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [followedAuthorsByUser, setFollowedAuthorsByUser] = useState<Record<string, string[]>>({});

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalAuthorName, setAuthModalAuthorName] = useState<string | null>(null);
  const [pendingFollowAuthorKey, setPendingFollowAuthorKey] = useState<string | null>(null);
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [authModalError, setAuthModalError] = useState<string | null>(null);
  const [ephemeralSessionId, setEphemeralSessionId] = useState<string>('');
  const [readingMemories, setReadingMemories] = useState<ReadingMemoryRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<KanshanChatMessageRecord[]>([]);
  const [isChatting, setIsChatting] = useState(false);
  const [activeDrawerTab, setActiveDrawerTab] = useState<'chat' | 'resonance'>('chat');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const fsmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepyWakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const kanshanStateRef = useRef<KanshanState>(kanshanState);
  const ephemeralSessionIdRef = useRef<string>('');
  const articlesRef = useRef<ArticleRecord[]>(articles);
  const readingMemoriesRef = useRef<ReadingMemoryRecord[]>(readingMemories);
  const chatMessagesRef = useRef<KanshanChatMessageRecord[]>(chatMessages);

  useEffect(() => {
    kanshanStateRef.current = kanshanState;
  }, [kanshanState]);

  useEffect(() => {
    articlesRef.current = articles;
  }, [articles]);

  useEffect(() => {
    readingMemoriesRef.current = readingMemories;
  }, [readingMemories]);

  useEffect(() => {
    chatMessagesRef.current = chatMessages;
  }, [chatMessages]);

  const getOrCreateSessionId = useCallback(() => {
    if (!ephemeralSessionIdRef.current) {
      const id = createEphemeralSessionId();
      ephemeralSessionIdRef.current = id;
      setEphemeralSessionId(id);
    }
    return ephemeralSessionIdRef.current;
  }, []);

  // Load persisted per-user signal toggles and followed authors from localStorage
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(USER_SIGNALS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, SignalType[]>;
        if (parsed && typeof parsed === 'object') {
          setUserSignals(parsed);
        }
      }
      const savedFollows = window.localStorage.getItem(FOLLOWED_AUTHORS_STORAGE_KEY);
      if (savedFollows) {
        const parsedFollows = JSON.parse(savedFollows) as Record<string, string[]>;
        if (parsedFollows && typeof parsedFollows === 'object') {
          setFollowedAuthorsByUser(parsedFollows);
        }
      }
      setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: 'light' | 'dark' = prev === 'dark' ? 'light' : 'dark';
      const isDark = next === 'dark';
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.style.colorScheme = next;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const persistUserSignals = useCallback((next: Record<string, SignalType[]>) => {
    try {
      window.localStorage.setItem(USER_SIGNALS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistFollowedAuthors = useCallback((next: Record<string, string[]>) => {
    try {
      window.localStorage.setItem(FOLLOWED_AUTHORS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const addFollowedAuthor = useCallback(
    (userName: string, authorKey: string) => {
      setFollowedAuthorsByUser((prev) => {
        const existing = prev[userName] ?? [];
        if (existing.includes(authorKey)) return prev;
        const next = { ...prev, [userName]: [...existing, authorKey] };
        persistFollowedAuthors(next);
        return next;
      });
    },
    [persistFollowedAuthors]
  );

  const toggleFollowedAuthor = useCallback(
    (userName: string, authorKey: string) => {
      setFollowedAuthorsByUser((prev) => {
        const existing = prev[userName] ?? [];
        const updated = existing.includes(authorKey)
          ? existing.filter((item) => item !== authorKey)
          : [...existing, authorKey];
        const next = { ...prev, [userName]: updated };
        persistFollowedAuthors(next);
        return next;
      });
    },
    [persistFollowedAuthors]
  );

  const clearFsmTimer = useCallback(() => {
    if (fsmTimerRef.current) {
      clearTimeout(fsmTimerRef.current);
      fsmTimerRef.current = null;
    }
  }, []);

  const clearSleepyWakeTimer = useCallback(() => {
    if (sleepyWakeTimerRef.current) {
      clearTimeout(sleepyWakeTimerRef.current);
      sleepyWakeTimerRef.current = null;
    }
  }, []);

  const enterSleepyMode = useCallback(() => {
    clearFsmTimer();
    clearSleepyWakeTimer();
    if (sleepyTimerRef.current) {
      clearTimeout(sleepyTimerRef.current);
      sleepyTimerRef.current = null;
    }
    const durationMs = getRandomSleepyDurationMs();
    kanshanStateRef.current = 'SLEEPY';
    setKanshanState('SLEEPY');
    setBubbleText(KANSHAN_ASSETS.SLEEPY.defaultBubble);
    sleepyWakeTimerRef.current = setTimeout(() => {
      if (kanshanStateRef.current === 'SLEEPY') {
        kanshanStateRef.current = 'IDLE';
        setKanshanState('IDLE');
        setBubbleText(KANSHAN_ASSETS.IDLE.defaultBubble);
        if (sleepyTimerRef.current) clearTimeout(sleepyTimerRef.current);
        sleepyTimerRef.current = setTimeout(() => {
          if (kanshanStateRef.current === 'IDLE') {
            enterSleepyMode();
          }
        }, FSM_TIMINGS.SLEEPY_IDLE_MS);
      }
    }, durationMs);
  }, [clearFsmTimer, clearSleepyWakeTimer]);

  const resetSleepyTimer = useCallback(() => {
    if (kanshanStateRef.current === 'SLEEPY') return;
    if (sleepyTimerRef.current) {
      clearTimeout(sleepyTimerRef.current);
    }
    sleepyTimerRef.current = setTimeout(() => {
      if (kanshanStateRef.current === 'IDLE') {
        enterSleepyMode();
      }
    }, FSM_TIMINGS.SLEEPY_IDLE_MS);
  }, [enterSleepyMode]);

  const wakeFromSleepy = useCallback(() => {
    clearSleepyWakeTimer();
    if (kanshanStateRef.current === 'SLEEPY') {
      kanshanStateRef.current = 'IDLE';
      setKanshanState('IDLE');
      setBubbleText(KANSHAN_ASSETS.IDLE.defaultBubble);
    }
    resetSleepyTimer();
  }, [clearSleepyWakeTimer, resetSleepyTimer]);

  const triggerGreeting = useCallback(
    (readersCount: number) => {
      clearFsmTimer();
      clearSleepyWakeTimer();
      setKanshanState('GREETING');
      setBubbleText(getGreetingBubble(readersCount));
      fsmTimerRef.current = setTimeout(() => {
        setKanshanState('IDLE');
        setBubbleText(KANSHAN_ASSETS.IDLE.defaultBubble);
      }, FSM_TIMINGS.GREETING_MS);
    },
    [clearFsmTimer, clearSleepyWakeTimer]
  );

  // Inactivity timer + Alt+S (stays asleep 1-3 min; passive mousemove/scroll does NOT wake)
  useEffect(() => {
    resetSleepyTimer();

    const handlePassiveActivity = () => {
      if (kanshanStateRef.current !== 'SLEEPY') {
        resetSleepyTimer();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        enterSleepyMode();
      }
    };

    window.addEventListener('mousemove', handlePassiveActivity, { passive: true });
    window.addEventListener('scroll', handlePassiveActivity, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (sleepyTimerRef.current) clearTimeout(sleepyTimerRef.current);
      clearSleepyWakeTimer();
      window.removeEventListener('mousemove', handlePassiveActivity);
      window.removeEventListener('scroll', handlePassiveActivity);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [clearSleepyWakeTimer, enterSleepyMode, resetSleepyTimer]);

  const recordReadingMemory = useCallback(
    async (params: {
      articleId: string;
      articleTitle: string;
      authorName?: string;
      summaryNote?: string;
      incrementView?: boolean;
      overrideSessionId?: string;
    }) => {
      const sid = params.overrideSessionId ?? getOrCreateSessionId();
      try {
        const res = await fetch('/api/memory/reading', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            articleId: params.articleId,
            articleTitle: params.articleTitle,
            authorName: params.authorName,
            summaryNote: params.summaryNote,
            incrementView: params.incrementView,
            sessionId: sid,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { memories?: ReadingMemoryRecord[] };
        if (data.memories) {
          setReadingMemories(data.memories);
        }
      } catch {
        // ignore transient memory sync failures
      }
    },
    [getOrCreateSessionId]
  );

  const refreshCompanionState = useCallback(
    async (overrideSessionId?: string) => {
      const sid = overrideSessionId ?? getOrCreateSessionId();
      try {
        const res = await fetch(
          `/api/chat?sessionId=${encodeURIComponent(sid)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          messages?: KanshanChatMessageRecord[];
          memories?: ReadingMemoryRecord[];
        };
        if (data.messages) setChatMessages(data.messages);
        if (data.memories) setReadingMemories(data.memories);
      } catch {
        // ignore transient refresh failures
      }
    },
    [getOrCreateSessionId]
  );

  const loadArticleById = useCallback(
    async (articleId: string) => {
      const sid = getOrCreateSessionId();
      const res = await fetch(
        `/api/article/parse?id=${encodeURIComponent(articleId)}&sessionId=${encodeURIComponent(sid)}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        article: ArticleRecord;
        paragraphs: ParagraphRecord[];
      };
      setCurrentArticle(data.article);
      setParagraphs(data.paragraphs);
      setActiveParagraph(null);
      setParagraphSummary(null);
      setParagraphSummarySource(null);
      setCapsules([]);
      setViewpoint(null);
      if (data.article.is_prewarmed === 0 && !isZhihuInternalUrl(data.article.source_url)) {
        setActiveDrawerTab('chat');
      }
      triggerGreeting(data.article.active_readers_count);
      void recordReadingMemory({
        articleId: data.article.id,
        articleTitle: data.article.title,
        authorName: data.article.author_name,
        incrementView: true,
        overrideSessionId: sid,
      });
    },
    [getOrCreateSessionId, recordReadingMemory, triggerGreeting]
  );

  // Purge temporary demo/guest uploaded articles, reading memory & chat when leaving or closing the site
  useEffect(() => {
    getOrCreateSessionId();
    const handlePageHide = () => {
      const sid = ephemeralSessionIdRef.current;
      if (!sid) return;
      const hasEphemeral =
        articlesRef.current.some((art) => art.is_ephemeral === 1) ||
        readingMemoriesRef.current.some((mem) => mem.is_ephemeral === 1) ||
        chatMessagesRef.current.some((msg) => msg.is_ephemeral === 1);
      if (hasEphemeral) {
        navigator.sendBeacon(
          `/api/article/parse?action=clear_ephemeral&sessionId=${encodeURIComponent(sid)}`
        );
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [getOrCreateSessionId]);

  // Initial load: articles + auth status + companion memory/chat
  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      const sid = getOrCreateSessionId();
      const [artRes, authRes, chatRes] = await Promise.all([
        fetch(`/api/article/parse?sessionId=${encodeURIComponent(sid)}`),
        fetch('/api/auth/zhihu?action=status'),
        fetch(`/api/chat?sessionId=${encodeURIComponent(sid)}`),
      ]);

      if (!mounted) return;

      if (chatRes.ok) {
        const chatData = (await chatRes.json()) as {
          messages?: KanshanChatMessageRecord[];
          memories?: ReadingMemoryRecord[];
        };
        if (chatData.messages) setChatMessages(chatData.messages);
        if (chatData.memories) setReadingMemories(chatData.memories);
      }

      if (artRes.ok) {
        const data = (await artRes.json()) as {
          articles: ArticleRecord[];
          runtimeStatus: ZhihuRuntimeStatus;
        };
        setArticles(data.articles);
        setRuntimeStatus(data.runtimeStatus);
        setDemoMode(data.runtimeStatus.defaultDemoFallback);
        if (data.articles.length > 0) {
          const requestedArticleId = new URLSearchParams(window.location.search)
            .get('article')
            ?.trim();
          const targetId =
            requestedArticleId &&
            data.articles.some((item) => item.id === requestedArticleId)
              ? requestedArticleId
              : data.articles[0].id;
          await loadArticleById(targetId);
        }
      }

      if (authRes.ok) {
        const authData = (await authRes.json()) as AuthStatus;
        setAuthStatus(authData);
        if (authData.authenticated && authData.user?.name) {
          try {
            const pendingKey = window.sessionStorage.getItem(PENDING_FOLLOW_SESSION_KEY);
            if (pendingKey) {
              addFollowedAuthor(authData.user.name, pendingKey);
              window.sessionStorage.removeItem(PENDING_FOLLOW_SESSION_KEY);
            }
          } catch {
            // ignore sessionStorage errors
          }
        }
      }
    }

    void bootstrap();
    return () => {
      mounted = false;
      clearFsmTimer();
      clearSleepyWakeTimer();
    };
  }, [addFollowedAuthor, clearFsmTimer, clearSleepyWakeTimer, getOrCreateSessionId, loadArticleById]);

  const queryParagraphResonance = useCallback(
    async (params: {
      paragraph: ParagraphRecord;
      signalType?: SignalType;
      signalDelta?: 1 | -1;
      forceDeepZhida?: boolean;
      bubbleOnStart?: string;
    }) => {
      const {
        paragraph,
        signalType,
        signalDelta,
        forceDeepZhida = false,
        bubbleOnStart,
      } = params;

      const allowResonancePanel =
        !currentArticle ||
        currentArticle.is_prewarmed === 1 ||
        isZhihuInternalUrl(currentArticle.source_url);

      clearFsmTimer();
      clearSleepyWakeTimer();
      kanshanStateRef.current = 'CONFUSED';
      resetSleepyTimer();
      setActiveParagraph(paragraph);
      if (allowResonancePanel) {
        setActiveDrawerTab('resonance');
      } else {
        setActiveDrawerTab('chat');
      }
      setParagraphSummary(null);
      setParagraphSummarySource(null);
      setIsQuerying(true);

      // State 3: CONFUSED (0.8s) -> TYPING -> IDLE
      setKanshanState('CONFUSED');
      setBubbleText(
        bubbleOnStart ??
          (signalDelta === -1
            ? '好哒，已帮你收回刚才的那枚信号灯，看看大家的讨论吧～'
            : getSignalReceivedBubble(signalType ?? 'resonance'))
      );

      const fetchPromise = fetch('/api/resonance/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paragraphId: paragraph.id,
          signalType,
          signalDelta,
          forceDeepZhida,
          demoMode,
        }),
      }).then(async (r) => {
        if (!r.ok) throw new Error('QUERY_FAILED');
        return (await r.json()) as {
          paragraph: ParagraphRecord;
          paragraphSummary?: string;
          paragraphSummarySource?: 'agnes' | 'local';
          capsules: TimeCapsuleRecord[];
          viewpoint: ResolvedViewpointResponse;
        };
      });

      fsmTimerRef.current = setTimeout(async () => {
        kanshanStateRef.current = 'TYPING';
        setKanshanState('TYPING');
        setBubbleText(KANSHAN_ASSETS.TYPING.defaultBubble);
        try {
          const result = await fetchPromise;
          setParagraphs((prev) =>
            prev.map((p) => (p.id === result.paragraph.id ? result.paragraph : p))
          );
          setActiveParagraph(result.paragraph);
          setParagraphSummary(result.paragraphSummary ?? null);
          setParagraphSummarySource(result.paragraphSummarySource ?? null);
          setCapsules(allowResonancePanel ? result.capsules : []);
          setViewpoint(allowResonancePanel ? result.viewpoint : null);
          kanshanStateRef.current = 'IDLE';
          setKanshanState('IDLE');
          setBubbleText(
            allowResonancePanel
              ? getResonanceResultBubble(result.capsules.length)
              : '已为你标记这一段，想聊聊这段想法随时在下面发消息给我～'
          );
          if (result.paragraphSummary && currentArticle) {
            void recordReadingMemory({
              articleId: currentArticle.id,
              articleTitle: currentArticle.title,
              authorName: currentArticle.author_name,
              summaryNote: result.paragraphSummary,
              incrementView: false,
            });
          }
        } catch {
          kanshanStateRef.current = 'IDLE';
          setKanshanState('IDLE');
          setBubbleText('信号打捞遇到了一点小波动，再点一次试试看～');
        } finally {
          setIsQuerying(false);
        }
      }, FSM_TIMINGS.CONFUSED_MS);
    },
    [clearFsmTimer, clearSleepyWakeTimer, currentArticle, demoMode, recordReadingMemory, resetSleepyTimer]
  );

  function handleSelectParagraph(paragraph: ParagraphRecord) {
    void queryParagraphResonance({
      paragraph,
      bubbleOnStart: '正在为你打开这一段的时间胶囊与站内高赞观点…',
    });
  }

  function handleToggleSignal(paragraph: ParagraphRecord, signalType: SignalType) {
    const existing = userSignals[paragraph.id] ?? [];
    const alreadyLit = existing.includes(signalType);
    const delta: 1 | -1 = alreadyLit ? -1 : 1;

    const updatedSignalsForPara = alreadyLit
      ? existing.filter((s) => s !== signalType)
      : [...existing, signalType];

    const nextMap = { ...userSignals };
    if (updatedSignalsForPara.length === 0) {
      delete nextMap[paragraph.id];
    } else {
      nextMap[paragraph.id] = updatedSignalsForPara;
    }
    setUserSignals(nextMap);
    persistUserSignals(nextMap);

    void queryParagraphResonance({
      paragraph,
      signalType,
      signalDelta: delta,
    });
  }

  async function handleCreateCapsule(
    signalType: SignalType,
    content: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!activeParagraph) return { ok: false, error: '请先选择一个段落' };

    const res = await fetch('/api/capsule/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paragraphId: activeParagraph.id,
        signalType,
        content,
      }),
    });

    const data = (await res.json()) as {
      capsules?: TimeCapsuleRecord[];
      paragraph?: ParagraphRecord;
      error?: string;
    };

    if (!res.ok || !data.capsules || !data.paragraph) {
      return { ok: false, error: data.error || '封存失败' };
    }

    setCapsules(data.capsules);
    setActiveParagraph(data.paragraph);
    setParagraphs((prev) =>
      prev.map((p) => (p.id === data.paragraph!.id ? data.paragraph! : p))
    );

    // State 4: DRIBBLING (3s) -> IDLE
    clearFsmTimer();
    clearSleepyWakeTimer();
    resetSleepyTimer();
    setKanshanState('DRIBBLING');
    setBubbleText(KANSHAN_ASSETS.DRIBBLING.defaultBubble);
    fsmTimerRef.current = setTimeout(() => {
      setKanshanState('IDLE');
      setBubbleText(KANSHAN_ASSETS.IDLE.defaultBubble);
    }, FSM_TIMINGS.DRIBBLING_MS);

    return { ok: true };
  }

  const currentAuthorKey = getArticleAuthorKey(currentArticle);
  const isFollowingAuthor = Boolean(
    authStatus?.authenticated &&
      authStatus.user?.name &&
      currentAuthorKey &&
      (followedAuthorsByUser[authStatus.user.name] ?? []).includes(currentAuthorKey)
  );

  function handleToggleFollowAuthor() {
    if (!currentArticle || !currentAuthorKey) return;
    if (!authStatus?.authenticated || !authStatus.user?.name) {
      setPendingFollowAuthorKey(currentAuthorKey);
      setAuthModalAuthorName(currentArticle.author_name);
      setAuthModalError(null);
      setIsAuthModalOpen(true);
      return;
    }
    toggleFollowedAuthor(authStatus.user.name, currentAuthorKey);
  }

  const refreshVisibleArticles = useCallback(
    async (overrideSessionId?: string) => {
      const sid = overrideSessionId ?? getOrCreateSessionId();
      const res = await fetch(
        `/api/article/parse?sessionId=${encodeURIComponent(sid)}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as { articles: ArticleRecord[] };
      setArticles(data.articles);
      if (
        data.articles.length > 0 &&
        (!currentArticle || !data.articles.some((a) => a.id === currentArticle.id))
      ) {
        await loadArticleById(data.articles[0].id);
      }
    },
    [currentArticle, getOrCreateSessionId, loadArticleById]
  );

  async function handleSendChat(
    message: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (kanshanStateRef.current === 'SLEEPY') {
      return {
        ok: false,
        error: '看山正在小憩打盹中，请先点击「唤醒看山」再发消息哦～',
      };
    }
    const trimmed = message.trim();
    if (!trimmed) return { ok: false, error: '请先输入内容哦～' };

    const sid = getOrCreateSessionId();
    const optimisticUserMsg: KanshanChatMessageRecord = {
      id: -Date.now(),
      owner_key: '',
      role: 'user',
      content: trimmed,
      kanshan_state: 'TYPING',
      article_id: currentArticle?.id || '',
      is_ephemeral: 0,
      created_at: new Date().toISOString(),
    };

    setChatMessages((prev) => [...prev, optimisticUserMsg]);
    setIsChatting(true);

    clearFsmTimer();
    clearSleepyWakeTimer();
    resetSleepyTimer();
    kanshanStateRef.current = 'TYPING';
    setKanshanState('TYPING');
    setBubbleText('我先坐下来认真想想怎么回复你～');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          articleId: currentArticle?.id,
          articleTitle: currentArticle?.title,
          articleAuthor: currentArticle?.author_name,
          activeParagraphContent: activeParagraph?.content,
          sessionId: sid,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        state?: string;
        message?: KanshanChatMessageRecord;
        error?: string;
      };

      if (!res.ok || !data.reply || !data.message) {
        setChatMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
        kanshanStateRef.current = 'IDLE';
        setKanshanState('IDLE');
        setBubbleText(KANSHAN_ASSETS.IDLE.defaultBubble);
        return { ok: false, error: data.error || '发送失败，请稍后重试' };
      }

      const rawState = String(data.state || 'IDLE').toUpperCase() as KanshanState;
      const nextState: KanshanState = VALID_KANSHAN_STATES.includes(rawState)
        ? rawState
        : 'IDLE';

      setChatMessages((prev) => [...prev, data.message!]);
      kanshanStateRef.current = nextState;
      setKanshanState(nextState);

      const replyChars = Array.from(data.reply);
      setBubbleText(
        replyChars.length > 68
          ? `${replyChars.slice(0, 68).join('')}…`
          : data.reply
      );

      if (nextState !== 'IDLE' && nextState !== 'SLEEPY') {
        fsmTimerRef.current = setTimeout(() => {
          kanshanStateRef.current = 'IDLE';
          setKanshanState('IDLE');
          setBubbleText(KANSHAN_ASSETS.IDLE.defaultBubble);
        }, FSM_TIMINGS.CHAT_ACTION_MS);
      }

      return { ok: true };
    } catch {
      setChatMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      kanshanStateRef.current = 'IDLE';
      setKanshanState('IDLE');
      setBubbleText('网络有点小波动，过几秒再和我聊聊吧～');
      return { ok: false, error: '网络请求失败，请稍后重试' };
    } finally {
      setIsChatting(false);
    }
  }

  async function handleZhihuLoginClick() {
    setAuthNotice(null);
    if (authStatus?.authenticated) {
      await fetch('/api/auth/zhihu?action=logout');
      const oldSid = ephemeralSessionIdRef.current;
      if (oldSid) {
        await fetch(`/api/article/parse?sessionId=${encodeURIComponent(oldSid)}`, {
          method: 'DELETE',
        });
      }
      const nextSid = createEphemeralSessionId();
      ephemeralSessionIdRef.current = nextSid;
      setEphemeralSessionId(nextSid);
      setAuthStatus((prev) => (prev ? { ...prev, authenticated: false, user: null } : prev));
      setChatMessages([]);
      setReadingMemories([]);
      await Promise.all([
        refreshVisibleArticles(nextSid),
        refreshCompanionState(nextSid),
      ]);
      return;
    }

    setPendingFollowAuthorKey(null);
    setAuthModalAuthorName(null);
    setAuthModalError(null);
    setIsAuthModalOpen(true);
  }

  function handleOAuthAuthorize() {
    if (pendingFollowAuthorKey) {
      try {
        window.sessionStorage.setItem(PENDING_FOLLOW_SESSION_KEY, pendingFollowAuthorKey);
      } catch {
        // ignore sessionStorage errors
      }
    }
    window.location.href = '/api/auth/zhihu?action=login';
  }

  async function handleDemoAuthorize() {
    setIsAuthorizing(true);
    setAuthModalError(null);
    try {
      const res = await fetch('/api/auth/zhihu?action=demo_login');
      const data = (await res.json()) as AuthStatus & { error?: string };
      if (!res.ok || !data.authenticated || !data.user) {
        setAuthModalError(data.error || '演示授权失败，请稍后重试。');
        return;
      }
      setAuthStatus({
        authenticated: true,
        user: data.user,
        oauthConfigured: data.oauthConfigured,
      });
      if (pendingFollowAuthorKey && data.user.name) {
        addFollowedAuthor(data.user.name, pendingFollowAuthorKey);
      }
      setPendingFollowAuthorKey(null);
      setIsAuthModalOpen(false);
      await Promise.all([
        refreshVisibleArticles(),
        refreshCompanionState(),
      ]);
    } catch {
      setAuthModalError('网络请求失败，请确认服务正常运行。');
    } finally {
      setIsAuthorizing(false);
    }
  }

  const authMode: 'zhihu' | 'demo' | 'guest' = authStatus?.authenticated
    ? authStatus.user?.isDemo
      ? 'demo'
      : 'zhihu'
    : 'guest';
  const prewarmedArticles = useMemo(
    () => articles.filter((art) => art.is_prewarmed === 1),
    [articles]
  );
  const personalArticles = useMemo(
    () => articles.filter((art) => art.is_prewarmed === 0),
    [articles]
  );

  const showResonancePanel =
    !currentArticle ||
    currentArticle.is_prewarmed === 1 ||
    isZhihuInternalUrl(currentArticle.source_url);

  const litParagraphIds = useMemo(
    () =>
      paragraphs
        .filter((p) => (userSignals[p.id]?.length ?? 0) > 0)
        .map((p) => p.id),
    [paragraphs, userSignals]
  );

  const highlightedParagraphs = paragraphs.filter((p) =>
    litParagraphIds.includes(p.id)
  );

  return (
    <div className="min-h-screen bg-[#F6F8FA] transition-colors duration-200 dark:bg-[#0B1120]">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0066FF] text-white shadow-sm">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  看山同频舱
                </span>
                <span className="hidden rounded-full bg-[#EBF3FF] px-2 py-0.5 text-[11px] font-semibold text-[#0066FF] dark:bg-[#0066FF]/20 dark:text-sky-300 sm:inline">
                  知乎灵魂共振器
                </span>
                {demoMode && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    离线演示模式（Demo Fallback）
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Prewarmed / Parsed Article Switcher */}
            <div className="flex items-center gap-1.5">
              <BookMarked className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
              <select
                value={currentArticle?.id || ''}
                onChange={(e) => void loadArticleById(e.target.value)}
                className="max-w-[230px] truncate rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-2.5 pr-3 text-xs font-medium text-slate-700 focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:max-w-[300px]"
              >
                <optgroup label="精选长文">
                  {prewarmedArticles.map((art) => (
                    <option key={art.id} value={art.id}>
                      ★ {art.title}
                    </option>
                  ))}
                </optgroup>
                {personalArticles.length > 0 && (
                  <optgroup
                    label={
                      authMode === 'zhihu'
                        ? '我的私密导入'
                        : '本次临时导入（退出不保存）'
                    }
                  >
                    {personalArticles.map((art) => (
                      <option key={art.id} value={art.id}>
                        {art.title}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                getOrCreateSessionId();
                setIsImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#0066FF]/40 hover:text-[#0066FF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400/50 dark:hover:text-sky-300"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              解析新文章
            </button>

            <button
              type="button"
              onClick={() => void handleZhihuLoginClick()}
              title={
                authStatus?.authenticated
                  ? authStatus.user?.isDemo
                    ? '当前为评审测试账号，点击退出并清理本次临时数据'
                    : '点击退出登录'
                  : '支持评审测试账号一键登录与知乎 OAuth 授权'
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#0066FF]/40 hover:text-[#0066FF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400/50 dark:hover:text-sky-300"
            >
              {authStatus?.authenticated ? (
                <>
                  <BadgeCheck className="h-3.5 w-3.5 text-[#0066FF] dark:text-sky-400" />
                  {authStatus.user?.name}
                </>
              ) : (
                <>
                  <LogIn className="h-3.5 w-3.5" />
                  账号登录
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? '切换至浅色模式' : '切换至深色模式'}
              title={theme === 'dark' ? '切换至浅色模式' : '切换至深色模式'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#0066FF]/40 hover:text-[#0066FF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400/50 dark:hover:text-sky-300"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span>浅色</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-slate-500" />
                  <span>深色</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0066FF] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#005CE6]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              共振卡 ({litParagraphIds.length}/3)
            </button>
          </div>
        </div>

        {authNotice && (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/60 dark:text-amber-200">
            {authNotice}
          </div>
        )}
      </header>

      {/* Main Dual-Column Workspace */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {currentArticle && (
          <div className="lg:col-span-12">
            <ArticleHeader
              article={currentArticle}
              isFollowingAuthor={isFollowingAuthor}
              onToggleFollowAuthor={handleToggleFollowAuthor}
            />
          </div>
        )}

        <div className="lg:col-span-7 xl:col-span-8">
          <ArticleReader
            article={currentArticle}
            paragraphs={paragraphs}
            activeParagraphId={activeParagraph?.id ?? null}
            litParagraphIds={litParagraphIds}
            userSignals={userSignals}
            onSelectParagraph={handleSelectParagraph}
            onToggleSignal={handleToggleSignal}
            onOpenShareModal={() => setIsShareOpen(true)}
          />
        </div>

        <div className="lg:col-span-5 xl:col-span-4">
          <KanshanPod
            kanshanState={kanshanState}
            bubbleText={bubbleText}
            activeParagraph={activeParagraph}
            paragraphSummary={paragraphSummary}
            paragraphSummarySource={paragraphSummarySource}
            articleSourceUrl={currentArticle?.source_url}
            capsules={capsules}
            viewpoint={viewpoint}
            isQuerying={isQuerying}
            demoMode={demoMode}
            agnesModel={runtimeStatus?.agnesModel}
            readingMemories={readingMemories}
            chatMessages={chatMessages}
            isChatting={isChatting}
            activeDrawerTab={activeDrawerTab}
            showResonancePanel={showResonancePanel}
            isMemoryPersistent={authMode === 'zhihu'}
            onChangeDrawerTab={setActiveDrawerTab}
            onSendChat={handleSendChat}
            onTriggerSleepyPreview={enterSleepyMode}
            onWakeFromSleepy={wakeFromSleepy}
            onCreateCapsule={handleCreateCapsule}
            onDeepZhida={() => {
              if (activeParagraph) {
                void queryParagraphResonance({
                  paragraph: activeParagraph,
                  signalType: 'debate',
                  forceDeepZhida: true,
                });
              }
            }}
          />
        </div>
      </main>

      {/* Bottom-right Discreet Demo / Live Mode Switch */}
      <div className="fixed bottom-4 right-4 z-40">
        <button
          type="button"
          onClick={() => setDemoMode((prev) => !prev)}
          title="切换 Live API 与 Offline Demo 兜底模式"
          className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-md backdrop-blur-md transition ${
            demoMode
              ? 'border-amber-300 bg-amber-50/95 text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/90 dark:text-amber-200 dark:hover:bg-amber-900/90'
              : 'border-emerald-300 bg-emerald-50/95 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/90 dark:text-emerald-200 dark:hover:bg-emerald-900/90'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              demoMode ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
          />
          <span>{demoMode ? 'Offline Demo 模式' : 'Live API 模式'}</span>
          {!demoMode && !runtimeStatus?.zhihuApiKeyConfigured && (
            <span className="text-[10px] font-normal text-amber-700 dark:text-amber-300">(未配 Key 将降级)</span>
          )}
        </button>
      </div>

      {/* Modals */}
      <ArticleImportModal
        isOpen={isImportOpen}
        demoMode={demoMode}
        sessionId={ephemeralSessionId}
        authMode={authMode}
        onClose={() => setIsImportOpen(false)}
        onParsed={(article, parsedParagraphs, meta) => {
          setArticles((prev) => [
            article,
            ...prev.filter((item) => item.id !== article.id),
          ]);
          setCurrentArticle(article);
          setParagraphs(parsedParagraphs);
          setActiveParagraph(null);
          setParagraphSummary(null);
          setParagraphSummarySource(null);
          setCapsules([]);
          setViewpoint(null);
          if (article.is_prewarmed === 0 && !isZhihuInternalUrl(article.source_url)) {
            setActiveDrawerTab('chat');
          }
          triggerGreeting(article.active_readers_count);
          if (meta?.extractedCommentsCount && meta.extractedCommentsCount > 0) {
            setBubbleText(
              `已自动提取 ${meta.extractedCommentsCount} 条知乎站内评论，点击任意段落即可查看站内高赞观点～`
            );
          }
          void recordReadingMemory({
            articleId: article.id,
            articleTitle: article.title,
            authorName: article.author_name,
            incrementView: true,
          });
        }}
      />

      <ResonanceShareModal
        isOpen={isShareOpen}
        article={currentArticle}
        highlightedParagraphs={
          highlightedParagraphs.length > 0
            ? highlightedParagraphs
            : paragraphs.slice(0, 1)
        }
        onClose={() => setIsShareOpen(false)}
      />

      <ZhihuAuthPromptModal
        isOpen={isAuthModalOpen}
        authorName={authModalAuthorName}
        oauthConfigured={Boolean(authStatus?.oauthConfigured)}
        isAuthorizing={isAuthorizing}
        errorMessage={authModalError}
        onAuthorize={handleOAuthAuthorize}
        onDemoAuthorize={() => void handleDemoAuthorize()}
        onClose={() => {
          setIsAuthModalOpen(false);
          setPendingFollowAuthorKey(null);
          setAuthModalError(null);
        }}
      />
    </div>
  );
}
