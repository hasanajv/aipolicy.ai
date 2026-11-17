// Research data access.
//   GET /v1/research/codebook           public — the instrument (questions, option codes, value labels)
//   GET /v1/research/export.csv         token-protected — de-identified, coded dataset, one row per report
//   GET /v1/research/outputs            public — the Research library: published outputs (q, kind, topic, country, year, institution, page)
//   GET /v1/research/outputs/:slug      public — one output with related research and related Intelligence Hub records
//   GET /v1/research/meta               public — kinds, topics, years, countries and institutions that have published outputs
//
// The library serves a research output only when an admin has published it AND it is classified Public AND its
// status is published/completed (LIBRARY below). Staff names, the classification and anything internal never leave
// the server; empty fields stay empty (nothing is filled in or guessed).
//
// What an export never contains: reference IDs or claim hashes, the story, notes, organisation, system,
// link or contact details, exact dates (month only), or any small-cell combination of country × age × gender
// (k-anonymity: rows in cells smaller than k are generalised to region, then demographics are suppressed).
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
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

// ---------------------------------------------------------------- the public Research library
/** The only rows the public API may return. Used by every library query, including the related-research lookup. */
export const LIBRARY = `o.published_at IS NOT NULL AND o.slug IS NOT NULL AND o.status IN ('published','completed') AND o.classification = 'public'`;
/** Topics of a row: the topics list plus the older single topic, lower-cased, without duplicates. */
const TOPICS = `ARRAY(SELECT DISTINCT lower(t) FROM unnest(o.topics || ARRAY[o.topic]) t WHERE t IS NOT NULL AND t <> '' ORDER BY 1)`;
const DATE = `coalesce(o.published_on, o.published_at::date)`;
const CARD = `o.slug, o.kind, o.title, o.authors, o.institution, o.publisher, o.published_on, o.peer_review, o.abstract, o.summary, o.ai_summary, o.url, o.doi, o.countries, o.published_at,
  ${TOPICS} AS all_topics, extract(year FROM ${DATE})::int AS year`;
const PAGE = 20;
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const day = (d: unknown) => (d == null ? null : (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10));
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** A short text for a card, cut at a word. */
const excerpt = (s: string | null) => { if (!s || s.length <= 300) return s; const cut = s.slice(0, 300); return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:–-]+$/, '')}…`; };
export const outputPath = (slug: string) => `/research/output/?slug=${encodeURIComponent(slug)}`;

const listQuery = z.object({
  q: z.string().trim().min(2).max(100).optional(),
  kind: z.string().regex(/^[a-z_]{2,40}$/).optional(),
  topic: z.string().trim().min(1).max(80).optional(),
  country: z.string().regex(/^[A-Z]{2}$/).optional(),
  year: z.coerce.number().int().min(1900).max(2200).optional(),
  institution: z.string().trim().min(2).max(200).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(PAGE),
});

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

  // ---------------------------------------------------------------- the public Research library
  const cache = (c: any, s = 300) => c.header('Cache-Control', `public, max-age=${s}, stale-while-revalidate=${s * 5}`);
  const countryNames = async () => new Map((await db.query<{ code: string; name: string }>(`SELECT code, name FROM countries`)).rows.map((r) => [r.code, r.name]));
  const card = (r: any, names: Map<string, string>) => {
    const abstract = text(r.abstract), summary = text(r.summary);
    return {
      slug: r.slug, path: outputPath(r.slug), kind: r.kind, title: r.title, authors: text(r.authors), institution: text(r.institution), publisher: text(r.publisher),
      publishedOn: day(r.published_on), year: r.year ?? null, peerReview: r.peer_review, topics: r.all_topics ?? [],
      countries: (r.countries ?? []).map((code: string) => ({ code, name: names.get(code) ?? code })),
      excerpt: excerpt(abstract ?? summary), excerptIsAiSummary: !abstract && !!summary && !!r.ai_summary, url: text(r.url), doi: text(r.doi),
    };
  };

  app.get('/outputs', async (c) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'research-library', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    const p = listQuery.safeParse(c.req.query());
    if (!p.success) return c.json({ error: 'invalid' }, 400);
    const q = p.data;
    const where = [LIBRARY], params: unknown[] = [];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replaceAll('$$', `$${params.length}`)); };
    if (q.kind) add(`o.kind = $$`, q.kind);
    if (q.topic) add(`lower($$) = ANY(${TOPICS})`, q.topic);
    if (q.country) add(`$$ = ANY(o.countries)`, q.country);
    if (q.year) add(`extract(year FROM ${DATE}) = $$`, q.year);
    if (q.institution) add(`lower(o.institution) = lower($$)`, q.institution);
    if (q.q) add(`position(lower($$) IN lower(concat_ws(' ', o.title, o.authors, o.institution, o.publisher, o.abstract, o.summary, o.key_findings, array_to_string(o.topics, ' '), o.topic))) > 0`, q.q);
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM research_outputs o WHERE ${where.join(' AND ')}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT ${CARD} FROM research_outputs o WHERE ${where.join(' AND ')} ORDER BY ${DATE} DESC, o.published_at DESC, o.id LIMIT ${q.limit} OFFSET ${(q.page - 1) * q.limit}`, params)).rows;
    const names = await countryNames();
    cache(c);
    return c.json({ total, page: q.page, pageSize: q.limit, items: rows.map((r) => card(r, names)) });
  });

  app.get('/outputs/:slug', async (c) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'research-library', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    const slug = c.req.param('slug');
    if (!/^[a-z0-9-]{1,120}$/.test(slug)) return c.json({ error: 'not_found' }, 404);
    const r = (await db.query<any>(`SELECT ${CARD}, o.id, o.key_findings, o.updated_note, o.reviewed_at, o.related_record_ids, o.updated_at FROM research_outputs o WHERE ${LIBRARY} AND o.slug = $1`, [slug])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    const names = await countryNames();
    // Related research: other library entries that share a topic, newest first.
    const related = r.all_topics.length ? (await db.query<any>(`SELECT ${CARD} FROM research_outputs o WHERE ${LIBRARY} AND o.id <> $1 AND ${TOPICS} && $2::text[] ORDER BY ${DATE} DESC, o.published_at DESC LIMIT 4`, [r.id, r.all_topics])).rows : [];
    // Related Hub records: only the linked ones that are published in the Intelligence Hub.
    const records = r.related_record_ids?.length ? (await db.query<any>(`SELECT x.id, x.kind, x.title, x.country, n.name AS country_name, i.id AS institution_id, i.name AS institution_name
      FROM intel_records x LEFT JOIN countries n ON n.code = x.country LEFT JOIN intel_institutions i ON i.id = x.institution_id AND i.state = 'published' AND i.deleted_at IS NULL
      WHERE x.id = ANY($1::uuid[]) AND x.state = 'published' AND x.deleted_at IS NULL AND x.merged_into IS NULL ORDER BY x.title`, [r.related_record_ids])).rows : [];
    const { excerpt: _e, excerptIsAiSummary: _a, ...base } = card(r, names);
    void _e; void _a;
    cache(c);
    return c.json({
      output: { ...base, abstract: text(r.abstract), summary: text(r.summary), summaryIsAiAssisted: !!text(r.summary) && !!r.ai_summary, summaryReviewedAt: r.ai_summary ? iso(r.reviewed_at) : null,
        keyFindings: text(r.key_findings), correctionNote: text(r.updated_note), publishedAt: iso(r.published_at), updatedAt: iso(r.updated_at) },
      relatedResearch: related.map((x) => card(x, names)),
      relatedRecords: records.map((x) => ({ id: x.id, kind: x.kind, title: x.title, country: x.country, countryName: x.country_name, path: `/intelligence-hub/record/?id=${x.id}`,
        institution: x.institution_id ? { id: x.institution_id, name: x.institution_name, path: `/intelligence-hub/institution/?id=${x.institution_id}` } : null })),
    });
  });

  app.get('/meta', async (c) => {
    const count = async (expr: string, from = '') => (await db.query<{ k: string | number | null; n: number }>(`SELECT ${expr} AS k, count(*)::int AS n FROM research_outputs o${from} WHERE ${LIBRARY} GROUP BY 1 ORDER BY 1`)).rows.filter((r) => r.k != null && r.k !== '');
    const names = await countryNames();
    const kinds = await count('o.kind'), topics = await count('t', `, unnest(${TOPICS}) t`), years = await count(`extract(year FROM ${DATE})::int`);
    const countries = await count('x', ', unnest(o.countries) x'), institutions = await count('o.institution');
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM research_outputs o WHERE ${LIBRARY}`)).rows[0]!.n;
    cache(c);
    return c.json({
      total, kinds: kinds.map((r) => ({ kind: r.k, count: r.n })), topics: topics.map((r) => ({ topic: r.k, count: r.n })),
      years: years.map((r) => ({ year: Number(r.k), count: r.n })).sort((a, b) => b.year - a.year),
      countries: countries.map((r) => ({ code: r.k, name: names.get(String(r.k)) ?? r.k, count: r.n })), institutions: institutions.map((r) => ({ institution: r.k, count: r.n })),
    });
  });

  return app;
}
