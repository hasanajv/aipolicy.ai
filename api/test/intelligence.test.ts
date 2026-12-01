// Phase 5 intelligence layer, deterministic parts (docs/INTELLIGENCE.md; migration-plan M5.2–M5.6). The rules under test:
// published data only (a case in review, a candidate, a hidden entry, an unlisted database never count); provenance on
// every block of figures; country profiles with the latest update, primary-source coverage from the dated coverage run,
// the Bias Registry only under its public rule, governance indicators approved by a researcher only (each on its own),
// and an explicit missing-coverage section ("no records published yet", never "no activity"); organisation profiles from
// entities named by PUBLISHED records only; sector profiles through the open table of correspondences; time series with
// the coverage-change caveat; cross-database related records from CONFIRMED links only (a proposed link never appears
// anywhere); and NO ranking, score or index in any response — lists ordered by name.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { UNLISTED_BY_DESIGN } from '../src/routes/dictionary.js';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';
import type { Db } from '../src/db.js';
import { computeCoverage } from '../src/modules/coverage/compute.js';
import { OBSERVATORY_DEFS } from '../src/modules/datasets/index.js';
import { seedCodebook, decideIndicator, recordObservation, type Actor } from '../src/modules/datasets/governance-implementation/index.js';
import { ADAPTERS, NOTES, RELATION_LABELS, RECORD_OBSERVATORIES, OBSERVATORY_SECTOR_TABLES, OBS_MENTION_TYPES, SECTORS, SOURCE_LABELS, WORDING, API_WORDING } from '../src/modules/intelligence/index.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const CONTENT = JSON.parse(fs.readFileSync(new URL('../../site/src/content/hub/intelligence.json', import.meta.url), 'utf8'));

async function staff(db: Db, role: string): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,'x',false) RETURNING id`,
    [`${role}-${crypto.randomBytes(4).toString('hex')}@staff.test`, `Test ${role}`, role])).rows[0]!.id;
  return { name: `Test ${role}`, staffId: id, role };
}

/** Published and unpublished records in several databases, entities that name them, and links in every state. */
async function seed(ctx: Ctx) {
  const db = ctx.db;
  // A small fixture across datasets: the completeness rule's threshold is switched off (0) here (test/sparse-fields.test.ts).
  await db.query(`INSERT INTO cfg_values (key, value, updated_by) VALUES ('publication.sparse_field_threshold_percent', '0'::jsonb, 'test')`);
  const p = await staff(db, 'analyst');
  // Incident Map: NL published (2023, social benefits), NL in review, DE published (2021, health).
  await db.query(`INSERT INTO im_cases (id, key, title, country, state, year, sector, deployer) VALUES
    ('IM-AAAAAA','k1','Sample published case (NL)','NL','in_review',2023,'social_benefits','Sample Benefits Agency'),
    ('IM-BBBBBB','k2','Sample case in review (NL)','NL','in_review',2024,'social_benefits','Sample Benefits Agency'),
    ('IM-CCCCCC','k3','Sample published case (DE)','DE','in_review',2021,'health','')`);
  await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), first_published_at = now(), published_by = 'Test' WHERE id IN ('IM-AAAAAA','IM-CCCCCC')`);
  // Law & Standards: FR published (adopted 2024, healthcare), FR draft.
  const law = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, published_at, adopted_on, sectors) VALUES
    ('legal','law','FR','Sample law (FR)','published', now(), '2024-05-02', '{healthcare}') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_records (kind, subtype, country, title, state) VALUES ('legal','law','FR','Sample draft law (FR)','awaiting_verification')`);
  // Register: NL two entries (one stated social benefits, one keyword-rule social benefits), one hidden.
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('nl-reg','Sample register','official_register','https://register.example.org',true,'automatic')`);
  for (const [id, basis, hidden, year] of [['AR-1', 'source_field', false, 2020], ['AR-2', 'rule', false, null], ['AR-3', 'source_field', true, 2022]] as const)
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen, policy_area, policy_area_basis, start_year, start_date, hidden_at)
      VALUES ($1,'system','nl-reg',$1,$2, now(),'NL','national','Sample Benefits Agency',$3,'s1','s1','social_benefits',$4,$5,$7,$6)`,
      [id, `https://register.example.org/e#${id}`, `Sample system ${id}`, basis, year, hidden ? new Date() : null, year == null ? null : String(year)]);
  // Enforcement observatory: one published record in NL (by a person), one candidate in NL.
  for (const [id, state] of [['EN-0000000A', 'published'], ['EN-0000000B', 'candidate']] as const)
    await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, year, state, origin, created_by, created_by_kind, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
      VALUES ($1,'enforcement','enf_actions',$1,$2,'NL',2025,$3,'manual','Test','person',$4,$4,$5,$5,$5)`,
      [id, `Sample enforcement action ${id}`, state, state === 'published' ? p.staffId : null, state === 'published' ? new Date() : null]);
  await db.query(`INSERT INTO enf_actions (id) VALUES ('EN-0000000A'), ('EN-0000000B')`);
  // Entities: one authority named by the published case, the published Register entries and the hidden one; a company
  // named only by the case in review; a second authority merged into the first.
  await db.query(`INSERT INTO ent_entities (id, type, name, country, status, origin, created_by) VALUES
    ('E-AUTH-000000000A','AUTH','Sample Benefits Agency','NL','candidate','algo_systems','test'),
    ('E-CO-000000000B','CO','Sample Unpublished Company',NULL,'candidate','im_cases','test')`);
  await db.query(`INSERT INTO ent_entities (id, type, name, country, status, merged_into, origin, created_by) VALUES ('E-AUTH-000000000C','AUTH','Sample Benefits Agency (old)','NL','merged','E-AUTH-000000000A','algo_systems','test')`);
  const mention = (entity: string, type: string, id: string, field: string, role: string, name: string) => db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, raw_value, name, role, match, confidence)
    VALUES ($1,$2,$3,$4,$5,$5,$6,'same_name','medium')`, [entity, type, id, field, name, role]);
  await mention('E-AUTH-000000000A', 'im_cases', 'IM-AAAAAA', 'deployer', 'deployer', 'Sample Benefits Agency');
  await mention('E-AUTH-000000000A', 'algo_systems', 'AR-1', 'public_body', 'public_body', 'Sample Benefits Agency');
  await mention('E-AUTH-000000000A', 'algo_systems', 'AR-3', 'public_body', 'public_body', 'Sample Benefits Agency');
  await mention('E-AUTH-000000000A', 'enf_actions', 'EN-0000000A', 'respondent_entity_id', 'respondent', 'Sample Benefits Agency');
  await mention('E-CO-000000000B', 'im_cases', 'IM-BBBBBB', 'developer', 'developer', 'Sample Unpublished Company');
  await mention('E-CO-000000000B', 'enf_actions', 'EN-0000000B', 'respondent_entity_id', 'respondent', 'Sample Unpublished Company');
  // Links from the published enforcement record: proposed to the case, proposed to the Register entry, confirmed to the law,
  // confirmed to the hidden Register entry (its other end is not public), confirmed from the candidate to the case.
  await db.query(`INSERT INTO obs_links (record_id, target_type, target_id, relation, basis, state, created_by, confirmed_by) VALUES
    ('EN-0000000A','im_cases','IM-AAAAAA','RELATES_TO','shared_source_document','proposed','rule',NULL),
    ('EN-0000000A','algo_systems','AR-1','RELATES_TO','shared_entity_and_name','proposed','rule',NULL),
    ('EN-0000000A','intel_records',$1,'APPLIES','person','confirmed','Test analyst','Test analyst'),
    ('EN-0000000A','algo_systems','AR-3','RELATES_TO','person','confirmed','Test analyst','Test analyst'),
    ('EN-0000000B','im_cases','IM-AAAAAA','RELATES_TO','person','confirmed','Test analyst','Test analyst')`, [law]);
  // Governance: one indicator approved by a researcher, with a confirmed missing-data observation for NL; the others stay drafts.
  await seedCodebook(db);
  const researcher = await staff(db, 'researcher');
  await decideIndicator(db, 'GOV-REG-03', { decision: 'approve', methodology_ref: 'Sample protocol (test)' }, researcher);
  await recordObservation(db, { indicator_id: 'GOV-REG-03', jurisdiction: 'NL', period: '2026', value_status: 'no_evidence_found', search_note: 'Searched the sample portal (test).', searched_on: '2026-11-20' }, p);
  return { law };
}

const get = async (ctx: Ctx, path: string, status = 200) => { const r = await ctx.callAnon('GET', path); expect(r.status, path).toBe(status); return r.json() as Promise<any>; };

/** Every key of every object, recursively. */
function keys(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) for (const x of v) keys(x, out);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keys(x, out); }
  return out;
}
const RANKING_KEY = /rank|score|index|weight|rating|percentile|^top|position|composite|^order_by|sort_by/i;

describe('intelligence layer (Phase 5, deterministic)', () => {
  it('country profile: published records only, provenance, latest update, coverage run, Bias Registry rule, governance approved only, missing coverage', async () => {
    const ctx = await setup();
    const { law } = await seed(ctx);
    const nl0 = await get(ctx, '/v1/intelligence/countries/NL');
    expect(nl0).toMatchObject({ wording: 'approved', coverage_run: { computed: false } });
    const im0 = nl0.datasets.find((d: any) => d.dataset === 'incident-map');
    expect(im0.primary_source_coverage).toBeNull();
    expect(im0.provenance.primary_source_coverage).toBe('not computed yet');
    await computeCoverage(ctx.db, 'test');
    const nl = await get(ctx, '/v1/intelligence/countries/nl');
    expect(nl.jurisdiction).toMatchObject({ code: 'NL', name: 'Netherlands' });
    expect(nl.coverage_run.computed).toBe(true);
    const block = (id: string) => nl.datasets.find((d: any) => d.dataset === id);
    expect(block('incident-map')).toMatchObject({ published: 1, latest_records: [{ id: 'IM-AAAAAA', url: '/registry/incident-map/case/?id=IM-AAAAAA', year: 2023 }], primary_source_coverage: expect.any(Boolean) });
    expect(block('incident-map').latest_update).toMatch(/^\d{4}-/);
    expect(block('algorithm-register').published).toBe(2);   // the hidden entry is not counted
    expect(block('enforcement').published).toBe(1);   // the candidate is not counted
    expect(block('law-and-standards')).toMatchObject({ published: 0, label: 'no records published yet', latest_records: [], institutions: { published: 0 } });
    expect(block('bias-registry')).toMatchObject({ aggregate_only: true, published: null, withheld: 'below_publication_threshold' });
    for (const b of nl.datasets) expect(b.provenance, b.dataset).toMatchObject({ dataset: b.dataset, counted_at: expect.any(String), rules: { published: expect.any(String) } });
    // missing coverage, never "no activity"
    expect(nl.missing_coverage.datasets_without_published_records).toEqual(expect.arrayContaining(['law-and-standards', 'impact-assessments']));
    expect(nl.missing_coverage.datasets_without_published_records).not.toContain('procurement');   // removed (migration 256)
    expect(nl.missing_coverage.datasets_without_published_records).not.toContain('incident-map');
    expect(nl.missing_coverage.note).toBe(NOTES.absence);
    expect(JSON.stringify(nl)).not.toMatch(/no activity|countries tracked/i);
    // governance: the approved indicator only, its confirmed missing-data state (never 0 or "no"); drafts absent
    expect(nl.governance.indicators.map((i: any) => i.id)).toEqual(['GOV-REG-03']);
    expect(nl.governance.indicators[0].observations[0]).toMatchObject({ value_status: 'no_evidence_found', value_number: null, value_code: null });
    const fr = await get(ctx, '/v1/intelligence/countries/FR');
    expect(fr.datasets.find((d: any) => d.dataset === 'law-and-standards')).toMatchObject({ published: 1, latest_records: [{ id: law }] });
    expect(fr.governance.indicators[0].observations[0]).toMatchObject({ value_status: 'not_collected' });
    expect(fr.missing_coverage.governance_indicators_not_collected).toEqual(['GOV-REG-03']);
    await get(ctx, '/v1/intelligence/countries/XX', 404);
    await get(ctx, '/v1/intelligence/countries/1234', 404);
    // a database taken back to planned disappears from every profile (the rollback switch)
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'enforcement'`);
    expect((await get(ctx, '/v1/intelligence/countries/NL')).datasets.map((d: any) => d.dataset)).not.toContain('enforcement');
  });

  it('country list and comparison: ordered by name, never by any count; no totals across databases', async () => {
    const ctx = await setup();
    await seed(ctx);
    const l = await get(ctx, '/v1/intelligence/countries');
    const names = l.items.map((x: any) => x.name);
    expect(names).toEqual([...names].sort((a: string, b: string) => a.localeCompare(b, 'en')));
    expect(l.items.find((x: any) => x.code === 'NL').published_in).toEqual(expect.arrayContaining(['incident-map', 'algorithm-register', 'enforcement']));
    expect(l.items.find((x: any) => x.code === 'TV').published_in).toEqual([]);
    expect(l.items.find((x: any) => x.code === 'NL').governance_observations).toBe(true);
    const c = await get(ctx, '/v1/intelligence/compare?jurisdictions=NL,FR,DE');
    expect(c.jurisdictions.map((j: any) => j.code)).toEqual(['FR', 'DE', 'NL']);   // France, Germany, Netherlands — by name
    expect(c.order).toBe('jurisdictions by name');
    const im = c.datasets.find((d: any) => d.dataset === 'incident-map');
    expect(im.cells).toMatchObject({ NL: { published: 1 }, DE: { published: 1 }, FR: { published: 0 } });
    expect(Object.keys(im.cells)).toEqual(['FR', 'DE', 'NL']);
    expect(c.governance.indicators[0].cells.NL[0].value_status).toBe('no_evidence_found');
    expect(c.governance.indicators[0].cells.FR[0].value_status).toBe('not_collected');
    for (const k of keys(c)) expect(k).not.toMatch(/^total|sum|difference|share/i);
    await get(ctx, '/v1/intelligence/compare?jurisdictions=NL', 400);
    await get(ctx, '/v1/intelligence/compare?jurisdictions=NL,XX', 400);
    await get(ctx, '/v1/intelligence/compare?jurisdictions=NL,DE&sectors=health,education', 400);
    await get(ctx, '/v1/intelligence/compare?jurisdictions=A1,B2,C3,D4,E5,F6,G7', 400);
  });

  it('sectors: the table of correspondences maps each code once; Register counts split by how the sector was assigned; jurisdictions by name', async () => {
    const ctx = await setup();
    await seed(ctx);
    for (const ds of ['incident-map', 'algorithm-register', 'law-and-standards', ...Object.keys(OBSERVATORY_SECTOR_TABLES)]) {
      const used = SECTORS.flatMap((s) => s.codes[ds] ?? []);
      expect(new Set(used).size, ds).toBe(used.length);   // a code is counted under one sector only
      const labels = SOURCE_LABELS[ds] ?? SOURCE_LABELS.observatories!;
      for (const c of used) expect(labels[c], `${ds}:${c}`).toBeTruthy();
    }
    const labels = SECTORS.map((s) => s.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'en')));
    const list = await get(ctx, '/v1/intelligence/sectors');
    const welfare = list.items.find((x: any) => x.code === 'welfare');
    expect(welfare.datasets['incident-map'].published).toBe(1);
    // a sector from a keyword rule alone is not counted until a person checks it (owner, 24 Nov 2026; migration 205)
    expect(welfare.datasets['algorithm-register']).toMatchObject({ published: 1, by_basis: { stated_by_source: 1, confirmed_by_person: 0, keyword_rule: 0 } });
    expect(list.datasets.map((d: any) => d.id)).not.toContain('enforcement');   // no sector field
    expect(list.crosswalk.find((x: any) => x.code === 'health').codes.find((c: any) => c.dataset === 'law-and-standards').codes).toEqual([{ code: 'healthcare', label: 'Healthcare' }]);
    const h = await get(ctx, '/v1/intelligence/sectors/health');
    expect(h.jurisdictions.map((j: any) => j.code)).toEqual(['FR', 'DE']);   // France, Germany: by name
    expect(h.datasets.find((d: any) => d.dataset === 'law-and-standards').published).toBe(1);
    const hn = await get(ctx, '/v1/intelligence/sectors/welfare?jurisdiction=NL');
    expect(hn.jurisdiction.code).toBe('NL');
    expect(hn.datasets.find((d: any) => d.dataset === 'incident-map').latest_records[0].id).toBe('IM-AAAAAA');
    await get(ctx, '/v1/intelligence/sectors/nonsense', 404);
    await get(ctx, '/v1/intelligence/sectors/health?jurisdiction=XX', 400);
    const cmp = await get(ctx, '/v1/intelligence/compare?sectors=welfare,health');
    expect(cmp.sectors.map((s: any) => s.code)).toEqual(['health', 'welfare']);
  });

  it('time series: the record\'s own year, "no year recorded" apart, the coverage caveat on every response', async () => {
    const ctx = await setup();
    await seed(ctx);
    const t = await get(ctx, '/v1/intelligence/trends');
    expect(t.caveat).toBe(NOTES.coverage_change);
    expect(t.caveat).toMatch(/not a change in how common/);
    const s = (id: string) => t.series.find((x: any) => x.dataset === id);
    expect(s('incident-map').points).toEqual([{ year: 2021, published: 1 }, { year: 2023, published: 1 }]);
    expect(s('algorithm-register')).toMatchObject({ points: [{ year: 2020, published: 1 }], no_year_recorded: 1, total: 2 });
    expect(s('law-and-standards').points).toEqual([{ year: 2024, published: 1 }]);
    expect(t.series.map((x: any) => x.dataset)).not.toContain('bias-registry');
    const nl = await get(ctx, '/v1/intelligence/trends?jurisdiction=NL&sector=welfare');
    expect(nl.series.map((x: any) => x.dataset)).toEqual(['incident-map', 'law-and-standards', 'algorithm-register', 'impact-assessments', 'evaluations', 'accountability', 'standards-implementation']);   // procurement removed (migration 256)
    expect(nl.caveat).toBe(NOTES.coverage_change);
    await get(ctx, '/v1/intelligence/trends?dataset=nonsense', 400);
    await get(ctx, '/v1/intelligence/trends?sector=nonsense', 400);
    await get(ctx, '/v1/intelligence/trends?jurisdiction=XX', 400);
  });

  it('organisations: only entities a published record names; names and roles as the records give them; merged entities resolve; by name', async () => {
    const ctx = await setup();
    await seed(ctx);
    const l = await get(ctx, '/v1/intelligence/organisations');
    expect(l.items.map((x: any) => x.id)).toEqual(['E-AUTH-000000000A']);   // the company is named only by unpublished records
    expect(l.items[0]).toMatchObject({ name: 'Sample Benefits Agency', type_label: 'Public authority', published_records: 3, grouping: { reviewed: false } });
    expect(l.items[0].datasets.map((d: any) => d.id)).toEqual(['algorithm-register', 'enforcement', 'incident-map']);
    expect((await get(ctx, '/v1/intelligence/organisations?q=benefits')).total).toBe(1);
    expect((await get(ctx, '/v1/intelligence/organisations?q=unpublished')).total).toBe(0);
    expect((await get(ctx, '/v1/intelligence/organisations?type=CO')).total).toBe(0);
    await get(ctx, '/v1/intelligence/organisations?type=NOPE', 400);
    await get(ctx, '/v1/intelligence/organisations?pageSize=500', 400);
    const o = await get(ctx, '/v1/intelligence/organisations/E-AUTH-000000000A');
    expect(o.organisation).toMatchObject({ name: 'Sample Benefits Agency', names_in_published_records: ['Sample Benefits Agency'] });
    expect(o.grouping.basis).toMatch(/not reviewed by a person/);
    const reg = o.datasets.find((d: any) => d.dataset === 'algorithm-register');
    expect(reg.records.map((r: any) => r.id)).toEqual(['AR-1']);   // AR-3 is hidden
    expect(o.datasets.find((d: any) => d.dataset === 'enforcement').roles).toEqual([{ role: 'respondent', label: 'Respondent', published_records: 1 }]);
    await get(ctx, '/v1/intelligence/organisations/E-CO-000000000B', 404);   // no published record names it
    expect(await get(ctx, '/v1/intelligence/organisations/E-AUTH-000000000C', 404)).toMatchObject({ error: 'merged', moved_to: 'E-AUTH-000000000A' });
    await get(ctx, '/v1/intelligence/organisations/not-an-id', 404);
    // nothing internal of the entity layer
    const text = JSON.stringify(o);
    expect(Object.keys(o.organisation)).not.toContain('notes');
    for (const k of ['managed_by_person', 'signals', 'confidence', 'match', 'ent_match', 'identifiers', 'created_by', 'Sample Unpublished Company']) expect(text, k).not.toContain(k);
  });

  it('related records: confirmed links only, both directions, both ends public; a proposed link never appears anywhere public', async () => {
    const ctx = await setup();
    const { law } = await seed(ctx);
    const en = await get(ctx, '/v1/intelligence/related/obs_records/EN-0000000A');
    expect(en.links.map((l: any) => [l.direction, l.record.id, l.relation_label])).toEqual([['outgoing', law, 'Applies']]);   // proposed: never; hidden entry: never
    const lw = await get(ctx, `/v1/intelligence/related/intel_records/${law}`);
    expect(lw.links.map((l: any) => [l.direction, l.record.id, l.relation_label, l.record.url])).toEqual([['incoming', 'EN-0000000A', 'Applied in', '/enforcement/record/?id=EN-0000000A']]);
    const im = await get(ctx, '/v1/intelligence/related/im_cases/IM-AAAAAA');
    expect(im.links).toEqual([]);   // a proposed link, and a confirmed link from a candidate: neither is shown
    expect((await get(ctx, '/v1/intelligence/related/algo_systems/AR-1')).links).toEqual([]);
    await get(ctx, '/v1/intelligence/related/algo_systems/AR-3', 404);   // hidden entry
    await get(ctx, '/v1/intelligence/related/im_cases/IM-BBBBBB', 404);   // case in review
    await get(ctx, '/v1/intelligence/related/reports/R-1', 400);
    // the observatory's own record page shows the same confirmed link, and no proposed one
    const rec = await get(ctx, '/v1/enforcement/records/EN-0000000A');
    expect(rec.related.map((r: any) => r.id)).toEqual([law]);
    // organisation profiles: confirmed links among its records, never proposed
    const o = await get(ctx, '/v1/intelligence/organisations/E-AUTH-000000000A');
    expect(o.confirmed_links.map((l: any) => [l.from.id, l.to.id])).toEqual([['EN-0000000A', law]]);
    // a proposed link (state proposed) anywhere in any public intelligence response: never
    const all = await Promise.all(['/v1/intelligence/countries/NL', '/v1/intelligence/organisations/E-AUTH-000000000A', '/v1/intelligence/related/obs_records/EN-0000000A',
      `/v1/intelligence/related/intel_records/${law}`, '/v1/enforcement/records/EN-0000000A'].map((p) => get(ctx, p)));
    for (const r of all) { expect(JSON.stringify(r)).not.toContain('"proposed"'); expect(JSON.stringify(r)).not.toContain('shared_entity_and_name'); }
    // once a person confirms the Register link, it appears in both directions
    await ctx.db.query(`UPDATE obs_links SET state = 'confirmed', confirmed_by = 'Test analyst' WHERE record_id = 'EN-0000000A' AND target_id = 'AR-1'`);
    expect((await get(ctx, '/v1/intelligence/related/algo_systems/AR-1')).links.map((l: any) => [l.direction, l.record.id])).toEqual([['incoming', 'EN-0000000A']]);
    // and disappears when the record that holds it is unpublished
    await ctx.db.query(`UPDATE obs_records SET state = 'unpublished' WHERE id = 'EN-0000000A'`);
    await get(ctx, '/v1/intelligence/related/obs_records/EN-0000000A', 404);
    expect((await get(ctx, '/v1/intelligence/related/algo_systems/AR-1')).links).toEqual([]);
  });

  it('no endpoint returns a ranking, a score or an index; every list of jurisdictions, organisations and sectors is ordered by name', async () => {
    const ctx = await setup();
    const { law } = await seed(ctx);
    await computeCoverage(ctx.db, 'test');
    const paths = ['/v1/intelligence/meta', '/v1/intelligence/countries', '/v1/intelligence/countries/NL', '/v1/intelligence/countries/FR', '/v1/intelligence/compare?jurisdictions=NL,FR,DE',
      '/v1/intelligence/compare?sectors=welfare,health,education', '/v1/intelligence/sectors', '/v1/intelligence/sectors/welfare', '/v1/intelligence/trends', '/v1/intelligence/trends?jurisdiction=NL',
      '/v1/intelligence/organisations', '/v1/intelligence/organisations/E-AUTH-000000000A', `/v1/intelligence/related/intel_records/${law}`];
    for (const p of paths) {
      const r = await get(ctx, p);
      expect(r.wording, p).toBe(WORDING);
      for (const k of keys(r).filter((x) => !x.startsWith('not_'))) expect(k, `${p}: ${k}`).not.toMatch(RANKING_KEY);   // not_ranking: the note saying it is not one
    }
    const byName = (xs: string[]) => expect(xs).toEqual([...xs].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    byName((await get(ctx, '/v1/intelligence/countries')).items.map((x: any) => x.name));
    byName((await get(ctx, '/v1/intelligence/sectors')).items.map((x: any) => x.label));
    byName((await get(ctx, '/v1/intelligence/sectors/welfare')).jurisdictions.map((x: any) => x.name));
    byName((await get(ctx, '/v1/intelligence/organisations')).items.map((x: any) => x.name));
    byName((await get(ctx, '/v1/intelligence/compare?jurisdictions=NL,FR,DE')).jurisdictions.map((x: any) => x.name));
  });

  it('adapters match the observatory definitions; the approved wording is collected in the one content file', async () => {
    // The two record datasets of the intelligence observatories (migration 290) join the intelligence layer when the owner
    // lists them (UNLISTED_BY_DESIGN, routes/dictionary.ts); until then they are on the scaffold only.
    const listed = OBSERVATORY_DEFS.filter((d) => !UNLISTED_BY_DESIGN.includes(d.dataset));
    expect([...RECORD_OBSERVATORIES].sort()).toEqual(listed.map((d) => d.dataset).sort());
    expect([...OBS_MENTION_TYPES].sort()).toEqual(listed.map((d) => d.recordType).sort());
    for (const d of listed) {
      const f = d.fields.find((x) => x.name === 'sector' || x.name === 'sectors');
      if (f) expect(OBSERVATORY_SECTOR_TABLES[d.dataset], d.dataset).toMatchObject({ table: d.recordType });
      else expect(OBSERVATORY_SECTOR_TABLES[d.dataset], d.dataset).toBeUndefined();
    }
    const ctx = await setup();
    for (const a of ADAPTERS) await ctx.db.query(`SELECT count(*), max(${a.updatedExpr}), max(${a.yearExpr}) ${a.sectorExpr ? `, max(cardinality(${a.sectorExpr}))` : ''} FROM ${a.from} WHERE ${a.where}`);
    // The API's method notes and link names are the approved texts of the content file, verbatim.
    // APPROVED, or the WP3.4 naming-decision draft awaiting the owner's approval of docs/WORDING-PACK-5-ARMS.md.
    expect(CONTENT._status).toMatch(/^(APPROVED|DRAFT \(WP3\.4)/);
    expect(CONTENT.apiNotes).toEqual(NOTES);
    expect(CONTENT.relationLabels).toEqual(RELATION_LABELS);
    expect(CONTENT.api).toEqual(API_WORDING);
    const text = JSON.stringify(CONTENT);
    expect(text).not.toMatch(/countries tracked|no activity|ranking of|top \d|best|worst|leader/i);
    expect(text).toMatch(/jurisdictions in scope/);
  });
});
