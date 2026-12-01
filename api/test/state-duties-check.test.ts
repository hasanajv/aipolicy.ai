// Duties on the state (S3), package P8: the monthly check by program (design §3.5). Fixture pages only, no network, no AI:
//   a passage matched in a place                  → a lead only (no candidate, no status);
//   nothing found in every required place          → a candidate "no official notice found as of [day]" for a person;
//   a required place unreachable                    → no candidate (the unit is in the "blocked" lane);
//   the candidate waits for the owner's approval of the run, then a person publishes it.
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { codedLaw, person, publishAll, q, run } from './state-duties-fixture.js';
import { matchTerms, pageText, unitsToCheck, placesOf } from '../src/modules/datasets/state-duties/check.js';
import { runStateDutiesCheck } from '../src/jobs/state-duties-check.js';
import { publishDeliveryVersion } from '../src/modules/datasets/state-duties/delivery.js';
import { adminOverview } from '../src/modules/datasets/state-duties/store.js';

const page = (body: string, status = 200) => new Response(`<html><head><script>var x = "autorité de surveillance du marché";</script></head><body><main>${body}</main></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
const fetcherOf = (pages: Record<string, () => Response>) => (async (url: string) => {
  const u = new URL(url);
  if (u.pathname === '/robots.txt') return new Response('', { status: 404 });
  const f = pages[u.host + u.pathname];
  return f ? f() : new Response('not here', { status: 404 });
}) as any;
const NOW = new Date('2026-12-15T09:00:00Z');

describe('S3 monthly check (P8)', () => {
  it('matches terms by program on the text of a page, never in its scripts', () => {
    const t = pageText('<p>Le d&eacute;cret <b>désigne</b></p><script>autorité de surveillance du marché</script><p>l&#39;autorité de surveillance du marché.</p>');
    expect(matchTerms(t, ['Autorité de surveillance du marché'])).toMatch(/autorité de surveillance du marché/);
    expect(matchTerms(pageText('<script>autorité de surveillance du marché</script>'), ['autorité de surveillance du marché'])).toBeNull();
    expect(matchTerms('x'.repeat(2000) + ' guidelines ' + 'y'.repeat(2000), ['guidelines'])!.length).toBeLessThanOrEqual(600);
  });

  it('leads, renewals and blocked units: every outcome is a candidate at most, and the run is approved before anything is published', async () => {
    const ctx = await setup();
    const f = await codedLaw(ctx);
    await publishAll(ctx, f);
    // only the tracked unit that is not done and whose deadline passed: France (Germany is done; Italy is not tracked)
    expect((await unitsToCheck(ctx.db, { now: NOW })).map((u) => u.unit_code)).toEqual(['FR']);
    expect((await placesOf(ctx.db, f.delivery['T-3']!)).map((p) => [p.id, p.required])).toEqual([[f.places.fr, true], [f.places.list, false]]);
    const base = { 'gazette.example.fr/search': () => page('<p>Aucun résultat.</p>'), 'commission.example.eu/list': () => page('<p>The list of authorities.</p>') };

    // 1. nothing found in every required place → a renewal candidate, nothing published
    const r1 = await run(ctx);
    const out1 = await runStateDutiesCheck({ db: ctx.db, runId: r1, fetcher: fetcherOf(base), now: NOW, final: false, until: Date.now() + 60_000 });
    expect(out1).toMatchObject({ done: true, counts: expect.objectContaining({ units_checked: 1, leads: 0, as_of_renewals: 1, unreachable_places: 0 }) });
    const cand = (await q(ctx, `SELECT id::text AS id, change_kind, status, as_of::text AS as_of, state, origin, run_id FROM sd_delivery_versions WHERE run_id = $1`, [r1])).rows;
    expect(cand).toEqual([expect.objectContaining({ change_kind: 'as_of_renewal', status: 'no_official_notice_found', as_of: '2026-12-15', state: 'candidate', origin: 'collector' })]);
    expect((await q(ctx, `SELECT as_of::text AS as_of FROM sd_delivery WHERE id = $1`, [f.delivery['T-3']])).rows[0].as_of).toBe('2026-12-01');   // the public record waits
    expect((await adminOverview(ctx.db)).queue.renewals).toBe(1);
    // the same step again in the same run reads nothing twice
    expect((await runStateDutiesCheck({ db: ctx.db, runId: r1, fetcher: fetcherOf(base), now: NOW, final: false, until: Date.now() + 60_000 })).counts!.units_checked).toBe(1);
    // a person cannot publish it before the owner approves the run's database; then can
    const who = await person(ctx);
    expect((await publishDeliveryVersion(ctx.db, [cand[0].id], who)).refused[0]!.reason).toMatch(/monthly_approval_required/);
    await q(ctx, `INSERT INTO mu_dataset_approvals (run_id, dataset, decision, staff_id, staff_name, staff_role) VALUES ($1,'state-duties','approved',$2,'Test Owner','super_admin')`, [r1, who.staffId]);
    expect((await publishDeliveryVersion(ctx.db, [cand[0].id], who)).published).toEqual([cand[0].id]);
    expect((await q(ctx, `SELECT as_of::text AS as_of, version FROM sd_delivery WHERE id = $1`, [f.delivery['T-3']])).rows[0]).toEqual({ as_of: '2026-12-15', version: 2 });

    // 2. a passage matches → a lead only: no candidate version
    const r2 = await run(ctx);
    const out2 = await runStateDutiesCheck({ db: ctx.db, runId: r2, fetcher: fetcherOf({ ...base, 'gazette.example.fr/search': () => page('<p>Décret désignant l\'autorité de surveillance du marché pour l\'IA.</p>') }), now: new Date('2027-01-15T09:00:00Z'), final: false, until: Date.now() + 60_000 });
    expect(out2.counts).toMatchObject({ leads: 1, as_of_renewals: 0 });
    expect((await q(ctx, `SELECT count(*)::int AS n FROM sd_delivery_versions WHERE run_id = $1`, [r2])).rows[0].n).toBe(0);
    expect((await q(ctx, `SELECT result, hit_passage FROM sd_searches WHERE run_id = $1 AND place_id = $2`, [r2, f.places.fr])).rows[0]).toMatchObject({ result: 'possible_notice', hit_passage: expect.stringContaining('autorité de surveillance du marché') });
    expect((await adminOverview(ctx.db)).queue.leads).toBe(1);
    expect((await q(ctx, `SELECT status FROM sd_delivery WHERE id = $1`, [f.delivery['T-3']])).rows[0].status).toBe('no_official_notice_found');

    // 3. a required place unreachable → no candidate; the unit is blocked and its old "as of" date stays
    const r3 = await run(ctx);
    const out3 = await runStateDutiesCheck({ db: ctx.db, runId: r3, fetcher: fetcherOf({ ...base, 'gazette.example.fr/search': () => page('Service unavailable', 503) }), now: new Date('2027-02-15T09:00:00Z'), final: false, until: Date.now() + 60_000 });
    expect(out3.counts).toMatchObject({ leads: 0, as_of_renewals: 0, unreachable_places: 1 });
    expect((await q(ctx, `SELECT count(*)::int AS n FROM sd_delivery_versions WHERE run_id = $1`, [r3])).rows[0].n).toBe(0);
    expect((await adminOverview(ctx.db)).queue.blocked).toBe(1);
    expect((await q(ctx, `SELECT as_of::text AS as_of FROM sd_delivery WHERE id = $1`, [f.delivery['T-3']])).rows[0].as_of).toBe('2026-12-15');
    // no AI anywhere: the step takes no AI client, and nothing was written outside the searches and the one renewal
    expect((await q(ctx, `SELECT count(*)::int AS n FROM sd_searches WHERE run_id IN ($1,$2,$3)`, [r1, r2, r3])).rows[0].n).toBe(6);
  });
});
