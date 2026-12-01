// Technical backbone review of 1 Dec 2026, §5 / §8 "verify-campaign" (migration 360). Both engines.
//   * the sample is deterministic; verdicts are append-only; precision comes with a Wilson interval and the pass mark;
//   * the verdict files of 1 Dec 2026 (api/data/verification/2026-12-01) import completely and idempotently.
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { drawSample, wilson, createCampaign, addVerdicts, campaignMetrics, importVerdictFolder, mapVerdict } from '../src/modules/verification/store.js';

describe('verification campaigns', () => {
  it('draws the same sample for the same seed, another for another seed', () => {
    const ids = Array.from({ length: 200 }, (_, i) => `RR-${String(i).padStart(8, '0')}`);
    const a = drawSample(ids, 20, 'monthly-2026-12'), b = drawSample([...ids].reverse(), 20, 'monthly-2026-12'), c = drawSample(ids, 20, 'monthly-2027-01');
    expect(a).toEqual(b);
    expect(a).toHaveLength(20);
    expect(c).not.toEqual(a);
    expect(drawSample(ids, 500, 's')).toHaveLength(200);
  });

  it('keeps verdicts append-only and computes precision with a Wilson interval and the pass mark', async () => {
    const { db } = await setup();
    const c = await createCampaign(db, { targetId: 'ai-risk-register', kind: 'precision_sample', checker: 'program', sampler: 'random:40', seed: 's1', createdBy: 'test' });
    const ids = await addVerdicts(db, c, Array.from({ length: 40 }, (_, i) => ({ pid: `RR-${i}`, subjectRef: `RR-${i}`, field: 'statement', verdict: i < 36 ? 'confirmed' as const : 'contradicted' as const, quoteFound: i < 38 })));
    await expect(db.query(`UPDATE aip_verdicts SET verdict = 'confirmed' WHERE id = $1`, [ids[39]])).rejects.toThrow(/append-only/);
    await expect(db.query(`DELETE FROM aip_verdicts WHERE id = $1`, [ids[0]])).rejects.toThrow(/append-only/);
    await expect(db.query(`DELETE FROM aip_verify_campaigns WHERE id = $1`, [c])).rejects.toThrow(/append-only/);
    const m = (await campaignMetrics(db, c))!;
    const w = wilson(36, 40);
    expect(m.decided).toBe(40);
    expect(m.precision).toBeCloseTo(0.9, 4);
    expect(m.precision_ci_low!).toBeCloseTo(w.low!, 3);
    expect(m.precision_ci_high!).toBeCloseTo(w.high!, 3);
    expect(m.quote_found_rate).toBeCloseTo(0.95, 4);
    expect(m.min_precision).toBe(0.95);
    expect(m.passes).toBe(false);   // 0.90 < 0.95: blocks a first release of the target
  });

  it('maps the checkers\' words to the vocabulary without hiding a wrong first pass', () => {
    expect(mapVerdict('confirmed', 'confirmed')).toBe('confirmed');
    expect(mapVerdict('needs_person', 'wrong')).toBe('contradicted');
    expect(mapVerdict('needs_person', 'unverifiable')).toBe('not_found');
    expect(mapVerdict('needs_person', 'needs_person')).toBe('needs_person');
    expect(mapVerdict('unverifiable')).toBe('not_found');
  });

  it('imports the verdict files of 1 Dec 2026 completely and only once', async () => {
    const { db } = await setup();
    const apiDir = path.resolve(__dirname, '..');
    const folder = path.join(apiDir, 'data/verification/2026-12-01');
    const first = await importVerdictFolder(db, folder, { by: 'test', relativeTo: apiDir });
    const byFile = (f: string) => first.filter((x) => x.file === f).reduce((n, x) => n + x.verdicts, 0);
    expect(byFile('matrix-cells.json')).toBe(279);
    expect(byFile('frontier-findings.json')).toBe(227);
    expect(byFile('observatories-findings.json')).toBe(974);
    expect(first.find((x) => x.file === 'observatories-findings.json' && x.target === 'law-thresholds')).toBeTruthy();   // follows the 355 move
    // added the same day: the batch-1 re-check (only the 5 entries that differ from matrix-cells.json) and batch 2 (341 cells)
    expect(byFile('matrix-cells-b1-v3.json')).toBe(5);
    expect(byFile('matrix-cells-b2.json')).toBe(341);
    expect(first.find((x) => x.file === 'matrix-cells-b1-v3.json')).toMatchObject({ target: 'law-provision-matrix' });
    const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM aip_verdicts`)).rows[0]!.n;
    expect(byFile('matrix-cells-b3.json')).toBe(310);
    expect(byFile('matrix-cells-b3-blind.json')).toBe(185);
    expect(n).toBe(279 + 227 + 974 + 5 + 341 + 310 + 185);
    const kinds = (await db.query<{ f: string; kind: string }>(`SELECT regexp_replace(source_file, '^.*/', '') AS f, kind FROM aip_verify_campaigns WHERE target_id = 'law-provision-matrix' ORDER BY id`)).rows;
    expect(kinds).toEqual([{ f: 'matrix-cells.json', kind: 'first_release' }, { f: 'matrix-cells-b1-v3.json', kind: 'recheck' }, { f: 'matrix-cells-b2.json', kind: 'first_release' },
      { f: 'matrix-cells-b3.json', kind: 'first_release' }, { f: 'matrix-cells-b3-blind.json', kind: 'recheck' }]);
    // the Japanese cell the re-check left for a person is stored as needs_person, not as a contradiction
    expect((await db.query<{ verdict: string }>(`SELECT v.verdict FROM aip_verdicts v JOIN aip_verify_campaigns c ON c.id = v.campaign_id
      WHERE v.pid = 'lpm:jp-ai-promotion/risk_management' AND c.kind = 'recheck'`)).rows.map((r) => r.verdict)).toEqual(['needs_person']);
    const again = await importVerdictFolder(db, folder, { by: 'test', relativeTo: apiDir });
    expect(again.every((x) => x.skipped === 'already imported')).toBe(true);
    expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM aip_verdicts`)).rows[0]!.n).toBe(n);
    const m = (await db.query<{ target_id: string; precision: string }>(`SELECT q.target_id, q.precision::text FROM aip_quality_metrics q JOIN aip_verify_campaigns c ON c.id = q.campaign_id
      WHERE q.target_id = 'law-provision-matrix' AND c.source_file LIKE '%/matrix-cells.json'`)).rows[0]!;
    expect(Number(m.precision)).toBeCloseTo(278 / 279, 3);
  });
});
