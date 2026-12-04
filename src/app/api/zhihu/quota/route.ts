import { NextResponse } from 'next/server';
import { fetchZhihuQuota, getZhihuAccessSecret } from '@/lib/zhihu';

export async function GET() {
  const secret = getZhihuAccessSecret();
  if (!secret) {
    return NextResponse.json({
      configured: false,
      quotas: [],
      error: 'ZHIHU_ACCESS_SECRET_MISSING',
    });
  }

  try {
    const quotas = await fetchZhihuQuota(
      ['global_search', 'zhihu_search', 'zhida_openai', 'hot_list'],
      secret
    );
    return NextResponse.json({
      configured: true,
      quotas,
    });
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        quotas: [],
        error: err instanceof Error ? err.message : 'QUOTA_FETCH_FAILED',
      },
      { status: 502 }
    );
  }
}
