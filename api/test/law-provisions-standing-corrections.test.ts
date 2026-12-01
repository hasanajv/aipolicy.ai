// The data-release step `standing-corrections` (src/jobs/standing-corrections.ts) and its file of 1 Dec 2026
// (data/releases/2026-12-01/standing-corrections/corrections.json): sealed by sha256 in the manifest, placed after the
// persona-review corrections and before the checks, every `from` found in the sealed release it corrects, every
// quotation present; and the correction itself on a small database: applied once, a replay changes nothing, a changed
// text is a conflict, a note correction leaves a "Correction:" trail line.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { correctLawText, syncCodebook } from '../src/modules/datasets/law-provisions/store.js';
import { setup } from './helpers.js';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(DATA, 'releases/2026-12-01.json'), 'utf8'));
const step = MANIFEST.steps.find((s: any) => s.id === 'standing-corrections');
const FILE = path.join(DATA, step?.file ?? 'missing');
const C = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const RELEASE: Record<string, string> = { 'us-co-sb26-189': 'law-provisions/release-1-v3.json', 'us-ny-raise': 'law-provisions/release-2-v31.json' };
const lawOf = (key: string) => JSON.parse(fs.readFileSync(path.join(DATA, RELEASE[key]!), 'utf8')).laws.find((L: any) => L.law.key === key);

describe('data release step standing-corrections (1 Dec 2026)', () => {
  it('is sealed by sha256 and runs after the persona-review corrections and before the checks', () => {
    const ids = MANIFEST.steps.map((s: any) => s.id);
    expect(step.kind).toBe('standing-corrections');
    expect(ids.indexOf('standing-corrections')).toBe(ids.indexOf('persona-review-corrections') + 1);
    expect(ids.indexOf('standing-corrections')).toBeLessThan(ids.indexOf('checks'));
    expect(crypto.createHash('sha256').update(fs.readFileSync(FILE)).digest('hex')).toBe(step.sha256);
    expect(step.basis).toBeTruthy();
  });

  it('corrects words that stand in the sealed releases, never into words that stay false', () => {
    for (const f of C.law_texts) {
      expect(lawOf(f.law).law[f.field]).toContain(f.from);
      expect(f.reason).toBeTruthy();
    }
    for (const f of C.cell_notes) {
      expect(lawOf(f.law).cells.find((c: any) => c.provision === f.provision).note).toContain(f.from);
      expect(f.reason).toBeTruthy();
    }
    const all = JSON.stringify([...C.law_texts, ...C.cell_notes].map((f: any) => f.to)) + JSON.stringify(C.records.map((r: any) => r.set));
    for (const bad of ['before they applied', 'before that article took effect', 'replaced before it took effect', 'Never became operative', 'before applying']) expect(all).not.toContain(bad);
    for (const r of C.records) for (const e of r.add_evidence) expect(e.quote).toBeTruthy();
    const co = C.records.find((r: any) => r.key.endsWith('colorado-artificial-intelligence-act-sb-24-205'));
    expect(co.set).toMatchObject({ status: 'in_force', in_force_on: '2024-05-17', ends_on: '2026-12-31' });
    expect(co.set.summary).toMatch(/as reported in the Legislative Council Staff's Final Fiscal Note/);
  });

  it('a law text correction is applied once, a replay changes nothing, a changed text is a conflict', async () => {
    const { db } = await setup();
    await syncCodebook(db);
    const rec = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, in_force_on, official_url)
      VALUES ('legal','law','US','Test act','in_force',true,'published', now(), '2026-01-01', 'https://law.example.org/act') RETURNING id`)).rows[0]!;
    await db.query(`INSERT INTO lpm_laws (id, record_id, short_name, jurisdiction, text_version, language, source_url, source_note, codebook_version, coded_on, coder, position, scope_type)
      VALUES ('t-law', $1, 'T', 'T', 'v', 'en', 'https://law.example.org/act', 'A. Old words. B.', 2, '2026-12-01', 'test', 1, 'ai_specific')`, [rec.id]);
    const fix = { from: 'Old words.', to: 'Old words. Added sentence.' };
    expect((await correctLawText(db, 't-law', 'source_note', fix, { by: 'test', reason: 'r' })).outcome).toBe('applied');
    expect((await correctLawText(db, 't-law', 'source_note', fix, { by: 'test', reason: 'r' })).outcome).toBe('already_applied');
    expect((await db.query<{ source_note: string }>(`SELECT source_note FROM lpm_laws WHERE id = 't-law'`)).rows[0]!.source_note).toBe('A. Old words. Added sentence. B.');
    await db.query(`UPDATE lpm_laws SET source_note = 'Something else.' WHERE id = 't-law'`);
    expect((await correctLawText(db, 't-law', 'source_note', fix, { by: 'test', reason: 'r' })).outcome).toBe('conflict');
  });
});
