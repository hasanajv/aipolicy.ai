// Law & Standards source audit of 24 November 2026 (reports/SOURCE-AUDIT-LAW-2026-11-24.md): a fresh import and
// publication of the research snapshot must not bring back the rows the audit took out of publication, and the
// official URLs the audit corrected stay corrected. Representative cases: a sponsored-content source, a dead source,
// a Wikipedia-only source, an instrument mis-described by its only source, and a verified record that is published.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { setup } from './helpers.js';
import { importSnapshot } from '../src/intel/snapshot.js';
import { publishSnapshot, holdReason, sourceAuditHolds, SOURCE_AUDIT_FILE } from '../src/intel/snapshot-publish.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'snapshot-2026-11');
type Ctx = Awaited<ReturnType<typeof setup>>;
const KEYS = {
  sponsored: '2026-11/instrument/AE//uae-charter-for-the-development-and-use-of-artificial-intelligence',      // NOT-CREDIBLE-SOURCE
  dead: '2026-11/instrument/ID//national-strategy-for-artificial-intelligence-2020-2045-stranas-ka',             // DEAD-SOURCE
  wikipedia: '2026-11/international/pax_silica',                                                                // NOT-CREDIBLE-SOURCE
  misdescribed: '2026-11/instrument/AE//federal-law-on-smart-health-applications-and-ai-in-the-health-sector',  // UNSUPPORTED
  verified: '2026-11/instrument/BR//tse-resolution-23-732-2024-ai-and-deepfakes-in-electoral-advertising',      // VERIFIED
};

describe('source audit hold list', () => {
  it('lists the non-verified rows by their snapshot key, with class and reason, and never a verified one', () => {
    const holds = sourceAuditHolds();
    expect(fs.existsSync(SOURCE_AUDIT_FILE)).toBe(true);
    expect(holds.size).toBeGreaterThan(200);
    expect(holds.get(KEYS.sponsored)).toMatchObject({ class: 'NOT-CREDIBLE-SOURCE' });
    expect(holds.get(KEYS.sponsored)!.reason).toMatch(/sponsored/);
    expect(holds.get(KEYS.dead)).toMatchObject({ class: 'DEAD-SOURCE' });
    expect(holds.get(KEYS.wikipedia)!.reason).toMatch(/wikipedia/i);
    expect(holds.get(KEYS.misdescribed)).toMatchObject({ class: 'UNSUPPORTED' });
    expect(holds.has(KEYS.verified)).toBe(false);
    for (const h of holds.values()) expect(['UNSUPPORTED', 'NOT-CREDIBLE-SOURCE', 'DEAD-SOURCE', 'SUSPECTED-FABRICATION']).toContain(h.class);
  });

  it('holdReason keeps the earlier rules and adds the audit', () => {
    const p = { target_type: 'record', kind: 'policy', country: 'AE', title: 'x', verification_outcome: 'verified_primary' };
    expect(holdReason({ ...p, key: KEYS.sponsored })).toBe('source audit 2026-11-24: NOT-CREDIBLE-SOURCE');
    expect(holdReason({ ...p, key: KEYS.verified })).toBeNull();
    expect(holdReason({ ...p, verification_outcome: 'contradicted', key: KEYS.verified })).toBe('source check: contradicted');
    expect(holdReason({ ...p, kind: 'legal', country: 'IR', title: 'National AI Development Law', key: null })).toBe('reported only: no primary evidence found');
  });
});

describe('fresh import and publication of the snapshot after the audit', () => {
  let ctx: Ctx;
  let held: { title: string; reason: string }[];
  beforeAll(async () => {
    ctx = await setup();
    await importSnapshot(ctx.db, DIR);
    held = (await publishSnapshot(ctx.db)).held;
  }, 240_000);

  const stateOf = async (key: string) => (await ctx.db.query<{ status: string; target_id: string | null }>(`SELECT status, target_id FROM intel_proposals WHERE extras->'snapshot'->>'key' = $1`, [key])).rows[0];

  it('leaves the audited rows pending and publishes a verified one', async () => {
    for (const k of [KEYS.sponsored, KEYS.dead, KEYS.wikipedia, KEYS.misdescribed]) expect(await stateOf(k)).toMatchObject({ status: 'pending', target_id: null });
    expect((await stateOf(KEYS.verified))!.status).toBe('approved');
    expect(held.filter((h) => h.reason.startsWith('source audit 2026-11-24')).length).toBeGreaterThan(200);
    const n = (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_records r WHERE r.state = 'published' AND r.title = 'UAE Charter for the Development and Use of Artificial Intelligence'`)).rows[0]!.n;
    expect(n).toBe(0);
  });

  it('publishes the corrected official URL, not the old one', async () => {
    const r = (await ctx.db.query<{ official_url: string }>(`SELECT official_url FROM intel_records WHERE title LIKE 'Digital Statute of the Child and Adolescent%'`)).rows[0];
    expect(r?.official_url).toBe('https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm');
  });
});
