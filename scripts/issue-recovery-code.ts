import { eq } from 'drizzle-orm';
import { db, pool } from '../src/db';
import { users } from '../src/db/schema';
import { issueRecoveryCode } from '../src/services/password-recovery';
import { SERVER_RECOVERY_LIFETIME_MS } from '../src/services/password-recovery-policy';

async function main() {
  const username = process.argv[2]?.trim();
  if (!username || username.length > 100) throw new Error('Usage: npm run user:recovery-code -- <username>');
  const [user] = await db.select().from(users).where(eq(users.username, username));
  if (!user?.isActive || user.archivedAt) throw new Error('Active account not found. Archived accounts cannot be recovered.');
  const result = await issueRecoveryCode(user.id, user.passwordHash, SERVER_RECOVERY_LIFETIME_MS, true);
  console.log('Username: ' + result.username);
  console.log('Single-use recovery code: ' + result.code);
  console.log('Expires: ' + result.expiresAt.toISOString() + ' (30 minutes)');
  console.log('Use Forgot password on the login screen. Share the code only with the verified account owner.');
  console.log('The password has not been changed. Previous recovery codes have been replaced.');
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Could not issue recovery code.');
  process.exitCode = 1;
}).finally(() => pool.end());
