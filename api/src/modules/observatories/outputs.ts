// The Pillar 2 outputs of the six intelligence observatories as DETERMINISTIC queries over their records (draws.ts): the
// same data give the same answer; ordered by date, name or country — never by a count, a score or a rank (Part VIII
// "avoid unsupported country rankings"). Outputs that need prose are monthly AI tasks (mode B, migration 292), registered
// switched off: their endpoint says so and produces nothing. No AI anywhere here. Reads dataset tables in SQL only (R4).
import type { Db } from '../../db.js';
import { intelObservatory, type IntelObservatory } from './definitions.js';
import { drawSql, lensSql } from './draws.js';
import { RISK_EVIDENCE, TOPICS, TOPIC_INDEX, type ObservatoryKey } from './taxonomy.js';

export class OutputError extends Error { constructor(public readonly field: string, m: string) { super(m); } }
const bad = (field: string, m: string): never => { throw new OutputError(field, m); };

const DATASETS = ['law-and-standards', 'incident-map', 'algorithm-register', 'enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability',
  'governance-implementation', 'ai-models', 'research-publications', 'news'];
const yearOf = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n >= 1900 && n <= 2100 ? n : null; };
const iso = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : String(v));

export interface Filters { topic?: string; dataset?: string; country?: string; year_from?: string; year_to?: string; q?: string; evidence?: string; category?: string; page?: string; pageSize?: string }

/** The WHERE clause and parameters of the common filters (validated; unknown values are refused). */
function where(o: IntelObservatory, f: Filters, params: unknown[]) {
  const w: string[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); w.push(sql.replace('?', `$${params.length}`)); };
  if (f.topic) { if (!TOPIC_INDEX.has(f.topic)) bad('topic', 'unknown topic'); add(`? = ANY(x.topics)`, f.topic); }
  if (f.dataset) { if (!DATASETS.includes(f.dataset) || !o.draws.some((d) => d.dataset === f.dataset)) bad('dataset', 'not a dataset of this observatory'); add(`x.dataset = ?`, f.dataset); }
  if (f.country) { if (!/^([A-Z]{2}|EU|INT)$/.test(f.country)) bad('country', 'ISO 3166-1 alpha-2 code, EU or INT'); add(`x.country = ?`, f.country); }
  if (f.year_from) { const y = yearOf(f.year_from) ?? bad('year_from', 'a year'); add(`left(x.date, 4) >= ?`, String(y)); }
  if (f.year_to) { const y = yearOf(f.year_to) ?? bad('year_to', 'a year'); add(`left(x.date, 4) <= ?`, String(y)); }
  if (f.q) { const q = f.q.trim(); if (q.length < 2 || q.length > 120) bad('q', '2 to 120 characters'); add(`x.title ILIKE ?`, `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`); }
  if (o.slug === 'ai-risk') {
    if (f.evidence) { if (!(f.evidence in RISK_EVIDENCE) && f.evidence !== 'not_classified') bad('evidence', 'documented_event, potential_risk, speculative_scenario or not_classified');
      if (f.evidence === 'not_classified') w.push('x.risk_evidence_final IS NULL'); else add(`x.risk_evidence_final = ?`, f.evidence); }
    if (f.category) { if (!TOPICS['ai-risk'].some((t) => t.code === f.category)) bad('category', 'unknown risk category'); add(`? = ANY(x.categories)`, f.category); }
  } else if (f.evidence || f.category) bad(f.evidence ? 'evidence' : 'category', 'only the AI Risk Intelligence Observatory has this filter');
  return w.length ? `WHERE ${w.join(' AND ')}` : '';
}
const paging = (f: Filters) => {
  const page = Math.max(1, Math.min(10000, Number(f.page) || 1));
  const size = Math.max(1, Math.min(100, Number(f.pageSize) || 25));
  return { page, size, offset: (page - 1) * size };
};
const topicLabel = (c: string) => TOPIC_INDEX.get(c)?.label ?? c;
/** The databases' short names (as the dataset registry gives them; DRAFT for the two new ones). */
const DATASET_LABEL: Record<string, string> = { 'law-and-standards': 'Law & Standards', 'incident-map': 'AI Incident Map', 'algorithm-register': 'Algorithm Register', enforcement: 'Enforcement & Litigation',
  'impact-assessments': 'Impact Assessments', evaluations: 'Evaluation & Audit', 'standards-implementation': 'Standards Implementation', accountability: 'Accountability & Remedy',
  'governance-implementation': 'Governance Implementation', 'ai-models': 'AI Models', 'research-publications': 'Research Publications', news: 'AI Policy News' };

/** Public form of one row. */
function rowOut(o: IntelObservatory, r: any) {
  return { key: r.record_key, dataset: r.dataset, source_name: DATASET_LABEL[r.dataset] ?? r.dataset, id: r.public_id ?? r.record_id, title: r.title, country: r.country, date: r.date, url: r.source_url ?? null, topics: r.topics ?? [],
    topic_labels: (r.topics ?? []).map(topicLabel), drawn_by: r.draws ?? [r.draw], is_public: !!r.is_public, state: r.pub_state ?? null, evidence_class: r.evidence_class ?? null, source_url: r.source_url ?? null,
    record_api: r.dataset === 'news' ? null : `/v1/records/${r.dataset}/${encodeURIComponent(r.record_id)}/meta`,
    ...(o.slug === 'ai-risk' ? { risk_evidence: r.risk_evidence_final ?? null, risk_evidence_label: r.risk_evidence_final ? RISK_EVIDENCE[r.risk_evidence_final as keyof typeof RISK_EVIDENCE].label : 'Not classified',
      risk_evidence_basis: r.evidence_basis_final ?? null, risk_categories: r.categories ?? [] } : {}) };
}

/** The records an observatory draws: public only (the public API) or all (admin). Ordered by date (newest first), then title. */
export async function listRecords(db: Db, slug: string, f: Filters, o: { pub: boolean } = { pub: true }) {
  const ob = intelObservatory(slug) ?? bad('slug', 'unknown observatory');
  const params: unknown[] = [];
  const w = where(ob, f, params);
  const { page, size, offset } = paging(f);
  const base = `(${lensSql(ob.slug, o.pub)}) x ${w}`;
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${base}`, params)).rows[0]!.n;
  const rows = (await db.query<any>(`SELECT x.* FROM ${base} ORDER BY x.date DESC NULLS LAST, x.title, x.record_key LIMIT ${size} OFFSET ${offset}`, params)).rows;
  const byDataset = (await db.query<{ dataset: string; n: number }>(`SELECT x.dataset, count(*)::int AS n FROM ${base} GROUP BY 1 ORDER BY 1`, params)).rows;
  return { observatory: ob.slug, total, page, pageSize: size, by_dataset: byDataset, items: rows.map((r) => rowOut(ob, r)) };
}

/** Counts of records per draw and dataset: public and all (admin overview; the reconciliation test). */
export async function drawCounts(db: Db, slug: string) {
  const ob = intelObservatory(slug) ?? bad('slug', 'unknown observatory');
  const rows = (await db.query<{ draw: string; dataset: string; public: number; all: number }>(`SELECT d.draw, min(d.dataset) AS dataset, count(*) FILTER (WHERE d.is_public)::int AS public, count(*)::int AS all
    FROM (${drawSql(ob.slug)}) d GROUP BY 1 ORDER BY 1`)).rows;
  return ob.draws.map((d) => ({ draw: d.id, dataset: d.dataset, label: d.label, public: rows.find((r) => r.draw === d.id)?.public ?? 0, all: rows.find((r) => r.draw === d.id)?.all ?? 0 }));
}

/** The own new records of an observatory (AI models, research publications in its scope) by state — candidates included. */
export async function ownRecordStates(db: Db, slug: string) {
  const ob = intelObservatory(slug) ?? bad('slug', 'unknown observatory');
  const out: { dataset: string; state: string; n: number }[] = [];
  for (const d of ob.draws.filter((x) => x.dataset === 'ai-models' || x.dataset === 'research-publications')) {
    const rows = (await db.query<{ state: string; n: number }>(`SELECT o.state, count(*)::int AS n FROM obs_records o JOIN (${drawSql(ob.slug, d.id)}) x
        ON x.subject_type = 'obs_records' AND x.record_id = o.id GROUP BY 1 ORDER BY 1`)).rows;
    for (const r of rows) out.push({ dataset: d.dataset, state: r.state, n: r.n });
  }
  return out;
}

// ------------------------------------------------------------------ the outputs
export async function runOutput(db: Db, slug: string, output: string, f: Filters & Record<string, string | undefined>) {
  const ob = intelObservatory(slug) ?? bad('slug', 'unknown observatory');
  const def = ob.outputs.find((x) => x.id === output) ?? bad('output', 'unknown output');
  const head = { observatory: ob.slug, output: def.id, label: def.label, kind: def.kind, description: def.description, wording: 'draft' as const, generated_at: new Date().toISOString() };
  const lens = `(${lensSql(ob.slug, true)}) x`;
  const topicOrder = (codes: string[]) => TOPICS[ob.slug as ObservatoryKey].map((t) => t.code).filter((c) => codes.includes(c));

  if (def.kind === 'summary') {
    if (def.id === 'early_warning') return { ...head, status: 'defined_elsewhere', note: 'Signals are produced by the Analysis engine (WP3.3) with an evidence trail; this observatory does not produce them.' };
    const t = (await db.query<{ enabled: boolean; mode: string }>(`SELECT enabled, mode FROM ai_tasks WHERE task = $1`, [ob.aiTask])).rows[0];
    return { ...head, status: 'not_generated', task: ob.aiTask, task_enabled: t?.enabled ?? false, mode: t?.mode ?? 'B',
      note: 'A monthly AI task of the monthly cycle, registered switched off. AI is off: no summary has been written. When it runs, a person reviews each draft before anything is published.' };
  }
  if (def.id === 'topics') {
    const rows = (await db.query<{ t: string; n: number }>(`SELECT t, count(*)::int AS n FROM ${lens} CROSS JOIN LATERAL unnest(x.topics) t GROUP BY 1`)).rows;
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${lens}`)).rows[0]!.n;
    return { ...head, records: total, topics: TOPICS[ob.slug].map((t) => ({ topic: t.code, label: t.label, definition: t.definition, records: rows.find((r) => r.t === t.code)?.n ?? 0 })),
      other_topics: rows.filter((r) => !TOPICS[ob.slug].some((t) => t.code === r.t)).sort((a, b) => a.t.localeCompare(b.t)).map((r) => ({ topic: r.t, label: topicLabel(r.t), records: r.n })) };
  }
  if (def.id === 'timeline') {
    const params: unknown[] = [];
    const w = where(ob, f, params);
    const { page, size, offset } = paging(f);
    const months = (await db.query<{ m: string; n: number }>(`SELECT left(x.date, 7) AS m, count(*)::int AS n FROM ${lens} ${w} ${w ? 'AND' : 'WHERE'} x.date ~ '^\\d{4}-\\d{2}' GROUP BY 1 ORDER BY 1 DESC LIMIT 120`, params)).rows;
    const undated = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${lens} ${w} ${w ? 'AND' : 'WHERE'} (x.date IS NULL OR x.date !~ '^\\d{4}')`, params)).rows[0]!.n;
    const items = (await db.query<any>(`SELECT x.* FROM ${lens} ${w} ${w ? 'AND' : 'WHERE'} x.date ~ '^\\d{4}' ORDER BY x.date DESC, x.title LIMIT ${size} OFFSET ${offset}`, params)).rows;
    return { ...head, page, pageSize: size, months, undated, items: items.map((r) => rowOut(ob, r)) };
  }
  if (def.id === 'trends') {
    const since = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 23, 1)).toISOString().slice(0, 7);
    const rows = (await db.query<{ m: string; t: string; n: number }>(`SELECT left(x.date, 7) AS m, t, count(*)::int AS n FROM ${lens} CROSS JOIN LATERAL unnest(x.topics) t
      WHERE x.date ~ '^\\d{4}-\\d{2}' AND left(x.date, 7) >= $1 GROUP BY 1, 2 ORDER BY 1, 2`, [since])).rows;
    return { ...head, since, note: 'Counts of records we hold per topic and month; not a forecast or a measure of importance.',
      series: topicOrder([...new Set(rows.map((r) => r.t))]).map((t) => ({ topic: t, label: topicLabel(t), points: rows.filter((r) => r.t === t).map((r) => ({ month: r.m, records: r.n })) })) };
  }
  if (def.id === 'countries') {
    const list = (f.countries ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (list.length > 6 || list.some((c) => !/^([A-Z]{2}|EU|INT)$/.test(c))) bad('countries', 'up to six codes, comma-separated');
    if (f.topic && !TOPIC_INDEX.has(f.topic)) bad('topic', 'unknown topic');
    const rows = (await db.query<{ c: string; t: string; n: number }>(`SELECT x.country AS c, t, count(*)::int AS n FROM ${lens} CROSS JOIN LATERAL unnest(x.topics) t
      WHERE x.country IS NOT NULL ${list.length ? 'AND x.country = ANY($1::text[])' : ''} ${f.topic ? `AND t = $${list.length ? 2 : 1}` : ''} GROUP BY 1, 2 ORDER BY 1, 2`,
      [...(list.length ? [list] : []), ...(f.topic ? [f.topic] : [])])).rows;
    const countries = [...new Set(rows.map((r) => r.c))].sort();
    return { ...head, note: 'Records per country and topic, in country order. They depend on what each country publishes; not a ranking and not a measure of a country\'s activity.',
      countries: countries.map((c) => ({ country: c, topics: rows.filter((r) => r.c === c).map((r) => ({ topic: r.t, label: topicLabel(r.t), records: r.n })) })) };
  }
  if (def.id === 'country_profile') {
    const c = (f.country ?? '').toUpperCase();
    if (!/^([A-Z]{2}|EU|INT)$/.test(c)) bad('country', 'ISO 3166-1 alpha-2 code, EU or INT');
    const rows = (await db.query<any>(`SELECT x.* FROM ${lens} WHERE x.country = $1 ORDER BY x.date DESC NULLS LAST, x.title`, [c])).rows;
    return { ...head, country: c, records: rows.length, by_topic: topicOrder([...new Set(rows.flatMap((r) => r.topics))]).map((t) => ({ topic: t, label: topicLabel(t), items: rows.filter((r) => r.topics.includes(t)).map((r) => rowOut(ob, r)) })),
      note: 'The published records we hold for this country, by topic. Not an assessment of the country.' };
  }
  if (def.id === 'models') {
    const params: unknown[] = [];
    const w: string[] = [`o.dataset = 'ai-models'`, `p.record_key IS NOT NULL`];
    if (f.developer) { params.push(f.developer.slice(0, 200)); w.push(`m.developer_name = $${params.length}`); }
    if (f.weights_access) { if (!['open_weights', 'closed_weights', 'not_stated'].includes(f.weights_access)) bad('weights_access', 'open_weights, closed_weights or not_stated'); params.push(f.weights_access); w.push(`m.weights_access = $${params.length}`); }
    const rows = (await db.query<any>(`SELECT o.id, o.title, m.* FROM obs_records o JOIN aim_models m ON m.id = o.id JOIN ke_public_records p ON p.record_key = 'obs_records:' || o.id
      WHERE ${w.join(' AND ')} ORDER BY lower(m.developer_name), lower(m.model_name), o.id`, params)).rows;
    return { ...head, note: 'As stated by each source; results under different settings are not comparable. In alphabetical order, never ranked.', models: rows.map((r) => ({ id: r.id, model: r.model_name, version: r.version_label,
      developer: r.developer_name, announced_on: r.announced_on, modalities: r.modalities, weights_access: r.weights_access, licence: r.licence_stated, parameters: r.parameters_stated,
      benchmark_results: r.benchmark_results, benchmarks_stated_by: r.benchmarks_stated_by, benchmarks_source_url: r.benchmarks_source_url, model_card_url: r.model_card_url, record_api: `/v1/ai-models/records/${r.id}` })) };
  }
  if (def.id === 'developers') {
    const rows = (await db.query<any>(`SELECT m.developer_name AS developer, min(m.developer_entity_id) AS entity, count(*)::int AS models, min(m.announced_on) AS first, max(m.announced_on) AS latest,
        count(*) FILTER (WHERE m.weights_access = 'open_weights')::int AS open_weights, count(*) FILTER (WHERE m.weights_access = 'closed_weights')::int AS closed_weights,
        array_agg(o.id ORDER BY m.announced_on DESC NULLS LAST, o.id) AS ids
      FROM obs_records o JOIN aim_models m ON m.id = o.id JOIN ke_public_records p ON p.record_key = 'obs_records:' || o.id WHERE m.developer_name IS NOT NULL GROUP BY 1 ORDER BY lower(m.developer_name)`)).rows;
    return { ...head, developers: rows.map((r) => ({ ...r, graph_api: r.entity ? `/v1/graph/entities/${r.entity}` : null })) };
  }
  if (def.id === 'research' || def.id === 'bibliography') {
    const params: unknown[] = [];
    const w = where(ob, { topic: f.topic }, params);
    if (f.type && !['preprint', 'journal_article', 'conference_paper', 'report', 'working_paper', 'book_chapter', 'other'].includes(f.type)) bad('type', 'unknown publication type');
    const { page, size, offset } = paging(f);
    const cond = `${w ? `${w} AND` : 'WHERE'} x.dataset = 'research-publications'${f.type ? ` AND rp.publication_type = $${params.push(f.type)}` : ''}`;
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${lens} JOIN rp_publications rp ON rp.id = x.record_id ${cond}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT x.record_id, x.title, x.topics, rp.* FROM ${lens} JOIN rp_publications rp ON rp.id = x.record_id ${cond}
      ORDER BY rp.published_on DESC NULLS LAST, x.title LIMIT ${size} OFFSET ${offset}`, params)).rows;
    return { ...head, total, page, pageSize: size, publications: rows.map((r) => ({ id: r.record_id, title: r.title, authors: r.authors, affiliations: r.affiliations, venue: r.venue, type: r.publication_type,
      published_on: r.published_on, doi: r.doi, arxiv_id: r.arxiv_id, openalex_id: r.openalex_id, url: r.landing_url, topics: r.topics, topics_basis: r.topics_basis, open_access: r.open_access,
      record_api: `/v1/research-publications/records/${r.record_id}` })) };
  }
  if (def.id === 'institutions') {
    const rows = (await db.query<any>(`SELECT a AS institution, count(*)::int AS publications, array_agg(DISTINCT t) FILTER (WHERE t IS NOT NULL) AS topics, min(rp.published_on) AS first, max(rp.published_on) AS latest
      FROM ${lens} JOIN rp_publications rp ON rp.id = x.record_id CROSS JOIN LATERAL unnest(rp.affiliations) a LEFT JOIN LATERAL unnest(rp.topics) t ON true
      WHERE x.dataset = 'research-publications' GROUP BY 1 ORDER BY lower(a) LIMIT 500`)).rows;
    return { ...head, note: 'Institutions as the publications give their authors\' affiliations, in alphabetical order. Not a ranking.', institutions: rows };
  }
  if (def.id === 'evaluations') {
    const rows = (await db.query<any>(`SELECT e.id, x.title, e.evaluator_name, e.system_kind, e.system_name, e.evaluation_type, e.methodology_status, e.results_status, e.limitations_status, e.independence, e.published_on, e.report_url
      FROM ${lens} JOIN evo_evaluations e ON e.id = x.record_id WHERE x.dataset = 'evaluations' ORDER BY lower(coalesce(e.evaluator_name, '')), lower(coalesce(e.system_name, '')), e.id`)).rows;
    const by = new Map<string, any[]>();
    for (const r of rows) { const k = `${r.evaluator_name ?? 'Evaluator not stated'} | ${r.system_kind ?? 'not_stated'}`; (by.get(k) ?? by.set(k, []).get(k)!).push(r); }
    return { ...head, note: 'What each published report states (method, results, limitations, independence); a result applies only to the version, configuration and date tested. Never a score.',
      groups: [...by.entries()].map(([k, v]) => ({ evaluator: k.split(' | ')[0], system_kind: k.split(' | ')[1], evaluations: v.map((r) => ({ ...r, published_on: iso(r.published_on), record_api: `/v1/evaluations/records/${r.id}` })) })) };
  }
  if (def.id === 'classifications') {
    const params: unknown[] = [];
    const w = where(ob, f, params);
    const { page, size, offset } = paging(f);
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${lens} ${w}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT x.* FROM ${lens} ${w} ORDER BY x.date DESC NULLS LAST, x.title LIMIT ${size} OFFSET ${offset}`, params)).rows;
    return { ...head, evidence_kinds: RISK_EVIDENCE, total, page, pageSize: size, items: rows.map((r) => rowOut(ob, r)) };
  }
  if (def.id === 'indicators') {
    const rows = (await db.query<{ c: string; e: string | null; y: string | null; n: number }>(`SELECT c, x.risk_evidence_final AS e, left(x.date, 4) AS y, count(*)::int AS n
      FROM ${lens} CROSS JOIN LATERAL unnest(x.categories) c GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`)).rows;
    return { ...head, note: 'Counts of published records we hold, by risk category, kind of evidence and year. Not a measure of how often a risk occurs.',
      categories: TOPICS['ai-risk'].map((t) => ({ category: t.code, label: t.label, by_evidence: ['documented_event', 'potential_risk', 'speculative_scenario', null].map((e) => ({
        evidence: e ?? 'not_classified', records: rows.filter((r) => r.c === t.code && r.e === e).reduce((a, r) => a + r.n, 0),
        by_year: rows.filter((r) => r.c === t.code && r.e === e).map((r) => ({ year: r.y, records: r.n })) })) })) };
  }
  return bad('output', 'unknown output');
}
