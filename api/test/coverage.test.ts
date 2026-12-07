// M4.11 — coverage matrix and population report: computed from the real tables only (registry, attempts, suggestions,
// each dataset's records, verification dimensions, the latest data-quality run); zeros where zero and "not applicable"
// where a dataset has no such stage; "no records collected yet", never "no activity"; Bias Registry small counts
// withheld; sub-national units present in the data; administrators only; CSV and Excel exports; editable limitations.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller, codeReports } from './helpers.js';
import { runSourcesSync } from '../src/jobs/sources-sync.js';
import { runQualityReport } from '../src/jobs/quality-report.js';
import { computeCoverage } from '../src/modules/coverage/compute.js';
import { exportRows, NO_RECORDS } from '../src/modules/coverage/report.js';
import { TARGETS } from '../src/modules/targets/registry.js';

type Ctx = Awaited<ReturnType<typeof setup>>;

async function seed(ctx: Ctx) {
  const db = ctx.db;
  await runSourcesSync(db, 'test');
  // Incident Map: one published case in NL, one in review in DE, one candidate without a feed (no jurisdiction).
  await db.query(`INSERT INTO im_cases (id, key, title, country, state) VALUES ('IM-AAAAAA','k1','Sample published case','NL','in_review'), ('IM-BBBBBB','k2','Sample case in review','DE','in_review')`);
  await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), published_by = 'Test' WHERE id = 'IM-AAAAAA'`);
  await db.query(`INSERT INTO im_candidates (url, title, state, possible_duplicates) VALUES ('https://news.example.org/a','Possible incident','new','[{"kind":"title","case_id":"IM-AAAAAA"}]')`);
  // Law & Standards: a published record in FR, a pending proposal for a new FR record, a rejected one.
  const rec = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, published_at) VALUES ('legal','law','FR','Sample law','published', now()) RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_proposals (target_type, action, country, title, fields, status) VALUES ('record','create','FR','Sample draft','{}','pending'), ('record','create','FR','Sample rejected','{}','rejected')`);
  // Register: two entries in NL, one of them of a municipality (a sub-national unit), one flagged as a possible duplicate.
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('nl-reg','Sample register','official_register','https://register.example.org',true,'automatic')`);
  for (const [id, unit, dup] of [['AR-1', 'Sample town', null], ['AR-2', null, 'AR-1']] as const) {
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, subnational_unit, public_body, name_original, first_seen, last_seen, possible_duplicate_of)
      VALUES ($1,'system','nl-reg',$1,$2, now(),'NL',$3,$4,'Body','System','s1','s1',$5)`, [id, `https://register.example.org/e#${id}`, unit ? 'local' : 'national', unit, dup]);
  }
  // Enforcement observatory: one candidate in IE.
  await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, state, origin, created_by, created_by_kind) VALUES ('EN-00000001','enforcement','enf_actions','manual:1','Sample action','IE','candidate','manual','Test','person')`);
  // Bias Registry: 3 reports in AT (below the small-count threshold: withheld per country).
  for (const ref of ['R-1', 'R-2', 'R-3']) await db.query(`INSERT INTO reports (ref, consent_version, expires_on, claim_hash, sector, decision_outcome, country, ai_involvement, severity, status)
    VALUES ($1,'v1', current_date + 30, $2, 'x','x','AT','x', 3, 'received')`, [ref, `h-${ref}`]);
  // Verification dimensions: the NL case reviewed by a person; the FR record backed by an official primary source.
  for (const [type, id, dim, value] of [['im_cases', 'IM-AAAAAA', 'human_review', 'individually_reviewed'], ['intel_records', rec, 'source_authority', 'tier1_official_primary'], ['intel_records', rec, 'human_review', 'bulk_published_no_individual_review']]) {
    await db.query(`INSERT INTO ev_verification (subject_type, subject_id, dimension, value, basis, assessed_by, value_hash) VALUES ($1,$2,$3,$4,'test','test',md5($4))`, [type, id, dim, value]);
  }
  // A registered official FR source of Law & Standards collected once (src_attempts), a paid one, a pending suggestion.
  await db.query(`INSERT INTO src_sources (id, name, country, category, official, authority_tier, authority_basis, website, datasets, connector, origin, added_by, languages, enabled, access)
    VALUES ('fr-sample-gazette','Sample gazette','FR','gazette',true,1,'manual','https://gazette.example.fr/','{law-and-standards}','rss','registry','test','{fr}',false,'public'),
           ('fr-sample-paper','Sample paper','FR','media',false,3,'manual','https://paper.example.fr/','{law-and-standards}','rss','registry','test','{fr}',false,'not_collected_paid')`);
  await db.query(`INSERT INTO src_attempts (source_id, kind, finished_at, ok, url) VALUES ('fr-sample-gazette','collection', now(),true,'https://gazette.example.fr/feed')`);
  await db.query(`INSERT INTO src_suggestions (url, url_key, domain, country, datasets, found_by) VALUES ('https://register.example.ie/','register.example.ie','register.example.ie','IE','{algorithm-register}','{manual}')`);
  return { rec };
}
const cellOf = async (ctx: Ctx, j: string, d: string) => (await ctx.db.query<any>(`SELECT * FROM cov_cells WHERE jurisdiction = $1 AND dataset = $2`, [j, d])).rows[0];

describe('coverage matrix and population report', () => {
  it('counts from the real tables: zeros where zero, not applicable where a stage does not exist, small Registry counts withheld', async () => {
    const ctx = await setup();
    const { rec } = await seed(ctx);
    await runQualityReport(ctx.db, 'test');
    const before = JSON.stringify((await ctx.db.query(`SELECT * FROM im_cases ORDER BY id`)).rows) + JSON.stringify((await ctx.db.query(`SELECT id, enabled, trusted FROM src_sources ORDER BY id`)).rows);
    const r = await computeCoverage(ctx.db, 'test');
    expect(JSON.stringify((await ctx.db.query(`SELECT * FROM im_cases ORDER BY id`)).rows) + JSON.stringify((await ctx.db.query(`SELECT id, enabled, trusted FROM src_sources ORDER BY id`)).rows)).toBe(before);
    const countries = (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM countries`)).rows[0]!.n;
    const datasets = (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ds_datasets WHERE id NOT IN ('news','weekly') AND kind <> 'intelligence_observatory'`)).rows[0]!.n;
    // the existing three, the Bias Registry aggregate, every database on the scaffold (planned ones too) and the two record
    // datasets of the observatories (migration 290); the six intelligence observatories are views, not in the matrix
    // derived from the Target Registry (1 Dec 2026: 23): the listed databases with a catalogue row, without the two publications
    const expected = TARGETS.filter((t) => t.dsDataset && ['database', 'tracker'].includes(t.kind)).length;
    expect(datasets).toBe(expected);
    expect(datasets).toBeGreaterThanOrEqual(13);
    expect((await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM cov_cells c JOIN cov_jurisdictions j ON j.code = c.jurisdiction WHERE j.kind <> 'subnational' AND j.kind <> 'unrecorded'`)).rows[0]!.n).toBe(countries * datasets);
    expect(r.ms).toBeGreaterThanOrEqual(0);

    expect(await cellOf(ctx, 'NL', 'incident-map')).toMatchObject({ records_collected: 1, extracted: 1, published: 1, awaiting_review: 0, verified_human: 1, verified: { human_review: 1 }, candidates: 0 });
    expect(await cellOf(ctx, 'DE', 'incident-map')).toMatchObject({ records_collected: 1, published: 0, awaiting_review: 1 });
    expect(await cellOf(ctx, '(none)', 'incident-map')).toMatchObject({ records_collected: 1, candidates: 1, awaiting_review: 1, unresolved_duplicates: 1 });
    const fr = await cellOf(ctx, 'FR', 'law-and-standards');
    // Registered FR sources of Law & Standards: the two added here plus those from the seed files.
    const reg = (await ctx.db.query<any>(`SELECT count(*)::int AS n, count(*) FILTER (WHERE official)::int AS o FROM src_sources WHERE country = 'FR' AND 'law-and-standards' = ANY(datasets)`)).rows[0];
    expect(reg.n).toBeGreaterThanOrEqual(2);
    // Collected: the record and the two proposals for new records (one pending = candidate, one rejected).
    expect(fr).toMatchObject({ records_collected: 3, candidates: 1, extracted: 1, published: 1, rejected: 1, awaiting_review: 1, primary_source_records: 1, verified_human: 0, unresolved_duplicates: 0,
      sources_registered: reg.n, sources_official: reg.o, sources_collected: 1, sources_not_collected: 1, sources_paid: 1, primary_source_coverage: true });
    expect(fr.languages).toContain('fr');
    // The sample law has no status (a required field): it fails validation in the data-quality run.
    expect((await ctx.db.query(`SELECT 1 FROM qa_issues WHERE subject_id = $1 AND severity = 'error'`, [rec])).rows.length).toBeGreaterThan(0);
    expect(fr.valid).toBe(0);
    // The Register has no candidate or review stage: not applicable (NULL), never 0.
    expect(await cellOf(ctx, 'NL', 'algorithm-register')).toMatchObject({ records_collected: 2, published: 2, candidates: null, awaiting_review: null, unresolved_duplicates: 1 });
    expect(await cellOf(ctx, 'NL:Sample town', 'algorithm-register')).toMatchObject({ records_collected: 1 });
    expect((await ctx.db.query<any>(`SELECT kind, country FROM cov_jurisdictions WHERE code = 'NL:Sample town'`)).rows[0]).toEqual({ kind: 'subnational', country: 'NL' });
    expect(await cellOf(ctx, 'IE', 'enforcement')).toMatchObject({ records_collected: 1, candidates: 1, extracted: 0 });
    expect(await cellOf(ctx, 'IE', 'algorithm-register')).toMatchObject({ sources_suggested: 1, sources_identified: 1, sources_registered: 0 });
    // Planned observatory: a row with zeros for every country.
    expect(await cellOf(ctx, 'JP', 'governance-implementation')).toMatchObject({ records_collected: 0, published: 0, sources_registered: 0, primary_source_coverage: false });
    // Bias Registry: 3 reports in AT < threshold → withheld in the cell; the dataset total is exact.
    expect(await cellOf(ctx, 'AT', 'bias-registry')).toMatchObject({ suppressed: true, records_collected: null, awaiting_review: null, published: null });

    const rep = Object.fromEntries((await ctx.db.query<any>(`SELECT dataset, report FROM cov_dataset_days`)).rows.map((x) => [x.dataset, x.report]));
    expect(rep['incident-map']).toMatchObject({ records_collected: 3, published: 1, awaiting_review: 2, candidates: 1, unresolved_duplicates: 1, countries_covered: 2, records_without_jurisdiction: 1 });
    expect(rep['law-and-standards']).toMatchObject({ countries_covered: 1, countries_with_primary_source_coverage: 1, sources_paid: 1 });
    expect(rep['bias-registry']).toMatchObject({ records_collected: 3, awaiting_review: 3, published: null, countries_covered: 1 });
    expect(rep['procurement'].known_gaps.join(' ')).toMatch(/no records collected yet \(this is not evidence of no activity\)/);
    expect(rep['algorithm-register']).toMatchObject({ subnational_units_covered: 1, sources_suggested: 1 });

    // Idempotent: the same data give the same matrix.
    const snap = JSON.stringify((await ctx.db.query(`SELECT jurisdiction, dataset, records_collected, published, sources_registered, verified FROM cov_cells ORDER BY 1, 2`)).rows);
    await computeCoverage(ctx.db, 'test');
    expect(JSON.stringify((await ctx.db.query(`SELECT jurisdiction, dataset, records_collected, published, sources_registered, verified FROM cov_cells ORDER BY 1, 2`)).rows)).toBe(snap);
    const ex = await exportRows(ctx.db);
    expect(ex.matrix.find((m: any) => m.jurisdiction === 'JP' && m.dataset === 'incident-map')).toMatchObject({ status_label: NO_RECORDS, records_collected: 0 });
    expect(ex.matrix.find((m: any) => m.jurisdiction === 'AT' && m.dataset === 'bias-registry')).toMatchObject({ records_collected: 'withheld' });
  });

  it('administrators only; matrix, drill-down, report, limitations and exports', async () => {
    const ctx = await setup();
    await seed(ctx);
    const admin = await staffCaller(ctx, 'admin');
    for (const role of ['analyst', 'editor', 'advisor'] as const) {
      const call = await staffCaller(ctx, role);
      expect((await call('GET', '/coverage')).status).toBe(403);
      expect((await call('GET', '/coverage/export.csv')).status).toBe(403);
    }
    const empty = await (await admin('GET', '/coverage/report')).json() as any;
    expect(empty).toMatchObject({ run: null, datasets: [] });
    expect((await admin('POST', '/coverage/run')).status).toBe(200);
    const m = await (await admin('GET', '/coverage?show=with_records&dataset=incident-map')).json() as any;
    expect(m.rows.map((x: any) => x.code).sort()).toEqual(['(none)', 'DE', 'NL']);   // the candidate without a jurisdiction is shown as such
    expect(m.rows.find((x: any) => x.code === 'NL').cells['incident-map']).toMatchObject({ records: 1, published: 1 });
    const all = await (await admin('GET', '/coverage')).json() as any;
    expect(all.rows.find((x: any) => x.code === 'JP').cells['incident-map'].label).toBe(NO_RECORDS);
    expect(all.rows.find((x: any) => x.code === 'NL').subnational_units).toBe(1);
    const sub = await (await admin('GET', '/coverage?kind=subnational')).json() as any;
    expect(sub.rows.map((x: any) => x.code)).toEqual(['NL:Sample town']);
    const cell = await (await admin('GET', '/coverage/cell?j=FR&dataset=law-and-standards')).json() as any;
    expect(cell.sources.map((s: any) => s.id)).toEqual(expect.arrayContaining(['fr-sample-gazette', 'fr-sample-paper']));
    expect(cell.cell).toMatchObject({ published: 1, primary_source_coverage: true });
    const nl = await (await admin('GET', '/coverage/cell?j=NL&dataset=algorithm-register')).json() as any;
    expect(nl.subnational_units).toEqual([expect.objectContaining({ code: 'NL:Sample town', records_collected: 1 })]);
    expect((await admin('GET', '/coverage/cell?j=XX&dataset=incident-map')).status).toBe(404);

    expect((await admin('PUT', '/coverage/limitations', { jurisdiction: 'NL', dataset: 'algorithm-register', text: 'Only the national register and one municipality are read.' })).status).toBe(200);
    expect((await admin('PUT', '/coverage/limitations', { jurisdiction: '*', dataset: 'procurement', text: 'No procurement portal is collected yet.' })).status).toBe(200);
    expect((await admin('PUT', '/coverage/limitations', { jurisdiction: 'ZZ', dataset: 'procurement', text: 'x' })).status).toBe(400);
    await admin('POST', '/coverage/run');
    const rep = await (await admin('GET', '/coverage/report')).json() as any;
    expect(rep.datasets.find((d: any) => d.dataset === 'procurement').limitations).toBe('No procurement portal is collected yet.');
    expect(rep.datasets.map((d: any) => d.dataset)).toContain('bias-registry');

    const csv = await admin('GET', '/coverage/export.csv');
    expect(csv.headers.get('content-type')).toMatch(/text\/csv/);
    const text = await csv.text();
    expect(text.split('\r\n')[0]).toMatch(/^Dataset id,Dataset,Group,Shown in,Status,Sources identified/);   // Phase 1: group and new database
    expect(text).toMatch(/No procurement portal is collected yet/);
    const mcsv = await (await admin('GET', '/coverage/export.csv?part=matrix')).text();
    expect(mcsv).toMatch(/Only the national register and one municipality are read\./);
    expect(mcsv).toMatch(new RegExp(NO_RECORDS));
    const x = await admin('GET', '/coverage/export.xlsx');
    expect(x.status).toBe(200);
    expect(x.headers.get('content-type')).toMatch(/spreadsheetml/);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM admin_audit WHERE action = 'downloaded the coverage report'`)).rows[0].n).toBe(3);
  });
});

// Owner decision of 18 Nov 2026, night, item 9: the public coverage view. Published records and primary-source coverage
// only; the Bias Registry under its own public rule; nothing of the internal pipeline.
describe('public coverage view (/v1/coverage)', () => {
  it('serves only published aggregates per jurisdiction in scope × public database', async () => {
    const ctx = await setup();
    await seed(ctx);
    const before = await (await ctx.callAnon('GET', '/v1/coverage')).json() as any;
    expect(before).toMatchObject({ computed: false, rows: [], no_records_label: 'no records published yet' });
    await computeCoverage(ctx.db, 'test');
    const res = await ctx.callAnon('GET', '/v1/coverage');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toMatch(/public/);
    const d = await res.json() as any;
    const countries = (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM countries`)).rows[0]!.n;
    expect(d).toMatchObject({ computed: true, jurisdictions_in_scope: countries });
    // Only public databases (never planned observatories, never News or the Weekly).
    const pub = (await ctx.db.query<{ id: string }>(`SELECT id FROM ds_datasets WHERE public AND status <> 'planned' AND kind IN ('database','observatory','registry_aggregate') ORDER BY number NULLS LAST, id`)).rows.map((r) => r.id);
    // Phase 1 (7 Dec 2026): in the order of the 8 + 4 grouping, each column with its database and group
    expect([...d.datasets.map((x: any) => x.id)].sort()).toEqual([...pub].sort());
    expect(d.datasets.map((x: any) => x.grouping?.database_number ?? 99)).toEqual([...d.datasets.map((x: any) => x.grouping?.database_number ?? 99)].sort((a: number, b: number) => a - b));
    expect(d.groups.map((g: any) => g.heading)).toEqual(['The rules', 'The systems', 'The harms', 'The consequences']);
    expect(pub).toEqual(expect.arrayContaining(['incident-map', 'bias-registry', 'law-and-standards', 'algorithm-register']));
    for (const x of d.datasets) expect(x.id).not.toMatch(/^(news|weekly)$/);
    const row = (code: string) => d.rows.find((r: any) => r.code === code);
    expect(row('NL').cells['incident-map']).toEqual({ published: 1, primary_source_coverage: expect.any(Boolean) });
    expect(row('DE').cells['incident-map']).toEqual({ published: 0, primary_source_coverage: expect.any(Boolean) });   // a case in review is not counted
    expect(row('FR').cells['law-and-standards']).toEqual({ published: 1, primary_source_coverage: true });
    expect(row('IE').cells.enforcement ?? { published: 0 }).toMatchObject({ published: 0 });   // a candidate is not counted
    expect(row('NL').cells['algorithm-register'].published).toBe(2);
    // Bias Registry: nothing per country until the Registry's public threshold is reached.
    expect(row('AT').cells['bias-registry']).toEqual({ published: null, withheld: 'below_publication_threshold', primary_source_coverage: null });
    expect(d.datasets.find((x: any) => x.id === 'bias-registry')).toMatchObject({ published: null, withheld: 'below_publication_threshold' });
    // No internal figure, no sub-national unit, no "no jurisdiction" row, no limitation text, no source counts.
    const text = JSON.stringify(d);
    for (const k of ['records_collected', 'candidates', 'extracted', 'awaiting', 'rejected', 'duplicates', 'sources_', 'languages', 'limitations', 'verified', 'last_collection', '(none)', 'Sample town', 'no activity', 'countries tracked'])
      expect(text, k).not.toContain(k);
    expect(d.rows.every((r: any) => ['country', 'supranational', 'international'].includes(r.kind))).toBe(true);
    expect(d.datasets.find((x: any) => x.id === 'law-and-standards')).toMatchObject({ published: 1, jurisdictions_with_records: 1 });
  });

  it('Bias Registry counts follow the Registry public rule: consented reports only, small counts withheld (zero included)', async () => {
    for (const [min, cellMin, at] of [['3', '10', { published: null, withheld: 'fewer_than_cell_min', primary_source_coverage: null }], ['3', '2', { published: 3, primary_source_coverage: false }]] as const) {
      const ctx = await setup({ REGISTRY_PUBLIC_MIN: min, REGISTRY_CELL_MIN: cellMin });
      await seed(ctx);
      await ctx.db.query(`UPDATE reports SET consent_publish = true`);
      await codeReports(ctx.db);   // only reports a reviewer has coded are counted (migration 371, view registry_public_reports)
      await computeCoverage(ctx.db, 'test');
      const d = await (await ctx.callAnon('GET', '/v1/coverage')).json() as any;
      expect(d.rows.find((r: any) => r.code === 'AT').cells['bias-registry']).toEqual(at);
      expect(d.rows.find((r: any) => r.code === 'DE').cells['bias-registry']).toMatchObject({ published: null, withheld: 'fewer_than_cell_min' });   // 0 < N
      expect(d.datasets.find((x: any) => x.id === 'bias-registry').published).toBe(3);
      // A report without consent to an aggregated summary is never counted.
      await ctx.db.query(`UPDATE reports SET consent_publish = false WHERE ref = 'R-1'`);
      expect((await (await ctx.callAnon('GET', '/v1/coverage')).json() as any).datasets.find((x: any) => x.id === 'bias-registry')).toMatchObject({ published: null, withheld: 'below_publication_threshold' });
    }
  });
});
