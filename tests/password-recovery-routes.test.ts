import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/services/password-recovery', () => ({
  resetPasswordWithRecovery: vi.fn(),
  issueRecoveryCode: vi.fn(),
  reserveRecoveryAttempt: vi.fn(),
  recoveryCodeStatus: vi.fn(),
  RecoveryRateLimitError: class extends Error {
    constructor(public retryAfterSeconds: number) { super('Too many recovery attempts.'); }
  },
}));
vi.mock('@/services/auth', () => ({ AuthService: { getSession: vi.fn(), authenticate: vi.fn() } }));
import { POST as recover } from '@/app/api/auth/recover-password/route';
import { POST as issue, GET as status } from '@/app/api/auth/recovery-code/route';
import { AuthService } from '@/services/auth';
import { resetPasswordWithRecovery, issueRecoveryCode, RecoveryRateLimitError } from '@/services/password-recovery';

function request(path: string, body: unknown) {
  return new NextRequest('https://erp.example.com/api/auth/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}
const validForm = { username: 'admin', recoveryCode: 'private-code', newPassword: 'New-Password-2027!', confirmPassword: 'New-Password-2027!' };

describe('password recovery route authorization', () => {
  beforeEach(() => vi.resetAllMocks());
  it('rejects issuing or inspecting codes without a session', async () => {
    vi.mocked(AuthService.getSession).mockResolvedValue(null);
    expect((await issue(request('recovery-code', { currentPassword: 'anything' }))).status).toBe(401);
    expect((await status()).status).toBe(401);
    expect(issueRecoveryCode).not.toHaveBeenCalled();
  });
  it('does not call recovery with mismatched passwords or invalid JSON objects', async () => {
    expect((await recover(request('recover-password', { ...validForm, confirmPassword: 'other' }))).status).toBe(400);
    expect((await recover(request('recover-password', null))).status).toBe(400);
    expect(resetPasswordWithRecovery).not.toHaveBeenCalled();
  });
  it('returns the same generic response for invalid recovery details', async () => {
    vi.mocked(resetPasswordWithRecovery).mockResolvedValue(false);
    const response = await recover(request('recover-password', validForm));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/^Invalid or expired recovery details/);
  });
  it('does not automatically log in or issue a session cookie after recovery', async () => {
    vi.mocked(resetPasswordWithRecovery).mockResolvedValue(true);
    const response = await recover(request('recover-password', validForm));
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toBeNull();
  });
  it('reports throttling with Retry-After', async () => {
    vi.mocked(resetPasswordWithRecovery).mockRejectedValue(new RecoveryRateLimitError(90));
    const response = await recover(request('recover-password', validForm));
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('90');
  });
});
