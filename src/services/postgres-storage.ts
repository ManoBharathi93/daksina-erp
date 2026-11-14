import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { pool } from '@/db';
import type { StorageMetadata, StorageProvider } from './storage';

export class TrialStorageLimitError extends Error {}
type FileRow = { key: string; size_bytes: number; mime_type: string; sha256: string; updated_at: Date; content: Buffer };
const metadata = (row: FileRow): StorageMetadata => ({ key: row.key, sizeBytes: row.size_bytes, mimeType: row.mime_type, sha256: row.sha256, lastModified: row.updated_at });

/** Bounded database storage for small trials. Access remains behind the existing authenticated routes. */
export class PostgresStorageProvider implements StorageProvider {
  constructor(private database: Pool = pool, private maxBytes = 100 * 1024 * 1024) {}
  computeSha256(buffer: Buffer) { return crypto.createHash('sha256').update(buffer).digest('hex'); }
  async healthCheck() { await this.database.query('SELECT key FROM trial_files LIMIT 0'); }
  async saveFile(key: string, buffer: Buffer, mimeType: string): Promise<StorageMetadata> {
    if (!key || key.length > 1024) throw new Error('Invalid storage key.');
    if (buffer.length > 10 * 1024 * 1024) throw new TrialStorageLimitError('File exceeds the 10 MB upload limit.');
    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      // Serializes writes/deletes across app instances so concurrent uploads cannot bypass the quota.
      await client.query('SELECT pg_advisory_xact_lock(18470271)');
      const result = await client.query<{ used: string; previous: string; database_size: string }>(`SELECT COALESCE(sum(size_bytes), 0) AS used,
        COALESCE(sum(size_bytes) FILTER (WHERE key = $1), 0) AS previous,
        pg_database_size(current_database()) AS database_size FROM trial_files`, [key]);
      const usage = result.rows[0];
      if (Number(usage.used) - Number(usage.previous) + buffer.length > this.maxBytes || Number(usage.database_size) >= 800 * 1024 * 1024) {
        throw new TrialStorageLimitError('Trial upload storage is full. Ask your administrator to export the trial data and arrange more capacity.');
      }
      const saved = await client.query<FileRow>(`INSERT INTO trial_files (key, content, size_bytes, mime_type, sha256)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (key) DO UPDATE SET content = EXCLUDED.content,
        size_bytes = EXCLUDED.size_bytes, mime_type = EXCLUDED.mime_type, sha256 = EXCLUDED.sha256, updated_at = now()
        RETURNING key, size_bytes, mime_type, sha256, updated_at`, [key, buffer, buffer.length, mimeType, this.computeSha256(buffer)]);
      await client.query('COMMIT');
      return metadata(saved.rows[0]);
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
  async readFile(key: string) {
    const result = await this.database.query<FileRow>('SELECT * FROM trial_files WHERE key = $1', [key]);
    const row = result.rows[0];
    if (!row) throw new Error('File not found.');
    if (this.computeSha256(row.content) !== row.sha256) throw new Error('Stored file integrity check failed.');
    return { buffer: row.content, metadata: metadata(row) };
  }
  async getMetadata(key: string) {
    const result = await this.database.query<FileRow>('SELECT key, size_bytes, mime_type, sha256, updated_at FROM trial_files WHERE key = $1', [key]);
    if (!result.rows[0]) throw new Error('File not found.');
    return metadata(result.rows[0]);
  }
  async exists(key: string) {
    const result = await this.database.query('SELECT key FROM trial_files WHERE key = $1', [key]);
    return result.rows.length > 0;
  }
  async deleteFile(key: string) {
    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(18470271)');
      await client.query('DELETE FROM trial_files WHERE key = $1', [key]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
}
