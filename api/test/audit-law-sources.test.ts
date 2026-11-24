// Law & Standards source audit of 24 November 2026 (reports/SOURCE-AUDIT-LAW-2026-11-24.md): a fresh import and
// publication of the research snapshot must not bring back the rows the audit took out of publication, and the
// official URLs the audit corrected stay corrected. Representative cases: a newsletter-only source, a dead source,
// a Wikipedia-only source, an instrument mis-described by its only source, and a verified record that is published.
// Source repair of 24 November 2026 (reports/SOURCE-REPAIR-LAW-2026-11-24.md): rows repaired against official sources
// left the hold list and are published again with the official sources; two repaired examples are checked below.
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
  newsletter: '2026-11/instrument/AE//federal-framework-for-agentic-ai-in-government',                         // NOT-CREDIBLE-SOURCE
  dead: '2026-11/instrument/ID//national-strategy-for-artificial-intelligence-2020-2045-stranas-ka',             // DEAD-SOURCE
  wikipedia: '2026-11/instrument/AL//appointment-of-diella-as-minister-of-state-for-artificial-intelligence',   // NOT-CREDIBLE-SOURCE
  misdescribed: '2026-11/instrument/AE//federal-law-on-smart-health-applications-and-ai-in-the-health-sector',  // UNSUPPORTED
  verified: '2026-11/instrument/BR//tse-resolution-23-732-2024-ai-and-deepfakes-in-electoral-advertising',      // VERIFIED
  // repaired on 24 Nov 2026: the sponsored-content source and the Wikipedia-only source were replaced by official pages
  repairedCharter: '2026-11/instrument/AE//uae-charter-for-the-development-and-use-of-artificial-intelligence',
  repairedPaxSilica: '2026-11/international/pax_silica',
};
const CHARTER_URL = 'https://u.ae/en/about-the-uae/strategies-initiatives-and-awards/policies/Ai/The-UAE-Charter-for-the-Development-and-Use-of-Artificial-Intelligence';
const PAX_URL = 'https://www.industry.gov.au/publications/pax-silica-declaration-countries-attending-pax-silica-summit-12-december-2025';

describe('source audit hold list', () => {
  it('lists the non-verified rows by their snapshot key, with class and reason, and never a verified one', () => {
    const holds = sourceAuditHolds();
    expect(fs.existsSync(SOURCE_AUDIT_FILE)).toBe(true);
    expect(holds.size).toBeGreaterThan(80);
    expect(holds.get(KEYS.newsletter)).toMatchObject({ class: 'NOT-CREDIBLE-SOURCE' });
    expect(holds.get(KEYS.newsletter)!.reason).toMatch(/newsletter/);
    expect(holds.get(KEYS.dead)).toMatchObject({ class: 'DEAD-SOURCE' });
    expect(holds.get(KEYS.wikipedia)!.reason).toMatch(/wikipedia/i);
    expect(holds.get(KEYS.misdescribed)).toMatchObject({ class: 'UNSUPPORTED' });
    expect(holds.has(KEYS.verified)).toBe(false);
    for (const h of holds.values()) expect(['UNSUPPORTED', 'NOT-CREDIBLE-SOURCE', 'DEAD-SOURCE', 'SUSPECTED-FABRICATION']).toContain(h.class);
  });

  it('releases the rows repaired against official sources, and says why every other audited row is still held', () => {
    const holds = sourceAuditHolds();
    expect(holds.has(KEYS.repairedCharter)).toBe(false);
    expect(holds.has(KEYS.repairedPaxSilica)).toBe(false);
    const file = JSON.parse(fs.readFileSync(SOURCE_AUDIT_FILE, 'utf8'));
    const stillHeld = file.holds.filter((h: { repair_2026_11_24?: string }) => h.repair_2026_11_24);
    expect(stillHeld.length).toBeGreaterThan(70);
    for (const h of stillHeld) expect(h.repair_2026_11_24).toMatch(/STILL-HELD|keeps it for an editor/);
    // The repaired seed rows cite the official pages, not the sponsored or Wikipedia pages.
    const charter = JSON.parse(fs.readFileSync(path.join(DIR, 'south_central_west_asia.json'), 'utf8')).instruments.find((r: { title_en: string }) => r.title_en === 'UAE Charter for the Development and Use of Artificial Intelligence');
    expect(charter.official_url).toBe(CHARTER_URL);
    expect(JSON.stringify(charter)).not.toMatch(/sponsored-content/);
    const pax = JSON.parse(fs.readFileSync(path.join(DIR, 'international.json'), 'utf8')).instruments.find((r: { id: string }) => r.id === 'pax_silica');
    expect(pax.url).toBe(PAX_URL);
  });

  it('holdReason keeps the earlier rules and adds the audit', () => {
    const p = { target_type: 'record', kind: 'policy', country: 'AE', title: 'x', verification_outcome: 'verified_primary' };
    expect(holdReason({ ...p, key: KEYS.newsletter })).toBe('source audit 2026-11-24: NOT-CREDIBLE-SOURCE');
    expect(holdReason({ ...p, key: KEYS.repairedCharter })).toBeNull();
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
    for (const k of [KEYS.newsletter, KEYS.dead, KEYS.wikipedia, KEYS.misdescribed]) expect(await stateOf(k)).toMatchObject({ status: 'pending', target_id: null });
    expect((await stateOf(KEYS.verified))!.status).toBe('approved');
    expect(held.filter((h) => h.reason.startsWith('source audit 2026-11-24')).length).toBeGreaterThan(80);
  });

  it('publishes the two repaired examples with their official sources only', async () => {
    for (const k of [KEYS.repairedCharter, KEYS.repairedPaxSilica]) expect((await stateOf(k))!.status).toBe('approved');
    const charter = (await ctx.db.query<{ id: string; official_url: string }>(`SELECT id, official_url FROM intel_records WHERE state = 'published' AND title = 'UAE Charter for the Development and Use of Artificial Intelligence'`)).rows;
    expect(charter).toHaveLength(1);
    expect(charter[0]!.official_url).toBe(CHARTER_URL);
    const urls = async (id: string) => (await ctx.db.query<{ url: string }>(`SELECT url FROM intel_evidence WHERE record_id = $1`, [id])).rows.map((r) => r.url);
    expect((await urls(charter[0]!.id)).some((u) => /sponsored-content|managingip/.test(u))).toBe(false);
    const pax = (await ctx.db.query<{ id: string }>(`SELECT id FROM intel_records WHERE state = 'published' AND title = 'Pax Silica Declaration'`)).rows;
    expect(pax).toHaveLength(1);
    const paxUrls = await urls(pax[0]!.id);
    expect(paxUrls).toContain(PAX_URL);
    expect(paxUrls.some((u) => /wikipedia\.org/.test(u))).toBe(false);
  });

  it('publishes the corrected official URL, not the old one', async () => {
    const r = (await ctx.db.query<{ official_url: string }>(`SELECT official_url FROM intel_records WHERE title LIKE 'Digital Statute of the Child and Adolescent%'`)).rows[0];
    expect(r?.official_url).toBe('https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm');
  });
});
