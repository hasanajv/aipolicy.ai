// A small coded release of duties on the state for the tests of packages P7–P10: one law in scope with its current text
// version, three duties (a dated guidance duty on one body; a designation duty on each member of a group, due 2 August
// 2025; a yearly report with no due date stated), their units, search places and delivery rows.
import crypto from 'node:crypto';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';
import { importRelease, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { importDuties, type SdActor, type StateDutiesRelease } from '../src/modules/datasets/state-duties/store.js';
import { importDelivery, type DeliveryFileRow } from '../src/modules/datasets/state-duties/delivery.js';
import { seedSearchPlaces } from '../src/jobs/state-duties-seed.js';
import { aiCheckAccount } from '../src/modules/verification/ai-check-account.js';
import type { setup } from './helpers.js';

export type Ctx = Awaited<ReturnType<typeof setup>>;
export const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
const hex = () => crypto.randomBytes(3).toString('hex');

export async function person(ctx: Ctx, name = 'Test Reviewer'): Promise<SdActor> {
  const id = (await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,'super_admin','x',false) RETURNING id`, [`r-${hex()}@staff.test`, name])).rows[0].id as string;
  return { kind: 'person', name, staffId: id };
}
export async function aiActor(ctx: Ctx): Promise<SdActor> { const a = await aiCheckAccount(ctx.db); return { kind: 'ai_check', name: a.name, staffId: a.id }; }
export async function run(ctx: Ctx) {
  return (await q(ctx, `INSERT INTO mu_runs (status, requested_by, requested_at, started_at, ai_paused, finished_at) VALUES ('completed','Test', now(), now(), true, now()) RETURNING id::int AS id`)).rows[0].id as number;
}

export const EVIDENCE = { evidence_url: 'https://authority.example.org/guidelines', evidence_title: 'Guidelines', evidence_publisher: 'The Authority', evidence_kind: 'regulator_site' as const,
  evidence_quote: 'The Authority today published its guidelines on the practical application of the Act.', evidence_language: 'en', evidence_translation: null, evidence_date: null, evidence_retrieved_at: '2026-12-01T10:00:00Z', evidence_sha256: null };

/** A coded law in scope with its duties, units, places and delivery rows loaded as candidates. */
export async function codedLaw(ctx: Ctx, o: { absence?: 'ok' | 'possible_notice' } = {}) {
  const key = `test-act-${hex()}`;
  const rec = (await q(ctx, `INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, official_url) VALUES ('legal','law','NL',$1,'in_force',true,'published', now(), $2) RETURNING id`,
    [`Act ${key}`, `https://law.example.org/${key}`])).rows[0].id;
  const rel: Release = { release: 'test', codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-12-01', coder: 'Test coder',
    laws: [{ law: { key, record_id: rec, short: 'Test Act', jurisdiction: 'Testland', text_version: 'As enacted', language: 'en', source_url: `https://law.example.org/${key}` },
      cells: CURRENT_CODEBOOK.provisions.map((p) => ({ provision: p.key, value: 'absent' as const, note: 'Not found in the text.' })) }] };
  await importRelease(ctx.db, rel);
  const tv = `${key}@as-enacted`;
  await q(ctx, `INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, language, source_url, retrieved_at, is_current) VALUES ($1,$2,10,'adopted','official_journal','law','en',$3, now(), true)`, [tv, key, `https://law.example.org/${key}`]);
  const id = (n: number) => `SD-${key}-${String(n).padStart(3, '0')}`;
  const base = { law_id: key, source_url: `https://law.example.org/${key}`, quote_language: 'en', coded_on: '2026-12-01', coder: 'Test coder', retrieved_at: '2026-12-01', quote_check: 'pass' as const };
  const sd: StateDutiesRelease = { release: 'test-sd', codebook_version: 1, coded_on: '2026-12-01', coder: 'Test coder', laws: [{ law_id: key }], duties: [
    { ...base, id: id(1), duty_type: 'guidance', addressee_as_written: 'The Authority', addressee_kind: 'single_body', what: 'Issue guidelines on the practical application of the Act.', articles: 'Article 6(5)',
      quote: 'The Authority shall, no later than 2 February 2026, provide guidelines.', deadline_kind: 'absolute', deadline_on: '2026-02-02', deadline_on_basis: 'stated_in_document', deadline_quote: 'no later than 2 February 2026',
      units: [{ unit_code: 'self', unit_name: 'The Authority', jurisdiction: 'Testland' }] },
    { ...base, id: id(2), duty_type: 'authority_designation', addressee_as_written: 'Each Member State', addressee_kind: 'each_of_group', addressee_group: 'the Member States', what: 'Designate the market surveillance authority and make its contact public.',
      articles: 'Article 70(2)', quote: 'Member States shall, by 2 August 2025, designate the authorities.', deadline_kind: 'absolute', deadline_on: '2025-08-02', deadline_on_basis: 'stated_in_document', deadline_quote: 'by 2 August 2025',
      units: [{ unit_code: 'DE', unit_name: 'Germany', jurisdiction: 'Germany', country: 'DE' }, { unit_code: 'FR', unit_name: 'France', jurisdiction: 'France', country: 'FR' }, { unit_code: 'IT', unit_name: 'Italy', jurisdiction: 'Italy', country: 'IT', tracked: false }] },
    { ...base, id: id(3), duty_type: 'report_or_review', addressee_as_written: 'The Authority', addressee_kind: 'single_body', what: 'Report to Parliament on the use of the Act.', articles: 'Article 9',
      quote: 'Beginning in 2027, the Authority shall report annually to Parliament.', deadline_kind: 'none_stated', recurrence: 'P1Y', deadline_rule_text: 'Beginning in 2027, … annually',
      units: [{ unit_code: 'self', unit_name: 'The Authority', jurisdiction: 'Testland' }] },
  ] };
  const imp = await importDuties(ctx.db, sd, { kind: 'system', name: 'test' });
  if (imp.problems.length) throw new Error(JSON.stringify(imp.problems));
  await seedSearchPlaces(ctx.db, { by: 'test', places: [
    { id: `P-${key}-REG`, jurisdiction: 'Testland', unit_code: 'self', body: 'The Authority', name: 'Guidance page', url: 'https://authority.example.org/guidance', kind: 'regulator_site', search_terms: ['guidelines on the practical application'], required: true },
    { id: `P-${key}-DE`, jurisdiction: 'Germany', unit_code: 'DE', body: 'Federal Gazette', name: 'Bundesgesetzblatt', url: 'https://gazette.example.de/search', kind: 'official_gazette', language: 'de', search_terms: ['Marktüberwachungsbehörde'], required: true },
    { id: `P-${key}-FR`, jurisdiction: 'France', unit_code: 'FR', body: 'Journal officiel', name: 'Légifrance', url: 'https://gazette.example.fr/search', kind: 'official_gazette', language: 'fr', search_terms: ['autorité de surveillance du marché'], required: true },
    { id: `P-${key}-LIST`, jurisdiction: 'Testland', unit_code: 'each Member State', body: 'The Commission', name: 'List of authorities', url: 'https://commission.example.eu/list', kind: 'eu_institution', search_terms: ['market surveillance authority'], required: false, duty_ids: [id(2)] },
  ] });
  const row = (r: Partial<DeliveryFileRow> & Pick<DeliveryFileRow, 'id' | 'duty_id' | 'unit_code' | 'status'>): DeliveryFileRow => ({ period: 'once', due_on: null, delivered_on: null, delivered_on_basis: null, evidence_url: null, evidence_title: null,
    evidence_publisher: null, evidence_kind: null, evidence_quote: null, evidence_language: null, evidence_translation: null, evidence_date: null, evidence_retrieved_at: null, evidence_sha256: null, part_note: null, note: null,
    as_of: '2026-12-01', state: 'candidate', searches: [], ...r });
  const absenceResult = o.absence === 'possible_notice' ? 'possible_notice' : 'nothing_found';
  const del = await importDelivery(ctx.db, [
    row({ id: 'T-1', duty_id: id(1), unit_code: 'self', status: 'done', delivered_on: '2026-01-20', delivered_on_basis: 'Date of the guidelines as printed on them.', ...EVIDENCE }),
    row({ id: 'T-2', duty_id: id(2), unit_code: 'DE', status: 'done_after_deadline', delivered_on: '2026-07-29', delivered_on_basis: 'Date of signature of the Act.', ...EVIDENCE, evidence_kind: 'official_gazette', evidence_url: 'https://gazette.example.de/act' }),
    row({ id: 'T-3', duty_id: id(2), unit_code: 'FR', status: 'no_official_notice_found', searches: [
      { place_id: `P-${key}-FR`, searched_on: '2026-12-01', terms: ['autorité de surveillance du marché'], result: absenceResult, http_status: '200', retrieved_at: '2026-12-01T10:00:00Z', page_sha256: null, hit_passage: absenceResult === 'possible_notice' ? 'autorité de surveillance du marché (projet)' : null }] }),
    row({ id: 'T-4', duty_id: id(2), unit_code: 'IT', status: 'not_assessed', as_of: null }),
    row({ id: 'T-5', duty_id: id(3), unit_code: 'self', status: 'not_yet_due', as_of: null }),
  ]);
  if (del.problems.length) throw new Error(JSON.stringify(del.problems));
  return { law: key, tv, id, delivery: del.ids, places: { reg: `P-${key}-REG`, de: `P-${key}-DE`, fr: `P-${key}-FR`, list: `P-${key}-LIST` } };
}

/** Publishes the whole fixture as a person (or the AI-check account) and switches the public API on. */
export async function publishAll(ctx: Ctx, f: Awaited<ReturnType<typeof codedLaw>>, actor?: SdActor) {
  const { decideDuties } = await import('../src/modules/datasets/state-duties/store.js');
  const { decideDelivery } = await import('../src/modules/datasets/state-duties/delivery.js');
  const a = actor ?? (await person(ctx));
  const d = await decideDuties(ctx.db, [f.id(1), f.id(2), f.id(3)], 'approve', a, undefined, { approvalRef: 'aip_verdicts:1' });
  const x = await decideDelivery(ctx.db, Object.values(f.delivery), 'approve', a, undefined, { approvalRef: 'aip_verdicts:1' });
  await q(ctx, `UPDATE sd_settings SET public_api = true`);
  return { duties: d, delivery: x, actor: a };
}
