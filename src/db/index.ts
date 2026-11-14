import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import * as dotenv from 'dotenv';

dotenv.config();

const connectionString =
  process.env.DATABASE_URL || 'postgresql://daksina_user:daksina_pass@localhost:5433/daksina_db';

// Node pg connection pool with strict bounds for local and production stability
const pool = new Pool({
  connectionString,
  max: Math.max(1, Math.min(20, Number(process.env.DATABASE_POOL_MAX) || 20)),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[Database Pool Error]: Unexpected error on idle client', err);
});

export const db = drizzle(pool, { schema });
export { pool };
