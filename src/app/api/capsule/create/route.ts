import { NextRequest, NextResponse } from 'next/server';
import {
  createTimeCapsule,
  getCapsulesByParagraph,
  getParagraphById,
  incrementParagraphSignal,
  type SignalType,
} from '@/lib/db';
import { validateCapsuleContent } from '@/lib/zhihu';

const VALID_SIGNALS: SignalType[] = ['resonance', 'confused', 'debate'];

interface ZhihuCookieUser {
  name?: string;
  badge?: string;
}

function buildDefaultAlias(): string {
  const num = Math.floor(100 + Math.random() * 900);
  const prefixes = ['深夜潜水员', '图书馆游民', '夜航船乘客', '角落思考者', '同频拾荒者'];
  const prefix = prefixes[num % prefixes.length];
  return `${prefix} #${num}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      paragraphId?: string;
      signalType?: string;
      content?: string;
      readerAlias?: string;
    };

    const paragraphId = body.paragraphId?.trim() || '';
    const signalType = (body.signalType?.trim() || 'resonance') as SignalType;

    if (!paragraphId) {
      return NextResponse.json({ error: '缺少必要参数 paragraphId' }, { status: 400 });
    }

    if (!VALID_SIGNALS.includes(signalType)) {
      return NextResponse.json({ error: '无效的信号类型 signalType' }, { status: 400 });
    }

    const existingParagraph = getParagraphById(paragraphId);
    if (!existingParagraph) {
      return NextResponse.json({ error: '目标段落不存在' }, { status: 404 });
    }

    const validation = validateCapsuleContent(body.content ?? '');
    if (!validation.ok) {
      return NextResponse.json(
        { error: validation.error, charCount: validation.charCount },
        { status: 400 }
      );
    }

    let readerAlias = body.readerAlias?.trim() || '';
    let isVerifiedZhihu = false;

    const authCookie = req.cookies.get('kanshan_zhihu_user')?.value;
    if (authCookie) {
      try {
        const parsed = JSON.parse(authCookie) as ZhihuCookieUser;
        if (parsed.badge || parsed.name) {
          readerAlias = parsed.badge
            ? `知乎 · ${parsed.badge}`
            : `知乎用户 · ${parsed.name}`;
          isVerifiedZhihu = true;
        }
      } catch {
        // ignore invalid cookie
      }
    }

    if (!readerAlias) {
      readerAlias = buildDefaultAlias();
    }

    const capsule = createTimeCapsule({
      paragraphId,
      signalType,
      content: validation.cleaned,
      readerAlias: readerAlias.slice(0, 40),
      isVerifiedZhihu,
    });

    const updatedParagraph = incrementParagraphSignal(paragraphId, signalType) ?? existingParagraph;
    const capsules = getCapsulesByParagraph(paragraphId, 30);

    return NextResponse.json({
      capsule,
      capsules,
      paragraph: updatedParagraph,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `封存时间胶囊失败：${err instanceof Error ? err.message : '未知错误'}`,
      },
      { status: 500 }
    );
  }
}
