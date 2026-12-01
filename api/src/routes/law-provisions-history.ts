// Public API of the AI Law Provision Matrix — changes over time (S2; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
// §2.8). Mounted at /v1/law-provisions BESIDE routes/law-provisions.ts. Package P3 (the stub of P0 filled).
//
// TWO SWITCHES: lpm_settings.public_api (the matrix) AND lpm_settings.public_api_history (default false until the first
// back-coded law is published; content rule 1: what cannot operate is not shown). Either off → 404.
//
//   GET /laws/{id}/text-versions              the law's text versions in order, with standing and linked laws
//   GET /laws/{id}/provisions/{key}/history   the history strip: every published version of one answer
//   GET /laws/{id}/changes?from=&to=          "what changed in the text" between two text versions (text_change rows only;
//                                             corrections in their own list)
//   GET /changes?since=YYYY-MM-DD             published text_change and correction versions since a date
//   GET /history.csv, /history.json           long format, one row per published version
//   GET /text-versions.csv, /law-links.csv    the two companion files of the export
// (`?as_of=` on /matrix, /matrix.csv and /laws/{id}/provisions is added in routes/law-provisions.ts by P3.)
//
// RULES (kept here for every later change):
//   * no `app.use('*', …)` here: this router shares its prefix with routes/law-provisions.ts, and a wildcard middleware
//     would also run for that router's routes. Guard each route (the `guarded` helper below).
//   * approver names are never returned (owner decision D5: basis and date only).
//   * every answer carries wording: 'draft', the notice, and the note that aipolicy does not rate a change.
//   * when a route operates, describe it in routes/openapi.ts and remove its NOT_DESCRIBED row there.
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Deps, Env } from '../app.js';
import type { Db } from '../db.js';
import { CURRENT_CODEBOOK, codebook } from '../modules/datasets/law-provisions/codebook.js';
import { NOTICE, publicLaws, resolveLaw } from '../modules/datasets/law-provisions/store.js';
import { HISTORY_CSV_COLUMNS, diffTextVersions, historyOut, textVersionOut, type HistoryVersionOut } from '../modules/datasets/law-provisions/versions.js';

/** The routes of this router, as mounted under /v1/law-provisions (routes/openapi.ts lists them as not described while off). */
export const HISTORY_ROUTES = ['/laws/:id/text-versions', '/laws/:id/provisions/:key/history', '/laws/:id/changes', '/changes', '/history.csv', '/history.json', '/text-versions.csv', '/law-links.csv'] as const;

/** DRAFT (design §7): under every answer and comparison. No word of direction anywhere (test law-no-direction-words). */
export const HISTORY_NOTE = 'aipolicy shows what each text says. It does not rate a change.';
const head = () => ({ wording: 'draft' as const, notice: NOTICE, note: HISTORY_NOTE });

/** Are both public switches on? (SQL only; a database without the column answers false.) */
export async function publicHistoryOn(db: Pick<Db, 'query'>): Promise<boolean> {
  try {
    const r = (await db.query<{ on: boolean }>(`SELECT (public_api AND public_api_history) AS on FROM lpm_settings WHERE id`)).rows[0];
    return r?.on === true;
  } catch { return false; }
}

/** CSV cell: quoted, and a leading = + - @ neutralised so a spreadsheet never runs it as a formula. */
export const csvCell = (v: unknown) => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
const csvBody = (cols: readonly string[], rows: unknown[][]) => '﻿' + [`"${NOTICE.replace(/"/g, '""')} ${HISTORY_NOTE}"`, cols.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n') + '\r\n';
const day = (d: unknown) => (d == null ? null : d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
const versionLabel = (v: number) => codebook(v)?.label ?? String(v);

/** Text versions that may be shown: the current one, and every one with a published answer. */
const SHOWN_TEXT = `(t.is_current OR EXISTS (SELECT 1 FROM lpm_cell_versions x WHERE x.text_version_id = t.id AND x.state = 'published'))`;
const PUBLIC_LAW = `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL AND l.matrix_role = 'current'`;

/** Every published answer version of public laws, one row each (history.csv / history.json / the data release). */
export async function publicHistory(db: Pick<Db, 'query'>, f: { laws?: string[]; since?: string; kinds?: string[] } = {}) {
  const p: unknown[] = [];
  let where = `v.state = 'published' AND ${PUBLIC_LAW} AND ${SHOWN_TEXT}`;
  if (f.laws) { p.push(f.laws); where += ` AND v.law_id = ANY($${p.length}::text[])`; }
  if (f.since) { p.push(f.since); where += ` AND v.published_at >= $${p.length}::date`; }
  if (f.kinds) { p.push(f.kinds); where += ` AND v.change_kind = ANY($${p.length}::text[])`; }
  return (await db.query<any>(`SELECT v.id::text AS id, v.law_id, v.provision_key, v.codebook_version, v.text_version_id, v.version_no, v.change_kind, v.carried_forward, v.value, v.structured, v.articles, v.quote,
      v.quote_language, v.quote_translation, v.source_url, v.note, to_char(v.coded_on, 'YYYY-MM-DD') AS coded_on, v.change_reason, v.approval_basis, v.approved_at, v.published_at, v.superseded_at,
      (c.current_version_id = v.id) AS is_current_answer, l.short_name, r.title AS law_title, l.jurisdiction, l.scope_type, l.matrix_role,
      t.stage, t.text_form, t.standing, t.standing_reason, t.official_ref, t.text_date, t.effective_from, t.effective_to, t.seq, p.label AS provision_label, p.position
    FROM lpm_cell_versions v JOIN lpm_text_versions t ON t.id = v.text_version_id JOIN lpm_laws l ON l.id = v.law_id JOIN intel_records r ON r.id = l.record_id
    JOIN lpm_provisions p ON p.codebook_version = v.codebook_version AND p.key = v.provision_key LEFT JOIN lpm_cells c ON c.id = v.cell_id
    WHERE ${where} ORDER BY (l.scope_type <> 'ai_specific'), l.position, l.id, p.position, t.seq, v.version_no`, p)).rows;
}
const historyRow = (x: any) => [x.law_id, x.law_title, x.jurisdiction, x.scope_type, x.matrix_role, x.text_version_id, x.stage, x.text_form, x.standing, x.standing_reason, x.official_ref, x.text_date, x.effective_from,
  x.effective_to, x.provision_key, x.provision_label, x.version_no, x.change_kind, x.carried_forward ? 'yes' : 'no', x.value, x.articles, x.quote, x.quote_language, x.quote_translation,
  Object.keys(x.structured ?? {}).length ? x.structured : '', x.note, x.source_url, x.coded_on, versionLabel(x.codebook_version), x.approval_basis, day(x.approved_at), day(x.published_at), day(x.superseded_at),
  x.is_current_answer ? 'yes' : 'no', x.change_kind === 'correction' || x.change_kind === 'codebook_change' ? x.change_reason : ''];
/** history.csv as text (the route and the data release write the same file). */
export const historyCsv = (rows: any[]) => csvBody(HISTORY_CSV_COLUMNS, rows.map(historyRow));
export const TEXT_VERSIONS_CSV_COLUMNS = ['law', 'text_version', 'seq', 'stage', 'text_form', 'standing', 'standing_reason', 'standing_quote', 'standing_url', 'official_ref', 'amending_act', 'text_date', 'text_date_precision',
  'effective_from', 'effective_from_precision', 'effective_to', 'effective_to_precision', 'source_url', 'coded_on', 'is_current'] as const;
export async function publicTextVersions(db: Pick<Db, 'query'>, laws?: string[]) {
  return (await db.query<any>(`SELECT t.* FROM lpm_text_versions t JOIN lpm_laws l ON l.id = t.law_id JOIN intel_records r ON r.id = l.record_id
    WHERE ${PUBLIC_LAW} AND ${SHOWN_TEXT} ${laws ? 'AND t.law_id = ANY($1::text[])' : ''} ORDER BY l.position, l.id, t.seq`, laws ? [laws] : [])).rows.map((t) => ({ law: t.law_id, ...textVersionOut(t) }));
}
export const textVersionsCsv = (rows: any[]) => csvBody(TEXT_VERSIONS_CSV_COLUMNS, rows.map((t) => [t.law, t.id, t.seq, t.stage, t.text_form, t.standing, t.standing_reason, t.standing_quote, t.standing_url, t.official_ref,
  t.amending_act, t.text_date, t.text_date_precision, t.effective_from, t.effective_from_precision, t.effective_to, t.effective_to_precision, t.source_url, t.coded_on, t.is_current ? 'yes' : 'no']));
export const LAW_LINKS_CSV_COLUMNS = ['from_law', 'to_law', 'relation', 'basis', 'quote', 'source_url'] as const;
/** Published links between two laws of the matrix (a person publishes each; the basis is always shown). */
export async function publicLawLinks(db: Pick<Db, 'query'>, law?: string) {
  return (await db.query<any>(`SELECT k.from_law_id AS from_law, k.to_law_id AS to_law, k.relation, k.basis, k.quote, k.source_url FROM lpm_law_links k WHERE k.state = 'published'
    ${law ? 'AND (k.from_law_id = $1 OR k.to_law_id = $1)' : ''} ORDER BY k.from_law_id, k.to_law_id`, law ? [law] : [])).rows;
}
export const lawLinksCsv = (rows: any[]) => csvBody(LAW_LINKS_CSV_COLUMNS, rows.map((k) => [k.from_law, k.to_law, k.relation, k.basis, k.quote, k.source_url]));

/** History counts per answer (cellOut gains history_count, last_change_kind, text_version while the history is public). */
export async function historyCounts(db: Pick<Db, 'query'>, laws: string[]) {
  const rows = (await db.query<{ law_id: string; provision_key: string; n: number; last_kind: string | null }>(`SELECT v.law_id, v.provision_key, count(*)::int AS n,
      (array_agg(v.change_kind ORDER BY v.published_at DESC, v.id DESC))[1] AS last_kind
    FROM lpm_cell_versions v JOIN lpm_text_versions t ON t.id = v.text_version_id WHERE v.state = 'published' AND v.law_id = ANY($1::text[]) GROUP BY 1, 2`, [laws])).rows;
  return new Map(rows.map((r) => [`${r.law_id}/${r.provision_key}`, { history_count: r.n, last_change_kind: r.last_kind }]));
}

export function lawProvisionHistoryRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const guarded = (handler: (c: Context<Env>) => Response | Promise<Response>) => async (c: Context<Env>) => {
    if (!(await publicHistoryOn(db))) return c.json({ error: 'not_published' }, 404);
    return handler(c);
  };
  /** A public law of the matrix (by key, record id or public key), or null. */
  const lawOf = async (ref: string) => { const id = await resolveLaw(db, ref); return id ? (await publicLaws(db)).find((l) => l.id === id) ?? null : null; };
  const lawBrief = (l: any) => ({ id: l.id, short_name: l.short_name, title: l.title, jurisdiction: l.jurisdiction, scope_type: l.scope_type, record_page: `/intelligence-hub/record/?id=${encodeURIComponent(l.record_id)}` });
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const csvOut = (c: Context<Env>, body: string, name: string) => c.body(body, 200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}"` });

  app.get('/laws/:id/text-versions', guarded(async (c) => {
    const law = await lawOf(c.req.param('id') ?? '');
    if (!law) return c.json({ error: 'not_found' }, 404);
    return c.json({ ...head(), law: lawBrief(law), text_versions: await publicTextVersions(db, [law.id]), links: await publicLawLinks(db, law.id) });
  }));

  app.get('/laws/:id/provisions/:key/history', guarded(async (c) => {
    const law = await lawOf(c.req.param('id') ?? '');
    const p = CURRENT_CODEBOOK.provisions.find((x) => x.key === c.req.param('key'));
    if (!law || !p) return c.json({ error: 'not_found' }, 404);
    const rows = await publicHistory(db, { laws: [law.id] });
    const versions: HistoryVersionOut[] = rows.filter((x) => x.provision_key === p.key).map((x) => historyOut(x, { id: x.text_version_id, stage: x.stage, standing: x.standing, text_date: x.text_date }));
    return c.json({ ...head(), law: lawBrief(law), provision: { key: p.key, label: p.label, question: p.question }, text_versions: await publicTextVersions(db, [law.id]), versions });
  }));

  app.get('/laws/:id/changes', guarded(async (c) => {
    const law = await lawOf(c.req.param('id') ?? '');
    if (!law) return c.json({ error: 'not_found' }, 404);
    const tvs = await publicTextVersions(db, [law.id]);
    const ref = (v: string | undefined) => (v ? tvs.find((t) => t.id === v || t.slug === v) : undefined);
    const cur = tvs.find((t) => t.is_current) ?? tvs.at(-1);
    const to = ref(c.req.query('to')) ?? cur;
    const from = ref(c.req.query('from')) ?? [...tvs].reverse().find((t) => to && t.seq < to.seq);
    if ((c.req.query('from') && !ref(c.req.query('from'))) || (c.req.query('to') && !ref(c.req.query('to')))) return c.json({ error: 'not_found', message: 'unknown text version of this law' }, 404);
    if (!from || !to || from.id === to.id) return c.json({ ...head(), law: lawBrief(law), text_versions: tvs, comparison: null, message: 'This law has one text version with published answers: there is nothing to compare yet.' });
    const d = await diffTextVersions(db, law.id, from.id, to.id);
    return c.json({ ...head(), law: lawBrief(law), text_versions: tvs, links: await publicLawLinks(db, law.id), comparison: d });
  }));

  app.get('/changes', guarded(async (c) => {
    const since = c.req.query('since') ?? '';
    if (!DATE.test(since) || Number.isNaN(Date.parse(since))) return c.json({ error: 'invalid', message: 'since is a date YYYY-MM-DD' }, 400);
    // a text change of the law and a correction by aipolicy are told apart in every row (change_kind); nothing else is listed
    const rows = await publicHistory(db, { since, kinds: ['text_change', 'correction'] });
    return c.json({ ...head(), since, changes: rows.map((x) => ({ law: x.law_id, law_title: x.law_title, provision: x.provision_key, ...historyOut(x, { id: x.text_version_id, stage: x.stage, standing: x.standing, text_date: x.text_date }) })) });
  }));

  app.get('/history.json', guarded(async (c) => {
    const laws = (c.req.query('laws') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    const rows = await publicHistory(db, laws.length ? { laws } : {});
    return c.json({ ...head(), columns: HISTORY_CSV_COLUMNS, rows: rows.map((x) => { const r = historyRow(x); return Object.fromEntries(HISTORY_CSV_COLUMNS.map((k, i) => [k, r[i] === '' ? null : r[i]])); }) });
  }));
  app.get('/history.csv', guarded(async (c) => {
    const laws = (c.req.query('laws') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    return csvOut(c, historyCsv(await publicHistory(db, laws.length ? { laws } : {})), laws.length === 1 ? `aipolicy-ai-law-provisions-history-${laws[0]}.csv` : 'aipolicy-ai-law-provisions-history.csv');
  }));
  app.get('/text-versions.csv', guarded(async (c) => csvOut(c, textVersionsCsv(await publicTextVersions(db)), 'aipolicy-ai-law-provisions-text-versions.csv')));
  app.get('/law-links.csv', guarded(async (c) => csvOut(c, lawLinksCsv(await publicLawLinks(db)), 'aipolicy-ai-law-provisions-law-links.csv')));
  return app;
}
