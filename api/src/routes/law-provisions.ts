// Public API of the AI Law Provision Matrix (docs/LAW-PROVISION-MATRIX.md), mounted at /v1/law-provisions. Read-only.
// Only APPROVED cells (a law's first release: approved on the AI check, under the AI-check account; every later change: by
// a person), and only for laws whose Law & Standards record is public. Wording is DRAFT.
// Every answer carries the notice "Information, not legal advice" and the coding dates. The owner's switch
// (lpm_settings.public_api) turns every route into 404 { error: 'not_published' }.
//
//   GET /meta                      what is published: laws, counts per value, coding dates, codebook version
//   GET /codebook                  the codebook: themes, values with their definitions, provisions
//   GET /matrix                    ?laws=a,b&provisions=x,y&theme=   laws × provisions with every published cell
//   GET /matrix.csv                the same as a CSV file (one row per cell)
//   GET /laws/{id}/provisions      one law (matrix key, Law & Standards record id or public key) with its cells
//   GET /provisions/{key}          one provision across every coded law (the future Provision Library)
// Changes over time (S2, package P3; routes/law-provisions-history.ts): while the history is public
// (lpm_settings.public_api_history), /matrix, /matrix.csv and /laws/{id}/provisions accept `as_of=YYYY-MM-DD` — the
// answers as aipolicy published them on that day (answer-date axis) — and every cell gains `text_version`,
// `history_count` and `last_change_kind` (additive). While it is off, `as_of` answers 404 not_published.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { CURRENT_CODEBOOK, THEMES, VALUES } from '../modules/datasets/law-provisions/codebook.js';
import { NOTICE, SCOPE_TYPES, publicApiOn, publicCells, publicCodebook, publicLaws, resolveLaw, type ScopeType } from '../modules/datasets/law-provisions/store.js';
import { codebook } from '../modules/datasets/law-provisions/codebook.js';
import { asOf } from '../modules/datasets/law-provisions/versions.js';
import { historyCounts, publicHistoryOn } from './law-provisions-history.js';

// Every law and every cell carries its law's `scope_type` (ai_specific | general_law_ai_relevant; release 3 R2/R4): a
// penalty figure of a general law (the GDPR's EUR 20 000 000 / 4 %) never appears unlabelled beside AI-law penalties, and
// AI-specific laws come first. /meta, /matrix, /matrix.csv and /provisions/{key} accept `scope_type=` to show one group.
const scopeOf = (v: string | undefined): ScopeType | undefined | null => (v == null || v === '' ? undefined : (SCOPE_TYPES as readonly string[]).includes(v) ? (v as ScopeType) : null);
const SCOPE_INVALID = { error: 'invalid', message: 'scope_type is ai_specific or general_law_ai_relevant' } as const;
/** The codebook version of an answer as it is named ("3.1" is stored as version 4). */
const versionLabel = (v: number) => codebook(v)?.label ?? String(v);

const KEY = /^[a-z][a-z0-9_-]{1,59}$/;
const listOf = (v: string | undefined) => [...new Set((v ?? '').split(',').map((x) => x.trim()).filter(Boolean))];
/** CSV cell: quoted, and a leading = + - @ neutralised so a spreadsheet never runs it as a formula. */
const csv = (v: unknown) => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };

const lawOut = (l: any) => ({ id: l.id, scope_type: l.scope_type, record_id: l.record_id, record_key: l.record_key, title: l.title, original_title: l.original_title, short_name: l.short_name, jurisdiction: l.jurisdiction, country: l.country,
  status: l.status, adopted_on: l.adopted_on, in_force_on: l.in_force_on, official_url: l.official_url, text_version: l.text_version, language: l.language, language_note: l.language_note,
  source_url: l.source_url, source_note: l.source_note, coded_on: l.coded_on, codebook_version: l.codebook_version, cells_published: l.cells_published,
  record_page: `/intelligence-hub/record/?id=${encodeURIComponent(l.record_id)}` });
const cellOut = (c: any) => ({ law: c.law_id, scope_type: c.scope_type, codebook_version: versionLabel(c.codebook_version), provision: c.provision_key, value: c.value, structured: c.structured ?? {}, articles: c.articles, quote: c.quote, quote_language: c.quote_language,
  quote_translation: c.quote_translation, translation_status: c.quote_translation ? 'aipolicy working translation, not official' : null, source_url: c.source_url, coded_on: c.coded_on, note: c.note,
  version: c.version, approved_on: c.approved_on, under_recheck: c.under_recheck === true,
  ...(c.history_count != null ? { text_version: c.text_version ?? null, history_count: c.history_count, last_change_kind: c.last_change_kind ?? null } : {}) });
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function lawProvisionRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  app.use('*', async (c, next) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'law-provisions', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    if (!(await publicApiOn(db))) return c.json({ error: 'not_published' }, 404);
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=300');
  });
  const head = (cells: any[]) => {
    const dates = cells.map((x) => x.coded_on).sort();
    return { wording: 'draft', notice: NOTICE, codebook_version: versionLabel(CURRENT_CODEBOOK.version), codebook_versions_in_answers: [...new Set(cells.map((x) => versionLabel(x.codebook_version)))].sort(), coded_from: dates[0] ?? null, coded_to: dates[dates.length - 1] ?? null };
  };
  const provisionsOut = (keys?: Set<string>) => CURRENT_CODEBOOK.provisions.filter((p) => !keys || keys.has(p.key)).map((p, i) => ({ key: p.key, theme: p.theme, label: p.label, question: p.question, position: i + 1 }));

  app.get('/meta', async (c) => {
    const scope = scopeOf(c.req.query('scope_type'));
    if (scope === null) return c.json(SCOPE_INVALID, 400);
    const [laws, cells] = [await publicLaws(db, { scope_type: scope }), await publicCells(db, { scope_type: scope })];
    const zero = () => Object.fromEntries(VALUES.map((v) => [v.key, 0])) as Record<string, number>;
    const by = zero();
    // counts per value for each law and for each provision (audit A8): published answers only, never summed across scope types
    const byLaw: Record<string, Record<string, number>> = Object.fromEntries(laws.map((l) => [l.id, zero()]));
    const byProvision: Record<string, Record<string, Record<string, number>>> = {};
    for (const x of cells) {
      by[x.value] = (by[x.value] ?? 0) + 1;
      byLaw[x.law_id] ??= zero(); byLaw[x.law_id]![x.value] = (byLaw[x.law_id]![x.value] ?? 0) + 1;
      const p = (byProvision[x.provision_key] ??= {}); const g = (p[x.scope_type] ??= zero()); g[x.value] = (g[x.value] ?? 0) + 1;
    }
    return c.json({ ...head(cells), laws: laws.map(lawOut), provisions: CURRENT_CODEBOOK.provisions.length, cells: cells.length, cells_with_quote: cells.filter((x) => x.quote).length,
      cells_under_recheck: cells.filter((x) => x.under_recheck).length, by_value: by, by_law_value: byLaw, by_provision_value: byProvision,
      counts_note: 'Published answers only. by_provision_value is grouped by scope type: answers of general laws are never counted together with those of AI-specific laws.',
      method: 'Each cell was coded from the official text named for its law. First release: every quotation was checked by program to sit inside the article cited, every cell was coded again by an independent AI check, and only cells on which both agreed were approved; later updates and re-checks are approved by a person. "Not found" means not found in that text on the coding date.' });
  });

  app.get('/codebook', (c) => c.json({ wording: 'draft', notice: NOTICE, ...publicCodebook() }));

  /** S2: the history fields of each cell (while the history is public), and the cells as published on a day (`as_of`). */
  const withHistory = async <T extends { law_id: string; provision_key: string }>(cells: T[]) => {
    if (!cells.length || !(await publicHistoryOn(db))) return cells;
    const counts = await historyCounts(db, [...new Set(cells.map((x) => x.law_id))]);
    const tv = new Map((await db.query<{ law_id: string; provision_key: string; id: string; stage: string; text_date: string | null }>(`SELECT c.law_id, c.provision_key, t.id, t.stage, t.text_date
      FROM lpm_cells c JOIN lpm_text_versions t ON t.id = c.text_version_id WHERE c.law_id = ANY($1::text[])`, [[...new Set(cells.map((x) => x.law_id))]])).rows.map((r) => [`${r.law_id}/${r.provision_key}`, r]));
    return cells.map((x) => { const k = `${x.law_id}/${x.provision_key}`, t = tv.get(k) as any;
      return { ...x, history_count: counts.get(k)?.history_count ?? 0, last_change_kind: counts.get(k)?.last_change_kind ?? null, text_version: (x as any).text_version ?? (t ? { id: t.id, stage: t.stage, text_date: t.text_date } : null) }; });
  };
  const cellsAsOf = async (date: string, laws: any[], provisions?: string[]) => {
    const scope = new Map(laws.map((l) => [l.id, l.scope_type]));
    const rows = await asOf(db, date, 'answer_date', { laws: laws.map((l) => l.id), ...(provisions ? { provisions } : {}) });
    const tvs = new Map((await db.query<{ id: string; stage: string; text_date: string | null }>(`SELECT id, stage, text_date FROM lpm_text_versions WHERE law_id = ANY($1::text[])`, [laws.map((l) => l.id)])).rows.map((t) => [t.id, t]));
    return rows.map((v: any) => ({ law_id: v.law_id, provision_key: v.provision_key, value: v.value, structured: v.structured, articles: v.articles, quote: v.quote, quote_language: v.quote_language, quote_translation: v.quote_translation,
      source_url: v.source_url, coded_on: v.coded_on, note: v.note, version: v.version_no, under_recheck: false, approved_on: v.approved_at ? new Date(v.approved_at).toISOString().slice(0, 10) : null, codebook_version: v.codebook_version,
      scope_type: scope.get(v.law_id), text_version: tvs.get(v.text_version_id) ? { id: v.text_version_id, stage: tvs.get(v.text_version_id)!.stage, text_date: tvs.get(v.text_version_id)!.text_date } : null }));
  };

  const matrix = async (q: { laws?: string; provisions?: string; theme?: string; scope_type?: string; as_of?: string }) => {
    const laws = listOf(q.laws), provs = listOf(q.provisions);
    const scope = scopeOf(q.scope_type);
    if (scope === null) return SCOPE_INVALID;
    if (laws.some((x) => !KEY.test(x)) || provs.some((x) => !KEY.test(x))) return { error: 'invalid', message: 'laws and provisions are comma-separated keys' } as const;
    if (q.theme && !THEMES.some((t) => t.key === q.theme)) return { error: 'invalid', message: 'unknown theme' } as const;
    const known = new Set(CURRENT_CODEBOOK.provisions.map((p) => p.key));
    if (provs.some((x) => !known.has(x))) return { error: 'invalid', message: 'unknown provision' } as const;
    let keys: Set<string> | undefined = provs.length ? new Set(provs) : undefined;
    if (q.theme) keys = new Set(CURRENT_CODEBOOK.provisions.filter((p) => p.theme === q.theme && (!keys || keys.has(p.key))).map((p) => p.key));
    if (q.as_of != null && q.as_of !== '') {
      if (!(await publicHistoryOn(db))) return { error: 'not_published', message: 'as_of is answered once the history of the matrix is public' } as const;
      if (!DAY.test(q.as_of) || Number.isNaN(Date.parse(q.as_of))) return { error: 'invalid', message: 'as_of is a date YYYY-MM-DD' } as const;
    }
    const all = await publicLaws(db, { scope_type: scope });
    const chosen = laws.length ? all.filter((l) => laws.includes(l.id)) : all;
    if (q.as_of) {
      const cells = await withHistory(await cellsAsOf(q.as_of, chosen, keys ? [...keys] : undefined));
      return { laws: chosen.filter((l) => cells.some((x) => x.law_id === l.id)), cells, keys, as_of: q.as_of };
    }
    const cells = await withHistory(await publicCells(db, { laws: chosen.map((l) => l.id), scope_type: scope, ...(keys ? { provisions: [...keys] } : {}) }));
    return { laws: chosen, cells, keys };
  };

  const bad = (c: any, m: { error: string }) => c.json(m, m.error === 'not_published' ? 404 : 400);
  app.get('/matrix', async (c) => {
    const m = await matrix(c.req.query());
    if ('error' in m && m.error) return bad(c, m as { error: string });
    const out: Record<string, Record<string, unknown>> = Object.fromEntries(m.laws.map((l) => [l.id, {}]));
    for (const x of m.cells) out[x.law_id]![x.provision_key] = cellOut(x);
    return c.json({ ...head(m.cells), ...('as_of' in m ? { as_of: m.as_of, as_of_axis: 'answer_date' } : {}), themes: THEMES, values: VALUES.map((v) => ({ key: v.key, label: v.label, definition: v.definition })), laws: m.laws.map(lawOut), provisions: provisionsOut(m.keys), cells: out });
  });

  app.get('/matrix.csv', async (c) => {
    const m = await matrix(c.req.query());
    if ('error' in m && m.error) return bad(c, m as { error: string });
    const labels = new Map(CURRENT_CODEBOOK.provisions.map((p) => [p.key, p]));
    const laws = new Map(m.laws.map((l) => [l.id, l]));
    const head2 = ['law', 'scope_type', 'law_title', 'jurisdiction', 'theme', 'provision', 'provision_label', 'value', 'articles', 'quote', 'quote_language', 'working_translation_not_official', 'structured_values', 'coder_note', 'source_url', 'text_version', 'coded_on', 'codebook_version', 'under_recheck'];
    const rows = m.cells.map((x) => { const l = laws.get(x.law_id), p = labels.get(x.provision_key);
      return [x.law_id, x.scope_type, l?.title, l?.jurisdiction, p?.theme, x.provision_key, p?.label, x.value, x.articles, x.quote, x.quote_language, x.quote_translation, Object.keys(x.structured ?? {}).length ? x.structured : '', x.note, x.source_url, l?.text_version, x.coded_on, versionLabel(x.codebook_version), x.under_recheck ? 'yes' : 'no']; });
    const body = [`"${NOTICE.replace(/"/g, '""')}"`, head2.map(csv).join(','), ...rows.map((r) => r.map(csv).join(','))].join('\r\n') + '\r\n';
    return c.body('﻿' + body, 200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="aipolicy-ai-law-provisions.csv"' });
  });

  app.get('/laws/:id/provisions', async (c) => {
    const id = await resolveLaw(db, c.req.param('id'));
    const law = id ? (await publicLaws(db)).find((l) => l.id === id) : null;
    if (!law) return c.json({ error: 'not_found' }, 404);
    const asOfDay = c.req.query('as_of');
    if (asOfDay) {
      if (!(await publicHistoryOn(db))) return c.json({ error: 'not_published' }, 404);
      if (!DAY.test(asOfDay) || Number.isNaN(Date.parse(asOfDay))) return c.json({ error: 'invalid', message: 'as_of is a date YYYY-MM-DD' }, 400);
      const cells = await withHistory(await cellsAsOf(asOfDay, [law]));
      return c.json({ ...head(cells), as_of: asOfDay, as_of_axis: 'answer_date', law: lawOut(law), themes: THEMES, provisions: provisionsOut(), cells: cells.map(cellOut) });
    }
    const cells = await withHistory(await publicCells(db, { laws: [law.id] }));
    return c.json({ ...head(cells), law: lawOut(law), themes: THEMES, provisions: provisionsOut(), cells: cells.map(cellOut) });
  });

  app.get('/provisions/:key', async (c) => {
    const p = CURRENT_CODEBOOK.provisions.find((x) => x.key === c.req.param('key'));
    if (!p) return c.json({ error: 'not_found' }, 404);
    const scope = scopeOf(c.req.query('scope_type'));
    if (scope === null) return c.json(SCOPE_INVALID, 400);
    const [laws, cells] = [await publicLaws(db, { scope_type: scope }), await publicCells(db, { provisions: [p.key], scope_type: scope })];
    const by = new Map(cells.map((x) => [x.law_id, x]));
    return c.json({ ...head(cells), provision: { ...p, theme_label: THEMES.find((t) => t.key === p.theme)!.label },
      laws: laws.map((l) => ({ law: lawOut(l), cell: by.has(l.id) ? cellOut(by.get(l.id)) : null })) });
  });
  return app;
}
