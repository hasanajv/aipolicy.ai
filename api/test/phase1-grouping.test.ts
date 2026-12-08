// Phase 1 of the Monday prompt (owner, 7 Dec 2026; docs/PHASE1-PLAN.md): the platform is shown as 8 databases in 4 groups
// and 4 observatories, with the approved names and descriptions (verbatim). Presentation layer only: every old dataset id,
// table and observatory slug stays and is reachable through the grouping.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { DATABASE_GROUPS, DATABASES, OBSERVATORIES, RESEARCH_PLACES, HIDDEN_GEOPOLITICS, HIDDEN_GEOPOLITICS_DRAWS, databaseOf, observatoryOfSlug, placeOf, publicGrouping, databaseLink, developmentsHidden, partOfTracker } from '../src/modules/datasets/grouping.js';
import { product } from '../src/modules/observatories/trackers/registry.js';
import { INTEL_OBSERVATORIES } from '../src/modules/observatories/definitions.js';
import { MU_DATASETS } from '../src/jobs/monthly-update-report.js';
import { searchLabelOf } from '../src/modules/search/sync.js';
import { publicDatasets } from '../src/modules/intelligence/datasets.js';
import { coverageGroupOf, groupedTotals } from '../src/modules/coverage/report.js';

const APPROVED_DATABASES: [string, number, string, string][] = [
  ['The rules', 1, 'AI Law & Standards Database', 'What the rules on AI say, law by law and article by article.'],
  ['The rules', 2, 'Rules in Practice Tracker', 'Whether the rules are applied: regulators named, deadlines met, guidance issued, duties on the state.'],
  ['The systems', 3, 'Global Algorithm Register', 'The AI systems public bodies use, each with its impact assessment where one is published.'],
  ['The systems', 4, 'AI Evaluation & Audit Database', 'Whether AI systems were tested, and what the tests found.'],
  ['The harms', 5, 'AI Incident Map', 'Documented cases where AI harmed people.'],
  ['The harms', 6, 'aipolicy Bias Registry', 'What people report to us, as anonymous counts only.'],
  ['The consequences', 7, 'AI Enforcement & Litigation Tracker', 'What regulators and courts did.'],
  ['The consequences', 8, 'AI Remedy Database', 'Whether the people affected got anything back: compensation, a decision reversed, a system withdrawn.'],
];
const APPROVED_OBSERVATORIES: [string, string][] = [
  ['Frontier AI & Commitments Observatory', 'What AI companies release and promise.'],
  ['AI Policy Pipeline Observatory', 'What governments plan and promise: bills in progress, consultations, national strategies, upcoming deadlines.'],
  ['AI Safety & Risk Observatory', 'How serious risks develop.'],
  ['AI & Society Observatory', 'What AI does to people\'s lives: work, wages, public services, rights.'],
];
const OLD_DATABASE_IDS = ['law-and-standards', 'law-provisions', 'state-duties', 'governance-implementation', 'standards-implementation', 'algorithm-register',
  'impact-assessments', 'evaluations', 'incident-map', 'bias-registry', 'enforcement', 'accountability'];

describe('Phase 1 grouping: 8 databases in 4 groups, 4 observatories', () => {
  it('has exactly 8 databases in 4 groups, in order, with the approved names and descriptions', () => {
    expect(DATABASE_GROUPS.map((g) => g.heading)).toEqual(['The rules', 'The systems', 'The harms', 'The consequences']);
    expect(DATABASES).toHaveLength(8);
    expect(DATABASES.map((d) => [DATABASE_GROUPS.find((g) => g.key === d.group)!.heading, d.number, d.name, d.one_line])).toEqual(APPROVED_DATABASES);
    for (const g of DATABASE_GROUPS) expect(DATABASES.filter((d) => d.group === g.key)).toHaveLength(2);
    expect(DATABASES.find((d) => d.key === 'bias-registry')!.hidden_until_operates).toBe(true);
  });

  it('has exactly 4 observatories with the approved names and descriptions', () => {
    expect(OBSERVATORIES).toHaveLength(4);
    expect(OBSERVATORIES.map((o) => [o.name, o.one_line])).toEqual(APPROVED_OBSERVATORIES);
    expect(OBSERVATORIES.map((o) => o.number)).toEqual([1, 2, 3, 4]);
  });

  it('keeps every old dataset reachable: each old database id is a part of exactly one new database', () => {
    const members = DATABASES.flatMap((d) => d.members.map((m) => m.id));
    expect([...members].sort()).toEqual([...OLD_DATABASE_IDS].sort());
    expect(new Set(members).size).toBe(members.length);
    expect(databaseOf('law-provisions')!.key).toBe('law-and-standards');
    expect(['governance-implementation', 'standards-implementation', 'state-duties'].map((id) => databaseOf(id)!.name)).toEqual(Array(3).fill('Rules in Practice Tracker'));
    expect(databaseOf('impact-assessments')!.name).toBe('Global Algorithm Register');
    expect(databaseOf('accountability')!.name).toBe('AI Remedy Database');
  });

  it('places every one of the six old observatories: five in the four observatories, AI Research Intelligence in Research & Analysis', () => {
    expect(INTEL_OBSERVATORIES).toHaveLength(6);
    const shown = new Set(OBSERVATORIES.flatMap((o) => o.from));
    for (const o of INTEL_OBSERVATORIES) {
      if (o.slug === 'ai-research') { expect(shown.has(o.slug)).toBe(false); expect(RESEARCH_PLACES.some((p) => (p.from ?? []).includes('ai-research'))).toBe(true); continue; }
      expect(shown.has(o.slug)).toBe(true);
      expect(observatoryOfSlug(o.slug)).not.toBeNull();
      expect(observatoryOfSlug(o.id)).toEqual(observatoryOfSlug(o.slug));
    }
    expect(observatoryOfSlug('ai-safety')!.key).toBe('safety-risk');
    expect(observatoryOfSlug('ai-risk')!.key).toBe('safety-risk');
    // the geopolitics observatory is split: its strategies go to the Policy Pipeline, its export-control instruments to Frontier AI & Commitments
    expect(OBSERVATORIES.find((o) => o.key === 'policy-pipeline')!.parts.flatMap((p) => p.draws ?? [])).toContainEqual({ slug: 'ai-geopolitics', draw: 'strategies' });
    // owner decision 7 Dec 2026: the international agreements are shown in the AI Policy Pipeline Observatory; no draw stays hidden
    expect(OBSERVATORIES.find((o) => o.key === 'policy-pipeline')!.parts.flatMap((p) => p.draws ?? [])).toContainEqual({ slug: 'ai-geopolitics', draw: 'agreements' });
    expect(HIDDEN_GEOPOLITICS_DRAWS).toEqual([]);
    // its export-control instruments (Chips and export controls) were removed on 8 Dec 2026: below the bar (owner decision 15)
    expect(OBSERVATORIES.find((o) => o.key === 'frontier-ai-commitments')!.parts.flatMap((p) => p.draws ?? [])).not.toContainEqual({ slug: 'ai-geopolitics', draw: 'instruments' });
    // the renamed definitions carry the approved names
    expect(INTEL_OBSERVATORIES.find((o) => o.slug === 'frontier-ai')!.name).toBe('Frontier AI & Commitments Observatory');
    expect(INTEL_OBSERVATORIES.find((o) => o.slug === 'ai-socioeconomic')!.name).toBe('AI & Society Observatory');
  });

  it('maps record datasets to where they are shown; investment measures and geopolitics developments stay stored, hidden', () => {
    expect(placeOf('ai-models')).toBe('frontier-ai-commitments');
    expect(placeOf('ai-risk-register')).toBe('safety-risk');
    expect(placeOf('public-opinion-ai')).toBe('ai-society');
    expect(placeOf('research-publications')).toBe('research-library');
    expect(placeOf('strategic-measures', { track: 'export_control' })).toBe('frontier-ai-commitments');
    expect(placeOf('strategic-measures', { track: 'investment' })).toBe(HIDDEN_GEOPOLITICS);
    expect(placeOf('observatory-developments', { observatory: 'ai-geopolitics' })).toBe(HIDDEN_GEOPOLITICS);
    expect(placeOf('observatory-developments', { observatory: 'ai-research' })).toBe('research-intelligence');
    expect(placeOf('some-future-dataset')).toBe('some-future-dataset');   // never dropped
  });

  it('observatory parts show only their own records: links, developments and trackers under the new names and addresses', () => {
    expect(developmentsHidden('ai-geopolitics')).toBe(true);
    expect(developmentsHidden('frontier-ai')).toBe(false);
    // the part "Chips and export controls" was removed on 8 Dec 2026 (owner decision 15, below the publication bar)
    expect(partOfTracker('ai-geopolitics', 'export_controls')).toBeNull();
    expect(partOfTracker('ai-geopolitics', 'thresholds')).toBeNull();
    expect(partOfTracker('ai-risk', 'register')?.part.id).toBe('risk');
    expect(databaseLink('accountability', { label: 'x', href: '/x/' })).toEqual({ label: 'AI Remedy Database', href: '/accountability/' });
    expect(databaseLink('impact-assessments', { label: 'x', href: '/impact-assessments/' }).href).toBe('/intelligence-hub/algorithm-register/impact-assessments/');
    expect(databaseLink('research-publications', { label: 'x', href: '/research-publications/' }).href).toBe('/research/library/');
    // the geopolitics view links its national strategies, the international agreements (owner decision 7 Dec 2026) and the database
    const geo = product('ai-geopolitics')!;
    expect(geo.related.map((r) => r.href)).toEqual(['/intelligence-hub/policies/', '/intelligence-hub/international/', '/intelligence-hub/law-and-standards/']);
    expect(geo.related[1]).toMatchObject({ dataset: 'law-and-standards', label: 'International agreements and declarations (AI Law & Standards Database)', where: "x.kind = 'agreement'" });
    const old = / \/(impact-assessments|governance-implementation|standards-implementation|research-publications)\/|Global AI Law|System Evaluation|Accountability & Remedy/;
    for (const k of ['frontier-ai', 'ai-safety', 'ai-risk', 'ai-geopolitics', 'ai-socioeconomic', 'ai-research'])
      for (const r of product(k)!.related) expect(`${r.label} ${r.href}`, k).not.toMatch(old);
  });

  it('the public grouping block lists 4 groups of 8 databases and 4 observatories', () => {
    const g = publicGrouping();
    expect(g.database_groups).toHaveLength(4);
    expect(g.database_groups.flatMap((x) => x.databases)).toHaveLength(8);
    expect(g.observatories).toHaveLength(4);
  });

  it('monthly update: the dataset list uses the new names, in the order of the grouping', () => {
    expect(MU_DATASETS.map((d) => d.id)).toEqual(['law-and-standards', 'governance-implementation', 'standards-implementation', 'algorithm-register',
      'impact-assessments', 'evaluations', 'incident-map', 'bias-registry', 'enforcement', 'accountability']);
    const name = (id: string) => MU_DATASETS.find((d) => d.id === id)!.name;
    expect(name('evaluations')).toBe('AI Evaluation & Audit Database');
    expect(name('accountability')).toBe('AI Remedy Database');
    expect(name('governance-implementation')).toBe('Rules in Practice Tracker: AI Governance Implementation Database');
    expect(name('impact-assessments')).toBe('Global Algorithm Register: AI Impact Assessment Registry');
    expect(new Set(MU_DATASETS.map((d) => d.group))).toEqual(new Set(['The rules', 'The systems', 'The harms', 'The consequences']));
  });

  it('search and coverage label each dataset with its new database, group or observatory', () => {
    expect(searchLabelOf('standards-implementation')).toEqual({ key: 'rules-in-practice', name: 'Rules in Practice Tracker', group: 'The rules' });
    expect(searchLabelOf('ai-models')!.name).toBe('Frontier AI & Commitments Observatory');
    expect(searchLabelOf('research-publications')!.group).toBe('Research & Analysis');
    expect(searchLabelOf('news')).toBeNull();
    expect(coverageGroupOf('impact-assessments')).toMatchObject({ group: 'systems', database: 'algorithm-register', part: 'impact-assessments' });
    const totals = groupedTotals([{ dataset: 'governance-implementation', published: 3, records_collected: 5 }, { dataset: 'standards-implementation', published: 2, records_collected: null }]);
    const rip = totals[0]!.databases.find((d) => d.key === 'rules-in-practice')! as any;
    expect(rip.published).toBe(5);
    expect(rip.records_collected).toBe(5);
    expect(rip.rejected).toBeNull();   // applies to no part reported: not applicable, never 0
  });

  it('registry and public listings: datasets carry their database and group; ids and tables unchanged; migration 375 renames the one-to-one rows', async () => {
    const ctx = await setup();
    const pub = await publicDatasets(ctx.db);
    expect(pub.map((d) => d.id)).toEqual(['law-and-standards', 'governance-implementation', 'standards-implementation', 'algorithm-register', 'impact-assessments',
      'evaluations', 'incident-map', 'bias-registry', 'enforcement', 'accountability']);
    expect(pub.find((d) => d.id === 'impact-assessments')!.database).toMatchObject({ key: 'algorithm-register', group: 'systems', group_heading: 'The systems', part: 'impact-assessments' });
    const names = new Map((await ctx.db.query<{ id: string; name: string }>(`SELECT id, name FROM ds_datasets`)).rows.map((r) => [r.id, r.name]));
    expect(names.get('law-and-standards')).toBe('AI Law & Standards Database');
    expect(names.get('evaluations')).toBe('AI Evaluation & Audit Database');
    expect(names.get('accountability')).toBe('AI Remedy Database');
    expect(names.get('frontier-ai-observatory')).toBe('Frontier AI & Commitments Observatory');
    expect(names.get('ai-geopolitics-observatory')).toBe('AI Policy Pipeline Observatory');
    expect(names.get('ai-socioeconomic-observatory')).toBe('AI & Society Observatory');
    // the parts of merged entries keep their own names
    expect(names.get('governance-implementation')).toBe('AI Governance Implementation Database');
    expect(names.get('ai-safety-observatory')).toBe('AI Safety & Alignment Observatory');

    const ds = await (await ctx.call('GET', '/v1/datasets')).json() as any;
    expect(ds.groups.map((g: any) => g.heading)).toEqual(['The rules', 'The systems', 'The harms', 'The consequences']);
    expect(ds.groups.flatMap((g: any) => g.databases)).toHaveLength(8);
    expect(ds.observatories).toHaveLength(4);
    expect(ds.items.find((d: any) => d.id === 'standards-implementation').database).toMatchObject({ key: 'rules-in-practice', name: 'Rules in Practice Tracker' });

    const obs = await (await ctx.call('GET', '/v1/observatories')).json() as any;
    expect(obs.observatories.map((o: any) => o.name)).toEqual(APPROVED_OBSERVATORIES.map(([n]) => n));
    for (const it of obs.items) expect(it.placement).toBeTruthy();
  });
  it('admin menu counts: GET /admin/api/grouping/counts gives reviewed / awaiting review / held per old dataset id, and the 8 + 4 grouping', async () => {
    const ctx = await setup();
    const anon = await ctx.app.request('/admin/api/grouping/counts', { headers: { 'x-admin-request': '1' } });
    expect(anon.status).toBe(401);
    for (const role of ['editor', 'analyst'] as const) {
      const r = await (await staffCaller(ctx as any, role))('GET', '/grouping/counts');
      expect(r.status).toBe(200);
      const j = await r.json() as any;
      expect(typeof j.items).toBe('object');
      for (const v of Object.values(j.items) as any[]) {
        expect(v.awaiting_review).toBeGreaterThanOrEqual(0);
        expect(v.held).toBeGreaterThanOrEqual(0);
        expect(v.reviewed === null || v.reviewed >= 0).toBe(true);
      }
      expect(j.grouping.database_groups).toHaveLength(4);
      expect(j.grouping.database_groups.flatMap((g: any) => g.databases)).toHaveLength(8);
      expect(j.grouping.observatories).toHaveLength(4);
    }
  });
});
