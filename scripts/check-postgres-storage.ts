import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { pool } from '../src/db';
import { PostgresStorageProvider, TrialStorageLimitError } from '../src/services/postgres-storage';

// Isolated schema: never modifies actual stored files or operational tables.
const schema = 'storage_qa_' + randomUUID().replaceAll('-', '');
const testPool = new Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schema}` });
async function main() {
  await pool.query(`CREATE SCHEMA "${schema}"`);
  try {
    await testPool.query(await readFile('drizzle/migrations/0005_trial_file_storage.sql', 'utf8'));
    const storage = new PostgresStorageProvider(testPool, 100);
    await storage.healthCheck();
    const writes = await Promise.allSettled([storage.saveFile('first', Buffer.alloc(60, 1), 'image/jpeg'), storage.saveFile('second', Buffer.alloc(60, 2), 'application/pdf')]);
    assert.equal(writes.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(writes.filter(r => r.status === 'rejected' && r.reason instanceof TrialStorageLimitError).length, 1);
    const key = await storage.exists('first') ? 'first' : 'second';
    const before = await storage.readFile(key);
    assert.equal(before.buffer.length, 60);
    assert.equal(before.metadata.sha256, storage.computeSha256(before.buffer));
    await storage.saveFile(key, Buffer.alloc(20, 3), 'image/png');
    await storage.saveFile('third', Buffer.alloc(80, 4), 'application/pdf');
    assert.equal((await storage.getMetadata(key)).sizeBytes, 20);
    // New pool/provider simulates a web process restart; file bytes survive.
    const anotherPool = new Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schema}` });
    try { assert.deepEqual((await new PostgresStorageProvider(anotherPool).readFile(key)).buffer, Buffer.alloc(20, 3)); }
    finally { await anotherPool.end(); }
    await storage.deleteFile('third');
    assert.equal(await storage.exists('third'), false);
    await storage.deleteFile('third');
    await assert.rejects(storage.readFile('third'), /not found/);
    await storage.saveFile("quote'key", Buffer.alloc(10), 'image/png');
    assert.equal(await storage.exists("quote'key"), true);
    await assert.rejects(storage.saveFile('oversized', Buffer.alloc(10 * 1024 * 1024 + 1), 'image/png'), TrialStorageLimitError);
    await testPool.query('UPDATE trial_files SET sha256 = $1 WHERE key = $2', ['tampered', key]);
    await assert.rejects(storage.readFile(key), /integrity/);
    console.log('PASS: database uploads/downloads, metadata, restart persistence, concurrent quota enforcement, overwrite accounting, deletion, missing files, parameterized keys, size limits and integrity checks.');
  } finally { await testPool.end(); await pool.query(`DROP SCHEMA "${schema}" CASCADE`); }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
