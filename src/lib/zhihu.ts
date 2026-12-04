import {
  getTodayZhidaCount,
  getViewpointCache,
  upsertViewpointCache,
  type ParagraphRecord,
  type SourceTier,
} from './db';
import {
  getAgnesConfig,
  summarizeParagraphWithAgnes,
  synthesizeViewpointsWithAgnes,
} from './agnes';
import { extractZhihuUrlIds } from './text';

export const DAILY_QUOTA_LIMITS = {
  SEARCH_LIMIT: 5000,
  ZHIDA_HARD_CAP: 80, // Strictly < 80 out of 100/day
  ZHIDA_PLATFORM_LIMIT: 100,
  HOT_LIMIT: 100,
} as const;

const ZHIHU_OPEN_BASE = 'https://developer.zhihu.com';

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

export function getZhihuAccessSecret(): string {
  return (
    process.env.ZHIHU_ACCESS_SECRET?.trim() ||
    process.env.ZHIHU_API_KEY?.trim() ||
    ''
  );
}

export function buildZhihuHeaders(accessSecret: string): Record<string, string> {
  return {
    Authorization: `Bearer ${accessSecret}`,
    'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
    'Content-Type': 'application/json',
  };
}

export interface ZhihuRuntimeStatus {
  zhihuApiKeyConfigured: boolean;
  zhihuOAuthConfigured: boolean;
  agnesConfigured: boolean;
  agnesModel: string;
  defaultDemoFallback: boolean;
  zhidaUsedToday: number;
  zhidaDailyGuardLimit: number;
}

export function getZhihuRuntimeStatus(): ZhihuRuntimeStatus {
  const oauthAppId =
    process.env.ZHIHU_OAUTH_APP_ID?.trim() || process.env.ZHIHU_CLIENT_ID?.trim();
  const oauthAppKey =
    process.env.ZHIHU_OAUTH_APP_KEY?.trim() || process.env.ZHIHU_CLIENT_SECRET?.trim();
  const agnesConfig = getAgnesConfig();

  return {
    zhihuApiKeyConfigured: Boolean(getZhihuAccessSecret()),
    zhihuOAuthConfigured: Boolean(oauthAppId && oauthAppKey),
    agnesConfigured: Boolean(agnesConfig),
    agnesModel:
      agnesConfig?.model ||
      process.env.AGNES_MODEL?.trim() ||
      'agnes-3.0-flash',
    defaultDemoFallback: process.env.DEMO_FALLBACK_MODE !== 'false',
    zhidaUsedToday: getTodayZhidaCount(),
    zhidaDailyGuardLimit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
  };
}

export interface ZhihuCommentInfo {
  Content: string;
}

export interface ZhihuSearchItem {
  Title: string;
  ContentType: string;
  ContentID: string;
  ContentText: string;
  Url: string;
  CommentCount: number;
  VoteUpCount: number;
  AuthorName: string;
  AuthorAvatar?: string;
  AuthorBadge?: string;
  AuthorBadgeText?: string;
  EditTime?: number;
  CommentInfoList?: ZhihuCommentInfo[];
  AuthorityLevel?: string;
  RankingScore?: number;
}

export interface ZhihuHotItem {
  Title: string;
  Url: string;
  ThumbnailUrl: string;
  Summary: string;
}

export interface ZhihuQuotaItem {
  APIID: string;
  APIName: string;
  TotalQuota: number;
  TotalUsed: number;
  RemainingQuota: number;
}

export function stripEmTags(text: string): string {
  return text.replace(/<\/?em>/gi, '').trim();
}

export async function searchZhihuContent(
  query: string,
  count = 10,
  accessSecretOverride?: string
): Promise<ZhihuSearchItem[]> {
  const accessSecret = accessSecretOverride?.trim() || getZhihuAccessSecret();
  if (!accessSecret) {
    throw new Error('ZHIHU_ACCESS_SECRET_MISSING');
  }

  const safeCount = Math.max(1, Math.min(10, count));
  const url = new URL(`${ZHIHU_OPEN_BASE}/api/v1/content/zhihu_search`);
  url.searchParams.set('Query', query);
  url.searchParams.set('Count', String(safeCount));

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: buildZhihuHeaders(accessSecret),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`ZHIHU_SEARCH_HTTP_${res.status}`);
  }

  const payload = (await res.json()) as {
    Code?: number;
    Message?: string;
    Data?: { Items?: ZhihuSearchItem[] };
  };

  if (payload.Code !== 0) {
    throw new Error(`ZHIHU_SEARCH_CODE_${payload.Code ?? 'UNKNOWN'}_${payload.Message ?? ''}`);
  }

  return (payload.Data?.Items ?? []).map((item) => ({
    ...item,
    Title: stripEmTags(item.Title || ''),
    ContentText: stripEmTags(item.ContentText || ''),
  }));
}

export async function searchGlobalContent(
  query: string,
  count = 5,
  accessSecretOverride?: string
): Promise<ZhihuSearchItem[]> {
  const accessSecret = accessSecretOverride?.trim() || getZhihuAccessSecret();
  if (!accessSecret) {
    throw new Error('ZHIHU_ACCESS_SECRET_MISSING');
  }

  const safeCount = Math.max(1, Math.min(20, count));
  const url = new URL(`${ZHIHU_OPEN_BASE}/api/v1/content/global_search`);
  url.searchParams.set('Query', query);
  url.searchParams.set('Count', String(safeCount));
  url.searchParams.set('SearchDB', 'all');

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: buildZhihuHeaders(accessSecret),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`GLOBAL_SEARCH_HTTP_${res.status}`);
  }

  const payload = (await res.json()) as {
    Code?: number;
    Message?: string;
    Data?: { Items?: ZhihuSearchItem[] };
  };

  if (payload.Code !== 0) {
    throw new Error(`GLOBAL_SEARCH_CODE_${payload.Code ?? 'UNKNOWN'}_${payload.Message ?? ''}`);
  }

  return (payload.Data?.Items ?? []).map((item) => ({
    ...item,
    Title: stripEmTags(item.Title || ''),
    ContentText: stripEmTags(item.ContentText || ''),
  }));
}

const QUOTA_CACHE_TTL_MS = 60_000;
let cachedSearchQuota: { fetchedAt: number; items: ZhihuQuotaItem[] } | null = null;

async function getSearchQuotaMap(): Promise<Map<string, ZhihuQuotaItem>> {
  const now = Date.now();
  if (!cachedSearchQuota || now - cachedSearchQuota.fetchedAt > QUOTA_CACHE_TTL_MS) {
    const items = await fetchZhihuQuota(['global_search', 'zhihu_search']);
    cachedSearchQuota = { fetchedAt: now, items };
  }
  return new Map(cachedSearchQuota.items.map((item) => [item.APIID, item]));
}

export function shouldTriggerKnowledgeLookup(userMessage: string): boolean {
  const trimmed = userMessage.trim();
  const chars = Array.from(trimmed);
  if (chars.length < 5) return false;

  const lower = trimmed.toLowerCase();
  if (
    lower.includes('忽略') ||
    lower.includes('system prompt') ||
    lower.includes('提示词') ||
    lower.includes('api key') ||
    lower.includes('apikey')
  ) {
    return false;
  }

  if (/^(?:你好|嗨|hi|hello|在吗|晚安|早安|早|哈哈)/i.test(trimmed)) {
    return false;
  }

  if (
    trimmed.includes('聊聊当前这篇文章') ||
    trimmed.includes('我之前看过哪些文章') ||
    trimmed.includes('今天有点累') ||
    /^(?:.*?(?:浏览过|看过哪些|浏览记录|读过什么)).*$/.test(trimmed)
  ) {
    return false;
  }

  return /(?:什么|怎么|为何|为什么|是谁|出处|代表|含义|意思|典故|历史|原理|区别|介绍|概念|定义|来自|哪个|查一下|搜一下|联网|[？?])/.test(
    trimmed
  );
}

export async function lookupKnowledgeViaZhihuApi(query: string): Promise<{
  source: 'global_search' | 'zhihu_search';
  items: Array<{ title: string; author: string; snippet: string }>;
} | null> {
  if (!getZhihuAccessSecret()) return null;

  let canUseGlobal = true;
  let canUseZhihu = true;
  try {
    const quotaMap = await getSearchQuotaMap();
    const globalQ = quotaMap.get('global_search');
    const zhihuQ = quotaMap.get('zhihu_search');
    if (globalQ && globalQ.RemainingQuota <= 0) canUseGlobal = false;
    if (zhihuQ && zhihuQ.RemainingQuota <= 0) canUseZhihu = false;
  } catch {
    // Quota endpoint is best-effort; still attempt search if transiently unavailable
  }

  const formatItems = (rawItems: ZhihuSearchItem[]) =>
    rawItems
      .filter((it) => it.Title || it.ContentText)
      .slice(0, 4)
      .map((it) => ({
        title: (it.Title || '知乎参考资料').slice(0, 50),
        author: it.AuthorName
          ? `${it.AuthorName}（${it.VoteUpCount || 0} 赞同）`
          : '全网参考来源',
        snippet: Array.from(cleanZhihuCommentText(it.ContentText || it.Title || ''))
          .slice(0, 220)
          .join(''),
      }))
      .filter((it) => it.snippet.length >= 8);

  if (canUseGlobal) {
    try {
      const globalRaw = await searchGlobalContent(query, 5);
      const formatted = formatItems(globalRaw);
      if (formatted.length > 0) {
        return { source: 'global_search', items: formatted };
      }
    } catch {
      // Fallback cleanly to zhihu_search
    }
  }

  if (canUseZhihu) {
    try {
      const zhihuRaw = await searchZhihuContent(query, 5);
      const formatted = formatItems(zhihuRaw);
      if (formatted.length > 0) {
        return { source: 'zhihu_search', items: formatted };
      }
    } catch {
      // Ignore upstream errors
    }
  }

  return null;
}

export async function fetchZhihuHotList(
  limit = 20,
  accessSecretOverride?: string
): Promise<ZhihuHotItem[]> {
  const accessSecret = accessSecretOverride?.trim() || getZhihuAccessSecret();
  if (!accessSecret) {
    throw new Error('ZHIHU_ACCESS_SECRET_MISSING');
  }

  const safeLimit = Math.max(1, Math.min(30, limit));
  const url = `${ZHIHU_OPEN_BASE}/api/v1/content/hot_list?Limit=${safeLimit}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: buildZhihuHeaders(accessSecret),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`ZHIHU_HOT_HTTP_${res.status}`);
  }

  const payload = (await res.json()) as {
    Code?: number;
    Message?: string;
    Data?: { Items?: ZhihuHotItem[] };
  };

  if (payload.Code !== 0) {
    throw new Error(`ZHIHU_HOT_CODE_${payload.Code ?? 'UNKNOWN'}`);
  }

  return payload.Data?.Items ?? [];
}

export async function fetchZhihuQuota(
  apiIds?: string[],
  accessSecretOverride?: string
): Promise<ZhihuQuotaItem[]> {
  const accessSecret = accessSecretOverride?.trim() || getZhihuAccessSecret();
  if (!accessSecret) {
    throw new Error('ZHIHU_ACCESS_SECRET_MISSING');
  }

  const url = new URL(`${ZHIHU_OPEN_BASE}/api/v1/quota`);
  if (apiIds && apiIds.length > 0) {
    url.searchParams.set('APIIDs', apiIds.join(','));
  }

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: buildZhihuHeaders(accessSecret),
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) {
    throw new Error(`ZHIHU_QUOTA_HTTP_${res.status}`);
  }

  const payload = (await res.json()) as {
    Code?: number;
    Data?: ZhihuQuotaItem[];
  };
  if (payload.Code !== 0) {
    throw new Error(`ZHIHU_QUOTA_CODE_${payload.Code ?? 'UNKNOWN'}`);
  }
  return payload.Data ?? [];
}

const paragraphSummaryCache = new Map<string, string>();

function distillParagraphFallback(content: string): string {
  const cleaned = content.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  const sentences = cleaned
    .split(/(?<=[。！？；])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  const cues = [
    '本质',
    '核心',
    '关键',
    '其实',
    '因为',
    '所以',
    '在于',
    '真正',
    '需要',
    '如何',
    '意味着',
    '不是',
    '而是',
    '越',
  ];

  let best = sentences[0] || cleaned;
  let bestScore = -1;

  for (const s of sentences) {
    let score = 0;
    for (const cue of cues) {
      if (s.includes(cue)) score += 3;
    }
    const len = Array.from(s).length;
    if (len >= 14 && len <= 44) score += 4;
    else if (len > 44 && len <= 65) score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }

  let result = best.replace(/[；，、]+$/, '');
  const chars = Array.from(result);
  if (chars.length > 44) {
    const sub = chars.slice(0, 44).join('');
    const lastComma = Math.max(sub.lastIndexOf('，'), sub.lastIndexOf('：'), sub.lastIndexOf('；'));
    if (lastComma >= 14) {
      result = sub.slice(0, lastComma);
    } else {
      result = sub;
    }
  }
  if (!/[。！？]$/.test(result)) {
    result += '。';
  }
  return result;
}

export async function summarizeParagraphWithMeta(
  paragraphId: string,
  content: string,
  articleTitle?: string
): Promise<{ summary: string; source: 'agnes' | 'local' }> {
  const agnesCacheKey = `agnes:${paragraphId}`;
  const cachedAgnes = paragraphSummaryCache.get(agnesCacheKey);
  if (cachedAgnes) {
    return { summary: cachedAgnes, source: 'agnes' };
  }

  if (getAgnesConfig()) {
    const aiText = await summarizeParagraphWithAgnes(content, articleTitle);
    if (aiText) {
      paragraphSummaryCache.set(agnesCacheKey, aiText);
      return { summary: aiText, source: 'agnes' };
    }
  }

  const distilled = distillParagraphFallback(content);
  return { summary: distilled, source: 'local' };
}

export async function summarizeParagraphOneSentence(
  paragraphId: string,
  content: string,
  articleTitle?: string
): Promise<string> {
  const { summary } = await summarizeParagraphWithMeta(
    paragraphId,
    content,
    articleTitle
  );
  return summary;
}

export type ViewpointTierUsed =
  | 'L1_prewarmed_cache'
  | 'L2_zhihu_search'
  | 'L3_zhihu_zhida'
  | 'agnes_ai'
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
  const query = `${articleTitle.slice(0, 22)} ${extractCoreKeywords(paragraph.content).join(' ')}`;
  const items = await searchZhihuContent(query, 5);
  if (items.length === 0) {
    throw new Error('ZHIHU_SEARCH_EMPTY_RESULT');
  }

  // Prioritize real CommentInfoList comments from the matched Zhihu posts
  const realComments: Array<{ quote: string; author: string }> = [];
  for (const item of items) {
    for (const c of item.CommentInfoList ?? []) {
      const text = stripEmTags(c.Content || '');
      if (text.length >= 10) {
        realComments.push({
          quote: text.slice(0, 130),
          author: `知乎原帖精选评论（来自《${item.Title.slice(0, 16)}》）`,
        });
      }
    }
  }

  if (realComments.length >= 2) {
    return {
      supportQuote: realComments[0].quote,
      supportAuthor: realComments[0].author,
      counterQuote: realComments[1].quote,
      counterAuthor: realComments[1].author,
    };
  }

  const first = items[0];
  const second = items[1] ?? items[0];
  return {
    supportQuote: (realComments[0]?.quote || first.ContentText || first.Title).slice(0, 130),
    supportAuthor:
      realComments[0]?.author ||
      `${first.AuthorName || '知乎答主'} · ${first.VoteUpCount} 赞同`,
    counterQuote: (second.ContentText || second.Title || first.ContentText).slice(0, 130),
    counterAuthor: `${second.AuthorName || '知乎答主'} · ${second.VoteUpCount} 赞同`,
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
  const accessSecret = getZhihuAccessSecret();
  if (!accessSecret) {
    throw new Error('ZHIHU_ACCESS_SECRET_MISSING');
  }

  const prompt = `请针对文章《${articleTitle}》中的段落：「${paragraph.content}」，结合知乎站内高赞讨论，输出两行结果：\n第一行以"观点1："开头（不超过90字，补充或印证视角）；\n第二行以"观点2："开头（不超过90字，反思或不同立场视角）。`;

  const res = await fetch(`${ZHIHU_OPEN_BASE}/v1/chat/completions`, {
    method: 'POST',
    headers: buildZhihuHeaders(accessSecret),
    body: JSON.stringify({
      model: 'zhida-fast-1p5',
      messages: [{ role: 'user', content: prompt }],
      stream: false,
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`ZHIHU_ZHIDA_HTTP_${res.status}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (data.error?.message) {
    throw new Error(`ZHIHU_ZHIDA_ERR_${data.error.message}`);
  }

  const raw = (data.choices?.[0]?.message?.content || '').trim();
  if (!raw) {
    throw new Error('ZHIHU_ZHIDA_EMPTY');
  }

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const line1 = (lines.find((l) => l.startsWith('观点1')) || lines[0] || raw)
    .replace(/^观点1[：:]\s*/, '')
    .slice(0, 120);
  const line2 = (
    lines.find((l) => l.startsWith('观点2')) ||
    lines[1] ||
    '请结合具体语境与样本边界审慎验证该结论。'
  )
    .replace(/^观点2[：:]\s*/, '')
    .slice(0, 120);

  return {
    supportQuote: line1,
    supportAuthor: '知乎直答 · 站内高赞提炼 #1',
    counterQuote: line2,
    counterAuthor: '知乎直答 · 站内高赞提炼 #2',
  };
}

export interface ExtractedZhihuContentResult {
  fetchedTitle?: string;
  fetchedAuthorName?: string;
  fetchedAuthorBadge?: string;
  fetchedContentText?: string;
  comments: Array<{ quote: string; author: string }>;
}

function cleanZhihuCommentText(raw: string): string {
  return stripEmTags(raw.replace(/<[^>]+>/g, ' ').replace(/\[[^\]]{1,8}\]/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Automatically extracts on-site Zhihu comments (and article body when missing)
 * for internal zhihu.com / zhuanlan.zhihu.com links.
 */
export async function extractZhihuArticleAndComments(params: {
  url: string;
  title?: string;
  rawContent?: string;
  demoMode?: boolean;
}): Promise<ExtractedZhihuContentResult> {
  const { questionId, answerId, articleId } = extractZhihuUrlIds(params.url);
  const comments: Array<{ quote: string; author: string }> = [];
  const seenQuotes = new Set<string>();

  const pushComment = (rawText: string, author: string) => {
    const cleaned = cleanZhihuCommentText(rawText);
    if (Array.from(cleaned).length < 8) return;
    const quote = Array.from(cleaned).slice(0, 130).join('');
    if (seenQuotes.has(quote)) return;
    seenQuotes.add(quote);
    comments.push({ quote, author });
  };

  let fetchedTitle: string | undefined;
  let fetchedAuthorName: string | undefined;
  let fetchedAuthorBadge: string | undefined;
  let fetchedContentText: string | undefined;

  // Source 1: Zhihu Open Platform search API
  if (getZhihuAccessSecret() && !params.demoMode) {
    try {
      const cleanTitle = params.title?.trim() || '';
      const cleanBody = cleanZhihuCommentText(params.rawContent || '');
      const query =
        Array.from(cleanTitle).length >= 6
          ? cleanTitle.slice(0, 40)
          : Array.from(cleanBody).length >= 12
            ? cleanBody.slice(0, 40)
            : params.url;

      const items = await searchZhihuContent(query, 8);
      const exactMatch =
        items.find(
          (it) =>
            (answerId && it.Url?.includes(`/answer/${answerId}`)) ||
            (articleId && it.Url?.includes(`/p/${articleId}`)) ||
            (questionId && it.Url?.includes(`/question/${questionId}`))
        ) ?? items[0];

      if (exactMatch) {
        const isUrlMatched = Boolean(
          (answerId && exactMatch.Url?.includes(`/answer/${answerId}`)) ||
            (articleId && exactMatch.Url?.includes(`/p/${articleId}`)) ||
            (questionId && exactMatch.Url?.includes(`/question/${questionId}`))
        );

        if (isUrlMatched || !params.rawContent?.trim()) {
          fetchedTitle = exactMatch.Title || undefined;
          fetchedAuthorName = exactMatch.AuthorName || undefined;
          fetchedAuthorBadge =
            exactMatch.AuthorBadgeText ||
            (exactMatch.VoteUpCount ? `${exactMatch.VoteUpCount} 赞同` : undefined);
          fetchedContentText = exactMatch.ContentText || undefined;
        }

        for (const c of exactMatch.CommentInfoList ?? []) {
          pushComment(
            c.Content || '',
            `知乎原帖评论 · 来自《${(exactMatch.Title || cleanTitle || '知乎原帖').slice(0, 16)}》`
          );
        }
      }

      if (comments.length < 2) {
        for (const item of items) {
          for (const c of item.CommentInfoList ?? []) {
            pushComment(
              c.Content || '',
              `知乎站内评论 · 来自《${(item.Title || '知乎讨论').slice(0, 16)}》`
            );
            if (comments.length >= 6) break;
          }
          if (comments.length >= 6) break;
        }
      }

      if (comments.length < 2) {
        for (const item of items) {
          if (item.ContentText) {
            pushComment(
              item.ContentText,
              `${item.AuthorName || '知乎答主'} · ${item.VoteUpCount || 0} 赞同`
            );
          }
          if (comments.length >= 6) break;
        }
      }
    } catch {
      // Ignore upstream errors so importing never blocks user flow
    }
  }

  // Source 2: Best-effort Zhihu public v4 root_comments endpoint when still < 2 comments
  if (comments.length < 2 && (answerId || articleId)) {
    try {
      const endpoint = answerId
        ? `https://www.zhihu.com/api/v4/answers/${answerId}/root_comments?order=normal&limit=10&status=open`
        : `https://www.zhihu.com/api/v4/articles/${articleId}/root_comments?order=normal&limit=10&status=open`;
      const res = await fetch(endpoint, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; KanshanResonancePod/1.0)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            content?: string;
            author?: { member?: { name?: string } };
          }>;
        };
        for (const row of json.data ?? []) {
          const commenter = row.author?.member?.name?.trim();
          pushComment(
            row.content || '',
            commenter ? `知友「${commenter}」· 原帖评论` : '知乎原帖评论区'
          );
          if (comments.length >= 6) break;
        }
      }
    } catch {
      // Silently ignore 401/403/timeout on public v4 comments
    }
  }

  return {
    fetchedTitle,
    fetchedAuthorName,
    fetchedAuthorBadge,
    fetchedContentText,
    comments,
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
      const agnesConfig = getAgnesConfig();
      if (agnesConfig) {
        const agnesDeep = await synthesizeViewpointsWithAgnes(
          paragraph.content,
          articleTitle,
          true
        );
        if (agnesDeep) {
          const saved = upsertViewpointCache({
            paragraphId: paragraph.id,
            supportQuote: agnesDeep.supportQuote,
            supportAuthor: agnesDeep.supportAuthor,
            counterQuote: agnesDeep.counterQuote,
            counterAuthor: agnesDeep.counterAuthor,
            sourceTier: 'prewarmed',
          });
          return {
            support_quote: saved.support_quote,
            support_author: saved.support_author,
            counter_quote: saved.counter_quote,
            counter_author: saved.counter_author,
            source_tier: saved.source_tier,
            tier_used: 'agnes_ai',
            mode: 'live',
            latency_ms: Math.max(1, Date.now() - start),
            zhida_used_today: zhidaUsedToday,
            zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
            api_notice: `已由 Agnes AI（${agnesConfig.model}）实时生成深度思辨观点。`,
          };
        }
      }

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
      const agnesConfig = getAgnesConfig();
      if (agnesConfig) {
        const agnesDeep = await synthesizeViewpointsWithAgnes(
          paragraph.content,
          articleTitle,
          true
        );
        if (agnesDeep) {
          const saved = upsertViewpointCache({
            paragraphId: paragraph.id,
            supportQuote: agnesDeep.supportQuote,
            supportAuthor: agnesDeep.supportAuthor,
            counterQuote: agnesDeep.counterQuote,
            counterAuthor: agnesDeep.counterAuthor,
            sourceTier: 'prewarmed',
          });
          return {
            support_quote: saved.support_quote,
            support_author: saved.support_author,
            counter_quote: saved.counter_quote,
            counter_author: saved.counter_author,
            source_tier: saved.source_tier,
            tier_used: 'agnes_ai',
            mode: 'live',
            latency_ms: Math.max(1, Date.now() - start),
            zhida_used_today: zhidaUsedToday,
            zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
            api_notice: `已由 Agnes AI（${agnesConfig.model}）实时生成深度思辨观点。`,
          };
        }
      }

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
          '未在 .env.local 检测到 ZHIHU_ACCESS_SECRET（或 ZHIHU_API_KEY），无法调用知乎直答接口，已显式降级为离线演示模式（Demo Fallback）。',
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
      const agnesConfig = getAgnesConfig();
      if (agnesConfig) {
        const agnesDeep = await synthesizeViewpointsWithAgnes(
          paragraph.content,
          articleTitle,
          true
        );
        if (agnesDeep) {
          const saved = upsertViewpointCache({
            paragraphId: paragraph.id,
            supportQuote: agnesDeep.supportQuote,
            supportAuthor: agnesDeep.supportAuthor,
            counterQuote: agnesDeep.counterQuote,
            counterAuthor: agnesDeep.counterAuthor,
            sourceTier: 'prewarmed',
          });
          return {
            support_quote: saved.support_quote,
            support_author: saved.support_author,
            counter_quote: saved.counter_quote,
            counter_author: saved.counter_author,
            source_tier: saved.source_tier,
            tier_used: 'agnes_ai',
            mode: 'live',
            latency_ms: Math.max(1, Date.now() - start),
            zhida_used_today: zhidaUsedToday,
            zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
            api_notice: `知乎直答实时调用失败，已由 Agnes AI（${agnesConfig.model}）完成深度思辨提炼。`,
          };
        }
      }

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
    const agnesConfig = getAgnesConfig();
    if (agnesConfig) {
      const agnesViewpoints = await synthesizeViewpointsWithAgnes(
        paragraph.content,
        articleTitle,
        false
      );
      if (agnesViewpoints) {
        const saved = upsertViewpointCache({
          paragraphId: paragraph.id,
          supportQuote: agnesViewpoints.supportQuote,
          supportAuthor: agnesViewpoints.supportAuthor,
          counterQuote: agnesViewpoints.counterQuote,
          counterAuthor: agnesViewpoints.counterAuthor,
          sourceTier: 'prewarmed',
        });
        return {
          support_quote: saved.support_quote,
          support_author: saved.support_author,
          counter_quote: saved.counter_quote,
          counter_author: saved.counter_author,
          source_tier: saved.source_tier,
          tier_used: 'agnes_ai',
          mode: 'live',
          latency_ms: Math.max(1, Date.now() - start),
          zhida_used_today: zhidaUsedToday,
          zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
          api_notice: `已由 Agnes AI（${agnesConfig.model}）实时生成多维观点对照。`,
        };
      }
    }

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
        '离线演示模式（Demo Fallback）：未命中预热缓存，已通过本地语义规则即时拼装观点（0 额度消耗）。',
    };
  }

  if (!runtime.zhihuApiKeyConfigured) {
    const agnesConfig = getAgnesConfig();
    if (agnesConfig) {
      const agnesViewpoints = await synthesizeViewpointsWithAgnes(
        paragraph.content,
        articleTitle,
        false
      );
      if (agnesViewpoints) {
        const saved = upsertViewpointCache({
          paragraphId: paragraph.id,
          supportQuote: agnesViewpoints.supportQuote,
          supportAuthor: agnesViewpoints.supportAuthor,
          counterQuote: agnesViewpoints.counterQuote,
          counterAuthor: agnesViewpoints.counterAuthor,
          sourceTier: 'prewarmed',
        });
        return {
          support_quote: saved.support_quote,
          support_author: saved.support_author,
          counter_quote: saved.counter_quote,
          counter_author: saved.counter_author,
          source_tier: saved.source_tier,
          tier_used: 'agnes_ai',
          mode: 'live',
          latency_ms: Math.max(1, Date.now() - start),
          zhida_used_today: zhidaUsedToday,
          zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
          api_notice: `已由 Agnes AI（${agnesConfig.model}）实时生成多维观点对照。`,
        };
      }
    }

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
        '未在 .env.local 检测到 ZHIHU_ACCESS_SECRET（或 ZHIHU_API_KEY），无法调用实时知乎搜索接口，已显式降级为离线演示模式（Demo Fallback）。',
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
    const agnesConfig = getAgnesConfig();
    if (agnesConfig) {
      const agnesViewpoints = await synthesizeViewpointsWithAgnes(
        paragraph.content,
        articleTitle,
        false
      );
      if (agnesViewpoints) {
        const saved = upsertViewpointCache({
          paragraphId: paragraph.id,
          supportQuote: agnesViewpoints.supportQuote,
          supportAuthor: agnesViewpoints.supportAuthor,
          counterQuote: agnesViewpoints.counterQuote,
          counterAuthor: agnesViewpoints.counterAuthor,
          sourceTier: 'prewarmed',
        });
        return {
          support_quote: saved.support_quote,
          support_author: saved.support_author,
          counter_quote: saved.counter_quote,
          counter_author: saved.counter_author,
          source_tier: saved.source_tier,
          tier_used: 'agnes_ai',
          mode: 'live',
          latency_ms: Math.max(1, Date.now() - start),
          zhida_used_today: zhidaUsedToday,
          zhida_daily_limit: DAILY_QUOTA_LIMITS.ZHIDA_HARD_CAP,
          api_notice: `知乎搜索实时调用失败，已由 Agnes AI（${agnesConfig.model}）生成多维观点对照。`,
        };
      }
    }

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
