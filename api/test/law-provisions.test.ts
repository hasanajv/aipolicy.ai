// AI Law Provision Matrix (docs/LAW-PROVISION-MATRIX.md; migrations 341, 342): codebook integrity, the release file,
// evidence required for every claim about a text, the approval gate (a person, kept by the database), the public API
// (approved cells of public laws only), corrections with their trail, and the re-check flag when the Law & Standards
// record of a coded law changes.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { CODEBOOKS, CURRENT_CODEBOOK, QUOTE_MAX, THEMES, VALUE_KEYS } from '../src/modules/datasets/law-provisions/codebook.js';
import { cellProblems, codebookProblems, decideCells, importRelease, releaseQuoteProblems, syncCodebook, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { checkLawQuotes, citedSpans, kanjiNumber, segment } from '../src/modules/datasets/law-provisions/quote-check.js';
import { approveFirstRelease, FIRST_RELEASE_ACCOUNT } from '../src/jobs/law-provisions-approve-first-release.js';
import type { Db } from '../src/db.js';

const RELEASE = JSON.parse(fs.readFileSync(new URL('../data/law-provisions/release-1.json', import.meta.url), 'utf8')) as Release;
const KEYS = CURRENT_CODEBOOK.provisions.map((p) => p.key);

async function lawRecord(db: Db, title: string, o: { state?: string; in_force_on?: string } = {}) {
  return (await db.query<{ id: string; public_key: string }>(`INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, in_force_on, official_url)
    VALUES ('legal','law','NL',$1,'in_force',true,$2, now(), $3, 'https://law.example.org/act') RETURNING id, public_key`, [title, o.state ?? 'published', o.in_force_on ?? '2026-01-01'])).rows[0]!;
}
/** A small coded law: every provision "absent" with a note, except those given. */
const release = (recordId: string, key: string, cells: Record<string, Partial<Release['laws'][number]['cells'][number]>> = {}, language = 'en'): Release => ({
  release: 'test', codebook_version: 2, coded_on: '2026-12-01', coder: 'Test coder',
  laws: [{ law: { key, record_id: recordId, short: 'Test Act', jurisdiction: 'Netherlands', text_version: 'As enacted', language, source_url: 'https://law.example.org/act' },
    cells: KEYS.map((k) => ({ provision: k, value: 'absent' as const, note: 'Not found in the text.', ...(cells[k] ?? {}) })) }],
});
const PRESENT = { value: 'present' as const, articles: 'Article 3', quote: 'An operator shall inform the person concerned.', note: '' };

describe('codebook', () => {
  it('is sound: unique keys, known themes, a question and a definition for each provision, grouped by theme', () => {
    for (const c of CODEBOOKS) expect(codebookProblems(c)).toEqual([]);
    expect(CURRENT_CODEBOOK.provisions.length).toBe(31);
    // version "3.1" (stored as 4) is current; versions 1–3 are kept (cells keep the version they were coded under)
    expect(CODEBOOKS.map((c) => c.version)).toEqual([1, 2, 3, 4]);
    expect(CURRENT_CODEBOOK.version).toBe(4);
    expect(CURRENT_CODEBOOK.label).toBe('3.1');
    // each version only adds boundary sentences: same keys in the same order, every earlier definition kept as its start
    for (const v of [1, 2, 3]) {
      expect(CODEBOOKS[v]!.provisions.map((p) => p.key)).toEqual(CODEBOOKS[v - 1]!.provisions.map((p) => p.key));
      for (const [i, p] of CODEBOOKS[v]!.provisions.entries()) expect(p.definition.startsWith(CODEBOOKS[v - 1]!.provisions[i]!.definition), p.key).toBe(true);
    }
    // version 3 adds one structured field (users, for thresholds) and removes none
    for (const [i, p] of CODEBOOKS[2]!.provisions.entries()) expect((CODEBOOKS[1]!.provisions[i]!.structured ?? []).every((s) => (p.structured ?? []).some((x) => x.key === s.key)), p.key).toBe(true);
    expect(CODEBOOKS[2]!.provisions.find((p) => p.key === 'systemic_risk_threshold')!.structured!.map((s) => s.key)).toEqual(['compute', 'revenue', 'users']);
    expect(new Set(CURRENT_CODEBOOK.provisions.map((p) => p.theme))).toEqual(new Set(THEMES.map((t) => t.key)));
    expect(VALUE_KEYS).toEqual(['present', 'partial', 'absent', 'not_applicable', 'unclear']);
    // "not applicable" exists only where the codebook names the provision it depends on
    expect(CURRENT_CODEBOOK.provisions.filter((p) => p.depends_on).map((p) => p.key)).toEqual(['systemic_risk_threshold']);
  });

  it('is written to the database once, and a silent change of a released version is refused', async () => {
    const { db } = await setup();
    await syncCodebook(db); await syncCodebook(db);
    const rows = (await db.query<{ key: string; position: number }>(`SELECT key, position FROM lpm_provisions WHERE codebook_version = 2 ORDER BY position`)).rows;
    expect(rows.map((r) => r.key)).toEqual(KEYS);
    await db.query(`UPDATE lpm_codebooks SET content_hash = 'changed' WHERE version = 1`);
    await expect(syncCodebook(db)).rejects.toThrow(/new version/);
  });
});

describe('the coded release file', () => {
  it('has one cell per provision per law, each within the rules, every claim with its article and quotation', () => {
    expect(RELEASE.laws.length).toBeGreaterThanOrEqual(6);
    const byKey = new Map(CURRENT_CODEBOOK.provisions.map((p) => [p.key, p]));
    for (const L of RELEASE.laws) {
      expect(L.cells.map((c) => c.provision).sort(), L.law.key).toEqual([...KEYS].sort());
      expect(L.law.source_url.startsWith('https://')).toBe(true);
      for (const c of L.cells) {
        const problems = cellProblems({ value: c.value, structured: c.structured ?? {}, articles: c.articles, quote: c.quote, quote_language: c.quote ? L.law.language : null, quote_translation: c.translation,
          source_url: L.law.source_url, coded_on: RELEASE.coded_on, coder: RELEASE.coder, note: c.note }, byKey.get(c.provision)!);
        expect(problems, `${L.law.key}/${c.provision}`).toEqual([]);
        if (c.quote) expect(c.quote.length).toBeLessThanOrEqual(QUOTE_MAX);
        // "not applicable" only when the provision it depends on is coded "absent"
        if (c.value === 'not_applicable') expect(L.cells.find((x) => x.provision === byKey.get(c.provision)!.depends_on)!.value, `${L.law.key}/${c.provision}`).toBe('absent');
      }
    }
  });
});

describe('quotations sit inside the cited article of the saved official text', () => {
  it('holds for every quotation of the release', () => {
    expect(RELEASE.codebook_version).toBe(2); // release 1 keeps the version it was coded under
    expect(CODEBOOKS.some((c) => c.version === RELEASE.codebook_version)).toBe(true);
    expect(RELEASE.laws.every((L) => L.law.text_style && L.law.texts?.length)).toBe(true);
    expect(releaseQuoteProblems(RELEASE)).toEqual([]);
  });

  it('fails a quotation under the wrong article, an unreadable citation and a part the text does not have', () => {
    const text = ['Article 1', 'Subject matter', 'This Act lays down rules on automated systems.', 'Article 2', 'Scope', 'This Act applies to operators.', 'ANNEX III', 'Listed areas.'].join('\n');
    expect(segment('eu', text).map((x) => x.id)).toEqual(['front', 'art:1', 'art:2', 'annex:III']);
    expect(citedSpans('eu', 'Article 99(3)–(6a); Article 101(1); Annex III', [])).toEqual(expect.arrayContaining(['art:99', 'art:101', 'annex:III']));
    expect(citedSpans('eu', 'Article 99(3)–(6a)', [])).not.toContain('art:6a');
    expect(citedSpans('kr', 'Addenda (Act No. 20676), Article 1 proviso; Addenda (Act No. 21311); Articles 15 and 15-2', [])).toEqual(expect.arrayContaining(['add20676:art:1', 'add21311:all', 'art:15', 'art:15-2']));
    expect(citedSpans('us-tx', 'Bus. & Com. Code §§ 552.052–552.057', ['sec:552.051', 'sec:552.052', 'sec:552.053', 'sec:552.057', 'sec:552.101'])).toEqual(expect.arrayContaining(['sec:552.052', 'sec:552.053', 'sec:552.057']));
    expect(citedSpans('us-ca', 'Sec. 5(d) of the Act; Bus. & Prof. Code § 22757.11(c)(2)(B)', [])).toEqual(expect.arrayContaining(['act:5', 'sec:22757.11']));
    expect(kanjiNumber('二十五')).toBe(25);
    const dir = fs.mkdtempSync('/tmp/aipolicy-lpm-texts-');
    fs.writeFileSync(`${dir}/t.txt`, text);
    const law = { key: 'x', style: 'eu' as const, files: ['t.txt'] };
    const run = (articles: string, quote: string) => checkLawQuotes(law, [{ provision: 'p', articles, quote }], dir).map((x) => x.problem);
    expect(run('Article 2', 'this act applies to OPERATORS')).toEqual([]);                       // case and punctuation are ignored
    expect(run('Article 1', 'This Act applies to operators.')[0]).toMatch(/does not occur inside the cited part/);
    expect(run('Article 2', 'This Act applies to all operators.')[0]).toMatch(/does not occur/);  // not word for word
    expect(run('Article 9', 'This Act applies to operators.')[0]).toMatch(/none of the cited parts/);
    expect(run('see the text', 'This Act applies to operators.')[0]).toMatch(/could not be read/);
    fs.rmSync(dir, { recursive: true });
  });
});

describe('evidence is required', () => {
  it('refuses a claim without its article and quotation, a foreign quotation without a translation, and an over-long quotation', async () => {
    const { db } = await setup();
    const rec = await lawRecord(db, 'Evidence Act');
    const r = await importRelease(db, release(rec.id, 'evidence-act', {
      ai_definition: { value: 'present', note: 'Defined somewhere.' },                       // no article, no quotation
      territorial_scope: { value: 'partial', articles: 'Article 2' },                        // no quotation
      risk_tiers: { value: 'unclear', note: '' },                                            // no note
      penalties: { ...PRESENT, quote: 'x'.repeat(QUOTE_MAX + 1) },
      redress: { value: 'not_applicable', note: 'n/a' },                                     // depends on nothing
      sandboxes: { ...PRESENT, structured: { invented: 1 } },
    }));
    expect(r.cells_refused.map((x) => x.provision).sort()).toEqual(['ai_definition', 'penalties', 'redress', 'risk_tiers', 'sandboxes', 'territorial_scope']);
    expect(r.cells_added).toBe(KEYS.length - 6);
    const zh = await lawRecord(db, 'Foreign-language Act');
    const r2 = await importRelease(db, release(zh.id, 'foreign-act', { ai_definition: { ...PRESENT, quote: '本规定自2023年1月10日起施行。' }, penalties: { ...PRESENT, quote: '本规定。', translation: 'These Provisions.' } }, 'zh'));
    expect(r2.cells_refused.map((x) => x.provision)).toEqual(['ai_definition']);
    // the database keeps the same rules, whoever writes
    const ins = (v: string, extra = `NULL, NULL`) => db.query(`INSERT INTO lpm_cells (law_id, codebook_version, provision_key, value, articles, quote, source_url, coded_on, coder, note)
      VALUES ('evidence-act', 1, 'ai_definition', '${v}', ${extra}, 'https://law.example.org/act', '2026-12-01', 'x', NULL)`);
    await expect(ins('present')).rejects.toThrow(/lpm_evidence_required/);
    await expect(ins('absent')).rejects.toThrow(/lpm_note_required/);
    await expect(ins('absent', `NULL, 'words without an article'`)).rejects.toThrow(/lpm_quote_has_article|lpm_note_required/);
  });

  it('never creates a law record and never overwrites a cell', async () => {
    const { db } = await setup();
    const r = await importRelease(db, release('00000000-0000-4000-8000-000000000000', 'ghost-act'));
    expect(r.laws_added).toBe(0);
    expect(r.laws_skipped[0]!.law).toBe('ghost-act');
    const rec = await lawRecord(db, 'Twice Act');
    await importRelease(db, release(rec.id, 'twice-act'));
    const again = await importRelease(db, release(rec.id, 'twice-act', { ai_definition: PRESENT }));
    expect(again).toMatchObject({ laws_added: 0, laws_existing: 1, cells_added: 0, cells_existing: KEYS.length });
    expect((await db.query<{ value: string }>(`SELECT value FROM lpm_cells WHERE law_id = 'twice-act' AND provision_key = 'ai_definition'`)).rows[0]!.value).toBe('absent');
  });
});

describe('approval gate and public API', () => {
  it('shows nothing until a person approves; then only approved cells of public laws', async () => {
    const ctx = await setup();
    const { db, call } = ctx;
    const rec = await lawRecord(db, 'Gate Act');
    await importRelease(db, release(rec.id, 'gate-act', { ai_definition: PRESENT, penalties: { ...PRESENT, articles: 'Article 9', quote: 'A fine of up to EUR 1 000 may be imposed.', structured: { max_amount: 1000, currency: 'EUR' } } }));
    const json = async (p: string) => { const r = await call('GET', '/v1/law-provisions' + p); return { status: r.status, body: await r.json() as any }; };

    // candidates only: nothing public
    expect((await json('/meta')).body).toMatchObject({ wording: 'draft', cells: 0, laws: [] });
    expect((await json('/matrix')).body.laws).toEqual([]);
    expect((await json('/laws/gate-act/provisions')).status).toBe(404);
    expect((await json('/meta')).body.notice).toMatch(/not legal advice/);

    // a system step cannot approve; the database refuses a published cell without a staff account
    const ids = (await db.query<{ id: string; provision_key: string }>(`SELECT id::text, provision_key FROM lpm_cells WHERE law_id = 'gate-act'`)).rows;
    const idOf = (k: string) => ids.find((x) => x.provision_key === k)!.id;
    await expect(decideCells(db, [idOf('ai_definition')], 'approve', { kind: 'system', name: 'collector' })).rejects.toMatchObject({ code: 'person_required' });
    await expect(db.query(`UPDATE lpm_cells SET state = 'published' WHERE id = $1`, [idOf('ai_definition')])).rejects.toThrow(/lpm_published_by_a_person/);

    // the area: advisors are refused (Advisory firewall); an editor reviews
    expect((await (await staffCaller(ctx, 'advisor'))('GET', '/law-provisions')).status).toBe(403);
    const editor = await staffCaller(ctx, 'editor', 'Eva Editor');
    const over = await (await editor('GET', '/law-provisions')).json() as any;
    expect(over.totals).toMatchObject({ laws: 1, cells: KEYS.length, candidate: KEYS.length, published: 0, expected: KEYS.length });
    expect(over.laws[0]).toMatchObject({ id: 'gate-act', title: 'Gate Act', missing: 0 });
    expect(over.codebook.problems).toEqual([]);

    // reject needs a reason
    expect((await editor('POST', '/law-provisions/cells/decide', { ids: [idOf('sandboxes')], decision: 'reject' })).status).toBe(400);
    expect((await editor('POST', '/law-provisions/cells/decide', { ids: [idOf('sandboxes')], decision: 'reject', reason: 'Article 12 was missed.' })).status).toBe(200);
    const done = await (await editor('POST', '/law-provisions/cells/decide', { ids: [idOf('ai_definition'), idOf('penalties'), idOf('risk_tiers'), idOf('sandboxes')], decision: 'approve' })).json() as any;
    expect(done).toEqual({ done: 3, skipped: 1 });   // the rejected cell is not approved by a bulk action

    const m = (await json('/matrix')).body;
    expect(m.laws.map((l: any) => l.id)).toEqual(['gate-act']);
    expect(m.laws[0]).toMatchObject({ title: 'Gate Act', record_id: rec.id, cells_published: 3, record_page: `/intelligence-hub/record/?id=${rec.id}` });
    expect(Object.keys(m.cells['gate-act']).sort()).toEqual(['ai_definition', 'penalties', 'risk_tiers']);
    expect(m.cells['gate-act'].penalties).toMatchObject({ value: 'present', articles: 'Article 9', quote: 'A fine of up to EUR 1 000 may be imposed.', structured: { max_amount: 1000, currency: 'EUR' }, coded_on: '2026-12-01', under_recheck: false });
    expect(JSON.stringify(m)).not.toMatch(/Eva Editor|review_note|approved_by|Article 12 was missed/);   // nothing internal
    expect(m.provisions.length).toBe(KEYS.length);

    // filters; unknown values are refused
    expect(Object.keys((await json('/matrix?provisions=penalties')).body.cells['gate-act'])).toEqual(['penalties']);
    expect((await json('/matrix?theme=governance')).body.provisions.every((p: any) => p.theme === 'governance')).toBe(true);
    expect((await json('/matrix?laws=other-act')).body.laws).toEqual([]);
    expect((await json('/matrix?provisions=nonsense')).status).toBe(400);

    // one law, by its key, by the Law & Standards record id and by the record's public key
    for (const ref of ['gate-act', rec.id, rec.public_key]) expect((await json(`/laws/${ref}/provisions`)).body.cells.length, ref).toBe(3);
    // one provision across laws; a law without an approved cell for it shows null
    const p = (await json('/provisions/penalties')).body;
    expect(p.provision.label).toBe('Penalties');
    expect(p.laws[0].cell.value).toBe('present');
    expect((await json('/provisions/sandboxes')).body.laws[0].cell).toBeNull();
    expect((await json('/provisions/nope')).status).toBe(404);
    expect((await json('/codebook')).body.provisions.length).toBe(KEYS.length);

    // CSV: the notice, one row per approved cell, formula-safe
    const csv = await (await call('GET', '/v1/law-provisions/matrix.csv')).text();
    expect(csv).toMatch(/not legal advice/);
    expect(csv.trim().split('\r\n').length).toBe(2 + 3);

    // unpublishing a cell, or the law record leaving publication, removes it from the public side at once
    await editor('POST', '/law-provisions/cells/decide', { ids: [idOf('risk_tiers')], decision: 'unpublish', reason: 'Under correction.' });
    expect((await json('/meta')).body.cells).toBe(2);
    await db.query(`UPDATE intel_records SET state = 'archived' WHERE id = $1`, [rec.id]);
    expect((await json('/meta')).body).toMatchObject({ cells: 0, laws: [] });
    expect((await json('/laws/gate-act/provisions')).status).toBe(404);
    await db.query(`UPDATE intel_records SET state = 'published' WHERE id = $1`, [rec.id]);

    // the owner's switch
    expect((await editor('PUT', '/law-provisions/public-api', { on: false })).status).toBe(403);
    const owner = await staffCaller(ctx, 'super_admin');
    expect((await owner('PUT', '/law-provisions/public-api', { on: false })).status).toBe(200);
    expect((await json('/matrix')).status).toBe(404);
    expect((await json('/codebook')).body).toEqual({ error: 'not_published' });
  });

  it('a person corrects a cell: rules kept, version and trail written', async () => {
    const ctx = await setup();
    const rec = await lawRecord(ctx.db, 'Edit Act');
    await importRelease(ctx.db, release(rec.id, 'edit-act'));
    const editor = await staffCaller(ctx, 'editor', 'Eva Editor');
    const law = await (await editor('GET', '/law-provisions/laws/edit-act')).json() as any;
    const cell = law.cells.find((c: any) => c.provision_key === 'transparency_users');
    expect(cell).toMatchObject({ value: 'absent', state: 'candidate', version: 1 });
    expect((await editor('PUT', `/law-provisions/cells/${cell.id}`, { value: 'present' })).status).toBe(400);   // no article, no quotation
    const ok = await (await editor('PUT', `/law-provisions/cells/${cell.id}`, { value: 'present', articles: 'Article 3', quote: 'An operator shall inform the person concerned.', reason: 'Article 3 was missed.' })).json() as any;
    expect(ok.cell).toMatchObject({ value: 'present', version: 2, state: 'candidate', coder: 'Eva Editor' });
    const h = (await (await editor('GET', `/law-provisions/cells/${cell.id}/history`)).json() as any).history;
    expect(h.map((x: any) => x.action)).toEqual(['edited', 'imported']);
    expect(h[0]).toMatchObject({ actor: 'Eva Editor', actor_kind: 'person', note: 'Article 3 was missed.' });
    expect(h[0].fields.map((f: any) => f.field).sort()).toEqual(['articles', 'quote', 'value']);
    expect((await editor('GET', '/law-provisions/laws/none')).status).toBe(404);
  });
});

describe('re-check when the Law & Standards record changes', () => {
  it('flags the date cells for a date change, every cell for a change of status or a linked amendment; a person clears the flag', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const rec = await lawRecord(db, 'Recheck Act');
    const other = await lawRecord(db, 'Unrelated Act');
    await importRelease(db, release(rec.id, 'recheck-act', { entry_into_force: { ...PRESENT, articles: 'Article 20', quote: 'This Act enters into force on 1 January 2026.', structured: { date: '2026-01-01' } } }));
    await importRelease(db, release(other.id, 'unrelated-act'));
    const editor = await staffCaller(ctx, 'editor', 'Eva Editor');
    const all = (await db.query<{ id: string }>(`SELECT id::text FROM lpm_cells WHERE law_id = 'recheck-act'`)).rows.map((r) => r.id);
    await editor('POST', '/law-provisions/cells/decide', { ids: all, decision: 'approve' });
    const flagged = async (law = 'recheck-act') => (await db.query<{ provision_key: string }>(`SELECT provision_key FROM lpm_cells WHERE law_id = $1 AND recheck ORDER BY provision_key`, [law])).rows.map((r) => r.provision_key);

    // a field the matrix does not depend on: nothing
    await db.query(`UPDATE intel_records SET summary = 'A new summary.' WHERE id = $1`, [rec.id]);
    expect(await flagged()).toEqual([]);

    // a date: the two date provisions only, with the reason; the cell stays public and says it is under re-check
    await db.query(`UPDATE intel_records SET in_force_on = '2026-06-01' WHERE id = $1`, [rec.id]);
    expect(await flagged()).toEqual(['application_dates', 'entry_into_force']);
    const reason = (await db.query<{ recheck_reason: string }>(`SELECT recheck_reason FROM lpm_cells WHERE law_id = 'recheck-act' AND provision_key = 'entry_into_force'`)).rows[0]!.recheck_reason;
    expect(reason).toMatch(/in force \(2026-01-01 → 2026-06-01\)/);
    const pub = await (await ctx.call('GET', '/v1/law-provisions/laws/recheck-act/provisions')).json() as any;
    expect(pub.cells.find((c: any) => c.provision === 'entry_into_force')).toMatchObject({ value: 'present', under_recheck: true });
    expect(pub.cells.find((c: any) => c.provision === 'penalties').under_recheck).toBe(false);
    const over = await (await editor('GET', '/law-provisions')).json() as any;
    expect(over.laws.find((l: any) => l.id === 'recheck-act')).toMatchObject({ record_changed: true, cells: { recheck: 2, published: KEYS.length } });
    expect(over.totals.recheck).toBe(2);

    // the person reads the cells again and clears the flag: the record's fields become the new baseline
    const two = (await db.query<{ id: string }>(`SELECT id::text FROM lpm_cells WHERE law_id = 'recheck-act' AND recheck`)).rows.map((r) => r.id);
    expect(await (await editor('POST', '/law-provisions/cells/decide', { ids: two, decision: 'recheck_done', reason: 'Read against the gazette of 1 June.' })).json()).toEqual({ done: 2, skipped: 0 });
    expect(await flagged()).toEqual([]);
    expect((await (await editor('GET', '/law-provisions')).json() as any).laws.find((l: any) => l.id === 'recheck-act')).toMatchObject({ record_changed: false, recheck_at: null });
    const trail = (await db.query<{ action: string; actor_kind: string }>(`SELECT action, actor_kind FROM lpm_cell_history WHERE cell_id = $1 ORDER BY id`, [two[0]])).rows;
    expect(trail.map((t) => t.action)).toEqual(['imported', 'approved', 'recheck_flagged', 'recheck_cleared']);
    expect(trail[2]!.actor_kind).toBe('system');

    // a change of status: every cell of that law, and of no other law
    await db.query(`UPDATE intel_records SET status = 'repealed' WHERE id = $1`, [rec.id]);
    expect((await flagged()).length).toBe(KEYS.length);
    expect(await flagged('unrelated-act')).toEqual([]);
    await editor('POST', '/law-provisions/cells/decide', { ids: all, decision: 'recheck_done' });

    // an amending act linked in Law & Standards: every cell of the amended law
    const amending = await lawRecord(db, 'Amending Act 2027');
    await db.query(`INSERT INTO intel_relationships (from_id, to_id, type) VALUES ($1, $2, 'refers_to')`, [other.id, rec.id]);
    expect(await flagged()).toEqual([]);
    await db.query(`INSERT INTO intel_relationships (from_id, to_id, type) VALUES ($1, $2, 'amends')`, [amending.id, rec.id]);
    expect((await flagged()).length).toBe(KEYS.length);
    expect((await db.query<{ recheck_reason: string }>(`SELECT recheck_reason FROM lpm_laws WHERE id = 'recheck-act'`)).rows[0]!.recheck_reason).toMatch(/amends this law was linked: Amending Act 2027/);
  });
});

describe('first-release approval (owner decision of 1 Dec 2026)', () => {
  it('approves only cells the independent check confirmed, unchanged since the import; the rest stays in review', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const rec = await lawRecord(db, 'First Release Act');
    const rel = release(rec.id, 'first-act', { ai_definition: PRESENT, penalties: { ...PRESENT, articles: 'Article 9', quote: 'A fine may be imposed.' }, sandboxes: { ...PRESENT, articles: 'Article 12', quote: 'A sandbox is set up.' } });
    rel.changed_since_independent_check = ['first-act/sandboxes', 'first-act/redress'];
    await importRelease(db, rel);
    const confirmed = KEYS.map((k) => ({ law: 'first-act', provision_key: k, coder_value: k === 'ai_definition' || k === 'penalties' || k === 'sandboxes' ? 'present' : 'absent', your_value: 'absent', agree: true as boolean, rechecked: false }));
    const set = (k: string, o: object) => Object.assign(confirmed.find((c) => c.provision_key === k)!, o);
    set('ai_definition', { your_value: 'present' }); set('penalties', { your_value: 'present' }); set('sandboxes', { your_value: 'present' });
    set('risk_tiers', { agree: false });                                   // held by the checker
    set('registration', { coder_value: 'present', your_value: 'present' }); // confirmed with another value than the cell has
    set('redress', { rechecked: true });                                   // changed after the check, re-checked
    // a person changed one cell after the import: it no longer equals the release file
    const editor = await staffCaller(ctx, 'editor', 'Eva Editor');
    const cell = (await db.query<{ id: string }>(`SELECT id::text FROM lpm_cells WHERE law_id = 'first-act' AND provision_key = 'penalties'`)).rows[0]!;
    await editor('PUT', `/law-provisions/cells/${cell.id}`, { note: 'Corrected by a person.' });

    const dry = await approveFirstRelease(db, rel, confirmed, { confirm: false });
    expect(dry).toMatchObject({ dry_run: true, cells: KEYS.length, would_approve: KEYS.length - 4 });
    expect((await db.query(`SELECT 1 FROM lpm_cells WHERE state = 'published'`)).rows.length).toBe(0);
    expect((await db.query(`SELECT 1 FROM staff_users WHERE email = $1`, [FIRST_RELEASE_ACCOUNT.email])).rows.length).toBe(0);

    const r = await approveFirstRelease(db, rel, confirmed, { confirm: true });
    expect(r.approved).toBe(KEYS.length - 4);
    expect(Object.fromEntries(r.stay_in_review.map((x) => [x.cell.split('/')[1], x.reason]))).toEqual({
      risk_tiers: 'not confirmed by the independent check', registration: 'the independent check confirmed a different value',
      sandboxes: 'changed after the independent check and not re-checked', penalties: 'changed after its import: a person approves a change' });
    const states = Object.fromEntries((await db.query<{ provision_key: string; state: string; approved_by_name: string | null }>(`SELECT provision_key, state, approved_by_name FROM lpm_cells WHERE law_id = 'first-act'`)).rows.map((x) => [x.provision_key, x]));
    for (const k of ['risk_tiers', 'registration', 'sandboxes', 'penalties']) expect(states[k]!.state, k).toBe('candidate');
    expect(states.redress).toEqual({ provision_key: 'redress', state: 'published', approved_by_name: FIRST_RELEASE_ACCOUNT.name });
    // the account is named for what it is, cannot sign in, and the trail and the activity log say what happened
    const acc = (await db.query<{ name: string; active: boolean; password_hash: string; role: string }>(`SELECT name, active, password_hash, role FROM staff_users WHERE email = $1`, [FIRST_RELEASE_ACCOUNT.email])).rows[0]!;
    expect(acc).toEqual({ name: 'aipolicy first release — AI-checked', active: false, password_hash: '!', role: 'reviewer' });
    expect((await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-request': '1' }, body: JSON.stringify({ email: FIRST_RELEASE_ACCOUNT.email, password: '!' }) })).status).not.toBe(200);
    const trail = (await db.query<{ actor: string; note: string }>(`SELECT h.actor, h.note FROM lpm_cell_history h JOIN lpm_cells c ON c.id = h.cell_id WHERE c.provision_key = 'redress' AND h.action = 'approved'`)).rows[0]!;
    expect(trail.actor).toBe(FIRST_RELEASE_ACCOUNT.name);
    expect(trail.note).toMatch(/independent AI check/);
    const log = (await db.query<{ action: string; detail: any }>(`SELECT action, detail FROM admin_audit WHERE target = 'first-act' AND actor_name = $1`, [FIRST_RELEASE_ACCOUNT.name])).rows[0]!;
    expect(log.action).toMatch(/first-release approval \(27 cells\)/);
    expect(log.detail.left_in_review.sort()).toEqual(['first-act/penalties', 'first-act/registration', 'first-act/risk_tiers', 'first-act/sandboxes']);
    // running it again approves nothing more
    expect((await approveFirstRelease(db, rel, confirmed, { confirm: true })).approved).toBe(0);
  });
});
