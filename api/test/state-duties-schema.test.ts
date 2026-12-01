// Duties on the state (S3), package P0: the schema of migrations 369 and 370 (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
// §3.3–3.4; lead decisions of the release-1 content run). Both engines. Only what the DATABASE keeps (the store, the
// monthly check and the API are packages P7–P9):
//   * a duty needs its article, its words and a deadline that fits its kind;
//   * "done", "partly" and "as reported by the Commission" need an official source, its words and the retrieval time, and
//     a delivery date or the statement that the date is not established; done_after_deadline only when an established
//     date is after the due date at the precision both have;
//   * "no official notice found" needs a search that found nothing in every required place on its "as of" day (at commit);
//   * the AI-check account approves a first release only, per law; a run item waits for the owner's approval;
//   * ledgers are append-only; nothing is deleted; the public switch is off; the stubs answer 404.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';
import { importRelease, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { aiCheckAccount } from '../src/modules/verification/ai-check-account.js';
import { readSearchPlaces, seedSearchPlaces } from '../src/jobs/state-duties-seed.js';
import { GATE_TABLES, gateVerdict } from '../src/modules/publishing/monthly-gate.js';
import { runItems } from '../src/jobs/monthly-update-approve.js';
import { resolveSubject, openDatasets } from '../src/modules/corrections/subjects.js';
import { STATE_DUTIES_ROUTES } from '../src/routes/state-duties.js';
import { HISTORY_ROUTES } from '../src/routes/law-provisions-history.js';
import { plan } from '../src/jobs/monthly-update.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
const hex = () => crypto.randomBytes(4).toString('hex');

async function person(ctx: Ctx) {
  return (await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test Reviewer','super_admin','x',false) RETURNING id`, [`r-${hex()}@staff.test`])).rows[0].id as string;
}
async function run(ctx: Ctx) {
  return (await q(ctx, `INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test', now(), now(), now(), true) RETURNING id::int AS id`)).rows[0].id as number;
}
/** A coded law in scope, with its current text version. */
async function scope(ctx: Ctx) {
  const key = `test-act-${hex()}`;
  const rec = (await q(ctx, `INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, official_url) VALUES ('legal','law','NL',$1,'in_force',true,'published', now(), 'https://law.example.org/act') RETURNING id`, [`Act ${key}`])).rows[0].id;
  const rel: Release = { release: 'test', codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-12-01', coder: 'Test coder',
    laws: [{ law: { key, record_id: rec, short: 'Test Act', jurisdiction: 'Testland', text_version: 'As enacted', language: 'en', source_url: 'https://law.example.org/act' },
      cells: CURRENT_CODEBOOK.provisions.map((p) => ({ provision: p.key, value: 'absent' as const, note: 'Not found in the text.' })) }] };
  await importRelease(ctx.db, rel);
  const tv = `${key}@as-enacted`;
  await q(ctx, `INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, language, source_url, retrieved_at, is_current) VALUES ($1,$2,10,'adopted','official_journal','law','en','https://law.example.org/act', now(), true)`, [tv, key]);
  await q(ctx, `INSERT INTO sd_law_scope (law_id) VALUES ($1)`, [key]);
  return { law: key, tv };
}
const DUTY = { duty_type: 'guidance', addressee_as_written: 'The Authority', addressee_kind: 'single_body', what: 'Issue guidelines on the practical application of the Act.', articles: 'Article 6(5)',
  quote: 'The Authority shall, no later than 2 February 2026, provide guidelines.', deadline_kind: 'absolute', deadline_on: '2026-02-02', deadline_on_basis: 'stated_in_document', deadline_quote: 'no later than 2 February 2026' };
async function duty(ctx: Ctx, s: { law: string; tv: string }, n: number, o: Record<string, unknown> = {}) {
  const d = { ...DUTY, ...o } as Record<string, any>;
  const id = `SD-${s.law}-${String(n).padStart(3, '0')}`;
  await q(ctx, `INSERT INTO sd_duties (id, law_id, text_version_id, codebook_version, duty_type, addressee_as_written, addressee_kind, addressee_group, what, articles, quote, quote_language, quote_translation, source_url, deadline_kind, deadline_on, deadline_on_basis,
      deadline_computed, deadline_rule_text, deadline_anchor, deadline_offset, deadline_quote, recurrence, note, coded_on, coder, retrieved_at, state, approval_basis, approval_ref, approved_by_staff, approved_at, run_id, created_by_kind)
    VALUES ($1,$2,$3,1,$4,$5,$6,$7,$8,$9,$10,$11,$12,'https://law.example.org/act',$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,'2026-12-01','Test coder', now(),$23,$24,$25,$26,$27,$28,'ai_model')`,
    [id, s.law, s.tv, d.duty_type, d.addressee_as_written, d.addressee_kind, d.addressee_group ?? null, d.what, d.articles, d.quote, d.quote_language ?? null, d.quote_translation ?? null, d.deadline_kind, d.deadline_on ?? null,
      d.deadline_on ? d.deadline_on_basis : null, d.deadline_computed ?? false, d.deadline_rule_text ?? null, d.deadline_anchor ?? null, d.deadline_offset ?? null, d.deadline_quote ?? null, d.recurrence ?? null, d.note ?? null,
      d.state ?? 'candidate', d.approval_basis ?? 'person_review', d.approval_ref ?? null, d.staff ?? null, d.staff ? new Date().toISOString() : null, d.run_id ?? null]);
  return id;
}
async function unit(ctx: Ctx, dutyId: string, code = 'self', jurisdiction = 'Testland') {
  await q(ctx, `INSERT INTO sd_units (duty_id, unit_code, unit_name, jurisdiction) VALUES ($1,$2,$3,$4)`, [dutyId, code, code === 'self' ? 'The Authority' : `Member ${code}`, jurisdiction]);
}
const EVIDENCE = { evidence_url: 'https://authority.example.org/guidelines', evidence_quote: 'The Authority today published its guidelines.', evidence_kind: 'regulator_site', evidence_retrieved_at: '2026-12-01T10:00:00Z' };
async function delivery(ctx: Ctx, dutyId: string, o: Record<string, unknown> = {}, table: 'sd_delivery' = 'sd_delivery') {
  const d = { unit_code: 'self', period: 'once', status: 'not_assessed', ...o } as Record<string, any>;
  return (await q(ctx, `INSERT INTO ${table} (duty_id, unit_code, period, due_on, due_on_basis, status, delivered_on, delivered_on_basis, delivered_on_not_established, evidence_url, evidence_quote, evidence_kind, evidence_language, evidence_translation,
      evidence_date, evidence_date_basis, evidence_retrieved_at, part_note, as_of, state, approval_basis, approval_ref, approved_by_staff, approved_at, run_id, origin)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26) RETURNING id::int AS id`,
    [dutyId, d.unit_code, d.period, d.due_on ?? null, d.due_on ? 'stated_in_document' : null, d.status, d.delivered_on ?? null, d.delivered_on ? 'official_announcement' : null, d.not_established ?? false, d.evidence_url ?? null, d.evidence_quote ?? null,
      d.evidence_kind ?? null, d.evidence_language ?? null, d.evidence_translation ?? null, d.evidence_date ?? null, d.evidence_date ? 'publication_metadata' : null, d.evidence_retrieved_at ?? null, d.part_note ?? null, d.as_of ?? null,
      d.state ?? 'candidate', d.approval_basis ?? 'person_review', d.approval_ref ?? null, d.staff ?? null, d.staff ? new Date().toISOString() : null, d.run_id ?? null, d.origin ?? 'person'])).rows[0].id as number;
}

describe('S3 duties on the state: the schema (migration 369)', () => {
  it('a duty carries its article, its words and a deadline that fits its kind', async () => {
    const ctx = await setup();
    const s = await scope(ctx);
    const id = await duty(ctx, s, 1);
    expect((await q(ctx, `SELECT deadline_on, deadline_on_precision, coded_on_precision, state, created_by_kind FROM sd_duties WHERE id = $1`, [id])).rows[0])
      .toEqual({ deadline_on: '2026-02-02', deadline_on_precision: 'day', coded_on_precision: 'day', state: 'candidate', created_by_kind: 'ai_model' });
    await expect(duty(ctx, s, 2, { quote: ' ' })).rejects.toThrow(/sd_duties_evidence_required/);
    await expect(duty(ctx, s, 2, { quote: 'x'.repeat(601) })).rejects.toThrow(/sd_duties_quote_short/);
    await expect(duty(ctx, s, 2, { quote_language: 'it' })).rejects.toThrow(/sd_duties_translation_marked/);
    await expect(duty(ctx, s, 2, { deadline_quote: null })).rejects.toThrow(/sd_duties_absolute_deadline/);
    await expect(duty(ctx, s, 2, { deadline_kind: 'relative', deadline_on: null, deadline_quote: null })).rejects.toThrow(/sd_duties_relative_deadline/);
    await expect(duty(ctx, s, 2, { deadline_kind: 'recurring', deadline_quote: null })).rejects.toThrow(/sd_duties_recurring_deadline/);
    await expect(duty(ctx, s, 2, { deadline_kind: 'none_stated' })).rejects.toThrow(/sd_duties_no_deadline/);
    await expect(duty(ctx, s, 2, { addressee_kind: 'each_of_group' })).rejects.toThrow(/sd_duties_group_named/);
    await expect(duty(ctx, s, 2, { duty_type: 'other' })).rejects.toThrow(/sd_duties_other_has_note/);
    await expect(duty(ctx, s, 2, { duty_type: 'penalty' })).rejects.toThrow(/sd_duties_duty_type_check/);
    await expect(duty(ctx, s, 2, { deadline_on: '2026-02-30x' })).rejects.toThrow(/aip_partial_date/);
    // what fits: a relative deadline with the rule, the anchor and the offset (also counted back), the date marked as computed;
    // a yearly duty without a first date (none_stated with a recurrence); a month-only date
    await duty(ctx, s, 2, { deadline_kind: 'relative', deadline_rule_text: 'within twelve months of entry into force', deadline_anchor: 'entry_into_force', deadline_offset: 'P12M', deadline_on: '2027-01-01', deadline_computed: true, deadline_quote: null });
    await duty(ctx, s, 3, { deadline_kind: 'relative', deadline_rule_text: 'nine months before the date of application', deadline_anchor: 'application', deadline_offset: '-P9M', deadline_on: null, deadline_quote: null });
    await duty(ctx, s, 4, { deadline_kind: 'none_stated', deadline_on: null, deadline_quote: null, recurrence: 'P1Y' });
    await duty(ctx, s, 5, { deadline_kind: 'recurring', deadline_on: '2028-01', recurrence: 'P2Y' });
    expect((await q(ctx, `SELECT deadline_on_precision FROM sd_duties WHERE id = $1`, [`SD-${s.law}-005`])).rows[0].deadline_on_precision).toBe('month');
    // the id names the law; a duty belongs to a law in scope and to a text version of that law
    await expect(q(ctx, `UPDATE sd_duties SET id = 'SD-another-law-001' WHERE id = $1`, [id])).rejects.toThrow(/never change|sd_duties_id_names_the_law/);
    const other = await scope(ctx);
    await expect(duty(ctx, { law: s.law, tv: other.tv }, 9)).rejects.toThrow(/foreign key|fkey/);
    await expect(q(ctx, `DELETE FROM sd_duties WHERE id = $1`, [id])).rejects.toThrow(/no_delete/);
    await expect(q(ctx, `DELETE FROM sd_law_scope WHERE law_id = $1`, [other.law])).rejects.toThrow(/no_delete/);
  });

  it('a status that says an act was performed needs an official source; "after the deadline" follows the dates at their own precision', async () => {
    const ctx = await setup();
    const s = await scope(ctx);
    const id = await duty(ctx, s, 1);
    await unit(ctx, id);
    const nothing = await delivery(ctx, id);   // not assessed: needs nothing, and is a row (shown, never hidden)
    expect((await q(ctx, `SELECT status, state, origin FROM sd_delivery WHERE id = $1`, [nothing])).rows[0]).toEqual({ status: 'not_assessed', state: 'candidate', origin: 'person' });
    const set = (o: Record<string, unknown>) => q(ctx, `UPDATE sd_delivery SET status = $2, due_on = $3, due_on_basis = 'stated_in_document', delivered_on = $4, delivered_on_basis = $5, delivered_on_not_established = $6, evidence_url = $7, evidence_quote = $8,
        evidence_kind = $9, evidence_retrieved_at = $10, part_note = $11, as_of = $12, evidence_date = $13, evidence_date_basis = $14 WHERE id = $1`,
      [nothing, o.status, o.due_on ?? '2026-02-02', o.delivered_on ?? null, o.delivered_on ? 'official_announcement' : null, o.not_established ?? false, o.evidence_url ?? null, o.evidence_quote ?? null, o.evidence_kind ?? null,
        o.evidence_retrieved_at ?? null, o.part_note ?? null, o.as_of === undefined ? '2026-12-01' : o.as_of, o.evidence_date ?? null, o.evidence_date ? 'publication_metadata' : null]);
    // done without a source, without its words, without the retrieval time, or without a date
    await expect(set({ status: 'done', delivered_on: '2026-01-20' })).rejects.toThrow(/sd_delivery_evidenced/);
    await expect(set({ status: 'done', delivered_on: '2026-01-20', ...EVIDENCE, evidence_quote: ' ' })).rejects.toThrow(/sd_delivery_evidenced/);
    await expect(set({ status: 'done', delivered_on: '2026-01-20', ...EVIDENCE, evidence_retrieved_at: null })).rejects.toThrow(/sd_delivery_evidenced/);
    await expect(set({ status: 'done', ...EVIDENCE })).rejects.toThrow(/sd_delivery_evidenced/);
    await expect(set({ status: 'done', delivered_on: '2026-01-20', ...EVIDENCE, evidence_url: 'http://authority.example.org/x' })).rejects.toThrow(/sd_delivery_evidence_url_check/);
    await expect(set({ status: 'done', delivered_on: '2026-01-20', ...EVIDENCE, evidence_kind: 'news' })).rejects.toThrow(/sd_delivery_evidence_kind_check/);   // official sources only
    await expect(set({ status: 'done', delivered_on: '2026-01-20', ...EVIDENCE, as_of: null })).rejects.toThrow(/sd_delivery_as_of_stated/);
    await set({ status: 'done', delivered_on: '2026-01-20', ...EVIDENCE });
    // "done (date not established)": the source shows the act, not when; the page date is kept apart and decides nothing
    await set({ status: 'done', not_established: true, ...EVIDENCE, evidence_date: '2026-03-15' });
    expect((await q(ctx, `SELECT delivered_on, delivered_on_not_established, evidence_date, evidence_date_precision FROM sd_delivery WHERE id = $1`, [nothing])).rows[0])
      .toEqual({ delivered_on: null, delivered_on_not_established: true, evidence_date: '2026-03-15', evidence_date_precision: 'day' });
    await expect(set({ status: 'done_after_deadline', not_established: true, ...EVIDENCE, evidence_date: '2026-03-15' })).rejects.toThrow(/sd_after_deadline_fits/);   // never derived from the page date
    await expect(set({ status: 'done', not_established: true, delivered_on: '2026-01-20', ...EVIDENCE })).rejects.toThrow(/sd_delivery_date_or_not_established/);
    // after the deadline: only when the date IS after, at the precision both dates have
    await expect(set({ status: 'done_after_deadline', delivered_on: '2026-02-01', ...EVIDENCE })).rejects.toThrow(/sd_after_deadline_fits/);
    await expect(set({ status: 'done_after_deadline', delivered_on: '2026-02', ...EVIDENCE })).rejects.toThrow(/sd_after_deadline_fits/);     // February 2026 against 2 February 2026: not shown to be after
    await expect(set({ status: 'done_after_deadline', delivered_on: '2026', ...EVIDENCE })).rejects.toThrow(/sd_after_deadline_fits/);
    await expect(set({ status: 'done', delivered_on: '2026-07-10', ...EVIDENCE })).rejects.toThrow(/sd_after_deadline_fits/);                 // "done" is not said of a date after the deadline
    await set({ status: 'done', delivered_on: '2026-02', ...EVIDENCE });
    await set({ status: 'done_after_deadline', delivered_on: '2026-03', ...EVIDENCE });
    await set({ status: 'done_after_deadline', delivered_on: '2026-07-10', ...EVIDENCE });
    // partly says which part
    await expect(set({ status: 'partly', delivered_on: '2026-01-20', ...EVIDENCE })).rejects.toThrow(/sd_delivery_part_named/);
    await set({ status: 'partly', delivered_on: '2026-01-20', ...EVIDENCE, part_note: 'The guidelines cover two of the four topics the Article names.' });
    // "as reported by the European Commission": the Commission's statement is the only evidence, so the source is an EU institution's page
    await expect(set({ status: 'as_reported_by_commission', not_established: true })).rejects.toThrow(/sd_delivery_evidenced/);
    await expect(set({ status: 'as_reported_by_commission', not_established: true, ...EVIDENCE })).rejects.toThrow(/sd_commission_report_fits/);
    await set({ status: 'as_reported_by_commission', not_established: true, ...EVIDENCE, evidence_kind: 'eu_institution' });
    // there is no status "missed"
    await expect(set({ status: 'missed' })).rejects.toThrow(/sd_delivery_status_check/);
    // one record per duty, unit and period; a record of a unit that does not exist is refused
    await expect(delivery(ctx, id)).rejects.toThrow(/sd_delivery_duty_id_unit_code_period_key/);
    await expect(delivery(ctx, id, { unit_code: 'DE' })).rejects.toThrow(/foreign key|fkey/);
    await delivery(ctx, id, { period: '2028-08-02', origin: 'ai_research' });
    await expect(delivery(ctx, id, { period: 'next year' })).rejects.toThrow(/sd_delivery_period_check/);
  });

  it('"no official notice found" can be said only of a list of places read on that day (checked at commit)', async () => {
    const ctx = await setup();
    const s = await scope(ctx);
    const id = await duty(ctx, s, 1, { addressee_kind: 'each_of_group', addressee_group: 'the Member States' });
    await unit(ctx, id, 'DE', 'Germany'); await unit(ctx, id, 'FR', 'France');
    await duty(ctx, s, 99);   // the "other duty" a place is scoped to: places name existing duties (migration 372)
    const seed = [
      { id: 'P-DE-GAZETTE', jurisdiction: 'Germany', unit_code: 'DE', body: 'Federal Gazette', name: 'Bundesgesetzblatt', url: 'https://gazette.example.de/', kind: 'official_gazette', language: 'de', search_terms: ['KI-Verordnung'], required: true },
      { id: 'P-DE-MINISTRY', jurisdiction: 'Germany', unit_code: 'DE', body: 'Ministry', name: 'Ministry news', url: 'https://ministry.example.de/', kind: 'government_site', required: false },
      { id: 'P-GROUP-LIST', jurisdiction: 'Testland', unit_code: 'each Member State', body: 'The Commission', name: 'List of authorities', url: 'https://commission.example.eu/list', kind: 'eu_institution', required: true, duty_ids: [id] },
      { id: 'P-OTHER-DUTY', jurisdiction: 'Germany', unit_code: 'DE', body: 'Regulator', name: 'A place for another duty', url: 'https://regulator.example.de/', kind: 'regulator_site', required: true, duty_ids: [`SD-${s.law}-099`] },
    ];
    expect(readSearchPlaces({ places: [{ id: 'x', url: 'http://x', kind: 'news' }] }).problems.length).toBeGreaterThanOrEqual(5);
    expect(await seedSearchPlaces(ctx.db, { places: seed, by: 'test' })).toMatchObject({ places_in_file: 4, added: 4, updated: 0, not_in_file: [] });
    expect(await seedSearchPlaces(ctx.db, { places: seed, by: 'test' })).toMatchObject({ added: 0, updated: 0 });   // idempotent
    expect(await seedSearchPlaces(ctx.db, { places: [{ ...seed[0], name: 'Bundesgesetzblatt Teil I' }], by: 'test' })).toMatchObject({ added: 0, updated: 1, not_in_file: ['P-DE-MINISTRY', 'P-GROUP-LIST', 'P-OTHER-DUTY'] });   // never deleted, never retired
    await expect(seedSearchPlaces(ctx.db, { file: '/nonexistent/places.json' })).rejects.toThrow(/not there yet/);
    await expect(q(ctx, `DELETE FROM sd_search_places WHERE id = 'P-DE-MINISTRY'`)).rejects.toThrow(/no_delete/);

    const de = await delivery(ctx, id, { unit_code: 'DE', due_on: '2025-08-02' });
    const absent = (as_of = '2026-12-01') => q(ctx, `UPDATE sd_delivery SET status = 'no_official_notice_found', as_of = $2 WHERE id = $1`, [de, as_of]);
    const search = (place: string, result: string, on = '2026-12-01') => q(ctx, `INSERT INTO sd_searches (delivery_id, place_id, searched_on, terms, result, http_status, hit_passage) VALUES ($1,$2,$3,'{KI-Verordnung}',$4,200,$5)`,
      [de, place, on, result, result === 'possible_notice' ? 'the designation of the market surveillance authority' : null]);
    await expect(absent()).rejects.toThrow(/sd_absence_listed: .* no place was searched on 2026-12-01/);
    await search('P-DE-MINISTRY', 'nothing_found');                       // an optional place alone is not enough
    await expect(absent()).rejects.toThrow(/required place P-DE-GAZETTE was not read/);
    await search('P-DE-GAZETTE', 'unreachable');                          // an unreachable required place blocks the status
    await expect(absent()).rejects.toThrow(/required place P-DE-GAZETTE was not read/);
    await search('P-DE-GAZETTE', 'nothing_found');
    await expect(absent()).rejects.toThrow(/required place P-GROUP-LIST was not read/);   // the place for every member unit of this duty
    await search('P-GROUP-LIST', 'possible_notice');                      // a possible notice is a lead for a person, not an absence
    await expect(absent()).rejects.toThrow(/required place P-GROUP-LIST was not read/);
    await search('P-GROUP-LIST', 'nothing_found');
    await absent();                                                       // P-OTHER-DUTY is for another duty
    expect((await q(ctx, `SELECT status, as_of::text AS as_of FROM sd_delivery WHERE id = $1`, [de])).rows[0]).toEqual({ status: 'no_official_notice_found', as_of: '2026-12-01' });
    // a new "as of" day needs that day's searches: the old date stays
    await expect(absent('2027-01-04')).rejects.toThrow(/no place was searched on 2027-01-04/);
    // within one transaction the searches may come after the status (the rule is read at commit)
    await ctx.db.transaction(async (tx) => {
      await tx.query(`UPDATE sd_delivery SET as_of = '2027-01-04' WHERE id = $1`, [de]);
      for (const p of ['P-DE-GAZETTE', 'P-GROUP-LIST']) await tx.query(`INSERT INTO sd_searches (delivery_id, place_id, searched_on, result) VALUES ($1,$2,'2027-01-04','nothing_found')`, [de, p]);
    });
    // a retired place is no longer required; searches are never changed or deleted
    await q(ctx, `UPDATE sd_search_places SET active = false, retired_at = now() WHERE id = 'P-GROUP-LIST'`);
    await expect(q(ctx, `UPDATE sd_searches SET result = 'nothing_found' WHERE delivery_id = $1`, [de])).rejects.toThrow(/append_only/);
    await expect(q(ctx, `DELETE FROM sd_searches WHERE delivery_id = $1`, [de])).rejects.toThrow(/no_delete/);
    await expect(search('P-DE-GAZETTE', 'possible_notice').then(() => q(ctx, `INSERT INTO sd_searches (delivery_id, place_id, searched_on, result) VALUES ($1,'P-DE-GAZETTE','2027-02-01','possible_notice')`, [de]))).rejects.toThrow(/sd_searches_hit_has_passage/);
  });

  it('the AI-check account approves a first release only, per law; a run item waits for the owner; ledgers never change', async () => {
    const ctx = await setup();
    const s = await scope(ctx), who = await person(ctx), ai = await aiCheckAccount(ctx.db);
    const AI = { state: 'published', staff: ai.id, approval_basis: 'first_release_ai_checked', approval_ref: 'aip_verdicts: campaign 9' };
    const id = await duty(ctx, s, 1, AI);
    expect((await q(ctx, `SELECT state, approval_basis, first_published_at IS NOT NULL AS first FROM sd_duties WHERE id = $1`, [id])).rows[0]).toEqual({ state: 'published', approval_basis: 'first_release_ai_checked', first: true });
    await unit(ctx, id);
    await expect(duty(ctx, s, 2, { ...AI, approval_ref: null })).rejects.toThrow(/sd_duties_published_by_an_approving_account|name the verdicts/);
    await expect(duty(ctx, s, 2, { ...AI, approval_basis: 'person_review' })).rejects.toThrow(/the AI-check account approves nothing but first-release items/);
    await expect(duty(ctx, s, 2, { ...AI, staff: who })).rejects.toThrow(/the AI-checked basis needs the AI-check account/);
    const r = await run(ctx);
    await expect(duty(ctx, s, 2, { ...AI, run_id: r })).rejects.toThrow(/came in with monthly update/);
    // a delivery record of the first release, on the AI check
    const del = await delivery(ctx, id, { ...AI, status: 'done', due_on: '2026-02-02', delivered_on: '2026-01-20', as_of: '2026-12-01', ...EVIDENCE, origin: 'ai_research' });
    // a run item: listed for the owner's approval and held until it is given (the gate reads the run stamp)
    const d2 = await duty(ctx, s, 2);
    await unit(ctx, d2);
    const held = await delivery(ctx, d2, { run_id: r, origin: 'collector' });
    expect(GATE_TABLES['state-duties']).toMatchObject({ table: 'sd_delivery' });
    expect(await gateVerdict(ctx.db, 'state-duties', held)).toEqual({ run: r });
    expect(await runItems(ctx.db, r, 'state-duties')).toEqual([String(held)]);
    const publish = (basis = 'person_review', staff = who) => q(ctx, `UPDATE sd_delivery SET state = 'published', approval_basis = $2, approval_ref = 'x', approved_by_staff = $3, approved_at = now() WHERE id = $1`, [held, basis, staff]);
    await expect(publish('first_release_ai_checked', ai.id)).rejects.toThrow(/came in with monthly update/);
    await expect(publish()).rejects.toThrow(/monthly_approval_required/);
    await q(ctx, `INSERT INTO mu_dataset_approvals (run_id, dataset, decision, staff_id, staff_name, staff_role) VALUES ($1,'state-duties','approved',$2,'Test Owner','super_admin')`, [r, who]);
    await publish();
    // a monthly change of a published record is a candidate VERSION with its own run stamp, gated under the record's id
    const r2 = await run(ctx);
    const ver = (o: Record<string, unknown>) => q(ctx, `INSERT INTO sd_delivery_versions (delivery_id, change_kind, prev_version_id, status, due_on, due_on_basis, delivered_on, delivered_on_basis, evidence_url, evidence_quote, evidence_kind, evidence_retrieved_at, as_of,
        change_reason, state, approval_basis, approval_ref, approved_by_staff, approved_at, run_id, origin, review_note)
      VALUES ($1,$2,$3,'done','2026-02-02','stated_in_document','2026-01-20','official_announcement',$4,$5,$6,$7,'2026-12-01',$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id::int AS id`,
      [del, o.kind ?? 'first_record', o.prev ?? null, EVIDENCE.evidence_url, EVIDENCE.evidence_quote, EVIDENCE.evidence_kind, EVIDENCE.evidence_retrieved_at, o.reason ?? null, o.state ?? 'candidate', o.basis ?? 'person_review', o.ref ?? null,
        o.staff ?? null, o.staff ? new Date().toISOString() : null, o.run_id ?? null, o.origin ?? 'person', o.review_note ?? null]);
    const v1 = (await ver({ state: 'published', staff: ai.id, basis: 'first_release_ai_checked', ref: 'aip_verdicts: campaign 9' })).rows[0].id;
    await expect(ver({ kind: 'status_change', prev: v1, state: 'published', staff: ai.id, basis: 'first_release_ai_checked', ref: 'x' })).rejects.toThrow(/an AI-checked approval is for a first release only/);
    await expect(ver({ kind: 'as_of_renewal', prev: v1, state: 'published', staff: who, run_id: r2, origin: 'collector' })).rejects.toThrow(/monthly_approval_required/);
    const cand = (await ver({ kind: 'as_of_renewal', prev: v1, run_id: r2, origin: 'collector' })).rows[0].id;
    expect(await runItems(ctx.db, r2, 'state-duties')).toEqual([String(del)]);
    await expect(ver({ kind: 'correction', prev: v1 })).rejects.toThrow(/sd_dlv_reason_required/);
    await expect(ver({ kind: 'correction', prev: v1, reason: 'The date was misread.', state: 'published', staff: who })).rejects.toThrow(/sd_dlv_correction_is_logged/);
    // a published version never changes; only the superseded stamp and a withdrawal with its note
    await expect(q(ctx, `UPDATE sd_delivery_versions SET status = 'partly', part_note = 'x' WHERE id = $1`, [v1])).rejects.toThrow(/ledger_immutable/);
    await expect(q(ctx, `DELETE FROM sd_delivery_versions WHERE id = $1`, [v1])).rejects.toThrow(/no_delete/);
    await q(ctx, `UPDATE sd_delivery_versions SET superseded_at = now(), superseded_by = $2 WHERE id = $1`, [v1, cand]);
    await expect(q(ctx, `UPDATE sd_delivery_versions SET superseded_at = now() + interval '1 day' WHERE id = $1`, [v1])).rejects.toThrow(/ledger_immutable/);
    // once the law's first release is closed, a person approves; it cannot be reopened
    await q(ctx, `UPDATE sd_law_scope SET first_release_open = false, first_release_closed_by = 'test' WHERE law_id = $1`, [s.law]);
    await expect(duty(ctx, s, 3, AI)).rejects.toThrow(/the first release of the state duties of law .* is closed/);
    await expect(q(ctx, `UPDATE sd_law_scope SET first_release_open = true WHERE law_id = $1`, [s.law])).rejects.toThrow(/first_release_closed/);
    await duty(ctx, s, 3, { state: 'published', staff: who });
    // the ledger of a duty: a correction keeps the text version, and is logged
    const dv = (o: Record<string, unknown>) => q(ctx, `INSERT INTO sd_duty_versions (duty_id, law_id, text_version_id, codebook_version, change_kind, prev_version_id, content, change_reason, state, approved_by_staff, approved_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11) RETURNING id::int AS id`, [id, s.law, o.tv ?? s.tv, o.codebook ?? 1, o.kind ?? 'first_coding', o.prev ?? null, JSON.stringify({ what: DUTY.what, quote: DUTY.quote }), o.reason ?? null,
      o.state ?? 'candidate', o.staff ?? null, o.staff ? new Date().toISOString() : null]);
    const d1 = (await dv({ state: 'published', staff: who })).rows[0].id;
    await q(ctx, `INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, amending_act, language, source_url, retrieved_at) VALUES ($1,$2,20,'amended','official_consolidation','law','Amending Act','en','https://law.example.org/act2', now())`, [`${s.law}@amended`, s.law]);
    await expect(dv({ kind: 'correction', prev: d1, reason: 'x', tv: `${s.law}@amended` })).rejects.toThrow(/kind_fits: a correction keeps the text version/);
    await expect(dv({ kind: 'text_change', prev: d1 })).rejects.toThrow(/kind_fits: a text_change moves to a later text version/);
    await expect(dv({ kind: 'codebook_change', prev: d1, reason: 'x' })).rejects.toThrow(/kind_fits: a codebook_change needs another codebook version/);
    await dv({ kind: 'text_change', prev: d1, tv: `${s.law}@amended` });   // a deadline moved by an amendment
    await expect(q(ctx, `UPDATE sd_duty_versions SET content = '{}'::jsonb WHERE id = $1`, [d1])).rejects.toThrow(/ledger_immutable/);
  });
});

describe('S2/S3 wiring of package P0: switched off and stubbed', () => {
  it('the public routes answer 404 while switched off (and while they are stubs), and are not in the OpenAPI description', async () => {
    const ctx = await setup();
    expect((await q(ctx, `SELECT public_api FROM sd_settings`)).rows[0].public_api).toBe(false);
    expect((await q(ctx, `SELECT public_api, public_api_history, ledger_mirror FROM lpm_settings`)).rows[0]).toEqual({ public_api: true, public_api_history: false, ledger_mirror: false });
    for (const p of STATE_DUTIES_ROUTES) {
      const res = await ctx.app.request(`/v1/state-duties${p.replace(':id', 'SD-eu-ai-act-001')}`);
      expect(res.status, p).toBe(404);
      expect(await res.json(), p).toEqual({ error: 'not_published' });
    }
    for (const p of HISTORY_ROUTES) expect((await ctx.app.request(`/v1/law-provisions${p.replace(':id', 'eu-ai-act').replace(':key', 'definition_ai_system')}`)).status, p).toBe(404);
    // the existing matrix routes are untouched by the router mounted beside them
    expect((await ctx.app.request('/v1/law-provisions/meta')).status).toBe(200);
    expect((await ctx.app.request('/v1/law-provisions/codebook')).status).toBe(200);
    const spec = JSON.stringify(await (await ctx.app.request('/v1/openapi.json')).json());
    expect(spec).toContain('/v1/state-duties/meta');   // described since package P9 landed (it still answers 404 while switched off)
    // S2 history (package P3) is described now; its routes still answer 404 while lpm_settings.public_api_history is off (above)
    expect(spec).toMatch(/law-provisions\/history\.csv/);
  });

  it('the admin routes need the Law & Standards area and answer "not built" until their packages land', async () => {
    const ctx = await setup();
    const admin = await staffCaller(ctx, 'admin'), advisor = await staffCaller(ctx, 'advisor');
    for (const p of ['/state-duties', '/state-duties/delivery/queue']) {   // S3 admin (package P9) operates: the same area rule
      expect((await advisor('GET', p)).status, p).toBe(403);
      expect((await admin('GET', p)).status, p).toBe(200);
    }
    // S2 admin (package P4) operates: the same area rule
    for (const p of ['/law-provisions/versions/signals', '/law-provisions/versions/queue']) {
      expect((await advisor('GET', p)).status, p).toBe(403);
      expect((await admin('GET', p)).status, p).toBe(200);
    }
    expect((await admin('PUT', '/state-duties/public-api', { on: true })).status).toBe(403);   // a Super Administrator only
    expect((await q(ctx, `SELECT public_api FROM sd_settings`)).rows[0].public_api).toBe(false);
    expect((await admin('GET', '/law-provisions')).status).toBe(200);   // the existing matrix admin still answers
  });

  it('the monthly plan has the three new steps for their targets, and corrections know the new subject types but take none yet', async () => {
    const ctx = await setup();
    const steps = plan();
    expect(steps.find((x) => x.key === 'state-duties-check')).toMatchObject({ phase: 1, dataset: 'state-duties', kind: 'collect' });
    expect(steps.find((x) => x.key === 'provision-matrix-text-watch')).toMatchObject({ phase: 2, dataset: 'law-text-versions', kind: 'verify' });
    expect(steps.find((x) => x.key === 'provision-matrix-text-queue')).toMatchObject({ phase: 4, dataset: 'law-text-versions', kind: 'detect' });
    const order = steps.map((x) => x.key);
    expect(order.indexOf('provision-matrix-text-watch')).toBeGreaterThan(order.indexOf('law-recheck'));
    expect(order.indexOf('provision-matrix-text-queue')).toBeGreaterThan(order.indexOf('change-detect'));
    // corrections: the subject types exist; their datasets open with their own public switch (both off today)
    const open = await openDatasets(ctx.db);
    expect(open).not.toContain('state-duties');
    expect(open).not.toContain('law-provision-matrix');
    const s = await scope(ctx);
    const id = await duty(ctx, s, 1, { state: 'published', staff: await person(ctx) });
    await unit(ctx, id);
    const del = await delivery(ctx, id, { state: 'published', staff: await person(ctx) });
    expect(await resolveSubject(ctx.db, 'state-duties', id, 'sd_duty')).toBeNull();   // switched off: nothing is revealed
    await q(ctx, `UPDATE sd_settings SET public_api = true`);
    expect(await resolveSubject(ctx.db, 'state-duties', id, 'sd_duty')).toMatchObject({ subject_type: 'sd_duty', subject_id: id, version_source: null });
    expect(await resolveSubject(ctx.db, 'state-duties', String(del), 'sd_delivery')).toMatchObject({ subject_type: 'sd_delivery', subject_id: String(del) });
    expect(await resolveSubject(ctx.db, 'state-duties', `SD-${s.law}-099`, 'sd_duty')).toBeNull();
    await q(ctx, `UPDATE lpm_settings SET public_api_history = true`);
    expect(await openDatasets(ctx.db)).toEqual(expect.arrayContaining(['state-duties', 'law-provision-matrix']));
    expect(await resolveSubject(ctx.db, 'law-provision-matrix', `${s.law}/${CURRENT_CODEBOOK.provisions[0]!.key}`, 'lpm_cell')).toBeNull();   // a candidate answer is not public
    // the migrations of this package are in the manifest
    const manifest = JSON.parse(fs.readFileSync(new URL('../migrations/manifest.json', import.meta.url), 'utf8')).files.map((f: any) => f.file);
    expect(manifest).toEqual(expect.arrayContaining(['367_law_text_versions.sql', '368_law_text_versions_backfill.sql', '369_state_duties.sql', '370_state_duties_search_places_seed.sql', '371_registry_public_reports.sql',
      '372_over_time_state_duties_fixes.sql']));
  });
});
