import { NextRequest, NextResponse } from 'next/server';
import { AuthInputError, readAuthBody } from '@/services/auth-request';
import { clientIp } from '@/services/login-rate-limit';
import { RecoveryRateLimitError, resetPasswordWithRecovery } from '@/services/password-recovery';
import { recoveryPasswordError } from '@/services/password-recovery-policy';

export async function POST(req: NextRequest) {
  try {
    const { username, recoveryCode, newPassword, confirmPassword } = await readAuthBody(req);
    if (typeof username !== 'string' || !username.trim() || username.length > 100
      || typeof recoveryCode !== 'string' || recoveryCode.length > 100
      || typeof newPassword !== 'string' || typeof confirmPassword !== 'string') {
      throw new AuthInputError('Enter your username, recovery code and new password.');
    }
    if (newPassword !== confirmPassword) throw new AuthInputError('New passwords do not match.');
    const invalidPassword = recoveryPasswordError(newPassword);
    if (invalidPassword) throw new AuthInputError(invalidPassword);
    const recovered = await resetPasswordWithRecovery({
      username, code: recoveryCode, newPassword, ipAddress: clientIp(req.headers),
    });
    if (!recovered) return NextResponse.json({
      error: 'Invalid or expired recovery details. Check your username and code, or contact your administrator.',
    }, { status: 400 });
    return NextResponse.json({
      success: true, message: 'Password reset. Sign in with your new password, then save a new recovery code.',
    });
  } catch (error) {
    if (error instanceof RecoveryRateLimitError) return NextResponse.json({ error: error.message }, {
      status: 429, headers: { 'Retry-After': String(error.retryAfterSeconds) },
    });
    if (error instanceof AuthInputError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('[Password Recovery] Unable to complete recovery.');
    return NextResponse.json({ error: 'Recovery is temporarily unavailable. Please try again later.' }, { status: 503 });
  }
}
