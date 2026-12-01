// Technical backbone review of 1 Dec 2026, §2.3 / §8 "gate-by-stamp" (migration 358). Both engines.
//   * an item stamped with a run waits for the owner's approval of that run, whatever its created_at;
//   * an item created during a run's window WITHOUT a stamp (a person's entry) is not held;
//   * a collector item without a stamp fails closed once the target's first release is closed, until adopted into a run;
//   * the database trigger enforces the same rule on every publish path (obs_records, gov_observations, lpm_cells,
//     lpm_threshold_values), and a grep finds no other writer of the published state;
//   * rows created inside a job carry its run and its job id, and the stamp never changes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { monthlyGate, gateVerdict, adoptIntoRun, PUBLISH_PATHS } from '../src/modules/publishing/monthly-gate.js';
import { withJobStamp, runOfJob } from '../src/modules/jobs/context.js';
import { createRecord } from '../src/modules/observatory/store.js';
import { observatory } from '../src/modules/observatory/registry.js';
import '../src/modules/datasets/index.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
const hex = () => crypto.randomBytes(4).toString('hex').toUpperCase();
async function staff(ctx: Ctx, role = 'super_admin') {
  return (await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test Owner',$2,'x',false) RETURNING id`, [`o-${hex()}@staff.test`, role])).rows[0].id as string;
}
async function run(ctx: Ctx, o: { finished?: boolean } = {}) {
  return (await q(ctx, `INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ($1,'Test Owner', now() - interval '2 hours', now() - interval '2 hours', $2, true) RETURNING id::int AS id`,
    [o.finished === false ? 'running' : 'completed', o.finished === false ? null : new Date(Date.now() - 3600e3).toISOString()])).rows[0].id as number;
}
async function item(ctx: Ctx, o: { dataset?: string; type?: string; origin?: string; runId?: number | null } = {}) {
  const id = `EN-${hex()}`;
  await q(ctx, `INSERT INTO obs_records (id, dataset, record_type, key, title, state, origin, created_by, created_by_kind, run_id) VALUES ($1,$2,$3,$4,'Gate test item','in_review',$5,'test','system',$6)`,
    [id, o.dataset ?? 'enforcement', o.type ?? 'enf_actions', `test:${id}`, o.origin ?? 'collector:test-source', o.runId ?? null]);
  return id;
}
const publishSql = (ctx: Ctx, id: string, staffId: string) => q(ctx, `UPDATE obs_records SET state = 'published', approval_basis = 'person', approved_by = 'Test Owner', approved_by_staff = $2, approved_at = now(),
  published_by = 'Test Owner', published_by_staff = $2, published_at = now(), first_published_at = now() WHERE id = $1`, [id, staffId]);

describe('gate by run stamp', () => {
  it('holds an item stamped with a run even when it was created after the run finished; releases it on the owner\'s approval', async () => {
    const ctx = await setup();
    const owner = await staff(ctx);
    const r = await run(ctx);
    const id = await item(ctx, { runId: r });   // created now: after the run finished (the old time rule let it through)
    await expect(monthlyGate(ctx.db, 'enforcement', id)).rejects.toMatchObject({ code: 'monthly_approval_required', runId: r });
    await expect(publishSql(ctx, id, owner)).rejects.toThrow(/monthly_approval_required/);   // the trigger, for any writer
    await q(ctx, `INSERT INTO mu_dataset_approvals (run_id, dataset, decision, staff_id, staff_name, staff_role) VALUES ($1,'enforcement','approved',$2,'Test Owner','super_admin')`, [r, owner]);
    await expect(monthlyGate(ctx.db, 'enforcement', id)).resolves.toBeUndefined();
    await publishSql(ctx, id, owner);
  });

  it('an item approved on its own passes; an unstamped item made during a run\'s window by a person is not held', async () => {
    const ctx = await setup();
    const owner = await staff(ctx);
    const r = await run(ctx, { finished: false });
    const a = await item(ctx, { runId: r });
    await q(ctx, `INSERT INTO mu_item_approvals (run_id, dataset, item_id, decision, staff_id, staff_name, staff_role) VALUES ($1,'enforcement',$2,'approved',$3,'Test Owner','super_admin')`, [r, a, owner]);
    expect(await gateVerdict(ctx.db, 'enforcement', a)).toBeNull();
    const manual = await item(ctx, { origin: 'manual' });   // inside the open run's window, no stamp
    expect(await gateVerdict(ctx.db, 'enforcement', manual)).toBeNull();
    await publishSql(ctx, manual, owner);
  });

  it('fails closed for a collector item without a stamp once the first release is closed; adopting it into a run gates it by that run', async () => {
    const ctx = await setup();
    const owner = await staff(ctx);
    expect((await q(ctx, `SELECT first_release_open FROM aip_targets WHERE id = 'enforcement'`)).rows[0].first_release_open).toBe(false);
    const id = await item(ctx, { origin: 'collector:some-feed' });
    expect(await gateVerdict(ctx.db, 'enforcement', id)).toEqual({ stampMissing: true });
    await expect(monthlyGate(ctx.db, 'enforcement', id)).rejects.toMatchObject({ code: 'run_stamp_missing' });
    await expect(publishSql(ctx, id, owner)).rejects.toThrow(/run_stamp_missing/);
    // while a target's first release is open, unstamped first-collection items are reviewed as before
    const first = await item(ctx, { dataset: 'safety-commitments', type: 'osc_commitments', origin: 'collector:curated' });
    expect(await gateVerdict(ctx.db, 'safety-commitments', first)).toBeNull();
    const r = await run(ctx);
    expect(await adoptIntoRun(ctx.db, 'enforcement', [id], r)).toBe(1);
    expect(await gateVerdict(ctx.db, 'enforcement', id)).toEqual({ run: r });
    // the stamp never changes once set
    const r2 = await run(ctx);
    await expect(q(ctx, `UPDATE obs_records SET run_id = $2 WHERE id = $1`, [id, r2])).rejects.toThrow(/run_stamp_frozen/);
    expect(await adoptIntoRun(ctx.db, 'enforcement', [id], r2)).toBe(0);
  });

  it('covers the Provision Matrix threshold values and cells, and Governance values, in the database', async () => {
    const ctx = await setup();
    const owner = await staff(ctx);
    const r = await run(ctx);
    const prop = (await q(ctx, `INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, evidence, confidence, review_reasons) VALUES ('record','create','EU','legal','Gate test','{}'::jsonb,'[]'::jsonb,'high','{test}') RETURNING id`)).rows[0].id;
    const tv = (await q(ctx, `INSERT INTO lpm_threshold_values (proposal_id, value_text, value_log10, unit, article, quote, source_url, jurisdiction, title, origin, run_id)
      VALUES ($1,'10^25 FLOP',25,'training_operations','Art. 51','quote','https://example.org/x','EU','Gate test threshold','collector:test',$2) RETURNING id::int AS id`, [prop, r])).rows[0].id;
    expect(await gateVerdict(ctx.db, 'law-thresholds', tv)).toEqual({ run: r });
    // (published needs a record: the trigger runs first and refuses for the run)
    await expect(q(ctx, `UPDATE lpm_threshold_values SET state = 'published', approved_by_staff = $2, approved_at = now() WHERE id = $1`, [tv, owner])).rejects.toThrow(/monthly_approval_required/);
    const triggers = (await q(ctx, `SELECT tgname FROM pg_trigger WHERE NOT tgisinternal`)).rows.map((x: any) => x.tgname);
    for (const p of PUBLISH_PATHS) if (p.trigger) expect(triggers, p.trigger).toContain(p.trigger);
  });

  it('stamps rows created inside a job with its run and its id', async () => {
    const ctx = await setup();
    const r = await run(ctx, { finished: false });
    expect(runOfJob({ type: 'x', payload: { monthly_update: r } })).toBe(r);
    expect(runOfJob({ type: 'monthly_update_step', payload: { run_id: r } })).toBe(r);
    expect(runOfJob({ type: 'x', idempotency_key: `ai-risk-collect:src:run-${r}` })).toBe(r);
    expect(runOfJob({ type: 'x', idempotency_key: 'ai-risk-collect:src' })).toBeNull();
    const d = observatory('enforcement')!;
    const { id } = await withJobStamp({ id: 4242, type: 'enforcement_collect_source', idempotency_key: `enforcement-collect:feed:run-${r}` }, () =>
      createRecord(ctx.db, d, { key: `test:${hex()}`, fields: { title: 'Stamped in a job' }, origin: 'collector:feed' }, { name: 'collector', kind: 'system' }));
    expect((await q(ctx, `SELECT run_id::int AS run_id, collector_job_id::int AS job FROM obs_records WHERE id = $1`, [id])).rows[0]).toEqual({ run_id: r, job: 4242 });
    const { id: outside } = await createRecord(ctx.db, d, { key: `test:${hex()}`, fields: { title: 'A person\'s entry' } }, { name: 'Editor', kind: 'person', staffId: null });
    expect((await q(ctx, `SELECT run_id, collector_job_id FROM obs_records WHERE id = $1`, [outside])).rows[0]).toEqual({ run_id: null, collector_job_id: null });
  });

  it('no code outside the listed publish paths writes the published state of a gated table', () => {
    const root = path.resolve(__dirname, '../src');
    const files: string[] = [];
    const walk = (d: string) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith('.ts')) files.push(p); } };
    walk(root);
    const allowed: Record<string, string[]> = {
      obs_records: ['modules/observatory/store.ts'],
      // S2 (package P1): a published answer is written through the ledger; the cell mirrors it (versions.ts publishVersion,
      // text-versions.ts when a new text becomes current). Both run inside the gate of lpm_cell_versions (law-text-versions).
      lpm_cells: ['modules/datasets/law-provisions/store.ts', 'modules/datasets/law-provisions/versions.ts', 'modules/datasets/law-provisions/text-versions.ts'],
      lpm_cell_versions: ['modules/datasets/law-provisions/versions.ts'],
      lpm_threshold_values: ['modules/datasets/law-provisions/thresholds.ts'],
      gov_observations: ['modules/datasets/governance-implementation/store.ts', 'jobs/initial-collections-2026-11.ts'],
      // S3 (packages P7, P9): duties and delivery records are published only through their store (PUBLISH_PATHS of monthly-gate.ts)
      sd_duties: ['modules/datasets/state-duties/store.ts'], sd_duty_versions: ['modules/datasets/state-duties/store.ts'],
      sd_delivery: ['modules/datasets/state-duties/delivery.ts'], sd_delivery_versions: ['modules/datasets/state-duties/delivery.ts'],
    };
    const writers: Record<string, Set<string>> = {};
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8');
      for (const t of Object.keys(allowed)) {
        const col = t === 'gov_observations' ? `review_state = 'confirmed'` : `state = 'published'`;
        const re = new RegExp(`UPDATE ${t}\\b[^\`]*?SET[^\`]*?${col.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 's');
        if (re.test(text)) (writers[t] ??= new Set()).add(path.relative(root, f).split(path.sep).join('/'));
      }
    }
    for (const [t, set] of Object.entries(writers)) for (const f of set) expect(allowed[t], `${t} written by ${f}`).toContain(f);
  });
});
