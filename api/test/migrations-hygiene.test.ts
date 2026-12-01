// Technical backbone review of 1 Dec 2026, §3 / §8 "migrations-hygiene" (docs/architecture/MIGRATIONS.md). Both engines.
//   * the committed manifest matches the folder: numbers unique and increasing, hashes unchanged (scripts/check-migrations.mjs);
//   * a checksum mismatch stops a production start and only warns elsewhere; `rebaseline` needs the typed confirmation
//     and leaves an audit row;
//   * a pending file numbered below the highest applied one is refused unless allowed;
//   * the backups of migration 355 live in the `archive` schema.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { migrate, migrationStatus, rebaseline, MigrationGuardError, migrationFiles, migrationChecksum, MIGRATIONS_DIR } from '../src/migrate.js';
// @ts-expect-error a plain ES module script without types
import { checkMigrations } from '../scripts/check-migrations.mjs';

describe('migrations hygiene', () => {
  it('the manifest matches the folder (unique, increasing, unchanged)', () => {
    const r = checkMigrations();
    expect(r.errors).toEqual([]);
    const nums = migrationFiles().map((f) => Number(f.slice(0, 3)));
    expect(new Set(nums).size).toBe(nums.length);
  });

  it('the lint catches an edited, a removed, a duplicate and a back-filled file', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-mig-'));
    try {
      for (const f of ['001_a.sql', '002_b.sql', '005_c.sql']) fs.writeFileSync(path.join(d, f), `-- ${f}\nSELECT 1;\n`);
      expect(checkMigrations({ folder: d, write: true }).errors).toEqual([]);
      fs.writeFileSync(path.join(d, '005_c.sql'), '-- edited\nSELECT 2;\n');
      fs.writeFileSync(path.join(d, '003_gap.sql'), 'SELECT 3;\n');
      fs.writeFileSync(path.join(d, '002_dup.sql'), 'SELECT 4;\n');
      const errs = checkMigrations({ folder: d }).errors.join('\n');
      expect(errs).toMatch(/005_c\.sql changed after it was merged/);
      expect(errs).toMatch(/003_gap\.sql: a new migration must be numbered above/);
      expect(errs).toMatch(/duplicate number 2/);
      fs.rmSync(path.join(d, '001_a.sql'));
      expect(checkMigrations({ folder: d }).errors.join('\n')).toMatch(/001_a\.sql is in the manifest but not in the folder/);
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });

  it('records a checksum for every applied file; a mismatch is refused in production and warns elsewhere; rebaseline is confirmed and audited', async () => {
    const { db } = await setup();
    const files = migrationFiles();
    const rows = (await db.query<{ version: string; checksum: string }>(`SELECT version, checksum FROM schema_migrations`)).rows;
    expect(rows.length).toBe(files.length);
    const first = files[0]!;
    expect(rows.find((r) => r.version === first)!.checksum).toBe(migrationChecksum(fs.readFileSync(path.join(MIGRATIONS_DIR, first), 'utf8')));
    await db.query(`UPDATE schema_migrations SET checksum = 'edited-after-apply' WHERE version = $1`, [first]);
    expect((await migrationStatus(db)).checksum_mismatch).toEqual([first]);
    await expect(migrate(db, { ...process.env, NODE_ENV: 'production' })).rejects.toMatchObject({ code: 'checksum_mismatch' });
    await expect(migrate(db, { ...process.env, NODE_ENV: 'development', MIGRATIONS_QUIET: '1' })).resolves.toEqual([]);   // dev: a warning only
    await expect(rebaseline(db, first, { typed: 'yes', by: 'test' })).rejects.toThrow(/Confirmation did not match/);
    const r = await rebaseline(db, first, { typed: `rebaseline ${first}`, by: 'test', reason: 'reviewed in test' });
    expect(r.changed).toBe(true);
    expect((await migrationStatus(db)).checksum_mismatch).toEqual([]);
    expect((await db.query(`SELECT 1 FROM schema_migration_events WHERE version = $1 AND action = 'rebaseline'`, [first])).rows.length).toBe(1);
    expect((await db.query(`SELECT 1 FROM admin_audit WHERE action = 'Migration rebaselined' AND target = $1`, [first])).rows.length).toBe(1);
    await expect(migrate(db, { ...process.env, NODE_ENV: 'production' })).resolves.toEqual([]);
  });

  it('refuses a pending file numbered below the highest applied one unless it is allowed', async () => {
    const { db } = await setup();
    const files = migrationFiles();
    const middle = files[Math.floor(files.length / 2)]!;
    await db.query(`DELETE FROM schema_migrations WHERE version = $1`, [middle]);   // as if a file had been added later with an old number
    expect((await migrationStatus(db)).out_of_order).toEqual([middle]);
    const err = await migrate(db).catch((e) => e);
    expect(err).toBeInstanceOf(MigrationGuardError);
    expect(err.code).toBe('out_of_order');
    expect((await migrationStatus(db, { ...process.env, ALLOW_OUT_OF_ORDER: middle })).out_of_order).toEqual([]);
  });

  it('keeps the backups of migration 355 in the archive schema', async () => {
    const { db } = await setup();
    const t = (await db.query<{ s: string }>(`SELECT table_schema AS s FROM information_schema.tables WHERE table_name IN ('ogm_measures_backup_355','obs_records_backup_355') ORDER BY 1`)).rows.map((r) => r.s);
    expect(t).toEqual(['archive', 'archive']);
  });
});
