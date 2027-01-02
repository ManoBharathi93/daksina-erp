import { NextRequest, NextResponse } from 'next/server';
import { isTrustedMutationRequest } from '@/services/request-security';
import { AuthService, SESSION_COOKIE_NAME } from '@/services/auth';

const PASSWORD_CHANGE_ALLOWED_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/auth/change-password',
  '/api/auth/recover-password',
  '/api/health',
]);

export async function proxy(request: NextRequest) {
  const trusted = isTrustedMutationRequest({
    method: request.method,
    origin: request.headers.get('origin'),
    secFetchSite: request.headers.get('sec-fetch-site'),
    host: request.headers.get('host'),
    forwardedHost: request.headers.get('x-forwarded-host'),
    forwardedProto: request.headers.get('x-forwarded-proto'),
    requestProtocol: request.nextUrl.protocol,
    configuredOrigin: process.env.PUBLIC_APP_ORIGIN,
  });
  if (!trusted) {
    return NextResponse.json({ error: 'Cross-site request rejected.' }, { status: 403 });
  }

  if (
    request.cookies.has(SESSION_COOKIE_NAME)
    && !PASSWORD_CHANGE_ALLOWED_PATHS.has(request.nextUrl.pathname)
  ) {
    const session = await AuthService.getSession();
    if (session?.mustChangePassword) {
      return NextResponse.json(
        { error: 'Password change required before continuing.', passwordChangeRequired: true },
        { status: 428 },
      );
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: '/api/:path*',
};
