// M3.25–M3.27 AI Governance Implementation Observatory (migration 145; docs/GOVERNANCE-IMPLEMENTATION.md).
// The rules under test: a researcher-controlled indicator codebook (every field, dimension, layer, version, draft →
// approved by a researcher with person, date and methodology reference; an approved entry is frozen and a change makes a
// new draft version); observations with a value only with source and evidence and of the indicator's type, explicit
// missing-data states that carry no value (never 0 or "no"); derivation from the platform's own PUBLISHED data as
// proposals with their evidence, confirmed by a person, idempotent, never proposing absence; only approved indicators show
// values publicly; NO composite score, index or ranking — the database refuses composite indicators, no public response
// carries an aggregate or orders jurisdictions by value, and the scoring framework is a gate that is off and computes nothing.
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import ExcelJS from 'exceljs';
import { hmac } from '../src/crypto.js';
import { syncSearch } from '../src/modules/search/sync.js';
import {
  CODEBOOK, LAYERS, seedCodebook, deriveProposals, decideIndicator, updateIndicator, recordObservation, decideObservation, scoringStatus, RULES, type Actor,
} from '../src/modules/datasets/governance-implementation/index.js';

const NOW = new Date('2026-11-23T12:00:00Z');
type Ctx = Awaited<ReturnType<typeof setup>>;

async function staff(db: Db, role: string): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,'x',false) RETURNING id`,
    [`${role}-${crypto.randomBytes(4).toString('hex')}@staff.test`, `Test ${role}`, role])).rows[0]!.id;
  return { name: `Test ${role}`, staffId: id, role };
}
/** A signed-in admin caller for any stored role (researcher, super_admin …); sign-in itself is tested elsewhere. */
async function caller(ctx: Ctx, role: string) {
  const a = await staff(ctx.db, role);
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), a.staffId]);
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, {
    method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: `aip_admin=${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
}

/** Published (and unpublished) data of other datasets, as their own tables hold it. */
async function platformData(db: Db) {
  const law = async (country: string, subtype: string, status: string, state = 'published', kind = 'legal', ai = 'ai_specific') => (await db.query<{ id: string }>(
    `INSERT INTO intel_records (kind, subtype, country, title, official_url, status, ai_relation, binding, state, published_at) VALUES ($1,$2,$3,$4,$5,$6,$7,true,$8, now()) RETURNING id`,
    [kind, subtype, country, `Sample ${subtype} (${country}, ${status})`, `https://law.example.org/${country}/${subtype}/${status}`, status, ai, state])).rows[0]!.id;
  const inForce = await law('JP', 'law', 'in_force');
  await law('JP', 'regulation', 'in_force', 'awaiting_verification');   // not published: never evidence
  await law('KR', 'law', 'in_force', 'published', 'legal', 'indirect');  // not AI-specific
  await law('BR', 'bill', 'introduced');
  await law('BR', 'national_ai_strategy', 'adopted', 'published', 'policy', 'ai_specific');
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now()) ON CONFLICT DO NOTHING`);
  for (const [id, j, level, ingested, owner] of [['nl-sample-register', 'NL', 'national', true, 'Sample ministry'], ['nl-sample-city', 'NL', 'local', true, 'Sample city'],
    ['nl-sample-research', 'NL', 'national', false, 'Sample university'], ['de-sample-listed', 'DE', 'national', false, 'Sample ministry']] as const)
    await db.query(`INSERT INTO algo_sources (id, name, owner, jurisdiction, level, kind, url, ingested, refresh_mode) VALUES ($1,$1,$5,$2,$3,'official_register','https://register.example.org/' || $1,$4,'automatic')`, [id, j, level, ingested, owner]);
  for (const [id, src, hidden] of [['ALG-1', 'nl-sample-register', false], ['ALG-2', 'nl-sample-register', false], ['ALG-3', 'nl-sample-register', true], ['ALG-4', 'nl-sample-city', false]] as const)
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, impact_assessment, first_seen, last_seen, hidden_at)
      VALUES ($1,'system',$2,$1,'https://register.example.org/e/' || $1, now(),'NL','national','Sample body','Sample system','not_stated','s1','s1', $3)`, [id, src, hidden ? new Date() : null]);
  return { inForce };
}

/** Every key of a JSON value, recursively. */
const keysOf = (v: unknown, out: string[] = []): string[] => {
  if (Array.isArray(v)) v.forEach((x) => keysOf(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keysOf(x, out); }
  return out;
};
const AGGREGATE = /(score|rank|index|composite|aggregate|overall|weighted|league|percentile|position)/i;

describe('governance implementation — codebook and database rules', () => {
  it('the dataset is in development, listed (migration 146), and the draft codebook covers every dimension and layer with every field', async () => {
    const ctx = await setup();
    expect((await ctx.db.query(`SELECT status, public, licence FROM ds_datasets WHERE id = 'governance-implementation'`)).rows[0]).toEqual({ status: 'in_development', public: true, licence: 'CC-BY-4.0' });
    expect((await (await ctx.call('GET', '/v1/datasets/governance-implementation')).status)).toBe(200);
    const s = await seedCodebook(ctx.db);
    expect(s).toEqual({ created: CODEBOOK.length, kept: 0, total: CODEBOOK.length });
    expect(await seedCodebook(ctx.db)).toEqual({ created: 0, kept: CODEBOOK.length, total: CODEBOOK.length });   // never overwrites
    const rows = (await ctx.db.query<any>(`SELECT * FROM gov_indicators`)).rows;
    expect(rows.every((r) => r.status === 'draft' && r.version === 1 && r.origin === 'seed:brief-2026-11-18')).toBe(true);
    const dims = (await ctx.db.query<{ id: string }>(`SELECT id FROM gov_dimensions`)).rows.map((d) => d.id);
    expect(dims).toHaveLength(14);
    for (const d of dims) expect(rows.some((r) => r.dimension === d), d).toBe(true);
    for (const l of Object.keys(LAYERS)) expect(rows.some((r) => r.layer === l), l).toBe(true);
    for (const r of rows) for (const f of ['concept', 'operational_definition', 'unit', 'source_description', 'coding_rules', 'evidence_requirements', 'missing_data_treatment', 'limitations'])
      expect(String(r[f]).trim().length, `${r.id} ${f}`).toBeGreaterThan(10);
    for (const r of rows.filter((x) => x.derivation)) expect(RULES[r.derivation], r.id).toBeTruthy();
    // a missing-data treatment always names the three states and says they are never 0 or "no"
    for (const r of rows) expect(r.missing_data_treatment).toMatch(/Not collected[\s\S]*Not applicable[\s\S]*No evidence found[\s\S]*None of these states is shown as 0 or "no"/);
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM gov_indicator_versions`)).rows[0]).toEqual({ n: CODEBOOK.length });
  });

  it('the database refuses composite indicators, values without source and evidence, values in missing states, and confirmation without a person', async () => {
    const ctx = await setup();
    await seedCodebook(ctx.db);
    const ins = (name: string, unit = 'x', type = 'count') => ctx.db.query(`INSERT INTO gov_indicators (id, dimension, layer, name, unit, value_type, update_frequency, created_by, updated_by) VALUES ('GOV-ZZZ-01','legislation','de_jure',$1,$2,$3,'annually','t','t')`, [name, unit, type]);
    for (const n of ['Governance score', 'AI readiness index', 'Country ranking', 'Composite measure']) await expect(ins(n), n).rejects.toThrow(/gov_indicator_not_composite/);
    await expect(ins('Anything', 'points', 'score')).rejects.toThrow();   // no such value type
    await expect(ins('Anything', 'rank (1–100)')).rejects.toThrow(/gov_indicator_not_composite/);
    const obs = (o: Record<string, unknown>) => ctx.db.query(`INSERT INTO gov_observations (indicator_id, indicator_version, jurisdiction, period, value_status, value_code, value_number, source_url, evidence_quote, search_note, searched_on, coding_note, review_state, origin, created_by, confirmed_by_staff, confirmed_by_name, confirmed_at)
      VALUES ($1, 1, 'JP', '2026', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 't', $12, $13, $14)`,
      [o.ind ?? 'GOV-LEG-01', o.status ?? 'value', o.code ?? null, o.num ?? null, o.url ?? null, o.quote ?? null, o.search ?? null, o.on ?? null, o.note ?? null, o.state ?? 'proposed', o.origin ?? 'person', o.staff ?? null, o.staff ? 'P' : null, o.staff ? new Date() : null]);
    await expect(obs({ code: 'yes' })).rejects.toThrow(/gov_obs_value_with_source_and_evidence/);                                     // no source
    await expect(obs({ code: 'yes', url: 'https://x.example.org' })).rejects.toThrow(/gov_obs_value_with_source_and_evidence/);      // no evidence
    await expect(obs({ code: 'maybe', url: 'https://x.example.org', quote: 'q' })).rejects.toThrow(/gov_observation_matches_indicator/);   // not a code of its list
    await expect(obs({ ind: 'GOV-REG-03', num: 2.5, url: 'https://x.example.org', quote: 'q' })).rejects.toThrow(/gov_observation_matches_indicator/);   // a count is whole
    await expect(obs({ status: 'not_collected', code: 'no' })).rejects.toThrow(/gov_obs_missing_has_no_value/);
    await expect(obs({ status: 'not_collected', ind: 'GOV-REG-03', num: 0 })).rejects.toThrow(/gov_obs_missing_has_no_value/);   // a missing state is never 0
    await expect(obs({ status: 'no_evidence_found' })).rejects.toThrow(/gov_obs_no_evidence_found_documented/);
    await expect(obs({ status: 'not_applicable' })).rejects.toThrow(/gov_obs_not_applicable_explained/);
    await expect(obs({ code: 'yes', url: 'https://x.example.org', quote: 'q', state: 'confirmed' })).rejects.toThrow(/gov_obs_confirmed_by_a_person/);
    await expect(obs({ status: 'no_evidence_found', search: 's', on: '2026-11-01', origin: 'derived:law_ai_law_in_force' })).rejects.toThrow(/gov_obs_derived_states_a_value/);
    // approval only by a person, with the methodology reference
    await expect(ctx.db.query(`UPDATE gov_indicators SET status = 'approved' WHERE id = 'GOV-LEG-01'`)).rejects.toThrow(/gov_indicator_approved_by_a_person/);
    // no table or column of the observatory can hold a score or a rank
    const cols = (await ctx.db.query<{ c: string }>(`SELECT table_name || '.' || column_name AS c FROM information_schema.columns WHERE table_name LIKE 'gov\\_%'`)).rows.map((r) => r.c);
    expect(cols.length).toBeGreaterThan(50);
    expect(cols.filter((c) => /score|rank|index|composite|weight/i.test(c))).toEqual([]);
    expect((await ctx.db.query(`SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'gov\\_%' AND table_name ~* '(score|rank|index)'`)).rows).toEqual([]);
  });

  it('a researcher approves with person, date and methodology reference; an approved entry is frozen, a change makes a new draft version; decisions are append-only', async () => {
    const ctx = await setup();
    await seedCodebook(ctx.db);
    const researcher = await staff(ctx.db, 'researcher');
    const editor = await staff(ctx.db, 'editor');
    await expect(decideIndicator(ctx.db, 'GOV-LEG-01', { decision: 'approve' }, researcher)).rejects.toThrow(/methodology_ref_required/);
    const a = await decideIndicator(ctx.db, 'GOV-LEG-01', { decision: 'approve', methodology_ref: 'Sample protocol v0.1 (test)', version: 1 }, researcher);
    expect(a).toMatchObject({ status: 'approved', approved_version: 1, approved_by_staff: researcher.staffId, methodology_ref: 'Sample protocol v0.1 (test)' });
    expect(a.approved_at).toBeTruthy();
    await expect(ctx.db.query(`UPDATE gov_indicators SET coding_rules = 'changed' WHERE id = 'GOV-LEG-01'`)).rejects.toThrow(/gov_indicator_approved_is_frozen/);
    const u = await updateIndicator(ctx.db, 'GOV-LEG-01', { limitations: 'Changed by an editor (test).', change_note: 'test' }, editor);
    expect(u).toMatchObject({ new_version: true, was_approved: true, changed: ['limitations'] });
    expect(u.indicator).toMatchObject({ status: 'draft', version: 2, approved_version: null });
    // editing the coding rules detaches the derivation unless the editor says it still matches
    const u2 = await updateIndicator(ctx.db, 'GOV-LEG-01', { coding_rules: 'New wording (test).' }, editor);
    expect(u2.indicator.derivation).toBeNull();
    expect((await ctx.db.query(`SELECT version FROM gov_indicator_versions WHERE indicator_id = 'GOV-LEG-01' ORDER BY version`)).rows.map((r: any) => r.version)).toEqual([1, 2, 3]);
    await expect(decideIndicator(ctx.db, 'GOV-LEG-01', { decision: 'approve', methodology_ref: 'x', version: 2 }, researcher)).rejects.toThrow(/version_changed/);
    const d = (await ctx.db.query<any>(`SELECT version, decision, staff_name, staff_role, methodology_ref FROM gov_indicator_approvals WHERE indicator_id = 'GOV-LEG-01'`)).rows;
    expect(d).toEqual([{ version: 1, decision: 'approved', staff_name: 'Test researcher', staff_role: 'researcher', methodology_ref: 'Sample protocol v0.1 (test)' }]);
    await expect(ctx.db.query(`UPDATE gov_indicator_approvals SET note = 'x'`)).rejects.toThrow(/gov_append_only/);
    await expect(ctx.db.query(`DELETE FROM gov_indicator_approvals`)).rejects.toThrow(/gov_append_only/);
    // an incomplete entry cannot be approved
    await ctx.db.query(`UPDATE gov_indicators SET limitations = '' WHERE id = 'GOV-LEG-02'`);
    await expect(decideIndicator(ctx.db, 'GOV-LEG-02', { decision: 'approve', methodology_ref: 'x' }, researcher)).rejects.toThrow(/codebook_incomplete/);
  });
});

describe('governance implementation — derivation, confirmation and the public rule', () => {
  it('proposes values from published data only, with evidence, never absence; idempotent; withdraws what the data no longer gives', async () => {
    const ctx = await setup();
    await seedCodebook(ctx.db);
    const { inForce } = await platformData(ctx.db);
    const st = await deriveProposals(ctx.db, 'test', NOW);
    const by = Object.fromEntries(st.map((s) => [s.indicator, s]));
    expect(by['GOV-LEG-01']).toMatchObject({ jurisdictions: 1, proposed: 1 });
    expect(by['GOV-LEG-02']).toMatchObject({ jurisdictions: 1, proposed: 1 });
    expect(by['GOV-LEG-03']).toMatchObject({ jurisdictions: 1, proposed: 1 });
    expect(by['GOV-REG-01']).toMatchObject({ jurisdictions: 1, proposed: 1 });   // NL only: DE's register is listed but not held; the research register is not ingested
    expect(by['GOV-REG-02']).toMatchObject({ jurisdictions: 1, proposed: 1 });
    expect(by['GOV-CMP-02']).toMatchObject({ jurisdictions: 0, proposed: 0 });   // no published Accountability record
    const rows = (await ctx.db.query<any>(`SELECT indicator_id, jurisdiction, period, value_status, value_code, value_number, review_state, origin, source_url, evidence_refs FROM gov_observations ORDER BY indicator_id`)).rows;
    expect(rows.every((r) => r.review_state === 'proposed' && r.value_status === 'value' && r.period === '2026' && r.origin.startsWith('derived:') && r.source_url)).toBe(true);
    expect(rows.some((r) => r.value_code === 'no')).toBe(false);
    const leg = rows.find((r) => r.indicator_id === 'GOV-LEG-01')!;
    expect(leg).toMatchObject({ jurisdiction: 'JP', value_code: 'yes' });
    expect(leg.evidence_refs).toEqual([expect.objectContaining({ type: 'intel_records', id: inForce, official_url: 'https://law.example.org/JP/law/in_force', page: `/intelligence-hub/record/?id=${inForce}` })]);   // the unpublished regulation is not evidence
    expect(rows.find((r) => r.indicator_id === 'GOV-REG-03')).toMatchObject({ jurisdiction: 'NL', value_number: '3' });   // 2 + 1 entries, the hidden one not counted
    const again = await deriveProposals(ctx.db, 'test', NOW);
    expect(again.reduce((n, s) => n + s.proposed + s.updated + s.withdrawn, 0)).toBe(0);
    // the law is unpublished: its proposal is withdrawn
    await ctx.db.query(`UPDATE intel_records SET state = 'archived' WHERE id = $1`, [inForce]);
    const after = await deriveProposals(ctx.db, 'test', NOW);
    expect(after.find((s) => s.indicator === 'GOV-LEG-01')).toMatchObject({ withdrawn: 1, proposed: 0 });
  });

  it('only approved indicators, confirmed observations and the approved version are public; missing states are never 0 or "no"', async () => {
    const ctx = await setup();
    await seedCodebook(ctx.db);
    await platformData(ctx.db);
    await deriveProposals(ctx.db, 'test', NOW);
    const analyst = await staff(ctx.db, 'analyst');
    const researcher = await staff(ctx.db, 'researcher');
    const pub = async (p: string) => { const r = await ctx.call('GET', `/v1/governance-implementation${p}`); expect(r.status, p).toBe(200); return r.json() as Promise<any>; };
    expect((await pub('/jurisdictions/JP')).groups).toEqual([]);   // nothing approved
    const prop = (await ctx.db.query<{ id: number }>(`SELECT id FROM gov_observations WHERE indicator_id = 'GOV-LEG-01'`)).rows[0]!.id;
    await expect(decideObservation(ctx.db, prop, { decision: 'reject' }, analyst)).rejects.toThrow(/reason_required/);
    const conf = await decideObservation(ctx.db, prop, { decision: 'confirm' }, analyst);
    expect(conf).toMatchObject({ review_state: 'confirmed', confirmed_by_staff: analyst.staffId });
    expect((await pub('/meta')).counts.public_observations).toBe(0);   // the indicator is still a draft
    await decideIndicator(ctx.db, 'GOV-LEG-01', { decision: 'approve', methodology_ref: 'Sample protocol (test)' }, researcher);
    await decideIndicator(ctx.db, 'GOV-REG-03', { decision: 'approve', methodology_ref: 'Sample protocol (test)' }, researcher);
    // a person records missing-data states
    await recordObservation(ctx.db, { indicator_id: 'GOV-REG-03', jurisdiction: 'JP', period: '2026', value_status: 'no_evidence_found', search_note: 'Searched the sample government portal for "algorithm register" (test).', searched_on: '2026-11-20' }, analyst);
    await expect(recordObservation(ctx.db, { indicator_id: 'GOV-REG-03', jurisdiction: 'JP', period: '2026', value_status: 'not_applicable', coding_note: 'x' }, analyst)).rejects.toThrow(/observation_exists/);
    const jp = await pub('/jurisdictions/JP');
    const flat = jp.groups.flatMap((g: any) => g.indicators);
    expect(flat.map((x: any) => x.indicator.id)).toEqual(['GOV-LEG-01', 'GOV-REG-03']);
    expect(flat[0].observations[0]).toMatchObject({ value_status: 'value', value_label: 'Yes', origin: 'derived_from_platform_data', source: expect.objectContaining({ url: expect.stringContaining('/intelligence-hub/record/?id=') }) });
    expect(flat[1].observations[0]).toMatchObject({ value_status: 'no_evidence_found', value_label: 'No evidence found', value_number: null, value_code: null, searched_on: '2026-11-20' });
    expect(jp.indicators_awaiting_approval).toBe(CODEBOOK.length - 2);
    const de = await pub('/jurisdictions/DE');
    for (const x of de.groups.flatMap((g: any) => g.indicators)) expect(x.observations).toEqual([expect.objectContaining({ value_status: 'not_collected', value_label: 'Not collected', value_number: null, value_code: null })]);
    // the NL proposals stay internal until confirmed
    expect((await pub('/indicators/GOV-REG-03')).observations.map((o: any) => o.jurisdiction)).toEqual(['JP']);
    // a draft indicator shows no values
    expect((await pub('/indicators/GOV-LEG-02'))).toMatchObject({ observations: [], indicator: { status: 'draft', status_label: expect.stringMatching(/awaiting a researcher/) } });
    // a change to the approved indicator takes its values off until the new version is approved and they are re-coded
    await updateIndicator(ctx.db, 'GOV-LEG-01', { limitations: 'Changed (test).' }, analyst);
    expect((await pub('/indicators/GOV-LEG-01')).observations).toEqual([]);
    expect((await pub('/jurisdictions/JP')).groups.flatMap((g: any) => g.indicators).map((x: any) => x.indicator.id)).toEqual(['GOV-REG-03']);
    // no staff name is public
    expect(JSON.stringify(await pub('/indicators/GOV-REG-03'))).not.toContain('Test researcher');
    expect(JSON.stringify(await pub('/jurisdictions/JP'))).not.toContain('Test analyst');
  });

  it('the public API never returns a score, index, rank or aggregate, never orders jurisdictions by value; the scoring gate is off and computes nothing', async () => {
    const ctx = await setup();
    await seedCodebook(ctx.db);
    await platformData(ctx.db);
    await deriveProposals(ctx.db, 'test', NOW);
    const analyst = await staff(ctx.db, 'analyst');
    const researcher = await staff(ctx.db, 'researcher');
    for (const o of (await ctx.db.query<{ id: number }>(`SELECT id FROM gov_observations WHERE review_state = 'proposed'`)).rows) await decideObservation(ctx.db, o.id, { decision: 'confirm' }, analyst);
    for (const i of ['GOV-LEG-01', 'GOV-LEG-02', 'GOV-LEG-03', 'GOV-REG-01', 'GOV-REG-02', 'GOV-REG-03']) await decideIndicator(ctx.db, i, { decision: 'approve', methodology_ref: 'Sample protocol (test)' }, researcher);
    // a methodology approved by a researcher, and even the gate switched on, compute nothing
    await ctx.db.query(`INSERT INTO gov_scoring_methodologies (id, name, description, reference, created_by) VALUES ('sample-method', 'Sample', 'Sample (test)', 'ref', 't')`);
    const before = await scoringStatus(ctx.db);
    expect(before).toMatchObject({ gate_enabled: false, approved_methodologies: 0, computation: 'none' });
    const paths = async () => {
      const out: string[] = ['/meta', '/indicators', '/indicators?status=approved', '/jurisdictions', '/jurisdictions/NL', '/jurisdictions/JP', '/jurisdictions/BR', '/jurisdictions/DE'];
      for (const i of CODEBOOK) out.push(`/indicators/${i.id}`);
      return out;
    };
    const snapshot = async () => {
      const all: Record<string, unknown> = {};
      for (const p of await paths()) {
        const r = await ctx.call('GET', `/v1/governance-implementation${p}`);
        expect(r.status, p).toBe(200);
        const j = await r.json();
        all[p] = j;
        expect(keysOf(j).filter((k) => AGGREGATE.test(k)), p).toEqual([]);
      }
      return all;
    };
    // The downloads (behind the reader gate): no aggregate in any key, column or sheet; observations by jurisdiction name.
    const FILES = ['codebook', 'observations'].flatMap((t) => ['csv', 'json', 'xlsx'].map((f) => `/${t}.${f}`));
    const files = async () => {
      const all: Record<string, unknown> = {};
      for (const f of FILES) {
        expect((await ctx.callAnon('GET', `/v1/governance-implementation${f}`)).status, f).toBe(401);   // free with a reader account (owner decision 4 of 8 Dec 2026)
        const r = await ctx.call('GET', `/v1/governance-implementation${f}`);
        expect(r.status, f).toBe(200);
        if (f.endsWith('.json')) {
          const j = await r.json() as any;
          expect(keysOf(j).filter((k) => AGGREGATE.test(k)), f).toEqual([]);
          expect(j.fields.map((x: any) => `${x.name} ${x.label}`).filter((k: string) => AGGREGATE.test(k)), f).toEqual([]);
          const { exported_at: _at, ...rest } = j;
          all[f] = rest;
        } else if (f.endsWith('.csv')) {
          const text = await r.text();
          expect(text.split('\r\n')[0]!.split(',').filter((k) => AGGREGATE.test(k)), f).toEqual([]);
          all[f] = text;
        } else {
          const wb = new ExcelJS.Workbook();
          await wb.xlsx.load(Buffer.from(await r.arrayBuffer()) as any);
          expect(wb.worksheets.map((w) => w.name).filter((n) => AGGREGATE.test(n)), f).toEqual([]);
          const sheet = wb.worksheets[1]!;
          const header = (sheet.getRow(1).values as unknown[]).filter(Boolean).map(String);
          expect(header.filter((k) => AGGREGATE.test(k)), f).toEqual([]);
          all[f] = [];
          sheet.eachRow((row, n) => { if (n > 1) (all[f] as unknown[]).push((row.values as unknown[]).slice(1)); });
        }
      }
      return all;
    };
    const d1 = await files();
    const cb = (d1['/codebook.json'] as any).codebook as any[];
    expect(cb).toHaveLength(CODEBOOK.length);   // every indicator, with its status; drafts marked as drafts
    expect(cb.filter((i) => i.status === 'approved').map((i) => i.id).sort()).toEqual(['GOV-LEG-01', 'GOV-LEG-02', 'GOV-LEG-03', 'GOV-REG-01', 'GOV-REG-02', 'GOV-REG-03']);
    for (const i of cb.filter((x) => x.status === 'draft')) expect(i.status_label).toBe("Draft — awaiting a researcher's approval");
    expect(cb[0].licence).toBe('CC BY 4.0');
    const ob = (d1['/observations.json'] as any).observations as any[];
    const pub = (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM gov_public_observations`)).rows[0]!.n;
    expect(pub).toBeGreaterThan(0);
    expect(ob).toHaveLength(pub);   // one row per confirmed public observation: no total row, nothing else
    expect(ob.map((o) => o.jurisdiction_name)).toEqual([...ob.map((o) => o.jurisdiction_name)].sort((a: string, b: string) => a < b ? -1 : a > b ? 1 : 0));   // by name, never by value
    expect(new Set(ob.map((o) => o.indicator_id)).size).toBeGreaterThan(1);
    for (const o of ob) {
      expect(o.licence).toBe('CC BY 4.0');
      expect(o).toHaveProperty('source_licence');
      expect(['GOV-LEG-01', 'GOV-LEG-02', 'GOV-LEG-03', 'GOV-REG-01', 'GOV-REG-02', 'GOV-REG-03']).toContain(o.indicator_id);   // approved indicators only
    }
    expect((d1['/observations.xlsx'] as unknown[]).length).toBe(pub);
    expect(String(d1['/observations.csv']).trim().split('\r\n')).toHaveLength(pub + 1);
    expect((await ctx.db.query(`SELECT format, count(*)::int AS n FROM reader_downloads WHERE database = 'governance-implementation' GROUP BY 1 ORDER BY 1`)).rows)
      .toEqual([{ format: 'csv', n: 2 }, { format: 'json', n: 2 }, { format: 'xlsx', n: 2 }]);
    const s1 = await snapshot();
    const jl = (s1['/jurisdictions'] as any).items;
    expect(jl.map((x: any) => x.name)).toEqual([...jl.map((x: any) => x.name)].sort((a: string, b: string) => a < b ? -1 : a > b ? 1 : 0));
    expect(Object.keys(jl[0]).sort()).toEqual(['code', 'has_public_observations', 'kind', 'name']);
    const reg3 = (s1['/indicators/GOV-REG-03'] as any).observations;
    expect(reg3.map((o: any) => o.jurisdiction_name)).toEqual([...reg3.map((o: any) => o.jurisdiction_name)].sort());   // by name, not by value
    // a jurisdiction view has no total across indicators: each observation belongs to one indicator
    const nl = s1['/jurisdictions/NL'] as any;
    expect(Object.keys(nl).sort()).toEqual(['groups', 'indicators_awaiting_approval', 'jurisdiction', 'note']);
    await ctx.db.query(`UPDATE gov_scoring_methodologies SET status = 'approved', approved_by_staff = $1, approved_by_name = 'Test researcher', approved_at = now() WHERE id = 'sample-method'`, [researcher.staffId]);
    await ctx.db.query(`INSERT INTO cfg_values (key, value, updated_by) VALUES ('governance.scoring_enabled', 'true'::jsonb, 'test') ON CONFLICT (key) DO UPDATE SET value = 'true'::jsonb`);
    expect(await scoringStatus(ctx.db)).toMatchObject({ gate_enabled: true, approved_methodologies: 1, computation: 'none' });
    const s2 = await snapshot();
    expect(JSON.stringify(s2)).toBe(JSON.stringify(s1));   // nothing changes in public
    expect(JSON.stringify(await files())).toBe(JSON.stringify(d1));   // nor in the downloads
  });

  it('is listed like the other databases (migration 146): approved wording, honest panel figures, indicators in the search index, rollback', async () => {
    const ctx = await setup();
    const meta = async () => (await (await ctx.call('GET', '/v1/governance-implementation/meta')).json()) as any;
    let m = await meta();
    expect(m.wording).toBe('approved');   // owner's instruction of 18 Nov 2026, evening
    expect(m.counts).toEqual({ indicators_approved: 0, indicators_draft: 0, public_observations: 0, jurisdictions_with_public_observations: 0, jurisdictions_with_confirmed_values: 0 });
    expect(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => d.id)).toContain('governance-implementation');
    await seedCodebook(ctx.db);
    await platformData(ctx.db);
    await deriveProposals(ctx.db, 'test', NOW);
    const analyst = await staff(ctx.db, 'analyst');
    const researcher = await staff(ctx.db, 'researcher');
    await decideIndicator(ctx.db, 'GOV-REG-03', { decision: 'approve', methodology_ref: 'Sample protocol (test)' }, researcher);
    await recordObservation(ctx.db, { indicator_id: 'GOV-REG-03', jurisdiction: 'JP', period: '2026', value_status: 'no_evidence_found', search_note: 'Searched the sample portal (test).', searched_on: '2026-11-20' }, analyst);
    m = await meta();
    // "Jurisdictions with confirmed values" counts values only: a confirmed "no evidence found" is not a value
    expect(m.counts).toMatchObject({ indicators_approved: 1, public_observations: 1, jurisdictions_with_public_observations: 1, jurisdictions_with_confirmed_values: 0 });
    const nl = (await ctx.db.query<{ id: number }>(`SELECT id FROM gov_observations WHERE indicator_id = 'GOV-REG-03' AND jurisdiction = 'NL' AND review_state = 'proposed'`)).rows[0]!.id;
    await decideObservation(ctx.db, nl, { decision: 'confirm' }, analyst);
    expect((await meta()).counts).toMatchObject({ public_observations: 2, jurisdictions_with_confirmed_values: 1 });
    // the codebook's indicators are in the search index (trigger), with their status; never a value
    const docs = async () => (await ctx.db.query<any>(`SELECT doc_id, url_path, attrs->>'status' AS status, body FROM search_documents WHERE doc_type = 'governance-implementation' ORDER BY doc_id`)).rows;
    let d = await docs();
    expect(d).toHaveLength(CODEBOOK.length);
    expect(d.find((x) => x.doc_id === 'GOV-REG-03')).toMatchObject({ status: 'approved', url_path: '/governance-implementation/indicator/?id=GOV-REG-03' });
    expect(d.find((x) => x.doc_id === 'GOV-LEG-02')).toMatchObject({ status: 'draft' });
    expect(JSON.stringify(d)).not.toMatch(/1662|Sample system|entries held: 2/);
    expect((await syncSearch(ctx.db)).reconciliation.every((x) => x.ok)).toBe(true);
    expect((await syncSearch(ctx.db)).stats).toMatchObject({ inserted: 0, updated: 0, deleted: 0 });   // a second run changes nothing
    // rollback: 404 everywhere, the downloads too, and out of the index at the next search-sync
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'governance-implementation'`);
    for (const p of ['/meta', '/codebook.csv', '/observations.json']) expect((await ctx.call('GET', `/v1/governance-implementation${p}`)).status, p).toBe(404);
    await syncSearch(ctx.db);
    d = await docs();
    expect(d).toEqual([]);
  });

  it('answers 404 everywhere when the dataset is planned (rollback)', async () => {
    const ctx = await setup();
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'governance-implementation'`);
    for (const p of ['/meta', '/indicators', '/jurisdictions', '/jurisdictions/NL']) expect((await ctx.call('GET', `/v1/governance-implementation${p}`)).status, p).toBe(404);
    expect((await ctx.call('GET', '/v1/governance-implementation/jurisdictions/NL')).status).toBe(404);
  });
});

describe('governance implementation — admin workflow and permissions', () => {
  it('editors work in the workspace; only researchers (and the Super Administrator) decide; advisors have no access; every change is logged', async () => {
    const ctx = await setup();
    const admin = await staffCaller(ctx, 'admin');
    const editor = await staffCaller(ctx, 'editor');
    const advisor = await staffCaller(ctx, 'advisor');
    const researcher = await caller(ctx, 'researcher');
    const owner = await caller(ctx, 'super_admin');
    expect((await editor('POST', '/governance/prepare')).status).toBe(403);   // administrators only
    const prep = await (await admin('POST', '/governance/prepare')).json() as any;
    expect(prep.codebook.created).toBe(CODEBOOK.length);
    expect((await advisor('GET', '/governance')).status).toBe(403);
    expect((await researcher('GET', '/governance')).status).toBe(403);   // the workspace is the observatories area
    const ov = await (await editor('GET', '/governance')).json() as any;
    expect(ov).toMatchObject({ public_observations: 0, scoring: { gate_enabled: false, computation: 'none' }, can: { prepare: false, approve: false } });
    // an editor cannot approve
    expect((await editor('GET', '/governance/approval')).status).toBe(403);
    expect((await editor('POST', '/governance/approval/indicators/GOV-REG-01', { decision: 'approve', methodology_ref: 'x' })).status).toBe(403);
    expect((await admin('POST', '/governance/approval/indicators/GOV-REG-01', { decision: 'approve', methodology_ref: 'x' })).status).toBe(403);
    const list = await (await researcher('GET', '/governance/approval')).json() as any;
    expect(list.awaiting).toHaveLength(CODEBOOK.length);
    expect((await researcher('POST', '/governance/approval/indicators/GOV-REG-01', { decision: 'approve' })).status).toBe(400);
    const ok = await researcher('POST', '/governance/approval/indicators/GOV-REG-01', { decision: 'approve', methodology_ref: 'Sample protocol (test)', version: 1 });
    expect(ok.status).toBe(200);
    expect((await owner('POST', '/governance/approval/indicators/GOV-REG-02', { decision: 'approve', methodology_ref: 'Sample protocol (test)' })).status).toBe(200);
    // a person records an observation; the database rules come back in words
    const bad = await editor('POST', '/governance/observations', { indicator_id: 'GOV-REG-01', jurisdiction: 'NL', period: '2026', value_status: 'value', value_code: 'yes' });
    expect(bad.status).toBe(400);
    expect((await bad.json() as any).message).toMatch(/source and the evidence/);
    const good = await editor('POST', '/governance/observations', { indicator_id: 'GOV-REG-01', jurisdiction: 'NL', period: '2026', value_status: 'value', value_code: 'yes',
      source_url: 'https://register.example.org/sample', evidence_quote: 'The sample register lists the systems of central government (test).' });
    expect(good.status).toBe(201);
    const pub = await (await ctx.call('GET', '/v1/governance-implementation/indicators/GOV-REG-01')).json() as any;
    expect(pub.observations).toEqual([expect.objectContaining({ jurisdiction: 'NL', value_label: 'Yes', origin: 'coded_by_a_person', evidence_quote: expect.stringContaining('sample register') })]);
    expect(pub.decisions).toEqual([expect.objectContaining({ decision: 'approved', methodology_ref: 'Sample protocol (test)', by: 'a researcher' })]);
    // editing the approved indicator through the workspace makes a new draft version
    const ed = await (await editor('PUT', '/governance/indicators/GOV-REG-01', { limitations: 'Changed (test).' })).json() as any;
    expect(ed.indicator).toMatchObject({ status: 'draft', version: 2 });
    expect((await editor('POST', '/governance/indicators', { id: 'GOV-LEG-09', dimension: 'legislation', layer: 'de_jure', name: 'AI index of laws', value_type: 'count', update_frequency: 'annually' })).status).toBe(400);
    const log = (await ctx.db.query<{ action: string }>(`SELECT action FROM admin_audit WHERE action LIKE '%governance%' ORDER BY id`)).rows.map((r) => r.action);
    expect(log).toEqual(expect.arrayContaining([expect.stringMatching(/approved a governance indicator/), expect.stringMatching(/recorded a governance observation/), expect.stringMatching(/edited a governance indicator \(version 2, approval needed again\)/)]));
  });
});
