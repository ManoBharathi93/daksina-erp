import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { assertMigrationHistory } from '@/services/migration-history';

describe('migration history after source synchronization', () => {
  const expected = [{ when: 100, tag: 'first' }, { when: 200, tag: 'second' }, { when: 400, tag: 'recovery' }];
  it('accepts fresh databases and complete prefixes', () => {
    expect(() => assertMigrationHistory(expected, [])).not.toThrow();
    expect(() => assertMigrationHistory(expected, [{ created_at: '100' }, { created_at: '200' }])).not.toThrow();
  });
  it('rejects missing older migrations masked by a newer local migration', () => {
    expect(() => assertMigrationHistory(expected, [{ created_at: 100 }, { created_at: 300 }])).toThrow('second');
  });
  it('rejects a checkout older than the database', () => {
    expect(() => assertMigrationHistory(expected, [{ created_at: 500 }])).toThrow('newer than this checkout');
  });
  it('keeps the complete upstream migration sequence and existing files', () => {
    const journal = JSON.parse(readFileSync('drizzle/migrations/meta/_journal.json', 'utf8'));
    expect(journal.entries).toHaveLength(20);
    expect(journal.entries[6].tag).toBe('0006_daily_progress_reports');
    expect(journal.entries[18].tag).toBe('0018_project_staff');
    expect(journal.entries[19].tag).toBe('0019_password_recovery');
    journal.entries.forEach((entry: { idx: number; tag: string; when: number }, index: number) => {
      expect(entry.idx).toBe(index);
      expect(existsSync('drizzle/migrations/' + entry.tag + '.sql')).toBe(true);
      if (index) expect(entry.when).toBeGreaterThan(journal.entries[index - 1].when);
    });
  });
});
