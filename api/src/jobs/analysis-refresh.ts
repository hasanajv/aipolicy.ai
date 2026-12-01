// Analysis engine refresh (aipolicy 2.0 Phase 3, WP3.3; docs/ANALYSIS-METHODOLOGY.md): a stage of the MONTHLY CYCLE
// (mode B), registered here for Phase 4 to schedule. No AI, no network: it reads published records, hashes exactly the
// inputs of each output and recomputes an output only when that hash changed (or with --force).
//
//   npm run analysis:refresh                    refresh every output (reference month = the current month, UTC)
//   npm run analysis:refresh -- --force         recompute even when the inputs are unchanged
//   npm run analysis:refresh -- --ref=2026-11   a given reference month
//   npm run analysis:refresh -- --methodology   print the methodology document (docs/ANALYSIS-METHODOLOGY.md) and exit
//
// Hand-over to Phase 4 (WP4.1/WP4.2 own api/src/worker.ts and the monthly cycle): enqueue ANALYSIS_REFRESH once per
// cycle, after the Knowledge Engine sync (`knowledge-sync`), e.g. `await ANALYSIS_REFRESH.enqueue(db, { month })`.
// Until then it runs from the admin page ("Recompute") or the command line.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { defineJob } from '../modules/jobs/registry.js';
import { refreshAnalysis } from '../modules/analysis/engine.js';

/** Where the refresh sits in the operating modes (for the Phase 4 scheduler). */
export const ANALYSIS_CYCLE_STAGE = { mode: 'B' as const, job: 'analysis_refresh', after: ['knowledge-sync'], ai: false, cadence: 'monthly' };

export const ANALYSIS_REFRESH = defineJob({
  type: 'analysis_refresh', label: 'Analysis engine: recompute signals, indicators, benchmark dimensions, gap tables and comparisons where the published data changed (monthly cycle; rules, no AI)',
  queue: 'analysis', dataset: null, area: 'sources', class: 'A',
  payload: z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), force: z.boolean().optional() }), leaseMinutes: 20, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `analysis:${p.month}${p.force ? ':force' : ''}`,
  concurrencyKey: () => 'analysis',
  run: async (ctx, p) => {
    const r = await refreshAnalysis(ctx.db, { by: 'monthly cycle (queue)', mode: 'B', ref: p.month, force: p.force });
    const re = Object.entries(r.outputs).filter(([, v]) => v.recomputed).map(([k]) => k);
    await ctx.log('info', `reference ${r.reference_month}: recomputed ${re.length ? re.join(', ') : 'nothing (inputs unchanged)'}`);
    return { run_id: r.run_id, recomputed: re.length, unchanged: Object.keys(r.outputs).length - re.length, ms: r.ms };
  },
});

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  if (args.includes('--methodology')) {
    const { methodologyDocument } = await import('../modules/analysis/methodology.js');
    process.stdout.write(methodologyDocument());
    process.exit(0);
  }
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const ref = args.find((a) => a.startsWith('--ref='))?.slice(6);
  console.log(JSON.stringify(await refreshAnalysis(db, { by: 'cli', mode: 'manual', force: args.includes('--force'), ref }), null, 1));
  await db.close();
}
