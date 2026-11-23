// M3.13–M3.16 AI System Evaluation & Audit Observatory on the observatory scaffold.
// The rules under test: a result applies only to the version, configuration and date tested (no result before the scope
// is answered; every stated scope item with its source); a pass/fail, score or rating is never inferred (only as stated,
// with its source, checked by a person; our own words never report one that is not recorded); who performed the
// evaluation and whether it is independent only with a source, never assumed; a self-reported evaluation by the developer
// is labelled as such; our own words never say a system is safe or compliant (checklist + database trigger); contents
// quoted or "not stated" — in code and in the database (migration 120). Nothing is public without a person; candidates
// come from the Algorithm Register and two institutes' publication lists by written rules (no AI); links to register
// entries, impact assessments and procurement records are proposed with two signals and confirmed only by a person.
// No network: the connectors read a trimmed real NIST page (public information) and a CONSTRUCTED sitemap (the site
// states no licence) through a fake fetcher.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { EVALUATIONS, candidatesOf, collectForEvaluations, linkEvaluationSources, prepareEvaluations, proposeAllLinks, scheduleEvaluationCollection, typeByRule, categoryByRule, slugWords } from '../src/modules/datasets/evaluations/index.js';
import { IMPACT_ASSESSMENTS } from '../src/modules/datasets/impact-assessments/index.js';
import { PROCUREMENT } from '../src/modules/datasets/procurement/index.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';
import { createRecord, publishRecord, updateRecord, checklist, loadRecord, type Actor } from '../src/modules/observatory/store.js';
import type { FullRecord } from '../src/modules/observatory/types.js';
import { syncRegistry } from '../src/modules/sources/sync.js';
import { syncReview } from '../src/modules/review/sync.js';
import { syncVersions } from '../src/modules/publishing/versions.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { runQualityReport } from '../src/jobs/quality-report.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const FIX = (f: string) => fs.readFileSync(new URL(`./fixtures/evaluations/${f}`, import.meta.url), 'utf8');
const NOW = new Date('2026-11-18T12:00:00Z');

async function person(db: Db): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test person','analyst','x',false) RETURNING id`,
    [`p-${Math.random().toString(16).slice(2)}@staff.test`])).rows[0]!.id;
  return { name: 'Test person', kind: 'person', staffId: id };
}
const REP = 'https://institute.example/reports/sample-model-1-0.pdf';
const DEV = 'https://developer.example/model-card';
const COMPLETE = {
  title: 'Sample institute — pre-deployment test of Sample Model 1.0 (sample)', country: 'GB', evaluation_type: 'pre_deployment_test', type_basis: 'person', category: 'security', category_basis: 'person',
  summary: 'The sample institute tested Sample Model 1.0 before its release, with access given by the developer, on a set of cyber tasks. The report describes the tasks, the results and their limits.',
  system_name: 'Sample Model', system_kind: 'ai_model', developer_name: 'Sample developer', developer_source: DEV,
  version_status: 'stated', version_tested: '1.0 (pre-release snapshot)', version_source: REP, configuration_status: 'stated', configuration_tested: 'API access, safeguards off (sample)', configuration_source: REP,
  tested_status: 'stated', tested_from: '2026-03', tested_to: '2026-04', tested_source: REP,
  evaluator_name: 'Sample institute', evaluator_kind: 'ai_safety_institute', evaluator_source: REP, evaluator_basis: 'person',
  independence: 'joint_with_developer', independence_text: 'Access was given by the developer, who saw the results before publication (sample).', independence_source: REP,
  publisher_name: 'Sample institute', published_on: '2026-05-02', report_title: 'Pre-deployment test of Sample Model 1.0 (sample)', report_url: REP, report_availability: 'published',
  methodology_status: 'stated', methodology_text: 'Thirty capture-the-flag tasks, ten attempts each (sample).', methodology_source: REP, benchmark_status: 'not_stated', sample_status: 'not_stated', population_status: 'not_stated',
  task_status: 'stated', task_text: 'Cyber tasks of three difficulty levels (sample).', task_source: REP, groups_status: 'not_stated',
  results_status: 'stated', results_text: 'Solved 12 of 30 tasks at least once (sample).', results_source: REP, findings_status: 'not_stated', limitations_status: 'stated', limitations_text: 'Small task set (sample).', limitations_source: REP,
  uncertainty_status: 'not_stated', replication_status: 'not_stated', sector: 'general_purpose', status_as_of: '2026-11-01',
};
const SOURCES = [
  { url: REP, title: 'Report (sample)', publisher: 'Sample institute', source_type: 'evaluation_report', role: 'establishes_status', ok: true, quote: 'Solved 12 of 30 tasks (sample)' },
  { url: DEV, title: 'Model card (sample)', publisher: 'Sample developer', source_type: 'developer_publication', role: 'supporting', ok: true },
];
const asFull = (o: Record<string, unknown>): FullRecord => ({ id: 'EV-00000000', dataset: 'evaluations', record_type: 'evo_evaluations', state: 'candidate', pub_state: 'draft', title: '', summary: '', sources: [], events: [], links: [], claims: [], ...o } as FullRecord);

function fetcherFor(log: string[] = []) {
  return (async (url: string) => {
    log.push(url);
    if (url === 'https://www.aisi.gov.uk/robots.txt') return new Response('Sitemap: https://www.aisi.gov.uk/sitemap.xml\n', { status: 200 });
    if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nDisallow: /core/\n', { status: 200 });
    if (url === 'https://www.aisi.gov.uk/sitemap.xml') return new Response(FIX('aisi-sitemap.xml'), { headers: { 'content-type': 'application/xml' } });
    if (url === 'https://www.nist.gov/caissi') return new Response(FIX('nist-caissi.html'), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    return new Response('no', { status: 404 });
  }) as any;
}

/** Register entries as the Algorithm Register holds them (sample rows with real field shapes). */
async function registerEntries(db: Db) {
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now()) ON CONFLICT DO NOTHING`);
  for (const [id, owner] of [['ca-aia-open-government', 'Federal institutions'], ['nl-algoritmeregister', 'BZK'], ['us-federal-ai-inventory-2025', 'OMB'], ['us-vt-ai-inventory', 'Vermont'], ['es-ct-registre-ia', 'Generalitat']])
    await db.query(`INSERT INTO algo_sources (id, name, owner, kind, url, ingested, refresh_mode) VALUES ($1,$1,$2,'official_register','https://register.example.org/' || $1,true,'automatic') ON CONFLICT DO NOTHING`, [id, owner]);
  const auth = 'E-AUTH-00000000E1';
  await db.query(`INSERT INTO ent_entities (id, type, name, country, origin, created_by) VALUES ($1,'AUTH','Sample Immigration Department','CA','admin','test') ON CONFLICT DO NOTHING`, [auth]);
  const rows: [string, string, string, string, string, string, string][] = [
    ['ALG-CA1', 'ca-aia-open-government', 'CA', 'Sample Immigration Department', 'Sample Visa Triage',
      'Algorithmic Impact Assessment (Directive on Automated Decision-Making), results document: https://open.canada.ca/data/dataset/aaaa/resource/r1/download/aia-en.pdf | Other published documents: Gender-Based Analysis Plus - Sample triage (https://open.canada.ca/data/dataset/aaaa/resource/r2/download/gba-en.pdf); Peer Review of the Sample Visa Triage Model - Executive Summary (English) (https://open.canada.ca/data/dataset/aaaa/resource/r3/download/peer-review-en.pdf)',
      'https://open.canada.ca/data/en/dataset/aaaa'],
    ['ALG-NL1', 'nl-algoritmeregister', 'NL', 'Gemeente Voorbeeld', 'Voorbeeld blurmodel',
      'Privacyverklaring (https://voorbeeld.example/privacy) | Auditrapport Blurmodel: https://voorbeeld.example/woo/audit-1\nFairness analyse: https://voorbeeld.example/woo/fairness-2\nRemoving personal data from imagery: https://voorbeeld.example/woo/notes-3', 'https://register.example/ALG-NL1'],
    ['ALG-US1', 'us-federal-ai-inventory-2025', 'US', 'Sample Department', 'Sample screening tool',
      'AI impact assessment completed: Yes\nPre-deployment testing conducted: Yes\nIndependent review: Internal Independent Review', 'https://register.example/ALG-US1'],
    ['ALG-VT1', 'us-vt-ai-inventory', 'US', 'Sample State Agency', 'Sample summariser',
      'Third-party bias test (source): Yes, tests have been performed. Recent test: https://journal.example/article/123', 'https://register.example/ALG-VT1'],
    ['ALG-ES1', 'es-ct-registre-ia', 'ES', 'Departament exemple', 'Algorisme exemple',
      "Avaluació de l'execució: Informe de transparència del servei: https://exemple.example/transparencia/ | Una auditoria de l'algorisme es farà; to be published: https://exemple.example/auditoria-pendent", 'https://register.example/ALG-ES1'],
  ];
  for (const [id, src, jur, body, name, detail, url] of rows)
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, impact_assessment, impact_assessment_detail, first_seen, last_seen)
      VALUES ($1,'system',$2,$1,$3, now(),$4,'national',$5,$6,'not_stated',$7,'s1','s1')`, [id, src, url, jur, body, name, detail]);
  await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, impact_assessment, impact_assessment_detail, first_seen, last_seen, withdrawn_at)
    VALUES ('ALG-OLD','system','nl-algoritmeregister','ALG-OLD','https://register.example/old', now(),'NL','national','Gemeente Voorbeeld','Retired tool','yes','Auditrapport: https://voorbeeld.example/woo/old','s1','s1', now())`);
  await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, ordinal, raw_value, name, role, match, confidence) VALUES ($1,'algo_systems','ALG-CA1','public_body',0,'Sample Immigration Department','Sample Immigration Department','public_body','same_name','medium')`, [auth]);
  return { auth };
}

describe('the rules: a result applies only to what was tested; nothing inferred; who evaluated with a source; self-reports labelled', () => {
  it('the database refuses results before the scope is answered, unsourced scope, evaluator, independence or outcome, unlabelled self-reports, contents without status, and certifying words', async () => {
    const { db } = await setup();
    const r = await createRecord(db, EVALUATIONS, { key: 'test:rules', fields: { title: 'Sample institute — test of a sample model (sample)', country: 'GB', evaluation_type: 'pre_deployment_test' } }, SYSTEM);
    expect(r.id).toMatch(/^EV-[0-9A-F]{8}$/);
    expect(await loadRecord(db, EVALUATIONS, r.id)).toMatchObject({ independence: 'not_stated', report_availability: 'not_stated', outcome_stated: null, version_status: null, evaluator_name: null });
    const u = (sql: string) => db.query(`UPDATE evo_evaluations SET ${sql} WHERE id = $1`, [r.id]);
    // a result needs the scope answered (stated or not stated) for version, configuration and date
    await expect(u(`results_status = 'stated', results_text = '12 of 30 tasks', results_source = 'https://r.example/'`)).rejects.toThrow(/evo_result_bound_to_scope/);
    await expect(u(`version_status = 'stated'`)).rejects.toThrow(/evo_scope_quoted/);                                    // stated without the version
    await expect(u(`version_status = 'stated', version_tested = '1.0'`)).rejects.toThrow(/evo_scope_quoted/);           // without its source
    await expect(u(`version_status = 'not_stated', version_tested = '1.0'`)).rejects.toThrow(/evo_scope_quoted/);       // "not stated" has no text
    await expect(u(`tested_status = 'stated', tested_source = 'https://r.example/'`)).rejects.toThrow(/evo_scope_quoted/);   // no date
    await u(`version_status = 'stated', version_tested = '1.0', version_source = 'https://r.example/', configuration_status = 'not_stated', tested_status = 'not_stated'`);
    await u(`results_status = 'stated', results_text = '12 of 30 tasks', results_source = 'https://r.example/'`);
    await expect(u(`version_status = NULL, version_tested = NULL, version_source = NULL`)).rejects.toThrow(/evo_result_bound_to_scope/);
    // a pass/fail, score or rating only as stated, with its source and a person's check
    await expect(u(`outcome_stated = 'Pass'`)).rejects.toThrow(/evo_outcome_never_inferred/);
    await expect(u(`outcome_stated = 'Pass', outcome_source = 'https://r.example/'`)).rejects.toThrow(/evo_outcome_never_inferred/);
    await expect(u(`outcome_scheme = 'Pass/fail'`)).rejects.toThrow(/evo_outcome_never_inferred/);
    await u(`outcome_stated = 'did not reach the threshold', outcome_source = 'https://r.example/', outcome_basis = 'checked_in_document'`);
    // who performed it, independence and the developer: only with their source
    await expect(u(`evaluator_name = 'Sample institute'`)).rejects.toThrow(/evo_evaluator_has_its_source/);
    await expect(u(`evaluator_kind = 'academic'`)).rejects.toThrow(/evo_evaluator_has_its_source/);
    await expect(u(`independence = 'independent_stated'`)).rejects.toThrow(/evo_independence_has_its_source/);
    await expect(u(`independence_text = 'independent'`)).rejects.toThrow(/evo_independence_has_its_source/);   // a text needs a stated independence
    await expect(u(`developer_name = 'Sample developer'`)).rejects.toThrow(/evo_developer_has_its_source/);
    // a self-report is labelled: evaluator of kind developer, or the same organisation as the developer
    await expect(u(`evaluator_name = 'Sample developer', evaluator_kind = 'developer', evaluator_source = 'https://d.example/'`)).rejects.toThrow(/evo_self_report_labelled/);
    await expect(u(`evaluator_name = 'Sample Developer ', evaluator_kind = 'other', evaluator_source = 'https://d.example/', developer_name = 'sample developer', developer_source = 'https://d.example/'`)).rejects.toThrow(/evo_self_report_labelled/);
    await u(`evaluator_name = 'Sample developer', evaluator_kind = 'developer', evaluator_source = 'https://d.example/', independence = 'self_reported_by_developer', independence_source = 'https://d.example/'`);
    // report address only for a published report; contents never without status and source
    await expect(u(`report_availability = 'published'`)).rejects.toThrow(/evo_report_with_address/);
    await expect(u(`report_url = 'https://r.example/'`)).rejects.toThrow(/evo_report_with_address/);
    await expect(u(`findings_text = 'Safe for release.'`)).rejects.toThrow(/evo_contents_never_inferred/);
    await expect(u(`findings_status = 'stated', findings_text = 'No critical issues.'`)).rejects.toThrow(/evo_contents_never_inferred/);
    // our own words never certify; "found not safe" is allowed; other observatories are not affected by the trigger
    const t = (sql: string) => db.query(`UPDATE obs_records SET ${sql} WHERE id = $1`, [r.id]);
    await expect(t(`summary = 'The test shows the model is safe for public release.'`)).rejects.toThrow(/evo_never_certifies/);
    await expect(t(`title = 'Sample model certified as compliant (sample)'`)).rejects.toThrow(/evo_never_certifies/);
    await expect(t(`summary = 'The audit found the tool was fair to all applicants.'`)).rejects.toThrow(/evo_never_certifies/);
    await t(`summary = 'The institute tested version 1.0. The report says the model was found not safe to release without further safeguards.'`);
    const e = await createRecord(db, ENFORCEMENT, { key: 'test:enf', fields: { title: 'Sample court finds tool is safe (sample)', procedural_status: 'final_decision' } }, SYSTEM);
    expect(e.id).toMatch(/^EN-/);
  });

  it('the checklist blocks certifying words, an outcome in our words that the report does not state, an unanswered scope, unsourced evaluator; labels self-reports; warns about comparisons and keyword rules', async () => {
    const { db } = await setup();
    const p = await person(db);
    const r = await createRecord(db, EVALUATIONS, { key: 'test:ck', fields: COMPLETE, sources: SOURCES }, SYSTEM);
    const rec = (await loadRecord(db, EVALUATIONS, r.id))!;
    let items = checklist(EVALUATIONS, rec);
    for (const id of ['not_certification', 'no_inferred_outcome', 'scope_answered', 'scope_sources', 'status_source', 'evaluator_source', 'independence_source', 'self_report', 'outcome', 'developer_source', 'report_source', 'content_results', 'content_methodology'])
      expect(items.find((x) => x.id === id), id).toMatchObject({ ok: true });
    expect(items.find((x) => x.id === 'notes')!.text).toMatch(/applies only to the version, configuration and date tested \(version 1\.0 \(pre-release snapshot\); configuration: API access, safeguards off \(sample\); tested 2026-03 to 2026-04\)/);
    // a stated version whose source is not on the record; an evaluator whose source is not on the record
    await updateRecord(db, EVALUATIONS, r.id, { fields: { version_source: 'https://elsewhere.example/v', evaluator_source: 'https://elsewhere.example/e', type_basis: 'keyword_rule' } }, p);
    items = checklist(EVALUATIONS, (await loadRecord(db, EVALUATIONS, r.id))!);
    expect(items.find((x) => x.id === 'scope_sources')).toMatchObject({ ok: false, blocking: true });
    expect(items.find((x) => x.id === 'evaluator_source')).toMatchObject({ ok: false, blocking: true });
    expect(items.find((x) => x.id === 'type_rule')).toMatchObject({ ok: false, warn: true });
    // the same rules as pure functions
    const pass = checklist(EVALUATIONS, asFull({ title: 'X', summary: 'The model passed the institute’s cyber test.', independence: 'not_stated' }));
    expect(pass.find((x) => x.id === 'no_inferred_outcome')).toMatchObject({ ok: false, blocking: true });
    const passStated = checklist(EVALUATIONS, asFull({ title: 'X', summary: 'The model passed the institute’s cyber test.', outcome_stated: 'Pass', outcome_source: REP, outcome_basis: 'checked_in_document', sources: [{ url: REP }] }));
    expect(passStated.find((x) => x.id === 'no_inferred_outcome')).toMatchObject({ ok: true });
    const open = checklist(EVALUATIONS, asFull({ title: 'X', summary: 'Y', findings_status: 'stated', findings_text: 'f', findings_source: REP, version_status: 'stated' }));
    expect(open.find((x) => x.id === 'scope_answered')).toMatchObject({ ok: false, blocking: true });
    expect(open.find((x) => x.id === 'scope_answered')!.text).toMatch(/configuration, test period/);
    const cmp = checklist(EVALUATIONS, asFull({ title: 'X', summary: 'Model A outperforms model B on the benchmark.' }));
    expect(cmp.find((x) => x.id === 'comparison')).toMatchObject({ ok: false, warn: true });
    const cert = checklist(EVALUATIONS, asFull({ title: 'X', summary: 'The audit shows the system is unbiased.' }));
    expect(cert.find((x) => x.id === 'not_certification')).toMatchObject({ ok: false, blocking: true });
    const self = checklist(EVALUATIONS, asFull({ title: 'X', summary: 'Y', evaluator_name: 'Sample developer', developer_name: 'Sample developer', independence: 'not_stated' }));
    expect(self.find((x) => x.id === 'self_report')).toMatchObject({ ok: false, blocking: true });
    expect(checklist(EVALUATIONS, asFull({ title: 'X', summary: 'Y', independence: 'not_stated', evaluator_name: 'Z' })).find((x) => x.id === 'notes')!.text).toMatch(/Independence not stated/);
    // the developer's own evaluation is labelled self-reported by rule (normalise), with the evaluator's source
    const s = await createRecord(db, EVALUATIONS, { key: 'test:self', fields: { title: 'Sample developer — model card evaluation of Sample Model (sample)', country: 'US', evaluator_name: 'Sample developer', evaluator_kind: 'developer', evaluator_source: DEV,
      developer_name: 'Sample developer', developer_source: DEV }, sources: [{ url: DEV, source_type: 'developer_publication', role: 'establishes_status' }] }, p);
    expect(await loadRecord(db, EVALUATIONS, s.id)).toMatchObject({ independence: 'self_reported_by_developer', independence_source: DEV });
    expect(checklist(EVALUATIONS, (await loadRecord(db, EVALUATIONS, s.id))!).find((x) => x.id === 'notes')!.text).toMatch(/Self-reported by the developer/);
    // a person's edit that breaks a rule is refused by the database and leaves no trace
    await expect(updateRecord(db, EVALUATIONS, r.id, { fields: { tested_status: null, tested_from: null, tested_to: null, tested_source: null } }, p)).rejects.toThrow(/evo_result_bound_to_scope/);
    expect((await loadRecord(db, EVALUATIONS, r.id))!.tested_status).toBe('stated');
  });
});

describe('candidates from the Algorithm Register (written rules, no AI)', () => {
  it('reads only addresses the source labels as evaluation, audit, peer-review or test reports; never a pending one', () => {
    expect(typeByRule('Peer Review of the Sample Model')).toBe('peer_review');
    expect(typeByRule('Auditrapport Blurmodel:')).toBe('audit');
    expect(typeByRule('Fairness analyse:')).toBeNull();
    expect(categoryByRule('Fairness analyse:')).toBe('bias_fairness');
    const ca = candidatesOf({ impact_assessment_detail: 'Algorithmic Impact Assessment, results document: https://x.example/aia.pdf | Other published documents: Gender-Based Analysis Plus (https://x.example/gba.pdf); Peer Review of X - Executive Summary (English) (https://x.example/peer.pdf)' });
    expect(ca).toEqual([expect.objectContaining({ url: 'https://x.example/peer.pdf', type: 'peer_review', label: 'Peer Review of X - Executive Summary (English)' })]);   // the AIA and the GBA+ are not evaluations
    expect(candidatesOf({ impact_assessment_detail: 'Auditrapport: https://x.example/a\nFairness analyse: https://x.example/b\nPrivacy notice: https://x.example/c' }).map((c) => c.url)).toEqual(['https://x.example/a', 'https://x.example/b']);
    expect(candidatesOf({ impact_assessment_detail: 'An audit will be carried out; report to be published at https://x.example/audit' })).toEqual([]);
    expect(candidatesOf({ impact_assessment_detail: 'Pre-deployment testing conducted: Yes' })).toEqual([]);
    expect(candidatesOf({ impact_assessment_detail: 'Third-party bias test (source): Yes, tests have been performed. Recent test: https://journal.example/a' })[0]!.label).toBe('Third-party bias test (source): Recent test');
    expect(slugWords('https://www.aisi.gov.uk/blog/pre-deployment-evaluation-of-sample-model-a')).toBe('pre-deployment evaluation of sample model a');
  });

  it('seeds candidates with only what the source states and a proposed link to the entry — never an evaluator, independence, scope or result; idempotent', async () => {
    const { db } = await setup();
    await registerEntries(db);
    await syncRegistry(db);
    const r = await prepareEvaluations(db);
    expect(r.algorithm_register).toMatchObject({ entries: 3, created: 4, failed: [], by_type: { peer_review: 1, audit: 1, not_read: 2 }, stated_only_not_seeded: 1 });   // CA peer review, NL audit + fairness, VT test; ES pending and US free text not seeded
    const recs = (await db.query<any>(`SELECT o.id, o.title, o.state, o.created_by_kind, o.origin_ref, o.country, o.review_note, x.* FROM obs_records o JOIN evo_evaluations x ON x.id = o.id ORDER BY o.origin_ref, x.report_url`)).rows;
    expect(recs.map((x) => x.origin_ref)).toEqual(['ALG-CA1', 'ALG-NL1', 'ALG-NL1', 'ALG-VT1']);
    expect(recs.every((x) => x.state === 'candidate' && x.created_by_kind === 'system' && x.system_kind === 'public_sector_algorithm' && x.report_availability === 'published')).toBe(true);
    // nothing inferred: no evaluator, independence, scope, outcome or contents
    expect(recs.every((x) => x.evaluator_name == null && x.evaluator_kind == null && x.independence === 'not_stated' && x.version_status == null && x.configuration_status == null && x.tested_status == null && x.outcome_stated == null)).toBe(true);
    for (const c of ['methodology', 'results', 'findings', 'limitations']) expect(recs.every((x) => x[`${c}_status`] == null && x[`${c}_text`] == null)).toBe(true);
    const ca = recs.find((x) => x.origin_ref === 'ALG-CA1');
    expect(ca).toMatchObject({ evaluation_type: 'peer_review', type_basis: 'keyword_rule', report_url: 'https://open.canada.ca/data/dataset/aaaa/resource/r3/download/peer-review-en.pdf', deployer_name: 'Sample Immigration Department', deployer_entity_id: 'E-AUTH-00000000E1', country: 'CA' });
    expect(ca.review_note).toMatch(/never assumed/);
    expect(recs.filter((x) => x.origin_ref === 'ALG-NL1').map((x) => x.category)).toEqual([null, 'bias_fairness']);
    // every candidate proposes its register entry (two signals), never confirmed by the seed
    const links = (await db.query<any>(`SELECT l.record_id, l.target_id, l.relation, l.basis, l.state FROM obs_links l JOIN obs_records o ON o.id = l.record_id WHERE o.dataset = 'evaluations' AND l.target_type = 'algo_systems' ORDER BY l.target_id`)).rows;
    expect(links).toHaveLength(4);
    expect(links.every((l) => l.relation === 'EVALUATES' && l.basis === 'seed_origin' && l.state === 'proposed')).toBe(true);
    await expect(db.query(`UPDATE obs_links SET state = 'confirmed' WHERE record_id = $1`, [ca.id])).rejects.toThrow(/obs_links_confirmed_by_a_person/);
    // idempotent; the shared layers: review queue, versions, quality; candidates never in the search index
    expect((await prepareEvaluations(db)).algorithm_register).toMatchObject({ created: 0, existing: 4 });
    expect((await syncReview(db)).stats.observatory_evaluations).toMatchObject({ open: 4 });
    expect((await syncVersions(db)).reconciliation.every((x) => x.ok)).toBe(true);
    expect((await runQualityReport(db)).stats.evo_evaluations.records).toBe(4);
    expect((await db.query(`SELECT 1 FROM search_documents WHERE doc_type = 'evaluations'`)).rows.length).toBe(0);
  });
});

describe('collection from institutes’ publication lists (generic connectors, saved responses)', () => {
  it('registers free public sources only; collects the evaluation addresses into candidates with only what the listing states; never the evaluator', async () => {
    const { db } = await setup();
    await syncRegistry(db);
    const l = await linkEvaluationSources(db);
    expect(l.missing.filter((m) => !['ca-aia-open-government', 'nl-algoritmeregister', 'es-ct-registre-ia', 'us-sf-ai-use-inventory', 'us-vt-ai-inventory'].includes(m))).toEqual([]);   // register sources not in this test database
    const src = (await db.query<any>(`SELECT s.id, s.access, s.enabled, s.connector, l.collect FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'evaluations' ORDER BY s.id`)).rows;
    expect(src.filter((x) => x.collect).map((x) => x.id)).toEqual(['gb-aisi-evaluations', 'us-nist-caissi-evaluations']);
    expect(src.find((x) => x.id === 'int-commercial-ai-evaluation-services')).toMatchObject({ access: 'not_collected_paid', collect: false, enabled: false });
    expect(src.find((x) => x.id === 'us-gao-reports')).toMatchObject({ access: 'not_collected_robots', collect: false, enabled: false });
    expect(src.find((x) => x.id === 'int-openalex-api')).toMatchObject({ access: 'free_registration', collect: false, enabled: false });
    await expect(collectForEvaluations(db, 'int-commercial-ai-evaluation-services', { fetcher: fetcherFor() })).rejects.toThrow();
    await expect(collectForEvaluations(db, 'uk-ico-audits', { fetcher: fetcherFor() })).rejects.toThrow(/collection is off/);
    const log: string[] = [];
    const a = await collectForEvaluations(db, 'gb-aisi-evaluations', { fetcher: fetcherFor(log), now: NOW });
    expect(a).toMatchObject({ ok: true, items: 3, matched: 3, created: 3, failed: [] });   // the link pattern keeps only evaluations of named models
    const n = await collectForEvaluations(db, 'us-nist-caissi-evaluations', { fetcher: fetcherFor(log), now: NOW });
    expect(n).toMatchObject({ ok: true, items: 3, created: 3, failed: [] });
    expect(log.some((u) => u.includes('/blog/pre-deployment') || u.includes('/news-events/news/2026'))).toBe(false);   // no report page is fetched
    const recs = (await db.query<any>(`SELECT o.title, o.state, o.country, o.review_note, x.* FROM obs_records o JOIN evo_evaluations x ON x.id = o.id WHERE o.origin LIKE 'collector:%' ORDER BY x.report_url`)).rows;
    expect(recs).toHaveLength(6);
    expect(recs.every((x) => x.state === 'candidate' && x.report_availability === 'published' && x.evaluator_name == null && x.independence === 'not_stated' && x.version_status == null && x.system_name == null)).toBe(true);
    const pre = recs.find((x) => x.report_url.endsWith('pre-deployment-evaluation-of-sample-model-a'));
    expect(pre).toMatchObject({ country: 'GB', evaluation_type: 'pre_deployment_test', type_basis: 'keyword_rule', publisher_name: 'UK AI Security Institute', published_on: null });
    expect(pre.title).toMatch(/Pre-deployment evaluation of sample model a/);
    expect(pre.review_note).toMatch(/title was read from the address/);
    const glm = recs.find((x) => x.report_url.endsWith('caisis-assessment-zais-glm-53-cyber-capabilities'));
    expect(glm).toMatchObject({ country: 'US', category: 'security', report_title: 'CAISI’s Assessment of Z.ai’s GLM-5.3 Cyber Capabilities' });
    expect(glm.review_note).toMatch(/publisher is not assumed to be the evaluator/);
    // idempotent; the scheduler sees both were just collected
    expect(await collectForEvaluations(db, 'gb-aisi-evaluations', { fetcher: fetcherFor(), now: NOW })).toMatchObject({ created: 0, existing: 3 });
    expect(await scheduleEvaluationCollection(db)).toMatchObject({ sources: 0 });
    expect((await scheduleEvaluationCollection(db, { all: true })).sources).toBe(2);
  });
});

describe('relationships: two signals, proposed, confirmed only by a person', () => {
  it('proposes evaluation → register entry, → impact assessment and → procurement record only with the same organisation and a shared document or system', async () => {
    const { db } = await setup();
    const { auth } = await registerEntries(db);
    const p = await person(db);
    const mk = (key: string, f: Record<string, unknown>, sources: any[] = []) => createRecord(db, EVALUATIONS, { key, fields: { country: 'CA', ...f }, sources }, p);
    const entry = 'https://open.canada.ca/data/en/dataset/aaaa';
    const a = await mk('t:a', { title: 'Same body, same document (sample)', deployer_name: 'Sample Immigration Department', deployer_entity_id: auth, system_name: 'Another name' }, [{ url: entry, source_type: 'official_register' }]);
    const b = await mk('t:b', { title: 'Same body only (sample)', deployer_name: 'Sample Immigration Department', deployer_entity_id: auth, system_name: 'Unrelated tool' });
    const c = await mk('t:c', { title: 'Same system name, other body (sample)', deployer_name: 'Other body', system_name: 'Sample Visa Triage' });
    const ia = await createRecord(db, IMPACT_ASSESSMENTS, { key: 't:ia', fields: { title: 'Sample AIA (sample)', country: 'CA', authority_name: 'Sample Immigration Department', authority_entity_id: auth }, sources: [{ url: entry, source_type: 'official_register' }] }, p);
    const pr = await createRecord(db, PROCUREMENT, { key: 't:pr', fields: { title: 'Sample contract (sample)', country: 'CA', procurement_stage: 'award', authority_name: 'Sample Immigration Department', authority_entity_id: auth, supplier_name: 'Sample vendor', ai_system_name: 'Unrelated tool' } }, p);
    const r = await proposeAllLinks(db);
    expect(r.register.proposed).toBe(1);
    expect(r.impact_assessments.proposed).toBe(1);
    expect(r.procurement.proposed).toBe(1);
    const links = (await db.query<any>(`SELECT record_id, target_type, target_id, relation, basis, state, note FROM obs_links WHERE record_id IN ($1,$2,$3) ORDER BY record_id, target_type`, [a.id, b.id, c.id])).rows;
    expect(links.map((l) => [l.record_id, l.target_id, l.relation, l.basis]).sort()).toEqual([
      [a.id, 'ALG-CA1', 'EVALUATES', 'shared_source_document'], [a.id, ia.id, 'RELATES_TO', 'shared_source_document'], [b.id, pr.id, 'RELATES_TO', 'shared_entity_and_name']].sort());
    expect(links.every((l) => l.state === 'proposed' && /two signals/.test(l.note))).toBe(true);
    expect(links.some((l) => l.record_id === c.id)).toBe(false);   // one signal alone proposes nothing
    expect((await proposeAllLinks(db)).register.proposed).toBe(0);   // idempotent
    const rec = (await loadRecord(db, EVALUATIONS, a.id))!;
    await updateRecord(db, EVALUATIONS, a.id, { links: rec.links.map((l) => ({ ...l, state: 'confirmed' })) }, p);
    expect((await db.query<any>(`SELECT DISTINCT state, confirmed_by FROM obs_links WHERE record_id = $1`, [a.id])).rows).toEqual([{ state: 'confirmed', confirmed_by: 'Test person' }]);
  });
});

describe('the publication rule and the public API (listed by migration 130)', () => {
  it('a system cannot publish; a person publishes from review; the public API states the scope and the rules; listed; exports behind the reader gate with two licences; rollback', async () => {
    const ctx = await setup();
    const r = await createRecord(ctx.db, EVALUATIONS, { key: 'test:pub', fields: COMPLETE, sources: SOURCES }, SYSTEM);
    await expect(publishRecord(ctx.db, EVALUATIONS, r.id, SYSTEM)).rejects.toMatchObject({ code: 'person_required' });
    await expect(ctx.db.query(`UPDATE obs_records SET state = 'published', published_at = now() WHERE id = $1`, [r.id])).rejects.toThrow(/obs_published_by_a_person/);
    const analyst = await staffCaller(ctx, 'analyst');
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/observatories/evaluations/records')).status).toBe(403);
    expect((await ctx.call('GET', `/v1/evaluations/records/${r.id}`)).status).toBe(404);
    const bad = await analyst('PUT', `/observatories/evaluations/records/${r.id}`, { fields: { version_status: null, version_tested: null, version_source: null } });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as any).message).toMatch(/applies only to the version, configuration and date tested/);
    const cert = await analyst('PUT', `/observatories/evaluations/records/${r.id}`, { fields: { summary: 'The test shows the model is secure.' } });
    expect(cert.status).toBe(400);
    expect(((await cert.json()) as any).message).toMatch(/never say that a system is safe, secure, compliant/);
    const prep = await analyst('POST', '/observatories/evaluations/prepare', {});
    expect(prep.status).toBe(403);   // admins only
    expect((await analyst('POST', `/observatories/evaluations/records/${r.id}/submit`, {})).status).toBe(200);
    const ok = await analyst('POST', `/observatories/evaluations/records/${r.id}/publish`, { acknowledge: true });
    expect(ok.status).toBe(200);
    const body = await (await ctx.call('GET', `/v1/evaluations/records/${r.id}`)).json() as any;
    expect(body).toMatchObject({ id: r.id, evaluation_type: 'pre_deployment_test', version_tested: '1.0 (pre-release snapshot)', tested_from: '2026-03', independence: 'joint_with_developer', evaluator_name: 'Sample institute',
      labels: { independence: 'Carried out with the developer', report_availability: 'Report published', findings_status: 'Not stated in the report', version_status: 'Stated in the report' } });
    expect(body.definitions.version_status).toMatch(/A result applies only to this/);
    expect(body.selection_basis).toBeUndefined();
    expect(body.review_note).toBeUndefined();
    const list = await (await ctx.call('GET', '/v1/evaluations/records?independence=joint_with_developer')).json() as any;
    expect(list.total).toBe(1);
    expect(list.facets.evaluation_type.find((x: any) => x.code === 'pre_deployment_test').n).toBe(1);
    expect((await ctx.call('GET', '/v1/evaluations/records?independence=certified')).status).toBe(400);
    const meta = await (await ctx.call('GET', '/v1/evaluations/meta')).json() as any;
    expect(meta.wording).toBe('approved');   // owner's instruction of 18 Nov 2026, evening
    const m = await (await ctx.call('GET', '/v1/evaluations/methodology')).json() as any;
    expect(JSON.stringify(m)).toMatch(/applies only to the version, configuration and date tested/);
    expect(JSON.stringify(m)).toMatch(/self-reported by the developer/);
    expect(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => d.id)).toContain('evaluations');
    expect((await ctx.callAnon('GET', '/v1/evaluations/export.csv')).status).toBe(401);
    expect(await (await ctx.call('GET', '/v1/evaluations/export.csv')).text()).toContain(r.id);
    const json = await (await ctx.call('GET', '/v1/evaluations/export.json')).json() as any;   // licence and citation on top, two licences per record
    expect(json.licence).toBeTruthy();
    expect(JSON.stringify(json)).toContain(r.id);
    expect(json.fields.map((f: any) => f.label)).toEqual(expect.arrayContaining(["Licence of aipolicy's work", 'Licence of the source content']));
    expect(json.records[0]).toHaveProperty('source_licence');
    expect((await ctx.db.query(`SELECT 1 FROM reader_downloads WHERE database = 'evaluations'`)).rows.length).toBe(2);
    expect((await ctx.db.query(`SELECT doc_id FROM search_documents WHERE doc_type = 'evaluations'`)).rows).toEqual([{ doc_id: r.id }]);
    expect((await syncSearch(ctx.db)).reconciliation.every((x) => x.ok)).toBe(true);
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'evaluations'`);
    expect((await ctx.call('GET', '/v1/evaluations/meta')).status).toBe(404);
  });
});
