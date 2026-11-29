import { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME = 'kanshan_zhihu_user';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const action = sp.get('action') || 'status';
  // Official Zhihu OAuth実測 callback uses `authorization_code`, fallback to `code`
  const authCode = sp.get('authorization_code') || sp.get('code');

  const appId =
    process.env.ZHIHU_OAUTH_APP_ID?.trim() || process.env.ZHIHU_CLIENT_ID?.trim();
  const appKey =
    process.env.ZHIHU_OAUTH_APP_KEY?.trim() || process.env.ZHIHU_CLIENT_SECRET?.trim();
  const redirectUri =
    process.env.ZHIHU_OAUTH_REDIRECT_URI?.trim() || 'http://localhost:3000/api/auth/zhihu';
  const oauthConfigured = Boolean(appId && appKey);

  if (action === 'logout') {
    const res = NextResponse.json({ ok: true, authenticated: false });
    res.cookies.delete(COOKIE_NAME);
    return res;
  }

  if (action === 'demo_login') {
    if (oauthConfigured) {
      return NextResponse.json(
        {
          error: '已配置知乎 OAuth 凭证，请使用官方知乎授权登录。',
          oauthConfigured: true,
        },
        { status: 400 }
      );
    }

    const userPayload = {
      name: '知乎体验用户',
      badge: '演示模式已授权',
    };
    const res = NextResponse.json({
      ok: true,
      authenticated: true,
      user: userPayload,
      oauthConfigured: false,
    });
    res.cookies.set(COOKIE_NAME, JSON.stringify(userPayload), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  }

  if (action === 'login') {
    if (!oauthConfigured) {
      return NextResponse.json(
        {
          error:
            '未配置知乎 OAuth 凭证（ZHIHU_OAUTH_APP_ID / ZHIHU_OAUTH_APP_KEY），请在 .env.local 填写后重试。',
          oauthConfigured: false,
        },
        { status: 400 }
      );
    }

    const authorizeUrl = new URL('https://openapi.zhihu.com/authorize');
    authorizeUrl.searchParams.set('redirect_uri', redirectUri);
    authorizeUrl.searchParams.set('app_id', appId!);
    authorizeUrl.searchParams.set('response_type', 'code');
    return NextResponse.redirect(authorizeUrl.toString());
  }

  if (authCode) {
    if (!oauthConfigured) {
      return NextResponse.json(
        {
          error: '收到授权码但未配置 ZHIHU_OAUTH_APP_ID / ZHIHU_OAUTH_APP_KEY，无法换取令牌。',
          oauthConfigured: false,
        },
        { status: 400 }
      );
    }

    try {
      const formBody = new URLSearchParams({
        app_id: appId!,
        app_key: appKey!,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
        code: authCode,
      });

      const tokenRes = await fetch('https://openapi.zhihu.com/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody.toString(),
        signal: AbortSignal.timeout(6000),
      });

      if (!tokenRes.ok) {
        return NextResponse.json(
          { error: `知乎 OAuth 换取令牌失败（HTTP ${tokenRes.status}）` },
          { status: 502 }
        );
      }

      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        code?: number;
      };
      if (!tokenJson.access_token) {
        return NextResponse.json(
          { error: '知乎 OAuth 响应缺少 access_token' },
          { status: 502 }
        );
      }

      const profileRes = await fetch('https://openapi.zhihu.com/user', {
        method: 'GET',
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        signal: AbortSignal.timeout(6000),
      });

      const profile = profileRes.ok
        ? ((await profileRes.json()) as {
            uid?: number | string;
            fullname?: string;
            headline?: string;
            code?: number;
          })
        : {};

      if (!profile.fullname && !profile.uid) {
        return NextResponse.json(
          { error: '知乎用户信息接口未返回有效身份信息' },
          { status: 502 }
        );
      }

      const userPayload = {
        name: profile.fullname || '知乎认证用户',
        badge: profile.headline || '已同步知乎身份',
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
