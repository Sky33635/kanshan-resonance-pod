import { NextRequest, NextResponse } from 'next/server';
import { resolveArticleOwnerContext } from '@/lib/auth';
import {
  listUserReadingMemory,
  purgeExpiredEphemeralArticles,
  recordUserReadingMemory,
} from '@/lib/db';

export async function GET(req: NextRequest) {
  try {
    purgeExpiredEphemeralArticles(2);
    const sessionId =
      req.nextUrl.searchParams.get('sessionId') ||
      req.headers.get('x-kanshan-session-id');
    const ownerCtx = resolveArticleOwnerContext(req, sessionId);

    const memories = ownerCtx.ownerKey
      ? listUserReadingMemory(ownerCtx.ownerKey, 12)
      : [];

    return NextResponse.json({
      memories,
      isEphemeral: ownerCtx.isEphemeral,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `读取阅读记忆失败：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      articleId?: string;
      articleTitle?: string;
      authorName?: string;
      summaryNote?: string;
      incrementView?: boolean;
      sessionId?: string;
    };

    const articleId = body.articleId?.trim() || '';
    const articleTitle = body.articleTitle?.trim() || '';
    if (!articleId || !articleTitle) {
      return NextResponse.json(
        { error: '缺少必要参数 articleId 或 articleTitle' },
        { status: 400 }
      );
    }

    const sessionId = body.sessionId || req.headers.get('x-kanshan-session-id');
    const ownerCtx = resolveArticleOwnerContext(req, sessionId);
    if (!ownerCtx.ownerKey) {
      return NextResponse.json(
        { error: '缺少有效会话标识，无法记录阅读记忆' },
        { status: 400 }
      );
    }

    recordUserReadingMemory({
      ownerKey: ownerCtx.ownerKey,
      articleId,
      articleTitle,
      authorName: body.authorName,
      summaryNote: body.summaryNote,
      incrementView: body.incrementView,
      isEphemeral: ownerCtx.isEphemeral,
    });

    const memories = listUserReadingMemory(ownerCtx.ownerKey, 12);
    return NextResponse.json({
      ok: true,
      memories,
      isEphemeral: ownerCtx.isEphemeral,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `保存阅读记忆失败：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}
