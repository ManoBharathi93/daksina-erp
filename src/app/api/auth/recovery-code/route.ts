import { NextRequest, NextResponse } from 'next/server';
import { AuthService } from '@/services/auth';
import { AuthInputError, readAuthBody } from '@/services/auth-request';
import { clientIp } from '@/services/login-rate-limit';
import { issueRecoveryCode, recoveryCodeStatus, RecoveryRateLimitError, reserveRecoveryAttempt } from '@/services/password-recovery';
import { SAVED_RECOVERY_LIFETIME_MS } from '@/services/password-recovery-policy';

export async function GET() {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  try {
    return NextResponse.json({ username: session.username, ...await recoveryCodeStatus(session.userId) });
  } catch {
    return NextResponse.json({ error: 'Recovery status is temporarily unavailable.' }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  const session = await AuthService.getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  try {
    const { currentPassword } = await readAuthBody(req);
    if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 256) {
      throw new AuthInputError('Enter your current password.');
    }
    await reserveRecoveryAttempt(session.username, clientIp(req.headers), 'issue');
    const auth = await AuthService.authenticate(session.username, currentPassword);
    if (!auth.success || auth.user?.id !== session.userId) {
      return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });
    }
    const recovery = await issueRecoveryCode(session.userId, auth.user.passwordHash, SAVED_RECOVERY_LIFETIME_MS);
    return NextResponse.json(recovery, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof RecoveryRateLimitError) return NextResponse.json({ error: error.message }, {
      status: 429, headers: { 'Retry-After': String(error.retryAfterSeconds) },
    });
    if (error instanceof AuthInputError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('[Recovery Code] Unable to issue recovery code.');
    return NextResponse.json({ error: 'Could not create a recovery code. Sign in again and retry.' }, { status: 503 });
  }
}
