// M7.4 — Advisory lifecycle: stage mapping (migration 050), server-enforced transitions, the mandatory conflict check,
// documented approvals, the entity hook, and advisors kept away from Registry reports and research.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { canMove, conflictMatches, setEntityMatcher, LIFECYCLE, STEPS } from '../src/admin/advisory.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };
async function person(ctx: Ctx, email: string, role: 'admin' | 'analyst' | 'editor' | 'advisor') {
  await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', [email, email.split('@')[0], role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api' + p, {
    method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const MIGRATION = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations/050_advisory_lifecycle.sql'), 'utf8');

afterEach(() => setEntityMatcher(null));

describe('advisory lifecycle rules (pure)', () => {
  const base = { stage: 'enquiry', independent: true, noVeto: true, checkedForCurrentName: true, screeningNote: 'fits' };
  it('has the ten stages of the brief and no certification step', () => {
    expect(LIFECYCLE).toEqual(['enquiry', 'screening', 'conflict_check', 'scoping', 'proposal', 'approval', 'engagement', 'delivery', 'report', 'closed']);
    expect(STEPS).toEqual(['Scope', 'Data audit', 'Measure', 'Remediate', 'Report']);
    expect(JSON.stringify(STEPS)).not.toMatch(/certif/i);
  });
  it('moves one step at a time, back only with a note, and never skips', () => {
    expect(canMove(base, 'screening', undefined)).toEqual({ ok: true });
    expect(canMove(base, 'scoping', undefined)).toMatchObject({ ok: false, error: 'skip_not_allowed' });
    expect(canMove({ ...base, stage: 'scoping' }, 'conflict_check', undefined)).toMatchObject({ ok: false, error: 'reason_required' });
    expect(canMove({ ...base, stage: 'scoping' }, 'conflict_check', 'name corrected')).toEqual({ ok: true });
    expect(canMove({ ...base, stage: 'delivery' }, 'engagement', 'x')).toMatchObject({ ok: false, error: 'not_allowed_back' });
    expect(canMove({ ...base, stage: 'closed' }, 'report', 'x')).toMatchObject({ ok: false, error: 'finished' });
    expect(canMove({ ...base, stage: 'proposal' }, 'declined', undefined)).toMatchObject({ ok: false, error: 'reason_required' });
    expect(canMove({ ...base, stage: 'delivery' }, 'closed', undefined)).toMatchObject({ ok: false, error: 'reason_required' });
    expect(canMove({ ...base, stage: 'report' }, 'closed', undefined)).toEqual({ ok: true });
  });
  it('requires screening, the conflict check, independence, approval and the no-veto clause', () => {
    expect(canMove({ ...base, stage: 'screening', screeningNote: null }, 'conflict_check', undefined)).toMatchObject({ error: 'screening_note_required' });
    expect(canMove({ ...base, stage: 'conflict_check', checkedForCurrentName: false }, 'scoping', undefined)).toMatchObject({ status: 409, error: 'conflict_check_required' });
    expect(canMove({ ...base, stage: 'conflict_check', independent: false }, 'scoping', undefined)).toMatchObject({ error: 'independence_review' });
    expect(canMove({ ...base, stage: 'approval' }, 'engagement', undefined)).toMatchObject({ error: 'approval_required' });
    expect(canMove({ ...base, stage: 'approval', noVeto: false }, 'engagement', undefined, true)).toMatchObject({ error: 'no_veto_required' });
    expect(canMove({ ...base, stage: 'engagement', noVeto: false }, 'delivery', undefined)).toMatchObject({ error: 'no_veto_required' });
    expect(canMove({ ...base, stage: 'delivery', independent: false }, 'report', undefined)).toMatchObject({ error: 'independence_review' });
  });
  it('matches by name and alias, and through the entity hook', async () => {
    const entries = [{ id: 1, organisation: 'Example Insurer AG', aliases: ['ExIns'], reason: 'registry_investigation', entity_ref: 'org:42', opened_at: new Date() }];
    expect((await conflictMatches({ client_org: 'Example Insurer', client_entity_ref: null }, entries)).map((m) => m.via)).toEqual(['name']);
    expect((await conflictMatches({ client_org: 'Totally Different Name', client_entity_ref: 'ORG:42 ' }, entries)).map((m) => m.via)).toEqual(['entity']);
    expect(await conflictMatches({ client_org: 'Totally Different Name', client_entity_ref: null }, entries)).toEqual([]);
    setEntityMatcher((client, list) => (client.client_org === 'Subsidiary Ltd' ? [{ firewall_entry_id: list[0]!.id, via: 'entity', organisation: list[0]!.organisation, reason: list[0]!.reason, ref: 'parent' }] : []));
    expect((await conflictMatches({ client_org: 'Subsidiary Ltd', client_entity_ref: null }, entries)).map((m) => m.via)).toEqual(['entity']);
  });
});

describe('migration 050: the earlier stages are mapped without losing data, and reversibly', () => {
  it('maps every old stage and keeps the original values', async () => {
    const ctx = await setup();
    const db = ctx.db;
    // Recreate the pre-050 state: the old constraint and legacy rows.
    await db.exec(`ALTER TABLE engagements DROP CONSTRAINT engagements_stage_check; ALTER TABLE engagements DROP CONSTRAINT engagements_step_check;
      ALTER TABLE engagements ADD CONSTRAINT engagements_stage_check CHECK (stage IN ('enquiry','scoping','proposal','active','delivered','closed','declined'));
      ALTER TABLE engagements ADD CONSTRAINT engagements_step_check CHECK (step IN ('Scope','Data audit','Measure','Remediate','Certify'));`);
    const legacy: [string, string | null, string][] = [['enquiry', null, 'clear'], ['scoping', null, 'clear'], ['proposal', null, 'held'], ['active', 'Measure', 'clear'],
      ['active', 'Certify', 'cleared_by_director'], ['delivered', null, 'clear'], ['closed', null, 'clear'], ['declined', null, 'declined']];
    const ids: string[] = [];
    for (const [stage, step, indep] of legacy) {
      ids.push((await db.query<{ id: string }>(`INSERT INTO engagements (client_org, service, stage, step, independence, notes, created_by) VALUES ($1,'Bias audit',$2,$3,$4,'keep me','test') RETURNING id`,
        [`Client ${stage} ${step ?? ''}`, stage, step, indep])).rows[0]!.id);
    }
    await db.query(`INSERT INTO engagement_events (engagement_id, actor, action, note) VALUES ($1,'Director','independence cleared','Different legal entity')`, [ids[4]]);
    await db.exec(MIGRATION);   // the migration is written to be re-runnable; here it runs on the legacy rows
    const after = (await db.query<{ id: string; stage: string; step: string | null; notes: string }>('SELECT id, stage, step, notes FROM engagements')).rows;
    const by = new Map(after.map((r) => [r.id, r]));
    expect(ids.map((id) => [by.get(id)!.stage, by.get(id)!.step])).toEqual([
      ['enquiry', null], ['scoping', null], ['proposal', null], ['delivery', 'Measure'], ['report', 'Report'], ['report', 'Report'], ['closed', null], ['declined', null]]);
    expect(after.every((r) => r.notes === 'keep me')).toBe(true);
    const map = (await db.query<{ engagement_id: string; old_stage: string; old_step: string | null }>('SELECT engagement_id, old_stage, old_step FROM engagement_stage_map_050')).rows;
    expect(ids.map((id) => map.find((m) => m.engagement_id === id)).map((m) => [m!.old_stage, m!.old_step])).toEqual(legacy.map(([s, st]) => [s, st]));
    // The earlier independence decision is now a documented approval; the earlier automatic check is recorded.
    expect((await db.query(`SELECT 1 FROM engagement_approvals WHERE engagement_id = $1 AND kind = 'independence' AND decision = 'cleared'`, [ids[4]])).rows.length).toBe(1);
    expect((await db.query(`SELECT count(*)::int AS n FROM engagement_conflict_checks WHERE method = 'migrated'`)).rows[0]).toEqual({ n: legacy.length });
    // Reversal, as documented at the end of the migration.
    await db.exec(`ALTER TABLE engagements DROP CONSTRAINT engagements_stage_check; ALTER TABLE engagements DROP CONSTRAINT engagements_step_check;
      UPDATE engagements e SET stage = m.old_stage, step = m.old_step FROM engagement_stage_map_050 m WHERE m.engagement_id = e.id;`);
    const back = (await db.query<{ id: string; stage: string; step: string | null }>('SELECT id, stage, step FROM engagements')).rows;
    expect(ids.map((id) => { const r = back.find((x) => x.id === id)!; return [r.stage, r.step]; })).toEqual(legacy.map(([s, st]) => [s, st]));
  });
});

describe('advisory lifecycle over the API', () => {
  it('runs an engagement from enquiry to close, with the conflict check and a documented approval', async () => {
    const ctx = await setup();
    const boss = await person(ctx, 'boss@x.org', 'admin');
    const adv = await person(ctx, 'adv@x.org', 'advisor');
    const { id } = await (await adv('POST', '/engagements', { client_org: 'Clean Bank SA', service: 'Bias audit' })).json() as { id: string };
    const move = (stage: string, extra: Record<string, unknown> = {}) => adv('POST', `/engagements/${id}/stage`, { stage, ...extra });
    expect((await move('conflict_check')).status).toBe(409);                    // no skipping screening
    expect((await move('screening')).status).toBe(200);
    expect((await move('conflict_check')).status).toBe(400);                    // the screening needs a note
    expect((await move('conflict_check', { note: 'A deployer; within our services' })).status).toBe(200);
    // Entering the conflict check ran it again (the creation check is the first row).
    const d1 = await (await adv('GET', `/engagements/${id}`)).json() as any;
    expect(d1.conflictChecks.length).toBe(2);
    expect(d1.conflictChecks[0]).toEqual({ client_org: 'Clean Bank SA', checked_by: 'system', checked_at: expect.any(String), result: 'clear' });
    expect(d1.screening_note).toBe('A deployer; within our services');
    // Renaming the client after the check: the check must be run again before scoping.
    await ctx.db.query(`UPDATE engagements SET client_org = 'Clean Bank Group' WHERE id = $1`, [id]);
    expect(await (await move('scoping')).json()).toEqual({ error: 'conflict_check_required' });
    expect((await adv('POST', `/engagements/${id}/conflict-check`)).status).toBe(200);
    expect((await move('scoping')).status).toBe(200);
    expect((await move('proposal')).status).toBe(200);
    expect((await move('approval')).status).toBe(200);
    expect(await (await move('engagement')).json()).toEqual({ error: 'approval_required' });   // only through the approval
    expect((await adv('POST', `/engagements/${id}/approval`, { decision: 'approve', reason: 'Looks fine to me' })).status).toBe(403);   // advisors cannot approve
    expect((await boss('POST', `/engagements/${id}/approval`, { decision: 'approve' })).status).toBe(400);   // a reason is required
    expect((await boss('POST', `/engagements/${id}/approval`, { decision: 'reject', reason: 'Fee not agreed yet' })).status).toBe(200);
    expect(((await (await adv('GET', `/engagements/${id}`)).json()) as any).stage).toBe('proposal');
    expect((await move('approval')).status).toBe(200);
    await adv('POST', `/engagements/${id}/no-veto`, { confirmed: true });
    expect((await boss('POST', `/engagements/${id}/approval`, { decision: 'approve', reason: 'Scope, fee and independence confirmed' })).status).toBe(200);
    expect((await move('delivery', { step: 'Report' })).status).toBe(400);     // "Report" is the REPORT stage, not a work step
    expect((await move('delivery')).status).toBe(200);
    expect((await move('delivery', { step: 'Measure' })).status).toBe(200);
    expect((await move('report')).status).toBe(200);
    expect((await move('closed')).status).toBe(200);
    const done = await (await adv('GET', `/engagements/${id}`)).json() as any;
    expect([done.stage, done.step]).toEqual(['closed', null]);
    expect(done.approvals.map((a: any) => [a.kind, a.decision, a.approver_name, a.approver_role])).toEqual([['proposal', 'approved', 'boss', 'admin'], ['proposal', 'rejected', 'boss', 'admin']]);
    expect(done.approvals[0].reason).toBe('Scope, fee and independence confirmed');
    const audit = (await ctx.db.query<{ action: string }>(`SELECT action FROM admin_audit WHERE action LIKE '%engagement proposal%' ORDER BY id`)).rows.map((r) => r.action);
    expect(audit).toEqual(['sent an engagement proposal back', 'approved an engagement proposal']);
  });

  it('keeps match details and independence decisions from advisors; entity references trigger a hold', async () => {
    const ctx = await setup();
    const boss = await person(ctx, 'boss@x.org', 'admin');
    const an = await person(ctx, 'an@x.org', 'analyst');
    const adv = await person(ctx, 'adv@x.org', 'advisor');
    await an('POST', '/firewall', { organisation: 'Hidden Parent Holding', reason: 'research_study', entity_ref: 'org:7' });
    const { id } = await (await adv('POST', '/engagements', { client_org: 'Brand Name Ltd', service: 'Bias audit', client_entity_ref: 'org:7' })).json() as { id: string };
    const seen = await (await adv('GET', `/engagements/${id}`)).json() as any;
    expect(seen.independence).toBe('review');
    expect(JSON.stringify(seen)).not.toContain('Hidden Parent');
    expect(seen.conflictChecks[0]).toEqual({ client_org: 'Brand Name Ltd', checked_by: 'system', checked_at: expect.any(String), result: 'review' });
    const asBoss = await (await boss('GET', `/engagements/${id}`)).json() as any;
    expect(asBoss.conflictChecks[0]).toMatchObject({ method: 'name+entity', result: 'match', matches: [{ via: 'entity', organisation: 'Hidden Parent Holding' }] });
    expect((await boss('POST', `/engagements/${id}/independence`, { decision: 'clear', note: 'Separate legal entity; study ended' })).status).toBe(200);
    expect(((await (await boss('GET', `/engagements/${id}`)).json()) as any).approvals[0]).toMatchObject({ kind: 'independence', decision: 'cleared', approver_name: 'boss' });
    expect(((await (await adv('GET', `/engagements/${id}`)).json()) as any).approvals).toEqual([]);
    // Running the check again does not re-hold for the entry a director already cleared…
    await adv('POST', `/engagements/${id}/conflict-check`);
    expect(((await (await adv('GET', `/engagements/${id}`)).json()) as any).independence).toBe('cleared_by_director');
    // …but a new entry does.
    const added = await (await an('POST', '/firewall', { organisation: 'Brand Name', reason: 'registry_investigation' })).json() as { holds: number };
    expect(added.holds).toBe(1);
  });

  it('advisors cannot reach Registry reports, the firewall register or any research (including ethics documents)', async () => {
    const ctx = await setup();
    const adv = await person(ctx, 'adv@x.org', 'advisor');
    const routes = (ctx.app as unknown as { routes: { method: string; path: string }[] }).routes.filter((r) => r.method !== 'ALL' && r.path.startsWith('/admin/api/'));
    const sealed = routes.filter((r) => /^\/admin\/api\/(reports|reports\.xlsx|inbox|assignees|incidents|experiments|research|firewall)(\/|$)/.test(r.path));
    expect(sealed.length).toBeGreaterThan(60);
    expect(sealed.some((r) => r.path.includes('/ethics/'))).toBe(true);
    const UUID = '00000000-0000-4000-8000-000000000000';
    const leaks: string[] = [];
    for (const r of sealed) {
      const p = r.path.slice('/admin/api'.length).replace(/:[A-Za-z]+\{[^}]*\}/g, '1').replace(/:[A-Za-z]+/g, UUID).replace(/\*/g, 'x');
      const res = await adv(r.method, p, r.method === 'GET' ? undefined : {});
      if (res.status !== 403) leaks.push(`${r.method} ${r.path} → ${res.status}`);
    }
    expect(leaks).toEqual([]);
  });
});
