// Admin: coverage matrix and population dashboard (M4.11; docs/COVERAGE.md). Area 'coverage' — administrators only
// (super admins and admins; guard in routes.ts). No public page: a public coverage view is a [COPY] milestone.
//
//   GET  /                 matrix: rows jurisdictions, columns datasets   ?dataset=&kind=&region=&q=&show=with_records|no_records|no_primary
//   GET  /cell             drill-down of one jurisdiction × dataset       ?j=&dataset=
//   GET  /report           the per-dataset population report (brief §27) and its history
//   GET  /export.csv       ?part=report|matrix
//   GET  /export.xlsx      About, Report, Matrix sheets
//   PUT  /limitations      { jurisdiction, dataset, text }                 free text; '*' = all datasets / the dataset as a whole; empty text removes it
//   POST /run              compute now (the same as the daily job "coverage")
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { workbook, XLSX } from './excel.js';
import { computeCoverage } from '../modules/coverage/compute.js';
import { matrix, cellDetail, populationReport, setLimitation, exportRows, toCsv, REPORT_COLUMNS, MATRIX_COLUMNS, type MatrixQuery } from '../modules/coverage/report.js';

const ABOUT = [
  'Coverage of the aipolicy datasets by jurisdiction, computed by the daily coverage job from the platform\'s own tables (source registry, collection attempts, source suggestions, the datasets\' records, verification dimensions, the latest data-quality run). No figure is estimated.',
  '"No records collected yet" means the platform holds no record for that jurisdiction in that dataset. It is never evidence that nothing happened there.',
  '"Not applicable" means the dataset has no such stage (for example, the Algorithm Register has no candidate stage; the Bias Registry publishes no individual report). Bias Registry counts below the small-count threshold are withheld per country.',
  '"Sources collected" counts registered sources with at least one successful collection attempt in the source registry (src_attempts); "with a success recorded" counts sources whose own collector recorded a success.',
  '"Primary-source coverage": an official tier-1 source of the dataset has been collected for the jurisdiction, or at least one record is backed by an official primary source (verification dimension "source authority").',
  'Internal working document of a Swiss-based research project in development. Not for publication.',
];

export function coverageAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/', async (c) => c.json(await matrix(db, c.req.query() as MatrixQuery)));
  app.get('/cell', async (c) => {
    const j = c.req.query('j') ?? '', d = c.req.query('dataset') ?? '';
    const r = await cellDetail(db, j, d);
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  app.get('/report', async (c) => c.json(await populationReport(db)));

  app.get('/export.csv', async (c) => {
    const part = c.req.query('part') === 'matrix' ? 'matrix' : 'report';
    const rows = await exportRows(db);
    await audit(deps, c.get('staff'), 'downloaded the coverage report', part, { format: 'csv', day: rows.day });
    const body = part === 'matrix' ? toCsv(MATRIX_COLUMNS, rows.matrix) : toCsv(REPORT_COLUMNS, rows.report);
    return c.body(body, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-coverage-${part}-${rows.day ?? 'none'}.csv"` });
  });
  app.get('/export.xlsx', async (c) => {
    const rows = await exportRows(db);
    await audit(deps, c.get('staff'), 'downloaded the coverage report', 'workbook', { format: 'xlsx', day: rows.day });
    const buf = await workbook(`aipolicy coverage and population report${rows.day ? `, ${rows.day}` : ''}`, [...ABOUT, rows.run ? `Coverage run ${rows.run.id}, finished ${rows.run.finished_at}.` : 'No coverage run yet.'], [
      { name: 'Report', columns: REPORT_COLUMNS.map(([key, header]) => ({ key, header, width: key === 'known_gaps' ? 90 : undefined })), rows: rows.report },
      { name: 'Matrix', columns: MATRIX_COLUMNS.map(([key, header]) => ({ key, header })), rows: rows.matrix },
    ]);
    return c.body(new Uint8Array(buf), 200, { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="aipolicy-coverage-${rows.day ?? 'none'}.xlsx"` });
  });

  app.put('/limitations', async (c) => {
    const b = z.object({ jurisdiction: z.string().trim().min(1).max(120), dataset: z.string().trim().min(1).max(60), text: z.string().max(4000) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const { jurisdiction, dataset, text } = b.data;
    if (jurisdiction !== '*' && !(await db.query(`SELECT 1 FROM cov_jurisdictions WHERE code = $1 UNION ALL SELECT 1 FROM countries WHERE code = $1`, [jurisdiction])).rows.length) return c.json({ error: 'invalid', message: 'unknown jurisdiction' }, 400);
    if (dataset !== '*' && !(await db.query(`SELECT 1 FROM ds_datasets WHERE id = $1`, [dataset])).rows.length) return c.json({ error: 'invalid', message: 'unknown dataset' }, 400);
    if (jurisdiction === '*' && dataset === '*') return c.json({ error: 'invalid', message: 'name a jurisdiction or a dataset' }, 400);
    const r = await setLimitation(db, jurisdiction, dataset, text, c.get('staff').name);
    await audit(deps, c.get('staff'), r.removed ? 'removed a coverage limitation note' : 'edited a coverage limitation note', `${jurisdiction} / ${dataset}`);
    return c.json({ ok: true, ...r });
  });

  app.post('/run', async (c) => {
    const r = await computeCoverage(db, c.get('staff').name);
    await audit(deps, c.get('staff'), 'computed the coverage matrix', null, { run: r.run_id, cells: r.cells });
    return c.json(r);
  });
  return app;
}
