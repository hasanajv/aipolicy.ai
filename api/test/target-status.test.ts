// Technical backbone review of 1 Dec 2026, §8 "staleness", "source-broken-alert" and "frequency-not-hardwired"
// (migration 361 aip_target_status). Both engines.
//   * the public update label follows the schedule (auto_schedules), not ds_datasets.update_frequency;
//   * a target whose expected run is overdue is stale in /v1/datasets and raises target:stale in System health;
//   * a source failing twice in a row raises source:broken for its target;
//   * a target that never ran is "not started", not stale.
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { targetStatus } from '../src/modules/targets/status.js';
import { healthReport } from '../src/modules/health/report.js';

describe('target status', () => {
  it('derives the public label from the schedule and flags an overdue target as stale', async () => {
    const ctx = await setup();
    let st = new Map((await targetStatus(ctx.db)).map((t) => [t.target_id, t]));
    expect(st.get('enforcement')).toMatchObject({ frequency: 'monthly', public_frequency: 'monthly', stale: false, status: 'not_started' });
    expect(st.get('governance-implementation')!.public_frequency).toBe('monthly');   // methodology audit D1 (1 Dec 2026): the label follows the schedule; the catalogue says monthly too (migration 365). Reviewed exceptions remain (news, weekly).
    expect(st.get('law-provision-matrix')).toMatchObject({ kind: 'matrix', status: 'not_started' });

    // weekly by a setting, not a code change: the label follows
    await ctx.db.query(`INSERT INTO auto_schedules (target_type, target_id, frequency, updated_by) VALUES ('database','enforcement','weekly','test')`);
    // the last run covering everything finished 20 days ago: weekly + 10 days of grace → stale
    await ctx.db.query(`INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test', now() - interval '20 days', now() - interval '20 days', now() - interval '20 days', true)`);
    st = new Map((await targetStatus(ctx.db)).map((t) => [t.target_id, t]));
    expect(st.get('enforcement')).toMatchObject({ frequency: 'weekly', public_frequency: 'weekly', stale: true, status: 'stale' });
    expect(st.get('incident-map')).toMatchObject({ frequency: 'monthly', stale: false, status: 'ok' });

    const pub = await (await ctx.call('GET', '/v1/datasets/enforcement')).json() as any;
    expect(pub.update).toMatchObject({ frequency: 'weekly', stale: true });
    expect('last_updated' in pub.update).toBe(true);
    const list = await (await ctx.call('GET', '/v1/datasets')).json() as any;
    expect(list.items.find((x: any) => x.id === 'incident-map').update).toMatchObject({ frequency: 'monthly', stale: false });

    const h = await healthReport(ctx.db, ctx.cfg);
    expect(h.checks.map((c: any) => c.key)).toContain('target:stale:enforcement');
    expect(h.checks.map((c: any) => c.key)).not.toContain('target:stale:incident-map');
    expect((h as any).targets.find((t: any) => t.target_id === 'enforcement').stale).toBe(true);
  });

  it('raises source:broken when a source of a target failed twice in a row', async () => {
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO src_sources (id, name, category, authority_tier, authority_basis, connector, origin, added_by, datasets, access, enabled, collection, connector_config, consecutive_failures)
      VALUES ('broken-feed-test','Broken feed','regulator',1,'manual','rss','registry','test','{enforcement}','public',true,'automatic','{}'::jsonb,2)`);
    const st = (await targetStatus(ctx.db)).find((t) => t.target_id === 'enforcement')!;
    expect(st.sources_failing).toBe(1);
    expect(st.failing_sources).toEqual(['broken-feed-test']);
    const h = await healthReport(ctx.db, ctx.cfg);
    expect(h.checks.find((c: any) => c.key === 'source:broken:enforcement')).toMatchObject({ severity: 'warning' });
  });
});
