// Research data access.
//   GET /v1/research/codebook           public — the instrument (questions, option codes, value labels)
//   GET /v1/research/export.csv         token-protected — de-identified, coded dataset, one row per report
//
// What an export never contains: reference IDs or claim hashes, the story, notes, organisation, system,
// link or contact details, exact dates (month only), or any small-cell combination of country × age × gender
// (k-anonymity: rows in cells smaller than k are generalised to region, then demographics are suppressed).
import crypto from 'node:crypto';
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { instrument, coded, byId, type Item } from '../instrument.js';

export interface Row {
  research_id: string; instrument_version: string; submitted_on: string; status: string; severity: number;
  answers: Record<string, string | string[]> | null; meta: { channel?: string; durationBucketSec?: number; revisits?: number; presentationOrder?: Record<string, string[]> } | null;
  consent_publish: boolean; consent_share: boolean; consent_quote: boolean; redacted_at: string | null; dup: number;
  // legacy label columns (v1 rows)
  sector: string; decision_outcome: string; country: string; timing: string | null; ai_involvement: string; confidence: string | null;
  reporter_role: string | null; age_band: string | null; gender: string | null; people_affected: string | null; human_review: string | null;
  bias_basis: string[]; evidence_types: string[]; desired_outcomes: string[];
}

// v1 stored labels; map them back to codes so both versions share one dataset.
const V1_COLUMNS: Record<string, keyof Row> = {
  sector: 'sector', decision_outcome: 'decision_outcome', country: 'country', timing: 'timing', ai_involvement: 'ai_involvement',
  confidence: 'confidence', role: 'reporter_role', age: 'age_band', gender: 'gender', people_affected: 'people_affected',
  human_review: 'human_review', bias_basis: 'bias_basis', evidence: 'evidence_types', desired_outcomes: 'desired_outcomes',
};
const codeFor = (it: Item, labelText: string) => it.options?.find((o) => o.label === labelText)?.code ?? 'unmapped';
export function answersOf(r: Row): Record<string, string | string[]> {
  if (r.answers) return r.answers;
  const a: Record<string, string | string[]> = { severity: String(r.severity) };
  for (const [id, col] of Object.entries(V1_COLUMNS)) {
    const it = byId.get(id)!, v = r[col] as string | string[] | null;
    if (v == null) continue;
    a[id] = Array.isArray(v) ? v.map((l) => codeFor(it, l)) : codeFor(it, v);
  }
  return a;
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) || /^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s;
};

export function columns(): string[] {
  const cols = ['research_id', 'instrument_version', 'submitted_month', 'submitted_via', 'status'];
  for (const it of coded) {
    if (it.type === 'single') {
      cols.push(it.id);
      if (it.options?.some((o) => o.value !== undefined)) cols.push(`${it.id}_value`);
      if (it.id === 'sector') cols.push('sector_annex_iii');
      if (it.id === 'country') cols.push('country_region');
    } else {
      cols.push(`${it.id}_answered`, ...(it.options ?? []).map((o) => `${it.id}__${o.code}`));
      if (it.randomize) cols.push(`${it.id}_presentation_order`);
    }
  }
  cols.push('duration_bucket_sec', 'revisits', 'possible_duplicate', 'narrative_redacted', 'consent_publish', 'consent_share', 'consent_quote', 'k_generalised');
  return cols;
}

export function buildDataset(rows: Row[], k: number) {
  const recs = rows.map((r) => {
    const a = answersOf(r);
    const rec: Record<string, unknown> = {
      research_id: r.research_id, instrument_version: r.instrument_version, submitted_month: r.submitted_on.slice(0, 7),
      submitted_via: r.meta?.channel ?? 'web', status: r.status,
    };
    for (const it of coded) {
      const v = a[it.id];
      if (it.type === 'single') {
        const code = typeof v === 'string' ? v : '';
        rec[it.id] = code;
        const opt = it.options?.find((o) => o.code === code);
        if (it.options?.some((o) => o.value !== undefined)) rec[`${it.id}_value`] = opt?.value ?? '';
        if (it.id === 'sector') rec.sector_annex_iii = opt?.annexIII ?? '';
        if (it.id === 'country') rec.country_region = opt?.region ?? '';
      } else {
        const arr = Array.isArray(v) ? v : null;
        rec[`${it.id}_answered`] = arr && arr.length ? 1 : 0;
        for (const o of it.options ?? []) rec[`${it.id}__${o.code}`] = arr && arr.length ? (arr.includes(o.code) ? 1 : 0) : '';
        if (it.randomize) rec[`${it.id}_presentation_order`] = r.meta?.presentationOrder?.[it.id]?.join('|') ?? '';
      }
    }
    Object.assign(rec, {
      duration_bucket_sec: r.meta?.durationBucketSec ?? '', revisits: r.meta?.revisits ?? '', possible_duplicate: r.dup > 1 ? 1 : 0,
      narrative_redacted: r.redacted_at ? 1 : 0, consent_publish: +r.consent_publish, consent_share: +r.consent_share, consent_quote: +r.consent_quote,
      k_generalised: 0,
    });
    return rec;
  });

  // k-anonymity over the quasi-identifiers country × age × gender.
  const key = (r: Record<string, unknown>) => `${r.country}|${r.age}|${r.gender}`;
  const counts = () => recs.reduce((m, r) => m.set(key(r), (m.get(key(r)) ?? 0) + 1), new Map<string, number>());
  let c = counts();
  for (const r of recs) if (c.get(key(r))! < k) { r.country = r.country_region ? `region:${r.country_region}` : 'suppressed'; r.k_generalised = 1; }
  c = counts();
  for (const r of recs) if (c.get(key(r))! < k) { r.age = 'suppressed'; r.age_value = ''; r.gender = 'suppressed'; r.k_generalised = 2; }
  c = counts();
  for (const r of recs) if (c.get(key(r))! < k) { r.country = 'suppressed'; r.country_region = 'suppressed'; r.k_generalised = 3; }
  // Shuffle so row order carries no submission-order information.
  for (let i = recs.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); const tmp = recs[i]!; recs[i] = recs[j]!; recs[j] = tmp; }
  return recs;
}

/** Builds the de-identified CSV and records the export (who, why, how many rows). Used by the token
 *  endpoint below and by the admin panel. */
export async function exportCsv(db: Deps['db'], scope: 'internal' | 'external', k: number, purpose: string, exportedBy: string) {
  const { rows } = await db.query<Row>(
    `SELECT r.*, r.submitted_on::text AS submitted_on, r.research_id::text AS research_id,
       (SELECT count(*)::int FROM reports d WHERE d.story_fingerprint = r.story_fingerprint) AS dup
     FROM reports r
     WHERE r.consent_research AND r.status NOT IN ('rejected') ${scope === 'external' ? "AND r.consent_share AND r.status <> 'merged'" : ''}`);
  const data = buildDataset(rows, k);
  await db.query('INSERT INTO research_exports (scope, k, row_count, purpose, exported_by) VALUES ($1,$2,$3,$4,$5)', [scope, k, data.length, purpose, exportedBy]);
  const cols = columns();
  return [cols.join(','), ...data.map((r) => cols.map((col) => csvCell(r[col])).join(','))].join('\r\n') + '\r\n';
}

export function researchRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const token = deps.cfg.researchExportToken;

  app.get('/codebook', (c) => {
    const { ui, _status, ...pub } = instrument as unknown as Record<string, unknown>;
    void ui; void _status;
    return c.json({ ...pub, exportColumns: columns() });
  });

  app.get('/export.csv', async (c) => {
    // Disabled unless a token is configured; constant-time comparison.
    const given = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const ok = !!token && token.length >= 32 &&
      crypto.timingSafeEqual(crypto.createHash('sha256').update(given).digest(), crypto.createHash('sha256').update(token).digest());
    if (!ok) return c.json({ error: 'not_found' }, 404);

    const scope = c.req.query('scope') === 'external' ? 'external' : 'internal';
    const k = Math.max(3, Math.min(50, Number(c.req.query('k') ?? 5) || 5));
    const purpose = (c.req.query('purpose') ?? '').trim().slice(0, 300);
    if (!purpose) return c.json({ error: 'purpose_required' }, 400);

    const csv = await exportCsv(db, scope, k, purpose, 'token');
    return c.body(csv, 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="aipolicy-registry-${scope}-${new Date().toISOString().slice(0, 10)}.csv"`,
    });
  });

  return app;
}
