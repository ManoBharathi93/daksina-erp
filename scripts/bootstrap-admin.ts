import { eq } from 'drizzle-orm';
import { db, pool } from '../src/db';
import { users } from '../src/db/schema';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

async function bootstrapAdministrator() {
  const username = required('INITIAL_ADMIN_USERNAME');
  const fullName = required('INITIAL_ADMIN_FULL_NAME');
  const passwordHash = required('INITIAL_ADMIN_PASSWORD_HASH');

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);

  if (existing) {
    await db
      .update(users)
      .set({ fullName, passwordHash, role: 'owner_admin', isActive: true, updatedAt: new Date() })
      .where(eq(users.id, existing.id));
  } else {
    await db.insert(users).values({
      username,
      fullName,
      passwordHash,
      role: 'owner_admin',
      isActive: true,
    });
  }

  console.log('[Bootstrap] Administrator is ready.');
}

bootstrapAdministrator()
  .then(() => pool.end())
  .catch(async (error: unknown) => {
    console.error('[Bootstrap] Administrator setup failed.');
    await pool.end();
    throw error;
  });
