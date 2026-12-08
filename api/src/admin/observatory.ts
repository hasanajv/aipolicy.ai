// Admin API of the observatories built on the shared scaffold (M3.0), mounted at /admin/api/observatories behind the
// area "observatories" (admins, analysts, editors; advisors have no access — the Advisory firewall).
//
//   GET  /                                 the observatories with counts by state
//   GET  /:slug/meta                       fields, vocabularies, source types, the linked sources, the rules
//   GET  /:slug/records                    list with filters (state, q, country, origin, enum fields), counts
//   POST /:slug/records                    create a candidate (a person)
//   GET  /:slug/records/:id                the record with sources, events, claims, links, mentions, checklist,
//                                          verification dimensions, history and versions
//   PUT  /:slug/records/:id                edit (fields, sources, events, claims, links)
//   POST /:slug/records/:id/submit         candidate → in review
//   POST /:slug/records/:id/publish        approve and publish (in review only; no open blocking item; warnings acknowledged)
//   POST /:slug/records/:id/unpublish      with a reason (public list of changes: withdrawn)
//   POST /:slug/records/:id/reject         with a reason
//   POST /:slug/records/:id/reopen         rejected or unpublished → in review
//   GET  /:slug/records/:id/preview        the record exactly as the public would get it
//   GET  /:slug/records/:id/versions/:v    one stored version
//   GET  /:slug/entities?q=&type=          entity search for the entity fields
//   POST /:slug/prepare                    admins: link sources and create the first candidates from our own data
//   POST /:slug/collect                    admins: queue the collection of the linked sources (worker; candidates only)
// Every change writes the record's own trail (obs_history) and the panel's activity log.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { audit, isAdminRole, type AdminEnv } from './auth.js';
import { OBSERVATORY_DEFS } from '../modules/datasets/index.js';
import { observatoryBySlug } from '../modules/observatory/registry.js';
import { ObservatoryError, checklist, createRecord, historyOf, idPattern, listRecords, loadRecord, mentionsOf, moveRecord, publishRecord, submitRecord, updateRecord, verificationOf, type Actor } from '../modules/observatory/store.js';
import { metaOf, publicRecord } from '../modules/observatory/public.js';
import { recordHistory, versionSnapshot } from '../modules/publishing/versions.js';
import { listEntities } from '../modules/entities/store.js';
import { prepareTracker, scheduleTrackerCollection } from '../modules/datasets/enforcement/index.js';
import { prepareAssessments, scheduleAssessmentCollection } from '../modules/datasets/impact-assessments/index.js';
import { prepareEvaluations, scheduleEvaluationCollection } from '../modules/datasets/evaluations/index.js';
import { prepareStandards, scheduleStandardsCollection } from '../modules/datasets/standards-implementation/index.js';
import { prepareAccountability } from '../modules/datasets/accountability/index.js';
import { publicFieldProvenance } from '../modules/research-data/field-provenance.js';

const PREPARE: Record<string, (deps: Deps) => Promise<unknown>> = { enforcement: (deps) => prepareTracker(deps.db),
  'impact-assessments': (deps) => prepareAssessments(deps.db), evaluations: (deps) => prepareEvaluations(deps.db), 'standards-implementation': (deps) => prepareStandards(deps.db), accountability: (deps) => prepareAccountability(deps.db) };
const PREPARE_LABEL: Record<string, string> = { enforcement: 'Link sources and create candidates from our data',
  'impact-assessments': 'Link sources, create candidates from the Algorithm Register and propose related records',
  evaluations: 'Link sources, create candidates from the Algorithm Register and propose related records',
  'standards-implementation': 'Link sources, write the catalogue of standard versions, create candidates from Official Journal acts and the Algorithm Register and propose related records',
  accountability: 'Link sources, create candidates from official institution pages, the Law & Standards Database and official legal texts, and propose related records' };
const COLLECT: Record<string, (deps: Deps) => Promise<unknown>> = { enforcement: (deps) => scheduleTrackerCollection(deps.db),
  'impact-assessments': (deps) => scheduleAssessmentCollection(deps.db, { all: true }), evaluations: (deps) => scheduleEvaluationCollection(deps.db, { all: true }), 'standards-implementation': (deps) => scheduleStandardsCollection(deps.db, { all: true }) };
/** Constraint violations of the observatory tables, in words (the database is the last guard of the rules). */
const CONSTRAINTS: Record<string, string> = {
  enf_no_finding_without_decision: 'An investigation is never a finding of wrongdoing: this finding does not agree with the procedural status.',
  enf_sanction_only_when_decided: 'An amount can be recorded as a sanction only for a decision, a decision under appeal or a settlement. Write a proposed or annulled amount in the outcome.',
  enf_amount_has_currency: 'An amount needs its currency.',
  obs_published_by_a_person: 'Only a person can publish a record.',
  pr_tender_is_not_award: 'A tender is not an award: a supplier, award date, contract status, contract id or awarded value needs the stage "Award" or "Contract", shown by an award notice or a published contract.',
  pr_value_with_currency_and_source: 'A value needs its currency, its kind and the source that states it.',
  pr_no_currency_without_value: 'A currency or a kind of value without a value: remove them or add the value.',
  pr_award_is_not_deployment: 'An award is not a deployment: "use stated in a source" needs the source that states the system is in use.',
  pr_supplier_is_not_developer: 'A supplier is not the model developer: the developer needs its own source.',
  pr_clauses_never_inferred: 'A clause is either disclosed — with its text as published and its source — or not disclosed (then without text). It is never inferred.',
  ia_planned_is_not_completed: 'A planned or required assessment is not a completed one: an assessment date, a level or a conclusion needs the completion status "completed".',
  ia_status_has_its_source: 'A completion status (planned, required, in progress, completed) needs the source that states it.',
  ia_risk_level_never_inferred: 'A risk or impact level is recorded only as the document states it, with its source and its basis; it is never inferred.',
  ia_conclusion_quoted_with_source: 'The document’s conclusion is quoted together with its source (both or neither).',
  ia_document_with_address: 'A published document or summary needs its address, and an address is recorded only for a published document or summary.',
  ia_reviewer_has_its_source: 'An independent reviewer needs the source that names them.',
  ia_contents_never_inferred: 'Each content item is either stated — with its text as published and its source — or not stated (then without text). It is never inferred.',
  ia_documents_never_certifies: 'An impact assessment documents what an organisation examined; it does not show that a system is lawful, safe, fair or compliant. Quote the document’s own conclusion instead.',
  evo_scope_quoted: 'A stated version, configuration or test period needs its text as the report states it and its source; "not stated" has no text.',
  evo_result_bound_to_scope: 'A result applies only to the version, configuration and date tested: before recording results, findings or an outcome, say for each of the three whether the report states it.',
  evo_outcome_never_inferred: 'A pass/fail, score or rating is recorded only as the report states it, with its source and a person’s check; it is never inferred.',
  evo_evaluator_has_its_source: 'Who performed the evaluation needs the source that says so; it is never assumed.',
  evo_independence_has_its_source: 'Independence needs the source that states it; otherwise it is "not stated" (without text).',
  evo_developer_has_its_source: 'The developer needs the source that names it.',
  evo_self_report_labelled: 'The evaluator is the developer of the system: the evaluation is self-reported by the developer and must be labelled so.',
  evo_report_with_address: 'A published report or summary needs its address, and an address is recorded only for a published report or summary.',
  evo_contents_never_inferred: 'Each content item is either stated — with its text as published and its source — or not stated (then without text). It is never inferred.',
  evo_never_certifies: 'An evaluation result applies only to the version, configuration and date tested; our own words never say that a system is safe, secure, compliant, lawful or fair. Quote the report’s own finding instead.',
  std_publication_is_not_adoption: 'A standard’s publication is not its adoption: a claim needs its kind of evidence, and the body that publishes a standard does not adopt or apply it by publishing it.',
  std_claim_names_its_adopter: 'An adoption, reference, use, certification or declaration is recorded only with the body a source names, that source, and the source’s own words quoted.',
  std_adopter_has_its_source: 'The adopting body needs the source that names it; it is never assumed.',
  std_recognition_with_official_reference: 'A harmonised or referenced status in law needs the official reference: the act, its address and the source that shows it.',
  std_version_stated_with_source: 'Versions are separate: a stated version needs its source; "not stated" has no version; a catalogue entry is linked only with the version stated.',
  std_versions_separate: 'Versions are separate: the catalogue entry linked is another version than the one the record states.',
  std_certification_with_certifier: 'A certification is recorded only with the certifying body and the source that states it.',
  std_quote_is_short: 'A quotation is a short passage of the evidence (at most 1500 characters) with its source — never the text of a standard.',
  std_date_has_its_source: 'A date needs the source that states it.',
  std_never_says_complies: 'Our own words never say that something complies with or conforms to a standard. Say who states what and quote the source.',
  acc_institution_has_its_source: 'The institution is recorded only as a source names it, with that source; "kind of body only" has a kind and no name.',
  acc_legal_basis_has_its_source: 'A legal basis is quoted (instrument, provision, text and the official text as its source), named by a source (instrument and source), recorded as none stated by a source, or not yet checked (no text).',
  acc_formal_status_has_its_source: 'The status of the legal basis needs the source that states it.',
  acc_practice_separate_from_law: 'A right in law is not evidence that it is available in practice: the practical availability needs its own source (never the legal text) and the date it was checked; "use documented" needs the evidence of use.',
  acc_guidance_with_address: 'A documented procedure needs the address of the official page or guidance that documents it.',
  acc_sectors_as_stated: 'Sectors are recorded only as a source states them, with that source.',
  acc_stated_never_inferred: 'Each item (who may use it, procedure, time limits, costs, human review, appeal, remedies, languages, accessibility) is either stated — with its text as published and its source — or not stated (then without text). It is never inferred.',
  acc_codes_only_when_stated: 'Remedy types and language codes are recorded only when the source states the remedies or the languages.',
  acc_use_with_source_and_period: 'Evidence of use needs the source’s words, the source and the period it covers; a number needs what it counts.',
  acc_short_quotation: "Shorten this quotation to 300 characters: the source's licence does not allow longer reuse.",
  acc_never_advises: 'Never legal advice: our own words describe the mechanism as its sources state it; they never address the reader or say what a person is entitled to or should do. Quote the source and name the official body instead.',
  obs_links_confirmed_by_a_person: 'Only a person can confirm a link.',
};

export function observatoryAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const actor = (c: any): Actor => { const s = c.get('staff'); return { name: s.name, kind: 'person', staffId: s.id, admin: isAdminRole(s.role) }; };
  const body = async (c: any) => c.req.json().catch(() => null);
  const fail = (c: any, e: unknown) => {
    if (e instanceof ObservatoryError) return c.json({ error: e.code, ...e.extra }, e.status as 400);
    const pg = e as { code?: string; constraint?: string; message?: string };
    if (pg.code === '23514') {
      const name = pg.constraint ?? Object.keys(CONSTRAINTS).find((k) => pg.message?.includes(k)) ?? '';
      return c.json({ error: 'invalid', message: CONSTRAINTS[name] ?? 'A value breaks a rule of the dataset.', constraint: name || null }, 400);
    }
    throw e;
  };
  const defOf = (c: any) => observatoryBySlug(c.req.param('slug'));

  app.get('/', async (c) => {
    const counts = (await db.query<any>(`SELECT dataset, state, count(*)::int AS n FROM obs_records GROUP BY 1, 2`)).rows;
    const ds = (await db.query<any>(`SELECT id, name, status, public FROM ds_datasets WHERE id = ANY($1::text[])`, [OBSERVATORY_DEFS.map((d) => d.dataset)])).rows;
    return c.json({ items: OBSERVATORY_DEFS.map((d) => ({ dataset: d.dataset, slug: d.slug, label: d.label, plural: d.plural, prefix: d.prefix, api: d.apiPath,
      name: ds.find((x) => x.id === d.dataset)?.name ?? d.plural, status: ds.find((x) => x.id === d.dataset)?.status ?? null, listed_publicly: ds.find((x) => x.id === d.dataset)?.public ?? false,
      counts: Object.fromEntries(counts.filter((x) => x.dataset === d.dataset).map((x) => [x.state, x.n])) })) });
  });

  app.get('/:slug/meta', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const sources = (await db.query<any>(`SELECT l.source_id, l.role, l.collect, l.keywords, l.note, s.name, s.country, s.category, s.connector, s.collection, s.access, s.access_note, s.enabled, s.last_success_at,
        (SELECT max(a.started_at) FROM src_attempts a WHERE a.source_id = s.id) AS last_attempt_at
      FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = $1 ORDER BY l.collect DESC, s.country NULLS FIRST, s.name`, [d.dataset])).rows;
    return c.json({ ...metaOf(d), slug: d.slug, all_fields: d.fields.map((f) => ({ name: f.name, label: f.label, kind: f.kind, table: f.table, public: f.public !== false, required: f.required === true ? true : typeof f.required === 'function' ? 'conditional' : false,
        help: f.help ?? null, entity: f.entity ?? null, vocab: f.vocab ? Object.entries(f.vocab).map(([code, e]) => ({ code, ...e })) : null, filter: !!f.filter, max: f.max ?? null, quote_limit: f.quoteLimit ?? null })),
      rules: d.methodology.rules, wording: d.methodology.wording, sources,
      can: { prepare: isAdminRole(c.get('staff').role) && !!PREPARE[d.dataset], prepare_label: PREPARE_LABEL[d.dataset] ?? null, collect: isAdminRole(c.get('staff').role) && !!COLLECT[d.dataset] } });
  });

  app.get('/:slug/records', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    return c.json(await listRecords(db, d, c.req.query()));
  });
  app.post('/:slug/records', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const b = await body(c);
    if (!b || typeof b.fields !== 'object') return c.json({ error: 'invalid' }, 400);
    try {
      const r = await createRecord(db, d, { fields: b.fields, sources: Array.isArray(b.sources) ? b.sources : [], events: Array.isArray(b.events) ? b.events : [], claims: Array.isArray(b.claims) ? b.claims : [], origin: 'manual' }, actor(c));
      await audit(deps, c.get('staff'), `created a candidate (${d.plural})`, r.id);
      return c.json(r, 201);
    } catch (e) { return fail(c, e); }
  });

  const full = async (d: NonNullable<ReturnType<typeof observatoryBySlug>>, id: string) => {
    const r = await loadRecord(db, d, id);
    if (!r) return null;
    const items = checklist(d, r);
    return { ...r, checklist: items, checklist_blocking: items.filter((x) => !x.ok && !x.warn).length, checklist_warnings: items.filter((x) => !x.ok && x.warn).length,
      verification: await verificationOf(db, d, id), mentions: await mentionsOf(db, d, id), trail: await historyOf(db, id), versions: await recordHistory(db, d.recordType, id),
      changes: (await db.query<any>(`SELECT change, date, note, created_by FROM obs_changes WHERE record_id = $1 ORDER BY id DESC`, [id])).rows,
      // values a backfill added from the record's own source, with quotation and check result (migration 388); the editor shows them
      field_provenance: await publicFieldProvenance(db, d.recordType, id, { labels: Object.fromEntries(d.fields.map((f) => [f.name, f.label])) }) };
  };
  app.get('/:slug/records/:id', async (c) => {
    const d = defOf(c), id = c.req.param('id').toUpperCase();
    if (!d || !idPattern(d).test(id)) return c.json({ error: 'not_found' }, 404);
    const r = await full(d, id);
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  app.put('/:slug/records/:id', async (c) => {
    const d = defOf(c), id = c.req.param('id').toUpperCase();
    if (!d || !idPattern(d).test(id)) return c.json({ error: 'not_found' }, 404);
    const b = await body(c);
    if (!b) return c.json({ error: 'invalid' }, 400);
    try {
      await updateRecord(db, d, id, { fields: b.fields ?? {}, sources: Array.isArray(b.sources) ? b.sources : undefined, events: Array.isArray(b.events) ? b.events : undefined,
        claims: Array.isArray(b.claims) ? b.claims : undefined, links: Array.isArray(b.links) ? b.links : undefined }, actor(c), { note: b.note ?? null });
      await audit(deps, c.get('staff'), `edited a record (${d.plural})`, id);
      return c.json(await full(d, id));
    } catch (e) { return fail(c, e); }
  });
  const move = (path: string, run: (d: any, id: string, a: Actor, b: any) => Promise<unknown>, what: string) => app.post(`/:slug/records/:id/${path}`, async (c) => {
    const d = defOf(c), id = c.req.param('id').toUpperCase();
    if (!d || !idPattern(d).test(id)) return c.json({ error: 'not_found' }, 404);
    const b = (await body(c)) ?? {};
    try {
      const r = await run(d, id, actor(c), b);
      await audit(deps, c.get('staff'), `${what} (${d.plural})`, id, b.reason ? { reason: String(b.reason).slice(0, 300) } : undefined);
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });
  move('submit', (d, id, a, b) => submitRecord(db, d, id, a, b.note), 'sent a record to review');
  move('publish', (d, id, a, b) => publishRecord(db, d, id, a, { acknowledge: b.acknowledge === true, note: b.note }), 'approved and published a record');
  move('unpublish', (d, id, a, b) => moveRecord(db, d, id, 'unpublished', a, b.reason), 'unpublished a record');
  move('reject', (d, id, a, b) => moveRecord(db, d, id, 'rejected', a, b.reason), 'rejected a record');
  move('reopen', (d, id, a, b) => moveRecord(db, d, id, 'in_review', a, b.reason), 'reopened a record');

  app.get('/:slug/records/:id/preview', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const r = await publicRecord(db, d, c.req.param('id'), { preview: true });
    return r ? c.json({ ...r, preview: true }) : c.json({ error: 'not_found' }, 404);
  });
  app.get('/:slug/records/:id/versions/:v', async (c) => {
    const d = defOf(c), id = c.req.param('id').toUpperCase(), v = Number(c.req.param('v'));
    if (!d || !idPattern(d).test(id) || !Number.isInteger(v) || v < 1) return c.json({ error: 'not_found' }, 404);
    const r = await versionSnapshot(db, d.recordType, id, v);
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  app.get('/:slug/entities', async (c) => {
    const d = defOf(c);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const q = c.req.query();
    return c.json(await listEntities(db, { q: q.q, type: q.type, country: q.country, page: q.page }));
  });

  app.post('/:slug/prepare', async (c) => {
    const d = defOf(c);
    if (!d || !PREPARE[d.dataset]) return c.json({ error: 'not_found' }, 404);
    if (!isAdminRole(c.get('staff').role)) return c.json({ error: 'not_allowed' }, 403);
    const r = await PREPARE[d.dataset]!(deps);
    await audit(deps, c.get('staff'), `linked the sources and created the first candidates (${d.plural})`, d.dataset);
    return c.json(r);
  });
  app.post('/:slug/collect', async (c) => {
    const d = defOf(c);
    if (!d || !COLLECT[d.dataset]) return c.json({ error: 'not_found' }, 404);
    if (!isAdminRole(c.get('staff').role)) return c.json({ error: 'not_allowed' }, 403);
    const r = await COLLECT[d.dataset]!(deps);
    await audit(deps, c.get('staff'), `queued the collection of the sources (${d.plural})`, d.dataset);
    return c.json(r, 202);
  });
  return app;
}
