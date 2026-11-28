import type { SignalType } from './db';

export type KanshanState =
  | 'GREETING'
  | 'IDLE'
  | 'SLEEPY'
  | 'CONFUSED'
  | 'TYPING'
  | 'DRIBBLING';

export interface KanshanAssetSpec {
  state: KanshanState;
  gifFileName: string;
  gifPath: string;
  fallbackSvgPath: string;
  badgeText: string;
  accentColor: string;
  glowClass: string;
  defaultBubble: string;
}

export const FSM_TIMINGS = {
  GREETING_MS: 2500,
  SLEEPY_IDLE_MS: 180_000,
  SLEEPY_MANUAL_MIN_MS: 60_000,
  SLEEPY_MANUAL_MAX_MS: 180_000,
  CONFUSED_MS: 800,
  DRIBBLING_MS: 3000,
} as const;

export function getRandomSleepyDurationMs(): number {
  const span = FSM_TIMINGS.SLEEPY_MANUAL_MAX_MS - FSM_TIMINGS.SLEEPY_MANUAL_MIN_MS;
  return FSM_TIMINGS.SLEEPY_MANUAL_MIN_MS + Math.floor(Math.random() * (span + 1));
}

export const KANSHAN_ASSETS: Record<KanshanState, KanshanAssetSpec> = {
  GREETING: {
    state: 'GREETING',
    gifFileName: 'greeting.gif',
    gifPath: '/assets/kanshan/greeting.gif',
    fallbackSvgPath: '/assets/kanshan/placeholders/greeting.svg',
    badgeText: '入舱唤醒',
    accentColor: '#0066FF',
    glowClass: 'from-blue-400/30 via-sky-300/20 to-transparent',
    defaultBubble: '嗨！我是看山，这篇文章已有知友留下同频信号，挑一段开始吧～',
  },
  IDLE: {
    state: 'IDLE',
    gifFileName: 'idle.gif',
    gifPath: '/assets/kanshan/idle.gif',
    fallbackSvgPath: '/assets/kanshan/placeholders/idle.svg',
    badgeText: '陪伴阅读中',
    accentColor: '#0284C7',
    glowClass: 'from-sky-400/25 via-blue-300/15 to-transparent',
    defaultBubble: '我在旁边陪你读。点击任意段落旁的信号灯，就能打捞跨时空批注～',
  },
  SLEEPY: {
    state: 'SLEEPY',
    gifFileName: 'sleepy.gif',
    gifPath: '/assets/kanshan/sleepy.gif',
    fallbackSvgPath: '/assets/kanshan/placeholders/sleepy.svg',
    badgeText: '小憩提醒',
    accentColor: '#7C3AED',
    glowClass: 'from-violet-400/25 via-indigo-300/15 to-transparent',
    defaultBubble: '读累了吗？看山先打个盹，随时点段落叫醒我…',
  },
  CONFUSED: {
    state: 'CONFUSED',
    gifFileName: 'confused.gif',
    gifPath: '/assets/kanshan/confused.gif',
    fallbackSvgPath: '/assets/kanshan/placeholders/confused.svg',
    badgeText: '收到段落信号',
    accentColor: '#D97706',
    glowClass: 'from-amber-400/30 via-orange-300/20 to-transparent',
    defaultBubble: '咦？你对这一段产生了信号！让我竖起耳朵听听看…',
  },
  TYPING: {
    state: 'TYPING',
    gifFileName: 'typing.gif',
    gifPath: '/assets/kanshan/typing.gif',
    fallbackSvgPath: '/assets/kanshan/placeholders/typing.svg',
    badgeText: '打捞同频信号',
    accentColor: '#059669',
    glowClass: 'from-emerald-400/30 via-teal-300/20 to-transparent',
    defaultBubble: '正在为你打捞跨时空同频信号…',
  },
  DRIBBLING: {
    state: 'DRIBBLING',
    gifFileName: 'dribbling.gif',
    gifPath: '/assets/kanshan/dribbling.gif',
    fallbackSvgPath: '/assets/kanshan/placeholders/dribbling.svg',
    badgeText: '封存庆祝',
    accentColor: '#E11D48',
    glowClass: 'from-rose-400/30 via-orange-300/20 to-transparent',
    defaultBubble: '收到！你的思考已封存，下一位读到这里的人会看见它',
  },
};

export function getGreetingBubble(activeReadersCount: number): string {
  return `嗨！我是看山，这篇文章已有 ${activeReadersCount} 位知友留下同频信号，挑一段开始吧～`;
}

export function getSignalReceivedBubble(signalType: SignalType): string {
  switch (signalType) {
    case 'resonance':
      return '滴！收到你的「共鸣」频率，正准备为你打捞同频知友…';
    case 'confused':
      return '咦？这段确实有点绕，我来帮你找找大家的解惑视角…';
    case 'debate':
      return '好耶，敢于「杠一下」！这就去翻翻站内不同立场的交锋…';
  }
}

export function getResonanceResultBubble(capsulesCount: number): string {
  if (capsulesCount > 0) {
    return `打捞成功！这一段已经有 ${capsulesCount} 只时间胶囊和正反观点对照啦～`;
  }
  return '这一段还是片处女地！要不要留下第一只时间胶囊，等有缘人打捞？';
}
