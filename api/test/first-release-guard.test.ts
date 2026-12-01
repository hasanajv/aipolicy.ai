// Technical backbone review of 1 Dec 2026, D5 / §8 "first-release-guard" (migration 359; owner decision of 1 Dec 2026:
// AI-checked approval for the first release only, monthly updates approved by a person). Both engines.
//   * an AI-checked approval is refused for a run item, an already-published item, after first_release_open = false, and
//     without the verdicts it rests on; it is accepted for a never-published, unstamped item of an open target;
//   * the AI-check account can approve nothing else (no person basis, no monthly approval of a run or an item);
//   * a closed first release cannot be reopened;
//   * the generic first-release job keeps the four conditions and is a dry run by default.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { aiCheckAccount } from '../src/modules/verification/ai-check-account.js';
import { createCampaign, addVerdicts } from '../src/modules/verification/store.js';
import { closeFirstRelease } from '../src/modules/targets/seed.js';
import { firstReleaseApprove } from '../src/jobs/first-release-approve.js';
import '../src/modules/datasets/index.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
const hex = () => crypto.randomBytes(4).toString('hex').toUpperCase();
const DS = 'safety-commitments', TYPE = 'osc_commitments';
async function item(ctx: Ctx, o: { runId?: number | null; firstPublished?: boolean; state?: string } = {}) {
  const id = `SC-${hex()}`;
  await q(ctx, `INSERT INTO obs_records (id, dataset, record_type, key, title, state, origin, created_by, created_by_kind, run_id, first_published_at) VALUES ($1,$2,$3,$4,'Guard test','${o.state ?? 'in_review'}','collector:curated','test','system',$5,$6)`,
    [id, DS, TYPE, `test:${id}`, o.runId ?? null, o.firstPublished ? new Date(Date.now() - 864e5).toISOString() : null]);
  return id;
}
const aiPublish = (ctx: Ctx, id: string, staffId: string, ref: string | null = 'aip_verdicts:1') => q(ctx, `UPDATE obs_records SET state = 'published', approval_basis = 'first_release_ai_checked', approval_ref = $3,
  approved_by = 'aipolicy first release — AI-checked', approved_by_staff = $2, approved_at = now(), published_by = 'aipolicy first release — AI-checked', published_by_staff = $2, published_at = now(),
  first_published_at = coalesce(first_published_at, now()) WHERE id = $1`, [id, staffId, ref]);
async function run(ctx: Ctx) {
  return (await q(ctx, `INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test', now(), now(), now(), true) RETURNING id::int AS id`)).rows[0].id as number;
}

describe('first-release guard', () => {
  it('accepts an AI-checked approval only for a never-published, unstamped item of an open target, naming its verdicts', async () => {
    const ctx = await setup();
    const ai = await aiCheckAccount(ctx.db);
    expect((await q(ctx, `SELECT account_kind, active FROM staff_users WHERE id = $1`, [ai.id])).rows[0]).toEqual({ account_kind: 'ai_check', active: false });
    const ok = await item(ctx);
    await aiPublish(ctx, ok, ai.id);
    expect((await q(ctx, `SELECT state, approval_basis FROM obs_records WHERE id = $1`, [ok])).rows[0]).toEqual({ state: 'published', approval_basis: 'first_release_ai_checked' });

    const noRef = await item(ctx);
    await expect(aiPublish(ctx, noRef, ai.id, null)).rejects.toThrow(/obs_published_by_a_person|name the verdicts/);
    const r = await run(ctx);
    const runItem = await item(ctx, { runId: r });
    await expect(aiPublish(ctx, runItem, ai.id)).rejects.toThrow(/monthly_approval_required|came in with monthly update/);
    const before = await item(ctx, { firstPublished: true, state: 'unpublished' });
    await expect(aiPublish(ctx, before, ai.id)).rejects.toThrow(/published before/);
    await closeFirstRelease(ctx.db, DS, { name: 'Test Owner' }, 'first release done');
    const late = await item(ctx);
    await expect(aiPublish(ctx, late, ai.id)).rejects.toThrow(/first release of safety-commitments is closed/);
    await expect(q(ctx, `UPDATE aip_targets SET first_release_open = true WHERE id = $1`, [DS])).rejects.toThrow(/cannot be reopened/);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM admin_audit WHERE action = 'First release closed' AND target = $1`, [DS])).rows[0].n).toBe(1);
  });

  it('the AI-check account approves nothing else', async () => {
    const ctx = await setup();
    const ai = await aiCheckAccount(ctx.db);
    const id = await item(ctx);
    await expect(q(ctx, `UPDATE obs_records SET state = 'published', approval_basis = 'person', approved_by = 'x', approved_by_staff = $2, approved_at = now(), published_by = 'x', published_by_staff = $2, published_at = now() WHERE id = $1`, [id, ai.id]))
      .rejects.toThrow(/approves nothing but first-release items/);
    const r = await run(ctx);
    await expect(q(ctx, `INSERT INTO mu_dataset_approvals (run_id, dataset, decision, staff_id, staff_name, staff_role) VALUES ($1,$2,'approved',$3,'AI','reviewer')`, [r, DS, ai.id])).rejects.toThrow(/approved by a person/);
    await expect(q(ctx, `INSERT INTO mu_item_approvals (run_id, dataset, item_id, decision, staff_id, staff_name, staff_role) VALUES ($1,$2,$3,'approved',$4,'AI','reviewer')`, [r, DS, id, ai.id])).rejects.toThrow(/approved by a person/);
    await expect(q(ctx, `UPDATE staff_users SET active = true WHERE id = $1`, [ai.id])).rejects.toThrow(/ai_check_cannot_sign_in/);
    // a person may not borrow the AI-checked basis either
    const person = (await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'P','editor','x',false) RETURNING id`, [`p-${hex()}@staff.test`])).rows[0].id;
    await expect(aiPublish(ctx, id, person)).rejects.toThrow(/needs the AI-check account/);
  });

  it('the generic job approves only confirmed, unchanged, quote-checked items; dry run by default; a precision breach blocks', async () => {
    const ctx = await setup();
    const [good, wrong, changed, unchecked, quoteMissing, stamped] = [await item(ctx), await item(ctx), await item(ctx), await item(ctx), await item(ctx), await item(ctx, { runId: await run(ctx) })];
    const c = await createCampaign(ctx.db, { targetId: DS, kind: 'first_release', checker: 'ai:claude-fable-5.2', checkedAt: new Date(Date.now() - 3600e3), createdBy: 'test' });
    const ok = (pid: string, field = 'developer named on official page') => ({ pid, subjectRef: pid, field, verdict: 'confirmed' as const, quoteFound: true });
    // 25 confirmed filler verdicts so that the campaign passes the minimum precision with enough decided items
    await addVerdicts(ctx.db, c, [ok(good), ok(good, 'date'), { ...ok(wrong), verdict: 'contradicted' }, ok(changed), { ...ok(quoteMissing), quoteFound: false }, ok(stamped),
      ...Array.from({ length: 25 }, (_, i) => ok(`SC-FILL${i}`))]);
    await q(ctx, `INSERT INTO obs_history (record_id, actor, actor_kind, action, note) VALUES ($1,'Editor','person','edited','changed after the check')`, [changed]);
    const dry = await firstReleaseApprove(ctx.db, DS, { confirm: false });
    expect(dry.dry_run).toBe(true);
    expect(dry.would_approve).toBe(1);
    const reasons = Object.fromEntries(dry.stay_in_review.map((s: { id: string; reason: string }) => [s.id, s.reason]));
    expect(reasons[wrong]).toMatch(/not confirmed/);
    expect(reasons[changed]).toMatch(/changed after the independent check/);
    expect(reasons[unchecked]).toMatch(/not checked/);
    expect(reasons[quoteMissing]).toMatch(/quotation was not found/);
    expect(reasons[stamped]).toBeUndefined();   // a run item is not even a first-release candidate
    expect((await q(ctx, `SELECT count(*)::int AS n FROM obs_records WHERE dataset = $1 AND state = 'published'`, [DS])).rows[0].n).toBe(0);   // nothing written

    // a campaign below the minimum precision blocks the release
    const bad = await createCampaign(ctx.db, { targetId: DS, kind: 'first_release', checker: 'ai:claude-fable-5.2', createdBy: 'test' });
    await addVerdicts(ctx.db, bad, Array.from({ length: 30 }, (_, i) => ({ ...ok(`SC-BAD${i}`), verdict: i < 6 ? 'contradicted' as const : 'confirmed' as const })));
    const blocked = await firstReleaseApprove(ctx.db, DS, { confirm: true });
    expect(blocked.refused).toMatch(/minimum precision/);
    await closeFirstRelease(ctx.db, DS, { name: 'Test Owner' });
    expect((await firstReleaseApprove(ctx.db, DS, { confirm: true })).refused).toMatch(/first release of this target is closed/);
  });
});
