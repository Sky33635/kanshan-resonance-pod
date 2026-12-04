import { NextRequest, NextResponse } from 'next/server';
import { resolveArticleOwnerContext, sanitizeClientSessionId } from '@/lib/auth';
import {
  computeArticleIdFromUrlOrTitle,
  deleteEphemeralArticlesBySession,
  getArticleBySourceUrl,
  getArticleWithParagraphs,
  listArticles,
  normalizeParagraphText,
  purgeExpiredEphemeralArticles,
  upsertArticleWithParagraphs,
  upsertViewpointCache,
} from '@/lib/db';
import { isZhihuInternalUrl, splitIntoSectionAwareParagraphs } from '@/lib/text';
import {
  extractZhihuArticleAndComments,
  getZhihuRuntimeStatus,
} from '@/lib/zhihu';

export async function GET(req: NextRequest) {
  try {
    purgeExpiredEphemeralArticles(2);
    const id = req.nextUrl.searchParams.get('id')?.trim();
    const sessionId =
      req.nextUrl.searchParams.get('sessionId') ||
      req.headers.get('x-kanshan-session-id');
    const ownerCtx = resolveArticleOwnerContext(req, sessionId);
    const runtimeStatus = getZhihuRuntimeStatus();

    if (id) {
      const found = getArticleWithParagraphs(id);
      const canView =
        found &&
        (found.article.is_prewarmed === 1 ||
          (ownerCtx.ownerKey !== null &&
            found.article.owner_key === ownerCtx.ownerKey));

      if (!canView) {
        return NextResponse.json(
          { error: '未找到指定文章，或该文章仅限所属账号可见。' },
          { status: 404 }
        );
      }
      return NextResponse.json({
        article: found.article,
        paragraphs: found.paragraphs,
        runtimeStatus,
      });
    }

    const articles = listArticles(ownerCtx.ownerKey);
    return NextResponse.json({ articles, runtimeStatus });
  } catch (err) {
    return NextResponse.json(
      {
        error: `读取文章列表失败：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const action = req.nextUrl.searchParams.get('action')?.trim();
    if (action === 'clear_ephemeral') {
      let bodySessionId: string | undefined;
      try {
        const parsed = (await req.json()) as { sessionId?: string };
        bodySessionId = parsed.sessionId;
      } catch {
        // navigator.sendBeacon may send empty body with sessionId in query string
      }
      const sessionId = sanitizeClientSessionId(
        req.nextUrl.searchParams.get('sessionId') ||
          bodySessionId ||
          req.headers.get('x-kanshan-session-id')
      );
      const deleted = sessionId ? deleteEphemeralArticlesBySession(sessionId) : 0;
      return NextResponse.json({ ok: true, deleted });
    }

    const body = (await req.json()) as {
      url?: string;
      title?: string;
      author_name?: string;
      author_badge?: string;
      raw_content?: string;
      demoMode?: boolean;
      sessionId?: string;
    };

    const url = body.url?.trim() || '';
    const rawContent = body.raw_content?.trim() || '';
    const isZhihuLink = isZhihuInternalUrl(url);
    const rawSessionId = body.sessionId || req.headers.get('x-kanshan-session-id');
    const ownerCtx = resolveArticleOwnerContext(req, rawSessionId);
    if (!ownerCtx.ownerKey) {
      return NextResponse.json(
        { error: '缺少有效会话标识，无法导入文章，请刷新页面后重试。' },
        { status: 400 }
      );
    }

    purgeExpiredEphemeralArticles(2);
    const runtimeStatus = getZhihuRuntimeStatus();
    const useDemoMode = body.demoMode ?? runtimeStatus.defaultDemoFallback;

    if (url) {
      const existingByUrl = getArticleBySourceUrl(url, ownerCtx.ownerKey);
      if (existingByUrl) {
        return NextResponse.json({
          article: existingByUrl.article,
          paragraphs: existingByUrl.paragraphs,
          isNew: false,
          isEphemeral: existingByUrl.article.is_ephemeral === 1,
          isZhihuLink,
          extractedCommentsCount: 0,
          mode: useDemoMode ? 'offline_demo' : 'live',
        });
      }
    }

    let extracted: Awaited<ReturnType<typeof extractZhihuArticleAndComments>> | null =
      null;
    if (isZhihuLink) {
      extracted = await extractZhihuArticleAndComments({
        url,
        title: body.title,
        rawContent,
        demoMode: useDemoMode,
      });
    }

    const effectiveContent =
      rawContent || extracted?.fetchedContentText?.trim() || '';

    if (!effectiveContent) {
      if (isZhihuLink && !useDemoMode && !runtimeStatus.zhihuApiKeyConfigured) {
        return NextResponse.json(
          {
            error:
              '未在 .env.local 配置 ZHIHU_API_KEY，无法直接拉取知乎原文；请粘贴文章正文进行段落指纹解析，或切换至离线演示模式。',
            needsRawContent: true,
          },
          { status: 400 }
        );
      }

      return NextResponse.json(
        {
          error: isZhihuLink
            ? '暂未直接拉取到该知乎链接的完整正文，请将原文内容粘贴到下方正文框后一起导入（站内评论仍将自动提取）。'
            : '请粘贴需要共读的文章正文（按语义自动分段生成 SHA-256 段落指纹），或直接选择顶部精选长文。',
          needsRawContent: true,
        },
        { status: 400 }
      );
    }

    const normalizedRaw = normalizeParagraphText(effectiveContent);
    const splitParagraphs =
      normalizedRaw.length >= 12
        ? splitIntoSectionAwareParagraphs(effectiveContent, {
            restoreFlattenedSpaces: !rawContent && Boolean(extracted?.fetchedContentText),
          })
        : [];

    if (splitParagraphs.length === 0) {
      return NextResponse.json(
        {
          error: '未能识别出有效段落，请确保正文至少包含一段 12 字以上的完整内容。',
        },
        { status: 400 }
      );
    }

    const title =
      body.title?.trim() ||
      extracted?.fetchedTitle?.trim() ||
      (splitParagraphs[0].length > 28
        ? `${splitParagraphs[0].slice(0, 28)}…`
        : splitParagraphs[0]);
    const authorName =
      body.author_name?.trim() ||
      extracted?.fetchedAuthorName?.trim() ||
      (isZhihuLink ? '知乎答主' : '个人文章导入');
    const authorBadge =
      body.author_badge?.trim() ||
      extracted?.fetchedAuthorBadge?.trim() ||
      (isZhihuLink ? '知乎站内链接解析' : '个人私密共读');
    const articleId = computeArticleIdFromUrlOrTitle(
      `${ownerCtx.ownerKey}:${url || title}`
    );

    const saved = upsertArticleWithParagraphs({
      id: articleId,
      title,
      author_name: authorName,
      author_badge: authorBadge,
      source_url: url,
      is_prewarmed: 0,
      owner_key: ownerCtx.ownerKey,
      is_ephemeral: ownerCtx.isEphemeral ? 1 : 0,
      active_readers_count: 1,
      paragraphs: splitParagraphs.map((content) => ({ content })),
    });

    const extractedComments = extracted?.comments ?? [];
    if (isZhihuLink && extractedComments.length > 0) {
      saved.paragraphs.forEach((p, idx) => {
        const c1 = extractedComments[idx % extractedComments.length];
        const c2 =
          extractedComments[(idx + 1) % extractedComments.length] ?? c1;
        upsertViewpointCache({
          paragraphId: p.id,
          supportQuote: c1.quote,
          supportAuthor: c1.author,
          counterQuote: c2.quote,
          counterAuthor: c2.author,
          sourceTier: 'zhihu_search',
        });
      });
    }

    return NextResponse.json({
      article: saved.article,
      paragraphs: saved.paragraphs,
      isNew: true,
      isEphemeral: ownerCtx.isEphemeral,
      isZhihuLink,
      extractedCommentsCount: extractedComments.length,
      mode: useDemoMode ? 'offline_demo' : 'live',
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `文章解析失败：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const sessionId = sanitizeClientSessionId(
      req.nextUrl.searchParams.get('sessionId') ||
        req.headers.get('x-kanshan-session-id')
    );
    const deleted = sessionId ? deleteEphemeralArticlesBySession(sessionId) : 0;
    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    return NextResponse.json(
      {
        error: `清理临时文章失败：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}
