export interface AgnesConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  maxTokens: number;
  temperature: number;
}

const DEFAULT_AGNES_BASE_URL = 'https://apihub.agnes-ai.com/v1';
const DEFAULT_AGNES_MODEL = 'agnes-2.5-flash';
const DEFAULT_AGNES_MAX_TOKENS = 12800;
const DEFAULT_AGNES_TEMPERATURE = 0.7;

export function getAgnesConfig(): AgnesConfig | null {
  const apiKey = process.env.AGNES_API_KEY?.trim();
  if (!apiKey) return null;

  const baseUrl = (
    process.env.AGNES_BASE_URL?.trim() || DEFAULT_AGNES_BASE_URL
  ).replace(/\/+$/, '');
  const model = process.env.AGNES_MODEL?.trim() || DEFAULT_AGNES_MODEL;

  const parsedMaxTokens = Number(process.env.AGNES_MAX_TOKENS);
  const maxTokens = Number.isFinite(parsedMaxTokens)
    ? Math.max(256, Math.min(12800, Math.floor(parsedMaxTokens)))
    : DEFAULT_AGNES_MAX_TOKENS;

  const parsedTemp = Number(process.env.AGNES_TEMPERATURE);
  const temperature = Number.isFinite(parsedTemp)
    ? Math.max(0, Math.min(2, parsedTemp))
    : DEFAULT_AGNES_TEMPERATURE;

  return {
    apiKey,
    baseUrl,
    model,
    maxTokens,
    temperature,
  };
}

export interface AgnesChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function callAgnesChatCompletion(options: {
  messages: AgnesChatMessage[];
  maxTokens?: number;
  temperature?: number;
  reasoningEffort?: 'low' | 'medium' | 'high';
  timeoutMs?: number;
}): Promise<string | null> {
  const config = getAgnesConfig();
  if (!config) return null;

  const endpoint = config.baseUrl.endsWith('/chat/completions')
    ? config.baseUrl
    : `${config.baseUrl}/chat/completions`;

  const maxTokens = Math.min(
    options.maxTokens ?? config.maxTokens,
    config.maxTokens
  );

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: maxTokens,
        temperature: options.temperature ?? config.temperature,
        reasoning_effort: options.reasoningEffort ?? 'low',
        messages: options.messages,
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 12000),
    });

    if (!res.ok) return null;

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    return content || null;
  } catch {
    return null;
  }
}

export async function summarizeParagraphWithAgnes(
  content: string,
  articleTitle?: string
): Promise<string | null> {
  const raw = await callAgnesChatCompletion({
    maxTokens: 2048,
    reasoningEffort: 'low',
    timeoutMs: 10000,
    messages: [
      {
        role: 'user',
        content: `请将以下文章《${articleTitle || ''}》段落提炼为一句完整通顺的中文核心总结（不超过35字，不要省略号，直接输出结论）：\n${content}`,
      },
    ],
  });

  if (!raw) return null;

  const cleaned = raw
    .replace(/[\r\n]+/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/^[「“"'`]+|[」”"'`]+$/g, '')
    .trim();

  if (Array.from(cleaned).length < 6) return null;
  return cleaned;
}

export async function synthesizeViewpointsWithAgnes(
  content: string,
  articleTitle: string,
  deepMode: boolean
): Promise<{
  supportQuote: string;
  supportAuthor: string;
  counterQuote: string;
  counterAuthor: string;
} | null> {
  const config = getAgnesConfig();
  if (!config) return null;

  const prompt = `请针对文章《${articleTitle}》中的段落：「${content}」，给出两行不同立场的精炼观点（不要编号列表以外的多余解释）：\n第一行必须以"观点1："开头（不超过90字，顺向补充或印证视角）；\n第二行必须以"观点2："开头（不超过90字，逆向反思或适用边界提醒）。`;

  const raw = await callAgnesChatCompletion({
    maxTokens: 3072,
    reasoningEffort: 'low',
    timeoutMs: 14000,
    messages: [{ role: 'user', content: prompt }],
  });

  if (!raw) return null;

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const line1Raw =
    lines.find((line) => /^观点\s*1[：:]/.test(line)) || lines[0] || raw;
  const line2Raw =
    lines.find((line) => /^观点\s*2[：:]/.test(line)) ||
    lines[1] ||
    '请结合具体语境与样本边界审慎验证该结论。';

  const supportQuote = line1Raw
    .replace(/^观点\s*1[：:]\s*/, '')
    .replace(/^[「“"'`]+|[」”"'`]+$/g, '')
    .slice(0, 120)
    .trim();
  const counterQuote = line2Raw
    .replace(/^观点\s*2[：:]\s*/, '')
    .replace(/^[「“"'`]+|[」”"'`]+$/g, '')
    .slice(0, 120)
    .trim();

  if (!supportQuote || !counterQuote) return null;

  return {
    supportQuote,
    supportAuthor: deepMode
      ? `Agnes AI（${config.model}）· 深度思辨视角 #1`
      : `Agnes AI（${config.model}）· 顺向补充视角`,
    counterQuote,
    counterAuthor: deepMode
      ? `Agnes AI（${config.model}）· 逆向反思视角 #2`
      : `Agnes AI（${config.model}）· 逆向反思视角`,
  };
}
