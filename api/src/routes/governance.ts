// Public API of the AI Governance Implementation Observatory, mounted at /v1/governance-implementation (read-only).
//
//   GET /meta                  what the observatory is, dimensions, layers, value states, counts, licence, citation, wording status
//   GET /indicators            the codebook (draft and approved entries, each labelled; no values)
//   GET /indicators/:id        one codebook entry, its versions and the researchers' decisions, and its public observations
//   GET /jurisdictions         the jurisdictions in scope, by name (whether each has a public observation; nothing else)
//   GET /jurisdictions/:code   per approved indicator: the public observation(s), or "not collected"
//   GET /coverage              per approved indicator, in codebook order: how many public observations and jurisdictions it
//                              has, by value state and (categorical) by value — each indicator on its own, never a total
//                              across indicators and never an order of jurisdictions (Dec 2026, the database page's chart)
//   GET /codebook.csv|.xlsx|.json       the codebook (every indicator with its status; drafts marked) — free with a
//                                        reader account (account/downloads.ts: readerDownload; rate-limited)
//   GET /observations.csv|.xlsx|.json   the public (confirmed) observations only, one row each — free with a reader account
//   GET /codebook.r.zip, /observations.r.zip   each table for R (data CSV, labelled base-R load.R, codebook, README,
//                                        checksums; modules/publishing/r-package.ts) — needs a reader account
//   (migration 146; owner's instruction of 18 Nov 2026, evening: listed like the other databases, with downloads)
//
// THE RULES: values only from gov_public_observations (confirmed by a person, indicator approved, its approved version);
// NO composite score, index, rank, total across indicators or order by value anywhere (test/governance-implementation.test.ts
// walks every response). A dataset that is not 'in_development' answers 404 everywhere (the rollback).
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { datasetTerms, licenceLink } from '../modules/publishing/datasets.js';
import { rPackage, zipResponseHeaders } from '../modules/publishing/r-package.js';
import { fieldsFor } from './dictionary.js';
import {
  LAYERS, VALUE_STATUSES, DATASET_ID, publicIndicator, publicObservation, notCollected, indicatorRows, publicObservations,
  codebookTable, observationsTable, govCsv, govJson, govWorkbook, type GovTable,
} from '../modules/datasets/governance-implementation/index.js';

export function governanceRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  app.use('*', async (c, next) => {
    const ds = (await db.query<{ status: string }>(`SELECT status FROM ds_datasets WHERE id = $1`, [DATASET_ID])).rows[0];
    if (!ds || ds.status !== 'in_development') return c.json({ error: 'not_found' }, 404);
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=60');
  });

  app.get('/meta', async (c) => {
    const ds = (await db.query<any>(`SELECT name, description, coverage, licence_scope, limitations FROM ds_datasets WHERE id = $1`, [DATASET_ID])).rows[0];
    const dims = (await db.query<any>(`SELECT id, label, definition FROM gov_dimensions ORDER BY position`)).rows;
    const n = (await db.query<any>(`SELECT count(*) FILTER (WHERE status = 'approved')::int AS approved, count(*) FILTER (WHERE status = 'draft')::int AS draft FROM gov_indicators`)).rows[0];
    const o = (await db.query<any>(`SELECT count(*)::int AS observations, count(DISTINCT jurisdiction)::int AS jurisdictions,
      count(DISTINCT jurisdiction) FILTER (WHERE value_status = 'value')::int AS with_values FROM gov_public_observations`)).rows[0];
    return c.json({
      dataset: DATASET_ID, name: ds.name, wording: 'approved',
      what_it_is: 'A researcher-controlled framework of indicators, each observed on its own per jurisdiction and period, with its source and evidence. It is not a ranking.',
      rules: [
        'Each indicator is defined in the codebook (concept, operational definition, unit, source, coding rules, evidence requirements, missing-data treatment, update frequency, limitations) and is a draft until a researcher approves it.',
        'Only approved indicators show values, and only values a person has confirmed, each with its source and evidence.',
        'Missing data is shown as its state (not collected, not applicable, no evidence found), never as 0 or "no".',
        'Values proposed from the platform\'s own published data are checked and confirmed by a person before they are shown.',
        'There is no composite measure and no ordering of jurisdictions: each indicator is shown on its own, and jurisdictions are listed by name.',
      ],
      per_indicator_only: true,
      dimensions: dims, layers: Object.entries(LAYERS).map(([id, l]) => ({ id, ...l })), value_states: Object.entries(VALUE_STATUSES).map(([id, s]) => ({ id, ...s })),
      counts: { indicators_approved: n.approved, indicators_draft: n.draft, public_observations: o.observations, jurisdictions_with_public_observations: o.jurisdictions, jurisdictions_with_confirmed_values: o.with_values },
      downloads: { codebook: { csv: '/v1/governance-implementation/codebook.csv', xlsx: '/v1/governance-implementation/codebook.xlsx', json: '/v1/governance-implementation/codebook.json' },
        observations: { csv: '/v1/governance-implementation/observations.csv', xlsx: '/v1/governance-implementation/observations.xlsx', json: '/v1/governance-implementation/observations.json' } },
      limitations: ds.limitations ?? [], licence_scope: ds.licence_scope, ...(await datasetTerms(db, DATASET_ID)),
    });
  });

  app.get('/indicators', async (c) => {
    const f = { dimension: c.req.query('dimension') || undefined, layer: c.req.query('layer') || undefined, status: c.req.query('status') || undefined };
    if (f.layer && !(f.layer in LAYERS)) return c.json({ error: 'invalid', field: 'layer' }, 400);
    if (f.status && !['draft', 'approved'].includes(f.status)) return c.json({ error: 'invalid', field: 'status' }, 400);
    if (f.dimension && !/^[a-z_]{1,40}$/.test(f.dimension)) return c.json({ error: 'invalid', field: 'dimension' }, 400);
    const rows = await indicatorRows(db, f);
    return c.json({ items: rows.map(publicIndicator), total: rows.length });
  });

  app.get('/indicators/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^GOV-[A-Z]{3}-[0-9]{2}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    const i = (await indicatorRows(db)).find((x) => x.id === id);
    if (!i) return c.json({ error: 'not_found' }, 404);
    const versions = (await db.query<any>(`SELECT version, saved_at, change_note FROM gov_indicator_versions WHERE indicator_id = $1 ORDER BY version DESC`, [id])).rows
      .map((v) => ({ version: v.version, saved_on: new Date(v.saved_at).toISOString().slice(0, 10), change_note: v.change_note }));
    const decisions = (await db.query<any>(`SELECT version, decision, decided_at, methodology_ref, basis FROM gov_indicator_approvals WHERE indicator_id = $1 ORDER BY decided_at DESC, id DESC`, [id])).rows
      // Who decided, truthfully (migration 257): a researcher's own decision, or the owner's decision of 24 Nov 2026 after an independent source check.
      .map((d) => ({ version: d.version, decision: d.decision, decided_on: new Date(d.decided_at).toISOString().slice(0, 10), methodology_ref: d.methodology_ref, by: d.basis === 'owner_decision' ? 'the owner, by decision after an independent source check' : 'a researcher' }));
    const obs = i.status === 'approved' ? (await publicObservations(db, { indicator: id })).map((o) => publicObservation(o, i)) : [];
    return c.json({ indicator: publicIndicator(i), versions, decisions, observations: obs,
      note: i.status === 'approved' ? 'Values are shown per jurisdiction, listed by name. Jurisdictions without an observation are "not collected".' : 'This indicator is a draft awaiting a researcher\'s approval: no values are shown.' });
  });

  app.get('/coverage', async (c) => {
    const approved = (await indicatorRows(db)).filter((i) => i.status === 'approved');
    const dims = (await db.query<any>(`SELECT id FROM gov_dimensions ORDER BY position`)).rows.map((d) => d.id as string);
    const obs = await publicObservations(db, {});
    const items = approved
      .sort((a, b) => dims.indexOf(a.dimension) - dims.indexOf(b.dimension) || a.id.localeCompare(b.id))
      .map((i) => {
        const pi = publicIndicator(i);
        const mine = obs.filter((o) => o.indicator_id === i.id);
        const states = Object.entries(VALUE_STATUSES).map(([id, st]) => ({ id, label: st.label, n: mine.filter((o) => o.value_status === id).length })).filter((x) => x.id !== 'not_collected');
        const values = i.value_type === 'categorical' ? (i.allowed_values ?? []).map((a: any) => ({ code: a.code, label: a.label, n: mine.filter((o) => o.value_status === 'value' && o.value_code === a.code).length })) : [];
        return { indicator: { id: pi.id, name: pi.name, dimension: pi.dimension, dimension_label: pi.dimension_label, layer: pi.layer, layer_label: pi.layer_label, value_type: pi.value_type },
          observations: mine.length, jurisdictions: new Set(mine.map((o) => o.jurisdiction)).size, states, values };
      });
    return c.json({ items, in_scope: (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM countries`)).rows[0]!.n,
      note: 'Each indicator is shown on its own: how many jurisdictions have a confirmed observation of it. A jurisdiction without an observation has nothing collected yet; this says nothing about the jurisdiction. There is no total across indicators.' });
  });

  app.get('/jurisdictions', async (c) => {
    const rows = (await db.query<any>(`SELECT c.code, c.name, c.kind, EXISTS (SELECT 1 FROM gov_public_observations o WHERE o.jurisdiction = c.code) AS has_public_observations
      FROM countries c ORDER BY c.name COLLATE "C", c.code`)).rows;
    return c.json({ items: rows, total: rows.length, note: 'Jurisdictions in scope, listed by name. A jurisdiction without a public observation has nothing collected yet; this says nothing about the jurisdiction.' });
  });

  app.get('/jurisdictions/:code', async (c) => {
    const code = c.req.param('code').toUpperCase();
    if (!/^[A-Z]{2,3}$/.test(code)) return c.json({ error: 'not_found' }, 404);
    const j = (await db.query<any>(`SELECT code, name, kind, region FROM countries WHERE code = $1`, [code])).rows[0];
    if (!j) return c.json({ error: 'not_found' }, 404);
    const all = await indicatorRows(db);
    const approved = all.filter((i) => i.status === 'approved');
    const obs = await publicObservations(db, { jurisdiction: code });
    const dims = (await db.query<any>(`SELECT id, label FROM gov_dimensions ORDER BY position`)).rows;
    const groups = dims.map((d) => ({ dimension: d.id, dimension_label: d.label,
      indicators: approved.filter((i) => i.dimension === d.id).map((i) => {
        const mine = obs.filter((o) => o.indicator_id === i.id);
        return { indicator: publicIndicator(i), observations: mine.length ? mine.map((o) => publicObservation(o, i)) : [notCollected(i.id, code, j.name)] };
      }) })).filter((g) => g.indicators.length);
    return c.json({ jurisdiction: j, groups, indicators_awaiting_approval: all.length - approved.length,
      note: 'Each indicator is shown on its own. There is no total, score or comparison across indicators or jurisdictions.' });
  });

  // ---------------------------------------------------------------- downloads (behind the reader-account gate in app.ts)
  const TABLES = {
    codebook: { build: codebookTable, sheet: 'Codebook', about: 'Every indicator of the codebook with its status. A draft is awaiting a researcher\'s approval and has no values.' },
    observations: { build: observationsTable, sheet: 'Observations', about: 'Only observations a person has confirmed, of indicators a researcher has approved, coded under the approved version. One row per indicator, jurisdiction and period, listed by jurisdiction name. A missing-data state has no value.' },
  } as const;
  const exportOf = async (c: any, table: keyof typeof TABLES) => {
    if (!(await hit(db, deps.cfg.hashSecret, `${DATASET_ID}-export`, c.get('clientKey'), 30, 10))) return { error: c.json({ error: 'rate_limited' }, 429) };
    const ds = (await db.query<{ name: string }>(`SELECT name FROM ds_datasets WHERE id = $1`, [DATASET_ID])).rows[0]!;
    const terms = await datasetTerms(db, DATASET_ID);
    const own = terms.licence ? (terms.licence.id === 'CC-BY-4.0' ? 'CC BY 4.0' : terms.licence.name ?? terms.licence.id) : null;
    const t: GovTable = await TABLES[table].build(db, own);
    const link = licenceLink(terms.licence);
    if (link) c.header('Link', link);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Total-Count', String(t.data.length));
    return { t, ds, terms };
  };
  const file = (table: string, ext: string) => `attachment; filename="aipolicy-ai-${DATASET_ID}-${table}-${new Date().toISOString().slice(0, 10)}.${ext}"`;
  for (const table of Object.keys(TABLES) as (keyof typeof TABLES)[]) {
    app.get(`/${table}.csv`, async (c) => {
      const x = await exportOf(c, table);
      if (x.error) return x.error;
      c.header('Content-Type', 'text/csv; charset=utf-8');
      c.header('Content-Disposition', file(table, 'csv'));
      return c.body(govCsv(x.t!));
    });
    app.get(`/${table}.json`, async (c) => {
      const x = await exportOf(c, table);
      if (x.error) return x.error;
      c.header('Content-Disposition', file(table, 'json'));
      return c.json({ dataset: DATASET_ID, name: x.ds!.name, table, exported_at: new Date().toISOString(), total: x.t!.data.length, licence: x.terms!.licence, citation: x.terms!.citation,
        note: TABLES[table].about, fields: x.t!.head.map((name, i) => ({ name, label: x.t!.labels[i] })), [table]: govJson(x.t!) });
    });
    app.get(`/${table}.xlsx`, async (c) => {
      const x = await exportOf(c, table);
      if (x.error) return x.error;
      const about = [x.ds!.name, `Exported ${new Date().toISOString().slice(0, 10)}: ${TABLES[table].about}`,
        'It is not a ranking, and it has no overall score or index: each indicator is shown on its own, per jurisdiction.',
        ...(x.terms!.licence ? [`Licence: ${x.terms!.licence.name ?? x.terms!.licence.id}. ${x.terms!.licence.scope ?? ''}`] : []),
        ...(x.terms!.citation ? [`Cite as: ${x.terms!.citation.text}`] : [])];
      const buf = await govWorkbook(x.t!, TABLES[table].sheet, about);
      c.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      c.header('Content-Disposition', file(table, 'xlsx'));
      return c.body(new Uint8Array(buf));
    });
    // The same table for R (owner, 24 Nov 2026). The codebook table's data file is indicators.csv, so that it does not
    // clash with the package's own codebook.csv.
    app.get(`/${table}.r.zip`, async (c) => {
      const x = await exportOf(c, table);
      if (x.error) return x.error;
      const t = x.t!;
      const pkg = await rPackage({
        dataset: DATASET_ID, slug: `${DATASET_ID}-${table}`, name: x.ds!.name, version: x.terms!.citation?.version ?? null, dataAsOf: x.terms!.citation?.data_as_of ?? null, generatedAt: new Date(),
        tables: [{ file: table === 'codebook' ? 'indicators.csv' : 'observations.csv', title: TABLES[table].sheet, fields: await fieldsFor(db, DATASET_ID, table, t.head, t.labels), rows: t.data }],
        filters: {}, licence: x.terms!.licence, citation: x.terms!.citation,
        sourceLicence: table === 'observations'
          ? ['Laws, official pages and reports cited as evidence keep their own terms: see the column source_licence of every row', '(the licence of the source content, as recorded in the source registry). Evidence is a short quotation only.']
          : ['The codebook is aipolicy\'s own work (column licence).'],
        notes: [TABLES[table].about, 'It is not a ranking, and it has no overall score or index: each indicator is shown on its own, per jurisdiction.'],
        methodologyUrl: 'https://aipolicy.ai/governance-implementation/codebook/',
      });
      return c.body(pkg.zip as unknown as ArrayBuffer, 200, zipResponseHeaders(pkg.filename, t.data.length));
    });
  }

  return app;
}
