import { NextRequest, NextResponse } from 'next/server';
import {
  adjustParagraphSignal,
  getArticleWithParagraphs,
  getCapsulesByParagraph,
  getParagraphById,
  type SignalType,
} from '@/lib/db';
import { isZhihuInternalUrl } from '@/lib/text';
import {
  resolveViewpointForParagraph,
  summarizeParagraphWithMeta,
} from '@/lib/zhihu';

const VALID_SIGNALS: SignalType[] = ['resonance', 'confused', 'debate'];

async function handleQuery(params: {
  paragraphId: string;
  signalType?: string;
  incrementSignal?: boolean;
  signalDelta?: number;
  forceDeepZhida?: boolean;
  demoMode?: boolean;
}) {
  const {
    paragraphId,
    signalType,
    incrementSignal,
    signalDelta,
    forceDeepZhida,
    demoMode,
  } = params;

  if (!paragraphId) {
    return NextResponse.json({ error: '缺少必要参数 paragraphId' }, { status: 400 });
  }

  let paragraph = getParagraphById(paragraphId);
  if (!paragraph) {
    return NextResponse.json({ error: '未找到对应的段落指纹锚点' }, { status: 404 });
  }

  const effectiveDelta: 1 | -1 | 0 =
    signalDelta === 1 || signalDelta === -1
      ? signalDelta
      : incrementSignal
        ? 1
        : 0;

  if (
    effectiveDelta !== 0 &&
    signalType &&
    VALID_SIGNALS.includes(signalType as SignalType)
  ) {
    const updated = adjustParagraphSignal(
      paragraphId,
      signalType as SignalType,
      effectiveDelta
    );
    if (updated) {
      paragraph = updated;
    }
  }

  const articleBundle = getArticleWithParagraphs(paragraph.article_id);
  const articleTitle = articleBundle?.article.title ?? '知乎精选长文';
  const isSelfImportedNonZhihu =
    articleBundle &&
    articleBundle.article.is_prewarmed === 0 &&
    !isZhihuInternalUrl(articleBundle.article.source_url);

  if (isSelfImportedNonZhihu) {
    return NextResponse.json({
      paragraph,
      paragraphSummary: null,
      paragraphSummarySource: null,
      capsules: [],
      viewpoint: null,
    });
  }

  const capsules = getCapsulesByParagraph(paragraphId, 30).filter(
    (cap) => cap.reader_alias !== '原帖精选评论'
  );
  const [viewpoint, summaryResult] = await Promise.all([
    resolveViewpointForParagraph({
      paragraph,
      articleTitle,
      forceDeepZhida: Boolean(forceDeepZhida),
      demoMode,
    }),
    summarizeParagraphWithMeta(paragraph.id, paragraph.content, articleTitle),
  ]);

  return NextResponse.json({
    paragraph,
    paragraphSummary: summaryResult.summary,
    paragraphSummarySource: summaryResult.source,
    capsules,
    viewpoint,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      paragraphId?: string;
      signalType?: string;
      incrementSignal?: boolean;
      signalDelta?: number;
      forceDeepZhida?: boolean;
      demoMode?: boolean;
    };

    return await handleQuery({
      paragraphId: body.paragraphId?.trim() || '',
      signalType: body.signalType,
      incrementSignal: body.incrementSignal,
      signalDelta: body.signalDelta,
      forceDeepZhida: body.forceDeepZhida,
      demoMode: body.demoMode,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `打捞同频信号失败：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const demoParam = sp.get('demoMode');
    const deltaParam = sp.get('signalDelta');
    return await handleQuery({
      paragraphId: sp.get('paragraphId')?.trim() || '',
      signalType: sp.get('signalType') || undefined,
      incrementSignal: sp.get('incrementSignal') === 'true',
      signalDelta:
        deltaParam === '1' ? 1 : deltaParam === '-1' ? -1 : undefined,
      forceDeepZhida: sp.get('forceDeepZhida') === 'true',
      demoMode: demoParam === null ? undefined : demoParam === 'true',
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `打捞同频信号失败：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}
