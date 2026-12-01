// Public API of the AI Law Provision Matrix (docs/LAW-PROVISION-MATRIX.md), mounted at /v1/law-provisions. Read-only.
// Only cells a person approved, and only for laws whose Law & Standards record is public. Wording is DRAFT.
// Every answer carries the notice "Information, not legal advice" and the coding dates. The owner's switch
// (lpm_settings.public_api) turns every route into 404 { error: 'not_published' }.
//
//   GET /meta                      what is published: laws, counts per value, coding dates, codebook version
//   GET /codebook                  the codebook: themes, values with their definitions, provisions
//   GET /matrix                    ?laws=a,b&provisions=x,y&theme=   laws × provisions with every published cell
//   GET /matrix.csv                the same as a CSV file (one row per cell)
//   GET /laws/{id}/provisions      one law (matrix key, Law & Standards record id or public key) with its cells
//   GET /provisions/{key}          one provision across every coded law (the future Provision Library)
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { CURRENT_CODEBOOK, THEMES, VALUES } from '../modules/datasets/law-provisions/codebook.js';
import { NOTICE, publicApiOn, publicCells, publicCodebook, publicLaws, resolveLaw } from '../modules/datasets/law-provisions/store.js';

const KEY = /^[a-z][a-z0-9_-]{1,59}$/;
const listOf = (v: string | undefined) => [...new Set((v ?? '').split(',').map((x) => x.trim()).filter(Boolean))];
/** CSV cell: quoted, and a leading = + - @ neutralised so a spreadsheet never runs it as a formula. */
const csv = (v: unknown) => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };

const lawOut = (l: any) => ({ id: l.id, record_id: l.record_id, record_key: l.record_key, title: l.title, original_title: l.original_title, short_name: l.short_name, jurisdiction: l.jurisdiction, country: l.country,
  status: l.status, adopted_on: l.adopted_on, in_force_on: l.in_force_on, official_url: l.official_url, text_version: l.text_version, language: l.language, language_note: l.language_note,
  source_url: l.source_url, source_note: l.source_note, coded_on: l.coded_on, codebook_version: l.codebook_version, cells_published: l.cells_published,
  record_page: `/intelligence-hub/record/?id=${encodeURIComponent(l.record_id)}` });
const cellOut = (c: any) => ({ law: c.law_id, provision: c.provision_key, value: c.value, structured: c.structured ?? {}, articles: c.articles, quote: c.quote, quote_language: c.quote_language,
  quote_translation: c.quote_translation, translation_status: c.quote_translation ? 'aipolicy working translation, not official' : null, source_url: c.source_url, coded_on: c.coded_on, note: c.note,
  version: c.version, approved_on: c.approved_on, under_recheck: c.under_recheck === true });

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
    return { wording: 'draft', notice: NOTICE, codebook_version: CURRENT_CODEBOOK.version, coded_from: dates[0] ?? null, coded_to: dates[dates.length - 1] ?? null };
  };
  const provisionsOut = (keys?: Set<string>) => CURRENT_CODEBOOK.provisions.filter((p) => !keys || keys.has(p.key)).map((p, i) => ({ key: p.key, theme: p.theme, label: p.label, question: p.question, position: i + 1 }));

  app.get('/meta', async (c) => {
    const [laws, cells] = [await publicLaws(db), await publicCells(db)];
    const by: Record<string, number> = Object.fromEntries(VALUES.map((v) => [v.key, 0]));
    for (const x of cells) by[x.value] = (by[x.value] ?? 0) + 1;
    return c.json({ ...head(cells), laws: laws.map(lawOut), provisions: CURRENT_CODEBOOK.provisions.length, cells: cells.length, cells_with_quote: cells.filter((x) => x.quote).length,
      cells_under_recheck: cells.filter((x) => x.under_recheck).length, by_value: by,
      method: 'Each cell was coded from the official text named for its law. First release: every quotation was checked by program to sit inside the article cited, every cell was coded again by an independent AI check, and only cells on which both agreed were approved; later updates and re-checks are approved by a person. "Not found" means not found in that text on the coding date.' });
  });

  app.get('/codebook', (c) => c.json({ wording: 'draft', notice: NOTICE, ...publicCodebook() }));

  const matrix = async (q: { laws?: string; provisions?: string; theme?: string }) => {
    const laws = listOf(q.laws), provs = listOf(q.provisions);
    if (laws.some((x) => !KEY.test(x)) || provs.some((x) => !KEY.test(x))) return { error: 'invalid', message: 'laws and provisions are comma-separated keys' } as const;
    if (q.theme && !THEMES.some((t) => t.key === q.theme)) return { error: 'invalid', message: 'unknown theme' } as const;
    const known = new Set(CURRENT_CODEBOOK.provisions.map((p) => p.key));
    if (provs.some((x) => !known.has(x))) return { error: 'invalid', message: 'unknown provision' } as const;
    let keys: Set<string> | undefined = provs.length ? new Set(provs) : undefined;
    if (q.theme) keys = new Set(CURRENT_CODEBOOK.provisions.filter((p) => p.theme === q.theme && (!keys || keys.has(p.key))).map((p) => p.key));
    const all = await publicLaws(db);
    const chosen = laws.length ? all.filter((l) => laws.includes(l.id)) : all;
    const cells = await publicCells(db, { laws: chosen.map((l) => l.id), ...(keys ? { provisions: [...keys] } : {}) });
    return { laws: chosen, cells, keys };
  };

  app.get('/matrix', async (c) => {
    const m = await matrix(c.req.query());
    if ('error' in m) return c.json(m, 400);
    const out: Record<string, Record<string, unknown>> = Object.fromEntries(m.laws.map((l) => [l.id, {}]));
    for (const x of m.cells) out[x.law_id]![x.provision_key] = cellOut(x);
    return c.json({ ...head(m.cells), themes: THEMES, values: VALUES.map((v) => ({ key: v.key, label: v.label, definition: v.definition })), laws: m.laws.map(lawOut), provisions: provisionsOut(m.keys), cells: out });
  });

  app.get('/matrix.csv', async (c) => {
    const m = await matrix(c.req.query());
    if ('error' in m) return c.json(m, 400);
    const labels = new Map(CURRENT_CODEBOOK.provisions.map((p) => [p.key, p]));
    const laws = new Map(m.laws.map((l) => [l.id, l]));
    const head2 = ['law', 'law_title', 'jurisdiction', 'theme', 'provision', 'provision_label', 'value', 'articles', 'quote', 'quote_language', 'working_translation_not_official', 'structured_values', 'coder_note', 'source_url', 'text_version', 'coded_on', 'codebook_version', 'under_recheck'];
    const rows = m.cells.map((x) => { const l = laws.get(x.law_id), p = labels.get(x.provision_key);
      return [x.law_id, l?.title, l?.jurisdiction, p?.theme, x.provision_key, p?.label, x.value, x.articles, x.quote, x.quote_language, x.quote_translation, Object.keys(x.structured ?? {}).length ? x.structured : '', x.note, x.source_url, l?.text_version, x.coded_on, x.codebook_version, x.under_recheck ? 'yes' : 'no']; });
    const body = [`"${NOTICE.replace(/"/g, '""')}"`, head2.map(csv).join(','), ...rows.map((r) => r.map(csv).join(','))].join('\r\n') + '\r\n';
    return c.body('﻿' + body, 200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="aipolicy-ai-law-provisions.csv"' });
  });

  app.get('/laws/:id/provisions', async (c) => {
    const id = await resolveLaw(db, c.req.param('id'));
    const law = id ? (await publicLaws(db)).find((l) => l.id === id) : null;
    if (!law) return c.json({ error: 'not_found' }, 404);
    const cells = await publicCells(db, { laws: [law.id] });
    return c.json({ ...head(cells), law: lawOut(law), themes: THEMES, provisions: provisionsOut(), cells: cells.map(cellOut) });
  });

  app.get('/provisions/:key', async (c) => {
    const p = CURRENT_CODEBOOK.provisions.find((x) => x.key === c.req.param('key'));
    if (!p) return c.json({ error: 'not_found' }, 404);
    const [laws, cells] = [await publicLaws(db), await publicCells(db, { provisions: [p.key] })];
    const by = new Map(cells.map((x) => [x.law_id, x]));
    return c.json({ ...head(cells), provision: { ...p, theme_label: THEMES.find((t) => t.key === p.theme)!.label },
      laws: laws.map((l) => ({ law: lawOut(l), cell: by.has(l.id) ? cellOut(by.get(l.id)) : null })) });
  });
  return app;
}
