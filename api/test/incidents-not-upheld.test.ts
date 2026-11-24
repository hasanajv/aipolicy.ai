// AI Incident Map: the fourth status group, "not upheld" (owner's decision of 18 November 2026: every verifiable,
// publicly supported case is included and classified correctly, also those the organisation won), and what came with
// it: grade C is no longer tied to "reported only", a re-import updates the cases the import itself published, and a
// hold that left the hold list is lifted.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { validateCase, publicId } from '../src/incidents/validate.js';
import { buildSnapshot } from '../src/incidents/build-snapshot.js';
import { importSnapshot, previewPublishable, PREVIEW_PUBLISHER } from '../src/incidents/import.js';
import { LEGAL_STATUSES, STATUS_GROUPS, EVIDENCE_GRADES, statusGroupOf, positionRequired, adminMeta } from '../src/incidents/constants.js';
import { publishCase, checklist, loadCase } from '../src/incidents/store.js';

const W = { 'x-admin-request': '1' };
type Ctx = Awaited<ReturnType<typeof setup>>;
const src = (n: number, over: Record<string, unknown> = {}) => ({ url: `https://court.example/doc-${n}`, title: `Document ${n}`, publisher: 'Example Court', type: 'court_ruling', date: '2021-03-01', language: 'en',
  retrieved_at: '2026-11-17T10:00:00Z', http_status: 200, supports: 'Establishes the ruling.', ...over });
const kase = (key: string, over: Record<string, unknown> = {}) => ({
  key, title: `Case ${key}`, case_name: null, summary: 'A public body used an automated system to select people for checks. A court found that the selection was unlawful and ordered the body to stop using it in that form.',
  what_the_system_did: 'It scored claimants for risk and selected files for manual checks.', country: 'NL', other_countries: [], place: null, lat: null, lon: null, date_start: '2014', date_key: '2021-03-01',
  sector: 'social_benefits', system_name: 'RiskScore', system_type: 'risk_scoring_or_fraud_detection', ai_involved: 'rule_based_automation', deployer: 'Example Benefits Office', deployer_type: 'public_body', developer: null,
  harm_types: ['discrimination'], affected_groups: ['benefit claimants'], protected_grounds: ['nationality_or_migration_status'], people_affected: 'about 26,000 families', legal_status: 'final_court_ruling',
  status_as_of: '2021-03-01', outcome: 'System stopped.', sanction_amount: null, sanction_currency: null, subject_position: null, evidence_grade: 'A',
  timeline: [{ date: '2021-03-01', event: 'The court rules.', source: 0 }], sources: [src(1)], related: [], collector_confidence: 'high', review_note: null, ...over });

const CASES = [
  kase('nl-established-a'),
  kase('fr-fine-b', { country: 'FR', legal_status: 'regulator_decision', date_key: '2022-10-20', status_as_of: '2022-10-20', sanction_amount: 20000000, sanction_currency: 'EUR', sources: [src(2, { type: 'regulator_decision' })] }),
  // the claim was examined and rejected; no position of the organisation is recorded
  kase('us-rejected-c', { country: 'US', place: 'Atlanta, Georgia', lat: 33.75, lon: -84.39, title: 'A court rejects a claim over a chatbot answer', legal_status: 'claim_rejected_or_no_violation_found', date_key: '2025-05-19', status_as_of: '2025-05-19',
    outcome: 'Summary judgment for the company; claim dismissed.', summary: 'A person sued a company over a false statement its chatbot produced. The court examined the claim and granted summary judgment for the company. The claim therefore failed.',
    sources: [src(3)] }),
  // a fine that a court annulled: the amount is the researchers' record, told in the outcome
  kase('it-annulled-d', { country: 'IT', title: 'A court annuls a fine over an automated system', legal_status: 'decision_annulled', date_key: '2025-05-19', status_as_of: '2025-05-19', sanction_amount: 99000000, sanction_currency: 'EUR',
    outcome: 'The court annulled the fine of EUR 99,000,000 that the authority had imposed in 2023.', sources: [src(4)] }),
  kase('gb-pending-e', { country: 'GB', legal_status: 'pending_litigation', evidence_grade: 'C', date_key: '2024-02-10', status_as_of: '2024-02-10', subject_position: 'The company denies the claim, according to the reports.',
    sources: [src(5, { type: 'press' }), src(6, { type: 'press' })] }),
];
function research(cases: unknown[] = CASES, hold?: { key: string; reason: string }[]) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'im-nu-research-'));
  fs.writeFileSync(path.join(root, 'SPEC.md'), '# spec');
  fs.mkdirSync(path.join(root, 'europe'));
  fs.writeFileSync(path.join(root, 'europe', 'cases.jsonl'), cases.map((c) => JSON.stringify(c)).join('\n') + '\n');
  if (hold) { fs.mkdirSync(path.join(root, 'build')); fs.writeFileSync(path.join(root, 'build', 'hold.json'), JSON.stringify(hold)); }
  return root;
}
const snapshot = (cases: unknown[] = CASES, hold?: { key: string; reason: string }[]) => buildSnapshot(research(cases, hold), '2026-11', fs.mkdtempSync(path.join(os.tmpdir(), 'im-nu-snap-')));
async function staff(ctx: Ctx, role: string) {
  const email = `${role}@x.org`;
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false) ON CONFLICT DO NOTHING`, [email, `The ${role}`, role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api/incidents' + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const get = async (ctx: Ctx, p: string) => { const r = await ctx.call('GET', '/v1/incidents' + p); return { status: r.status, res: r, body: (r.headers.get('content-type') ?? '').includes('json') ? await r.json() as any : null }; };
const ID = (key: string) => publicId(key);
const row = async (ctx: Ctx, key: string) => (await ctx.db.query<any>(`SELECT * FROM im_cases WHERE key = $1`, [key])).rows[0];
const GROUPS = ['established', 'alleged_or_pending', 'reported', 'not_upheld'];
const C_TEXT = 'Press or NGO reporting only (at least two independent outlets, or one in-depth investigation). The legal status shown is as those sources report it.';

describe('not upheld: the two statuses and the group', () => {
  it('validates the new statuses, maps them to the fourth group, and keeps the order of the groups', () => {
    expect(LEGAL_STATUSES.claim_rejected_or_no_violation_found).toEqual({ label: 'Claim rejected or no violation found', definition: 'A court, tribunal or regulator examined the matter and rejected the claim, found no violation, or found the system compliant.' });
    expect(LEGAL_STATUSES.decision_annulled).toEqual({ label: 'Decision annulled', definition: 'An earlier decision, fine or ban against the organisation was annulled or cancelled by a court, and no later ruling has restored it.' });
    expect(STATUS_GROUPS.map((g) => g.code)).toEqual(GROUPS);
    expect(STATUS_GROUPS[3]).toEqual({ code: 'not_upheld', label: 'Not upheld', statuses: ['claim_rejected_or_no_violation_found', 'decision_annulled'],
      definition: 'The matter was examined and the claim was not upheld, or an earlier decision against the organisation was annulled. Shown so the record is complete: these are not findings of harm.' });
    expect(statusGroupOf('claim_rejected_or_no_violation_found')).toBe('not_upheld');
    expect(statusGroupOf('decision_annulled')).toBe('not_upheld');
    for (const code of Object.keys(LEGAL_STATUSES)) expect(STATUS_GROUPS.filter((g) => g.statuses.includes(code)), code).toHaveLength(1);
    expect(GROUPS.map(positionRequired)).toEqual([false, true, true, false]);
    for (const status of ['claim_rejected_or_no_violation_found', 'decision_annulled']) {
      const v = validateCase(kase('xx-new-status', { legal_status: status }));
      expect(v.errors).toEqual([]);
      expect(v.case!.legal_status).toBe(status);
      expect(v.warnings.join(' ')).not.toMatch(/subject_position/);            // the organisation's position is optional
    }
    expect(validateCase(kase('xx-old', { legal_status: 'claim_rejected' })).errors).toEqual(['legal_status: unknown value "claim_rejected"']);
    expect(validateCase(kase('xx-pending', { legal_status: 'pending_litigation' })).warnings.join(' ')).toMatch(/subject_position is empty/);
    expect(validateCase(CASES[3]).warnings.join(' ')).toMatch(/sanction_amount with legal status decision_annulled: the amount is not listed as a sanction/);
    expect(EVIDENCE_GRADES.C!.definition).toBe(C_TEXT);
    expect(adminMeta().enums.legal_status.filter((s) => s.group === 'not_upheld').map((s) => s.code)).toEqual(['claim_rejected_or_no_violation_found', 'decision_annulled']);
    expect(snapshot().manifest.counts.by_status_group).toEqual({ established: 2, alleged_or_pending: 1, reported: 0, not_upheld: 2 });
  });

  it('the database computes the group of the new statuses (migration 038)', async () => {
    const ctx = await setup();
    await importSnapshot(ctx.db, { dir: snapshot().out });
    expect((await ctx.db.query<any>(`SELECT key, status_group FROM im_cases ORDER BY key`)).rows.map((r) => [r.key, r.status_group])).toEqual([['fr-fine-b', 'established'], ['gb-pending-e', 'alleged_or_pending'],
      ['it-annulled-d', 'not_upheld'], ['nl-established-a', 'established'], ['us-rejected-c', 'not_upheld']]);
  });
});

describe('not upheld: the public API', () => {
  async function ready() {
    const ctx = await setup();
    await importSnapshot(ctx.db, { dir: snapshot().out });
    for (const c of CASES) await publishCase(ctx.db, ID(c.key), { by: 'Tester' });   // every one passes the checklist, also the two without a position
    return ctx;
  }

  it('meta, dashboard, map, facets and filters carry the fourth group', async () => {
    const ctx = await ready();
    const meta = (await get(ctx, '/meta')).body;
    expect(meta.status_groups.map((g: any) => g.code)).toEqual(GROUPS);
    expect(meta.status_groups[3]).toMatchObject({ label: 'Not upheld', definition: expect.stringMatching(/these are not findings of harm/), statuses: ['claim_rejected_or_no_violation_found', 'decision_annulled'] });
    expect(meta.enums.legal_status.map((s: any) => s.code).slice(-2)).toEqual(['claim_rejected_or_no_violation_found', 'decision_annulled']);
    expect(meta.enums.evidence_grade.find((g: any) => g.code === 'C').definition).toBe(C_TEXT);
    const d = (await get(ctx, '/dashboard')).body;
    expect(d.totals).toMatchObject({ cases: 5, countries: 5, established: 2, alleged_or_pending: 1, reported: 0, not_upheld: 2, with_official_source: 4 });
    expect(d.by_year).toEqual([{ year: 2021, n: 1, established: 1, alleged_or_pending: 0, reported: 0, not_upheld: 0 }, { year: 2022, n: 1, established: 1, alleged_or_pending: 0, reported: 0, not_upheld: 0 },
      { year: 2024, n: 1, established: 0, alleged_or_pending: 1, reported: 0, not_upheld: 0 }, { year: 2025, n: 2, established: 0, alleged_or_pending: 0, reported: 0, not_upheld: 2 }]);
    expect(d.by_status_group).toEqual([{ code: 'established', label: 'Established', n: 2 }, { code: 'alleged_or_pending', label: 'Alleged or pending', n: 1 }, { code: 'reported', label: 'Reported', n: 0 }, { code: 'not_upheld', label: 'Not upheld', n: 2 }]);
    expect(d.by_status.find((s: any) => s.code === 'decision_annulled')).toEqual({ code: 'decision_annulled', label: 'Decision annulled', n: 1, status_group: 'not_upheld' });
    expect(d.latest.find((c: any) => c.id === ID('us-rejected-c'))).toMatchObject({ status_group: 'not_upheld', labels: { status_group: 'Not upheld', legal_status: 'Claim rejected or no violation found' } });
    const map = (await get(ctx, '/map')).body;
    expect(map.countries.find((c: any) => c.code === 'IT')).toEqual({ code: 'IT', name: 'Italy', n: 1, established: 0, alleged_or_pending: 0, reported: 0, not_upheld: 1 });
    expect(map.countries.find((c: any) => c.code === 'NL')).toMatchObject({ established: 1, not_upheld: 0 });
    expect(map.points).toEqual([expect.objectContaining({ id: ID('us-rejected-c'), status_group: 'not_upheld' })]);
    expect((await get(ctx, '/timeline')).body.items.filter((i: any) => i.status_group === 'not_upheld')).toHaveLength(2);
    const all = (await get(ctx, '/cases')).body;
    expect(all.facets.status_group).toEqual(expect.arrayContaining([{ code: 'not_upheld', label: 'Not upheld', n: 2 }]));
    expect(all.facets.status.find((s: any) => s.code === 'claim_rejected_or_no_violation_found')).toEqual({ code: 'claim_rejected_or_no_violation_found', label: 'Claim rejected or no violation found', n: 1 });
    const nu = (await get(ctx, '/cases?status_group=not_upheld')).body;
    expect(nu.items.map((i: any) => i.id).sort()).toEqual([ID('it-annulled-d'), ID('us-rejected-c')].sort());
    expect(nu.facets.status_group.find((g: any) => g.code === 'established').n).toBe(2);   // a facet is counted without its own filter
    expect((await get(ctx, '/cases?status=decision_annulled')).body.items.map((i: any) => i.id)).toEqual([ID('it-annulled-d')]);
    expect((await get(ctx, '/cases?status_group=not_upheld,established')).body.total).toBe(4);
    expect((await get(ctx, '/cases?status_group=upheld')).status).toBe(400);
  });

  it('an annulled fine is not a sanction: it is left out of the sanction table and told in the outcome only', async () => {
    const ctx = await ready();
    const d = (await get(ctx, '/dashboard')).body;
    expect(d.sanctions.cases_with_amount).toBe(1);                              // 99,000,000 would have been first
    expect(d.sanctions.largest.map((s: any) => [s.id, s.amount])).toEqual([[ID('fr-fine-b'), 20000000]]);
    expect(d.sanctions.note).toMatch(/an annulled fine is not a sanction/);
    const one = (await get(ctx, `/cases/${ID('it-annulled-d')}`)).body;
    expect(one).toMatchObject({ legal_status: 'decision_annulled', status_group: 'not_upheld', sanction_amount: null, sanction_currency: null, subject_position: null, subject_position_required: false,
      outcome: 'The court annulled the fine of EUR 99,000,000 that the authority had imposed in 2023.', labels: { legal_status: 'Decision annulled', status_group: 'Not upheld' } });
    expect(one.definitions.status_group).toMatch(/these are not findings of harm/);
    expect(one.definitions.legal_status).toMatch(/annulled or cancelled by a court/);
    expect((await row(ctx, 'it-annulled-d')).sanction_amount).toBe('99000000');   // the researchers' record is kept; only the public shape leaves it out
    expect((await get(ctx, `/cases/${ID('fr-fine-b')}`)).body).toMatchObject({ sanction_amount: 20000000, sanction_currency: 'EUR', subject_position_required: false });
    expect((await get(ctx, `/cases/${ID('gb-pending-e')}`)).body.subject_position_required).toBe(true);
    // the editors see the amount and a note that it is not shown as a sanction
    const boss = await staff(ctx, 'admin');
    const adm = await (await boss('GET', `/cases/${ID('it-annulled-d')}`)).json() as any;
    expect(adm.sanction_amount).toBe(99000000);
    expect(adm.checklist.find((x: any) => x.id === 'annulled_amount')).toMatchObject({ ok: true, warn: true });
    expect(adm.checklist_open).toBe(0);
  });

  it('methodology, CSV and the Excel workbook include the group', async () => {
    const ctx = await ready();
    const m = (await get(ctx, '/methodology')).body;
    expect(m.legal_statuses.groups.map((g: any) => g.code)).toEqual(GROUPS);
    expect(m.legal_statuses.groups[3].statuses.map((s: any) => s.label)).toEqual(['Claim rejected or no violation found', 'Decision annulled']);
    expect(m.legal_statuses.intro).toMatch(/four groups/);
    expect(m.legal_statuses.not_upheld).toMatch(/They are not findings of harm/);
    expect(m.evidence_grades.items.find((g: any) => g.code === 'C').definition).toBe(C_TEXT);
    expect(JSON.stringify(m)).not.toMatch(/Always labelled|three groups/);
    expect(m.codebook.find((r: any) => r.column === 'Status group').meaning).toMatch(/not upheld/);
    expect(m.codebook.find((r: any) => r.column === 'Evidence grade').meaning).toMatch(/the legal status shown is as those sources report it/);
    const res = await ctx.call('GET', '/v1/incidents/export.csv?status_group=not_upheld');
    expect(res.headers.get('x-total-count')).toBe('2');
    const csv = await res.text();
    expect(csv).toContain('Decision annulled,Not upheld,');
    expect(csv).toContain('Claim rejected or no violation found,Not upheld,');
    expect(csv).toContain('"The court annulled the fine of EUR 99,000,000 that the authority had imposed in 2023.",,,');   // outcome, then no sanction amount and no currency
    expect(csv).not.toContain('99000000');
    expect((await (await ctx.call('GET', '/v1/incidents/export.csv')).text())).toContain('20000000,EUR');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await (await ctx.call('GET', '/v1/incidents/dataset')).arrayBuffer());
    const cells = (name: string) => { const out: string[] = []; wb.getWorksheet(name)!.eachRow((r) => r.eachCell((c) => out.push(String(c.value)))); return out; };
    const cases = wb.getWorksheet('Cases')!;
    const head = (cases.getRow(1).values as unknown[]).map(String);
    const col = (label: string) => cases.getColumn(head.indexOf(label)).values.map(String);
    expect(col('Status group').filter((v) => v === 'Not upheld')).toHaveLength(2);
    expect(col('Legal status')).toEqual(expect.arrayContaining(['Decision annulled', 'Claim rejected or no violation found']));
    expect(col('Sanction amount').filter((v) => /^\d+$/.test(v))).toEqual(['20000000']);
    const readme = cells('Read me').join('\n');
    expect(readme).toMatch(/Not upheld: The matter was examined and the claim was not upheld/);
    expect(readme).toMatch(/Decision annulled: An earlier decision, fine or ban/);
    expect(readme).toContain(C_TEXT);
    expect(cells('Codebook').join('\n')).toMatch(/A fine that was annulled is described in the outcome/);
  });
});

describe('not upheld: the checklist and the admin panel', () => {
  it('the organisation\'s position is optional for a matter that was not upheld, and still required for a pending one', async () => {
    const ctx = await setup();
    // These tests read every public field of a small fixture: the completeness rule's threshold is switched off (0) here
    // (fields no published record has are still left out); the rule itself is tested in test/sparse-fields.test.ts.
    await ctx.db.query(`INSERT INTO cfg_values (key, value, updated_by) VALUES ('publication.sparse_field_threshold_percent', '0'::jsonb, 'test')`);
    await importSnapshot(ctx.db, { dir: snapshot([...CASES, kase('au-pending-f', { country: 'AU', legal_status: 'pending_litigation', sources: [src(7)] })]).out });
    const c = await loadCase(ctx.db, ID('us-rejected-c'));
    expect(c.subject_position).toBeNull();
    expect(checklist(c).filter((x) => !x.ok)).toEqual([]);
    expect(checklist(c).find((x) => x.id === 'subject_position')).toMatchObject({ ok: true, text: 'Not upheld: the organisation\'s position is optional' });
    expect(checklist({ ...c, legal_status: 'pending_litigation' }).filter((x) => !x.ok).map((x) => x.id)).toEqual(['subject_position']);
    const analyst = await staff(ctx, 'analyst');
    expect((await analyst('POST', `/cases/${ID('us-rejected-c')}/publish`, {})).status).toBe(200);          // an analyst cannot publish over an open item: there is none
    expect((await analyst('POST', `/cases/${ID('au-pending-f')}/publish`, {})).status).toBe(409);
    // the panel: the group in the overview counts, the queue filter, and the status dialog's list
    const ov = await (await analyst('GET', '')).json() as any;
    expect(ov.counts.by_status_group.map((g: any) => [g.code, g.n, g.published])).toEqual([['established', 2, 0], ['alleged_or_pending', 2, 0], ['reported', 0, 0], ['not_upheld', 2, 1]]);
    expect((await (await analyst('GET', '/cases?state=all&status_group=not_upheld')).json() as any).items.map((i: any) => i.key).sort()).toEqual(['it-annulled-d', 'us-rejected-c']);
    const meta = await (await analyst('GET', '/meta')).json() as any;
    expect(meta.status_groups.map((g: any) => g.code)).toEqual(GROUPS);
    // a published pending case that is reclassified as "claim rejected" in the status dialog: public, in the new group, no position needed
    const boss = await staff(ctx, 'admin');
    const e = ID('gb-pending-e');
    expect((await boss('POST', `/cases/${e}/publish`, {})).status).toBe(200);
    expect((await boss('PUT', `/cases/${e}`, { fields: { subject_position: null } })).status).toBe(409);    // still pending: the position cannot be removed
    expect((await boss('POST', `/cases/${e}/status`, { legal_status: 'claim_rejected_or_no_violation_found', status_as_of: '2026-11-10', source_url: 'https://court.example/doc-5' })).status).toBe(200);
    expect((await boss('PUT', `/cases/${e}`, { fields: { subject_position: null } })).status).toBe(200);
    const after = (await get(ctx, `/cases/${e}`)).body;
    expect(after).toMatchObject({ status_group: 'not_upheld', subject_position_required: false });
    expect(after.subject_position ?? null).toBeNull();   // null, or left out by the completeness rule when no case in its subset has one
    expect((await get(ctx, `/cases/${e}`)).body.history[0]).toMatchObject({ change: 'updated' });
    expect((await get(ctx, `/cases/${e}`)).body.history.map((h: any) => h.change)).toContain('status_changed');
  });
});

describe('the preview import after the reclassification', () => {
  it('grade C with a pending status is published by --publish-preview; the blocking points still hold', async () => {
    expect(previewPublishable(validateCase(CASES[4]).case!, 'preview')).toBe(true);
    expect(previewPublishable(validateCase({ ...CASES[4], subject_position: null }).case!, 'preview')).toBe(false);   // pending without the organisation's position
    expect(previewPublishable(validateCase(CASES[2]).case!, 'preview')).toBe(true);                                    // not upheld, no position
    const ctx = await setup();
    const r = await importSnapshot(ctx.db, { dir: snapshot([...CASES, kase('au-pending-f', { country: 'AU', legal_status: 'pending_litigation', evidence_grade: 'C', sources: [src(7, { type: 'press' })] })]).out, publish: 'preview' });
    expect(r).toMatchObject({ added: 6, added_published: 5, added_in_review: 1 });
    expect((await row(ctx, 'gb-pending-e')).state).toBe('published');
    expect((await row(ctx, 'au-pending-f')).state).toBe('in_review');
    expect((await get(ctx, '/cases?grade=C')).body.items.map((i: any) => [i.id, i.legal_status])).toEqual([[ID('gb-pending-e'), 'pending_litigation']]);
    expect((await get(ctx, '/dashboard')).body.totals).toMatchObject({ cases: 5, not_upheld: 2 });
  });

  it('a re-import updates the cases the import itself published, with or without the flag', async () => {
    const ctx = await setup();
    const BEFORE = CASES.map((c) => (c.key === 'us-rejected-c' ? { ...c, legal_status: 'final_court_ruling' } : c.key === 'it-annulled-d' ? { ...c, legal_status: 'regulator_decision_under_appeal', subject_position: 'The company has appealed.' } : c));
    await importSnapshot(ctx.db, { dir: snapshot(BEFORE).out, publish: 'preview' });
    expect((await get(ctx, '/dashboard')).body.totals).toMatchObject({ cases: 5, established: 3, alleged_or_pending: 2, not_upheld: 0 });
    expect((await get(ctx, '/dashboard')).body.sanctions.largest[0]).toMatchObject({ id: ID('it-annulled-d'), amount: 99000000 });
    // the researchers reclassify two cases and rewrite one of them
    const AFTER = CASES.map((c) => (c.key === 'us-rejected-c' ? { ...c, title: 'Court rejects the claim', summary: `${c.summary} No liability was found.`, sources: [src(3), src(30, { type: 'press' })],
      timeline: [{ date: '2023', event: 'The claim is filed.', source: 1 }, { date: '2025-05-19', event: 'The court grants summary judgment.', source: 0 }] } : c));
    const r = await importSnapshot(ctx.db, { dir: snapshot(AFTER).out, publish: 'preview' });
    expect(r).toMatchObject({ added: 0, updated: 2, updated_published: 2, published_differs: 0, unchanged: 3, withdrawn_unpublishable: 0 });
    const c = (await get(ctx, `/cases/${ID('us-rejected-c')}`)).body;
    expect(c).toMatchObject({ title: 'Court rejects the claim', legal_status: 'claim_rejected_or_no_violation_found', status_group: 'not_upheld', summary: expect.stringMatching(/No liability was found\.$/) });
    expect(c.sources.map((s: any) => s.url)).toEqual(['https://court.example/doc-3', 'https://court.example/doc-30']);
    expect(c.timeline.map((t: any) => t.event)).toEqual(['The claim is filed.', 'The court grants summary judgment.']);
    expect((await get(ctx, `/cases/${ID('it-annulled-d')}`)).body).toMatchObject({ legal_status: 'decision_annulled', sanction_amount: null, subject_position: null });
    const d = (await get(ctx, '/dashboard')).body;
    expect(d.totals).toMatchObject({ cases: 5, established: 2, alleged_or_pending: 1, not_upheld: 2 });
    expect(d.sanctions.largest.map((s: any) => s.id)).toEqual([ID('fr-fine-b')]);
    expect((await row(ctx, 'us-rejected-c'))).toMatchObject({ state: 'published', published_by: PREVIEW_PUBLISHER, import_pending: null });
    expect((await get(ctx, '/changes')).body.total).toBe(0);                    // still the baseline, not news
    // the default import (no flag) does the same for a case the import published
    const AFTER2 = AFTER.map((c) => (c.key === 'nl-established-a' ? { ...c, outcome: 'System stopped in 2021.' } : c));
    const r2 = await importSnapshot(ctx.db, { dir: snapshot(AFTER2).out });
    expect(r2).toMatchObject({ updated: 1, updated_published: 1, published_differs: 0 });
    expect((await get(ctx, `/cases/${ID('nl-established-a')}`)).body.outcome).toBe('System stopped in 2021.');
    // a field an editor changed on such a case is kept; the rest follows the snapshot
    const boss = await staff(ctx, 'admin');
    expect((await boss('PUT', `/cases/${ID('fr-fine-b')}`, { fields: { title: 'Title written by an editor' } })).status).toBe(200);
    const AFTER3 = AFTER2.map((c) => (c.key === 'fr-fine-b' ? { ...c, title: 'Title of the researchers', outcome: 'Fine paid.' } : c));
    const r3 = await importSnapshot(ctx.db, { dir: snapshot(AFTER3).out, publish: 'preview' });
    expect(r3).toMatchObject({ updated_published: 1, kept_editor_fields: 1, published_differs: 0 });
    expect((await get(ctx, `/cases/${ID('fr-fine-b')}`)).body).toMatchObject({ title: 'Title written by an editor', outcome: 'Fine paid.' });
    // an import-published case that no longer passes the blocking points goes back to review (as a first import would leave it)
    const r4 = await importSnapshot(ctx.db, { dir: snapshot(AFTER3.map((c) => (c.key === 'gb-pending-e' ? { ...c, subject_position: null } : c))).out, publish: 'preview' });
    expect(r4).toMatchObject({ updated_published: 1, withdrawn_unpublishable: 1 });
    expect((await row(ctx, 'gb-pending-e')).state).toBe('in_review');
    expect((await get(ctx, `/cases/${ID('gb-pending-e')}`)).status).toBe(404);
    // …and comes back when the position is there again
    expect(await importSnapshot(ctx.db, { dir: snapshot(AFTER3).out, publish: 'preview' })).toMatchObject({ published_existing: 1 });
    expect((await row(ctx, 'gb-pending-e')).state).toBe('published');
  });

  it('a case a person published is still never changed by an import: the difference waits (Apply / Set aside)', async () => {
    const ctx = await setup();
    const BEFORE = CASES.map((c) => (c.key === 'us-rejected-c' ? { ...c, legal_status: 'final_court_ruling' } : c));
    await importSnapshot(ctx.db, { dir: snapshot(BEFORE).out });
    const boss = await staff(ctx, 'admin');
    const id = ID('us-rejected-c');
    expect((await boss('POST', `/cases/${id}/publish`, {})).status).toBe(200);
    for (const publish of ['preview', null] as const) {
      const r = await importSnapshot(ctx.db, { dir: snapshot().out, publish });
      expect(r).toMatchObject({ published_differs: 1, updated_published: 0 });
      expect((await get(ctx, `/cases/${id}`)).body).toMatchObject({ legal_status: 'final_court_ruling', status_group: 'established' });
    }
    expect((await row(ctx, 'us-rejected-c')).import_pending.fields.map((f: any) => f.field)).toEqual(['legal_status']);
    expect((await boss('POST', `/cases/${id}/import-pending`, { action: 'apply' })).status).toBe(200);
    expect((await get(ctx, `/cases/${id}`)).body).toMatchObject({ legal_status: 'claim_rejected_or_no_violation_found', status_group: 'not_upheld' });
  });

  it('a hold that left the hold list is lifted and the case is published by the flag; a hold an editor set stays', async () => {
    const ctx = await setup();
    const HOLD = [{ key: 'us-rejected-c', reason: 'The claim was rejected: decide whether it belongs on the map.' }, { key: 'it-annulled-d', reason: 'The fine was annulled.' }];
    const first = await importSnapshot(ctx.db, { dir: snapshot(CASES, HOLD).out, publish: 'preview' });
    expect(first).toMatchObject({ added_published: 3, added_in_review: 2, held: 2 });
    // an editor sets a hold by hand on a third case (it is published, so the admin saves it "anyway")
    const boss = await staff(ctx, 'admin');
    expect((await boss('PUT', `/cases/${ID('nl-established-a')}`, { fields: { hold_reason: 'Waiting for the lawyer.' }, anyway: true })).status).toBe(200);
    // the hold list no longer has us-rejected-c
    const r = await importSnapshot(ctx.db, { dir: snapshot(CASES, [HOLD[1]!]).out, publish: 'preview' });
    expect(r).toMatchObject({ hold_lifted: 1, held: 1, published_existing: 1, withdrawn_held: 0 });
    expect(await row(ctx, 'us-rejected-c')).toMatchObject({ state: 'published', hold_reason: null, published_by: PREVIEW_PUBLISHER });
    expect((await get(ctx, `/cases/${ID('us-rejected-c')}`)).status).toBe(200);
    expect(await row(ctx, 'it-annulled-d')).toMatchObject({ state: 'in_review', hold_reason: 'The fine was annulled.' });
    expect(await row(ctx, 'nl-established-a')).toMatchObject({ hold_reason: 'Waiting for the lawyer.' });                 // set by hand: not the import's to lift
    const hist = (await ctx.db.query<any>(`SELECT action, note FROM im_history WHERE case_id = $1 ORDER BY id`, [ID('us-rejected-c')])).rows;
    expect(hist.find((h) => /the hold was lifted/.test(h.note ?? ''))).toMatchObject({ action: 'flag', note: expect.stringMatching(/It was: The claim was rejected/) });
    // without a flag the hold is lifted too, but nothing is published
    const plain = await setup();
    await importSnapshot(plain.db, { dir: snapshot(CASES, HOLD).out });
    expect(await importSnapshot(plain.db, { dir: snapshot(CASES, []).out })).toMatchObject({ hold_lifted: 2, published_existing: 0 });
    expect(await row(plain, 'us-rejected-c')).toMatchObject({ state: 'in_review', hold_reason: null });
    // a case the import published, then withdrew because it was put on the hold list, is published again when the hold goes
    const back = await setup();
    await importSnapshot(back.db, { dir: snapshot().out, publish: 'preview' });
    expect(await importSnapshot(back.db, { dir: snapshot(CASES, HOLD).out, publish: 'preview' })).toMatchObject({ withdrawn_held: 2 });
    expect((await row(back, 'us-rejected-c')).state).toBe('in_review');
    expect(await importSnapshot(back.db, { dir: snapshot().out, publish: 'preview' })).toMatchObject({ hold_lifted: 2, published_existing: 2 });
    expect(await row(back, 'it-annulled-d')).toMatchObject({ state: 'published', hold_reason: null });
  });
});
