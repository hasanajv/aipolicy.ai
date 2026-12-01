// AI Law Provision Matrix: the fixes of the methodology audit of 1 Dec 2026 (docs/LAW-PROVISION-MATRIX-METHOD.md,
// Appendix A): codebook "3.1" (stored as 4), scope type in the public API and CSV, counts per law and per provision in
// /meta, the codebook version of each answer, one global law order, "Re-checked" resets the routine re-check, and a manual
// correction passes the article-span quotation check.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import type { Db } from '../src/db.js';
import { CODEBOOKS, codebook } from '../src/modules/datasets/law-provisions/codebook.js';
import { importRelease, updateCell, decideCells, adminLaw, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { aiCheckAccount } from '../src/modules/verification/ai-check-account.js';

const API = path.resolve(__dirname, '..');
const rel = (f: string) => JSON.parse(fs.readFileSync(path.join(API, 'data/law-provisions', f), 'utf8')) as Release;
async function records(db: Db, r: Release, only?: string[]) {
  for (const L of r.laws) if (L.law.record_id_prefix && (!only || only.includes(L.law.key)))
    await db.query(`INSERT INTO intel_records (id, kind, subtype, country, title, status, binding, state, published_at, official_url) VALUES ($1::uuid,'legal','law','NL',$2,'in_force',true,'published',now(),$3) ON CONFLICT (id) DO NOTHING`,
      [`${L.law.record_id_prefix}-0000-4000-8000-000000000001`, L.law.short, L.law.source_url]);
}
const sub = (r: Release, keys: string[]): Release => ({ ...r, laws: r.laws.filter((L) => keys.includes(L.law.key)) });
async function publishAll(db: Db, law: string) {
  const ai = await aiCheckAccount(db);
  const ids = (await db.query<{ id: string }>(`SELECT id::text FROM lpm_cells WHERE law_id = $1`, [law])).rows.map((r) => r.id);
  for (const id of ids) await decideCells(db, [id], 'approve', { kind: 'ai_check', name: ai.name, staffId: ai.id }, 'test', { approvalRef: 'aip_verdicts:0' });
}

describe('codebook 3.1', () => {
  it('is version 4, labelled 3.1, only adds sentences to version 3, and release 3 is stamped with it', () => {
    const v4 = codebook(4)!, v3 = codebook(3)!;
    expect(v4.label).toBe('3.1');
    expect(CODEBOOKS.at(-1)).toBe(v4);
    for (const [i, p] of v4.provisions.entries()) expect(p.definition.startsWith(v3.provisions[i]!.definition)).toBe(true);
    expect(v4.provisions.find((p) => p.key === 'penalties')!.definition).toMatch(/lowest amount is recorded only where the text states a minimum/);
    expect(v4.notes).toMatch(/General laws/);
    expect(rel('release-3-v31.json').codebook_version).toBe(4);
    const r2 = rel('release-2-v31.json');
    const cell = (law: string, p: string) => r2.laws.find((L) => L.law.key === law)!.cells.find((c) => c.provision === p)!;
    expect(cell('cn-anthropomorphic-ai', 'systemic_risk_threshold')).toMatchObject({ value: 'partial', codebook_version: 4 });
    expect(cell('cn-anthropomorphic-ai', 'systemic_risk_threshold').structured).toHaveProperty('users');
    expect(cell('us-ca-sb942', 'penalties').structured).not.toHaveProperty('min_amount');
    expect(rel('release-3-v31.json').laws.find((L) => L.law.key === 'eu-gdpr')!.law.source_note).toMatch(/EU Publications Office data \(CELLAR SPARQL\)/);
  });
});

describe('public API: scope type, counts, versions, order', () => {
  it('serves scope_type on laws and cells, filters by it, puts it in the CSV, counts per law and per provision, names each answer\'s codebook version', async () => {
    const { db, callAnon } = await setup();
    const r1 = sub(rel('release-1-v3.json'), ['eu-ai-act']), r3 = sub(rel('release-3-v31.json'), ['eu-gdpr']);
    await records(db, r1); await records(db, r3);
    await importRelease(db, r1); await importRelease(db, r3);
    await publishAll(db, 'eu-ai-act'); await publishAll(db, 'eu-gdpr');
    const meta = await (await callAnon('GET', '/v1/law-provisions/meta')).json() as any;
    expect(meta.laws.map((l: any) => [l.id, l.scope_type])).toEqual([['eu-ai-act', 'ai_specific'], ['eu-gdpr', 'general_law_ai_relevant']]);   // AI-specific first
    expect(Object.values(meta.by_law_value['eu-gdpr'] as Record<string, number>).reduce((a, b) => a + b, 0)).toBe(31);
    expect(Object.keys(meta.by_provision_value.penalties).sort()).toEqual(['ai_specific', 'general_law_ai_relevant']);   // never summed across scope types
    expect(meta.codebook_version).toBe('3.1');
    expect(meta.codebook_versions_in_answers).toEqual(['2', '3.1']);   // the EU AI Act under version 2, the GDPR under 3.1
    const ai = await (await callAnon('GET', '/v1/law-provisions/matrix?scope_type=ai_specific')).json() as any;
    expect(ai.laws.map((l: any) => l.id)).toEqual(['eu-ai-act']);
    expect(ai.cells['eu-ai-act'].penalties).toMatchObject({ scope_type: 'ai_specific', codebook_version: '2' });
    expect((await callAnon('GET', '/v1/law-provisions/matrix?scope_type=other')).status).toBe(400);
    const pen = await (await callAnon('GET', '/v1/law-provisions/provisions/penalties')).json() as any;
    expect(pen.laws.map((x: any) => [x.law.scope_type, x.cell.scope_type])).toEqual([['ai_specific', 'ai_specific'], ['general_law_ai_relevant', 'general_law_ai_relevant']]);
    const csv = await (await callAnon('GET', '/v1/law-provisions/matrix.csv?scope_type=general_law_ai_relevant')).text();
    const lines = csv.replace(/^﻿/, '').split('\r\n');
    expect(lines[1]!.split(',').slice(0, 2)).toEqual(['"law"', '"scope_type"']);
    expect(lines.slice(2).filter(Boolean).every((l) => l.startsWith('"eu-gdpr","general_law_ai_relevant"'))).toBe(true);
    // one global order: the law loaded second comes after the first, whatever its index in its own release file
    const pos = (await db.query<{ id: string; position: number }>(`SELECT id, position FROM lpm_laws ORDER BY position`)).rows;
    expect(pos.map((x) => x.id)).toEqual(['eu-ai-act', 'eu-gdpr']);
    expect(pos[1]!.position).toBeGreaterThan(pos[0]!.position);
  });
});

describe('admin: re-check date and the quotation check of a correction', () => {
  it('"Re-checked: still correct" records the day; a correction whose quotation is not in the cited article is refused', async () => {
    const { db } = await setup();
    const r1 = sub(rel('release-1-v3.json'), ['eu-ai-act']);
    await records(db, r1); await importRelease(db, r1);
    const person = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('p@staff.test','Pat Person','editor','x',false) RETURNING id`)).rows[0]!.id;
    const actor = { kind: 'person' as const, name: 'Pat Person', staffId: person };
    const cell = (await db.query<{ id: string; quote: string; articles: string }>(`SELECT id::text, quote, articles FROM lpm_cells WHERE law_id = 'eu-ai-act' AND provision_key = 'penalties'`)).rows[0]!;
    await expect(updateCell(db, cell.id, { quote: 'This sentence is in no article of the AI Act at all.' }, actor, 'test')).rejects.toThrow(/Quotation check/);
    await expect(updateCell(db, cell.id, { articles: 'Article 1' }, actor, 'test')).rejects.toThrow(/Quotation check/);   // the right words under the wrong article
    expect((await updateCell(db, cell.id, { note: 'A clarified note.' }, actor, 'test')).changed).toBe(true);   // no quotation change: no text check needed
    await decideCells(db, [cell.id], 'approve', actor, 'ok');
    await db.query(`UPDATE lpm_cells SET recheck = true, recheck_reason = 'test', coded_on = current_date - 400 WHERE id = $1`, [cell.id]);
    expect((await adminLaw(db, 'eu-ai-act')).cells.find((c: any) => String(c.id) === cell.id).stale).toBe(true);
    await decideCells(db, [cell.id], 'recheck_done', actor);
    const after = (await adminLaw(db, 'eu-ai-act')).cells.find((c: any) => String(c.id) === cell.id);
    expect(after.stale).toBe(false);
    expect(after.last_checked_on).toBe(new Date().toISOString().slice(0, 10));
  });
});
