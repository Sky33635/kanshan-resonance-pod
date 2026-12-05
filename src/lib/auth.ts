import type { NextRequest } from 'next/server';

export const ZHIHU_AUTH_COOKIE_NAME = 'kanshan_zhihu_user';

export interface ZhihuSessionUser {
  uid: string;
  name: string;
  badge: string;
  isDemo: boolean;
}

export interface ArticleOwnerContext {
  ownerKey: string | null;
  isEphemeral: boolean;
  isDemo: boolean;
  authenticated: boolean;
  user: ZhihuSessionUser | null;
}

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

export function sanitizeClientSessionId(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || !SESSION_ID_RE.test(trimmed)) return null;
  return trimmed;
}

export function getZhihuSessionUser(req: NextRequest): ZhihuSessionUser | null {
  const rawCookie = req.cookies.get(ZHIHU_AUTH_COOKIE_NAME)?.value;
  if (!rawCookie) return null;

  try {
    const parsed = JSON.parse(rawCookie) as {
      uid?: string | number;
      name?: string;
      badge?: string;
      isDemo?: boolean;
    };
    if (!parsed.name) return null;

    const isDemo =
      parsed.isDemo === true ||
      parsed.uid === 'demo' ||
      parsed.badge === '演示模式已授权' ||
      parsed.badge === '评审测试账号' ||
      parsed.name === '知乎体验用户' ||
      parsed.name === '看山体验官';

    const uid =
      parsed.uid !== undefined && String(parsed.uid).trim()
        ? String(parsed.uid).trim()
        : isDemo
          ? 'demo'
          : parsed.name.trim();

    return {
      uid,
      name: parsed.name,
      badge: parsed.badge || (isDemo ? '演示模式已授权' : '知乎认证答主'),
      isDemo,
    };
  } catch {
    return null;
  }
}

export function resolveArticleOwnerContext(
  req: NextRequest,
  rawSessionId?: string | null
): ArticleOwnerContext {
  const user = getZhihuSessionUser(req);
  const sessionId = sanitizeClientSessionId(rawSessionId);

  if (user && !user.isDemo) {
    return {
      ownerKey: `zhihu:${user.uid}`,
      isEphemeral: false,
      isDemo: false,
      authenticated: true,
      user,
    };
  }

  if (user && user.isDemo) {
    return {
      ownerKey: sessionId ? `demo:${sessionId}` : null,
      isEphemeral: true,
      isDemo: true,
      authenticated: true,
      user,
    };
  }

  return {
    ownerKey: sessionId ? `guest:${sessionId}` : null,
    isEphemeral: true,
    isDemo: false,
    authenticated: false,
    user: null,
  };
}
