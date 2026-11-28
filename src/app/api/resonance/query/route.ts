import { NextRequest, NextResponse } from 'next/server';
import {
  getArticleWithParagraphs,
  getCapsulesByParagraph,
  getParagraphById,
  incrementParagraphSignal,
  type SignalType,
} from '@/lib/db';
import { resolveViewpointForParagraph } from '@/lib/zhihu';

const VALID_SIGNALS: SignalType[] = ['resonance', 'confused', 'debate'];

async function handleQuery(params: {
  paragraphId: string;
  signalType?: string;
  incrementSignal?: boolean;
  forceDeepZhida?: boolean;
  demoMode?: boolean;
}) {
  const { paragraphId, signalType, incrementSignal, forceDeepZhida, demoMode } = params;

  if (!paragraphId) {
    return NextResponse.json({ error: '缺少必要参数 paragraphId' }, { status: 400 });
  }

  let paragraph = getParagraphById(paragraphId);
  if (!paragraph) {
    return NextResponse.json({ error: '未找到对应的段落指纹锚点' }, { status: 404 });
  }

  if (incrementSignal && signalType && VALID_SIGNALS.includes(signalType as SignalType)) {
    const updated = incrementParagraphSignal(paragraphId, signalType as SignalType);
    if (updated) {
      paragraph = updated;
    }
  }

  const articleBundle = getArticleWithParagraphs(paragraph.article_id);
  const articleTitle = articleBundle?.article.title ?? '知乎精选长文';

  const capsules = getCapsulesByParagraph(paragraphId, 30);
  const viewpoint = await resolveViewpointForParagraph({
    paragraph,
    articleTitle,
    forceDeepZhida: Boolean(forceDeepZhida),
    demoMode,
  });

  return NextResponse.json({
    paragraph,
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
      forceDeepZhida?: boolean;
      demoMode?: boolean;
    };

    return await handleQuery({
      paragraphId: body.paragraphId?.trim() || '',
      signalType: body.signalType,
      incrementSignal: body.incrementSignal,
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
    return await handleQuery({
      paragraphId: sp.get('paragraphId')?.trim() || '',
      signalType: sp.get('signalType') || undefined,
      incrementSignal: sp.get('incrementSignal') === 'true',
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
