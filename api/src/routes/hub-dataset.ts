// Public dataset metadata (/v1/intel/dataset): the latest finished monthly run, the dataset version, counts and
// verification coverage of the PUBLISHED records (always with denominators), and a download of the public workbook.
// Only archive rows with internal = false are ever looked at here; internal files cannot be reached through this route.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { fileResponse, type ArchiveRow } from '../intel/archive.js';
import { datasetTerms, licenceLink } from '../modules/publishing/datasets.js';

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const TABLES = ['records', 'institutions-developments', 'implementation', 'sources', 'verification', 'monthly-changes', 'countries'];

export function hubDatasetRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();

  app.get('/', async (c) => {
    // The latest finished run that has a public workbook.
    const row = (await db.query<any>(`SELECT r.id::text AS run_id, r.period, r.status, r.finished_at, a.dataset_version, a.records, a.coverage, a.bytes, a.sha256, a.created_at
      FROM intel_archives a JOIN intel_verification_runs r ON r.id = a.run_id
      WHERE a.kind = 'workbook' AND NOT a.internal AND r.kind = 'monthly' AND r.status IN ('completed','partial') ORDER BY r.period DESC, a.created_at DESC LIMIT 1`)).rows[0];
    const live = (await db.query<any>(`SELECT count(*)::int AS records,
        count(*) FILTER (WHERE verification_outcome IS NOT NULL)::int AS assessed,
        count(*) FILTER (WHERE verification_outcome IN ('verified_primary','verified_multiple'))::int AS verified,
        count(*) FILTER (WHERE verification_outcome = 'partially_verified')::int AS partially_verified,
        count(DISTINCT country)::int AS jurisdictions_with_records
      FROM intel_records WHERE state = 'published' AND deleted_at IS NULL AND merged_into IS NULL`)).rows[0];
    c.header('Cache-Control', 'public, max-age=300');
    const cov = row?.coverage ?? {};
    // Licence (migration 065) and the recommended citation of the latest public workbook (its own version and date).
    const terms = await datasetTerms(db, 'law-and-standards', row ? { facts: { version: row.dataset_version ?? null, data_as_of: iso(row.created_at) } } : {});
    return c.json({
      available: !!row,
      latest_run: row ? { period: row.period, finished_at: iso(row.finished_at), complete: row.status === 'completed' } : null,
      dataset_version: row?.dataset_version ?? null,
      generated_at: iso(row?.created_at),
      // As archived with the public workbook: published records only.
      counts: row ? { published_records: row.records ?? 0 } : null,
      verification_coverage: row ? { denominator: cov.denominator ?? row.records ?? 0, with_a_verification_decision: cov.assessed ?? 0, verified: cov.verified ?? 0, verified_primary: cov.verified_primary ?? 0,
        verified_multiple: cov.verified_multiple ?? 0, partially_verified: cov.partially_verified ?? 0, not_yet_verified: cov.not_yet_verified ?? 0,
        note: 'Counts of published records. The denominator is every published record in the dataset; "not yet verified" means no check has been made, not a negative result.' } : null,
      // The database now (it may have moved on since the archived file was written).
      current: { published_records: live.records, with_a_verification_decision: live.assessed, verified: live.verified, partially_verified: live.partially_verified, jurisdictions_with_published_records: live.jurisdictions_with_records, denominator: live.records },
      licence: terms.licence,
      citation: terms.citation,
      download: row ? { xlsx: `/v1/intel/dataset/download?period=${row.period}&format=xlsx`, csv: `/v1/intel/dataset/download?period=${row.period}&format=csv`, csv_tables: TABLES, bytes: row.bytes, sha256: row.sha256 } : null,
    });
  });

  app.get('/download', async (c) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'hub-dataset', c.get('clientKey'), 20, 60))) return c.json({ error: 'rate_limited' }, 429);
    const format = c.req.query('format') ?? 'xlsx', table = c.req.query('table') ?? 'records';
    let period = c.req.query('period');
    if (!['xlsx', 'csv'].includes(format) || !TABLES.includes(table) || (period !== undefined && !PERIOD.test(period))) return c.json({ error: 'invalid' }, 400);
    if (!period) period = (await db.query<{ period: string }>(`SELECT a.period FROM intel_archives a JOIN intel_verification_runs r ON r.id = a.run_id
      WHERE a.kind = 'workbook' AND NOT a.internal AND r.kind = 'monthly' AND r.status IN ('completed','partial') ORDER BY a.period DESC LIMIT 1`)).rows[0]?.period;
    if (!period) return c.json({ error: 'not_found' }, 404);
    // internal = false is part of the query: an internal file has no public address at all.
    const a = (await db.query<ArchiveRow>(`SELECT a.* FROM intel_archives a JOIN intel_verification_runs r ON r.id = a.run_id
      WHERE a.period = $1 AND NOT a.internal AND a.kind = $2 AND r.kind = 'monthly' AND r.status IN ('completed','partial') AND a.storage_path LIKE 'archive/' || $1 || '/public/%' AND a.filename LIKE $3
      ORDER BY a.created_at DESC LIMIT 1`, [period, format === 'xlsx' ? 'workbook' : 'csv', format === 'xlsx' ? '%-public.xlsx' : `%-public-${table}.csv`])).rows[0];
    const res = a ? fileResponse(a) : null;
    if (!res) return c.json({ error: 'not_found' }, 404);
    res.headers.set('Cache-Control', 'public, max-age=300');
    const link = licenceLink((await datasetTerms(db, 'law-and-standards', { facts: { version: null, data_as_of: null } })).licence);
    if (link) res.headers.set('Link', link);
    return res;
  });

  return app;
}
