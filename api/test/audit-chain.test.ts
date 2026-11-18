// M1.13 — the tamper-evident activity log: hash chain, append-only triggers, back-fill order, verification that finds
// the first broken link, daily anchoring to the archive storage, and the admin chain-status endpoints.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { audit } from '../src/admin/auth.js';
import { verifyChain, anchorChain, readAnchors, GENESIS } from '../src/modules/audit/chain.js';
import { runJob } from '../src/worker.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const sha = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const rows = async (ctx: Ctx) => (await ctx.db.query<any>('SELECT id::int, seq::int, prev_hash, entry_hash, actor_name, action, target FROM admin_audit ORDER BY seq')).rows;
/** Database-owner maintenance (what a superuser could do): switch the triggers off around `fn`. */
async function asOwner(ctx: Ctx, fn: () => Promise<unknown>) {
  await ctx.db.exec('ALTER TABLE admin_audit DISABLE TRIGGER USER');
  try { await fn(); } finally { await ctx.db.exec('ALTER TABLE admin_audit ENABLE TRIGGER USER'); }
}
async function some(ctx: Ctx, n: number) {
  for (let i = 1; i <= n; i++) await audit(ctx, { id: crypto.randomUUID(), name: `Actor ${i}` }, `action ${i}`, `target ${i}`, { i, nested: { b: [1, 2.5, 'x'], a: null } });
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'aip-anchor-'));

describe('M1.13 hash chain', () => {
  it('chains every entry, whoever writes it, with a gapless sequence', async () => {
    const ctx = await setup();
    await some(ctx, 5);
    // A raw insert (as the command-line tools do) that even tries to set its own chain values is chained too.
    await ctx.db.query(`INSERT INTO admin_audit (actor_name, action, seq, prev_hash, entry_hash) VALUES ('command line', 'raw', 999, 'x', 'y')`);
    const r = await rows(ctx);
    expect(r.map((x) => x.seq)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(r[0].prev_hash).toBe(GENESIS);
    for (let i = 1; i < r.length; i++) expect(r[i].prev_hash).toBe(r[i - 1].entry_hash);
    expect(r[5].entry_hash).not.toBe('y');
    // entry_hash = sha256(prev | canonical JSON); the canonical text comes from the database (jsonb, UTC time).
    const canon = (await ctx.db.query<{ t: string }>(`SELECT aip_audit_canonical(seq, actor_id, actor_name, action, target, detail, at) AS t FROM admin_audit WHERE seq = 2`)).rows[0]!.t;
    expect(JSON.parse(canon)).toMatchObject({ v: 1, seq: 2, action: 'action 2', object: 'target 2', actor: { name: 'Actor 2' }, details: { i: 2 } });
    expect(JSON.parse(canon).time).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/);
    expect(r[1].entry_hash).toBe(sha(`${r[0].entry_hash}|${canon}`));
    const head = (await ctx.db.query<any>('SELECT seq::int, hash FROM audit_chain_head')).rows[0];
    expect(head).toEqual({ seq: 6, hash: r[5].entry_hash });
    const v = await verifyChain(ctx.db);
    expect(v).toMatchObject({ ok: true, count: 6, firstBreak: null, head: { seq: 6 } });
  });

  it('stays gapless under concurrent writers', async () => {
    const ctx = await setup();
    await Promise.all(Array.from({ length: 25 }, (_, i) => audit(ctx, null, `parallel ${i}`)));
    expect((await rows(ctx)).map((x) => x.seq)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect((await verifyChain(ctx.db)).ok).toBe(true);
  });

  it('refuses UPDATE, DELETE and TRUNCATE of entries (and deleting the head)', async () => {
    const ctx = await setup();
    await some(ctx, 3);
    await expect(ctx.db.query(`UPDATE admin_audit SET action = 'nothing happened' WHERE seq = 2`)).rejects.toThrow(/append-only/);
    await expect(ctx.db.query(`DELETE FROM admin_audit WHERE seq = 3`)).rejects.toThrow(/append-only/);
    await expect(ctx.db.exec(`TRUNCATE admin_audit`)).rejects.toThrow(/append-only/);
    await expect(ctx.db.query(`DELETE FROM audit_chain_head`)).rejects.toThrow(/append-only/);
    expect((await rows(ctx)).map((x) => x.action)).toEqual(['action 1', 'action 2', 'action 3']);
    // Deleting a staff account no longer rewrites its entries (the old foreign key set actor_id to NULL: an UPDATE).
    const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash) VALUES ('gone@x.org','Gone','editor','x') RETURNING id`)).rows[0]!.id;
    await audit(ctx, { id, name: 'Gone' }, 'did something');
    await ctx.db.query('DELETE FROM staff_users WHERE id = $1', [id]);
    expect((await ctx.db.query<any>(`SELECT actor_id FROM admin_audit WHERE action = 'did something'`)).rows[0].actor_id).toBe(id);
    expect((await verifyChain(ctx.db)).ok).toBe(true);
  });

  it('has no edit or delete path in the admin panel, for admins or anyone', async () => {
    const ctx = await setup();
    const boss = await staffCaller(ctx, 'admin');
    await some(ctx, 2);
    const routes = (ctx.app as unknown as { routes: { method: string; path: string }[] }).routes.filter((r) => /^\/admin\/api\/activity/.test(r.path));
    expect(routes.filter((r) => r.method !== 'GET' && r.method !== 'ALL').map((r) => r.path)).toEqual(['/admin/api/activity/chain/verify']);
    for (const m of ['PUT', 'PATCH', 'DELETE']) expect([404, 405]).toContain((await boss(m, '/activity')).status);
    expect((await rows(ctx)).length).toBeGreaterThanOrEqual(2);
  });

  it('verification reports the first broken link: an altered entry, a broken link, a gap, an unchained entry, a cut-off end', async () => {
    const ctx = await setup();
    await some(ctx, 8);
    // 1. Someone with owner rights edits entry 4 in place.
    await asOwner(ctx, () => ctx.db.query(`UPDATE admin_audit SET action = 'an innocent action' WHERE seq = 4`));
    let v = await verifyChain(ctx.db);
    expect(v.ok).toBe(false);
    expect(v.firstBreak).toMatchObject({ seq: 4, reason: 'entry_altered' });
    // 2. ... and recomputes that entry's hash: the next entry no longer links to it.
    await asOwner(ctx, () => ctx.db.query(`UPDATE admin_audit SET entry_hash = aip_audit_hash(prev_hash, aip_audit_canonical(seq, actor_id, actor_name, action, target, detail, at)) WHERE seq = 4`));
    v = await verifyChain(ctx.db);
    expect(v.firstBreak).toMatchObject({ seq: 5, reason: 'link_broken' });
  });

  it('detects a removed entry (gap), entries outside the chain and a removed tail (head mismatch)', async () => {
    const ctx = await setup();
    await some(ctx, 6);
    await asOwner(ctx, () => ctx.db.query(`DELETE FROM admin_audit WHERE seq = 3`));
    expect((await verifyChain(ctx.db)).firstBreak).toMatchObject({ seq: 4, reason: 'gap' });

    const b = await setup();
    await some(b, 4);
    await asOwner(b, () => b.db.query(`DELETE FROM admin_audit WHERE seq = 4`));
    expect((await verifyChain(b.db)).firstBreak).toMatchObject({ reason: 'head_mismatch' });

    const c = await setup();
    await some(c, 2);
    await asOwner(c, () => c.db.query(`INSERT INTO admin_audit (actor_name, action) VALUES ('someone', 'slipped in')`));
    expect((await verifyChain(c.db)).firstBreak).toMatchObject({ reason: 'unchained', seq: null });
  });

  it('a rewrite of the whole chain passes the database check but not the anchors', async () => {
    const ctx = await setup();
    const root = tmp();
    await some(ctx, 5);
    const first = await anchorChain(ctx.db, root, new Date('2026-11-18T01:50:00Z'));
    expect(first.report.ok).toBe(true);
    expect(first.anchor).toMatchObject({ seq: 5, count: 5, verified: true });
    expect(first.file).toBe('audit-anchors/2026-11-18.json');
    expect(JSON.parse(fs.readFileSync(path.join(root, first.file), 'utf8'))).toMatchObject({ seq: 5, hash: first.anchor.hash });
    await some(ctx, 2);
    // A superuser rewrites entry 2 and recomputes every later hash and the head: internally consistent again.
    await asOwner(ctx, async () => {
      await ctx.db.query(`UPDATE admin_audit SET action = 'rewritten' WHERE seq = 2`);
      await ctx.db.query(`UPDATE admin_audit SET seq = NULL, prev_hash = NULL, entry_hash = NULL WHERE seq >= 2`);
      await ctx.db.query(`UPDATE audit_chain_head SET seq = 1, hash = (SELECT entry_hash FROM admin_audit WHERE seq = 1)`);
      await ctx.db.query('SELECT aip_audit_backfill()');
    });
    expect((await verifyChain(ctx.db)).ok).toBe(true);   // the database alone cannot tell
    const v = await verifyChain(ctx.db, { anchors: readAnchors(root) });
    expect(v.firstBreak).toMatchObject({ seq: 5, reason: 'anchor_mismatch' });
    // The next anchoring run fails loudly and records the break in its anchor.
    const second = await anchorChain(ctx.db, root, new Date('2026-11-19T01:50:00Z'));
    expect(second.report.ok).toBe(false);
    expect(readAnchors(root)).toHaveLength(2);
    expect(readAnchors(root)[1]).toMatchObject({ verified: false });
  });
});

describe('M1.13 back-fill', () => {
  it('chains existing entries in insertion order (id), not by their time stamps, after the current head', async () => {
    const ctx = await setup();
    await some(ctx, 2);
    // Entries written while the chain did not exist yet (as before migration 045), with times out of order.
    await asOwner(ctx, async () => {
      for (const [a, at] of [['old c', '2026-01-03T00:00:00Z'], ['old a', '2026-01-01T00:00:00Z'], ['old b', '2026-01-02T00:00:00Z']] as const)
        await ctx.db.query(`INSERT INTO admin_audit (actor_name, action, at) VALUES ('legacy', $1, $2)`, [a, at]);
      expect((await ctx.db.query<{ n: number }>('SELECT aip_audit_backfill()::int AS n')).rows[0]!.n).toBe(3);
    });
    const r = await rows(ctx);
    expect(r.map((x) => [x.seq, x.action])).toEqual([[1, 'action 1'], [2, 'action 2'], [3, 'old c'], [4, 'old a'], [5, 'old b']]);
    expect(r.map((x) => x.id)).toEqual([...r.map((x) => x.id)].sort((a, b) => a - b));
    expect((await verifyChain(ctx.db)).ok).toBe(true);
    await audit(ctx, null, 'after the back-fill');
    expect((await rows(ctx)).at(-1)).toMatchObject({ seq: 6, prev_hash: r[4].entry_hash });
    expect((await verifyChain(ctx.db)).ok).toBe(true);
    // Running it again changes nothing.
    await asOwner(ctx, async () => { expect((await ctx.db.query<{ n: number }>('SELECT aip_audit_backfill()::int AS n')).rows[0]!.n).toBe(0); });
  });

  it('the migration back-filled the rows that existed before it (fresh database: an empty, valid chain)', async () => {
    const ctx = await setup();
    expect((await ctx.db.query<any>('SELECT seq::int, hash FROM audit_chain_head')).rows[0]).toEqual({ seq: 0, hash: GENESIS });
    expect((await verifyChain(ctx.db))).toMatchObject({ ok: true, count: 0 });
  });
});

describe('M1.13 anchoring job and admin endpoints', () => {
  it('the daily job anchors to the archive storage, and fails when the chain is broken', async () => {
    const root = tmp();
    process.env.HUB_STORAGE_DIR_BEFORE = process.env.HUB_STORAGE_DIR ?? '';
    const prev = process.env.HUB_STORAGE_DIR;
    process.env.HUB_STORAGE_DIR = root;
    try {
      const ctx = await setup();
      await some(ctx, 3);
      const ok = await runJob({ db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {} }, 'audit-anchor') as any;
      expect(ok).toMatchObject({ ok: true, stats: { entries: 3, seq: 3 } });
      expect(readAnchors(root).at(-1)).toMatchObject({ seq: 3, verified: true });
      await asOwner(ctx, () => ctx.db.query(`UPDATE admin_audit SET target = 'changed' WHERE seq = 1`));
      await ctx.db.query(`UPDATE job_locks SET locked_until = now() - interval '1 minute'`);
      const bad = await runJob({ db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {} }, 'audit-anchor') as any;
      expect(bad.ok).toBe(false);
      expect(bad.error).toMatch(/chain broken at entry 1 \(entry_altered\)/);
      expect((await ctx.db.query<any>(`SELECT ok FROM job_runs WHERE job = 'audit-anchor' ORDER BY id`)).rows.map((x) => x.ok)).toEqual([true, false]);
    } finally { if (prev === undefined) delete process.env.HUB_STORAGE_DIR; else process.env.HUB_STORAGE_DIR = prev; delete process.env.HUB_STORAGE_DIR_BEFORE; }
  });

  it('admins see the chain status and verify it on demand; only super admins anchor by hand', async () => {
    const ctx = await setup();
    const boss = await staffCaller(ctx, 'admin', 'Ada Admin');
    const owner = await staffCaller(ctx, 'super_admin' as any, 'Owner');
    const ed = await staffCaller(ctx, 'editor');
    await some(ctx, 4);
    expect((await ed('GET', '/activity/chain')).status).toBe(403);
    expect((await ed('POST', '/activity/chain/verify')).status).toBe(403);
    const before = await (await boss('GET', '/activity/chain')).json() as any;
    expect(before).toMatchObject({ count: 4, head: { seq: 4 }, lastVerification: null });
    const v = await (await boss('POST', '/activity/chain/verify')).json() as any;
    expect(v).toMatchObject({ ok: true, count: 4, firstBreak: null });
    const after = await (await boss('GET', '/activity/chain')).json() as any;
    expect(after).toMatchObject({ count: 5, lastVerification: { ok: true, count: 4, by: 'Ada Admin' } });
    expect(((await (await boss('GET', '/activity')).json()) as any).items[0]).toMatchObject({ seq: 5, action: 'verified the activity log chain (intact)' });
    // Tampering shows up with the first broken link, in words.
    await asOwner(ctx, () => ctx.db.query(`UPDATE admin_audit SET actor_name = 'Somebody else' WHERE seq = 2`));
    const broken = await (await boss('POST', '/activity/chain/verify')).json() as any;
    expect(broken.ok).toBe(false);
    expect(broken.firstBreak).toMatchObject({ seq: 2, reason: 'entry_altered' });
    expect(broken.firstBreak.text).toMatch(/content was changed/);
    // Anchoring by hand: super admins only.
    expect((await boss('POST', '/security/anchor')).status).toBe(403);
    const root = process.env.HUB_STORAGE_DIR!;
    const a = await owner('POST', '/security/anchor');
    expect(a.status).toBe(200);
    expect((await a.json() as any).anchor).toMatchObject({ verified: false });
    expect(readAnchors(root).length).toBeGreaterThan(0);
  });
});
