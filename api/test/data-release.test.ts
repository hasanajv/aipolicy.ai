// The data-release manifest of 1 Dec 2026 (technical backbone review, item 10): api/data/releases/2026-12-01.json replayed
// by src/jobs/data-release.ts. The deterministic steps only (no network):
//   * the integrated release 1 (release-1.json + the codebook-v3 patch) is rebuilt byte for byte and keeps per-cell versions;
//   * on an EMPTY database the import yields the v3 values; on a database that already holds release 1 nothing is
//     overwritten and the step lists the patched cells for a person's "Correct";
//   * the Law & Standards candidates enter the intake once, with quotations found in the saved official texts, and a law
//     whose candidate a person approved is imported on the next replay;
//   * approval steps are dry runs without --confirm-approvals, and a first release is closed only after AI-checked approvals.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import type { Db } from '../src/db.js';
import { applyRelease, type Manifest } from '../src/jobs/data-release.js';

const API = path.resolve(__dirname, '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(API, 'data/releases/2026-12-01.json'), 'utf8')) as Manifest;
const step = (id: string) => MANIFEST.steps.find((s) => s.id === id)!;
const run = (db: Db, ids: string[], o: { confirm?: boolean } = {}) =>
  applyRelease(db, { ...MANIFEST, steps: ids.map(step) }, { live: false, confirmApprovals: !!o.confirm, log: () => {} });
const rel = (f: string) => JSON.parse(fs.readFileSync(path.join(API, 'data/law-provisions', f), 'utf8'));

/** The Law & Standards records the releases name (by the id prefix they carry), as published records. */
async function lawRecords(db: Db, files: string[]) {
  for (const f of files) for (const L of rel(f).laws) {
    if (!L.law.record_id_prefix) continue;
    await db.query(`INSERT INTO intel_records (id, kind, subtype, country, title, status, binding, state, published_at, official_url) VALUES ($1::uuid,'legal','law','NL',$2,'in_force',true,'published',now(),$3)
      ON CONFLICT (id) DO NOTHING`, [`${L.law.record_id_prefix}-0000-4000-8000-000000000001`, L.law.short, L.law.source_url]);
  }
}

describe('integrated release 1 (codebook version 3 patch)', () => {
  it('is rebuilt byte for byte from release-1.json and the patch, with the patched cells under version 3', () => {
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-test-release-')), 'release-1-v3.json');
    execFileSync(process.execPath, [path.join(API, 'scripts/law-provisions-integrate.mjs'), '--base', 'release-1.json', '--patch', 'release-1-v3-patch.json', '--out', out, '--suffix', 'v3']);
    const sha = crypto.createHash('sha256').update(fs.readFileSync(out)).digest('hex');
    expect(sha).toBe(step('provisions-import').files[0].sha256);
    expect(fs.readFileSync(out, 'utf8')).toBe(fs.readFileSync(path.join(API, 'data/law-provisions/release-1-v3.json'), 'utf8'));
    const r = JSON.parse(fs.readFileSync(out, 'utf8'));
    const v3 = r.laws.flatMap((L: any) => L.cells.filter((c: any) => c.codebook_version === 3).map((c: any) => `${L.law.key}/${c.provision}`)).sort();
    expect(v3).toEqual([...rel('release-1-v3-patch.json').changed_since_independent_check].sort());
    expect(r.codebook_version).toBe(2);
    expect(r.changed_since_independent_check).toEqual(expect.arrayContaining([...rel('release-1.json').changed_since_independent_check, ...v3]));
  });
});

describe('data release 2026-12-01 (deterministic steps)', () => {
  it('on an empty database: imports the v3 values with honest versions; a replay changes nothing', async () => {
    const { db } = await setup();
    await lawRecords(db, ['release-1.json', 'release-2.json', 'release-3.json']);
    const r1 = await run(db, ['provisions-import']);
    expect(r1.steps[0]!.status).toBe('done');
    const [a, b, c3] = r1.steps[0]!.result as any[];
    expect(c3.laws_skipped.map((x: any) => x.law).sort()).toEqual(['us-ca-sb1119', 'us-il-bipa', 'us-nyc-aedt-rules']);
    expect((await db.query<any>(`SELECT id, scope_type, first_release_open FROM lpm_laws WHERE id IN ('eu-gdpr', 'us-il-hb3773', 'eu-ai-act') ORDER BY id`)).rows).toEqual([
      { id: 'eu-ai-act', scope_type: 'ai_specific', first_release_open: true }, { id: 'eu-gdpr', scope_type: 'general_law_ai_relevant', first_release_open: true },
      { id: 'us-il-hb3773', scope_type: 'ai_specific', first_release_open: true }]);
    expect(a).toMatchObject({ cells_added: 279, cells_refused: [], differs_from_release: [] });
    expect(b.laws_skipped.map((x: any) => x.law).sort()).toEqual(['cn-genai-measures', 'coe-ai-convention']);   // no record: never created by the matrix
    const kr = (await db.query<any>(`SELECT value, codebook_version, state FROM lpm_cells WHERE law_id = 'kr-ai-basic-act' AND provision_key = 'data_governance'`)).rows[0];
    expect(kr).toEqual({ value: 'partial', codebook_version: 3, state: 'candidate' });
    expect((await db.query<any>(`SELECT codebook_version FROM lpm_cells WHERE law_id = 'kr-ai-basic-act' AND provision_key = 'sandboxes'`)).rows[0].codebook_version).toBe(2);
    const again = (await run(db, ['provisions-import'])).steps[0]!.result as any[];
    expect(again.map((x) => x.cells_added)).toEqual([0, 0, 0]);
  });

  it('on a database that already holds release 1: nothing is overwritten, the patched cells are listed for a person', async () => {
    const { db } = await setup();
    await lawRecords(db, ['release-1.json']);
    const { importRelease } = await import('../src/modules/datasets/law-provisions/store.js');
    await importRelease(db, rel('release-1.json'));
    const res = (await run(db, ['provisions-import'])).steps[0]!.result as any[];
    expect(res[0].cells_added).toBe(0);
    expect(res[0].differs_from_release.map((x: any) => x.cell).sort()).toEqual([...rel('release-1-v3-patch.json').changed_since_independent_check].sort());
    expect(res[0].action_for_a_person).toMatch(/Correct/);
    expect((await db.query<any>(`SELECT value FROM lpm_cells WHERE law_id = 'kr-ai-basic-act' AND provision_key = 'data_governance'`)).rows[0].value).toBe('absent');
  });

  it('proposes the two Law & Standards candidates once; an approved candidate lets the next replay import its law', async () => {
    const { db } = await setup();
    const first = (await run(db, ['intake-candidates'])).steps[0]!.result as any[];
    expect(first.filter((x) => x.created).map((x) => x.matrix_law).sort()).toEqual(['cn-genai-measures', 'coe-ai-convention', 'us-ca-sb1119', 'us-il-bipa', 'us-nyc-aedt-rules']);
    const props = (await db.query<any>(`SELECT id, status, origin, evidence FROM intel_proposals WHERE extras ? 'matrix_law' ORDER BY title`)).rows;
    expect(props.every((p) => p.status === 'pending' && p.origin === 'import:data-release-2026-12-01')).toBe(true);
    expect(props.every((p) => p.evidence.every((e: any) => e.quote_found === true))).toBe(true);
    const second = (await run(db, ['intake-candidates'])).steps[0]!.result as any[];
    expect(second.some((x) => x.created)).toBe(false);
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM intel_proposals WHERE extras ? 'matrix_law'`)).rows[0].n).toBe(5);
    // a person approves the Chinese candidate (simulated: the record it created, the proposal marked approved)
    const cn = (await db.query<any>(`SELECT id FROM intel_proposals WHERE extras->>'matrix_law' = 'cn-genai-measures'`)).rows[0].id;
    const rec = (await db.query<any>(`INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, official_url) VALUES ('legal','regulation','CN','Interim Measures for Generative AI','in_force',true,'published',now(),'https://www.cac.gov.cn/2023-07/13/c_1690898327029107.htm') RETURNING id`)).rows[0].id;
    await db.query(`UPDATE intel_proposals SET status = 'approved', target_id = $2, decided_at = now() WHERE id = $1`, [cn, rec]);
    await lawRecords(db, ['release-2.json']);
    const imp = (await run(db, ['provisions-import'])).steps[0]!.result as any[];
    expect(imp[1].laws_skipped.map((x: any) => x.law)).toEqual(['coe-ai-convention']);
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM lpm_cells WHERE law_id = 'cn-genai-measures'`)).rows[0].n).toBe(31);
  });

  it('approval steps are dry runs without --confirm-approvals; a first release is closed only after AI-checked approvals', async () => {
    const { db } = await setup();
    await lawRecords(db, ['release-1.json']);
    const r = await run(db, ['provisions-import', 'verification-import', 'first-release-matrix-b1', 'close-first-release']);   // releases 1–3; only release 1's laws have records here
    expect(r.steps.map((s) => s.status)).toEqual(['done', 'done', 'done', 'done']);
    const dry = r.steps[2]!.result as any;
    expect(dry.dry_run).toBe(true);
    expect(dry.would_approve).toBeGreaterThan(250);
    expect(dry.stay_in_review.map((s: any) => s.cell)).toContain('jp-ai-promotion/risk_management');
    expect(r.steps[3]!.result).toMatchObject({ skipped: expect.stringMatching(/dry run/) });
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM lpm_cells WHERE state = 'published'`)).rows[0].n).toBe(0);
    const c = await run(db, ['first-release-matrix-b1', 'close-first-release'], { confirm: true });
    const approved = (c.steps[0]!.result as any).approved;
    expect(approved).toBe(dry.would_approve);
    const closed = c.steps[1]!.result as any[];
    expect(closed.find((x) => x.target === 'law-provision-matrix')).toBeUndefined();   // the matrix's first release is per law
    expect((c.steps[0]!.result as any).laws_closed.sort()).toEqual(rel('release-1.json').laws.map((L: any) => L.law.key).sort());
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM lpm_laws WHERE first_release_open`)).rows[0].n).toBe(0);
    expect(closed.find((x) => x.target === 'safety-commitments')).toMatchObject({ closed: false });
    // every approval names a confirmed verdict of its own cell
    const bad = (await db.query<any>(`SELECT count(*)::int AS n FROM lpm_cells c WHERE c.approval_basis = 'first_release_ai_checked' AND NOT EXISTS (
        SELECT 1 FROM aip_verdicts v WHERE c.approval_ref = 'aip_verdicts:' || v.id AND v.verdict = 'confirmed' AND v.pid = 'lpm:' || c.law_id || '/' || c.provision_key)`)).rows[0].n;
    expect(bad).toBe(0);
    // the patched Korean cell rests on the re-check verdict, not on the first check of its old value
    const kr = (await db.query<any>(`SELECT c.approval_ref, k.kind FROM lpm_cells c JOIN aip_verdicts v ON c.approval_ref = 'aip_verdicts:' || v.id JOIN aip_verify_campaigns k ON k.id = v.campaign_id
      WHERE c.law_id = 'kr-ai-basic-act' AND c.provision_key = 'data_governance'`)).rows[0];
    expect(kr.kind).toBe('recheck');
  });
});

describe('first release of a tracker: the same item that was checked (condition 5)', () => {
  it('keeps in review an item whose source or checked value differs; approves the one that still holds it', async () => {
    const { db } = await setup();
    const { createCampaign, addVerdicts } = await import('../src/modules/verification/store.js');
    const { firstReleaseApprove } = await import('../src/jobs/first-release-approve.js');
    await import('../src/modules/datasets/index.js');
    const DS = 'safety-commitments';
    const mk = async (id: string, title: string, url: string) => {
      await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, state, origin, created_by, created_by_kind) VALUES ($1,$2,'osc_commitments',$3,$4,'in_review','collector:curated','test','system')`, [id, DS, `test:${id}`, title]);
      await db.query(`INSERT INTO obs_sources (record_id, position, url, title, added_by) VALUES ($1, 0, $2, 'Official page', 'test')`, [id, url]);
    };
    await mk('SC-0000AAA1', 'Amazon: publish a safety framework', 'https://www.gov.uk/seoul');
    await mk('SC-0000AAA2', 'Google: publish a safety framework', 'https://www.gov.uk/seoul');
    await mk('SC-0000AAA3', 'Amazon: publish a safety framework', 'https://example.org/other-page');
    const c = await createCampaign(db, { targetId: DS, kind: 'first_release', checker: 'ai:claude-fable-5.2', checkedAt: new Date(Date.now() - 3600e3), createdBy: 'test' });
    const v = (pid: string) => ({ pid, subjectRef: pid, field: 'developer named on official page', verdict: 'confirmed' as const, expected: 'Amazon', found: 'Amazon', sourceUrl: 'https://gov.uk/seoul/' });
    await addVerdicts(db, c, [v('SC-0000AAA1'), v('SC-0000AAA2'), v('SC-0000AAA3'), ...Array.from({ length: 25 }, (_, i) => ({ ...v(`SC-FILL${i}`) }))]);
    const dry = await firstReleaseApprove(db, DS, { confirm: false });
    const why = Object.fromEntries(dry.stay_in_review.map((s) => [s.id, s.reason]));
    expect(dry.would_approve).toBe(1);
    expect(why['SC-0000AAA2']).toMatch(/differs from the version that was checked/);
    expect(why['SC-0000AAA3']).toMatch(/not among the item's sources/);
    expect(why['SC-0000AAA1']).toBeUndefined();
  });
});

describe('first release of the trackers: lead decisions of 1 Dec 2026', () => {
  it('tracker record types do not ask for a summary; database record types still do', async () => {
    const { checklist } = await import('../src/modules/observatory/store.js');
    const { OBSERVATORY_DEFS } = await import('../src/modules/datasets/index.js');
    const blank = { id: 'X', dataset: '', record_type: '', state: 'candidate', pub_state: '', title: 'T', summary: '', sources: [], events: [], links: [], claims: [] } as any;
    const trackers = ['ai-models', 'observatory-developments', 'safety-commitments', 'safety-frameworks', 'strategic-measures', 'ai-risk-register', 'ai-security-incidents',
      'ai-risk-assessments', 'socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai',
      // Monday prompt Phase 2 (7 Dec 2026): databases whose records speak through their own fields, with no public summary
      // (Where to turn: the route's fields; Public AI Procurement: the notice's purpose quote and the marked plain summary)
      'where-to-turn', 'public-procurement', 'commitments-tracker'];
    for (const d of OBSERVATORY_DEFS) {
      const ids = checklist(d, blank).map((x) => x.id);
      if (trackers.includes(d.dataset)) { expect(d.publicSummary, d.dataset).toBe(false); expect(ids, d.dataset).not.toContain('summary'); }
      else expect(ids, d.dataset).toContain('summary');   // enforcement, research publications …: the summary is shown
      expect(ids).toContain('reachable');                 // every other warning stays
    }
  });

  it('gates the release on the final verdicts, flags the rule on the first pass, and releases only re-checked items of a small sample', async () => {
    const { db } = await setup();
    const { createCampaign, addVerdicts } = await import('../src/modules/verification/store.js');
    const { campaignGate } = await import('../src/modules/verification/release-gate.js');
    const { platformChecks } = await import('../src/modules/health/report.js');
    const { firstReleaseApprove } = await import('../src/jobs/first-release-approve.js');
    await import('../src/modules/datasets/index.js');
    const DS = 'safety-frameworks';
    // 30 items: 10 wrong at the first pass, corrected and confirmed at the re-check; 2 left for a person
    const c = await createCampaign(db, { targetId: DS, kind: 'first_release', checker: 'ai:claude-fable-5.2', createdBy: 'test' });
    await addVerdicts(db, c, Array.from({ length: 32 }, (_, i) => ({ pid: `SF-0000B${String(i).padStart(3, '0')}`, subjectRef: `x${i}`, field: 'date',
      verdict: (i >= 30 ? 'contradicted' : 'confirmed') as any, firstVerdict: i < 10 || i >= 30 ? 'wrong' : 'confirmed', rechecked: true, raw: { final_verdict: i >= 30 ? 'needs_person' : 'confirmed' } })));
    const g = await campaignGate(db, c);
    expect(g.final).toMatchObject({ decided: 30, confirmed: 30, undecided: 2, precision: 1 });
    expect(g.first_pass.precision).toBeCloseTo(20 / 32, 5);
    expect(g).toMatchObject({ release_ok: true, rule_review_needed: true, small_sample: false });
    expect((await platformChecks(db)).map((x) => x.key)).toContain(`verification:rule_review:${DS}`);
    // a final precision below the minimum still blocks
    const bad = await createCampaign(db, { targetId: 'safety-commitments', kind: 'first_release', checker: 'ai:claude-fable-5.2', createdBy: 'test' });
    await addVerdicts(db, bad, Array.from({ length: 30 }, (_, i) => ({ pid: `SC-BAD${i}`, subjectRef: `b${i}`, field: 'f', verdict: (i < 6 ? 'contradicted' : 'confirmed') as any, raw: { final_verdict: i < 6 ? 'wrong' : 'confirmed' } })));
    expect((await firstReleaseApprove(db, 'safety-commitments', { confirm: false })).refused).toMatch(/after the re-check/);
    // small sample: only items confirmed in the re-check
    const DS2 = 'strategic-measures';
    for (const id of ['GM-0000C001', 'GM-0000C002']) {
      await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, state, origin, created_by, created_by_kind) VALUES ($1,$2,'ogm_measures',$3,'Canada: AI compute','in_review','collector:curated','test','system')`, [id, DS2, `test:${id}`]);
    }
    const sm = await createCampaign(db, { targetId: DS2, kind: 'first_release', checker: 'ai:claude-fable-5.2', checkedAt: new Date(Date.now() - 3600e3), createdBy: 'test' });
    await addVerdicts(db, sm, [{ pid: 'GM-0000C001', subjectRef: 'a', field: 'amount', verdict: 'confirmed', rechecked: true, raw: { final_verdict: 'confirmed' } },
      { pid: 'GM-0000C002', subjectRef: 'b', field: 'amount', verdict: 'confirmed', rechecked: false, raw: { final_verdict: 'confirmed' } }]);
    const r = await firstReleaseApprove(db, DS2, { confirm: false });
    expect(r.flags).toContain('small_sample: only items confirmed in the re-check');
    expect(r.stay_in_review.find((x) => x.id === 'GM-0000C002')?.reason).toMatch(/small verification sample/);
    expect(r.stay_in_review.find((x) => x.id === 'GM-0000C001')?.reason ?? '').not.toMatch(/small verification sample/);
    expect((await platformChecks(db)).map((x) => x.key)).toContain(`verification:small_sample:${DS2}`);
  });
});

describe('Provision Matrix: the first release is per law (migration 363)', () => {
  it("an existing law's change is never AI-approved; a newly coded law's confirmed, unchanged, quote-passing cells are", async () => {
    const { db } = await setup();
    await lawRecords(db, ['release-1.json', 'release-3.json']);
    const { importRelease, decideCells, updateCell } = await import('../src/modules/datasets/law-provisions/store.js');
    const { approveFirstRelease } = await import('../src/jobs/law-provisions-approve-first-release.js');
    const { aiCheckAccount } = await import('../src/modules/verification/ai-check-account.js');
    const { mergeChecks } = await import('../src/jobs/data-release.js');
    const ai = await aiCheckAccount(db);
    const actor = { kind: 'ai_check' as const, name: ai.name, staffId: ai.id };
    // batch 1: approved, its law's first release closes
    await importRelease(db, rel('release-1-v3.json'));
    const chk1 = JSON.parse(fs.readFileSync(path.join(API, 'data/verification/2026-12-01/matrix-cells-b1-v3.json'), 'utf8'));
    const a1: any = await approveFirstRelease(db, rel('release-1-v3.json'), chk1, { confirm: true });
    expect(a1.approved).toBeGreaterThan(250);
    expect(a1.laws_closed).toContain('eu-ai-act');
    // an existing law: a cell left in review can never be AI-approved any more (the law's first release is closed) …
    const held = (await db.query<any>(`SELECT id FROM lpm_cells WHERE law_id = 'jp-ai-promotion' AND provision_key = 'risk_management'`)).rows[0].id;
    await expect(decideCells(db, [held], 'approve', actor, 'x', { approvalRef: 'aip_verdicts:1' })).rejects.toThrow(/first release of law jp-ai-promotion is closed/);
    // … and a law cannot be reopened
    await expect(db.query(`UPDATE lpm_laws SET first_release_open = true WHERE id = 'eu-ai-act'`)).rejects.toThrow(/cannot be reopened/);
    // batch 3: newly coded laws are their own first release
    const r3 = rel('release-3-v31.json');
    await importRelease(db, r3);
    expect((await db.query<any>(`SELECT first_release_open FROM lpm_laws WHERE id = 'eu-gdpr'`)).rows[0].first_release_open).toBe(true);
    // a cell a person corrected after the import is a change: never AI-approved, also in an open law
    const person = (await db.query<any>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('ed@staff.test','Editor','editor','x',false) RETURNING id`)).rows[0].id;
    const edited = (await db.query<any>(`SELECT id, note FROM lpm_cells WHERE law_id = 'us-il-hb3773' AND provision_key = 'ai_definition'`)).rows[0];
    await updateCell(db, edited.id, { note: `${edited.note ?? ''} Corrected.`.trim() }, { kind: 'person', name: 'Editor', staffId: person }, 'test');
    await expect(decideCells(db, [edited.id], 'approve', actor, 'x', { approvalRef: 'aip_verdicts:1' })).rejects.toThrow(/changed after its import/);
    const chk3 = mergeChecks([JSON.parse(fs.readFileSync(path.join(API, 'data/verification/2026-12-01/matrix-cells-b3.json'), 'utf8')),
      JSON.parse(fs.readFileSync(path.join(API, 'data/verification/2026-12-01/matrix-cells-b3-blind.json'), 'utf8'))]);
    const dry: any = await approveFirstRelease(db, r3, chk3, { confirm: false });
    const why = Object.fromEntries(dry.stay_in_review.map((x: any) => [x.cell, x.reason]));
    expect(why['us-il-hb3773/ai_definition']).toMatch(/changed after its import/);
    expect(why['us-nyc-aedt-rules/entry_into_force']).toMatch(/not imported/);                  // no Law & Standards record
    expect(why['in-it-rules-sgi-2026/human_oversight']).toBeUndefined();   // disputed at first, re-checked and confirmed by the blind check
    // a cell changed by a lead decision after every check is never AI-approved (release-2-v31: China Anthropomorphic AI threshold)
    expect((rel('release-2-v31.json') as any).changed_after_last_check).toEqual(expect.arrayContaining(['cn-anthropomorphic-ai/systemic_risk_threshold', 'us-ca-sb942/penalties']));
    expect(dry.would_approve).toBeGreaterThan(150);
    const done: any = await approveFirstRelease(db, r3, chk3, { confirm: true });
    expect(done.approved).toBe(dry.would_approve);
    expect(done.laws_closed).toContain('eu-gdpr');
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM lpm_cells c JOIN lpm_laws l ON l.id = c.law_id WHERE l.scope_type = 'general_law_ai_relevant' AND c.approval_basis = 'first_release_ai_checked'`)).rows[0].n).toBeGreaterThan(0);
  });
});
