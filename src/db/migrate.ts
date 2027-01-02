import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { db, pool } from './index';
import path from 'path';
import { readFile } from 'node:fs/promises';
import { assertMigrationHistory } from '../services/migration-history';

export async function runMigrations() {
  console.log('[Migration] Starting database migration...');
  const migrationsFolder = path.join(process.cwd(), 'drizzle', 'migrations');
  
  try {
    // Drizzle normally uses only the latest timestamp. A divergent local journal
    // could otherwise silently skip older GitHub migrations after a source sync.
    const existing = await pool.query("select to_regclass('drizzle.__drizzle_migrations') as relation");
    if (existing.rows[0].relation) {
      const journal = JSON.parse(await readFile(path.join(migrationsFolder, 'meta', '_journal.json'), 'utf8'));
      const applied = await pool.query('select created_at from drizzle.__drizzle_migrations');
      assertMigrationHistory(journal.entries, applied.rows);
    }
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
