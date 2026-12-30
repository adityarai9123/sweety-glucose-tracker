export class MigrationError extends Error {}

export function pendingMigrations(files, applied) {
  const versions = new Set();
  const migrations = files.map(file => {
    const version = /^(\d{3})_[a-z0-9_]+\.sql$/.exec(file)?.[1];
    if (!version || version === '000') {
      throw new MigrationError('Expected NNN_description.sql with versions starting at 001.');
    }
    if (versions.has(version)) throw new MigrationError('Duplicate migration version ' + version);
    versions.add(version);
    return { version, file };
  });

  for (const version of applied) {
    if (!versions.has(version)) throw new MigrationError('An applied migration is missing on disk.');
  }
  for (const [index, { version }] of migrations.entries()) {
    const expected = String(index + 1).padStart(3, '0');
    if (version !== expected) throw new MigrationError('Missing migration version ' + expected);
    if (index < applied.size && !applied.has(version)) {
      throw new MigrationError('Cannot backfill historical migration ' + version);
    }
  }
  return migrations.slice(applied.size);
}
