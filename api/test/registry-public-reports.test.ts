// Bias Registry: the public statistics count REVIEWED reports only (owner decision of 1 Dec 2026 with D6; migration 371;
// docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §4). Both engines.
//   * ONE definition, the view registry_public_reports: consented, not declined or merged, a coding SAVED BY A REVIEWER
//     (report_coding.coded_at), and not coded "Not credible";
//   * a report nobody coded is not counted; a report a reviewer coded "Unverified" is; "Not credible" is not; a row the
//     duplicate route wrote (no coding) is not; declined and merged reports are not;
//   * the four readers (the statistics, the Registry pulse, the dataset catalogue, the coverage page) read the view and
//     give the same number;
//   * coded_at / coded_by are set by the coding route only, once, and were backfilled from the event log.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller, validReport } from './helpers.js';
import { registryStats } from '../src/routes/registry.js';
import { computePulse } from '../src/registry/pulse.js';
import { liveFacts } from '../src/modules/publishing/datasets.js';
import { biasRegistryCounts } from '../src/modules/coverage/public.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const CODING = { aiRole: 'unknown', frameworks: [], tags: [], summary: '' };

/** The number each of the four public readers counts. */
async function fourReaders(ctx: Ctx) {
  const o = { registryPublicMin: ctx.cfg.registryPublicMin, registryCellMin: ctx.cfg.registryCellMin };
  const stats = await registryStats(ctx.db, ctx.cfg, { preview: true }) as any;
  const pulse = await computePulse(ctx.db, ctx.cfg) as any;
  const catalogue = await liveFacts(ctx.db, { id: 'bias-registry', status: 'live' }, o) as any;
  const coverage = await biasRegistryCounts(ctx.db, o);
  const view = (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM registry_public_reports`)).rows[0]!.n;
  return { view, statistics: stats.total as number, pulse: (pulse.live ? pulse.total : 0) as number, catalogue: (catalogue.counts.reports_in_public_statistics ?? 0) as number, coverage: coverage.total };
}
const same = (n: number) => ({ view: n, statistics: n, pulse: n, catalogue: n, coverage: n });

describe('Bias Registry: reviewed reports only (migration 371)', () => {
  it('counts a report only after a reviewer coded it, "Unverified" included and "Not credible" not; the four readers agree', async () => {
    const ctx = await setup({ TRUST_PROXY: '1', REGISTRY_PUBLIC_MIN: '1', REGISTRY_CELL_MIN: '1' });
    for (let i = 1; i <= 7; i++) expect((await ctx.call('POST', '/v2/reports', validReport(), { 'x-forwarded-for': `10.9.0.${i}` })).status).toBeLessThan(300);
    await ctx.db.query(`UPDATE reports SET consent_publish = true`);
    const admin = await staffCaller(ctx, 'admin');
    const [a, b, c, d, e, f, g] = (await (await admin('GET', '/reports?view=all&sort=oldest')).json() as any).items as { id: string; ref: string }[];

    // received, consented, nobody has coded anything: nothing is counted, nothing is public
    expect(await fourReaders(ctx)).toEqual(same(0));
    expect(await (await ctx.app.request('/v1/registry/stats')).json()).toEqual(expect.objectContaining({ live: false }));
    let preview = await (await admin('GET', '/reports/public-preview')).json() as any;
    expect(preview).toMatchObject({ inPublicStatistics: 0, receivedNotYetCoded: 7, reportsTotal: 7, reportsConsented: 7 });

    // a reviewer codes: "Unverified" saved by a reviewer counts (D6), every other code but "Not credible" counts
    expect((await admin('PUT', `/reports/${a!.id}/coding`, { ...CODING, verification: 'unverified' })).status).toBe(200);
    expect(await fourReaders(ctx)).toEqual(same(1));
    expect((await admin('PUT', `/reports/${b!.id}/coding`, { ...CODING, verification: 'plausible' })).status).toBe(200);
    expect((await admin('PUT', `/reports/${c!.id}/coding`, { ...CODING, verification: 'not_credible' })).status).toBe(200);
    expect(await fourReaders(ctx)).toEqual(same(2));
    // a duplicate: the route writes a coding row without a coding, and the report is merged — not counted either way
    expect((await admin('POST', `/reports/${d!.id}/duplicate`, { of: a!.ref })).status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT coded_at, coded_by, verification FROM report_coding WHERE report_id = $1`, [d!.id])).rows[0]).toEqual({ coded_at: null, coded_by: null, verification: 'unverified' });
    // a coding row that exists without a reviewer's coding does not count, even for a report that is still open
    await ctx.db.query(`INSERT INTO report_coding (report_id) VALUES ($1)`, [e!.id]);
    expect(await fourReaders(ctx)).toEqual(same(2));
    // coded, then declined: not counted; coded, without consent to an aggregated summary: not counted
    expect((await admin('PUT', `/reports/${f!.id}/coding`, { ...CODING, verification: 'verified' })).status).toBe(200);
    expect((await admin('PUT', `/reports/${g!.id}/coding`, { ...CODING, verification: 'corroborated' })).status).toBe(200);
    expect(await fourReaders(ctx)).toEqual(same(4));
    await ctx.db.query(`UPDATE reports SET status = 'rejected' WHERE id = $1`, [f!.id]);
    await ctx.db.query(`UPDATE reports SET consent_publish = false WHERE id = $1`, [g!.id]);
    expect(await fourReaders(ctx)).toEqual(same(2));
    // a reviewer changes "Not credible" to "Plausible": it counts from then on
    expect((await admin('PUT', `/reports/${c!.id}/coding`, { ...CODING, verification: 'plausible' })).status).toBe(200);
    expect(await fourReaders(ctx)).toEqual(same(3));

    // the public routes and the admin preview show the same three
    expect(await (await ctx.app.request('/v1/registry/stats')).json()).toEqual(expect.objectContaining({ live: true, total: 3 }));
    expect((await (await ctx.call('GET', '/v1/datasets/bias-registry')).json() as any).records).toEqual({ reports_in_public_statistics: 3 });
    preview = await (await admin('GET', '/reports/public-preview')).json() as any;
    expect(preview).toMatchObject({ total: 3, inPublicStatistics: 3, receivedNotYetCoded: 1 });   // e: open, consented, a row without a coding
  });

  it('records the first coding once (who and when); a later coding keeps them', async () => {
    const ctx = await setup({ TRUST_PROXY: '1' });
    await ctx.call('POST', '/v2/reports', validReport(), { 'x-forwarded-for': '10.9.1.1' });
    const first = await staffCaller(ctx, 'admin', 'First Reviewer'), second = await staffCaller(ctx, 'admin', 'Second Reviewer');
    const { id } = (await (await first('GET', '/reports?view=all')).json() as any).items[0];
    await first('PUT', `/reports/${id}/coding`, { ...CODING, verification: 'unverified' });
    const one = (await ctx.db.query<any>(`SELECT coded_at, coded_by, updated_by FROM report_coding WHERE report_id = $1`, [id])).rows[0];
    expect(one).toMatchObject({ coded_by: 'First Reviewer', updated_by: 'First Reviewer' });
    expect(one.coded_at).not.toBeNull();
    await second('PUT', `/reports/${id}/coding`, { ...CODING, verification: 'plausible' });
    const two = (await ctx.db.query<any>(`SELECT coded_at, coded_by, updated_by, verification FROM report_coding WHERE report_id = $1`, [id])).rows[0];
    expect(two).toMatchObject({ coded_by: 'First Reviewer', updated_by: 'Second Reviewer', verification: 'plausible' });
    expect(new Date(two.coded_at).getTime()).toBe(new Date(one.coded_at).getTime());
  });

  it('backfills coded_at / coded_by from the event log (the first "coded" event), and leaves a row without one uncounted', async () => {
    const ctx = await setup({ TRUST_PROXY: '1', REGISTRY_PUBLIC_MIN: '1', REGISTRY_CELL_MIN: '1' });
    for (let i = 1; i <= 3; i++) await ctx.call('POST', '/v2/reports', validReport(), { 'x-forwarded-for': `10.9.2.${i}` });
    await ctx.db.query(`UPDATE reports SET consent_publish = true`);
    const [a, b, c] = (await ctx.db.query<{ id: string }>(`SELECT id FROM reports ORDER BY id`)).rows.map((r) => r.id);
    // rows as they stood before the migration: a coding with its events, a coding row nobody saved (duplicate route), no row
    await ctx.db.query(`INSERT INTO report_coding (report_id, verification, updated_by) VALUES ($1,'plausible','Analyst B'), ($2,'unverified','Analyst A')`, [a, b]);
    await ctx.db.query(`INSERT INTO report_events (report_id, actor, action, rationale, occurred_at) VALUES
      ($1,'Analyst A','coded','verification: unverified → corroborated','2026-10-02T09:00:00Z'), ($1,'Analyst B','coded','verification: corroborated → plausible','2026-10-05T09:00:00Z'),
      ($2,'Analyst A','status','duplicate of another report','2026-10-03T09:00:00Z')`, [a, b]);
    expect((await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM registry_public_reports`)).rows[0]!.n).toBe(0);
    // the migration's own backfill statement
    const sql = fs.readFileSync(new URL('../migrations/371_registry_public_reports.sql', import.meta.url), 'utf8');
    const backfill = /UPDATE report_coding c SET coded_at[\s\S]*?;/.exec(sql)![0];
    await ctx.db.query(backfill);
    await ctx.db.query(backfill);   // idempotent
    const rows = (await ctx.db.query<any>(`SELECT report_id, coded_at, coded_by FROM report_coding ORDER BY coded_at NULLS LAST`)).rows;
    expect(rows.map((r) => [r.report_id, r.coded_at && new Date(r.coded_at).toISOString(), r.coded_by])).toEqual([[a, '2026-10-02T09:00:00.000Z', 'Analyst A'], [b, null, null]]);
    expect((await ctx.db.query<{ id: string }>(`SELECT id FROM registry_public_reports`)).rows.map((r) => r.id)).toEqual([a]);
    expect(c).toBeTruthy();
    // the table as it stood is kept in `archive`, not in `public`
    expect((await ctx.db.query<{ t: string | null }>(`SELECT to_regclass('archive.report_coding_backup_371')::text AS t`)).rows[0]!.t).toBe('archive.report_coding_backup_371');
    // no report row is ever removed by the rule: all three are still there
    expect((await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM reports`)).rows[0]!.n).toBe(3);
  });

  it('the rule is typed once: the four readers select from the view and none repeats the old clause', () => {
    for (const f of ['../src/routes/registry.ts', '../src/registry/pulse.ts', '../src/modules/publishing/datasets.ts', '../src/modules/coverage/public.ts']) {
      const text = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
      expect(text, f).toContain('registry_public_reports');
      expect(text, f).not.toMatch(/coalesce\(c\.verification, ''\) <> 'not_credible'/);
    }
    // the admin demo mirrors the rule (a saved coding, not "Not credible")
    const demo = fs.readFileSync(new URL('../../admin/src/demo-registry.js', import.meta.url), 'utf8');
    expect(demo).toMatch(/const inPublicStatistics = \(r\) => r\.consents\.publish && !\['rejected', 'merged'\]\.includes\(r\.status\) && !!r\.coding\.codedAt && verif\(r\) !== 'not_credible'/);
    expect(demo.match(/reports\.filter\(inPublicStatistics\)/g)?.length).toBe(2);
  });
});
