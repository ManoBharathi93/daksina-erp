import { timingSafeEqual } from 'node:crypto';
import { and, eq, isNull, lt, sql } from 'drizzle-orm';
import { db } from '@/db';
import { passwordRecoveryAttempts, passwordRecoveryCodes, sessions, users } from '@/db/schema';
import { AuthService } from './auth';
import { AuditService } from './audit';
import { digestRecoveryValue, generateRecoveryCode, recoveryCodeDigest, recoveryPasswordError } from './password-recovery-policy';

const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

export class RecoveryRateLimitError extends Error {
  constructor(public retryAfterSeconds: number) {
    super('Too many recovery attempts. Please wait before trying again.');
  }
}

// PostgreSQL counters survive restarts and are shared by all app instances.
export async function reserveRecoveryAttempt(username: string, ipAddress: string, purpose = 'reset'): Promise<void> {
  const now = new Date();
  const nextReset = new Date(now.getTime() + ATTEMPT_WINDOW_MS);
  const scopes = [
    { value: purpose + ':ip:' + ipAddress, limit: 30 },
    { value: purpose + ':account:' + username.trim().toLowerCase(), limit: 5 },
  ];
  const results = await db.transaction(async tx => {
    await tx.delete(passwordRecoveryAttempts).where(lt(passwordRecoveryAttempts.resetsAt, now));
    const counts = [];
    for (const scope of scopes) {
      const [row] = await tx.insert(passwordRecoveryAttempts).values({
        scopeHash: digestRecoveryValue(scope.value), attempts: 1, resetsAt: nextReset,
      }).onConflictDoUpdate({
        target: passwordRecoveryAttempts.scopeHash,
        set: { attempts: sql`${passwordRecoveryAttempts.attempts} + 1` },
      }).returning();
      counts.push({ ...row, limit: scope.limit });
    }
    return counts;
  });
  const blocked = results.find(row => row.attempts > row.limit);
  if (blocked) throw new RecoveryRateLimitError(Math.max(1, Math.ceil((blocked.resetsAt.getTime() - now.getTime()) / 1000)));
}

// Only a reauthenticated account owner or local server operator can issue codes.
// Bind issuance to the verified password version to reject concurrent resets.
export async function issueRecoveryCode(userId: string, expectedPasswordHash: string, lifetimeMs: number, issuedByServer = false) {
  const code = generateRecoveryCode();
  const expiresAt = new Date(Date.now() + lifetimeMs);
  const account = await db.transaction(async tx => {
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
    if (!user?.isActive || user.archivedAt || user.passwordHash !== expectedPasswordHash) throw new Error('Account authorization changed. Sign in again.');
    const values = {
      userId, codeHash: recoveryCodeDigest(code)!,
      passwordVersion: digestRecoveryValue(user.passwordHash), expiresAt, createdAt: new Date(),
    };
    await tx.insert(passwordRecoveryCodes).values(values).onConflictDoUpdate({
      target: passwordRecoveryCodes.userId, set: values,
    });
    return { username: user.username, fullName: user.fullName };
  });
  await AuditService.log({
    actorId: userId, actorName: account.fullName, action: 'RECOVERY_CODE_ISSUED',
    entityType: 'users', entityId: userId,
    reason: issuedByServer ? 'Server operator issued a temporary recovery code; previous codes replaced.'
      : 'Account owner issued a saved recovery code after password verification; previous codes replaced.',
  });
  return { username: account.username, code, expiresAt };
}

export async function recoveryCodeStatus(userId: string) {
  const [record] = await db.select({ code: passwordRecoveryCodes, passwordHash: users.passwordHash })
    .from(passwordRecoveryCodes).innerJoin(users, eq(users.id, passwordRecoveryCodes.userId))
    .where(and(eq(users.id, userId), eq(users.isActive, true), isNull(users.archivedAt)));
  const valid = !!record && record.code.expiresAt.getTime() > Date.now()
    && record.code.passwordVersion === digestRecoveryValue(record.passwordHash);
  return { hasRecoveryCode: valid, expiresAt: valid ? record.code.expiresAt : null };
}

export async function resetPasswordWithRecovery(input: {
  username: string; code: string; newPassword: string; ipAddress: string;
}): Promise<boolean> {
  const username = input.username.trim();
  if (!username || username.length > 100) throw new Error('A username is required.');
  const passwordError = recoveryPasswordError(input.newPassword);
  if (passwordError) throw new Error(passwordError);
  await reserveRecoveryAttempt(username, input.ipAddress);
  const presentedHash = recoveryCodeDigest(input.code);
  const recovered = await db.transaction(async tx => {
    const [user] = await tx.select().from(users)
      .where(and(eq(users.username, username), eq(users.isActive, true), isNull(users.archivedAt))).for('update');
    const [saved] = await tx.select().from(passwordRecoveryCodes)
      .where(eq(passwordRecoveryCodes.userId, user?.id || '00000000-0000-0000-0000-000000000000'));
    if (!user || !saved || !presentedHash || saved.expiresAt.getTime() <= Date.now()
      || saved.passwordVersion !== digestRecoveryValue(user.passwordHash)
      || !/^[0-9a-f]{64}$/.test(saved.codeHash)
      || !timingSafeEqual(Buffer.from(saved.codeHash, 'hex'), Buffer.from(presentedHash, 'hex'))) return null;
    const passwordHash = await AuthService.hashPassword(input.newPassword);
    await tx.update(users).set({
      passwordHash, mustChangePassword: false, passwordChangedAt: new Date(), updatedAt: new Date(),
    }).where(eq(users.id, user.id));
    await tx.delete(passwordRecoveryCodes).where(eq(passwordRecoveryCodes.userId, user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    return { id: user.id, fullName: user.fullName };
  });
  if (!recovered) return false;
  await AuditService.log({
    actorId: recovered.id, actorName: recovered.fullName, action: 'PASSWORD_RECOVERED',
    entityType: 'users', entityId: recovered.id, ipAddress: input.ipAddress,
    reason: 'Password recovered using a single-use code; code and all sessions revoked.',
  });
  return true;
}
