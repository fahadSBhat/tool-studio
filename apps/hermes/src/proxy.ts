import { HTTP_CONSTANTS } from '@studio/themis';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { getEnvs } from '@/config';

const splitCookie = (setCookie: string) => {
  const pair = setCookie.split(';', 1)[0] ?? '';
  const index = pair.indexOf('=');
  return { name: pair.slice(0, index), value: pair.slice(index + 1) };
};

export async function proxy(request: NextRequest) {
  const { accessTokenCookieName, refreshTokenCookieName, apiHost } = getEnvs();
  const hasAccess = request.cookies.has(accessTokenCookieName);
  const refreshToken = request.cookies.get(refreshTokenCookieName)?.value;
  if (hasAccess || !refreshToken) return NextResponse.next();

  const refreshed = await fetch(`${apiHost}${HTTP_CONSTANTS.refreshPath}`, {
    method: 'POST',
    headers: { Cookie: `${refreshTokenCookieName}=${refreshToken}` },
  }).catch(() => undefined);
  if (!refreshed?.ok) return NextResponse.next();

  const setCookies = refreshed.headers.getSetCookie();
  for (const setCookie of setCookies) {
    const { name, value } = splitCookie(setCookie);
    request.cookies.set(name, value);
  }
  const response = NextResponse.next({ request });
  for (const setCookie of setCookies) response.headers.append('set-cookie', setCookie);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
