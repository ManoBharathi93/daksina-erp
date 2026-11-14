import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { db, pool } from './index';
import path from 'path';

export async function runMigrations() {
  console.log('[Migration] Starting database migration...');
  const migrationsFolder = path.join(process.cwd(), 'drizzle', 'migrations');
  
  try {
    await migrate(db, { migrationsFolder });
    console.log('[Migration] All migrations applied successfully!');
  } catch (error) {
    console.error('[Migration Error] Failed to apply migrations:', error);
    throw error;
  }
}

// Allow standalone execution: npx tsx src/db/migrate.ts
if (require.main === module || process.argv[1]?.includes('migrate.ts')) {
  runMigrations()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error(err);
      await pool.end();
      process.exit(1);
    });
}
