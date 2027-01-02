import { NextRequest, NextResponse } from 'next/server';
import { AuthService } from '@/services/auth';
import { AuditService } from '@/services/audit';
import { clientIp, loginRateLimiter } from '@/services/login-rate-limit';

export async function POST(req: NextRequest) {
  try {
    const contentLength = Number(req.headers.get('content-length') || 0);
    if (contentLength > 4096) {
      return NextResponse.json({ error: 'Login request is too large.' }, { status: 413 });
    }
    const body = await req.json();
    const { identifier, password } = body;

    if (
      typeof identifier !== 'string'
      || typeof password !== 'string'
      || !identifier
      || !password
      || identifier.length > 100
      || password.length > 256
    ) {
      return NextResponse.json(
        { error: 'Employee code / username and password are required.' },
        { status: 400 }
      );
    }

    const ip = clientIp(req.headers);
    const rateLimit = loginRateLimiter.check(ip, identifier.trim());
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many failed sign-in attempts. Try again later.' },
        { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) } },
      );
    }

    const authResult = await AuthService.authenticate(identifier, password);
    if (!authResult.success || !authResult.user) {
      loginRateLimiter.recordFailure(ip, identifier.trim());
      return NextResponse.json(
        { error: authResult.error || 'Invalid credentials.' },
        { status: 401 }
      );
    }

    loginRateLimiter.clearCredential(ip, identifier.trim());
    const userAgent = req.headers.get('user-agent') || 'Unknown';

    const protocol = (req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.nextUrl.protocol.replace(':', '')).toLowerCase();
    await AuthService.createSession(authResult.user.id, ip, userAgent, protocol === 'https');

    await AuditService.log({
      actorId: authResult.user.id,
      actorName: authResult.user.fullName,
      action: 'USER_LOGIN',
      entityType: 'users',
      entityId: authResult.user.id,
      reason: 'User authenticated successfully',
      ipAddress: ip,
    });

    return NextResponse.json({
      success: true,
      user: {
        id: authResult.user.id,
        username: authResult.user.username,
        fullName: authResult.user.fullName,
        role: authResult.user.role,
        employeeCode: authResult.user.employeeCode,
        mustChangePassword: authResult.user.mustChangePassword,
      },
    });
  } catch (error: any) {
    console.error('[Login API Error]', error);
    return NextResponse.json(
      { error: 'An unexpected server error occurred during login.' },
      { status: 500 }
    );
  }
}
