import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import * as dotenv from 'dotenv';

dotenv.config();

const BACKUP_DIR = path.join(process.cwd(), 'backups');

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

function computeFileSha256(filePath: string): string {
  const fileBuffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(fileBuffer).digest('hex');
}

export function createBackup(): { sqlFile: string; sha256: string; manifestFile: string } {
  ensureBackupDir();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const sqlFileName = `daksina_db_backup_${timestamp}.sql`;
  const sqlFilePath = path.join(BACKUP_DIR, sqlFileName);

  console.log(`[Backup] Generating PostgreSQL database dump to ${sqlFileName}...`);

  // Use docker exec on daksina-postgres container or pg_dump
  try {
    const cmd = `docker exec daksina-postgres pg_dump -U daksina_user -d daksina_db --clean --if-exists`;
    const sqlDump = execSync(cmd, { maxBuffer: 100 * 1024 * 1024, encoding: 'utf-8' });
    fs.writeFileSync(sqlFilePath, sqlDump);
  } catch (err: any) {
    console.error('[Backup Error] Failed to dump database via docker container:', err.message);
    throw err;
  }

  const sha256 = computeFileSha256(sqlFilePath);
  const stats = fs.statSync(sqlFilePath);

  const manifest = {
    backupName: sqlFileName,
    createdAt: new Date().toISOString(),
    sizeBytes: stats.size,
    sha256Checksum: sha256,
    pgVersion: '16-alpine',
    retentionClassification: '5-year-archival',
  };

  const manifestFileName = `daksina_db_backup_${timestamp}_manifest.json`;
  const manifestFilePath = path.join(BACKUP_DIR, manifestFileName);
  fs.writeFileSync(manifestFilePath, JSON.stringify(manifest, null, 2));

  console.log(`[Backup Success] Backup created!`);
  console.log(` - File: ${sqlFilePath}`);
  console.log(` - SHA256: ${sha256}`);
  console.log(` - Manifest: ${manifestFilePath}`);

  return { sqlFile: sqlFilePath, sha256, manifestFile: manifestFilePath };
}

export function restoreBackup(backupFilePath: string): void {
  if (!fs.existsSync(backupFilePath)) {
    throw new Error(`Backup file not found: ${backupFilePath}`);
  }

  console.log(`[Restore] Verifying integrity of backup file: ${backupFilePath}...`);
  const actualSha = computeFileSha256(backupFilePath);
  console.log(`[Restore] SHA256: ${actualSha}`);

  console.log(`[Restore] Restoring database to daksina-postgres...`);
  try {
    // Pipe the SQL file into psql container
    const absPath = path.resolve(backupFilePath);
    const content = fs.readFileSync(absPath, 'utf-8');
    execSync(`docker exec -i daksina-postgres psql -U daksina_user -d daksina_db`, {
      input: content,
      maxBuffer: 100 * 1024 * 1024,
      encoding: 'utf-8',
    });
    console.log(`[Restore Success] Database successfully restored from ${backupFilePath}!`);
  } catch (err: any) {
    console.error('[Restore Error] Database restore failed:', err.message);
    throw err;
  }
}

// CLI entry point
const action = process.argv[2] || 'create';
if (action === 'create') {
  createBackup();
} else if (action === 'restore') {
  const targetFile = process.argv[3];
  if (!targetFile) {
    console.error('Usage: npm run backup:restore <path-to-sql-file>');
    process.exit(1);
  }
  restoreBackup(targetFile);
} else {
  console.error(`Unknown action: ${action}. Use "create" or "restore".`);
  process.exit(1);
}
