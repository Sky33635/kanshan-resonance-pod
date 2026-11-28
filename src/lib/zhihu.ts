import {
  getTodayZhidaCount,
  getViewpointCache,
  upsertViewpointCache,
  type ParagraphRecord,
  type SourceTier,
} from './db';

export const DAILY_QUOTA_LIMITS = {
  SEARCH_LIMIT: 5000,
  ZHIDA_HARD_CAP: 80, // Strictly < 80 out of 100/day
  ZHIDA_PLATFORM_LIMIT: 100,
  HOT_LIMIT: 100,
} as const;

const SENSITIVE_WORDS = [
  '傻逼',
  '脑残',
  '去死',
  '智障',
  '垃圾人',
  'fuck',
  'shit',
  'bitch',
  '色情',
  '赌博',
  '毒品',
  '法轮功',
  '刷单',
  '加微信',
  'vx:',
  '代开发票',
];

export interface CapsuleValidationResult {
  ok: boolean;
  cleaned: string;
  charCount: number;
  error?: string;
}

export function validateCapsuleContent(raw: string): CapsuleValidationResult {
  const cleaned = raw.replace(/\r?\n/g, ' ').trim();
  const charCount = Array.from(cleaned).length;

  if (!cleaned || charCount === 0) {
    return {
      ok: false,
      cleaned,
      charCount,
      error: '批注内容不能为空，写下你的真实想法吧～',
    };
  }

  if (charCount > 140) {
    return {
      ok: false,
      cleaned,
      charCount,
      error: `批注内容不能超过 140 字（当前 ${charCount} 字），请精简后再封存。`,
    };
  }

  const lower = cleaned.toLowerCase();
  const hit = SENSITIVE_WORDS.find((word) => lower.includes(word));
  if (hit) {
    return {
      ok: false,
      cleaned,
      charCount,
      error: `批注包含敏感词或广告引流内容（「${hit}」），请调整表达后再封存。`,
    };
  }

  return { ok: true, cleaned, charCount };
}

export interface ZhihuRuntimeStatus {
  zhihuApiKeyConfigured: boolean;
  zhihuOAuthConfigured: boolean;
  agnesConfigured: boolean;
  defaultDemoFallback: boolean;
  zhidaUsedToday: number;
  zhidaDailyGuardLimit: number;
}

export function getZhihuRuntimeStatus(): ZhihuRuntimeStatus {
  return {
    zhihuApiKeyConfigured: Boolean(process.env.ZHIHU_API_KEY?.trim()),
    zhihuOAuthConfigured: Boolean(
      process.env.ZHIHU_CLIENT_ID?.trim() && process.env.ZHIHU_CLIENT_SECRET?.trim()
    ),
    agnesConfigured: Boolean(
      process.env.AGNES_API_KEY?.trim() && process.env.AGNES_BASE_URL?.trim()
    ),
    defaultDemoFallback: process.env.DEMO_FALLBACK_MODE !== 'false',
    zhidaUsedToday: getTodayZhidaCount(),
    zhidaDailyGuardLimit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
  };
}

export type ViewpointTierUsed =
  | 'L1_prewarmed_cache'
  | 'L2_zhihu_search'
  | 'L3_zhihu_zhida'
  | 'offline_demo_fallback';

export interface ResolvedViewpointResponse {
  support_quote: string;
  support_author: string;
  counter_quote: string;
  counter_author: string;
  source_tier: SourceTier;
  tier_used: ViewpointTierUsed;
  mode: 'live' | 'offline_demo';
  latency_ms: number;
  zhida_used_today: number;
  zhida_daily_limit: number;
  api_notice?: string;
  api_error?: string;
  quota_warning?: string;
}

function extractCoreKeywords(text: string): string[] {
  const cleaned = text.replace(/[^\u4e00-\u9fa5a-zA-Z0-9\s]/g, ' ');
  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  if (tokens.length > 0) {
    return tokens.slice(0, 4);
  }
  const snippet = text.slice(0, 12).trim();
  return snippet ? [snippet] : ['深度阅读'];
}

function buildOfflineDemoSynthesis(
  paragraph: ParagraphRecord,
  articleTitle: string,
  deepMode: boolean
): {
  supportQuote: string;
  supportAuthor: string;
  counterQuote: string;
  counterAuthor: string;
} {
  const keywords = extractCoreKeywords(paragraph.content);
  const focus = keywords[0] || '该段落论点';
  const excerpt =
    paragraph.content.length > 26
      ? `${paragraph.content.slice(0, 26)}…`
      : paragraph.content;

  if (deepMode) {
    return {
      supportQuote: `围绕「${focus}」的深层延伸：在《${articleTitle.slice(0, 14)}》这一语境下，真正稀缺的不是结论，而是把「${excerpt}」拆解成可验证的日常体验。`,
      supportAuthor: '离线思辨合成 · 顺向深读视角',
      counterQuote: `围绕「${focus}」的反思提醒：若把这一判断推向极端，需警惕忽略现实执行成本与个体差异，建议结合具体场景做边界校验。`,
      counterAuthor: '离线思辨合成 · 逆向校验视角',
    };
  }

  return {
    supportQuote: `从「${focus}」切入，这段话点出了被日常忽略的底层逻辑，值得停下来把自身经验放进去对照。`,
    supportAuthor: '本地规则拼装 · 补充视角',
    counterQuote: `换个角度看「${focus}」：结论成立的前提往往隐含了特定语境，若迁移到高并发或高压场景可能会出现相反结果。`,
    counterAuthor: '本地规则拼装 · 反思视角',
  };
}

async function fetchZhihuSearchAssembly(
  paragraph: ParagraphRecord,
  articleTitle: string
): Promise<{
  supportQuote: string;
  supportAuthor: string;
  counterQuote: string;
  counterAuthor: string;
}> {
  const apiKey = process.env.ZHIHU_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('ZHIHU_API_KEY_MISSING');
  }

  const query = `${articleTitle.slice(0, 24)} ${extractCoreKeywords(paragraph.content).join(' ')}`;
  const endpoint = `https://openapi.zhihu.com/openapi/search/global?query=${encodeURIComponent(query)}&limit=4`;

  const res = await fetch(endpoint, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(4500),
  });

  if (!res.ok) {
    throw new Error(`ZHIHU_SEARCH_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    data?: Array<{ title?: string; excerpt?: string; author?: { name?: string } }>;
  };
  const items = data?.data ?? [];
  if (items.length === 0) {
    throw new Error('ZHIHU_SEARCH_EMPTY_RESULT');
  }

  const first = items[0];
  const second = items[1] ?? items[0];

  return {
    supportQuote: (first.excerpt || first.title || paragraph.content).slice(0, 120),
    supportAuthor: first.author?.name ? `${first.author.name} · 知乎搜索` : '知乎高赞答主',
    counterQuote: (second.excerpt || second.title || '不同背景读者对该问题持保留与补充态度。').slice(
      0,
      120
    ),
    counterAuthor: second.author?.name ? `${second.author.name} · 知乎搜索对照` : '知乎多元视角',
  };
}

async function fetchZhihuZhidaSynthesis(
  paragraph: ParagraphRecord,
  articleTitle: string
): Promise<{
  supportQuote: string;
  supportAuthor: string;
  counterQuote: string;
  counterAuthor: string;
}> {
  const apiKey = process.env.ZHIHU_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('ZHIHU_API_KEY_MISSING');
  }

  const prompt = `针对文章《${articleTitle}》中的段落：「${paragraph.content}」，请提炼一句站内支持补充金句与一句对立反思金句。`;
  const endpoint = 'https://openapi.zhihu.com/openapi/zhida/query';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: prompt }),
    signal: AbortSignal.timeout(7000),
  });

  if (!res.ok) {
    throw new Error(`ZHIHU_ZHIDA_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    answer?: string;
    support_quote?: string;
    counter_quote?: string;
  };

  return {
    supportQuote: (data.support_quote || data.answer || paragraph.content).slice(0, 120),
    supportAuthor: '知乎直答 · 深度思辨提炼',
    counterQuote: (
      data.counter_quote || '请结合具体样本与边界条件审慎验证该结论。'
    ).slice(0, 120),
    counterAuthor: '知乎直答 · 反方视角校验',
  };
}

export async function resolveViewpointForParagraph(params: {
  paragraph: ParagraphRecord;
  articleTitle: string;
  forceDeepZhida?: boolean;
  demoMode?: boolean;
}): Promise<ResolvedViewpointResponse> {
  const start = Date.now();
  const { paragraph, articleTitle, forceDeepZhida = false } = params;
  const runtime = getZhihuRuntimeStatus();
  const useDemoMode = params.demoMode ?? runtime.defaultDemoFallback;
  const zhidaUsedToday = runtime.zhidaUsedToday;

  // 第一层：预热缓存池（承接 ~70% 请求，0 额度消耗）
  if (!forceDeepZhida) {
    const cached = getViewpointCache(paragraph.id);
    if (cached) {
      return {
        support_quote: cached.support_quote,
        support_author: cached.support_author,
        counter_quote: cached.counter_quote,
        counter_author: cached.counter_author,
        source_tier: cached.source_tier,
        tier_used: 'L1_prewarmed_cache',
        mode: useDemoMode ? 'offline_demo' : 'live',
        latency_ms: Math.max(1, Date.now() - start),
        zhida_used_today: zhidaUsedToday,
        zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
        api_notice: useDemoMode
          ? '离线演示模式（Demo Fallback）：命中 L1 本地预热缓存，0 额度消耗'
          : undefined,
      };
    }
  }

  // 第三层：仅当用户手动点击「深度全网思辨提炼」且当日直答计数器 < 80 时才触发
  if (forceDeepZhida) {
    if (zhidaUsedToday >= DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP) {
      const existing = getViewpointCache(paragraph.id);
      const fallback = existing ?? {
        support_quote: buildOfflineDemoSynthesis(paragraph, articleTitle, true).supportQuote,
        support_author: '额度保护兜底 · 顺向视角',
        counter_quote: buildOfflineDemoSynthesis(paragraph, articleTitle, true).counterQuote,
        counter_author: '额度保护兜底 · 反方视角',
        source_tier: 'prewarmed' as SourceTier,
      };
      return {
        support_quote: fallback.support_quote,
        support_author: fallback.support_author,
        counter_quote: fallback.counter_quote,
        counter_author: fallback.counter_author,
        source_tier: fallback.source_tier,
        tier_used: 'offline_demo_fallback',
        mode: 'offline_demo',
        latency_ms: Math.max(1, Date.now() - start),
        zhida_used_today: zhidaUsedToday,
        zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
        quota_warning: `今日知乎直答调用已达安全上限（${zhidaUsedToday}/${DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP}），已自动熔断保护并回退本地缓存。`,
      };
    }

    if (useDemoMode) {
      const demoDeep = buildOfflineDemoSynthesis(paragraph, articleTitle, true);
      upsertViewpointCache({
        paragraphId: paragraph.id,
        supportQuote: demoDeep.supportQuote,
        supportAuthor: demoDeep.supportAuthor,
        counterQuote: demoDeep.counterQuote,
        counterAuthor: demoDeep.counterAuthor,
        sourceTier: 'prewarmed',
      });
      return {
        support_quote: demoDeep.supportQuote,
        support_author: demoDeep.supportAuthor,
        counter_quote: demoDeep.counterQuote,
        counter_author: demoDeep.counterAuthor,
        source_tier: 'prewarmed',
        tier_used: 'offline_demo_fallback',
        mode: 'offline_demo',
        latency_ms: Math.max(1, Date.now() - start),
        zhida_used_today: zhidaUsedToday,
        zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
        api_notice:
          '离线演示模式（Demo Fallback）：模拟直答深度思辨提炼，未消耗真实直答配额。',
      };
    }

    if (!runtime.zhihuApiKeyConfigured) {
      const demoDeep = buildOfflineDemoSynthesis(paragraph, articleTitle, true);
      return {
        support_quote: demoDeep.supportQuote,
        support_author: demoDeep.supportAuthor,
        counter_quote: demoDeep.counterQuote,
        counter_author: demoDeep.counterAuthor,
        source_tier: 'prewarmed',
        tier_used: 'offline_demo_fallback',
        mode: 'offline_demo',
        latency_ms: Math.max(1, Date.now() - start),
        zhida_used_today: zhidaUsedToday,
        zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
        api_error:
          '未在 .env.local 检测到 ZHIHU_API_KEY，无法调用知乎直答接口，已显式降级为离线演示模式（Demo Fallback）。',
      };
    }

    try {
      const liveZhida = await fetchZhihuZhidaSynthesis(paragraph, articleTitle);
      const saved = upsertViewpointCache({
        paragraphId: paragraph.id,
        supportQuote: liveZhida.supportQuote,
        supportAuthor: liveZhida.supportAuthor,
        counterQuote: liveZhida.counterQuote,
        counterAuthor: liveZhida.counterAuthor,
        sourceTier: 'zhihu_zhida',
      });
      return {
        support_quote: saved.support_quote,
        support_author: saved.support_author,
        counter_quote: saved.counter_quote,
        counter_author: saved.counter_author,
        source_tier: saved.source_tier,
        tier_used: 'L3_zhihu_zhida',
        mode: 'live',
        latency_ms: Math.max(1, Date.now() - start),
        zhida_used_today: getTodayZhidaCount(),
        zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
      };
    } catch (err) {
      const demoDeep = buildOfflineDemoSynthesis(paragraph, articleTitle, true);
      return {
        support_quote: demoDeep.supportQuote,
        support_author: demoDeep.supportAuthor,
        counter_quote: demoDeep.counterQuote,
        counter_author: demoDeep.counterAuthor,
        source_tier: 'prewarmed',
        tier_used: 'offline_demo_fallback',
        mode: 'offline_demo',
        latency_ms: Math.max(1, Date.now() - start),
        zhida_used_today: zhidaUsedToday,
        zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
        api_error: `知乎直答实时调用失败（${err instanceof Error ? err.message : 'UNKNOWN'}），已降级至离线演示模式（Demo Fallback）。`,
      };
    }
  }

  // 第二层：未命中 L1 缓存时，调用知乎搜索即时拼装（严禁自动调用知乎直答）
  if (useDemoMode) {
    const demoSearch = buildOfflineDemoSynthesis(paragraph, articleTitle, false);
    const saved = upsertViewpointCache({
      paragraphId: paragraph.id,
      supportQuote: demoSearch.supportQuote,
      supportAuthor: demoSearch.supportAuthor,
      counterQuote: demoSearch.counterQuote,
      counterAuthor: demoSearch.counterAuthor,
      sourceTier: 'prewarmed',
    });
    return {
      support_quote: saved.support_quote,
      support_author: saved.support_author,
      counter_quote: saved.counter_quote,
      counter_author: saved.counter_author,
      source_tier: saved.source_tier,
      tier_used: 'offline_demo_fallback',
      mode: 'offline_demo',
      latency_ms: Math.max(1, Date.now() - start),
      zhida_used_today: zhidaUsedToday,
      zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
      api_notice:
        '离线演示模式（Demo Fallback）：未命中预热缓存，已通过本地语义规则即时拼装正反观点（0 额度消耗）。',
    };
  }

  if (!runtime.zhihuApiKeyConfigured) {
    const demoSearch = buildOfflineDemoSynthesis(paragraph, articleTitle, false);
    return {
      support_quote: demoSearch.supportQuote,
      support_author: demoSearch.supportAuthor,
      counter_quote: demoSearch.counterQuote,
      counter_author: demoSearch.counterAuthor,
      source_tier: 'prewarmed',
      tier_used: 'offline_demo_fallback',
      mode: 'offline_demo',
      latency_ms: Math.max(1, Date.now() - start),
      zhida_used_today: zhidaUsedToday,
      zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
      api_error:
        '未在 .env.local 检测到 ZHIHU_API_KEY，无法调用实时知乎搜索接口，已显式降级为离线演示模式（Demo Fallback）。',
    };
  }

  try {
    const liveSearch = await fetchZhihuSearchAssembly(paragraph, articleTitle);
    const saved = upsertViewpointCache({
      paragraphId: paragraph.id,
      supportQuote: liveSearch.supportQuote,
      supportAuthor: liveSearch.supportAuthor,
      counterQuote: liveSearch.counterQuote,
      counterAuthor: liveSearch.counterAuthor,
      sourceTier: 'zhihu_search',
    });
    return {
      support_quote: saved.support_quote,
      support_author: saved.support_author,
      counter_quote: saved.counter_quote,
      counter_author: saved.counter_author,
      source_tier: saved.source_tier,
      tier_used: 'L2_zhihu_search',
      mode: 'live',
      latency_ms: Math.max(1, Date.now() - start),
      zhida_used_today: zhidaUsedToday,
      zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
    };
  } catch (err) {
    const demoSearch = buildOfflineDemoSynthesis(paragraph, articleTitle, false);
    return {
      support_quote: demoSearch.supportQuote,
      support_author: demoSearch.supportAuthor,
      counter_quote: demoSearch.counterQuote,
      counter_author: demoSearch.counterAuthor,
      source_tier: 'prewarmed',
      tier_used: 'offline_demo_fallback',
      mode: 'offline_demo',
      latency_ms: Math.max(1, Date.now() - start),
      zhida_used_today: zhidaUsedToday,
      zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
      api_error: `知乎搜索接口调用失败（${err instanceof Error ? err.message : 'UNKNOWN'}），已降级至离线演示模式（Demo Fallback）。`,
    };
  }
}
