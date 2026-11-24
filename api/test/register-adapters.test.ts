// M2.9 new Register adapters (French CSVs/JSON on data.gouv.fr, Swiss CSV, Chilean API, Basque XLSX): dry-run equality
// with the baseline. Each adapter is run on the files the 2026-11 baseline was built from (test/fixtures/register-adapters,
// personal data removed where the adapter does not keep it) through a fake fetcher, and its rows must equal the
// baseline's entries of that source field by field. The adapters are switched OFF (not in ADAPTERS): this proves the
// port, the live comparison on the real server is the step before switching one on.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { PENDING_ADAPTERS } from '../src/algorithms/adapters/pending.js';
import { ADAPTERS, automaticSourceIds } from '../src/algorithms/adapters/index.js';
import { SPEC_FIELDS } from '../src/algorithms/constants.js';
import { validateEntry, type Problem } from '../src/algorithms/merge.js';
import type { AdapterContext } from '../src/algorithms/adapters/types.js';
import { compareAdapter } from '../src/algorithms/compare-adapter.js';
import { setup } from './helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(here, 'fixtures', 'register-adapters');
const index = JSON.parse(fs.readFileSync(path.join(FIX, 'index.json'), 'utf8')) as { retrieved_at: Record<string, string>; files: Record<string, string> };
const baseline = new Map<string, Record<string, any>[]>();
for (const line of zlib.gunzipSync(fs.readFileSync(path.join(here, '..', 'data', 'algorithm-register', 'snapshot-2026-11', 'entries.jsonl.gz'))).toString('utf8').split('\n')) {
  if (!line.trim()) continue;
  const e = JSON.parse(line);
  baseline.set(e.source_id, [...(baseline.get(e.source_id) ?? []), e]);
}
const ctxFor = (key: string): AdapterContext & { requested: string[] } => {
  const requested: string[] = [];
  const at = key.startsWith('fr') ? index.retrieved_at.fr : key === 'chBundKi' ? index.retrieved_at.ch : key === 'esPvCatalogo' ? index.retrieved_at.pv : index.retrieved_at.cl;
  return {
    requested, now: new Date(at!), log: () => {},
    async get(url) {
      requested.push(url);
      const f = index.files[url];
      if (!f) return { status: 404, data: Buffer.alloc(0), contentType: null, url };
      return { status: 200, data: zlib.gunzipSync(fs.readFileSync(path.join(FIX, `${f}.gz`))), contentType: null, url };
    },
  };
};
const COMPARED = SPEC_FIELDS.filter((f) => f !== 'retrieved_at');
// The role-in-decisions rule was corrected on 24 Nov 2026 (derive.ts negatedAt, source audit E1). These are the only
// baseline values it changes in these files, and each is the value the audit found in the source ("No procede. El
// sistema no necesita supervisión. Tiene plena autonomía": fully automated, not "a person decides").
const RULE_FIX_2026_11_24: Record<string, string> = {
  'es-pv-catalogo-algoritmos:5.automation_level': 'fully_automated_decision', 'es-pv-catalogo-algoritmos:6.automation_level': 'fully_automated_decision',
};

describe('M2.9 new Register adapters (switched off)', () => {
  it('are not in the monthly refresh: their sources stay carried forward until a live comparison', () => {
    for (const a of Object.values(PENDING_ADAPTERS)) {
      expect(Object.values(ADAPTERS)).not.toContain(a);
      for (const s of a.sources) expect(automaticSourceIds()).not.toContain(s);
    }
    expect(Object.keys(PENDING_ADAPTERS).length).toBe(10);
  });

  for (const [key, adapter] of Object.entries(PENDING_ADAPTERS)) {
    it(`${key}: the same rows as the baseline from the same files`, async () => {
      const ctx = ctxFor(key);
      const res = await adapter.run(ctx);
      for (const sid of adapter.sources) {
        const rows = res.rows[sid]!;
        const base = baseline.get(sid) ?? [];
        expect(base.length, `${sid} baseline`).toBeGreaterThan(0);
        // the rows pass the refresh's own validation (as every adapter's rows must)
        const problems: Problem[] = [];
        expect(rows.filter((r) => !validateEntry({ ...r, source_id: sid }, problems)).length, JSON.stringify(problems.slice(0, 3))).toBe(0);
        const byId = new Map(rows.map((r) => [String(r.source_record_id), r]));
        const missing = base.filter((b) => !byId.has(String(b.source_record_id))).map((b) => b.source_record_id);
        const extra = rows.filter((r) => !base.some((b) => String(b.source_record_id) === String(r.source_record_id))).map((r) => r.source_record_id);
        expect({ missing, extra }, sid).toEqual({ missing: [], extra: [] });
        const diffs: string[] = [];
        for (const b of base) {
          const r = byId.get(String(b.source_record_id))!;
          for (const f of COMPARED) if ((r[f] ?? null) !== (RULE_FIX_2026_11_24[`${sid}:${b.source_record_id}.${f}`] ?? b[f] ?? null)) diffs.push(`${b.source_record_id}.${f}: ${JSON.stringify(r[f] ?? null)?.slice(0, 120)} ≠ baseline ${JSON.stringify(b[f] ?? null)?.slice(0, 120)}`);
        }
        expect(diffs.slice(0, 12), `${sid}: ${diffs.length} differing values`).toEqual([]);
        expect(rows.every((r) => r.retrieved_at === ctx.now.toISOString().replace(/\.\d{3}Z$/, 'Z'))).toBe(true);
      }
      expect(res.raw.length).toBeGreaterThan(0);
    });
  }

  it('the live comparison is a dry run: it reports, it writes nothing', async () => {
    const { db } = await setup();
    const r = await compareAdapter(db, 'frParis', { ctx: ctxFor('frParis') as any });
    expect(r.written).toBe(false);
    expect(r.sources[0]).toMatchObject({ source_id: 'fr-paris', rows: 5, in_register: 0, new: 5, changed: 0, withdrawn: 0, equal_to_register: false });
    expect((await db.query(`SELECT 1 FROM algo_systems`)).rows.length).toBe(0);
    await expect(compareAdapter(db, 'nope')).rejects.toThrow(/unknown adapter/);
  });

  it('fails loudly when a file changes shape (never a half-empty source)', async () => {
    const ctx = ctxFor('chBundKi');
    const orig = ctx.get;
    ctx.get = async (url, o) => ({ ...(await orig(url, o)), data: Buffer.from('Name;Other\nx;y\n') });
    await expect(PENDING_ADAPTERS.chBundKi!.run(ctx)).rejects.toThrow(/no longer has the column/);
    const fr = ctxFor('frParis');
    const o2 = fr.get;
    fr.get = async (url, o) => (url.includes('/api/1/datasets/') ? { ...(await o2(url, o)), data: Buffer.from('{"resources":[]}') } : o2(url, o));
    await expect(PENDING_ADAPTERS.frParis!.run(fr)).rejects.toThrow(/no longer lists the resource/);
  });
});
