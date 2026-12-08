// "In numbers" (Monday prompt of 7 Dec 2026, Phase 8 A, "API test for each figure recomputed from records"): the
// blocks not covered by in-numbers.test.ts (Law & Standards, Incident Map, Enforcement). For every other block each
// figure is recomputed here straight from the records with its own SQL and compared with computeNumbers: Rules in
// Practice, Global Algorithm Register, AI Evaluation & Audit, AI Remedy, Where to turn, Commitments Tracker, Public AI
// Procurement, the four observatories, and the Phase 10 figure "bills by stage and jurisdiction". Every fixture also has
// a record that must NOT be counted (draft, held, hidden or an old version).
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Db } from '../src/db.js';
import { setup } from './helpers.js';
import { computeNumbers, BILL_STAGES, NUMBERS } from '../src/modules/numbers/index.js';
import { STAGES } from '../src/modules/debates/index.js';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';
import { importRelease, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { OBSERVATORIES } from '../src/modules/datasets/grouping.js';

const n = async (db: Db, sql: string, p: unknown[] = []) => Number((await db.query<{ n: number }>(sql, p)).rows[0]!.n);
const fig = (b: any, id: string) => b.figures.find((f: any) => f.id === id);
const chart = (b: any, id: string) => b.charts.find((c: any) => c.id === id);
const hex = () => crypto.randomBytes(5).toString('hex').toUpperCase();
const NOW = new Date('2026-01-15T12:00:00Z');

async function staff(db: Db) {
  return (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Numbers tester','super_admin','x',false) RETURNING id`, [`num-${hex()}@staff.test`])).rows[0]!.id;
}
/** An observatory-family record. Created as a draft; `row` writes the dataset's own row; then it is published by a
 *  person unless `state` says otherwise (the publication triggers read the dataset row, so it must exist first). */
async function obs(db: Db, sid: string, dataset: string, type: string, country: string | null, o: { state?: string; prefix?: string } = {}, row?: (id: string) => Promise<unknown>) {
  const id = `${o.prefix ?? 'EN'}-${hex()}`;
  const state = o.state ?? 'published';
  await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, state, origin, created_by, created_by_kind) VALUES ($1,$2,$3,$1,$4,$5,$6,'manual','test','person')`,
    [id, dataset, type, `Sample ${dataset} record (sample)`, country, state === 'published' ? 'candidate' : state]);
  if (row) await row(id);
  if (state === 'published') {
    await db.query(`UPDATE obs_records SET state = 'published', approval_basis = 'person', approved_by = 'test', published_by = 'test', approved_by_staff = $2, published_by_staff = $2,
      approved_at = now(), published_at = now(), first_published_at = now() WHERE id = $1`, [id, sid]);
  }
  return id;
}
const PUB = (ds: string, t: string) => `FROM obs_records o JOIN ${t} x ON x.id = o.id WHERE o.dataset = '${ds}' AND o.state = 'published'`;

describe('In numbers: the remaining blocks recomputed from the records', () => {
  it('every block of NUMBERS has a recompute test (here or in in-numbers.test.ts)', () => {
    const covered = new Set(['law-and-standards', 'incident-map', 'enforcement', 'rules-in-practice', 'algorithm-register', 'evaluations', 'accountability',
      'where-to-turn', 'commitments-tracker', 'public-procurement', ...OBSERVATORIES.map((o) => o.key)]);
    expect(NUMBERS.map((d) => d.key).filter((k) => !covered.has(k))).toEqual([]);
  });

  it('Rules in Practice: duties, delivery checks, done share and deadlines ahead; drafts never counted', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const sid = await staff(db);
    const key = `num-act-${hex().toLowerCase()}`;
    const rec = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, official_url) VALUES ('legal','law','NL',$1,'in_force',true,'published', now(), 'https://law.example.org/act') RETURNING id`, [`Act ${key} (sample)`])).rows[0]!.id;
    const rel: Release = { release: 'test', codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-01-01', coder: 'Test coder',
      laws: [{ law: { key, record_id: rec, short: 'Sample Act', jurisdiction: 'Testland', text_version: 'As enacted', language: 'en', source_url: 'https://law.example.org/act' },
        cells: CURRENT_CODEBOOK.provisions.map((p) => ({ provision: p.key, value: 'absent' as const, note: 'Not found in the text.' })) }] };
    await importRelease(db, rel);
    const tv = `${key}@as-enacted`;
    await db.query(`INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, language, source_url, retrieved_at, is_current) VALUES ($1,$2,10,'adopted','official_journal','law','en','https://law.example.org/act', now(), true)`, [tv, key]);
    await db.query(`INSERT INTO sd_law_scope (law_id) VALUES ($1)`, [key]);
    const duty = async (i: number, type: string, deadline: string, published: boolean) => {
      const id = `SD-${key}-${String(i).padStart(3, '0')}`;
      await db.query(`INSERT INTO sd_duties (id, law_id, text_version_id, codebook_version, duty_type, addressee_as_written, addressee_kind, what, articles, quote, source_url, deadline_kind, deadline_on, deadline_on_basis, deadline_quote,
          coded_on, coder, retrieved_at, state, approved_by_staff, approved_at)
        VALUES ($1,$2,$3,1,$4,'The Authority','single_body','Issue guidelines.','Article 6(5)','The Authority shall provide guidelines (sample).','https://law.example.org/act','absolute',$5,'stated_in_document','no later than the date (sample)',
          '2026-01-01','Test coder', now(), $6, $7, $8)`, [id, key, tv, type, deadline, published ? 'published' : 'candidate', published ? sid : null, published ? new Date().toISOString() : null]);
      await db.query(`INSERT INTO sd_units (duty_id, unit_code, unit_name, jurisdiction) VALUES ($1,'self','The Authority','Testland')`, [id]);
      return id;
    };
    const d1 = await duty(1, 'guidance', '2025-06-01', true);
    const d2 = await duty(2, 'authority_designation', '2026-08-01', true);   // within 12 months of NOW
    await duty(3, 'guidance', '2026-03-01', false);                            // draft: never counted
    const delivery = async (dutyId: string, status: string, published: boolean, delivered?: string) => {
      await db.query(`INSERT INTO sd_delivery (duty_id, unit_code, period, due_on, due_on_basis, status, delivered_on, delivered_on_basis, evidence_url, evidence_quote, evidence_kind, evidence_retrieved_at, as_of, state, approved_by_staff, approved_at)
        VALUES ($1,'self','once',$2,'stated_in_document',$3,$4,$5,'https://authority.example.org/g','The Authority published its guidelines (sample).','regulator_site','2026-01-02T10:00:00Z','2026-01-02',$6,$7,$8)`,
        [dutyId, dutyId === d1 ? '2025-06-01' : '2026-08-01', status, delivered ?? null, delivered ? 'stated_in_document' : null, published ? 'published' : 'candidate', published ? sid : null, published ? new Date().toISOString() : null]);
    };
    await delivery(d1, 'done', true, '2025-05-20');
    await delivery(d2, 'not_yet_due', true);
    const b = (await computeNumbers(db, 'rules-in-practice', NOW))!;
    expect(fig(b, 'duties').value).toBe(await n(db, `SELECT count(*) AS n FROM sd_duties WHERE state = 'published'`));
    expect(fig(b, 'duties').value).toBe(2);
    expect(fig(b, 'delivery_checks').value).toBe(await n(db, `SELECT count(*) AS n FROM sd_delivery v JOIN sd_duties d ON d.id = v.duty_id WHERE v.state = 'published' AND d.state = 'published'`));
    expect(fig(b, 'delivery_checks').value).toBe(2);
    expect(fig(b, 'done')).toMatchObject({ n: 1, base: 1, pct: null });   // the "not yet due" check is not in the base
    expect(fig(b, 'deadlines_ahead').value).toBe(1);
    expect(fig(b, 'designated')).toBeUndefined();                         // no confirmed observation: not shown, and said why
    expect(b.not_counted.join(' ')).toMatch(/competent authority/);
    expect(chart(b, 'duties_by_type').rows.map((r: any) => [r.code, r.n]).sort()).toEqual([['authority_designation', 1], ['guidance', 1]]);
    expect(chart(b, 'deadlines_per_year').rows.map((r: any) => [r.code, r.n])).toEqual([['2025', 1], ['2026', 1]]);
  });

  it('Global Algorithm Register: systems, jurisdictions, impact assessment share and bodies; hidden and withdrawn never counted', async () => {
    const { db } = await setup();
    await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('num-s1','baseline', now())`);
    await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('num-reg','Sample register','official_register','https://register.example.org',true,'automatic')`);
    const sys = async (id: string, j: string, level: string, body: string, ia: string | null, extra = '') => {
      await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen, impact_assessment, policy_area, start_date)
        VALUES ($1,'system','num-reg',$1,$2, now(),$3,$4,$5,'System (sample)','num-s1','num-s1',$6,'social_protection','2024-03-01')`, [id, `https://register.example.org/e#${id}`, j, level, body, ia ?? 'not_stated']);
      if (extra) await db.query(`UPDATE algo_systems SET ${extra} WHERE id = $1`, [id]);
    };
    await sys('AR-N1', 'NL', 'national', 'Body A', 'yes');
    await sys('AR-N2', 'NL', 'local', 'body a', 'no');          // same body, other case: one body
    await sys('AR-N3', 'GB', 'national', 'Body B', null);
    await sys('AR-N4', 'FR', 'national', 'Body C', 'yes', 'hidden_at = now()');
    await sys('AR-N5', 'FR', 'national', 'Body D', 'yes', 'withdrawn_at = now()');
    const b = (await computeNumbers(db, 'algorithm-register', NOW))!;
    const A = `FROM algo_systems a WHERE a.hidden_at IS NULL AND a.withdrawn_at IS NULL`;
    expect(fig(b, 'systems').value).toBe(await n(db, `SELECT count(*) AS n ${A}`));
    expect(fig(b, 'systems').value).toBe(3);
    expect(fig(b, 'jurisdictions').value).toBe(2);
    expect(fig(b, 'impact_assessment')).toMatchObject({ n: 1, base: 3, pct: null });
    expect(fig(b, 'public_bodies').value).toBe(2);
    expect(chart(b, 'by_level').rows.find((r: any) => r.code === 'national').n).toBe(2);
    expect(chart(b, 'per_year').rows).toEqual([{ code: '2024', n: 3 }]);
  });

  it('AI Evaluation & Audit: evaluations, independence share, by kind; drafts never counted', async () => {
    const { db } = await setup();
    const sid = await staff(db);
    const ev = async (o: Record<string, unknown>, state?: string) => {
      return obs(db, sid, 'evaluations', 'evo_evaluations', 'US', { state, prefix: 'EV' }, (id) => db.query(`INSERT INTO evo_evaluations (id, evaluation_type, category, independence, independence_source, published_on) VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, o.type, o.category, o.independence, o.independence === 'not_stated' ? null : 'https://lab.example.org/report', o.published_on]));
    };
    await ev({ type: 'audit', category: 'bias_fairness', independence: 'independent_stated', published_on: '2025-04-01' });
    await ev({ type: 'audit', category: 'safety', independence: 'self_reported_by_developer', published_on: '2026-01-02' });
    await ev({ type: 'red_teaming', category: 'safety', independence: 'not_stated', published_on: '2026-01-03' });
    await ev({ type: 'audit', category: 'safety', independence: 'independent_stated', published_on: '2026-01-04' }, 'in_review');
    const b = (await computeNumbers(db, 'evaluations', NOW))!;
    const E = PUB('evaluations', 'evo_evaluations');
    expect(fig(b, 'evaluations').value).toBe(await n(db, `SELECT count(*) AS n ${E}`));
    expect(fig(b, 'evaluations').value).toBe(3);
    expect(fig(b, 'independent')).toMatchObject({ n: await n(db, `SELECT count(*) AS n ${E} AND x.independence = 'independent_stated'`), base: 3, pct: null });
    expect(fig(b, 'independent').n).toBe(1);
    expect(fig(b, 'with_results')).toMatchObject({ n: 0, base: 3 });
    expect(chart(b, 'by_type').rows.map((r: any) => [r.code, r.n])).toEqual([['audit', 2], ['red_teaming', 1]]);
    expect(chart(b, 'per_year').rows.map((r: any) => [r.code, r.n])).toEqual([['2025', 1], ['2026', 2]]);
  });

  it('AI Remedy Database: routes, jurisdictions, remedy kinds (one route in several); drafts never counted', async () => {
    const { db } = await setup();
    const sid = await staff(db);
    const acc = async (country: string, type: string, remedies: string[], state?: string) => {
      await obs(db, sid, 'accountability', 'acc_mechanisms', country, { state, prefix: 'AC' }, (id) => db.query(`INSERT INTO acc_mechanisms (id, mechanism_type, remedies_status, remedies_text, remedies_source, remedy_types) VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, type, remedies.length ? 'stated' : null, remedies.length ? 'The body can order a review (sample).' : null, remedies.length ? 'https://authority.example.org/r' : null, remedies]));
    };
    await acc('DE', 'administrative_complaint', ['review_of_decision', 'compensation']);
    await acc('DE', 'human_review', ['review_of_decision']);
    await acc('FR', 'administrative_complaint', []);
    await acc('IT', 'administrative_complaint', ['compensation'], 'candidate');
    const b = (await computeNumbers(db, 'accountability', NOW))!;
    const R = PUB('accountability', 'acc_mechanisms');
    expect(fig(b, 'routes').value).toBe(await n(db, `SELECT count(*) AS n ${R}`));
    expect(fig(b, 'routes').value).toBe(3);
    expect(fig(b, 'jurisdictions').value).toBe(2);
    expect(fig(b, 'use_stated')).toMatchObject({ n: 0, base: 3 });
    const kinds = chart(b, 'by_remedy');
    expect(kinds.multi).toBe(true);
    expect(kinds.base).toBe(3);
    expect(kinds.rows.map((r: any) => [r.code, r.n]).sort()).toEqual([['compensation', 1], ['review_of_decision', 2]]);
    expect(chart(b, 'by_type').rows.map((r: any) => [r.code, r.n])).toEqual([['administrative_complaint', 2], ['human_review', 1]]);
  });

  it('Where to turn: routes and jurisdictions; held routes never counted', async () => {
    const { db } = await setup();
    const sid = await staff(db);
    for (const [c, t, s] of [['DE', 'data_protection'], ['DE', 'equality'], ['AT', 'data_protection'], ['CH', 'ombudsman', 'in_review']] as [string, string, string?][]) {
      await obs(db, sid, 'where-to-turn', 'wtt_routes', c, { state: s, prefix: 'WT' }, (id) => db.query(`INSERT INTO wtt_routes (id, authority_name, authority_type, complaint_page_url, legal_basis_law, legal_basis_quote)
        VALUES ($1,'Sample authority',$2,'https://authority.example.org/complain','Sample Act, Article 1','Everyone may lodge a complaint (sample).')`, [id, t]));
    }
    const b = (await computeNumbers(db, 'where-to-turn', NOW))!;
    const W = PUB('where-to-turn', 'wtt_routes');
    expect(fig(b, 'routes').value).toBe(await n(db, `SELECT count(*) AS n ${W}`));
    expect(fig(b, 'routes').value).toBe(3);
    expect(fig(b, 'jurisdictions').value).toBe(2);
    expect(chart(b, 'by_jurisdiction').rows.map((r: any) => [r.code, r.n])).toEqual([['DE', 2], ['AT', 1]]);
    expect(chart(b, 'by_authority').rows.map((r: any) => [r.code, r.n])).toEqual([['data_protection', 2], ['equality', 1]]);
  });

  it('Commitments Tracker: promises, organisations, due in 60 days, status ("not kept" only once accepted)', async () => {
    const { db } = await setup();
    const sid = await staff(db);
    const p = async (org: string, status: string, checkBy: string | null, o: { accepted?: boolean; state?: string } = {}) => {
      await obs(db, sid, 'commitments-tracker', 'ctr_promises', null, { state: o.state, prefix: 'CT' }, (id) => db.query(`INSERT INTO ctr_promises (id, organisation_name, organisation_type, instrument_name, instrument_url,
          promise_quote, topic, assessed_status, assessed_evidence_url, assessed_evidence_quote, check_by_date, instrument_date, not_kept_accepted_at)
        VALUES ($1,$2,'company','Sample commitments (sample)','https://instrument.example.org','We will test our models (sample).','security_testing',$3,'https://evidence.example.org','The report says (sample).',$4,'2024-05-21',$5)`,
        [id, org, status, checkBy, o.accepted ? new Date().toISOString() : null]));
    };
    await p('Sample Lab A', 'kept', '2025-12-01');
    await p('sample lab a', 'not_kept', '2026-02-10');                 // within 60 days of NOW; not accepted: "not yet assessed"
    await p('Sample Lab B', 'not_kept', '2026-06-01', { accepted: true });
    await p('Sample Lab C', 'kept', '2026-02-01', { state: 'candidate' });
    const b = (await computeNumbers(db, 'commitments-tracker', NOW))!;
    const C = PUB('commitments-tracker', 'ctr_promises');
    expect(fig(b, 'promises').value).toBe(await n(db, `SELECT count(*) AS n ${C}`));
    expect(fig(b, 'promises').value).toBe(3);
    expect(fig(b, 'organisations').value).toBe(2);
    expect(fig(b, 'due_60').value).toBe(1);
    const st = Object.fromEntries(chart(b, 'by_status').rows.map((r: any) => [r.code, r.n]));
    expect(st).toMatchObject({ kept: 1, not_kept: 1, not_yet_assessed: 1, extended: 0, not_yet_due: 0 });
    expect(chart(b, 'per_year').rows).toEqual([{ code: '2024', n: 3 }]);
  });

  it('Public AI Procurement: contracts, buyers, value per currency (never added across currencies)', async () => {
    const { db } = await setup();
    const sid = await staff(db);
    const c = async (buyer: string, amount: number | null, cur: string | null, date: string, state?: string) => {
      await obs(db, sid, 'public-procurement', 'ppr_contracts', 'GB', { state, prefix: 'PP' }, (id) => db.query(`INSERT INTO ppr_contracts (id, buyer_name, buyer_level, value_amount, value_currency, award_date, notice_id, notice_url, purpose_quote, why_ai_quote)
        VALUES ($1,$2,'national',$3,$4,$5,$6,'https://notices.example.org/n','Supply of a sample system (sample).','machine learning (sample)')`, [id, buyer, amount, cur, date, `N-${id}`]));
    };
    await c('Sample Ministry', 1000, 'GBP', '2025-02-01');
    await c('sample ministry', 500, 'GBP', '2026-01-02');
    await c('Sample Agency', 700, 'EUR', '2026-01-03');
    await c('Sample Agency', 999, 'EUR', '2026-01-04', 'in_review');
    const b = (await computeNumbers(db, 'public-procurement', NOW))!;
    expect(fig(b, 'contracts').value).toBe(await n(db, `SELECT count(*) AS n ${PUB('public-procurement', 'ppr_contracts')}`));
    expect(fig(b, 'contracts').value).toBe(3);
    expect(fig(b, 'buyers').value).toBe(2);
    expect(chart(b, 'value_by_currency').rows).toEqual([{ code: 'GBP', n: 2, extra: { sum: 1500 } }, { code: 'EUR', n: 1, extra: { sum: 700 } }]);
    expect(chart(b, 'per_year').rows.map((r: any) => [r.code, r.n])).toEqual([['2025', 1], ['2026', 2]]);
  });

  it('the four observatories: records drawn, topics, own trackers; unpublished records never counted', async () => {
    const { db } = await setup();
    const sid = await staff(db);
    await db.query(`INSERT INTO im_cases (id, key, title, summary, country, state, harm_types, sector, year) VALUES
      ('IM-OBS001','obs1','Biased scoring of applicants (sample)','Sample.','FR','published','{discrimination}','employment',2025),
      ('IM-OBS002','obs2','Held case (sample)','Sample.','FR','in_review','{discrimination}','employment',2025)`);
    await obs(db, sid, 'ai-models', 'model', null, { prefix: 'AM' }).catch(() => undefined);
    await obs(db, sid, 'ai-models', 'model', null, { prefix: 'AM', state: 'candidate' }).catch(() => undefined);
    for (const o of OBSERVATORIES) {
      const b = (await computeNumbers(db, o.key, NOW))!;
      const records = fig(b, 'records')?.value ?? 0;
      expect(b.base.records).toBe(records);
      const topics = chart(b, 'by_topic');
      if (topics) {
        expect(fig(b, 'topics').value).toBe(topics.rows.length);
        for (const r of topics.rows) expect(r.n).toBeLessThanOrEqual(records);
      }
      const own = fig(b, 'tracker_records');
      if (own) expect(own.value).toBe(await n(db, `SELECT count(*) AS n FROM obs_records WHERE state = 'published' AND dataset = 'ai-models'`));
    }
    // unpublishing the one published case can only lower (never raise) what each observatory counts
    const before = Object.fromEntries(await Promise.all(OBSERVATORIES.map(async (o) => [o.key, fig((await computeNumbers(db, o.key, NOW))!, 'records')?.value ?? 0])));
    await db.query(`UPDATE im_cases SET state = 'in_review' WHERE id = 'IM-OBS001'`);
    for (const o of OBSERVATORIES) expect(fig((await computeNumbers(db, o.key, NOW))!, 'records')?.value ?? 0).toBeLessThanOrEqual(before[o.key]);
  });

  it('Phase 10: bills by stage and jurisdiction counts the current published version of each bill once', async () => {
    const { db } = await setup();
    expect(BILL_STAGES).toEqual(STAGES.map((s) => s.key));
    const empty = (await computeNumbers(db, 'law-and-standards', NOW))!;
    expect(fig(empty, 'bills_followed')).toBeUndefined();               // no bill: no figure, no empty chart
    expect(chart(empty, 'bills_by_stage')).toBeUndefined();
    const bill = async (key: string, version: number, current: boolean, state: string, j: string, stage: string | null) => {
      const data = { jurisdiction: j, stage_reached: stage, bill_number: key };
      await db.query(`INSERT INTO p10_items (item_key, kind, version, is_current, state, held_reason, check_status, gate, data, data_hash, created_by)
        VALUES ($1,'bill',$2,$3,$4,$5,'passed','passed',$6,$7,'test')`, [key, version, current, state, state === 'held' ? 'uncertain (sample)' : null, JSON.stringify(data), hex()]);
    };
    await bill('p10-bill-a', 1, false, 'published', 'US (federal)', 'introduced');   // old version: not counted
    await bill('p10-bill-a', 2, true, 'published', 'US (federal)', 'in_committee');
    await bill('p10-bill-b', 1, true, 'published', 'US (federal)', 'in_committee');
    await bill('p10-bill-c', 1, true, 'published', 'US (federal)', 'signed_or_enacted');
    await bill('p10-bill-d', 1, true, 'published', 'EU', 'in_force');
    await bill('p10-bill-e', 1, true, 'held', 'EU', 'introduced');                  // held: not counted
    const b = (await computeNumbers(db, 'law-and-standards', NOW))!;
    const want = await n(db, `SELECT count(*) AS n FROM p10_items WHERE kind = 'bill' AND is_current AND state = 'published'`);
    expect(fig(b, 'bills_followed')).toMatchObject({ value: want, unit: 'bills', headline: true });
    expect(want).toBe(4);
    const t = chart(b, 'bills_by_stage');
    expect(t).toMatchObject({ form: 'table', base: 4, percent: false });
    expect(t.columns.map((c: any) => c.key)).toEqual(['in_committee', 'signed_or_enacted', 'in_force']);   // stage order, only stages with a bill
    expect(t.rows).toEqual([
      { code: 'US (federal)', label: 'US (federal)', n: 3, extra: { in_committee: 2, signed_or_enacted: 1, in_force: 0 } },
      { code: 'EU', label: 'EU', n: 1, extra: { in_committee: 0, signed_or_enacted: 0, in_force: 1 } },
    ]);
  });
});
