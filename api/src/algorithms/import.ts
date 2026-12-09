// Import of a repository snapshot of the Global Algorithm Register (api/data/algorithm-register/snapshot-<id>/).
//
//   npm run register:import-snapshot [-- <snapshot folder>] [--force]
//
// The first import is the baseline: its systems are the starting point of the register, so nothing is written to the
// list of changes (no row is "new" on day one). Running it again changes nothing: rows already in the register are
// left as they are, including rows a monthly refresh has updated since. --force overwrites the source fields of
// existing rows with the snapshot's (for a snapshot that was rebuilt after a correction); it still writes no changes.
// After the import: the recorded landing-page corrections (source-corrections.ts) are applied over the snapshot's
// sources, and the coded-field corrections of the (automated) source audit of 24 Nov 2026 are stored as proposals for a
// person to confirm or correct in the admin (coding.ts applyCodingProposals; never a confirmation, never over a person's decision).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { BASELINE_SNAPSHOT, kindOf } from './constants.js';
import { snapshotDir } from './build-snapshot.js';
import { insertSystems, updateSystems } from './store.js';
import { automaticSourceIds } from './adapters/index.js';
import type { RegisterRow } from './merge.js';
import { recordVersion } from '../modules/publishing/versions.js';
import { correctedSource } from './source-corrections.js';
import { applyCodingProposals } from './coding.js';

const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
const str = (v: unknown) => (v == null || v === '' ? null : typeof v === 'string' ? v : JSON.stringify(v));
const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : null);
const bool = (v: unknown) => (typeof v === 'boolean' ? v : null);
const isoCode = (v: unknown) => (typeof v === 'string' && /^[A-Z]{2}$/.test(v) ? v : null);

/** The researchers' coverage wording, grouped into four results. */
export function coverageResult(status: string): 'ingested' | 'found_not_ingested' | 'none_found' | 'not_checked' {
  if (['ingested', 'official_register_ingested'].includes(status)) return 'ingested';
  if (['none_found', 'no_official_register_found'].includes(status)) return 'none_found';
  if (['not_checked', 'not_searched_individually'].includes(status)) return 'not_checked';
  return 'found_not_ingested';
}

export interface SnapshotFiles { manifest: any; rows: RegisterRow[]; sources: any[]; coverage: any[]; landscape: any[]; failed: any[] }
/** Read a snapshot folder and check every file against the checksums in its manifest. */
export function readSnapshot(dir: string): SnapshotFiles {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const file = (name: string) => {
    const b = fs.readFileSync(path.join(dir, name));
    const want = manifest.files?.[name]?.sha256;
    if (!want || sha(b) !== want) throw new Error(`snapshot file ${name} does not match the checksum in manifest.json`);
    return b;
  };
  const rows = zlib.gunzipSync(file('entries.jsonl.gz')).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as RegisterRow);
  if (rows.length !== manifest.counts?.rows) throw new Error(`snapshot has ${rows.length} rows, its manifest says ${manifest.counts?.rows}`);
  const json = (name: string) => JSON.parse(file(name).toString('utf8'));
  return { manifest, rows, sources: json('sources.json'), coverage: json('coverage.json'), landscape: json('landscape.json'), failed: json('failed.json') };
}

const SOURCE_KEYS = ['id', 'name', 'owner', 'jurisdiction', 'level', 'url', 'data_url', 'format', 'licence', 'mandate', 'first_published', 'update_frequency_stated', 'entries_in_source', 'entries_ingested',
  'ingested', 'not_ingested_reason', 'retrieved_at', 'sha256', 'machine_readable', 'automation_feasibility', 'fields_available', 'notes', 'collector', 'kind'];

export async function importSnapshot(db: Db, o: { dir?: string; force?: boolean; by?: string } = {}) {
  const dir = o.dir ?? snapshotDir(BASELINE_SNAPSHOT);
  const snap = readSnapshot(dir);
  const id: string = snap.manifest.snapshot;
  const automatic = new Set(automaticSourceIds());
  const result = await db.transaction(async (tx) => {
    // The search documents of the entries written here are refreshed once, set-based, at the end of this transaction
    // (migration 396): row by row, each refresh reads the whole public Register, so a full import cost the square.
    await tx.query(`SELECT set_config('aip.search_deferred', 'on', true)`);
    const existing = (await tx.query<{ id: string }>(`SELECT id FROM algo_snapshots WHERE id = $1`, [id])).rows[0];
    const anySnapshot = (await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_snapshots`)).rows[0]!.n;
    if (!existing) {
      await tx.query(`INSERT INTO algo_snapshots (id, kind, data_as_of, built_at, manifest, stats, failed, created_by) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8)`,
        [id, anySnapshot ? 'refresh' : 'baseline', snap.manifest.data_as_of, snap.manifest.built_at ?? null, JSON.stringify(snap.manifest), JSON.stringify({ rows: snap.rows.length }), JSON.stringify(snap.failed), o.by ?? 'import']);
    } else if (o.force) {
      await tx.query(`UPDATE algo_snapshots SET manifest = $2::jsonb, failed = $3::jsonb, built_at = $4 WHERE id = $1`, [id, JSON.stringify(snap.manifest), JSON.stringify(snap.failed), snap.manifest.built_at ?? null]);
    }

    // Sources: the descriptive fields come from the snapshot; what the monthly refresh recorded since is kept.
    let position = 0;
    for (const s of snap.sources.map(correctedSource)) {
      const extra = Object.fromEntries(Object.entries(s).filter(([k]) => !SOURCE_KEYS.includes(k)));
      const mode = !s.ingested ? 'none' : automatic.has(s.id) ? 'automatic' : 'manual';
      await tx.query(`INSERT INTO algo_sources (id, name, owner, jurisdiction, level, kind, url, data_url, format, licence, mandate, first_published, update_frequency_stated, entries_in_source, entries_ingested,
          ingested, not_ingested_reason, retrieved_at, sha256, machine_readable, automation_feasibility, fields_available, notes, collector, extra, position, refresh_mode, last_refreshed, last_refresh_status, last_refresh_snapshot)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb,$23,$24,$25::jsonb,$26,$27,CASE WHEN $16 THEN $18::timestamptz END,$28,$29)
        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, owner = EXCLUDED.owner, jurisdiction = EXCLUDED.jurisdiction, level = EXCLUDED.level, kind = EXCLUDED.kind, url = EXCLUDED.url, data_url = EXCLUDED.data_url,
          format = EXCLUDED.format, licence = EXCLUDED.licence, mandate = EXCLUDED.mandate, first_published = EXCLUDED.first_published, update_frequency_stated = EXCLUDED.update_frequency_stated,
          not_ingested_reason = EXCLUDED.not_ingested_reason, machine_readable = EXCLUDED.machine_readable, automation_feasibility = EXCLUDED.automation_feasibility, fields_available = EXCLUDED.fields_available,
          notes = EXCLUDED.notes, collector = EXCLUDED.collector, extra = EXCLUDED.extra, position = EXCLUDED.position, ingested = EXCLUDED.ingested, refresh_mode = EXCLUDED.refresh_mode, updated_at = now()`,
        [s.id, s.name, str(s.owner), str(s.jurisdiction), str(s.level), s.kind ?? kindOf(s.id), str(s.url), str(s.data_url), str(s.format), str(s.licence), str(s.mandate), str(s.first_published),
          str(s.update_frequency_stated), int(s.entries_in_source), int(s.entries_ingested) ?? 0, !!s.ingested, str(s.not_ingested_reason), s.retrieved_at ?? null, str(s.sha256), bool(s.machine_readable),
          str(s.automation_feasibility), s.fields_available == null ? null : JSON.stringify(s.fields_available), str(s.notes), str(s.collector), JSON.stringify(extra), position++, mode,
          s.ingested ? 'baseline' : null, s.ingested ? id : null]);
    }

    const inserted = await insertSystems(tx, snap.rows, id);
    const touched = new Set(inserted);
    if (o.force && inserted.length < snap.rows.length) {
      const fresh = new Set(inserted);
      const rest = snap.rows.filter((r) => !fresh.has(r.id));
      await updateSystems(tx, rest, id);
      for (const r of rest) touched.add(r.id);
    }
    // The flags and the sequential ids of the deliverable are the snapshot's own, never a change of the entry.
    if (inserted.length || o.force) {
      const flagged = await tx.query<{ id: string }>(`UPDATE algo_systems s SET possible_duplicate_of = x.possible_duplicate_of, workbook_id = x.workbook_id
        FROM jsonb_to_recordset($1::jsonb) AS x(id text, possible_duplicate_of text, workbook_id text)
        WHERE s.id = x.id AND (s.possible_duplicate_of IS DISTINCT FROM x.possible_duplicate_of OR s.workbook_id IS DISTINCT FROM x.workbook_id) RETURNING s.id`,
        [JSON.stringify(snap.rows.map((r) => ({ id: r.id, possible_duplicate_of: r.possible_duplicate_of ?? null, workbook_id: r.workbook_id ?? null })))]);
      for (const r of flagged.rows) touched.add(r.id);
    }
    await tx.query(`SELECT set_config('aip.search_deferred', 'off', true)`);
    // Fresh statistics after the bulk write, so the planner joins the Register as a whole instead of row by row.
    await tx.query(`ANALYZE algo_systems`);
    await tx.query(`SELECT aip_search_refresh_many('algorithm', $1::text[])`, [[...touched]]);

    await recordVersion(tx, 'algo_systems', snap.rows.map((r) => r.id), { by: `Register snapshot import ${id}`, reason: `Imported from Register snapshot ${id}`, origin: 'algorithms.import' });   // M1.11
    // Coverage and landscape are research tables of the snapshot: replaced as a whole.
    await tx.query(`DELETE FROM algo_coverage`);
    position = 0;
    for (const r of snap.coverage) {
      const iso2 = isoCode(r.iso2) ?? isoCode(r.country);
      const { country, iso2: _i, unit, level, status, register_name, url, legal_mandate, entries, notes, collector, ...extra } = r;
      await tx.query(`INSERT INTO algo_coverage (position, collector, iso2, country, unit, level, status, result, register_name, url, legal_mandate, entries, notes, extra) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)`,
        [position++, str(collector), iso2, String(country), str(unit), str(level), String(status), coverageResult(String(status)), str(register_name), str(url), str(legal_mandate), int(entries), str(notes), JSON.stringify(extra)]);
    }
    await tx.query(`DELETE FROM algo_landscape`);
    position = 0;
    for (const r of snap.landscape) {
      await tx.query(`INSERT INTO algo_landscape (position, name, owner, country, level, status, year_started, mandatory_or_voluntary, legal_or_policy_mandate, approx_entries, machine_readable, licence, url, evidence_url, notes)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [position++, String(r.name), str(r.owner), str(r.country), str(r.level), str(r.status), str(r.year_started), str(r.mandatory_or_voluntary), str(r.legal_or_policy_mandate), int(r.approx_entries),
          bool(r.machine_readable), str(r.licence), str(r.url), str(r.evidence_url), str(r.notes)]);
    }
    const total = (await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems`)).rows[0]!.n;
    return { snapshot: id, first_import: !existing, rows_in_snapshot: snap.rows.length, inserted: inserted.length, already_there: snap.rows.length - inserted.length, forced: !!o.force,
      systems_in_register: total, sources: snap.sources.length, coverage: snap.coverage.length, landscape: snap.landscape.length };
  });
  const coding_proposals = await applyCodingProposals(db);
  // the record-level corrections of the accuracy audit of 26 November 2026 (idempotent)
  const { applyRegisterAudit } = await import('../jobs/accuracy-audit-2026-11-26.js');
  await applyRegisterAudit(db);
  return { ...result, coding_proposals };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const dirArg = args.find((a) => !a.startsWith('--'));
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const db = await openDb(loadConfig().databaseUrl);
  await migrate(db);
  const r = await importSnapshot(db, { dir: dirArg ? path.resolve(dirArg) : undefined, force: args.includes('--force'), by: 'npm run register:import-snapshot' });
  console.log(`Global Algorithm Register: snapshot ${r.snapshot} ${r.first_import ? 'imported' : 'was already imported'}.`);
  console.log(`  ${r.inserted} systems added, ${r.already_there} already there${r.forced ? ' (overwritten with the snapshot: --force)' : ''}; ${r.systems_in_register} systems in the register.`);
  console.log(`  ${r.sources} sources, ${r.coverage} coverage rows, ${r.landscape} registers in the world landscape.`);
  console.log(`  Coded-field proposals of the source audit (to confirm in the admin, not public): ${r.coding_proposals.proposed} stored, ${r.coding_proposals.already} already there, ${r.coding_proposals.kept_person} left as a person decided${r.coding_proposals.missing.length ? `, ${r.coding_proposals.missing.length} entries not in the register` : ''}.`);
  if (!args.includes('--no-workbook')) {
    try {
      const { ensureWorkbook } = await import('./workbook.js');
      const f = await ensureWorkbook(db);
      console.log(`  Excel export: ${f.storage_path} (${f.bytes} bytes)`);
    } catch (e) { console.warn(`  The Excel export could not be written now (${(e as Error).message}); it is built on the first download.`); }
  }
  await db.close();
}
