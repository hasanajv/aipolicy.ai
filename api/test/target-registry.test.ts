// Technical backbone review of 1 Dec 2026, §2.1 / §8 "target-registry". Both engines.
//   * ds_datasets matches the registry both ways; aip_targets is seeded from it;
//   * every derived list (schedule, run, gate, observatory step, observatory definitions, admin workspaces) equals the
//     registry-derived list;
//   * every collector job type is registered, and is worked and counted by its step (P1: ai_risk_collect_source and
//     socioeconomic_collect_source were queued but not worked by the observatory step);
//   * the AI Law Provision Matrix re-check and the threshold values are targets of the cycle.
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { TARGETS, RUN_TARGET_IDS, GATED_TARGET_IDS, OBSERVATORY_VIEWS, COLLECTOR_JOB_TYPES, SCAFFOLD_DATASETS, ADMIN_WORKSPACES, jobTypesOfStep, OBSERVATORY_COLLECT_STEP, targetById } from '../src/modules/targets/registry.js';
import { verifyTargets } from '../src/modules/targets/seed.js';
import { DATABASE_IDS, OBSERVATORIES } from '../src/modules/automation/targets.js';
import { GATED_DATASETS } from '../src/modules/publishing/monthly-gate.js';
import { RUN_DATASETS, OBS_COLLECT_TYPES, STEPS, plan } from '../src/jobs/monthly-update.js';
import { OBSERVATORY_COLLECT_JOBS } from '../src/jobs/observatories-collect.js';
import { OBSERVATORY_DEFS } from '../src/modules/datasets/index.js';
import { registeredJobs, ensureRegisteredTypes } from '../src/modules/jobs/registry.js';
import { enqueueJob, claimNext } from '../src/modules/jobs/queue.js';
// @ts-expect-error the admin panel is plain JavaScript
import { DATABASES } from '../../admin/src/databases.js';

describe('Target Registry', () => {
  it('ds_datasets matches the registry both ways, and aip_targets is seeded from it', async () => {
    const { db } = await setup();
    expect(await verifyTargets(db)).toEqual([]);
    const rows = (await db.query<{ id: string; run: boolean; gated: boolean; retired_at: string | null }>(`SELECT id, run, gated, retired_at FROM aip_targets ORDER BY id`)).rows;
    expect(rows.map((r) => r.id)).toEqual(TARGETS.map((t) => t.id).sort());
    for (const r of rows) {
      const t = targetById(r.id)!;
      expect([r.run, r.gated, r.retired_at]).toEqual([t.run, t.gated, null]);
    }
    expect(new Set(TARGETS.map((t) => t.id)).size).toBe(TARGETS.length);
  });

  it('every hand-kept list is derived from the registry', () => {
    expect([...DATABASE_IDS]).toEqual([...RUN_TARGET_IDS]);
    expect([...RUN_DATASETS]).toEqual([...RUN_TARGET_IDS]);
    expect([...GATED_DATASETS]).toEqual([...GATED_TARGET_IDS]);
    expect(OBSERVATORIES).toEqual(OBSERVATORY_VIEWS.map((o) => ({ ...o })));
    expect(OBSERVATORY_DEFS.map((d) => d.dataset)).toEqual([...SCAFFOLD_DATASETS]);
    expect(DATABASES.map((d: { id: string }) => d.id)).toEqual(ADMIN_WORKSPACES.map((w) => w.id));
    // every gated target is also run (a gate without a run would hold nothing)
    for (const id of GATED_TARGET_IDS) expect(RUN_TARGET_IDS).toContain(id);
    // every scaffold tracker has an admin workspace (review P2: Safety Commitments, Safety Frameworks, Strategic Measures)
    for (const id of SCAFFOLD_DATASETS) expect(DATABASES.map((d: { id: string }) => d.id)).toContain(id);
    for (const id of ['safety-commitments', 'safety-frameworks', 'strategic-measures']) expect(DATABASES.find((d: { id: string }) => d.id === id)).toMatchObject({ kind: 'observatory', monthly: true });
  });

  it('every collector job type is registered, and every registered collector is a registry target worked by its step', () => {
    const registered = new Set(registeredJobs().map((j) => j.type));
    for (const t of COLLECTOR_JOB_TYPES) expect(registered, t).toContain(t);
    const collectors = registeredJobs().filter((j) => j.queue === 'collect' && /_collect_source$|governance_feed$/.test(j.type)).map((j) => j.type);
    for (const t of collectors) expect(COLLECTOR_JOB_TYPES, t).toContain(t);
    // each step that collects by jobs works exactly its registry job types
    expect([...OBS_COLLECT_TYPES].sort()).toEqual(jobTypesOfStep(OBSERVATORY_COLLECT_STEP).sort());
    expect(OBS_COLLECT_TYPES).toEqual(expect.arrayContaining(['ai_risk_collect_source', 'socioeconomic_collect_source']));
    // every job the observatory collection queues is worked and counted by the observatory step
    for (const j of OBSERVATORY_COLLECT_JOBS) expect(OBS_COLLECT_TYPES, j.type).toContain(j.type);
    const stepKeys = new Set(STEPS.map((s) => s.key));
    for (const t of TARGETS) if (t.collector.kind === 'jobs' || t.collector.kind === 'step') expect(stepKeys, `${t.id} → ${t.collector.step}`).toContain(t.collector.step);
  });

  it('a queued AI Risk or AI Socioeconomic job of a run is claimed and counted by the observatory step (P1)', async () => {
    const { db } = await setup();
    await ensureRegisteredTypes(db);
    for (const [type, key] of [['ai_risk_collect_source', 'ai-risk-collect:src-a:run-7'], ['socioeconomic_collect_source', 'socioeconomic-collect:src-b:run-7']] as const)
      await enqueueJob(db, { type, payload: { source_id: key.split(':')[1] }, idempotencyKey: key });
    const claimed: string[] = [];
    for (let j = await claimNext(db, [...OBS_COLLECT_TYPES]); j; j = await claimNext(db, [...OBS_COLLECT_TYPES])) claimed.push(j.type);
    expect(claimed.sort()).toEqual(['ai_risk_collect_source', 'socioeconomic_collect_source']);
    const counted = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_jobs WHERE type = ANY($1::text[]) AND idempotency_key LIKE '%:run-7'`, [[...OBS_COLLECT_TYPES]])).rows[0]!.n;
    expect(counted).toBe(2);
  });

  it('the Provision Matrix re-check and the threshold values are targets of the cycle', () => {
    for (const id of ['law-provision-matrix', 'law-thresholds']) {
      expect(RUN_TARGET_IDS).toContain(id);
      expect(GATED_TARGET_IDS).toContain(id);
    }
    expect(plan().find((s) => s.key === 'provision-matrix-recheck')).toMatchObject({ dataset: 'law-provision-matrix' });
    expect(STEPS.find((s) => s.key === OBSERVATORY_COLLECT_STEP)!.datasets).toContain('law-thresholds');
  });
});
