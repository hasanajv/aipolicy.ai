import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { importEdition } from '../src/news/import-edition.js';

describe('edition import', () => {
  it('loads the 15 November edition as drafts, publishes nothing', async () => {
    const ctx = await setup();
    expect(await importEdition(ctx.db, new URL('../editions/2026-11-15.json', import.meta.url).pathname)).toBe(14);
    const by = Object.fromEntries((await ctx.db.query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM news_stories GROUP BY status`)).rows.map((r) => [r.status, r.n]));
    expect(by).toEqual({ awaiting_verification: 10, rejected: 4 });
    expect(((await (await ctx.call('GET', '/v1/news')).json()) as { items: unknown[] }).items).toHaveLength(0);
  });
});
