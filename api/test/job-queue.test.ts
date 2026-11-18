// M4.1 — the shared job queue: idempotency keys, dead letter, manual retry/discard, lease heartbeat, per-source
// concurrency limits, restart safety (reclaimed leases, no duplicate records), the typed registry.
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { setup } from './helpers.js';
import { defineJob, runRegisteredQueue, runClaimed } from '../src/modules/jobs/registry.js';
import { claimNext, finishJob, failJob, leaseHeartbeat, reclaimExpired, retryDead, discardDead, setConcurrency, setTypeEnabled, classifyError, PermanentJobError, enqueueJob } from '../src/modules/jobs/queue.js';
import { enqueue as legacyEnqueue, claim as legacyClaim, fail as legacyFail } from '../src/intel/queue.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A job that writes records keyed by (batch, n). `failAfter` makes an attempt stop half-way through, as a crash would.
const plan = new Map<string, { failAfter?: number; failTimes?: number }>();
const WRITE = defineJob({
  type: 'test_write_records', label: 'Test: write records', queue: 'collect', dataset: null,
  payload: z.object({ batch: z.string(), count: z.number().int().min(1).max(50), host: z.string().optional() }),
  idempotencyKey: (p) => `test-write:${p.batch}`,
  concurrencyKey: (p) => (p.host ? `host:${p.host}` : null),
  maxAttempts: 3,
  run: async (ctx, p) => {
    const rule = plan.get(p.batch);
    let created = 0;
    for (let n = 1; n <= p.count; n++) {
      // Keyed write: a second run of the same job writes nothing new.
      created += (await ctx.db.query(`INSERT INTO test_records (batch, n, job_id) VALUES ($1, $2, $3) ON CONFLICT (batch, n) DO NOTHING RETURNING n`, [p.batch, n, ctx.job.id])).rows.length;
      if (rule?.failAfter === n && (rule.failTimes ?? 1) > 0) { rule.failTimes = (rule.failTimes ?? 1) - 1; throw new Error('ECONNRESET while reading the source'); }
    }
    return { processed: p.count, created };
  },
});
const FAIL = defineJob({
  type: 'test_always_fails', label: 'Test: always fails', payload: z.object({ k: z.string(), permanent: z.boolean().optional() }), maxAttempts: 2,
  idempotencyKey: (p) => `test-fail:${p.k}`,
  run: async (_ctx, p) => { if (p.permanent) throw new PermanentJobError('HTTP 404 from the source', 'http_4xx'); throw new Error('HTTP 503 from the source'); },
});

async function ctxWithTable(): Promise<Ctx> {
  const ctx = await setup();
  await ctx.db.exec(`CREATE TABLE test_records (batch text NOT NULL, n int NOT NULL, job_id bigint, PRIMARY KEY (batch, n))`);
  return ctx;
}
const records = async (ctx: Ctx, batch: string) => (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM test_records WHERE batch = $1`, [batch])).rows[0]!.n;
const job = async (ctx: Ctx, id: number) => (await ctx.db.query<any>(`SELECT * FROM intel_jobs WHERE id = $1`, [id])).rows[0];
const due = (ctx: Ctx) => ctx.db.query(`UPDATE intel_jobs SET run_after = now() WHERE status = 'queued'`);

describe('job queue (M4.1)', () => {
  it('one key, one job; repeated runs never duplicate records', async () => {
    const ctx = await ctxWithTable();
    const a = await WRITE.enqueue(ctx.db, { batch: 'b1', count: 5 });
    const b = await WRITE.enqueue(ctx.db, { batch: 'b1', count: 5 });
    expect(a.created).toBe(true);
    expect(b).toMatchObject({ id: a.id, created: false, status: 'queued' });
    expect((await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_jobs WHERE type = 'test_write_records'`)).rows[0]!.n).toBe(1);
    const r = await runRegisteredQueue(ctx.db, {}, { types: ['test_write_records'] });
    expect(r).toMatchObject({ jobs: 1, done: { test_write_records: 1 } });
    expect(await records(ctx, 'b1')).toBe(5);
    // Enqueued again after it succeeded: still the same job; nothing runs, nothing is written.
    expect(await WRITE.enqueue(ctx.db, { batch: 'b1', count: 5 })).toMatchObject({ id: a.id, created: false, status: 'succeeded' });
    expect((await runRegisteredQueue(ctx.db, {}, { types: ['test_write_records'] })).jobs).toBe(0);
    // The same work under a new key (a person asked for it again): the records are not duplicated.
    const c = await WRITE.enqueue(ctx.db, { batch: 'b1', count: 5 }, { idempotencyKey: 'test-write:b1:again' });
    expect(c.created).toBe(true);
    await runRegisteredQueue(ctx.db, {}, { types: ['test_write_records'] });
    expect(await records(ctx, 'b1')).toBe(5);
    expect((await job(ctx, c.id!)).stats).toMatchObject({ processed: 5, created: 0 });
    // A failure half-way through, then the retry: every record exactly once.
    plan.set('b2', { failAfter: 2 });
    const d = await WRITE.enqueue(ctx.db, { batch: 'b2', count: 4 });
    await runRegisteredQueue(ctx.db, {}, { types: ['test_write_records'] });
    expect(await job(ctx, d.id!)).toMatchObject({ status: 'queued', attempts: 1, last_error_class: 'network' });
    expect(await records(ctx, 'b2')).toBe(2);
    await due(ctx);
    await runRegisteredQueue(ctx.db, {}, { types: ['test_write_records'] });
    expect(await job(ctx, d.id!)).toMatchObject({ status: 'succeeded', attempts: 2, error: null });
    expect(await records(ctx, 'b2')).toBe(4);
  });

  it('dead letter after the last attempt keeps the last error; manual retry and discard', async () => {
    const ctx = await ctxWithTable();
    const { id } = await FAIL.enqueue(ctx.db, { k: 'x' });
    await runRegisteredQueue(ctx.db, {}, { types: ['test_always_fails'] });
    expect(await job(ctx, id!)).toMatchObject({ status: 'queued', attempts: 1, dead_at: null });
    await due(ctx);
    await runRegisteredQueue(ctx.db, {}, { types: ['test_always_fails'] });
    const dead = await job(ctx, id!);
    expect(dead).toMatchObject({ status: 'failed', attempts: 2, error: 'HTTP 503 from the source', last_error_class: 'http_5xx' });
    expect(dead.dead_at).not.toBeNull();
    expect((await ctx.db.query(`SELECT id FROM dead_letter WHERE id = $1`, [id])).rows.length).toBe(1);
    // Enqueueing the same key while it is dead returns the dead job (a person decides, not a scheduler).
    expect(await FAIL.enqueue(ctx.db, { k: 'x' })).toMatchObject({ id, created: false, status: 'failed' });
    // Manual retry: fresh attempts; the last error is kept until the job succeeds.
    expect(await retryDead(ctx.db, { id: id! }, 'Admin')).toEqual([id]);
    expect(await job(ctx, id!)).toMatchObject({ status: 'queued', attempts: 0, dead_at: null, error: 'HTTP 503 from the source' });
    // A permanent error is not retried.
    const p = await FAIL.enqueue(ctx.db, { k: 'perm', permanent: true });
    await runRegisteredQueue(ctx.db, {}, { types: ['test_always_fails'] });
    expect(await job(ctx, p.id!)).toMatchObject({ status: 'failed', attempts: 1, last_error_class: 'http_4xx' });
    // Discard with a note: out of the dead letter, still in the history, the key is free again.
    expect(await discardDead(ctx.db, p.id!, 'Admin', 'source page removed for good')).toBe(true);
    expect((await ctx.db.query(`SELECT id FROM dead_letter WHERE id = $1`, [p.id])).rows.length).toBe(0);
    expect(await job(ctx, p.id!)).toMatchObject({ discarded_by: 'Admin', discard_note: 'source page removed for good' });
    expect((await FAIL.enqueue(ctx.db, { k: 'perm', permanent: true })).created).toBe(true);
    const logs = (await ctx.db.query<{ message: string }>(`SELECT message FROM intel_job_logs WHERE job_id = $1 ORDER BY id`, [p.id])).rows.map((r) => r.message);
    expect(logs.some((m) => /permanent error/.test(m))).toBe(true);
    expect(logs.at(-1)).toMatch(/Discarded by Admin/);
  });

  it('a bad payload or an unknown type goes straight to the dead letter; unregistered types cannot be enqueued', async () => {
    const ctx = await ctxWithTable();
    await expect(enqueueJob(ctx.db, { type: 'no_such_type' })).rejects.toThrow(/unknown job type/);
    await WRITE.enqueue(ctx.db, { batch: 'ok', count: 1 });   // registers the type
    const { id } = await enqueueJob(ctx.db, { type: 'test_write_records', payload: { batch: 'bad' } });
    await runRegisteredQueue(ctx.db, {}, { types: ['test_write_records'] });
    expect(await job(ctx, id!)).toMatchObject({ status: 'failed', attempts: 1, last_error_class: 'validation' });
  });

  it('restart safety: a crashed worker\'s job is reclaimed after its lease, without duplicates; the old worker can no longer finish it', async () => {
    const ctx = await ctxWithTable();
    const { id } = await WRITE.enqueue(ctx.db, { batch: 'crash', count: 3 });
    const first = (await claimNext(ctx.db, ['test_write_records']))!;
    expect(first.id).toBe(id);
    // The worker wrote one record, then died (no finish, no heartbeat).
    await ctx.db.query(`INSERT INTO test_records (batch, n, job_id) VALUES ('crash', 1, $1)`, [id]);
    expect(await claimNext(ctx.db, ['test_write_records'])).toBeNull();   // the lease still holds
    await ctx.db.query(`UPDATE intel_jobs SET locked_until = now() - interval '1 second' WHERE id = $1`, [id]);
    const second = (await claimNext(ctx.db, ['test_write_records']))!;
    expect(second).toMatchObject({ id, attempts: 2 });
    expect(second.claim_token).not.toBe(first.claim_token);
    // The first worker comes back to life: its token is stale, so it changes nothing.
    expect(await finishJob(ctx.db, first, { stale: true })).toBe(false);
    expect(await failJob(ctx.db, first, new Error('late'))).toBeNull();
    expect((await job(ctx, id!)).status).toBe('running');
    expect((await runClaimed(ctx.db, {}, second)).ok).toBe(true);
    expect(await records(ctx, 'crash')).toBe(3);
    expect(await job(ctx, id!)).toMatchObject({ status: 'succeeded', attempts: 2 });
    // A job that kills the worker on its last attempt ends in the dead letter, not in an endless loop.
    const z2 = await WRITE.enqueue(ctx.db, { batch: 'crash-always', count: 1 }, { maxAttempts: 1 });
    await claimNext(ctx.db, ['test_write_records']);
    await ctx.db.query(`UPDATE intel_jobs SET locked_until = now() - interval '1 second' WHERE id = $1`, [z2.id]);
    expect(await reclaimExpired(ctx.db)).toBe(1);
    expect(await job(ctx, z2.id!)).toMatchObject({ status: 'failed', last_error_class: 'worker_lost' });
  });

  it('a long job keeps its lease alive with a heartbeat', async () => {
    const ctx = await ctxWithTable();
    await WRITE.enqueue(ctx.db, { batch: 'hb', count: 1 }, { leaseMinutes: 1 });
    const j = (await claimNext(ctx.db, ['test_write_records']))!;
    const before = (await job(ctx, j.id)).locked_until as Date;
    await ctx.db.query(`UPDATE intel_jobs SET locked_until = now() + interval '5 seconds' WHERE id = $1`, [j.id]);   // nearly run out
    const hb = leaseHeartbeat(ctx.db, j, { everyMs: 40 });
    await sleep(200);
    await hb.stop();
    const after = await job(ctx, j.id);
    expect(new Date(after.locked_until).getTime()).toBeGreaterThan(Date.now() + 30_000);
    expect(new Date(after.locked_until).getTime()).toBeGreaterThanOrEqual(new Date(before).getTime() - 1000);
    expect(after.heartbeat_at).not.toBeNull();
    // After the lease is lost the heartbeat no longer extends it.
    await ctx.db.query(`UPDATE intel_jobs SET claim_token = gen_random_uuid(), locked_until = now() WHERE id = $1`, [j.id]);
    const hb2 = leaseHeartbeat(ctx.db, j, { everyMs: 30 });
    await sleep(120);
    await hb2.stop();
    expect(new Date((await job(ctx, j.id)).locked_until).getTime()).toBeLessThan(Date.now() + 1000);
  });

  it('per-source concurrency: a busy host waits, other hosts go on; one failing source never stops the others', async () => {
    const ctx = await ctxWithTable();
    const a1 = await WRITE.enqueue(ctx.db, { batch: 'a1', count: 1, host: 'a.example' }, { priority: 1 });
    const a2 = await WRITE.enqueue(ctx.db, { batch: 'a2', count: 1, host: 'a.example' }, { priority: 1 });
    const b1 = await WRITE.enqueue(ctx.db, { batch: 'b1', count: 1, host: 'b.example' }, { priority: 5 });
    const x = await claimNext(ctx.db, ['test_write_records']);
    const y = await claimNext(ctx.db, ['test_write_records']);
    expect([x?.id, y?.id]).toEqual([a1.id, b1.id]);   // a2 has higher priority than b1 but its host is busy
    expect(await claimNext(ctx.db, ['test_write_records'])).toBeNull();
    await setConcurrency(ctx.db, 'host:a.example', 2, 'Admin');
    expect((await claimNext(ctx.db, ['test_write_records']))?.id).toBe(a2.id);
    // Failing source: its jobs fail (and retry later); the other source's job is done in the same pass.
    const ctx2 = await ctxWithTable();
    plan.set('down', { failAfter: 1, failTimes: 99 });
    const down = await WRITE.enqueue(ctx2.db, { batch: 'down', count: 1, host: 'down.example' }, { priority: 1 });
    const up = await WRITE.enqueue(ctx2.db, { batch: 'up', count: 2, host: 'up.example' }, { priority: 9 });
    const r = await runRegisteredQueue(ctx2.db, {}, { types: ['test_write_records'] });
    expect(r).toMatchObject({ jobs: 2, done: { test_write_records: 1 }, failed: { test_write_records: 1 } });
    expect((await job(ctx2, down.id!)).status).toBe('queued');
    expect((await job(ctx2, up.id!)).status).toBe('succeeded');
    expect(await records(ctx2, 'up')).toBe(2);
  });

  it('a paused job type waits; the legacy Hub queue gets the dead letter and the shared claim', async () => {
    const ctx = await ctxWithTable();
    const { id } = await WRITE.enqueue(ctx.db, { batch: 'p', count: 1 });
    await setTypeEnabled(ctx.db, 'test_write_records', false, 'Admin');
    expect(await claimNext(ctx.db, ['test_write_records'])).toBeNull();
    await setTypeEnabled(ctx.db, 'test_write_records', true, 'Admin');
    expect((await claimNext(ctx.db, ['test_write_records']))?.id).toBe(id);
    // Legacy: the Hub runner never claims registered types, and its last failure lands in the dead letter.
    const lid = await legacyEnqueue(ctx.db, { type: 'coverage' });
    expect(lid).not.toBeNull();
    await ctx.db.query(`UPDATE intel_jobs SET max_attempts = 1 WHERE id = $1`, [lid]);
    await WRITE.enqueue(ctx.db, { batch: 'p2', count: 1 });
    const lj = (await legacyClaim(ctx.db))!;
    expect(lj).toMatchObject({ id: lid, type: 'coverage' });
    expect(await legacyClaim(ctx.db)).toBeNull();
    await legacyFail(ctx.db, lj, 'HTTP 500 upstream');
    expect(await job(ctx, lid!)).toMatchObject({ status: 'failed', last_error_class: 'http_5xx' });
    expect((await job(ctx, lid!)).dead_at).not.toBeNull();
  });

  it('classifies errors for the dead letter', () => {
    expect(classifyError(new Error('getaddrinfo ENOTFOUND x.example'))).toBe('network');
    expect(classifyError(new Error('HTTP 404'))).toBe('http_4xx');
    expect(classifyError(new Error('blocked by robots.txt'))).toBe('robots');
    expect(classifyError(Object.assign(new Error('Daily AI limit reached'), { name: 'BudgetExceeded' }))).toBe('budget');
    expect(classifyError(new Error('Unexpected token < in JSON'))).toBe('parse');
    expect(classifyError(new Error('undefined is not a function'))).toBe('bug');
  });
});
