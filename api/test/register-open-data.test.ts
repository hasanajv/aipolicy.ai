// The five Socrata inventories (New York City, New York State, Connecticut, San Francisco, Catalonia) after the portal
// retired its export address /api/views/<id>/rows.csv (HTTP 410 "feature_deprecated", final data and link audit of
// 25 November 2026). The adapters now read /resource/<id>.csv, whose columns carry API field names and ISO dates; the
// dataset description maps them back (adapters/open-data.ts). Small fixtures of the new format (test/fixtures/
// register-open-data: a few rows of each file as served on 25 Nov 2026, and the trimmed dataset description) must give
// exactly the records of the 2026-11 baseline for the same entries, so the December update produces the same records.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { ADAPTERS } from '../src/algorithms/adapters/index.js';
import { fromResource, legacyDate, socrataRowsUrl, SOCRATA_ROW_LIMIT } from '../src/algorithms/adapters/open-data.js';
import { SPEC_FIELDS } from '../src/algorithms/constants.js';
import { validateEntry, type Problem } from '../src/algorithms/merge.js';
import type { AdapterContext } from '../src/algorithms/adapters/types.js';
import { scrubContactText, CONTACT_REMOVED } from '../src/core/contact-scrub.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(here, 'fixtures', 'register-open-data');
const SOURCES = JSON.parse(fs.readFileSync(path.join(here, '..', 'data', 'algorithm-register', 'snapshot-2026-11', 'sources.json'), 'utf8')) as { id: string; data_url: string | null }[];
const baseline = new Map<string, Record<string, any>[]>();
for (const line of zlib.gunzipSync(fs.readFileSync(path.join(here, '..', 'data', 'algorithm-register', 'snapshot-2026-11', 'entries.jsonl.gz'))).toString('utf8').split('\n')) {
  if (!line.trim()) continue;
  const e = JSON.parse(line);
  baseline.set(e.source_id, [...(baseline.get(e.source_id) ?? []), e]);
}

const CASES = [
  { key: 'usNyc', host: 'data.cityofnewyork.us', id: 'jaw4-yuem', source: 'us-nyc-algorithmic-tools', rows: 3 },        // 3 tools of 2025; the 2024 row is an earlier report
  { key: 'usCt', host: 'data.ct.gov', id: '8kut-uzcx', source: 'us-ct-ai-inventory', rows: 3 },                       // 3 systems of the 2025-12-01 inventory; one of 2024
  { key: 'usNyState', host: 'data.ny.gov', id: 'fgvt-qr4i', source: 'us-ny-state-ai-inventory', rows: 3 },
  { key: 'usSf', host: 'data.sf.gov', id: '9tj4-z32q', source: 'us-sf-ai-use-inventory', rows: 4 },                   // includes the inventory id used twice
  { key: 'esCatalonia', host: 'analisi.transparenciacatalunya.cat', id: '2auv-ctwd', source: 'es-ct-registre-ia', rows: 4 },
] as const;

const ctxFor = (c: (typeof CASES)[number], now: Date, patch?: (url: string, data: Buffer) => Buffer): AdapterContext & { requested: string[] } => {
  const requested: string[] = [];
  const files: Record<string, string> = { [`https://${c.host}/api/views/${c.id}.json`]: `${c.id}.view.json`, [socrataRowsUrl(c.host, c.id)]: `${c.id}.csv` };
  return {
    requested, now, log: () => {},
    async get(url) {
      requested.push(url);
      const f = files[url];
      if (!f) return { status: 410, data: Buffer.from('{"code":"feature_deprecated"}'), contentType: 'application/json', url };
      const data = fs.readFileSync(path.join(FIX, f));
      return { status: 200, data: patch ? patch(url, data) : data, contentType: null, url };
    },
  };
};
const COMPARED = SPEC_FIELDS.filter((f) => f !== 'retrieved_at');
// Compared as the refresh compares a stored row with a new one (algorithms/refresh.ts `shown`): since 1 Dec 2026 every
// e-mail address and telephone number is removed at import ("[contact removed]", core/contact-scrub.ts). The 2026-11
// baseline was stored under the earlier rule (personal addresses only, "[personal address removed]"); that one-time
// scrub is not a change of the entry.
const shown = (v: unknown) => (typeof v === 'string' ? scrubContactText(v).replace(/\[personal address removed\]/g, CONTACT_REMOVED) : v ?? null);

describe('Register: the Socrata inventories read the SODA file (/resource/<id>.csv) after the export address was retired', () => {
  for (const c of CASES) {
    it(`${c.key}: the same records as the 2026-11 baseline from the new file format`, async () => {
      const base = baseline.get(c.source)!;
      const ctx = ctxFor(c, new Date(base[0]!.retrieved_at));
      const res = await ADAPTERS[c.key]!.run(ctx);
      // only the dataset description and the SODA file are requested, never the retired export
      expect(ctx.requested).toEqual([`https://${c.host}/api/views/${c.id}.json`, `https://${c.host}/resource/${c.id}.csv?$limit=${SOCRATA_ROW_LIMIT}`]);
      expect(ctx.requested.some((u) => u.includes('rows.csv'))).toBe(false);
      const problems: Problem[] = [];
      const rows = res.rows[c.source]!.map((r) => validateEntry({ ...r, source_id: c.source }, problems));
      expect(problems).toEqual([]);
      expect(rows).toHaveLength(c.rows);
      const byId = new Map(base.map((b) => [String(b.source_record_id), b]));
      const diffs: string[] = [];
      for (const r of rows as Record<string, any>[]) {
        const b = byId.get(String(r.source_record_id));
        if (!b) { diffs.push(`${r.source_record_id}: not in the baseline`); continue; }
        for (const f of COMPARED) if (shown(r[f]) !== shown(b[f])) diffs.push(`${r.source_record_id}.${f}: ${JSON.stringify(r[f] ?? null)?.slice(0, 100)} ≠ baseline ${JSON.stringify(b[f] ?? null)?.slice(0, 100)}`);
      }
      expect(diffs).toEqual([]);
      expect(res.raw.map((f) => f.name)).toEqual(['view_metadata.json', `${c.id}_resource.csv`]);
    });
  }

  it('keeps the suffix of the San Francisco inventory id used twice, in the file\'s own order', async () => {
    const c = CASES[3];
    const res = await ADAPTERS.usSf!.run(ctxFor(c, new Date('2026-11-17T19:50:00Z')));
    const ids = res.rows[c.source]!.map((r) => String(r.source_record_id)).filter((id) => id.startsWith('POL-Motorola Solutions Inc.'));
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe('POL-Motorola Solutions Inc.');
    expect(ids[1]).toMatch(/^POL-Motorola Solutions Inc\.#/);
  });

  it('writes calendar dates back in the old export\'s form and maps field names to the column names', () => {
    expect(legacyDate('2024-12-01T00:00:00.000', 'us')).toBe('12/01/2024 12:00:00 AM');
    expect(legacyDate('2024-12-01T13:05:09.000', 'us')).toBe('12/01/2024 01:05:09 PM');
    expect(legacyDate('2024-01-09T00:00:00.000', 'dmy')).toBe('09/01/2024');
    expect(legacyDate('', 'dmy')).toBe('');
    expect(legacyDate('2025/03', 'us')).toBe('2025/03');
    const cols = [{ name: 'Inventory Date', fieldName: 'inventory_date', dataTypeName: 'calendar_date' }, { name: 'System Name', fieldName: 'system_name', dataTypeName: 'text' }];
    expect(fromResource([{ inventory_date: '2025-12-01T00:00:00.000', system_name: 'X' }], cols, 'us')).toEqual([{ 'Inventory Date': '12/01/2025 12:00:00 AM', 'System Name': 'X' }]);
    expect(() => fromResource([{ new_column: 'x' }], cols, 'us')).toThrow(/does not list the file column/);
  });

  it('fails loudly when the file changes shape or may be cut off (never a half-empty source)', async () => {
    const c = CASES[1];
    await expect(ADAPTERS.usCt!.run(ctxFor(c, new Date(), (url, d) => (url.includes('/resource/') ? Buffer.from('"system_name","other"\n"x","y"\n') : d)))).rejects.toThrow(/does not list the file column/);
    const many = '"system_name"\n' + Array.from({ length: SOCRATA_ROW_LIMIT }, (_, i) => `"s${i}"`).join('\n') + '\n';
    await expect(ADAPTERS.usCt!.run(ctxFor(c, new Date(), (url, d) => (url.includes('/resource/') ? Buffer.from(many) : d)))).rejects.toThrow(/may be cut off/);
  });

  it('lists the working SODA address as the data file of the five sources', () => {
    for (const c of CASES) expect(SOURCES.find((s) => s.id === c.source)?.data_url).toBe(`https://${c.host}/resource/${c.id}.csv`);
    expect(SOURCES.filter((s) => (s.data_url ?? '').includes('/rows.csv?accessType=DOWNLOAD'))).toEqual([]);
  });
});
