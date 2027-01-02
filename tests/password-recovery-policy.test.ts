import { describe, expect, it } from 'vitest';
import { generateRecoveryCode, recoveryCodeDigest, recoveryPasswordError } from '@/services/password-recovery-policy';
import { AuthInputError, readAuthBody } from '@/services/auth-request';

describe('password recovery input policy', () => {
  it('accepts copied codes with whitespace and case changes, but not incomplete codes', () => {
    const code = generateRecoveryCode();
    expect(recoveryCodeDigest(code)).toMatch(/^[0-9a-f]{64}$/);
    expect(recoveryCodeDigest('  ' + code.toLowerCase() + '\n')).toBe(recoveryCodeDigest(code));
    expect(recoveryCodeDigest(code.slice(0, -1))).toBeNull();
    expect(recoveryCodeDigest('DKR-INVALID')).toBeNull();
    expect(recoveryCodeDigest('a'.repeat(101))).toBeNull();
  });
  it('enforces password policy and the bcrypt input byte limit', () => {
    expect(recoveryPasswordError('A-new-Password-2027!')).toBeNull();
    expect(recoveryPasswordError('short')).toBeTruthy();
    expect(recoveryPasswordError('a'.repeat(20))).toBeTruthy();
    expect(recoveryPasswordError('Aa1!' + 'é'.repeat(35))).toBeTruthy();
  });
  it('rejects oversized JSON without relying on Content-Length', async () => {
    await expect(readAuthBody(new Request('https://example.com', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'x'.repeat(5000) }),
    }))).rejects.toBeInstanceOf(AuthInputError);
  });
  it.each(['null', '[]', '{bad json'])('rejects invalid JSON objects: %s', async body => {
    await expect(readAuthBody(new Request('https://example.com', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    }))).rejects.toBeInstanceOf(AuthInputError);
  });
});
