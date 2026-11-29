import { NextRequest, NextResponse } from 'next/server';
import {
  computeArticleIdFromUrlOrTitle,
  getArticleBySourceUrl,
  getArticleWithParagraphs,
  listArticles,
  normalizeParagraphText,
  upsertArticleWithParagraphs,
} from '@/lib/db';
import { splitIntoSectionAwareParagraphs } from '@/lib/text';
import { getZhihuRuntimeStatus } from '@/lib/zhihu';

export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id')?.trim();
    const runtimeStatus = getZhihuRuntimeStatus();

    if (id) {
      const found = getArticleWithParagraphs(id);
      if (!found) {
        return NextResponse.json(
          { error: '未找到指定文章，请检查文章 ID 是否正确。' },
          { status: 404 }
        );
      }
      return NextResponse.json({
        article: found.article,
        paragraphs: found.paragraphs,
        runtimeStatus,
      });
    }

    const articles = listArticles();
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
    const body = (await req.json()) as {
      url?: string;
      title?: string;
      author_name?: string;
      author_badge?: string;
      raw_content?: string;
      demoMode?: boolean;
    };

    const url = body.url?.trim() || '';
    const rawContent = body.raw_content?.trim() || '';
    const runtimeStatus = getZhihuRuntimeStatus();
    const useDemoMode = body.demoMode ?? runtimeStatus.defaultDemoFallback;

    if (url) {
      const existingByUrl = getArticleBySourceUrl(url);
      if (existingByUrl) {
        return NextResponse.json({
          article: existingByUrl.article,
          paragraphs: existingByUrl.paragraphs,
          isNew: false,
          mode: useDemoMode ? 'offline_demo' : 'live',
        });
      }
    }

    if (!rawContent) {
      if (!useDemoMode && !runtimeStatus.zhihuApiKeyConfigured) {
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
          error:
            '请粘贴需要同频共读的文章正文（按空行或换行自动分段生成 SHA-256 段落指纹），或直接选择顶部预热示范长文。',
          needsRawContent: true,
        },
        { status: 400 }
      );
    }

    const normalizedRaw = normalizeParagraphText(rawContent);
    const splitParagraphs =
      normalizedRaw.length >= 12 ? splitIntoSectionAwareParagraphs(rawContent) : [];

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
      (splitParagraphs[0].length > 28
        ? `${splitParagraphs[0].slice(0, 28)}…`
        : splitParagraphs[0]);
    const authorName = body.author_name?.trim() || '知乎同频共读投稿';
    const authorBadge = body.author_badge?.trim() || '自定义解析长文';
    const articleId = computeArticleIdFromUrlOrTitle(url || title);

    const saved = upsertArticleWithParagraphs({
      id: articleId,
      title,
      author_name: authorName,
      author_badge: authorBadge,
      source_url: url,
      is_prewarmed: 0,
      active_readers_count: 1,
      paragraphs: splitParagraphs.map((content) => ({ content })),
    });

    return NextResponse.json({
      article: saved.article,
      paragraphs: saved.paragraphs,
      isNew: true,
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
