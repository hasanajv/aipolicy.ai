// M1.1 — test and CI foundation: real transactions, extensions with fallback, module boundaries.
import { describe, it, expect } from 'vitest';
import { setup, testEngine } from './helpers.js';
import { extensions, fuzzyMatchSql } from '../src/core/extensions.js';
// @ts-expect-error the script is plain JavaScript (no type declarations)
import { check, datasetOf } from '../scripts/check-boundaries.mjs';

describe('database adapter: real transactions (both engines)', () => {
  it('rolls back every write of a failed transaction', async () => {
    const { db } = await setup();
    await db.exec(`CREATE TABLE t_roll (id int PRIMARY KEY, v text)`);
    await db.query(`INSERT INTO t_roll VALUES (1, 'kept')`);
    await expect(db.transaction(async (tx) => {
      await tx.query(`INSERT INTO t_roll VALUES (2, 'lost')`);
      await tx.query(`UPDATE t_roll SET v = 'changed' WHERE id = 1`);
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect((await db.query(`SELECT id, v FROM t_roll ORDER BY id`)).rows).toEqual([{ id: 1, v: 'kept' }]);
  });

  it('rolls back when a statement inside the transaction fails (constraint violation)', async () => {
    const { db } = await setup();
    await db.exec(`CREATE TABLE t_roll2 (id int PRIMARY KEY)`);
    await expect(db.transaction(async (tx) => {
      await tx.query(`INSERT INTO t_roll2 VALUES (1)`);
      await tx.query(`INSERT INTO t_roll2 VALUES (1)`);   // duplicate key
    })).rejects.toThrow();
    expect((await db.query(`SELECT count(*)::int AS n FROM t_roll2`)).rows[0]).toEqual({ n: 0 });
    // The connection is usable afterwards (the failed transaction was closed).
    await db.query(`INSERT INTO t_roll2 VALUES (5)`);
    expect((await db.query(`SELECT count(*)::int AS n FROM t_roll2`)).rows[0]).toEqual({ n: 1 });
  });

  it('commits a successful transaction and returns its value', async () => {
    const { db } = await setup();
    await db.exec(`CREATE TABLE t_ok (id int)`);
    const r = await db.transaction(async (tx) => { await tx.query(`INSERT INTO t_ok VALUES (7)`); return 'done'; });
    expect(r).toBe('done');
    expect((await db.query(`SELECT id FROM t_ok`)).rows).toEqual([{ id: 7 }]);
  });

  it('keeps work outside the transaction out of it (no half-visible writes, nothing rolled back by mistake)', async () => {
    const { db } = await setup();
    await db.exec(`CREATE TABLE t_iso (id int)`);
    let release!: () => void;
    const hold = new Promise<void>((r) => { release = r; });
    const tx = db.transaction(async (t) => { await t.query(`INSERT INTO t_iso VALUES (1)`); await hold; throw new Error('abort'); });
    // A query from elsewhere while the transaction is open: it must not see row 1, and its own write must survive.
    const outside = (async () => { await db.query(`INSERT INTO t_iso VALUES (2)`); return (await db.query(`SELECT id FROM t_iso ORDER BY id`)).rows; })();
    await new Promise((r) => setTimeout(r, 20));
    release();
    await expect(tx).rejects.toThrow('abort');
    expect(await outside).toEqual([{ id: 2 }]);
  });

  it.skipIf(testEngine === 'postgres')('PGlite: a transaction inside a transaction becomes a savepoint', async () => {
    // node-postgres refuses nested transactions (src/db.ts); the embedded adapter supports them as savepoints.
    const { db } = await setup();
    await db.exec(`CREATE TABLE t_sp (id int)`);
    await db.transaction(async (tx) => {
      await tx.query(`INSERT INTO t_sp VALUES (1)`);
      await expect(tx.transaction(async (inner) => { await inner.query(`INSERT INTO t_sp VALUES (2)`); throw new Error('inner'); })).rejects.toThrow('inner');
      await tx.query(`INSERT INTO t_sp VALUES (3)`);
    });
    expect((await db.query(`SELECT id FROM t_sp ORDER BY id`)).rows).toEqual([{ id: 1 }, { id: 3 }]);
  });

  it('a failed migration-style batch inside a transaction leaves no table behind', async () => {
    const { db } = await setup();
    await expect(db.transaction(async (tx) => {
      await tx.exec(`CREATE TABLE t_half (id int)`);
      await tx.exec(`SELECT no_such_function()`);
    })).rejects.toThrow();
    expect((await db.query(`SELECT to_regclass('t_half') AS t`)).rows[0]).toEqual({ t: null });
  });
});

describe('extensions: pg_trgm and unaccent with a fallback', () => {
  it('migration 041 creates both where the server offers them (PGlite contrib, PostgreSQL)', async () => {
    const { db } = await setup();
    const ext = await extensions(db);
    expect(ext.pg_trgm).toBe(true);
    expect(ext.unaccent).toBe(true);
    expect((await db.query<{ s: number }>(`SELECT round(similarity('Algoritmeregister', 'algoritme register')::numeric, 2)::float AS s`)).rows[0]!.s).toBeGreaterThan(0.4);
    expect((await db.query(`SELECT unaccent('Équipe Zürich') AS u`)).rows[0]).toEqual({ u: 'Equipe Zurich' });
  });

  it('fuzzy matching works with and without pg_trgm (fallback: folded LIKE)', async () => {
    const { db } = await setup();
    await db.exec(`CREATE TABLE t_names (n text); INSERT INTO t_names VALUES ('Commission nationale de l''informatique et des libertés'), ('Datatilsynet'), ('Garante per la protezione dei dati personali')`);
    const run = async (trgm: boolean, term: string) => (await db.query<{ n: string }>(
      `SELECT n FROM t_names WHERE ${fuzzyMatchSql({ pg_trgm: trgm, unaccent: false, vector: false }, 'n', '$1')} ORDER BY n`, [term])).rows.map((r) => r.n);
    expect(await run(false, 'LIBERTES')).toEqual(["Commission nationale de l'informatique et des libertés"]);
    expect(await run(true, 'LIBERTES')).toEqual(["Commission nationale de l'informatique et des libertés"]);
    expect(await run(false, 'Datatilsynett')).toEqual([]);            // no misspelling tolerance without pg_trgm …
    expect(await run(true, 'Datatilsynett')).toEqual(['Datatilsynet']);  // … with it
    expect(await run(false, '100%_')).toEqual([]);                      // LIKE wildcards in the term are literal
  });
});

describe('module boundaries (scripts/check-boundaries.mjs)', () => {
  it('finds no violation in the current code and no stale baseline entry', () => {
    const r = check();
    expect(r.violations).toEqual([]);
    expect(r.stale).toEqual([]);
  });

  it('classifies files into dataset modules', () => {
    expect(datasetOf('intel/records.ts')).toBe('intel');
    expect(datasetOf('modules/datasets/enforcement/store.ts')).toBe('modules/datasets/enforcement');
    expect(datasetOf('modules/sources/registry.ts')).toBeNull();
    expect(datasetOf('core/extensions.ts')).toBeNull();
    expect(datasetOf('worker.ts')).toBeNull();
  });
});
