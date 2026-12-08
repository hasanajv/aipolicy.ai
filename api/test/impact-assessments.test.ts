// M3.9–M3.12 AI Impact Assessment Registry on the observatory scaffold.
// The rules under test: an assessment documents, it never certifies (our own words may not say a system is lawful,
// safe or compliant: checklist + database trigger); a risk or impact level is never inferred (only as the document
// states it, with its source; a level copied from the Register's extraction blocks publication until a person checks
// it); a planned or required assessment is not a completed one (no date, level or conclusion before completion; every
// stated status with its source); contents quoted or "not stated", never inferred — in code and in the database
// (migration 105). Nothing is public without a person; candidates come from the Algorithm Register and Canada's Open
// Government Portal by written rules (no AI); links to register entries are proposed with two
// signals and confirmed only by a person. No network: the connector reads a saved, trimmed real response
// (test/fixtures/impact-assessments, licence stated in the file) through a fake fetcher.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { IMPACT_ASSESSMENTS, candidatesOf, collectForAssessments, linkAssessmentSources, prepareAssessments, proposeRegisterLinks, publishedAssessment, scheduleAssessmentCollection, typeByRule } from '../src/modules/datasets/impact-assessments/index.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';
import { createRecord, publishRecord, updateRecord, checklist, loadRecord, rejectByDecision, type Actor } from '../src/modules/observatory/store.js';
import type { FullRecord } from '../src/modules/observatory/types.js';
import { syncRegistry } from '../src/modules/sources/sync.js';
import { syncReview } from '../src/modules/review/sync.js';
import { syncVersions } from '../src/modules/publishing/versions.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { runQualityReport } from '../src/jobs/quality-report.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const FIX = (f: string) => fs.readFileSync(new URL(`./fixtures/impact-assessments/${f}`, import.meta.url), 'utf8');
const NOW = new Date('2026-11-18T12:00:00Z');

async function person(db: Db): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test person','analyst','x',false) RETURNING id`,
    [`p-${Math.random().toString(16).slice(2)}@staff.test`])).rows[0]!.id;
  return { name: 'Test person', kind: 'person', staffId: id };
}
const DOC = 'https://agency.example/aia/triage-results.pdf';
const REG = 'https://register.example/entries/42';
const COMPLETE = {
  title: 'Sample agency — algorithmic impact assessment of a triage tool (sample)', country: 'CA', assessment_type: 'algorithmic_impact', type_basis: 'stated_by_source', legal_framework: 'ca_directive_adm',
  summary: 'The sample agency published the results of its algorithmic impact assessment of a tool that sorts applications for review. The document describes the risks it examined and the measures it plans.',
  completion_status: 'completed', completion_basis: 'person', completion_source_url: DOC, assessed_on: '2026-05', published_on: '2026-06-01', authority_name: 'Sample agency',
  ai_system_name: 'Sample triage tool', document_url: DOC, document_availability: 'published', risk_level_stated: 'Impact Level: 2', risk_level_scheme: 'Canada AIA impact levels', risk_level_source: DOC, risk_level_basis: 'checked_in_document',
  risks_status: 'stated', risks_text: 'Risk that applications are sorted inconsistently (sample).', risks_source: DOC, affected_groups_status: 'not_stated', consultation_status: 'not_stated',
  mitigation_status: 'not_stated', oversight_status: 'stated', oversight_text: 'An officer reviews every application the tool flags (sample).', oversight_source: DOC, monitoring_status: 'not_stated',
  sector: 'migration', status_as_of: '2026-11-01',
};
const SOURCES = [
  { url: DOC, title: 'AIA results (sample)', publisher: 'Sample agency', source_type: 'assessment_document', role: 'establishes_status', ok: true, quote: 'Impact Level: 2 (sample)' },
  { url: REG, title: 'Register entry (sample)', publisher: 'Sample register', source_type: 'official_register', role: 'supporting', ok: true },
];
const asFull = (o: Record<string, unknown>): FullRecord => ({ id: 'IA-00000000', dataset: 'impact-assessments', record_type: 'ia_assessments', state: 'candidate', pub_state: 'draft', title: '', summary: '', sources: [], events: [], links: [], claims: [], ...o } as FullRecord);

function fetcherFor(log: string[] = []) {
  return (async (url: string) => {
    log.push(url);
    if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nDisallow: /admin/\n', { status: 200 });
    if (url.startsWith('https://open.canada.ca/data/api/3/action/package_search')) return new Response(FIX('ckan-aia.json'), { headers: { 'content-type': 'application/json' } });
    return new Response('no', { status: 404 });
  }) as any;
}

/** Register sources and entries, as the Algorithm Register holds them (sample rows with real-looking field shapes). */
async function registerEntries(db: Db) {
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now()) ON CONFLICT DO NOTHING`);
  for (const [id, owner] of [['ca-aia-open-government', 'Federal institutions'], ['us-federal-ai-inventory-2025', 'OMB'], ['nl-algoritmeregister', 'BZK'], ['fr-odap-inventaire', 'ODAP'], ['uk-atrs', 'DSIT']])
    await db.query(`INSERT INTO algo_sources (id, name, owner, kind, url, ingested, refresh_mode) VALUES ($1,$1,$2,'official_register','https://register.example.org/' || $1,true,'automatic') ON CONFLICT DO NOTHING`, [id, owner]);
  const auth = 'E-AUTH-00000000C1';
  await db.query(`INSERT INTO ent_entities (id, type, name, country, origin, created_by) VALUES ($1,'AUTH','Sample Border Agency','CA','admin','test') ON CONFLICT DO NOTHING`, [auth]);
  const rows: [string, string, string, string, string, string, string | null, string | null, string | null][] = [
    // id, source, jurisdiction, body, name, detail, risk label, notes, entry url
    ['ALG-CA1', 'ca-aia-open-government', 'CA', 'Sample Border Agency', 'Algorithmic Impact Assessment - Sample Traveller Indicator',
      'Algorithmic Impact Assessment (Directive on Automated Decision-Making), results document: https://open.canada.ca/data/dataset/aaaa1111-0000-4000-8000-000000000001/resource/r1/download/aia-en.pdf | Other published documents: Peer Review of the Sample Traveller Indicator (https://open.canada.ca/data/dataset/aaaa1111-0000-4000-8000-000000000001/resource/r2/download/peer-review-en.pdf)',
      'Impact Level: 2', 'Entry = one AIA dataset on the Open Government Portal. AIA dataset first published 2026-08-14.', 'https://open.canada.ca/data/en/dataset/aaaa1111-0000-4000-8000-000000000001'],
    ['ALG-US1', 'us-federal-ai-inventory-2025', 'US', 'Sample Department', 'Sample case triage model', 'Privacy Impact Assessment (PIA) link: https://www.dept.example.gov/pia/sample-pia.pdf', null, null, null],
    ['ALG-US2', 'us-federal-ai-inventory-2025', 'US', 'Sample Department', 'Sample benefits screening',
      'AI impact assessment completed: Yes\nPre-deployment testing conducted: Yes\nIndependent review: Internal Independent Review\nOngoing monitoring: Yes - Monitoring Established', null, null, null],
    ['ALG-US3', 'us-federal-ai-inventory-2025', 'US', 'Sample Department', 'Sample document reader', 'Privacy Impact Assessment (PIA) link: To be posted on https://www.dept.example.gov/pia/index.html, pending OCIO action', null, null, null],
    ['ALG-NL1', 'nl-algoritmeregister', 'NL', 'Gemeente Voorbeeld', 'Voorbeeld documentscanner', 'Data Protection Impact Assessment (DPIA) (https://www.autoriteitpersoonsgegevens.nl/themas/dpia) | Opvraagbaar via privacy@voorbeeld.example', null, null, null],
    ['ALG-NL2', 'nl-algoritmeregister', 'NL', 'Gemeente Voorbeeld', 'Voorbeeld chatbot', 'Data Protection Impact Assessment (DPIA) | De gemeente voert een DPIA uit om de impact van de oplossing te toetsen.', null, null, null],
    ['ALG-FR1', 'fr-odap-inventaire', 'FR', 'Organisme exemple', 'Algorithme exemple', 'AIPD publique : Non (mais réalisée)', null, null, null],
    ['ALG-UK1', 'uk-atrs', 'GB', 'Sample council', 'Sample email sorter', 'An equality impact assessment will be carried out if this model were to be used.', null, null, null],
  ];
  for (const [id, src, jur, body, name, detail, risk, notes, url] of rows)
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, impact_assessment, impact_assessment_detail, src_risk_label, notes, first_seen, last_seen)
      VALUES ($1,'system',$2,$1,$3, now(),$4,'national',$5,$6,'yes',$7,$8,$9,'s1','s1')`, [id, src, url ?? `https://register.example/${id}`, jur, body, name, detail, risk, notes]);
  await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, impact_assessment, impact_assessment_detail, first_seen, last_seen, withdrawn_at)
    VALUES ('ALG-OLD','system','us-federal-ai-inventory-2025','ALG-OLD','https://register.example/old', now(),'US','national','Sample Department','Retired tool','yes','Privacy Impact Assessment (PIA) link: https://www.dept.example.gov/pia/old.pdf','s1','s1', now())`);
  await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, ordinal, raw_value, name, role, match, confidence) VALUES ($1,'algo_systems','ALG-CA1','public_body',0,'Sample Border Agency','Sample Border Agency','public_body','same_name','medium')`, [auth]);
  return { auth };
}

describe('the rules: an assessment is not proof; a level is never inferred; planned is not completed', () => {
  it('the database refuses results before completion, a status or level without its source, an unquoted conclusion, contents without status, and certifying words', async () => {
    const { db } = await setup();
    const r = await createRecord(db, IMPACT_ASSESSMENTS, { key: 'test:planned', fields: { title: 'Sample city — DPIA of a parking chatbot (sample)', country: 'NL', assessment_type: 'dpia' } }, SYSTEM);
    expect(r.id).toMatch(/^IA-[0-9A-F]{8}$/);
    const rec = (await loadRecord(db, IMPACT_ASSESSMENTS, r.id))!;
    expect(rec).toMatchObject({ completion_status: 'not_stated', document_availability: 'not_stated', risk_level_stated: null, risks_status: null });
    const u = (sql: string) => db.query(`UPDATE ia_assessments SET ${sql} WHERE id = $1`, [r.id]);
    await expect(u(`assessed_on = '2026-01'`)).rejects.toThrow(/ia_planned_is_not_completed/);
    await expect(u(`completion_status = 'planned'`)).rejects.toThrow(/ia_status_has_its_source/);
    await u(`completion_status = 'planned', completion_source_url = 'https://city.example/plan'`);
    await expect(u(`risk_level_stated = 'High', risk_level_source = 'https://x.example/', risk_level_basis = 'checked_in_document'`)).rejects.toThrow(/ia_planned_is_not_completed/);   // a plan has no level
    await expect(u(`conclusion_stated = 'No high risks.', conclusion_source = 'https://x.example/'`)).rejects.toThrow(/ia_planned_is_not_completed/);
    await u(`completion_status = 'completed', completion_source_url = 'https://city.example/dpia.pdf'`);
    await expect(u(`risk_level_stated = 'High'`)).rejects.toThrow(/ia_risk_level_never_inferred/);
    await expect(u(`risk_level_stated = 'High', risk_level_source = 'https://x.example/'`)).rejects.toThrow(/ia_risk_level_never_inferred/);   // no basis
    await expect(u(`risk_level_scheme = 'Levels I–IV'`)).rejects.toThrow(/ia_risk_level_never_inferred/);
    await u(`risk_level_stated = 'High', risk_level_source = 'https://city.example/dpia.pdf', risk_level_basis = 'checked_in_document'`);
    await expect(u(`conclusion_stated = 'No high residual risk.'`)).rejects.toThrow(/ia_conclusion_quoted_with_source/);
    await expect(u(`document_availability = 'published'`)).rejects.toThrow(/ia_document_with_address/);
    await expect(u(`document_url = 'https://city.example/dpia.pdf'`)).rejects.toThrow(/ia_document_with_address/);   // an address only for a published document
    await expect(u(`reviewer_name = 'Sample review board'`)).rejects.toThrow(/ia_reviewer_has_its_source/);
    await expect(u(`risks_text = 'Profiling of residents.'`)).rejects.toThrow(/ia_contents_never_inferred/);
    await expect(u(`risks_status = 'stated', risks_text = 'Profiling of residents.'`)).rejects.toThrow(/ia_contents_never_inferred/);
    await u(`risks_status = 'stated', risks_text = 'Profiling of residents.', risks_source = 'https://city.example/dpia.pdf'`);
    // our own words never certify; other observatories are not affected by the trigger
    const t = (sql: string, id = r.id) => db.query(`UPDATE obs_records SET ${sql} WHERE id = $1`, [id]);
    await expect(t(`summary = 'The DPIA shows the chatbot is compliant with the GDPR.'`)).rejects.toThrow(/ia_documents_never_certifies/);
    await expect(t(`title = 'Chatbot deemed safe (sample)'`)).rejects.toThrow(/ia_documents_never_certifies/);
    await t(`summary = 'The city published a DPIA of its parking chatbot. The regulator later found the processing was not lawful.'`);   // a finding against is not a certification
    const e = await createRecord(db, ENFORCEMENT, { key: 'test:enf', fields: { title: 'Sample court finds tool is lawful (sample)', procedural_status: 'final_decision' } }, SYSTEM);
    expect(e.id).toMatch(/^EN-/);
  });

  it('the checklist blocks certifying words, an unchecked level, results before completion, sources not on the record; warns about rule-based kinds and wording', async () => {
    const { db } = await setup();
    const p = await person(db);
    const r = await createRecord(db, IMPACT_ASSESSMENTS, { key: 'test:ck', fields: { ...COMPLETE, risk_level_basis: 'register_extract' }, sources: SOURCES }, SYSTEM);
    let items = checklist(IMPACT_ASSESSMENTS, (await loadRecord(db, IMPACT_ASSESSMENTS, r.id))!);
    expect(items.find((x) => x.id === 'risk_level')).toMatchObject({ ok: false, blocking: true });
    expect(items.find((x) => x.id === 'risk_level')!.text).toMatch(/check it in the document/);
    for (const id of ['not_certification', 'planned_not_completed', 'status_source', 'completion_source', 'document_source', 'content_risks', 'content_oversight']) expect(items.find((x) => x.id === id)).toMatchObject({ ok: true });
    expect(items.find((x) => x.id === 'notes')!.text).toMatch(/does not show that the system is lawful, safe or fair/);
    await updateRecord(db, IMPACT_ASSESSMENTS, r.id, { fields: { risk_level_basis: 'checked_in_document', type_basis: 'keyword_rule', oversight_source: 'https://elsewhere.example/x' } }, p);
    items = checklist(IMPACT_ASSESSMENTS, (await loadRecord(db, IMPACT_ASSESSMENTS, r.id))!);
    expect(items.find((x) => x.id === 'risk_level')).toMatchObject({ ok: true });
    expect(items.find((x) => x.id === 'content_oversight')).toMatchObject({ ok: false, blocking: true });   // its source is not among the record's sources
    expect(items.find((x) => x.id === 'type_rule')).toMatchObject({ ok: false, warn: true });
    // the same rules as pure functions (words the database would refuse anyway; planned wording on a "completed" record)
    const cert = checklist(IMPACT_ASSESSMENTS, asFull({ title: 'X', summary: 'The assessment shows the system is safe.', completion_status: 'not_stated' }));
    expect(cert.find((x) => x.id === 'not_certification')).toMatchObject({ ok: false, blocking: true });
    const plan = checklist(IMPACT_ASSESSMENTS, asFull({ title: 'X', summary: 'An equality impact assessment will be carried out.', completion_status: 'completed', completion_source_url: DOC }));
    expect(plan.find((x) => x.id === 'planned_wording')).toMatchObject({ ok: false, warn: true });
    const done = checklist(IMPACT_ASSESSMENTS, asFull({ title: 'X', summary: 'A DPIA was completed in 2025.', completion_status: 'not_stated' }));
    expect(done.find((x) => x.id === 'done_wording')).toMatchObject({ ok: false, warn: true });
    expect(done.find((x) => x.id === 'notes')!.text).toMatch(/Not stated as completed/);
    // a person's edit that breaks a rule is refused by the database and leaves no trace
    await expect(updateRecord(db, IMPACT_ASSESSMENTS, r.id, { fields: { completion_status: 'planned' } }, p)).rejects.toThrow(/ia_planned_is_not_completed/);
    expect((await loadRecord(db, IMPACT_ASSESSMENTS, r.id))!.completion_status).toBe('completed');
  });
});

describe('candidates from the Algorithm Register (written rules, no AI)', () => {
  it('reads the kind by keyword rules and the document only where the source labels it', () => {
    expect(typeByRule('Data Protection Impact Assessment (DPIA)')).toBe('dpia');
    expect(typeByRule('Impact Assessment Mensenrechten en Algoritmes (IAMA)')).toBe('fundamental_rights');
    expect(typeByRule('Privacy Impact Assessment (PIA) link:')).toBe('privacy_impact');
    expect(typeByRule('DPIA uitgevoerd')).toBe('dpia');                  // "DPIA" is not "PIA"
    expect(typeByRule('Equality impact assessment and DPIA completed')).toBe('dpia');   // first rule that matches, in the written order
    expect(typeByRule('A preliminary PSED has been completed')).toBe('equality');
    expect(typeByRule('Risks were reviewed')).toBeNull();
    const ca = candidatesOf({ source_id: 'ca-aia-open-government', impact_assessment_detail: 'Algorithmic Impact Assessment (Directive on Automated Decision-Making), results document: https://x.example/aia.pdf | Other published documents: Peer Review (https://x.example/peer.pdf)' });
    expect(ca).toHaveLength(1);
    expect(ca[0]).toMatchObject({ url: 'https://x.example/aia.pdf', document: true, type: 'algorithmic_impact', typeStated: true, extra: [{ url: 'https://x.example/peer.pdf' }] });
    const pending = candidatesOf({ source_id: 'us-federal-ai-inventory-2025', impact_assessment_detail: 'Privacy Impact Assessment (PIA) link: To be posted on https://x.example/pia/, pending' });
    expect(pending[0]).toMatchObject({ document: false, pending: true });
    const uk = candidatesOf({ source_id: 'uk-atrs', impact_assessment_detail: 'DPIAs conducted.\nhttps://blog.example/a\nhttps://blog.example/b' });
    expect(uk).toHaveLength(1);                                          // one candidate per entry for unlabelled addresses
    expect(uk[0]).toMatchObject({ document: false, extra: [{ url: 'https://blog.example/b' }] });
    expect(candidatesOf({ source_id: 'uk-atrs', impact_assessment_detail: 'A DPIA was completed.' })).toEqual([]);   // free text without an address: left for a person
  });

  it('seeds candidates with only what the source states, a proposed link to the entry, never a completion or a level that is not stated; idempotent', async () => {
    const { db } = await setup();
    await registerEntries(db);
    await syncRegistry(db);
    const r = await prepareAssessments(db);
    expect(r.algorithm_register).toMatchObject({ considered: 8, created: 6, no_address: 2, failed: [], by_rule: { address_document: 2, address_cited: 2, structured: 2 } });   // UK free text and NL "voert een DPIA uit" are not seeded
    const recs = (await db.query<any>(`SELECT o.id, o.title, o.state, o.created_by_kind, o.origin_ref, o.country, o.review_note, x.* FROM obs_records o JOIN ia_assessments x ON x.id = o.id ORDER BY o.origin_ref`)).rows;
    expect(recs.map((x) => x.origin_ref)).toEqual(['ALG-CA1', 'ALG-FR1', 'ALG-NL1', 'ALG-US1', 'ALG-US2', 'ALG-US3']);
    expect(recs.every((x) => x.state === 'candidate' && x.created_by_kind === 'system')).toBe(true);
    for (const c of ['risks', 'affected_groups', 'consultation', 'mitigation', 'oversight', 'monitoring']) expect(recs.every((x) => x[`${c}_status`] == null && x[`${c}_text`] == null)).toBe(true);
    expect(recs.every((x) => x.conclusion_stated == null && x.reviewer_name == null && x.assessed_on == null)).toBe(true);
    const by = Object.fromEntries(recs.map((x) => [x.origin_ref, x]));
    // Canada: published results (completion stated by the publication), the level copied from the Register with that basis
    expect(by['ALG-CA1']).toMatchObject({ assessment_type: 'algorithmic_impact', type_basis: 'stated_by_source', legal_framework: 'ca_directive_adm', completion_status: 'completed', completion_basis: 'stated_by_source',
      document_availability: 'published', document_url: 'https://open.canada.ca/data/dataset/aaaa1111-0000-4000-8000-000000000001/resource/r1/download/aia-en.pdf', risk_level_stated: 'Impact Level: 2', risk_level_basis: 'register_extract', published_on: '2026-08-14',
      authority_entity_id: 'E-AUTH-00000000C1' });
    const ck = checklist(IMPACT_ASSESSMENTS, (await loadRecord(db, IMPACT_ASSESSMENTS, by['ALG-CA1'].id))!);
    expect(ck.find((x) => x.id === 'risk_level')).toMatchObject({ ok: false, blocking: true });        // a person checks the level in the document
    const caSources = (await db.query<any>(`SELECT url, source_type, role FROM obs_sources WHERE record_id = $1 ORDER BY position`, [by['ALG-CA1'].id])).rows;
    expect(caSources.map((s) => [s.source_type, s.role])).toEqual([['official_register', 'establishes_status'], ['assessment_document', 'supporting'], ['peer_review', 'background']]);
    // US: a labelled PIA link is the document; a structured "completed: Yes" is a completion without a document; "to be posted … pending" is neither
    expect(by['ALG-US1']).toMatchObject({ assessment_type: 'privacy_impact', type_basis: 'stated_by_source', completion_status: 'not_stated', document_availability: 'published', document_url: 'https://www.dept.example.gov/pia/sample-pia.pdf', legal_framework: null });
    expect(by['ALG-US2']).toMatchObject({ assessment_type: 'algorithmic_impact', completion_status: 'completed', completion_source_url: 'https://register.example/ALG-US2', document_availability: 'not_stated', document_url: null });
    expect(by['ALG-US3']).toMatchObject({ completion_status: 'not_stated', document_availability: 'not_stated', document_url: null });
    expect(by['ALG-US3'].review_note).toMatch(/planned or pending assessment/);
    // NL: a guidance page is cited, never taken as the document; the kind by keyword rule; no e-mail address copied
    expect(by['ALG-NL1']).toMatchObject({ assessment_type: 'dpia', type_basis: 'keyword_rule', document_availability: 'not_stated', document_url: null });
    expect(JSON.stringify(recs)).not.toMatch(/privacy@voorbeeld/);
    // FR: "AIPD publique : Non (mais réalisée)" — a DPIA carried out and not published, as the source states
    expect(by['ALG-FR1']).toMatchObject({ assessment_type: 'dpia', completion_status: 'completed', document_availability: 'not_published' });
    // every candidate proposes its register entry (two signals), never confirmed by the seed
    const links = (await db.query<any>(`SELECT record_id, target_id, relation, basis, state FROM obs_links ORDER BY target_id`)).rows;
    expect(links).toHaveLength(6);
    expect(links.every((l) => l.relation === 'ASSESSES' && l.basis === 'seed_origin' && l.state === 'proposed')).toBe(true);
    await expect(db.query(`UPDATE obs_links SET state = 'confirmed' WHERE record_id = $1`, [by['ALG-CA1'].id])).rejects.toThrow(/obs_links_confirmed_by_a_person/);
    // idempotent: nothing new on a second run
    expect((await prepareAssessments(db)).algorithm_register).toMatchObject({ created: 0, existing: 6 });
    // the shared layers: review queue, versions, quality; candidates never in the search index
    expect((await syncReview(db)).stats.observatory_impact_assessments).toMatchObject({ open: 6 });
    expect((await syncVersions(db)).reconciliation.every((x) => x.ok)).toBe(true);
    expect((await runQualityReport(db)).stats.ia_assessments.records).toBe(6);
    expect((await db.query(`SELECT 1 FROM search_documents WHERE doc_type = 'impact-assessments'`)).rows.length).toBe(0);
  });
});

describe('collection from Canada’s Open Government Portal (saved real response)', () => {
  it('registers free public sources only; collects the "aia" collection into candidates with only what the catalogue states; skips the tool itself and addresses already cited', async () => {
    const { db } = await setup();
    await registerEntries(db);
    await syncRegistry(db);
    const l = await linkAssessmentSources(db);
    expect(l.missing.filter((m) => !['us-ct-ai-inventory', 'ca-toronto-ai-register', 'eu-ai-act-database'].includes(m))).toEqual([]);   // three legacy register sources not in this test database
    const src = (await db.query<any>(`SELECT s.id, s.access, s.enabled, l.collect FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'impact-assessments' ORDER BY s.id`)).rows;
    expect(src.filter((x) => x.collect).map((x) => x.id)).toEqual(['ca-open-government-aia-ckan']);
    expect(src.find((x) => x.id === 'int-commercial-ai-assessment-databases')).toMatchObject({ access: 'not_collected_paid', collect: false });
    expect(src.find((x) => x.id === 'us-dhs-privacy-impact-assessments')).toMatchObject({ access: 'not_collected_robots', collect: false });
    expect(src.find((x) => x.id === 'nl-rijksoverheid-dpia')).toMatchObject({ access: 'public', collect: false });
    await expect(collectForAssessments(db, 'int-commercial-ai-assessment-databases', { fetcher: fetcherFor() })).rejects.toThrow();
    await expect(collectForAssessments(db, 'nl-algoritmeregister', { fetcher: fetcherFor() })).rejects.toThrow(/collection is off/);
    // the parser alone: only stated values; the English document; never the JSON questionnaire
    const pkgs = JSON.parse(FIX('ckan-aia.json')).result.results;
    const a = publishedAssessment(pkgs.find((p: any) => p.title.includes('Internal Activity')))!;
    expect(a).toMatchObject({ authority: 'Employment and Social Development Canada', published: '2025-10-21', licence: 'Open Government Licence - Canada', excluded: null });
    expect(a.document!.url).toMatch(/^https:\/\/open\.canada\.ca\/data\/dataset\/.+\.pdf$/);
    expect(publishedAssessment(pkgs.find((p: any) => p.title === 'Algorithmic Impact Assessment'))!.excluded).toMatch(/questionnaire itself/);
    const log: string[] = [];
    const r = await collectForAssessments(db, 'ca-open-government-aia-ckan', { fetcher: fetcherFor(log), now: NOW });
    expect(r).toMatchObject({ ok: true, items: 4, excluded: 1, created: 3, already_cited: 0, failed: [] });
    expect(log.find((u) => u.includes('package_search'))).toMatch(/fq=collection%3Aaia/);
    expect(log.some((u) => /\.json$/.test(u) || u.includes('/download/'))).toBe(false);   // no assessment file is downloaded
    const recs = (await db.query<any>(`SELECT o.title, o.state, o.country, x.* FROM obs_records o JOIN ia_assessments x ON x.id = o.id WHERE o.origin = 'collector:ca-open-government-aia-ckan' ORDER BY o.title`)).rows;
    expect(recs).toHaveLength(3);
    expect(recs.every((x) => x.state === 'candidate' && x.country === 'CA' && x.assessment_type === 'algorithmic_impact' && x.type_basis === 'stated_by_source' && x.legal_framework === 'ca_directive_adm')).toBe(true);
    expect(recs.every((x) => x.completion_status === 'not_stated' && x.risk_level_stated == null && x.conclusion_stated == null && x.document_availability === 'published')).toBe(true);
    expect(recs.find((x) => x.title.includes('Passport'))).toMatchObject({ authority_name: 'Immigration, Refugees and Citizenship Canada', published_on: '2025-08-20' });
    expect(JSON.stringify(recs)).not.toMatch(/@/);
    // the response was stored as a document of its source; a second run creates nothing; the scheduler sees it was just collected
    expect((await db.query(`SELECT 1 FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id WHERE d.url LIKE 'https://open.canada.ca/data/api/3/action/package_search%'`)).rows.length).toBeGreaterThan(0);
    // owner decision B6 (24 Nov 2026): metadata and checksum only, never a copy (the responses carry contact e-mails)
    expect((await db.query<any>(`SELECT DISTINCT v.storage_policy, v.storage_path FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id WHERE d.url LIKE 'https://open.canada.ca/data/api/3/action/package_search%'`)).rows)
      .toEqual([{ storage_policy: 'metadata_only', storage_path: null }]);
    expect(await collectForAssessments(db, 'ca-open-government-aia-ckan', { fetcher: fetcherFor(), now: NOW })).toMatchObject({ created: 0, existing: 3 });
    expect(await scheduleAssessmentCollection(db)).toMatchObject({ sources: 0 });
    expect((await scheduleAssessmentCollection(db, { all: true })).sources).toBe(1);
  });

  it('a dataset already seeded from the Algorithm Register is not collected twice', async () => {
    const { db } = await setup();
    await registerEntries(db);
    await db.query(`UPDATE algo_systems SET entry_url = 'https://open.canada.ca/data/en/dataset/b8a34d1b-d27f-4506-973c-d2ea2f68c623' WHERE id = 'ALG-CA1'`);   // the real CBSA dataset of the fixture
    await syncRegistry(db);
    await prepareAssessments(db);
    const r = await collectForAssessments(db, 'ca-open-government-aia-ckan', { fetcher: fetcherFor(), now: NOW });
    expect(r).toMatchObject({ created: 2, already_cited: 1, excluded: 1 });
  });
});

describe('relationships: two signals, proposed, confirmed only by a person', () => {
  it('proposes assessment → register entry with the same organisation and a shared document or system name; one signal proposes nothing', async () => {
    const { db } = await setup();
    const { auth } = await registerEntries(db);
    const p = await person(db);
    const mk = (key: string, f: Record<string, unknown>, sources: any[] = []) => createRecord(db, IMPACT_ASSESSMENTS, { key, fields: { country: 'CA', assessment_type: 'algorithmic_impact', ...f }, sources }, p);
    const a = await mk('t:a', { title: 'Same body, same document (sample)', authority_name: 'Sample Border Agency', authority_entity_id: auth }, [{ url: 'https://open.canada.ca/data/en/dataset/aaaa1111-0000-4000-8000-000000000001', source_type: 'official_register' }]);
    const b = await mk('t:b', { title: 'Same body only (sample)', authority_name: 'Sample Border Agency', authority_entity_id: auth, ai_system_name: 'Another tool' });
    const c = await mk('t:c', { title: 'Same name, other country (sample)', country: 'CA', authority_name: 'Sample Department', ai_system_name: 'Sample case triage model' });
    const d = await mk('t:d', { title: 'Same name and system (sample)', country: 'US', authority_name: 'sample department', ai_system_name: 'Sample Case Triage Model' });
    const r = await proposeRegisterLinks(db);
    expect(r.proposed).toBe(2);
    const links = (await db.query<any>(`SELECT record_id, target_id, basis, state, note FROM obs_links WHERE relation = 'ASSESSES' ORDER BY record_id`)).rows;
    expect(links.map((l) => [l.record_id, l.target_id, l.basis]).sort()).toEqual([[a.id, 'ALG-CA1', 'shared_source_document'], [d.id, 'ALG-US1', 'shared_entity_and_name']].sort());
    expect(links.every((l) => l.state === 'proposed' && /two signals/.test(l.note))).toBe(true);
    expect([b.id, c.id].some((id) => links.some((l) => l.record_id === id))).toBe(false);
    expect((await proposeRegisterLinks(db)).proposed).toBe(0);   // idempotent
    // a person confirms in the editor
    const rec = (await loadRecord(db, IMPACT_ASSESSMENTS, a.id))!;
    await updateRecord(db, IMPACT_ASSESSMENTS, a.id, { fields: {}, links: rec.links.map((l) => ({ ...l, state: 'confirmed' })) }, p);
    expect((await db.query<any>(`SELECT state, confirmed_by FROM obs_links WHERE record_id = $1`, [a.id])).rows[0]).toEqual({ state: 'confirmed', confirmed_by: 'Test person' });
  });
});

describe('the publication rule and the public API (listed by migration 125)', () => {
  it('a candidate rejected by a recorded decision (owner decision 17) is kept with its reason, never deleted; a published record cannot be rejected this way', async () => {
    const ctx = await setup();
    const r = await createRecord(ctx.db, IMPACT_ASSESSMENTS, { key: 'test:reject-by-decision', fields: COMPLETE, sources: SOURCES }, SYSTEM);
    await expect(rejectByDecision(ctx.db, IMPACT_ASSESSMENTS, r.id, { by: 'import (test)', reason: ' ', reference: 'test' })).rejects.toMatchObject({ code: 'reason_required' });
    const out = await rejectByDecision(ctx.db, IMPACT_ASSESSMENTS, r.id, { by: 'import (test)', reason: 'Out of scope: the linked document does not assess this system.', reference: 'decision file line 1' });
    expect(out).toMatchObject({ state: 'rejected', unchanged: false });
    const row = (await ctx.db.query<any>(`SELECT state, state_reason FROM obs_records WHERE id = $1`, [r.id])).rows[0];
    expect(row).toMatchObject({ state: 'rejected', state_reason: 'Out of scope: the linked document does not assess this system.' });
    const h = (await ctx.db.query<any>(`SELECT actor, actor_kind, action, note FROM obs_history WHERE record_id = $1 ORDER BY id DESC LIMIT 1`, [r.id])).rows[0];
    expect(h).toMatchObject({ actor: 'import (test)', actor_kind: 'system', action: 'rejected' });
    expect(h.note).toContain('decision file line 1');
    expect((await rejectByDecision(ctx.db, IMPACT_ASSESSMENTS, r.id, { by: 'import (test)', reason: 'again', reference: 'x' })).unchanged).toBe(true);   // idempotent
    expect((await ctx.call('GET', `/v1/impact-assessments/records/${r.id}`)).status).toBe(404);
    // a record published once and withdrawn to review by an audit becomes unpublished (not rejected), with the reason
    const w = await createRecord(ctx.db, IMPACT_ASSESSMENTS, { key: 'test:reject-withdrawn', fields: COMPLETE, sources: SOURCES }, SYSTEM);
    await ctx.db.query(`UPDATE obs_records SET state = 'in_review', first_published_at = now() - interval '1 day' WHERE id = $1`, [w.id]);
    expect(await rejectByDecision(ctx.db, IMPACT_ASSESSMENTS, w.id, { by: 'import (test)', reason: 'Duplicate of a published record.', reference: 'decision file line 2' })).toMatchObject({ state: 'unpublished', unchanged: false });
    expect((await ctx.db.query<any>(`SELECT state, state_reason FROM obs_records WHERE id = $1`, [w.id])).rows[0]).toEqual({ state: 'unpublished', state_reason: 'Duplicate of a published record.' });
    expect((await rejectByDecision(ctx.db, IMPACT_ASSESSMENTS, w.id, { by: 'import (test)', reason: 'again', reference: 'x' })).unchanged).toBe(true);
  });
  it('a system cannot publish; a person publishes from review; the public API states the rules; listed; export behind the reader gate; rollback', async () => {
    const ctx = await setup();
    const r = await createRecord(ctx.db, IMPACT_ASSESSMENTS, { key: 'test:pub', fields: COMPLETE, sources: SOURCES }, SYSTEM);
    await expect(publishRecord(ctx.db, IMPACT_ASSESSMENTS, r.id, SYSTEM)).rejects.toMatchObject({ code: 'person_required' });
    await expect(ctx.db.query(`UPDATE obs_records SET state = 'published', published_at = now() WHERE id = $1`, [r.id])).rejects.toThrow(/obs_published_by_a_person/);
    const analyst = await staffCaller(ctx, 'analyst');
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/observatories/impact-assessments/records')).status).toBe(403);
    expect((await ctx.call('GET', `/v1/impact-assessments/records/${r.id}`)).status).toBe(404);
    const bad = await analyst('PUT', `/observatories/impact-assessments/records/${r.id}`, { fields: { completion_status: 'planned' } });   // the level and the date would stay: refused with the rule in words
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as any).message).toMatch(/A planned or required assessment is not a completed one/);
    const cert = await analyst('PUT', `/observatories/impact-assessments/records/${r.id}`, { fields: { summary: 'The assessment shows the tool is fair to all applicants.' } });
    expect(cert.status).toBe(400);
    expect(((await cert.json()) as any).message).toMatch(/does not show that a system is lawful, safe, fair or compliant/);
    expect((await analyst('POST', `/observatories/impact-assessments/records/${r.id}/submit`, {})).status).toBe(200);
    const ok = await analyst('POST', `/observatories/impact-assessments/records/${r.id}/publish`, { acknowledge: true });
    expect(ok.status).toBe(200);
    const body = await (await ctx.call('GET', `/v1/impact-assessments/records/${r.id}`)).json() as any;
    expect(body).toMatchObject({ id: r.id, assessment_type: 'algorithmic_impact', completion_status: 'completed', risk_level_stated: 'Impact Level: 2', risk_level_basis: 'checked_in_document',
      labels: { completion_status: 'Completed (as stated by a source)', affected_groups_status: 'Not stated in the document', document_availability: 'Document published' } });
    expect(body.definitions.completion_status).toMatch(/does not show that the system is lawful, safe or fair/);
    expect(body.selection_basis).toBeUndefined();
    expect(body.review_note).toBeUndefined();
    const list = await (await ctx.call('GET', '/v1/impact-assessments/records?completion_status=completed')).json() as any;
    expect(list.total).toBe(1);
    expect(list.facets.assessment_type.find((x: any) => x.code === 'algorithmic_impact').n).toBe(1);
    expect((await ctx.call('GET', '/v1/impact-assessments/records?completion_status=certified')).status).toBe(400);
    const meta = await (await ctx.call('GET', '/v1/impact-assessments/meta')).json() as any;
    expect(meta.wording).toBe('approved');   // owner's instruction of 18 Nov 2026, evening
    const m = await (await ctx.call('GET', '/v1/impact-assessments/methodology')).json() as any;
    expect(JSON.stringify(m)).toMatch(/never computed from questionnaire answers/);
    expect(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => d.id)).toContain('impact-assessments');
    const json = await (await ctx.call('GET', '/v1/impact-assessments/export.json')).json() as any;   // licence and citation on top, two licences per record
    expect(json.licence).toBeTruthy();
    expect(JSON.stringify(json)).toContain(r.id);
    expect(json.fields.map((f: any) => f.label)).toEqual(expect.arrayContaining(["Licence of aipolicy's work", 'Licence of the source content']));
    expect(json.records[0]).toHaveProperty('source_licence');
    expect((await ctx.callAnon('GET', '/v1/impact-assessments/export.csv')).status).toBe(401);   // free with a reader account (owner decision 4 of 8 Dec 2026)
    expect(await (await ctx.call('GET', '/v1/impact-assessments/export.csv')).text()).toContain(r.id);
    expect((await ctx.db.query(`SELECT 1 FROM reader_downloads WHERE database = 'impact-assessments'`)).rows.length).toBe(2);   // CSV and JSON
    expect((await ctx.db.query(`SELECT doc_id FROM search_documents WHERE doc_type = 'impact-assessments'`)).rows).toEqual([{ doc_id: r.id }]);
    expect((await syncSearch(ctx.db)).reconciliation.every((x) => x.ok)).toBe(true);
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'impact-assessments'`);
    expect((await ctx.call('GET', '/v1/impact-assessments/meta')).status).toBe(404);
  });
});
