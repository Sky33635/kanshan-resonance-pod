import { NextRequest, NextResponse } from 'next/server';
import { callAgnesChatCompletion, getAgnesConfig } from '@/lib/agnes';
import { resolveArticleOwnerContext } from '@/lib/auth';
import {
  appendKanshanChatMessage,
  listKanshanChatMessages,
  listUserReadingMemory,
  purgeExpiredEphemeralArticles,
} from '@/lib/db';
import {
  buildFallbackKanshanReply,
  buildKanshanChatMessages,
  cleanStoredKanshanReply,
  parseKanshanChatReply,
  sanitizeUserChatInput,
} from '@/lib/kanshan-prompt';
import {
  lookupKnowledgeViaZhihuApi,
  shouldTriggerKnowledgeLookup,
} from '@/lib/zhihu';

const CHAT_RATE_WINDOW_MS = 60_000;
const CHAT_RATE_MAX_PER_WINDOW = 15;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(bucketKey: string): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(bucketKey) ?? [];
  const recent = prev.filter((ts) => now - ts < CHAT_RATE_WINDOW_MS);
  if (recent.length >= CHAT_RATE_MAX_PER_WINDOW) {
    rateBuckets.set(bucketKey, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(bucketKey, recent);
  return true;
}

export async function GET(req: NextRequest) {
  try {
    purgeExpiredEphemeralArticles(2);
    const sessionId =
      req.nextUrl.searchParams.get('sessionId') ||
      req.headers.get('x-kanshan-session-id');
    const ownerCtx = resolveArticleOwnerContext(req, sessionId);
    const agnesConfig = getAgnesConfig();

    const messages = ownerCtx.ownerKey
      ? listKanshanChatMessages(ownerCtx.ownerKey, 20).map((msg) =>
          msg.role === 'assistant'
            ? { ...msg, content: cleanStoredKanshanReply(msg.content) }
            : msg
        )
      : [];
    const memories = ownerCtx.ownerKey
      ? listUserReadingMemory(ownerCtx.ownerKey, 12)
      : [];

    return NextResponse.json({
      messages,
      memories,
      isEphemeral: ownerCtx.isEphemeral,
      agnesConfigured: Boolean(agnesConfig),
      agnesModel: agnesConfig?.model || 'agnes-3.0-flash',
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `读取聊天记录失败：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    purgeExpiredEphemeralArticles(2);
    const body = (await req.json()) as {
      message?: string;
      articleId?: string;
      articleTitle?: string;
      articleAuthor?: string;
      activeParagraphContent?: string;
      sessionId?: string;
    };

    const sessionId = body.sessionId || req.headers.get('x-kanshan-session-id');
    const ownerCtx = resolveArticleOwnerContext(req, sessionId);
    if (!ownerCtx.ownerKey) {
      return NextResponse.json(
        { error: '缺少有效会话标识，请刷新页面后再试。' },
        { status: 400 }
      );
    }

    const sanitizedMessage = sanitizeUserChatInput(body.message || '');
    if (!sanitizedMessage) {
      return NextResponse.json(
        { error: '请先输入想和看山说的话哦～' },
        { status: 400 }
      );
    }

    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    if (!checkRateLimit(`${ownerCtx.ownerKey}:${clientIp}`)) {
      return NextResponse.json(
        {
          error: '你发消息太快啦，看山差点跟不上节奏，歇几秒再聊吧～',
        },
        { status: 429 }
      );
    }

    const readingMemories = listUserReadingMemory(ownerCtx.ownerKey, 8);
    const recentHistory = listKanshanChatMessages(ownerCtx.ownerKey, 6).map(
      (msg) =>
        msg.role === 'assistant'
          ? { ...msg, content: cleanStoredKanshanReply(msg.content) }
          : msg
    );

    appendKanshanChatMessage({
      ownerKey: ownerCtx.ownerKey,
      role: 'user',
      content: sanitizedMessage,
      kanshanState: 'TYPING',
      articleId: body.articleId,
      isEphemeral: ownerCtx.isEphemeral,
    });

    let webSearchContext: Awaited<ReturnType<typeof lookupKnowledgeViaZhihuApi>> = null;
    if (shouldTriggerKnowledgeLookup(sanitizedMessage)) {
      try {
        webSearchContext = await lookupKnowledgeViaZhihuApi(sanitizedMessage);
      } catch {
        webSearchContext = null;
      }
    }

    const promptMessages = buildKanshanChatMessages({
      userMessage: sanitizedMessage,
      currentArticle: body.articleTitle
        ? {
            title: body.articleTitle,
            authorName: body.articleAuthor || '知乎答主',
            activeParagraph: body.activeParagraphContent,
          }
        : null,
      readingMemories,
      recentHistory,
      webSearchContext,
    });

    let source: 'agnes' | 'fallback' = 'fallback';
    let parsedReply: { state: string; reply: string } | null = null;

    if (getAgnesConfig()) {
      const raw = await callAgnesChatCompletion({
        messages: promptMessages,
        maxTokens: 1536,
        reasoningEffort: 'low',
        timeoutMs: 14000,
      });
      if (raw) {
        parsedReply = parseKanshanChatReply(raw);
        if (parsedReply) {
          source = 'agnes';
        }
      }
    }

    const finalReply =
      parsedReply ?? buildFallbackKanshanReply(sanitizedMessage, readingMemories);

    const savedAssistant = appendKanshanChatMessage({
      ownerKey: ownerCtx.ownerKey,
      role: 'assistant',
      content: finalReply.reply,
      kanshanState: finalReply.state,
      articleId: body.articleId,
      isEphemeral: ownerCtx.isEphemeral,
    });

    return NextResponse.json({
      reply: finalReply.reply,
      state: finalReply.state,
      message: savedAssistant,
      memoriesCount: readingMemories.length,
      source,
      webSearchUsed: Boolean(webSearchContext && webSearchContext.items.length > 0),
      webSearchSource: webSearchContext?.source ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `和看山聊天遇到了一点波动：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}
