// Readers & API → Reader accounts (finishing package item 6, 24 Nov 2026): GET /admin/api/readers — counts only, from
// seeded rows; never an address, a number or a reader id in the answer; area `audience` (editors and administrators).
import { describe, it, expect, beforeAll } from 'vitest';
import { setup, staffCaller } from './helpers.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
let ctx: Ctx;
let ids: string[] = [];

beforeAll(async () => {
  ctx = await setup();
  const ins = async (sql: string, p: unknown[] = []) => (await ctx.db.query<{ id: string }>(sql, p)).rows;
  ids = [
    (await ins(`INSERT INTO reader_users (email_hash, email_enc, last_login_at) VALUES ('h1', '\\x01', now()) RETURNING id`))[0]!.id,
    (await ins(`INSERT INTO reader_users (phone_hash, phone_enc, created_at, last_login_at, alert_frequency) VALUES ('p2', '\\x02', now() - interval '60 days', now() - interval '45 days', 'off') RETURNING id`))[0]!.id,
    (await ins(`INSERT INTO reader_users (email_hash, email_enc, phone_hash, phone_enc, alert_frequency) VALUES ('h3', '\\x03', 'p3', '\\x03', 'daily') RETURNING id`))[0]!.id,
    (await ins(`INSERT INTO reader_users (email_hash, email_enc, deleted_at) VALUES ('h4', '\\x04', now()) RETURNING id`))[0]!.id,
  ];
  await ctx.db.query(`INSERT INTO reader_sessions (token_hash, user_id) VALUES ('t1', $1)`, [ids[0]]);
  await ctx.db.query(`INSERT INTO reader_follows (user_id, kind, ref) VALUES ($1,'country','EU'), ($2,'country','EU'), ($1,'topic','enforcement')`, [ids[0], ids[2]]);
  await ctx.db.query(`INSERT INTO reader_saved (user_id, kind, ref, title, path) VALUES ($1,'record','r1','A record','/x')`, [ids[0]]);
  await ctx.db.query(`INSERT INTO reader_downloads (user_id, database, format) VALUES ($1,'intel','csv'), ($1,'intel','csv'), ($2,'enforcement','r')`, [ids[0], ids[2]]);
  await ctx.db.query(`INSERT INTO reader_downloads (user_id, database, format, downloaded_at) VALUES ($1,'incidents','json', now() - interval '40 days')`, [ids[0]]);
  await ctx.db.query(`INSERT INTO reader_alert_log (user_id, items) VALUES ($1, 3)`, [ids[0]]);
});

describe('reader accounts (admin, counts only)', () => {
  it('counts accounts, sign-in methods, follows, saved items and 30-day downloads from the stored rows', async () => {
    const editor = await staffCaller(ctx, 'editor');
    const res = await editor('GET', '/readers');
    expect(res.status).toBe(200);
    const d = await res.json() as any;
    expect(d.accounts).toMatchObject({ open: 3, closed: 1, with_email: 2, with_phone: 2, with_both: 1, new_30d: 2, signed_in_30d: 1, signed_in_now: 1 });
    expect(d.weeks).toHaveLength(12);
    expect(d.weeks.reduce((t: number, w: any) => t + w.n, 0)).toBe(4);   // every account opened in the 12 weeks, closed ones included
    expect(d.follows.countries).toEqual([{ k: 'EU', n: 2 }]);
    expect(d.follows.topics).toEqual([{ k: 'enforcement', n: 1 }]);
    expect(d.follows.readers).toBe(2);
    expect(d.saved).toEqual([{ k: 'record', n: 1 }]);
    expect(d.downloads).toMatchObject({ total: 3, readers: 2 });
    expect(d.downloads.rows).toEqual([{ database: 'intel', format: 'csv', n: 2, readers: 1 }, { database: 'enforcement', format: 'r', n: 1, readers: 1 }]);
    expect(d.updates.sent_30d).toBe(1);
    expect(Object.fromEntries(d.updates.frequency.map((f: any) => [f.k, f.n]))).toEqual({ weekly: 1, off: 1, daily: 1 });
    // Nothing that identifies a reader: no hashes, no encrypted values, no account ids.
    const text = JSON.stringify(d);
    for (const v of ['h1', 'p2', 'h3', '\\x01', ...ids]) expect(text).not.toContain(v);
  });

  it('is limited to the audience area: analysts and advisors are refused, administrators allowed; read-only', async () => {
    expect((await (await staffCaller(ctx, 'analyst'))('GET', '/readers')).status).toBe(403);
    expect((await (await staffCaller(ctx, 'advisor'))('GET', '/readers')).status).toBe(403);
    const admin = await staffCaller(ctx, 'admin');
    expect((await admin('GET', '/readers')).status).toBe(200);
    expect((await admin('POST', '/readers', {})).status).toBe(404);
  });
});
