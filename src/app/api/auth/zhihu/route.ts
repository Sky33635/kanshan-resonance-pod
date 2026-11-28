import { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME = 'kanshan_zhihu_user';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const action = sp.get('action') || 'status';
  const code = sp.get('code');

  const clientId = process.env.ZHIHU_CLIENT_ID?.trim();
  const clientSecret = process.env.ZHIHU_CLIENT_SECRET?.trim();
  const redirectUri =
    process.env.ZHIHU_OAUTH_REDIRECT_URI?.trim() || 'http://localhost:3000/api/auth/zhihu';
  const oauthConfigured = Boolean(clientId && clientSecret);

  if (action === 'logout') {
    const res = NextResponse.json({ ok: true, authenticated: false });
    res.cookies.delete(COOKIE_NAME);
    return res;
  }

  if (action === 'login') {
    if (!oauthConfigured) {
      return NextResponse.json(
        {
          error:
            '未配置 ZHIHU_CLIENT_ID / ZHIHU_CLIENT_SECRET，请在 .env.local 填写知乎 OAuth 2.0 凭证后重试。',
          oauthConfigured: false,
        },
        { status: 400 }
      );
    }

    const authorizeUrl = new URL('https://oauth.zhihu.com/oauth/authorize');
    authorizeUrl.searchParams.set('client_id', clientId!);
    authorizeUrl.searchParams.set('redirect_uri', redirectUri);
    authorizeUrl.searchParams.set('response_type', 'code');
    authorizeUrl.searchParams.set('scope', 'read_user');
    return NextResponse.redirect(authorizeUrl.toString());
  }

  if (code) {
    if (!oauthConfigured) {
      return NextResponse.json(
        {
          error: '收到授权码但未配置 ZHIHU_CLIENT_ID / ZHIHU_CLIENT_SECRET，无法换取令牌。',
          oauthConfigured: false,
        },
        { status: 400 }
      );
    }

    try {
      const tokenRes = await fetch('https://oauth.zhihu.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grant_type: 'authorization_code',
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          code,
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (!tokenRes.ok) {
        return NextResponse.json(
          { error: `知乎 OAuth 换取令牌失败（HTTP ${tokenRes.status}）` },
          { status: 502 }
        );
      }

      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenJson.access_token) {
        return NextResponse.json(
          { error: '知乎 OAuth 响应缺少 access_token' },
          { status: 502 }
        );
      }

      const profileRes = await fetch('https://openapi.zhihu.com/openapi/me', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        signal: AbortSignal.timeout(5000),
      });

      const profile = profileRes.ok
        ? ((await profileRes.json()) as { name?: string; headline?: string })
        : {};

      const userPayload = {
        name: profile.name || '知乎认证用户',
        badge: profile.headline || '已同步知乎领域标签',
      };

      const res = NextResponse.redirect(new URL('/', req.url));
      res.cookies.set(COOKIE_NAME, JSON.stringify(userPayload), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    } catch (err) {
      return NextResponse.json(
        {
          error: `知乎 OAuth 回调处理失败：${err instanceof Error ? err.message : '网络错误'}`,
        },
        { status: 502 }
      );
    }
  }

  // Default: action === 'status'
  const rawCookie = req.cookies.get(COOKIE_NAME)?.value;
  let user: { name: string; badge: string } | null = null;
  if (rawCookie) {
    try {
      const parsed = JSON.parse(rawCookie) as { name?: string; badge?: string };
      if (parsed.name) {
        user = {
          name: parsed.name,
          badge: parsed.badge || '知乎认证答主',
        };
      }
    } catch {
      user = null;
    }
  }

  return NextResponse.json({
    authenticated: Boolean(user),
    user,
    oauthConfigured,
  });
}
