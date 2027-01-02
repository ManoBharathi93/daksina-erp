export function assertMigrationHistory(
  expected: Array<{ when: number; tag: string }>,
  applied: Array<{ created_at: number | string }>,
): void {
  if (!applied.length) return;
  const timestamps = new Set(applied.map(row => Number(row.created_at)));
  const newest = Math.max(...timestamps);
  if (!expected.length || newest > Math.max(...expected.map(entry => entry.when))) {
    throw new Error('Database migration history is newer than this checkout. Sync the correct source before migrating.');
  }
  const skipped = expected.filter(entry => entry.when <= newest && !timestamps.has(entry.when));
  if (skipped.length) {
    throw new Error('Migration history is missing earlier entries: ' + skipped.map(entry => entry.tag).join(', ')
      + '. Stop and reconcile this installation with its backup; no migrations were run. See docs/SOURCE-SYNC.md.');
  }
}
