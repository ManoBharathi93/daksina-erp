import { createHash, randomBytes } from 'node:crypto';

export const SAVED_RECOVERY_LIFETIME_MS = 365 * 24 * 60 * 60 * 1000;
export const SERVER_RECOVERY_LIFETIME_MS = 30 * 60 * 1000;

export function digestRecoveryValue(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function generateRecoveryCode(): string {
  return 'DKR-' + randomBytes(24).toString('hex').toUpperCase().match(/.{8}/g)!.join('-');
}

export function recoveryCodeDigest(code: string): string | null {
  if (code.length > 100) return null;
  const normalized = code.replace(/[\s-]/g, '').toUpperCase();
  return /^DKR[0-9A-F]{48}$/.test(normalized) ? digestRecoveryValue(normalized) : null;
}

export function recoveryPasswordError(password: string): string | null {
  if (password.length < 12) return 'Use at least 12 characters for the new password.';
  if (Buffer.byteLength(password, 'utf8') > 72) return 'Use a password no longer than 72 UTF-8 bytes.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return 'Include uppercase, lowercase, a number and a special character.';
  }
  return null;
}
