// Public API of an observatory built on the shared scaffold (M3.0), mounted by app.ts at the definition's apiPath
// (e.g. /v1/enforcement). Read-only. Contract: docs/OBSERVATORY-SCAFFOLD.md §5.
//
//   GET /meta          fields, vocabularies with definitions, source types, sorts, counts, data date, wording status
//   GET /records       list: q, country, the definition's enum filters, year_from/year_to, sort, page, pageSize; facets
//   GET /records/:id   one record (404 unless published)
//   GET /stats         counts for the database page's charts (filters as /records): per facet value, year, country;
//                      amounts per year and currency, never converted (published records only; Dec 2026)
//   GET /methodology   rules, limitations, licence, citation, codebook
//   GET /changes       the public list of changes of published records
//   GET /export.csv    the published records (filters as /records) — needs a free reader account (account/downloads.ts)
//   GET /export.xlsx   the same as Excel, with a Read me and a Codebook sheet — needs a reader account
//   GET /export.json   the same as JSON, with licence and citation — needs a reader account
//   GET /export.r.zip  the same records for R: data CSV, labelled base-R load.R, codebook, README, checksums — needs a
//                      reader account (modules/publishing/r-package.ts)
//   Every export has two licence columns per record: aipolicy's work (CC BY 4.0) and the source content (its own terms).
//
// THE PUBLICATION RULE is enforced in modules/observatory/public.ts (PUB in every WHERE clause). A dataset that is still
// 'planned' in ds_datasets answers 404 everywhere (the rollback of every M3.x milestone).
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { datasetTerms, licenceLink, liveFacts, type DatasetRow } from '../modules/publishing/datasets.js';
import { PUB, buildWhere, csvOf, exportRows, invalidQuery, listPublic, metaOf, publicRecord, statsPublic, vocabList, workbookOf, shownFields, visibilityOf } from '../modules/observatory/public.js';
import type { ObservatoryDef } from '../modules/observatory/types.js';
import { exportFilters, rPackage, zipResponseHeaders } from '../modules/publishing/r-package.js';
import { fieldsFor } from './dictionary.js';

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

export function observatoryRoutes(deps: Deps, d: ObservatoryDef) {
  const { db } = deps;
  const app = new Hono<Env>();
  const dataset = async () => (await db.query<DatasetRow>(`SELECT * FROM ds_datasets WHERE id = $1`, [d.dataset])).rows[0] ?? null;
  // Rollback switch: a planned (or retired) dataset has no public routes.
  app.use('*', async (c, next) => {
    const ds = await dataset();
    if (!ds || ds.status !== 'in_development') return c.json({ error: 'not_found' }, 404);
    await next();
  });
  const cache = (c: any, s = 60) => c.header('Cache-Control', `public, max-age=${s}`);
  const clock = async () => {
    const ds = (await dataset())!;
    const f = await liveFacts(db, ds, { registryPublicMin: Number.MAX_SAFE_INTEGER, registryCellMin: Number.MAX_SAFE_INTEGER });
    return { ds, facts: f };
  };
  const recordUrl = (ds: DatasetRow) => (id: string) => `https://aipolicy.ai${ds.page_url ?? '/'}record/?id=${id}`;

  app.get('/meta', async (c) => {
    const { ds, facts } = await clock();
    cache(c, 300);
    return c.json({ ...metaOf(d, await visibilityOf(db, d)), name: ds.name, status: ds.status, records: facts.counts, data_as_of: facts.data_as_of, wording: d.methodology.wording,
      page_url: ds.page_url, methodology_url: ds.methodology_url });
  });
  app.get('/records', async (c) => {
    const q = c.req.query();
    const bad = invalidQuery(d, q);
    if (bad) return c.json({ error: 'invalid', field: bad }, 400);
    cache(c);
    return c.json(await listPublic(db, d, q));
  });
  app.get('/stats', async (c) => {
    const q = c.req.query();
    const bad = invalidQuery(d, q);
    if (bad) return c.json({ error: 'invalid', field: bad }, 400);
    cache(c);
    return c.json(await statsPublic(db, d, q));
  });
  app.get('/records/:id', async (c) => {
    const r = await publicRecord(db, d, c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    cache(c);
    return c.json(r);
  });
  app.get('/methodology', async (c) => {
    const { ds, facts } = await clock();
    const terms = await datasetTerms(db, d.dataset, { facts });
    cache(c, 300);
    return c.json({ dataset: d.dataset, name: ds.name, wording: d.methodology.wording, rules: d.methodology.rules, limitations: [...(ds.limitations ?? []), ...(d.methodology.limitations ?? [])],
      update: { frequency: ds.update_frequency, policy: ds.update_policy }, data_as_of: facts.data_as_of, ...terms,
      codebook: shownFields(d, await visibilityOf(db, d), 'structure').filter((f) => f.kind !== 'entity').map((f) => ({ field: f.name, label: f.label, kind: f.kind, help: f.help ?? null, values: f.vocab ? vocabList(f.vocab) : null })),
      source_types: vocabList(d.sourceTypes), official_source_types: d.officialSourceTypes });
  });
  app.get('/changes', async (c) => {
    // An integer between 1 and 10 000: a huge number would otherwise reach OFFSET in exponent notation (a server error).
    const page = Math.min(10_000, Math.max(1, Math.floor(Number(c.req.query('page'))) || 1));
    const rows = (await db.query<any>(`SELECT ch.change, ch.date, ch.note, o.id, o.title FROM obs_changes ch JOIN obs_records o ON o.id = ch.record_id
      WHERE ${PUB} AND o.dataset = $1 ORDER BY ch.id DESC LIMIT 50 OFFSET ${(page - 1) * 50}`, [d.dataset])).rows;
    cache(c);
    return c.json({ page, items: rows.map((r) => ({ id: r.id, title: r.title, change: r.change, date: iso(r.date), note: r.note })) });
  });

  const exportOf = async (c: any) => {
    const q = c.req.query();
    const bad = invalidQuery(d, q);
    if (bad) return { error: c.json({ error: 'invalid', field: bad }, 400) };
    if (!(await hit(db, deps.cfg.hashSecret, `${d.dataset}-export`, c.get('clientKey'), 30, 10))) return { error: c.json({ error: 'rate_limited' }, 429) };
    const { ds, facts } = await clock();
    const b = buildWhere(d, q, undefined, await visibilityOf(db, d));
    const terms = await datasetTerms(db, d.dataset, { facts });
    // Per record: aipolicy's own work under the dataset's licence; the source content keeps its own (exportRows).
    const own = terms.licence ? (terms.licence.id === 'CC-BY-4.0' ? 'CC BY 4.0' : terms.licence.name ?? terms.licence.id) : null;
    const t = await exportRows(db, d, b.where, b.params, recordUrl(ds), own);
    const link = licenceLink(terms.licence);
    if (link) c.header('Link', link);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Total-Count', String(t.data.length));
    return { t, ds, terms, facts, q };
  };
  app.get('/export.csv', async (c) => {
    const x = await exportOf(c);
    if (x.error) return x.error;
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', `attachment; filename="aipolicy-ai-${d.dataset}-${new Date().toISOString().slice(0, 10)}.csv"`);
    return c.body(csvOf(x.t!));
  });
  // The same records as JSON (as /v1/intel/export.json): licence and citation at the top, one object per record.
  app.get('/export.json', async (c) => {
    const x = await exportOf(c);
    if (x.error) return x.error;
    c.header('Content-Disposition', `attachment; filename="aipolicy-ai-${d.dataset}-${new Date().toISOString().slice(0, 10)}.json"`);
    return c.json({ dataset: d.dataset, name: x.ds!.name, exported_at: new Date().toISOString(), total: x.t!.data.length, licence: x.terms!.licence, citation: x.terms!.citation,
      fields: x.t!.head.map((name, i) => ({ name, label: x.t!.labels[i] })), records: x.t!.data.map((r) => Object.fromEntries(x.t!.head.map((h, i) => [h, r[i] ?? null]))) });
  });
  app.get('/export.xlsx', async (c) => {
    const x = await exportOf(c);
    if (x.error) return x.error;
    const about = [x.ds!.name, `Exported ${new Date().toISOString().slice(0, 10)} from the records published at that moment (${x.t!.data.length}).`,
      ...d.methodology.rules.map((r) => r.text), ...(x.terms!.licence ? [`Licence: ${x.terms!.licence.name ?? x.terms!.licence.id}. ${x.terms!.licence.scope ?? ''}`] : []),
      ...(x.terms!.citation ? [`Cite as: ${x.terms!.citation.text}`] : [])];
    const buf = await workbookOf(d, x.t!, about);
    c.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    c.header('Content-Disposition', `attachment; filename="aipolicy-ai-${d.dataset}-${new Date().toISOString().slice(0, 10)}.xlsx"`);
    return c.body(new Uint8Array(buf));
  });
  // The same records for R (owner, 24 Nov 2026): the rows of export.csv, typed and labelled from the data dictionary.
  app.get('/export.r.zip', async (c) => {
    const x = await exportOf(c);
    if (x.error) return x.error;
    const t = x.t!;
    const pkg = await rPackage({
      dataset: d.dataset, name: x.ds!.name, version: x.facts!.version, dataAsOf: x.facts!.data_as_of, generatedAt: new Date(),
      tables: [{ file: 'records.csv', title: d.plural, fields: await fieldsFor(db, d.dataset, 'records', t.head, t.labels), rows: t.data }],
      filters: exportFilters(x.q!), licence: x.terms!.licence, citation: x.terms!.citation,
      sourceLicence: ['Content from the sources (texts, documents, data) keeps its own terms: see the column licence (aipolicy\'s work) and the column', 'source_licence (the licence of the source content, as its publisher states it) of every row.'],
      notes: d.methodology.rules.map((r) => r.text), methodologyUrl: x.ds!.methodology_url ? `https://aipolicy.ai${x.ds!.methodology_url}` : null,
    });
    return c.body(pkg.zip as unknown as ArrayBuffer, 200, zipResponseHeaders(pkg.filename, t.data.length));
  });
  return app;
}
