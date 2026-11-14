// Cloud startup must never reset an existing administrator's password or role.
import { sql } from 'drizzle-orm';
import { db, pool } from '../src/db';
import { users } from '../src/db/schema';

async function bootstrap() {
  await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(18470270)`);
    const [existing] = await tx.select({ id: users.id }).from(users).limit(1);
    if (existing) { console.log('Existing accounts preserved.'); return; }
    const username = process.env.INITIAL_ADMIN_USERNAME?.trim();
    const fullName = process.env.INITIAL_ADMIN_FULL_NAME?.trim();
    const passwordHash = process.env.INITIAL_ADMIN_PASSWORD_HASH;
    if (!username || !fullName || !passwordHash || !/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(passwordHash)) throw new Error('Configure initial administrator details and a bcrypt cost-12 password hash.');
    await tx.insert(users).values({ username, fullName, passwordHash, role: 'owner_admin', isActive: true, mustChangePassword: true });
    console.log('Initial administrator created; password change required on first login.');
  });
}
bootstrap().catch(() => { console.error('Trial administrator setup failed. Check configuration.'); process.exitCode = 1; }).finally(() => pool.end());
