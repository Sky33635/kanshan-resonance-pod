import type { SignalType } from './db';

export type KanshanState =
  | 'GREETING'
  | 'IDLE'
  | 'SLEEPY'
  | 'CONFUSED'
  | 'TYPING'
  | 'DRIBBLING';

export const VALID_KANSHAN_STATES: KanshanState[] = [
  'GREETING',
  'IDLE',
  'SLEEPY',
  'CONFUSED',
  'TYPING',
  'DRIBBLING',
];

export const KANSHAN_REST_FRAME_PATH = '/assets/kanshan/rest_frame.png?v=2';

export const KANSHAN_SLEEPY_ASSETS = {
  enterGifPath: '/assets/kanshan/sleepy/enter.gif?v=2',
  holdFramePath: '/assets/kanshan/sleepy/hold.png?v=2',
  wakeGifPath: '/assets/kanshan/sleepy/wake.gif?v=2',
} as const;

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
  GREETING_MS: 3200,
  SLEEPY_IDLE_MS: 180_000,
  SLEEPY_MANUAL_MIN_MS: 60_000,
  SLEEPY_MANUAL_MAX_MS: 180_000,
  SLEEPY_ENTER_MS: 3060,
  SLEEPY_WAKE_MS: 2000,
  CONFUSED_MS: 800,
  DRIBBLING_MS: 3200,
  TRANSITION_REST_MS: 600,
  IDLE_PLAY_MS: 3750,
  IDLE_REST_MS: 4500,
  CHAT_ACTION_MS: 3600,
} as const;

export function getRandomSleepyDurationMs(): number {
  const span = FSM_TIMINGS.SLEEPY_MANUAL_MAX_MS - FSM_TIMINGS.SLEEPY_MANUAL_MIN_MS;
  return FSM_TIMINGS.SLEEPY_MANUAL_MIN_MS + Math.floor(Math.random() * (span + 1));
}

export const KANSHAN_ASSETS: Record<KanshanState, KanshanAssetSpec> = {
  GREETING: {
    state: 'GREETING',
    gifFileName: 'greeting.gif',
    gifPath: '/assets/kanshan/greeting.gif?v=2',
    fallbackSvgPath: '/assets/kanshan/placeholders/greeting.svg',
    badgeText: '招手问候',
    accentColor: '#0066FF',
    glowClass: 'from-blue-400/20 via-sky-300/10 to-transparent',
    defaultBubble: '嗨！我是刘看山～选一段喜欢的文字点亮，或者直接在下面和我聊两句吧！',
  },
  IDLE: {
    state: 'IDLE',
    gifFileName: 'idle.gif',
    gifPath: '/assets/kanshan/idle.gif?v=2',
    fallbackSvgPath: '/assets/kanshan/placeholders/idle.svg',
    badgeText: '陪伴阅读',
    accentColor: '#0284C7',
    glowClass: 'from-sky-400/15 via-blue-300/10 to-transparent',
    defaultBubble: '我在旁边安静陪你读书～随时可以点段落信号灯，或者和我聊聊你的想法。',
  },
  SLEEPY: {
    state: 'SLEEPY',
    gifFileName: 'sleepy.gif',
    gifPath: '/assets/kanshan/sleepy.gif?v=2',
    fallbackSvgPath: '/assets/kanshan/placeholders/sleepy.svg',
    badgeText: '小憩提醒',
    accentColor: '#7C3AED',
    glowClass: 'from-violet-400/15 via-indigo-300/10 to-transparent',
    defaultBubble: '读了这么久有点困啦，看山先眯一会儿，随时点段落或发消息叫醒我～',
  },
  CONFUSED: {
    state: 'CONFUSED',
    gifFileName: 'confused.gif',
    gifPath: '/assets/kanshan/confused.gif?v=2',
    fallbackSvgPath: '/assets/kanshan/placeholders/confused.svg',
    badgeText: '挠头思索',
    accentColor: '#D97706',
    glowClass: 'from-amber-400/20 via-orange-300/10 to-transparent',
    defaultBubble: '咦？你对这一段有想法啦！让我歪头听听大家是怎么看的…',
  },
  TYPING: {
    state: 'TYPING',
    gifFileName: 'typing.gif',
    gifPath: '/assets/kanshan/typing.gif?v=2',
    fallbackSvgPath: '/assets/kanshan/placeholders/typing.svg',
    badgeText: '坐下专注',
    accentColor: '#059669',
    glowClass: 'from-emerald-400/20 via-teal-300/10 to-transparent',
    defaultBubble: '我坐下来认真帮你翻找与梳理一下思路…',
  },
  DRIBBLING: {
    state: 'DRIBBLING',
    gifFileName: 'dribbling.gif',
    gifPath: '/assets/kanshan/dribbling.gif?v=2',
    fallbackSvgPath: '/assets/kanshan/placeholders/dribbling.svg',
    badgeText: '开心跃起',
    accentColor: '#E11D48',
    glowClass: 'from-rose-400/20 via-orange-300/10 to-transparent',
    defaultBubble: '耶！你的思考已封存好啦，下一位路过的知友一定会感受到这份共鸣！',
  },
};

export const KANSHAN_PRELOAD_ASSETS: readonly string[] = [
  KANSHAN_REST_FRAME_PATH,
  KANSHAN_SLEEPY_ASSETS.holdFramePath,
  KANSHAN_ASSETS.GREETING.gifPath,
  KANSHAN_ASSETS.IDLE.gifPath,
  KANSHAN_SLEEPY_ASSETS.enterGifPath,
  KANSHAN_SLEEPY_ASSETS.wakeGifPath,
  KANSHAN_ASSETS.CONFUSED.gifPath,
  KANSHAN_ASSETS.TYPING.gifPath,
  KANSHAN_ASSETS.DRIBBLING.gifPath,
  KANSHAN_ASSETS.SLEEPY.gifPath,
];

export function getGreetingBubble(activeReadersCount: number): string {
  return `嗨！我是刘看山～这篇文章已有 ${activeReadersCount} 位知友留下同频信号，随时和我聊聊或挑一段开始吧！`;
}

export function getSignalReceivedBubble(signalType: SignalType): string {
  switch (signalType) {
    case 'resonance':
      return '滴！收到你的「共鸣」频率，我这就把同频知友的想法翻出来给你看～';
    case 'confused':
      return '咦？这段确实很值得琢磨，我来帮你找找大家的解惑视角…';
    case 'debate':
      return '喜欢你的思辨劲儿！这就坐下来帮你对比站内不同立场的观点～';
  }
}

export function getResonanceResultBubble(capsulesCount: number): string {
  if (capsulesCount > 0) {
    return `打捞好啦！这一段有 ${capsulesCount} 只时间胶囊和站内高赞观点，想聊的话随时问我～`;
  }
  return '这一段还是片安静的雪地呢，要不要留下第一只时间胶囊？';
}
