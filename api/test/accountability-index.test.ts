// Phase 6 of the Monday prompt (7 Dec 2026): the aipolicy AI Accountability Index (migration 381; docs/INDEX-METHOD.md,
// docs/ACCOUNTABILITY-INDEX.md). Under test: the arithmetic (pillars over recorded indicators, 80 % threshold, gap,
// weightings × aggregations → rank ranges, Cronbach's alpha); coding from PUBLISHED records only, with the evidence
// linked, "not recorded" never 0, databases whose public pages are not live not used; the edition lifecycle (draft →
// the first public edition only with the owner's OK → later editions automatic under decision P; withhold; never
// deleted or rewritten); ts_points of published editions; "what changed and why" when a record is unpublished; the
// monthly step; the public API (404 before the first edition, then table, unit, CSV, Excel); the admin screen's API;
// "Challenge a score" through the contact form. No network, no AI.
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { codedLaw, publishAll, q, type Ctx } from './state-duties-fixture.js';
import { INDICATORS, PILLARS, THRESHOLD, needed, indicatorsOf, UNIT_OF_NAME, EU_MEMBERS, METHOD_VERSION } from '../src/modules/accountability-index/indicators.js';
import { importRelease, decideCells } from '../src/modules/datasets/law-provisions/store.js';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';
import { scoreUnit, robustness, cronbach, WEIGHTINGS, AGGREGATIONS, rankRange, aggregate } from '../src/modules/accountability-index/compute.js';
import { computeEdition, publishEdition, withholdEdition, monthlyIndex, latestPublished, diff } from '../src/modules/accountability-index/edition.js';
import { STEPS } from '../src/jobs/monthly-update.js';
import { applyLive } from '../src/jobs/accountability-index-live.js';
import { seedCodebook } from '../src/modules/datasets/governance-implementation/store.js';

const all = (v: number | null) => Object.fromEntries(INDICATORS.map((i) => [i.id, v]));

describe('Accountability Index: the arithmetic', () => {
  it('has six equal pillars of 4–6 indicators, each with a coding rule, a source database and "not recorded" handling', () => {
    expect(PILLARS.map((p) => p.id)).toEqual(['rules', 'practice', 'visible', 'tested', 'enforcement', 'redress']);
    for (const p of PILLARS) expect(indicatorsOf(p.id).length).toBeGreaterThanOrEqual(4), expect(indicatorsOf(p.id).length).toBeLessThanOrEqual(6);
    for (const i of INDICATORS) { expect(i.rule.length).toBeGreaterThan(20); expect(i.database).toBeTruthy(); expect(i.notRecorded).toMatch(/never counted as 0/); expect(i.sources.length).toBeGreaterThan(0); }
    expect(THRESHOLD).toBe(0.8);
    expect(needed('tested')).toBe(4);   // 4 indicators: all four; 5 indicators: four
    expect(needed('rules')).toBe(4);
    // no indicator is a raw count, and incidents are never part of the score
    expect(INDICATORS.some((i) => i.sources.some((s) => /incident/i.test(s.sql)))).toBe(false);
  });

  it('scores a pillar over its RECORDED indicators; missing is never 0; below 80 % in any pillar: not yet scored, with what is missing', () => {
    const v = all(1);
    const full = scoreUnit(v);
    expect(full.scored).toBe(true); expect(full.score).toBe(100); expect(full.gap).toBe(0);
    const one = { ...v, R1: null };                   // one missing in a 5-indicator pillar: still 4/5 recorded
    expect(scoreUnit(one).pillars.rules).toMatchObject({ score: 100, recorded: 4, complete: true });   // not 80
    const two = { ...v, R1: null, R2: null };          // 3/5: below the threshold
    const s = scoreUnit(two);
    expect(s.scored).toBe(false); expect(s.score).toBeNull();
    expect(s.missing).toEqual([{ pillar: 'rules', indicators: ['R1', 'R2'] }]);
    // paper vs practice: Rules minus the mean of pillars 2–6
    const g = scoreUnit({ ...v, ...Object.fromEntries(INDICATORS.filter((i) => i.pillar !== 'rules').map((i) => [i.id, 0.5])) });
    expect(g.gap).toBe(50);
  });

  it('robustness: at least three alternative weightings and two aggregation methods; published as rank ranges; Cronbach per pillar', () => {
    expect(WEIGHTINGS.filter((w) => w.id !== 'equal').length).toBeGreaterThanOrEqual(3);
    expect(AGGREGATIONS.map((a) => a.id)).toEqual(['arithmetic', 'geometric']);
    const mk = (r: number, rest: number) => { const v = { ...all(rest), R1: r, R2: r, R3: r, R4: r, R5: r }; const s = scoreUnit(v); return { pillars: s.pillars, values: v }; };
    const units = new Map([['AA', mk(1, 0.2)], ['BB', mk(0, 0.6)], ['CC', mk(0.5, 0.4)]]);
    const r = robustness(units);
    expect(r.scenarios.length).toBe(WEIGHTINGS.length * 2);
    expect(r.ranks.BB!.low).toBeLessThanOrEqual(r.ranks.BB!.central);
    expect(r.ranks.AA!.high).toBeGreaterThan(r.ranks.AA!.low);   // AA leads only when Rules weigh
    expect(rankRange(4, 7)).toBe('between 4th and 7th'); expect(rankRange(1, 1)).toBe('1st'); expect(rankRange(2, 3)).toBe('between 2nd and 3rd');
    expect(aggregate({ rules: 0, practice: 100, visible: 100, tested: 100, enforcement: 100, redress: 100 }, WEIGHTINGS[0]!.w, 'geometric')).toBeLessThan(aggregate({ rules: 0, practice: 100, visible: 100, tested: 100, enforcement: 100, redress: 100 }, WEIGHTINGS[0]!.w, 'arithmetic'));
    expect(cronbach(['a', 'b'], [{ a: 1, b: 1 }, { a: 0, b: 0 }])).toMatchObject({ alpha: null });   // fewer than 3 units
    expect(cronbach(['a', 'b'], [{ a: 1, b: 1 }, { a: 0, b: 0 }, { a: 1, b: 1 }, { a: 0, b: 0 }]).alpha).toBe(1);
  });
});

// ------------------------------------------------------------------ fixtures
let n = 0;
const rid = (p = 'EN') => `${p}-${crypto.createHash('sha1').update(`aai-${n++}-${Math.random()}`).digest('hex').slice(0, 10).toUpperCase()}`;
async function staff(db: Db) {
  return (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Index tester','super_admin','x',false) RETURNING id`, [`aai-${crypto.randomBytes(4).toString('hex')}@staff.test`])).rows[0]!.id;
}
async function obs(db: Db, dataset: string, type: string, country: string, title: string, sid: string, prefix = 'EN') {
  const id = rid(prefix);
  await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, state, origin, created_by, created_by_kind, approval_basis, approved_by, published_by, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
    VALUES ($1,$2,$3,$1,$4,$5,'published','manual','test','person','person','test','test',$6,$6,now(),now(),now())`, [id, dataset, type, title, country, sid]);
  return id;
}
async function approveGov(db: Db, sid: string) {
  await db.query(`UPDATE gov_indicators SET status = 'approved', approved_by_staff = $1, approved_by_name = 'Index tester', approved_at = now(), approved_version = version, methodology_ref = 'docs/GOVERNANCE-IMPLEMENTATION.md (test)',
    concept = CASE WHEN btrim(concept) = '' THEN 'c' ELSE concept END, operational_definition = CASE WHEN btrim(operational_definition) = '' THEN 'd' ELSE operational_definition END, unit = CASE WHEN btrim(unit) = '' THEN 'u' ELSE unit END`, [sid]);
}
async function gov(db: Db, sid: string, j: string, ind: string, v: 'yes' | 'no' | 'none' | number) {
  const none = v === 'none';
  await db.query(`INSERT INTO gov_observations (indicator_id, indicator_version, jurisdiction, period, value_status, value_code, value_number, source_url, evidence_quote, search_note, searched_on, review_state, origin, created_by, confirmed_by_staff, confirmed_by_name, confirmed_at)
    VALUES ($1, (SELECT version FROM gov_indicators WHERE id = $1), $2, '2026', $3, $4, $5, $6, $7, $8, $9, 'confirmed', 'person', 'test', $10, 'Index tester', now())`,
    [ind, j, none ? 'no_evidence_found' : 'value', typeof v === 'string' && !none ? v : null, typeof v === 'number' ? v : null, none ? null : `https://official.example.org/${j}/${ind}`, none ? null : 'Quoted from the official source (test).',
      none ? 'Searched the official gazette and the regulator site (test).' : null, none ? '2026-12-01' : null, sid]);
}

/** DE and FR: duties on the state (DE designated late, FR no notice), Governance values for the rest, one enforcement
 *  decision and Remedy records. Both reach the data threshold in every pillar. */
async function world(ctx: Ctx) {
  const { db } = ctx;
  const sid = await staff(db);
  // three coded laws, so DE and FR each have three due duties (a share needs at least 3: finding 8)
  const f = await codedLaw(ctx);
  await publishAll(ctx, f);
  for (let k = 0; k < 2; k++) await publishAll(ctx, await codedLaw(ctx));
  // the fixture's later FR rows come in as not assessed (its search place is shared): FR designated late under those laws
  await q(ctx, `UPDATE sd_delivery SET status = 'done_after_deadline', as_of = '2026-12-01', delivered_on = '2026-09-15', delivered_on_basis = 'stated_in_document', evidence_url = 'https://gazette.example.fr/decree', evidence_title = 'Decree', evidence_publisher = 'Journal officiel', evidence_kind = 'official_gazette', evidence_quote = 'The authority is designated (test).', evidence_language = 'en', evidence_retrieved_at = '2026-12-01T10:00:00Z' WHERE unit_code = 'FR' AND status = 'not_assessed'`);
  await seedCodebook(db);
  await approveGov(db, sid);
  const G = async (j: string, m: Record<string, 'yes' | 'no' | 'none' | number>) => { for (const [k, v] of Object.entries(m)) await gov(db, sid, j, k, v); };
  await G('DE', { 'GOV-PST-01': 'yes', 'GOV-OVR-01': 'yes', 'GOV-CMP-01': 'yes', 'GOV-OVR-03': 'yes', 'GOV-IAS-01': 'yes', 'GOV-STD-01': 'yes', 'GOV-REG-01': 'yes', 'GOV-IAS-03': 'yes', 'GOV-PRC-02': 'yes', 'GOV-PST-02': 'yes',
    'GOV-IND-02': 'yes', 'GOV-RES-02': 'yes', 'GOV-IND-01': 'yes', 'GOV-ENF-01': 'yes', 'GOV-ENF-03': 2, 'GOV-CMP-02': 'yes', 'GOV-CMP-03': 3, 'GOV-IND-03': 'yes' });
  await G('FR', { 'GOV-PST-01': 'yes', 'GOV-OVR-01': 'yes', 'GOV-CMP-01': 'no', 'GOV-OVR-03': 'yes', 'GOV-IAS-01': 'no', 'GOV-STD-01': 'yes', 'GOV-REG-01': 'no', 'GOV-IAS-03': 'yes', 'GOV-PRC-02': 'yes', 'GOV-PST-02': 'yes',
    'GOV-IND-02': 'yes', 'GOV-RES-02': 'no', 'GOV-IND-01': 'yes', 'GOV-ENF-02': 'yes', 'GOV-ENF-01': 'yes', 'GOV-ENF-03': 0, 'GOV-CMP-02': 'yes', 'GOV-CMP-03': 0, 'GOV-IND-03': 'yes' });
  // a jurisdiction with one recorded value only: not yet scored
  await G('JP', { 'GOV-OVR-03': 'no' });
  // a de jure "no evidence found" is not a "no": not recorded
  await G('IT', { 'GOV-OVR-01': 'none' });
  // Phase 6 check, finding 7: until the owner decides, a recorded search with "no evidence found" is not recorded either
  await G('ES', { 'GOV-IAS-03': 'none', 'GOV-ENF-02': 'none' });
  // FR: a court decision (litigation) with its official text, so its enforcement pillar rests on records, not on searches
  const enfFR = await obs(db, 'enforcement', 'enf_actions', 'FR', 'Court decision on an automated decision (test)', sid);
  await db.query(`INSERT INTO enf_actions (id, action_type, procedural_status, decided_on, sanction_type, official_decision_url) VALUES ($1,'litigation','final_decision','2026-09-01','none','https://court.example.fr/decision')`, [enfFR]);
  const enf = await obs(db, 'enforcement', 'enf_actions', 'DE', 'Regulator decision on a scoring system (test)', sid);
  await db.query(`INSERT INTO enf_actions (id, action_type, procedural_status, decided_on, sanction_type, official_decision_url) VALUES ($1,'regulatory','final_decision','2026-10-01','fine','https://regulator.example.de/decision')`, [enf]);
  // DE: a court decision and a third decided record, so E2 and the E3 share (3 decided records) are recorded
  for (const [t, kind] of [['Court ruling on an automated decision (test)', 'litigation'], ['Second regulator decision (test)', 'regulatory']] as const) {
    const x = await obs(db, 'enforcement', 'enf_actions', 'DE', t, sid);
    await db.query(`INSERT INTO enf_actions (id, action_type, procedural_status, decided_on, sanction_type, official_decision_url) VALUES ($1,$2,'final_decision','2026-08-01','none',$3)`, [x, kind, `https://court.example.de/${x}`]);
  }
  // an evaluation of a public-sector system for DE and FR (T2 has no Governance fallback any more: one fact, one indicator)
  for (const c of ['DE', 'FR']) {
    const x = await obs(db, 'evaluations', 'evo_evaluations', c, `Audit of a public-sector scoring system (${c}, test)`, sid, 'EV');
    await db.query(`INSERT INTO evo_evaluations (id, evaluation_type, category, independence, independence_source, published_on, system_kind) VALUES ($1,'audit','bias_fairness','not_stated',NULL,'2026-05-01','public_sector_algorithm')`, [x]);
  }
  const accDE = await obs(db, 'accountability', 'acc_mechanisms', 'DE', 'Complaint to the authority (test)', sid, 'AC');
  await db.query(`INSERT INTO acc_mechanisms (id, mechanism_type, practical_status, practical_source, practical_checked_on, guidance_url, remedies_status, remedies_text, remedies_source)
    VALUES ($1,'administrative_complaint','documented_procedure','https://authority.example.de/complain','2026-12-01','https://authority.example.de/complain','stated','The authority can order the decision to be reviewed (test).','https://authority.example.de/remedies')`, [accDE]);
  const accFR = await obs(db, 'accountability', 'acc_mechanisms', 'FR', 'Appeal route (test)', sid, 'AC');
  await db.query(`INSERT INTO acc_mechanisms (id, mechanism_type, practical_status, practical_source, practical_checked_on) VALUES ($1,'administrative_appeal','reported_unavailable','https://ombudsman.example.fr/report','2026-12-01')`, [accFR]);
  // Where to turn is not public yet: its source is listed as not used (sources_not_used)
  // an unpublished enforcement record: not used
  const draft = rid();
  await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, state, origin, created_by, created_by_kind) VALUES ($1,'enforcement','enf_actions',$1,'Draft (test)','JP','candidate','manual','test','person')`, [draft]);
  await db.query(`INSERT INTO enf_actions (id, action_type, procedural_status, decided_on) VALUES ($1,'regulatory','final_decision','2026-10-01')`, [draft]);
  return { sid, enf, f };
}

describe('Accountability Index: editions from published records', () => {
  it('codes indicators from published records with evidence, scores DE and FR, keeps JP "not yet scored", and never uses hidden or unpublished records', async () => {
    const ctx = await setup();
    const { enf } = await world(ctx);
    const e = await computeEdition(ctx.db, { by: 'test', now: new Date('2026-12-07T10:00:00Z') });
    expect(e.status).toBe('draft'); expect(e.edition).toBe('2026-12-01'); expect(e.version).toBe(1); expect(e.label).toBe('Pilot edition');
    const de = e.data.units.find((u) => u.code === 'DE')!, fr = e.data.units.find((u) => u.code === 'FR')!;
    expect(de.scored, JSON.stringify(de.missing)).toBe(true);
    // V4 names the removed Public AI Procurement Database (owner decision 15) as a source: it is listed as not used, never an error
    expect(e.data.sources_not_used.find((x) => x.indicator === 'V4' && /Procurement/.test(x.source))?.reason).toMatch(/public-procurement|not live/);
    expect(e.data.sources_not_used.some((x) => /query failed/.test(x.reason))).toBe(false);
    expect(fr.scored, JSON.stringify(fr.missing)).toBe(true);
    expect(de.score!).toBeGreaterThan(fr.score!);
    expect(de.rank).toBe(1); expect(de.rank_text).toMatch(/1st/);
    // traceability: the score → indicator → the record and its official source
    expect(de.indicators.E1!.value).toBe(1);
    expect(de.indicators.E1!.evidence.find((r) => r.id === enf)).toMatchObject({ dataset: 'enforcement', id: enf, page: `/enforcement/record/?id=${enf}`, official_url: 'https://regulator.example.de/decision' });
    expect(de.indicators.P1!.evidence[0]!.page).toMatch(/^\/ai-law-provisions\/state-duties\/law\/\?law=/);
    expect(de.indicators.P1!.value).toBe(1); expect(fr.indicators.P1!.value).toBe(1);   // designated (late) under two of the three laws
    expect(de.indicators.P2!.value).toBe(0);                                              // delivered, but not on time (3 duties)
    expect(de.indicators.P2!.n).toBe(3); expect(de.indicators.P4!.value).toBe(1); expect(fr.indicators.P4!.value).toBeCloseTo(0.6667, 3);
    expect(de.indicators.P1!.evidence[0]!.quote).toMatch(/guidelines|Act/);                // the quote travels with the evidence (finding 22)
    expect(de.indicators.E3!.value).toBe(1); expect(fr.indicators.E3!.value).toBeNull();   // a share needs 3 decided records (finding 8)
    expect(de.indicators.T2!.value).toBe(1); expect(de.indicators.T2!.sources.some((x) => /GOV-IND-02/.test(x))).toBe(false);
    expect(fr.indicators.V1!.value).toBe(0);                                              // an official source states "no"
    expect(e.data.units.find((u) => u.code === 'ES')).toBeUndefined();                     // "no evidence found": not recorded (finding 7)
    expect(fr.indicators.D2!.value).toBe(0);                                              // route reported unavailable
    expect(fr.indicators.D3).toBeUndefined();                                              // D3 removed (finding 12)
    expect(de.indicators.D1!.sources.some((x) => /Remedy/.test(x))).toBe(false);           // Remedy records count for D2 only
    const it_ = e.data.units.find((u) => u.code === 'IT');
    expect(it_).toBeUndefined();                                                          // de jure "no evidence found" is not a "no"
    const jp = e.data.units.find((u) => u.code === 'JP')!;
    expect(jp.scored).toBe(false); expect(jp.score).toBeNull(); expect(jp.missing.length).toBe(6);
    expect(jp.indicators.E1!.value).toBeNull();                                           // the candidate record is not used
    expect(jp.indicators.D1!.value).toBeNull();                                           // Where to turn is not public yet
    expect(e.data.sources_not_used.some((s) => /where-to-turn/.test(s.reason))).toBe(true);
    // robustness: rank ranges and internal consistency are reported
    expect(e.data.robustness.country!.scenarios.length).toBeGreaterThanOrEqual(8);
    expect(e.data.robustness.country!.consistency.rules).toHaveProperty('alpha');
    expect(e.summary).toMatchObject({ countries_scored: 2 });
    // the matrix and the duties count only while their public pages are live
    await q(ctx, `UPDATE sd_settings SET public_api = false`);
    const e2 = await computeEdition(ctx.db, { by: 'test' });
    expect(e2.data.units.find((u) => u.code === 'DE')!.indicators.P1!.evidence.every((r) => r.dataset !== 'state-duties')).toBe(true);
    expect((await q(ctx, `SELECT status FROM aai_editions WHERE id = $1`, [e.id])).rows[0].status).toBe('superseded');   // the older draft
  });

  it('the first public edition only with the owner\'s OK; then ts_points; later monthly editions publish themselves; withhold; never deleted or rewritten; "what changed and why"', async () => {
    const ctx = await setup();
    const { enf } = await world(ctx);
    const owner = { name: 'Owner', role: 'super_admin' }, admin = { name: 'Admin', role: 'admin' };
    const r1 = await monthlyIndex(ctx.db, { runId: null, now: new Date('2026-12-07T10:00:00Z') });
    expect(r1.published).toBe(false); expect(r1.summary).toMatch(/waits for the owner's OK/);
    await expect(publishEdition(ctx.db, r1.edition_id, 'auto')).rejects.toThrow(/owner's OK/);
    await expect(publishEdition(ctx.db, r1.edition_id, admin, { ownerOk: true })).rejects.toThrow(/only by the owner/);
    await expect(publishEdition(ctx.db, r1.edition_id, owner)).rejects.toThrow(/only by the owner/);    // the OK must be explicit
    expect(await latestPublished(ctx.db)).toBeNull();
    const pub = await publishEdition(ctx.db, r1.edition_id, owner, { ownerOk: true });
    expect(pub.status).toBe('published');
    expect((await q(ctx, `SELECT first_edition_ok, ok_by FROM aai_settings`)).rows[0]).toEqual({ first_edition_ok: true, ok_by: 'Owner' });
    const pts = (await q(ctx, `SELECT measure, breakdown_value AS j, period::text AS period, kind, snapshot_id FROM ts_points WHERE dataset = 'accountability-index' ORDER BY breakdown_value, measure`)).rows;
    expect(pts.filter((p: any) => p.measure === 'score').map((p: any) => p.j)).toEqual(['DE', 'FR']);
    expect(pts.every((p: any) => p.kind === 'b' && p.period === '2026-12-01' && p.snapshot_id === `accountability-index@${pub.id}`)).toBe(true);
    expect(pts.filter((p: any) => p.j === 'DE').length).toBe(7);   // score + six pillars
    // never rewritten, never deleted
    await expect(q(ctx, `UPDATE aai_editions SET data = '{}'::jsonb WHERE id = $1`, [pub.id])).rejects.toThrow(/never rewritten/);
    await expect(q(ctx, `DELETE FROM aai_editions WHERE id = $1`, [pub.id])).rejects.toThrow(/never deleted/);
    // the owner later rejects a record: the next edition recomputes and says why
    await q(ctx, `UPDATE obs_records SET state = 'unpublished', state_reason = 'rejected in review (test)' WHERE id = $1`, [enf]);
    const r2 = await monthlyIndex(ctx.db, { runId: null, now: new Date('2026-12-08T10:00:00Z') });
    expect(r2.published).toBe(true);                        // automatic after the first OK (decision P)
    const e2 = (await latestPublished(ctx.db))!;
    expect(e2.version).toBe(2);
    // E1 stays 1 (another regulator decision); E3 falls below 3 decided records and is not recorded any more
    expect(e2.changes.find((c) => c.unit === 'DE' && c.indicator === 'E1')).toBeUndefined();
    const ch = e2.changes.find((c) => c.unit === 'DE' && c.indicator === 'E3')!;
    expect(ch.to).toBeNull(); expect(ch.removed.map((r) => r.id)).toContain(enf);
    expect(ch.why).toMatch(/no longer published/);
    expect((await q(ctx, `SELECT status FROM aai_editions WHERE id = $1`, [pub.id])).rows[0].status).toBe('superseded');
    // the owner withholds an edition: kept, not shown; the reason is required
    await expect(withholdEdition(ctx.db, e2.id, owner, '')).rejects.toThrow(/Say why/);
    await expect(withholdEdition(ctx.db, e2.id, admin, 'x reason')).rejects.toThrow(/Only the owner/);
    await withholdEdition(ctx.db, e2.id, owner, 'Checking a source first (test).');
    expect(await latestPublished(ctx.db)).toBeNull();      // the superseded edition is not brought back by itself
    expect((await q(ctx, `SELECT count(*)::int AS n FROM aai_editions`)).rows[0].n).toBe(2);
    // the site switch lists published editions only
    const live = await applyLive(ctx.db, { file: null });
    expect(live.live).toBe(false);
  });

  it('diff: a value that rises with a new record says so', () => {
    const base: any = { units: [{ code: 'NL', score: null, scored: false, indicators: Object.fromEntries(INDICATORS.map((i) => [i.id, { value: null, n: 0, evidence: [], sources: [] }])) }] };
    const cur: any = JSON.parse(JSON.stringify(base));
    cur.units[0].indicators.E1 = { value: 1, n: 1, evidence: [{ dataset: 'enforcement', id: 'EN-1', title: 't', page: '/enforcement/record/?id=EN-1', official_url: null }], sources: [] };
    const d = diff(base, cur);
    expect(d).toHaveLength(1); expect(d[0]).toMatchObject({ unit: 'NL', indicator: 'E1', from: null, to: 1, why: 'New or changed published records.' });
  });

  it('is a monthly-update step after the time series, and the approval recomputes it', () => {
    const keys = STEPS.map((s) => s.key);
    expect(keys.indexOf('accountability-index')).toBeGreaterThan(keys.indexOf('time-series'));
    expect(keys.indexOf('accountability-index')).toBeLessThan(keys.indexOf('report'));
  });
});

describe('Accountability Index: public API, admin and "Challenge a score"', () => {
  it('404 before the first edition (the method is readable); then table, unit with evidence and history, CSV, Excel; the admin screen and its owner-only button; challenges logged and corrections public', async () => {
    const ctx = await setup();
    await world(ctx);
    const get = (p: string) => ctx.app.request(`/v1/accountability-index${p}`);
    expect((await get('')).status).toBe(404);
    expect((await get('/unit/DE')).status).toBe(404);
    expect((await get('/download.csv')).status).toBe(404);
    const m = await (await get('/method')).json() as any;
    expect(m.indicators).toHaveLength(INDICATORS.length); expect(m.threshold).toBe(0.8); expect(m.question).toMatch(/seen, tested, challenged and corrected/);

    const asAdmin = await staffCaller(ctx, 'admin'), asOwner = await staffCaller(ctx, 'super_admin', 'The Owner'), asAdvisor = await staffCaller(ctx, 'advisor');
    expect((await asAdvisor('GET', '/accountability-index')).status).toBe(403);           // firewall: Advisory never sees it here
    const cr = await asAdmin('POST', '/accountability-index/compute'); const c = await cr.json() as any;
    expect(cr.status, JSON.stringify(c).slice(0, 300)).toBe(200);
    expect(c.status).toBe('draft'); expect(c.coverage.find((u: any) => u.code === 'DE').pillars.rules).toMatchObject({ recorded: 5, of: 5, complete: true });
    expect(c.top5[0].code).toBe('DE'); expect(c.bottom5[0].code).toBe('FR'); expect(c.top5[0].evidence.length).toBe(INDICATORS.length);
    expect((await asAdmin('POST', `/accountability-index/editions/${c.id}/publish`, { owner_ok: true })).status).toBe(403);
    expect((await asOwner('POST', `/accountability-index/editions/${c.id}/publish`, {})).status).toBe(403);
    const p = await asOwner('POST', `/accountability-index/editions/${c.id}/publish`, { owner_ok: true });
    expect(p.status).toBe(200);
    const view = await (await asOwner('GET', '/accountability-index')).json() as any;
    expect(view.settings.first_edition_ok).toBe(true); expect(view.edition.status).toBe('published');
    expect((await asOwner('GET', `/accountability-index/editions/${c.id}.csv`)).status).toBe(200);

    const t = await (await get('')).json() as any;
    expect(t.label).toBe('Pilot edition');
    expect(t.units.find((u: any) => u.code === 'JP')).toMatchObject({ scored: false, score: null });
    expect(t.units.find((u: any) => u.code === 'JP').pillars.rules.score).toBeNull();   // no partial pillar scores for an unscored unit
    expect(t.robustness.scenarios.length).toBeGreaterThanOrEqual(8);
    const de = await (await get('/unit/de')).json() as any;
    expect(de.unit.indicators.E1.evidence[0].dataset).toBe('enforcement');
    expect(de.over_time.find((x: any) => x.measure === 'score')).toMatchObject({ period: '2026-12' });
    const csv = await (await get('/download.csv')).text();
    expect(csv.split('\r\n')[0]).toContain('paper_vs_practice_gap'); expect(csv).toContain('not yet scored'); expect(csv).toContain('not recorded');
    const x = await get('/download.xlsx');
    expect(x.headers.get('content-type')).toMatch(/spreadsheetml/);
    expect((await (await get('/editions')).json() as any).items).toHaveLength(1);

    // "Challenge a score": a contact category, logged in admin; an accepted one becomes a dated public correction
    const sent = await ctx.app.request('/v1/contact', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'A Reader', email: 'reader@example.org', country: 'FR', interest: 'Challenge a score', message: 'Indicator D2: the route works since November (test).' }) });
    expect(sent.status).toBeLessThan(300);
    const ch = (await (await asOwner('GET', '/accountability-index')).json() as any).challenges;
    expect(ch).toHaveLength(1); expect(ch[0]).toMatchObject({ unit: 'FR', status: 'received' }); expect(JSON.stringify(ch[0])).not.toContain('reader@example.org');
    expect((await asOwner('POST', `/accountability-index/challenges/${ch[0].id}/decide`, { decision: 'accepted', note: 'Checked the official page.' })).status).toBe(400);   // needs the public text
    expect((await asOwner('POST', `/accountability-index/challenges/${ch[0].id}/decide`, { decision: 'accepted', note: 'Checked the official page.', correction: 'France, D2: the route is documented as working; corrected in the next edition.' })).status).toBe(200);
    const corr = await (await get('/corrections')).json() as any;
    expect(corr.items[0]).toMatchObject({ unit: 'FR', corrected_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    await expect(q(ctx, `DELETE FROM aai_challenges`)).rejects.toThrow(/never deleted/);
  });
});

// Phase 6 check (8 Dec 2026), findings 1, 2 and 4: records name jurisdictions in words; the index needs unit codes.
describe('Accountability Index: units from the names real records use', () => {
  it('maps law, duty and state names to unit codes; a state record counts for the state, not the United States', async () => {
    const ctx = await setup();
    const unit = async (name: string | null) => (await ctx.db.query<{ u: string | null }>(`SELECT ${UNIT_OF_NAME('$1::text')} AS u`, [name])).rows[0]!.u;
    expect(await unit('European Union')).toBe('EU');
    expect(await unit('Italy')).toBe('IT');
    expect(await unit('Republic of Korea')).toBe('KR');
    expect(await unit('United States — California')).toBe('US-CA');
    expect(await unit('Texas')).toBe('US-TX');
    expect(await unit('DE')).toBe('DE');
    expect(await unit('US-NY')).toBe('US-NY');
    expect(await unit('Oregon (state court)')).toBe('US-OR');              // a note in brackets is ignored
    expect(await unit('United States — New York City')).toBeNull();        // a city: no unit
    expect(await unit('Atlantis')).toBeNull();
    // the coverage check's "none found" (our own search) is not coded at all; V2 has no "none found" zero
    expect(INDICATORS.find((i) => i.id === 'V2')!.sources.some((s) => /none_found/.test(s.sql))).toBe(false);
    expect(INDICATORS.find((i) => i.id === 'V1')!.sources.some((s) => /'none_found'/.test(s.sql))).toBe(false);
  });
});

// Owner decisions of 8 Dec 2026 (docs/prompts/OWNER-DECISIONS-2026-12-08.md, item 1) and Phase 6 check findings 8, 12, 14, 20, 22.
async function matrixLaw(ctx: Ctx, sid: string, o: { country: string; jurisdiction: string; url: string; cells: Record<string, 'present' | 'absent'> }) {
  const key = `aai-law-${crypto.randomBytes(3).toString('hex')}`;
  const rec = (await q(ctx, `INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, official_url) VALUES ('legal','law',$1,$2,'in_force',true,'published', now(), $3) RETURNING id`, [o.country, `Act ${key}`, o.url])).rows[0].id;
  const rep = await importRelease(ctx.db, { release: 'aai-test', codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-12-01', coder: 'Test coder',
    laws: [{ law: { key, record_id: rec, short: `Test law ${key}`, jurisdiction: o.jurisdiction, text_version: 'As enacted', language: 'en', source_url: 'https://law.example.org/' + key },
      cells: Object.entries(o.cells).map(([provision, value]) => (value === 'present' ? { provision, value, articles: 'Article 1', quote: `Providers shall comply with ${provision} (test).` } : { provision, value, note: 'Not found in the text (test).' })) }] } as any);
  expect(rep.cells_refused, JSON.stringify(rep.cells_refused)).toEqual([]);
  const ids = (await q(ctx, `SELECT id::text AS id FROM lpm_cells WHERE law_id = $1`, [key])).rows.map((r: any) => r.id);
  await decideCells(ctx.db, ids, 'approve', { kind: 'person', name: 'Index tester', staffId: sid } as any);
  await q(ctx, `UPDATE lpm_settings SET public_api = true`);
  return key;
}

describe('Accountability Index: owner decisions of 8 Dec 2026', () => {
  it('no evidence is not recorded, never 0: no "no evidence found" zero and no matrix "absent" zero anywhere', () => {
    for (const i of INDICATORS) {
      expect(i.rule).not.toMatch(/no evidence found 0|absent 0/);
      for (const s of i.sources) expect(s.sql).not.toMatch(/no_evidence_found' THEN 0|WHEN 'absent'/);
    }
    expect(INDICATORS.map((i) => i.id)).not.toContain('D3');   // finding 12: an indicator that could only be 1 is removed
    expect(INDICATORS).toHaveLength(28);
    expect(METHOD_VERSION).toMatch(/^1\.1/);
    expect(EU_MEMBERS).toHaveLength(27);
  });

  it('an EU regulation counts for every member state (via EU law); "absent" in one law is not recorded; US state laws count for the state and are listed beside the federal-only US score', async () => {
    const ctx = await setup();
    const sid = await staff(ctx.db);
    await seedCodebook(ctx.db); await approveGov(ctx.db, sid);
    await matrixLaw(ctx, sid, { country: 'EU', jurisdiction: 'European Union', url: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj', cells: { transparency_users: 'present', human_oversight: 'absent' } });
    await matrixLaw(ctx, sid, { country: 'EU', jurisdiction: 'European Union', url: 'https://eur-lex.europa.eu/eli/dir/2019/882/oj', cells: { prohibited_practices: 'present' } });   // a directive: EU only
    await matrixLaw(ctx, sid, { country: 'US', jurisdiction: 'United States — California', url: 'https://leginfo.legislature.ca.gov/test', cells: { transparency_users: 'present' } });
    await matrixLaw(ctx, sid, { country: 'US', jurisdiction: 'United States — New York City', url: 'https://legistar.council.nyc.gov/test', cells: { penalties: 'present' } });   // a local law
    await gov(ctx.db, sid, 'US', 'GOV-OVR-03', 'no');   // a federal value, so the US is a unit
    const e = await computeEdition(ctx.db, { by: 'test', now: new Date('2026-12-08T10:00:00Z') });
    const u = (c: string) => e.data.units.find((x) => x.code === c);
    expect(u('EU')!.indicators.R1!.value).toBe(1);
    expect(u('EU')!.indicators.R4!.value).toBe(1);
    expect(u('EU')!.indicators.R2!.value).toBeNull();                         // absent in one law: not recorded (finding 14)
    for (const m of ['DE', 'FR', 'SE', 'GR']) {
      expect(u(m)!.indicators.R1!.value).toBe(1);
      expect(u(m)!.indicators.R1!.evidence[0]).toMatchObject({ via: 'EU law', official_url: expect.stringContaining('law.example.org') });
      expect(u(m)!.indicators.R1!.evidence[0]!.title).toMatch(/via EU law/);
      expect(u(m)!.indicators.R1!.evidence[0]!.quote).toMatch(/transparency_users/);
      expect(u(m)!.indicators.R4!.value).toBeNull();                          // a directive does not apply directly
    }
    expect(u('CH')).toBeUndefined();                                          // not a member state
    expect(u('US-CA')!.indicators.R1!.value).toBe(1);
    expect(u('US')!.indicators.R1!.value).toBeNull();                         // federal measures only
    expect(u('US')!.indicators.E4!.value).toBeNull();                         // a city law never counts for the US
    expect(u('US')!.subnational).toMatchObject({ count: 2, states: 1 });       // CA law + NYC local law
    expect(u('US')!.subnational!.laws[0]).toMatchObject({ unit: 'US-CA', page: expect.stringMatching(/^\/ai-law-provisions\/\?law=/) });
    expect(u('US')!.subnational!.laws[1]).toMatchObject({ unit: null });
    expect(e.data.indicator_coverage!.R1).toBeGreaterThanOrEqual(29);         // EU + 27 members + US-CA
    // not enough evidence: listed with coverage, not scored, never filled in
    expect(u('DE')!.scored).toBe(false); expect(u('DE')!.score).toBeNull();
  });

  it('the public edition shows scored counts, subnational activity and per-indicator data today on the method', async () => {
    const ctx = await setup();
    const sid = await staff(ctx.db);
    await seedCodebook(ctx.db); await approveGov(ctx.db, sid);
    await matrixLaw(ctx, sid, { country: 'US', jurisdiction: 'United States — Texas', url: 'https://capitol.texas.gov/test', cells: { transparency_users: 'present' } });
    await gov(ctx.db, sid, 'US', 'GOV-OVR-03', 'yes');
    const e = await computeEdition(ctx.db, { by: 'test' });
    await publishEdition(ctx.db, e.id, { name: 'Owner', role: 'super_admin' }, { ownerOk: true });
    const t = await (await ctx.app.request('/v1/accountability-index')).json() as any;
    expect(t.counts).toMatchObject({ scored: 0 });
    expect(t.units.find((x: any) => x.code === 'US').subnational.count).toBe(1);
    const m = await (await ctx.app.request('/v1/accountability-index/method')).json() as any;
    expect(m.data_today_edition).toMatch(/^\d{4}-\d{2} v1$/);
    expect(m.indicators.find((i: any) => i.id === 'R4').data_today).toBe(1);
    expect(m.indicators.find((i: any) => i.id === 'R1').data_today).toBe(1);   // US-TX
  });
});
