// M3.17–M3.20 Standards Implementation Tracker on the observatory scaffold.
// The rules under test: a standard's publication is not its adoption; an adoption, use, certification or conformity claim
// only with a source naming the adopting body and its own words quoted; never inferred that an organisation complies or
// implements; a harmonised or referenced status in law only with the official reference (and the link to the Law &
// Standards record proposed, confirmed by a person); versions are separate; our own words never say that something
// "complies" — in code and in the database (migration 135). Nothing is public without a person; candidates come from an
// Official Journal act in the document store, algorithm register entries and the Commission's AI Act standardisation page by
// written rules (no AI). No network: the connector reads a trimmed real Commission page (CC BY 4.0) through a fake fetcher.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import {
  STANDARDS_IMPLEMENTATION, matchStandards, ojActKey, candidatesOfAct, candidatesOfEntry, actDate, instrumentsNamed, prepareStandards, collectForStandards, linkStandardsSources,
  scheduleStandardsCollection, proposeAllLinks, upsertCatalogue, CATALOGUE,
} from '../src/modules/datasets/standards-implementation/index.js';
import { EVALUATIONS } from '../src/modules/datasets/evaluations/index.js';
import { createRecord, publishRecord, updateRecord, checklist, loadRecord, type Actor } from '../src/modules/observatory/store.js';
import type { FullRecord } from '../src/modules/observatory/types.js';
import { syncRegistry } from '../src/modules/sources/sync.js';
import { syncReview } from '../src/modules/review/sync.js';
import { syncVersions } from '../src/modules/publishing/versions.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { runQualityReport } from '../src/jobs/quality-report.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const FIX = (f: string) => fs.readFileSync(new URL(`./fixtures/standards/${f}`, import.meta.url), 'utf8');
const NOW = new Date('2026-11-23T12:00:00Z');
const PAGE = 'https://digital-strategy.ec.europa.eu/en/policies/ai-act-standardisation';

async function person(db: Db): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test person','analyst','x',false) RETURNING id`,
    [`p-${Math.random().toString(16).slice(2)}@staff.test`])).rows[0]!.id;
  return { name: 'Test person', kind: 'person', staffId: id };
}
const ENTRY = 'https://register.example.org/entries/sample-reader';
const ACT = 'https://law.example.org/oj/sample-decision-2026-1';
const COMPLETE = {
  title: 'Sample municipality — use of WCAG 2.2 stated in its algorithm register entry for a sample reader (sample)', country: 'NL',
  summary: 'The register entry of the sample municipality states that its sample reading tool is designed to WCAG 2.2 level AA. The entry is the municipality’s own statement; the tracker does not check the tool.',
  standard_reference: 'WCAG 2.2', standard_id: 'w3c-wcag-2.2', standard_title: 'Web Content Accessibility Guidelines (WCAG) 2.2', standard_body: 'World Wide Web Consortium (W3C)', standard_kind: 'web_standard',
  standard_scope: 'general_standard', version_status: 'stated', standard_version: '2.2', version_source: ENTRY, text_access: 'free',
  evidence_type: 'public_sector_application', evidence_basis: 'person', adoption_status: 'stated_applied',
  adopting_body_name: 'Sample municipality', adopting_body_kind: 'public_body', adopter_source: ENTRY, adopter_basis: 'person',
  evidence_text: 'The reader is designed to WCAG 2.2 A and AA (sample).', evidence_source: ENTRY,
  organisation_name: 'Sample municipality', system_name: 'Sample reader', sector: 'public_administration', status_as_of: '2026-11-01',
};
const SOURCES = [{ url: ENTRY, title: 'Register entry (sample)', publisher: 'Sample register', source_type: 'official_register', role: 'establishes_status', ok: true }];
const asFull = (o: Record<string, unknown>): FullRecord => ({ id: 'ST-00000000', dataset: 'standards-implementation', record_type: 'std_adoptions', state: 'candidate', pub_state: 'draft', title: '', summary: '', sources: [], events: [], links: [], claims: [], ...o } as FullRecord);

function fetcherFor(log: string[] = []) {
  return (async (url: string) => {
    log.push(url);
    if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nDisallow: /en/newsletters/*\n', { status: 200 });
    if (url === PAGE) return new Response(FIX('ec-ai-act-standardisation.html'), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    return new Response('no', { status: 404 });
  }) as any;
}

/** Register entries as the Algorithm Register holds them (sample rows with real field shapes). */
async function registerEntries(db: Db) {
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now()) ON CONFLICT DO NOTHING`);
  for (const [id, owner] of [['nl-algoritmeregister', 'BZK'], ['us-federal-ai-inventory-2025', 'OMB'], ['es-pv-catalogo-algoritmos', 'Euskadi']])
    await db.query(`INSERT INTO algo_sources (id, name, owner, kind, url, ingested, refresh_mode) VALUES ($1,$1,$2,'official_register','https://register.example.org/' || $1,true,'automatic') ON CONFLICT DO NOTHING`, [id, owner]);
  const auth = 'E-AUTH-00000000A1';
  await db.query(`INSERT INTO ent_entities (id, type, name, country, origin, created_by) VALUES ($1,'AUTH','Gemeente Voorbeeld','NL','admin','test') ON CONFLICT DO NOTHING`, [auth]);
  const rows: [string, string, string, string, string, string, string, string][] = [
    ['ALG-NL1', 'nl-algoritmeregister', 'NL', 'Gemeente Voorbeeld', 'Voorleessoftware', 'legal_basis_original', 'WCAG 2.2 A en AA (https://www.w3.org/TR/WCAG22/) | Wet digitale overheid', ENTRY],
    ['ALG-US1', 'us-federal-ai-inventory-2025', 'US', 'Sample Department', 'Sample assistant', 'description_original',
      'What problem is the AI intended to solve?: Summaries. Model documentation and provenance support auditability and align with federal AI risk-management frameworks, including NIST AI RMF 1.0.', 'https://register.example.org/ALG-US1'],
    ['ALG-ES1', 'es-pv-catalogo-algoritmos', 'ES', 'Departamento ejemplo', 'Algoritmo ejemplo', 'notes', 'Tipo de algoritmo: predictivo; risk measurement procedure: Norma EN ISO 14971; contact: someone@example.org', 'https://register.example.org/ALG-ES1'],
    ['ALG-NL2', 'nl-algoritmeregister', 'NL', 'Gemeente Ander', 'Fotomatrix', 'legal_basis_original', 'Baseline Informatiebeveiliging Overheid (https://wetten.overheid.nl/BWBR0043146/)', 'https://register.example.org/ALG-NL2'],
  ];
  for (const [id, src, jur, body, name, field, text, url] of rows)
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, impact_assessment, ${field}, first_seen, last_seen)
      VALUES ($1,'system',$2,$1,$3, now(),$4,'national',$5,$6,'not_stated',$7,'s1','s1')`, [id, src, url, jur, body, name, text]);
  await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, ordinal, raw_value, name, role, match, confidence) VALUES ($1,'algo_systems','ALG-NL1','public_body',0,'Gemeente Voorbeeld','Gemeente Voorbeeld','public_body','same_name','medium')`, [auth]);
  return { auth };
}
const OJ_URL = 'https://eur-lex.europa.eu/eli/dec_impl/2026/2274/oj';
/** An Official Journal act as the document store holds it after a Law & Standards verification, and the Law & Standards records. */
async function officialAct(db: Db) {
  const doc = (await db.query<{ id: string }>(`INSERT INTO doc_documents (url, url_key, title, collection_method, retrieval_state) VALUES ($1, aip_url_key($1), 'Implementing decision - 2026/2274 - EN - EUR-Lex', 'verification_check', 'retrieved') RETURNING id::text AS id`, [OJ_URL])).rows[0]!.id;
  const passages = [
    'Commission Implementing Decision (EU) 2026/2274 of 12 October 2026 on the harmonised standards for high-risk AI systems drafted in support of Regulation (EU) 2024/1689 of the European Parliament and of the Council',
    'The reference of the harmonised standard for high-risk AI systems drafted in support of Regulation (EU) 2024/1689, listed in the Annex to this Decision, is hereby published in the Official Journal of the European Union .',
    'EN 18286:2026 Artificial intelligence – Quality management system for EU AI Act regulatory purposes',
    'This Decision shall enter into force on the day of its publication in the Official Journal of the European Union .',
  ];
  for (const [i, t] of passages.entries()) await db.query(`INSERT INTO doc_passages (document_id, char_start, text, origin_table, origin_id, origin_part) VALUES ($1::uuid, $2, $3, 'test', 'oj', $4)`, [doc, i * 300, t, String(i)]);
  const law = async (title: string, url: string | null, subtype = 'law') => (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, official_url, state, published_at) VALUES ('legal', $1, 'EU', $2, $3, 'published', now()) RETURNING id::text AS id`, [subtype, title, url])).rows[0]!.id;
  const aiAct = await law('Artificial Intelligence Act (Regulation (EU) 2024/1689)', 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj');
  const std = await law('Harmonised standards for the AI Act (CEN-CENELEC JTC 21), incl. prEN 18286 quality management system', 'https://digital-strategy.ec.europa.eu/en/policies/ai-act-standardisation', 'standard');
  await db.query(`INSERT INTO intel_evidence (record_id, field, claim, url) VALUES ($1::uuid, 'record', 'the act publishing the reference', $2)`, [std, OJ_URL]);
  const jtc = await law('CEN-CENELEC JTC 21 harmonised standards for the EU AI Act', null, 'standard');
  const rmf = await law('NIST AI Risk Management Framework (AI RMF 1.0) and profiles', 'https://www.nist.gov/itl/ai-risk-management-framework', 'standard');
  const other = await law('Digital Omnibus on AI (Regulation (EU) 2026/1744 amending the AI Act)', 'https://eur-lex.europa.eu/eli/reg/2026/1744/oj');
  return { doc, aiAct, std, jtc, rmf, other };
}

describe('the rules: publication is not adoption; claims name their body; recognition with the official reference; versions separate; never "complies"', () => {
  it('the database refuses a claim without its body, source and words, recognition without the official reference, mixed versions, certification without its certifier, and "complies"', async () => {
    const { db } = await setup();
    await upsertCatalogue(db);
    const r = await createRecord(db, STANDARDS_IMPLEMENTATION, { key: 'test:rules', fields: { title: 'Sample body — sample standard named in a register entry (sample)', country: 'NL', standard_reference: 'WCAG 2.2' } }, SYSTEM);
    expect(r.id).toMatch(/^ST-[0-9A-F]{8}$/);
    expect(await loadRecord(db, STANDARDS_IMPLEMENTATION, r.id)).toMatchObject({ adoption_status: 'not_determined', text_access: 'not_stated', adopting_body_name: null, version_status: null });
    const u = (sql: string) => db.query(`UPDATE std_adoptions SET ${sql} WHERE id = $1`, [r.id]);
    // a claim needs its kind of evidence, the body a source names, the source and the quoted words
    await expect(u(`adoption_status = 'stated_applied', adopting_body_name = 'Sample body', adopter_source = 'https://e.example/', evidence_text = 'Designed to WCAG 2.2 AA.', evidence_source = 'https://e.example/'`)).rejects.toThrow(/std_publication_is_not_adoption/);   // no kind of evidence
    await expect(u(`adoption_status = 'stated_applied', evidence_type = 'public_sector_application'`)).rejects.toThrow(/std_claim_names_its_adopter/);
    await expect(u(`adopting_body_name = 'Sample body'`)).rejects.toThrow(/std_adopter_has_its_source/);
    await expect(u(`adoption_status = 'stated_applied', evidence_type = 'public_sector_application', adopting_body_name = 'Sample body', adopter_source = 'https://e.example/'`)).rejects.toThrow(/std_claim_names_its_adopter/);   // no words quoted
    await u(`adoption_status = 'stated_applied', evidence_type = 'public_sector_application', adopting_body_name = 'Sample body', adopter_source = 'https://e.example/', evidence_text = 'Designed to WCAG 2.2 AA.', evidence_source = 'https://e.example/'`);
    // the body that publishes a standard does not adopt or apply it by publishing it
    await expect(u(`standard_body = 'sample body '`)).rejects.toThrow(/std_publication_is_not_adoption/);
    // recognition in law only with the official reference (act, address, source)
    await expect(u(`adoption_status = 'stated_referenced'`)).rejects.toThrow(/std_recognition_with_official_reference/);
    await expect(u(`recognition_kind = 'harmonised_reference_published', official_reference = 'Sample decision'`)).rejects.toThrow(/std_recognition_with_official_reference/);
    await u(`adoption_status = 'stated_referenced', recognition_kind = 'referenced_in_law', official_reference = 'Sample Act, section 3', official_reference_url = 'https://law.example/act', official_reference_source = 'https://law.example/act'`);
    // versions are separate: a stated version with its source; a catalogue entry only of the stated version
    await expect(u(`version_status = 'stated', standard_version = '2.2'`)).rejects.toThrow(/std_version_stated_with_source/);
    await expect(u(`version_status = 'not_stated', standard_version = '2.2'`)).rejects.toThrow(/std_version_stated_with_source/);
    await expect(u(`standard_id = 'w3c-wcag-2.2'`)).rejects.toThrow(/std_version_stated_with_source|std_versions_separate/);   // no version stated
    await expect(u(`version_status = 'stated', standard_version = '2.1', version_source = 'https://e.example/', standard_id = 'w3c-wcag-2.2'`)).rejects.toThrow(/std_versions_separate/);
    await u(`version_status = 'stated', standard_version = '2.2', version_source = 'https://e.example/', standard_id = 'w3c-wcag-2.2'`);
    // a certification only with its certifier and source; a quotation is short; a date has its source
    await expect(u(`adoption_status = 'stated_certified'`)).rejects.toThrow(/std_certification_with_certifier|std_recognition_with_official_reference/);
    await expect(u(`certificate_reference = 'C-1'`)).rejects.toThrow(/std_certification_with_certifier/);
    await expect(u(`evidence_text = repeat('x', 1501)`)).rejects.toThrow(/std_quote_is_short/);
    await expect(u(`effective_on = '2026-01'`)).rejects.toThrow(/std_date_has_its_source/);
    // our own words never say that something complies; other observatories are not affected by the trigger
    const t = (sql: string) => db.query(`UPDATE obs_records SET ${sql} WHERE id = $1`, [r.id]);
    await expect(t(`summary = 'The reader complies with WCAG 2.2.'`)).rejects.toThrow(/std_never_says_complies/);
    await expect(t(`title = 'Sample tool is compliant with ISO/IEC 42001 (sample)'`)).rejects.toThrow(/std_never_says_complies/);
    await expect(t(`summary = 'The system conforms to the harmonised standard.'`)).rejects.toThrow(/std_never_says_complies/);
    await t(`summary = 'The register entry states that the reader is designed to WCAG 2.2 AA. A harmonised standard gives a presumption of conformity under the law.'`);
    const e = await createRecord(db, EVALUATIONS, { key: 'test:ev', fields: { title: 'Sample audit of a tool that complies with a sample rule (sample)', country: 'GB' } }, SYSTEM);
    expect(e.id).toMatch(/^EV-/);
  });

  it('the checklist blocks "complies", an adoption in our words without a claim, an unsourced body or reference; warns about keyword rules; shows the standing note', async () => {
    const { db } = await setup();
    await upsertCatalogue(db);
    const p = await person(db);
    const r = await createRecord(db, STANDARDS_IMPLEMENTATION, { key: 'test:ck', fields: COMPLETE, sources: SOURCES }, SYSTEM);
    const rec = (await loadRecord(db, STANDARDS_IMPLEMENTATION, r.id))!;
    let items = checklist(STANDARDS_IMPLEMENTATION, rec);
    for (const id of ['never_complies', 'claim_recorded', 'no_inferred_adoption', 'publication_not_adoption', 'adopter_source', 'evidence_quoted', 'official_reference', 'version_source', 'certification_source', 'status_source'])
      expect(items.find((x) => x.id === id), id).toMatchObject({ ok: true });
    expect(items.find((x) => x.id === 'notes')!.text).toMatch(/what Sample municipality states about WCAG 2\.2 \(version 2\.2\).*publication is not its adoption.*does not show that anyone complies/);
    await updateRecord(db, STANDARDS_IMPLEMENTATION, r.id, { fields: { adopter_source: 'https://elsewhere.example/a', evidence_basis: 'keyword_rule' } }, p);
    items = checklist(STANDARDS_IMPLEMENTATION, (await loadRecord(db, STANDARDS_IMPLEMENTATION, r.id))!);
    expect(items.find((x) => x.id === 'adopter_source')).toMatchObject({ ok: false, blocking: true });
    expect(items.find((x) => x.id === 'type_rule')).toMatchObject({ ok: false, warn: true });
    // pure checks
    const noClaim = checklist(STANDARDS_IMPLEMENTATION, asFull({ title: 'X', summary: 'The ministry has adopted ISO/IEC 42001.', adoption_status: 'not_determined' }));
    expect(noClaim.find((x) => x.id === 'no_inferred_adoption')).toMatchObject({ ok: false, blocking: true });
    expect(noClaim.find((x) => x.id === 'claim_recorded')).toMatchObject({ ok: false, blocking: true });
    expect(checklist(STANDARDS_IMPLEMENTATION, asFull({ title: 'X', summary: 'The system is compliant with the standard.' })).find((x) => x.id === 'never_complies')).toMatchObject({ ok: false, blocking: true });
    const ref = checklist(STANDARDS_IMPLEMENTATION, asFull({ title: 'X', summary: 'Y', adoption_status: 'stated_referenced', recognition_kind: 'referenced_in_law', official_reference: 'Act', official_reference_url: ACT, official_reference_source: ACT }));
    expect(ref.find((x) => x.id === 'official_reference')).toMatchObject({ ok: false, blocking: true });   // the act is not among the sources
    const own = checklist(STANDARDS_IMPLEMENTATION, asFull({ title: 'X', summary: 'Y', adoption_status: 'stated_adopted', adopting_body_name: 'ISO', standard_body: 'ISO', evidence_type: 'national_adoption' }));
    expect(own.find((x) => x.id === 'publication_not_adoption')).toMatchObject({ ok: false, blocking: true });
    const store = checklist(STANDARDS_IMPLEMENTATION, asFull({ title: 'X', summary: 'Y', evidence_text: 'clause 4.1 …', evidence_source: 'https://www.iso.org/standard/1.html' }));
    expect(store.find((x) => x.id === 'not_standard_text')).toMatchObject({ ok: false, warn: true });
    // a person's edit that breaks a rule is refused by the database and leaves no trace
    await expect(updateRecord(db, STANDARDS_IMPLEMENTATION, r.id, { fields: { summary: 'The reader conforms to WCAG 2.2.' } }, p)).rejects.toThrow(/std_never_says_complies/);
    await expect(updateRecord(db, STANDARDS_IMPLEMENTATION, r.id, { fields: { adopting_body_name: null, adopter_source: null, adopting_body_kind: null, adopter_basis: null } }, p)).rejects.toThrow(/std_claim_names_its_adopter/);
    expect((await loadRecord(db, STANDARDS_IMPLEMENTATION, r.id))!.adopting_body_name).toBe('Sample municipality');
  });
});

describe('written rules (no AI): the catalogue, the register entries, the Official Journal act', () => {
  it('finds standards with their version only where the text states it; one catalogue row per version; addresses and laws are not standards', () => {
    expect(CATALOGUE.filter((c) => c.reference === 'WCAG').map((c) => c.version)).toEqual(['2.1', '2.2']);
    expect(CATALOGUE.every((c) => !('text' in c))).toBe(true);
    const m = matchStandards('Aligned with NIST AI RMF 1.0; certified under ISO/IEC 42001:2023 and ISO 42001; designed to WCAG 2.2 AA.');
    expect(m.map((x) => [x.family, x.version, x.row?.id ?? null])).toEqual([['nist-ai-rmf', '1.0', 'nist-ai-100-1-1.0'], ['iso-iec-42001', '2023', 'iso-iec-42001-2023'], ['iso-iec-42001', null, null], ['wcag', '2.2', 'w3c-wcag-2.2']]);
    expect(matchStandards('prEN 18286 entered public enquiry')[0]).toMatchObject({ family: 'en-18286', version: null, row: null });   // a draft is not the published version
    expect(matchStandards('WCAG 2.0 A')[0]).toMatchObject({ version: '2.0', row: null });   // a version without a catalogue row is linked to none
    expect(candidatesOfEntry({ legal_basis_original: 'WCAG 2.2 A en AA (https://www.w3.org/TR/WCAG22/)' }).map((c) => [c.family, c.version])).toEqual([['wcag', '2.2']]);   // the address names nothing
    expect(candidatesOfEntry({ legal_basis_original: 'Baseline Informatiebeveiliging Overheid (https://wetten.overheid.nl/BWBR0043146/)' })).toEqual([]);
    expect(candidatesOfEntry({ notes: 'risk procedure: Norma EN ISO 14971; contact: someone@example.org' })[0]!.segment).not.toContain('someone@example.org');
    expect(ojActKey('https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL_202602274')).toBe('oj:2026/2274');
    expect(ojActKey(OJ_URL)).toBe('oj:2026/2274');
    expect(instrumentsNamed('Commission Implementing Decision (EU) 2026/2274 … in support of Regulation (EU) 2024/1689', 'oj:2026/2274')).toEqual(['oj:2024/1689']);
    expect(actDate('Commission Implementing Decision (EU) 2026/2274 of 12 October 2026 on …')).toBe('2026-10-12');
    expect(candidatesOfAct(['EN 18286:2026 Artificial intelligence – Quality management system'])).toEqual([]);   // no sentence publishing a reference
  });

  it('seeds candidates with only what the sources state — the act states the reference; a register entry never gets an adopter or a claim; idempotent; links proposed with two signals', async () => {
    const { db } = await setup();
    await registerEntries(db);
    const law = await officialAct(db);
    await syncRegistry(db);
    const r = await prepareStandards(db);
    expect(r.catalogue.total).toBe(CATALOGUE.length);
    expect(r.official_journal).toMatchObject({ acts: 1, created: 1, failed: [] });
    expect(r.algorithm_register).toMatchObject({ entries: 3, created: 3, version_stated: 2, failed: [] });   // WCAG 2.2, NIST AI RMF 1.0, EN ISO 14971 (no version); the BIO line names no catalogue standard
    const recs = (await db.query<any>(`SELECT o.id, o.title, o.state, o.created_by_kind, o.origin, o.origin_ref, o.country, o.review_note, x.* FROM obs_records o JOIN std_adoptions x ON x.id = o.id ORDER BY o.origin, o.origin_ref`)).rows;
    expect(recs.every((x) => x.state === 'candidate' && x.created_by_kind === 'system')).toBe(true);
    const oj = recs.find((x) => x.origin === 'seed:official-journal');
    expect(oj).toMatchObject({ country: 'EU', standard_reference: 'EN 18286:2026', standard_id: 'en-18286-2026', standard_version: '2026', version_status: 'stated', evidence_type: 'legal_recognition',
      adoption_status: 'stated_referenced', recognition_kind: 'harmonised_reference_published', official_reference_url: OJ_URL, adopting_body_name: 'European Commission', evidence_source: OJ_URL });
    expect(oj.official_reference).toMatch(/^Commission Implementing Decision \(EU\) 2026\/2274 of 12 October 2026/);
    expect(oj.evidence_text).toMatch(/is hereby published in the Official Journal/);
    const reg = recs.filter((x) => x.origin === 'seed:algorithm-register');
    expect(reg.map((x) => x.origin_ref)).toEqual(['ALG-ES1', 'ALG-NL1', 'ALG-US1']);
    // nothing inferred: never an adopting body, never a claim; the kind by keyword rule; the version only as stated
    expect(reg.every((x) => x.adopting_body_name == null && x.adoption_status === 'not_determined' && x.evidence_type === 'public_sector_application' && x.evidence_basis === 'keyword_rule')).toBe(true);
    expect(reg.find((x) => x.origin_ref === 'ALG-NL1')).toMatchObject({ standard_reference: 'WCAG 2.2', standard_id: 'w3c-wcag-2.2', version_status: 'stated', organisation_name: 'Gemeente Voorbeeld', organisation_entity_id: 'E-AUTH-00000000A1' });
    expect(reg.find((x) => x.origin_ref === 'ALG-ES1')).toMatchObject({ standard_reference: 'EN ISO 14971', standard_id: null, version_status: null, standard_version: null });
    expect(reg.find((x) => x.origin_ref === 'ALG-ES1').evidence_text).not.toContain('@');
    expect(reg.find((x) => x.origin_ref === 'ALG-US1').review_note).toMatch(/never assumed from the organisation/);
    // links: register entry (seed origin), the standard's own record (same standard + shared document / same version), the law (number + address)
    const links = (await db.query<any>(`SELECT l.record_id, l.target_type, l.target_id, l.relation, l.basis, l.state FROM obs_links l JOIN obs_records o ON o.id = l.record_id WHERE o.dataset = 'standards-implementation'`)).rows;
    expect(links.every((l) => l.state === 'proposed')).toBe(true);
    expect(links.filter((l) => l.target_type === 'algo_systems')).toHaveLength(3);
    const ojLinks = links.filter((l) => l.record_id === oj.id).map((l) => [l.target_id, l.relation, l.basis]).sort();
    expect(ojLinks).toEqual([[law.aiAct, 'REFERENCED_IN_LAW', 'shared_entity_and_name'], [law.std, 'CONCERNS_STANDARD', 'shared_source_document']].sort());   // JTC 21 record: one signal; the omnibus: not named
    const us = reg.find((x) => x.origin_ref === 'ALG-US1');
    expect(links.filter((l) => l.record_id === us.id && l.target_type === 'intel_records').map((l) => [l.target_id, l.relation])).toEqual([[law.rmf, 'CONCERNS_STANDARD']]);   // the same version 1.0
    await expect(db.query(`UPDATE obs_links SET state = 'confirmed' WHERE record_id = $1`, [oj.id])).rejects.toThrow(/obs_links_confirmed_by_a_person/);
    // idempotent; the shared layers: review queue, versions, quality; candidates never in the search index
    const again = await prepareStandards(db);
    expect(again.official_journal).toMatchObject({ created: 0, existing: 1 });
    expect(again.algorithm_register).toMatchObject({ created: 0, existing: 3 });
    expect((await proposeAllLinks(db)).standards.proposed).toBe(0);
    expect((await syncReview(db)).stats.observatory_standards_implementation).toMatchObject({ open: 4 });
    expect((await syncVersions(db)).reconciliation.every((x) => x.ok)).toBe(true);
    expect((await runQualityReport(db)).stats.std_adoptions.records).toBe(4);
    expect((await db.query(`SELECT 1 FROM search_documents WHERE doc_type = 'standards-implementation'`)).rows.length).toBe(0);
    // a person confirms a link
    const p = await person(db);
    const rec = (await loadRecord(db, STANDARDS_IMPLEMENTATION, oj.id))!;
    await updateRecord(db, STANDARDS_IMPLEMENTATION, oj.id, { fields: {}, links: rec.links.map((l) => ({ ...l, state: 'confirmed' })) }, p);
    expect((await db.query<any>(`SELECT DISTINCT state, confirmed_by FROM obs_links WHERE record_id = $1`, [oj.id])).rows).toEqual([{ state: 'confirmed', confirmed_by: 'Test person' }]);
  });
});

describe('collection from the Commission’s AI Act standardisation page (generic connector, saved response)', () => {
  it('registers free public sources only; collects the Official Journal links into candidates with only what the page states; one act never twice', async () => {
    const { db } = await setup();
    await syncRegistry(db);
    const l = await linkStandardsSources(db);
    expect(l.missing.filter((m) => !m.startsWith('nl-') && !m.startsWith('us-') && !m.startsWith('es-') && !m.startsWith('gb-') && !m.startsWith('fi-') && !m.startsWith('au-') && !m.startsWith('eu-jrc') && m !== 'uk-atrs')).toEqual([]);
    const src = (await db.query<any>(`SELECT s.id, s.access, s.enabled, l.collect FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'standards-implementation' ORDER BY s.id`)).rows;
    expect(src.filter((x) => x.collect).map((x) => x.id)).toEqual(['eu-ec-ai-act-standardisation']);
    for (const id of ['int-iso-standards-texts', 'int-iec-standards-texts', 'eu-cen-cenelec-standards-texts']) expect(src.find((x) => x.id === id)).toMatchObject({ access: 'not_collected_paid', collect: false, enabled: false });
    expect(src.find((x) => x.id === 'eu-cen-cenelec-catalogue')).toMatchObject({ access: 'not_collected_robots', enabled: false });
    expect(src.find((x) => x.id === 'int-iso-catalogue')).toMatchObject({ access: 'not_collected_robots', enabled: false });
    await expect(collectForStandards(db, 'int-iso-standards-texts', { fetcher: fetcherFor() })).rejects.toThrow();
    await expect(collectForStandards(db, 'int-etsi-sai', { fetcher: fetcherFor() })).rejects.toThrow(/collection is off/);
    const log: string[] = [];
    const a = await collectForStandards(db, 'eu-ec-ai-act-standardisation', { fetcher: fetcherFor(log), now: NOW });
    expect(a).toMatchObject({ ok: true, items: 1, matched: 1, created: 1, failed: [] });   // the link pattern keeps only the Official Journal act
    expect(log.some((u) => u.includes('eur-lex'))).toBe(false);   // the act itself is not fetched
    const rec = (await db.query<any>(`SELECT o.title, o.state, o.country, o.key, o.review_note, x.* FROM obs_records o JOIN std_adoptions x ON x.id = o.id`)).rows;
    expect(rec).toHaveLength(1);
    expect(rec[0]).toMatchObject({ state: 'candidate', country: 'EU', key: 'collected:eu-ec-ai-act-standardisation:oj:2026/2274', evidence_type: 'legal_recognition', evidence_basis: 'keyword_rule',
      adoption_status: 'not_determined', recognition_kind: null, standard_reference: null, adopting_body_name: null });
    expect(rec[0].title).toBe('European Commission — Commission Implementing Decision (EU) 2026/2274');
    expect(rec[0].review_note).toMatch(/publication is not its adoption/);
    expect(await collectForStandards(db, 'eu-ec-ai-act-standardisation', { fetcher: fetcherFor(), now: NOW })).toMatchObject({ created: 0, existing: 1 });
    expect(await scheduleStandardsCollection(db)).toMatchObject({ sources: 0 });
    expect((await scheduleStandardsCollection(db, { all: true })).sources).toBe(1);
  });

  it('an act already cited by a record (under its ELI address) is not collected again from its OJ L address', async () => {
    const { db } = await setup();
    await syncRegistry(db);
    await linkStandardsSources(db);
    await officialAct(db);
    await prepareStandards(db);
    const a = await collectForStandards(db, 'eu-ec-ai-act-standardisation', { fetcher: fetcherFor(), now: NOW });
    expect(a).toMatchObject({ ok: true, matched: 1, created: 0, already_cited: 1 });
  });
});

describe('the publication rule and the public API (listed by migration 136)', () => {
  it('a system cannot publish; a person publishes from review; the public API states the rules; listed; exports behind the reader gate with two licences; rollback', async () => {
    const ctx = await setup();
    await upsertCatalogue(ctx.db);
    const r = await createRecord(ctx.db, STANDARDS_IMPLEMENTATION, { key: 'test:pub', fields: COMPLETE, sources: SOURCES }, SYSTEM);
    await expect(publishRecord(ctx.db, STANDARDS_IMPLEMENTATION, r.id, SYSTEM)).rejects.toMatchObject({ code: 'person_required' });
    await expect(ctx.db.query(`UPDATE obs_records SET state = 'published', published_at = now() WHERE id = $1`, [r.id])).rejects.toThrow(/obs_published_by_a_person/);
    const analyst = await staffCaller(ctx, 'analyst');
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/observatories/standards-implementation/records')).status).toBe(403);
    expect((await ctx.call('GET', `/v1/standards-implementation/records/${r.id}`)).status).toBe(404);
    const bad = await analyst('PUT', `/observatories/standards-implementation/records/${r.id}`, { fields: { adopter_source: null } });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as any).message).toMatch(/never assumed|names/);
    const comp = await analyst('PUT', `/observatories/standards-implementation/records/${r.id}`, { fields: { summary: 'The reader complies with WCAG 2.2.' } });
    expect(comp.status).toBe(400);
    expect(((await comp.json()) as any).message).toMatch(/never say that something complies/);
    expect((await analyst('POST', '/observatories/standards-implementation/prepare', {})).status).toBe(403);   // admins only
    expect((await analyst('POST', `/observatories/standards-implementation/records/${r.id}/submit`, {})).status).toBe(200);
    expect((await analyst('POST', `/observatories/standards-implementation/records/${r.id}/publish`, { acknowledge: true })).status).toBe(200);
    const body = await (await ctx.call('GET', `/v1/standards-implementation/records/${r.id}`)).json() as any;
    expect(body).toMatchObject({ id: r.id, standard_reference: 'WCAG 2.2', standard_version: '2.2', adopting_body_name: 'Sample municipality',
      labels: { adoption_status: 'Use stated by the body', evidence_type: 'Use stated by a public body', version_status: 'Stated by the source', text_access: 'Text free to read' } });
    expect(body.definitions.adoption_status).toMatch(/does not check how, or whether the system meets it/);
    expect(body.selection_basis).toBeUndefined();
    expect(body.review_note).toBeUndefined();
    const list = await (await ctx.call('GET', '/v1/standards-implementation/records?adoption_status=stated_applied')).json() as any;
    expect(list.total).toBe(1);
    expect(list.facets.evidence_type.find((x: any) => x.code === 'public_sector_application').n).toBe(1);
    expect((await ctx.call('GET', '/v1/standards-implementation/records?adoption_status=complies')).status).toBe(400);
    expect(((await (await ctx.call('GET', '/v1/standards-implementation/meta')).json()) as any).wording).toBe('approved');   // owner's instruction of 18 Nov 2026, evening
    const m = JSON.stringify(await (await ctx.call('GET', '/v1/standards-implementation/methodology')).json());
    expect(m).toMatch(/publication is not its adoption/);
    expect(m).toMatch(/never reproduces the text of a standard/);
    expect(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => d.id)).toContain('standards-implementation');
    expect((await ctx.callAnon('GET', '/v1/standards-implementation/export.csv')).status).toBe(401);   // free with a reader account (owner decision 4 of 8 Dec 2026)
    expect((await ctx.call('GET', '/v1/standards-implementation/export.csv')).status).toBe(200);
    expect(await (await ctx.call('GET', '/v1/standards-implementation/export.csv')).text()).toContain(r.id);
    const json = await (await ctx.call('GET', '/v1/standards-implementation/export.json')).json() as any;   // licence and citation on top, two licences per record
    expect(json.licence).toBeTruthy();
    expect(JSON.stringify(json)).toContain(r.id);
    expect(json.fields.map((f: any) => f.label)).toEqual(expect.arrayContaining(["Licence of aipolicy's work", 'Licence of the source content']));
    expect(json.records[0]).toHaveProperty('source_licence');
    expect((await ctx.db.query(`SELECT 1 FROM reader_downloads WHERE database = 'standards-implementation'`)).rows.length).toBe(2);
    expect((await ctx.db.query(`SELECT doc_id FROM search_documents WHERE doc_type = 'standards-implementation'`)).rows).toEqual([{ doc_id: r.id }]);
    expect((await syncSearch(ctx.db)).reconciliation.every((x) => x.ok)).toBe(true);
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'standards-implementation'`);   // a planned dataset may not be public
    expect((await ctx.call('GET', '/v1/standards-implementation/meta')).status).toBe(404);
  });
});
