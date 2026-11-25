// Record-level corrections of the pre-publication accuracy audit of 26 November 2026 (ten independent auditors compared
// every published record of every database with its sources). Reproducible and idempotent: run it again and nothing
// changes. Nothing is deleted: a duplicate is merged (its address forwards), a record that cannot stand is held for the
// owner with the reason.
//
//   npx tsx scripts/final-audit-fixes-2026-11-26.mts --db <DATABASE_URL> [--report <file.json>]
//
// What it applies, and where the same corrections live for a fresh import:
//   Incident Map            the snapshot itself (data/incident-map/snapshot-2026-11, patched by
//                           scripts/incident-audit-patches-2026-11-26.mjs) is re-imported: every case the import had
//                           published follows it. The status source follows the first source, as on a first import.
//   Law & Standards         src/jobs/accuracy-audit-2026-11-26.ts applyLawAudit (corrections, merges, holds, labels,
//                           institutions, developments), from data/snapshot-2026-11/verification/accuracy-audit-2026-11-26.json;
//                           hub:publish-snapshot calls the same function.
//   Observatories,          applyObservatoryAudit, from data/snapshot-2026-11/verification/observatories-2026-11-24/
//   Governance              accuracy-audit-2026-11-26.json; publishInitialCollections calls the same function.
//   Algorithm Register      applyRegisterAudit, from data/algorithm-register/accuracy-audit-2026-11-26.json; the register
//                           import calls the same function.
// Then coverage, the review list, the search index and the dataset snapshots are brought in step.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/open-db.js';
import { migrate } from '../src/migrate.js';
import { runCoverage } from '../src/jobs/coverage.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { snapshotAll } from '../src/jobs/dataset-snapshots.js';
import { syncReview } from '../src/modules/review/sync.js';
import { importSnapshot as importIncidents, PREVIEW_PUBLISHER } from '../src/incidents/import.js';
import { addHistory } from '../src/incidents/store.js';
import { applyLawAudit, applyObservatoryAudit, applyRegisterAudit, AUDIT_BY, type Change } from '../src/jobs/accuracy-audit-2026-11-26.js';
import '../src/modules/datasets/index.js';

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const db = await openDb(url);
  const all: Change[] = [];
  const held: { dataset: string; id: string; title: string; reason: string }[] = [];
  const short = (v: unknown) => { const s = v == null ? '—' : typeof v === 'string' ? v : JSON.stringify(v); return s.length > 90 ? `${s.slice(0, 90)}…` : s; };
  const log = async (c: Change) => {
    all.push(c);
    await db.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES (NULL, $1, $2, $3, $4::jsonb)`, [AUDIT_BY, `accuracy audit 26 Nov 2026: corrected ${c.dataset} · ${c.field}`.slice(0, 200), c.id, JSON.stringify(c)]);
    console.log(`${c.dataset} · ${c.id} · ${c.field} · ${short(c.from)} → ${short(c.to)}`);
  };
  try {
    const applied = await migrate(db);
    if (applied.length) console.log(`Migrations applied: ${applied.join(', ')}`);
    console.log('Incident Map (re-import of the corrected snapshot):');
    const before = new Map((await db.query<any>(`SELECT id, title, state, legal_status, date_key, status_as_of, case_name, summary, outcome, subject_position, what_the_system_did, status_source_url FROM im_cases`)).rows.map((r) => [r.id, r]));
    const im = await importIncidents(db, { publish: 'preview', by: AUDIT_BY, env: { ...process.env, INCIDENTS_ALLOW_PREVIEW_PUBLISH: '1' } });
    // the status source follows the first source for every case the import itself published (what a first import does)
    const drift = (await db.query<any>(`SELECT c.id, c.title, c.status_source_url, s.url FROM im_cases c JOIN LATERAL (SELECT url FROM im_sources WHERE case_id = c.id ORDER BY position, id LIMIT 1) s ON true
      WHERE c.published_by = $1 AND c.edited_at IS NULL AND c.status_source_url IS DISTINCT FROM s.url ORDER BY c.id`, [PREVIEW_PUBLISHER])).rows;
    for (const d of drift) {
      await db.query(`UPDATE im_cases SET status_source_url = $2, public_updated_at = now() WHERE id = $1`, [d.id, d.url]);
      await addHistory(db, d.id, AUDIT_BY, 'import_update', [{ field: 'status_source_url', from: d.status_source_url, to: d.url }], 'Accuracy audit 26 Nov 2026: the source that establishes the status is the first source of the case.');
    }
    const after = (await db.query<any>(`SELECT id, title, state, legal_status, date_key, status_as_of, case_name, summary, outcome, subject_position, what_the_system_did, status_source_url FROM im_cases ORDER BY id`)).rows;
    for (const r of after) { const b = before.get(r.id); if (!b) continue; for (const k of Object.keys(r)) if (k !== 'title' && (b[k] ?? null) !== (r[k] ?? null))
      await log({ dataset: 'incident-map', id: r.id, title: r.title, field: k, from: b[k], to: r[k], evidence: null, why: 'see scripts/incident-audit-patches-2026-11-26.mjs (PATCHES) for the reason and the evidence address' }); }
    console.log(`  ${im.updated_published} published case(s) updated from the snapshot, ${im.withdrawn_unpublishable} back to review, ${drift.length} status source(s) aligned; now ${JSON.stringify(im.by_state)}.`);

    console.log('Law & Standards:');
    const law = await applyLawAudit(db, { log }); held.push(...law.held);
    console.log('Observatories and Governance:');
    const obs = await applyObservatoryAudit(db, { log }); held.push(...obs.held);
    console.log('Algorithm Register:');
    const reg = await applyRegisterAudit(db, { log }); held.push(...reg.held);

    console.log(`Changed: ${all.length} value(s); ${held.length} record(s) moved to the owner's held queue.`);
    if (all.length) {
      const r = await runCoverage(db, AUDIT_BY); console.log(`Coverage recomputed (${r.cells} cells).`);
      await syncReview(db, AUDIT_BY); console.log('Review list brought in step.');
      await syncSearch(db, AUDIT_BY); console.log('Search index brought in step.');
      const cfg = { registryPublicMin: Number(process.env.REGISTRY_PUBLIC_MIN ?? 50), registryCellMin: Number(process.env.REGISTRY_CELL_MIN ?? 10) };
      for (const s of await snapshotAll(db, cfg, [], AUDIT_BY)) if (s.created) console.log(`snapshot · ${s.dataset} · ${s.version}`);
    }
    const out = arg('--report');
    if (out) fs.writeFileSync(out, JSON.stringify({ changes: all, held }, null, 1));
  } finally { await db.close(); }
}
