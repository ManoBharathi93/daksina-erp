import { eq } from 'drizzle-orm';
import { db, pool } from '../src/db';
import { sessions, users } from '../src/db/schema';
import { AuthService } from '../src/services/auth';

async function resetUserPassword() {
  const username = process.env.RESET_USERNAME?.trim();
  const password = process.env.RESET_PASSWORD || '';
  if (!username) throw new Error('RESET_USERNAME is required.');
  if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    throw new Error('RESET_PASSWORD must be at least 12 characters with upper, lower, numeric, and special characters.');
  }
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
  if (!user) throw new Error(`User ${username} was not found.`);
  const passwordHash = await AuthService.hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.update(users).set({
      passwordHash,
      isActive: true,
      mustChangePassword: true,
      passwordChangedAt: null,
      updatedAt: new Date(),
    }).where(eq(users.id, user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
  });
  console.log(`[Password Reset] ${username} is active, has a new password, and must change it after sign-in.`);
}

resetUserPassword()
  .then(() => pool.end())
  .catch(async (error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Password reset failed.');
    await pool.end();
    process.exitCode = 1;
  });
