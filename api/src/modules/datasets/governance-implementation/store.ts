// AI Governance Implementation Observatory — the codebook (indicators, versions, researcher decisions), observations
// (values with source and evidence, or explicit missing-data states), proposals from the derivation and the disabled
// scoring framework. Migration 145; docs/GOVERNANCE-IMPLEMENTATION.md.
//
// Who may do what (checked by the admin routes through the permission table, and again here):
//   * edit the codebook, record observations, confirm or reject proposals: a person with observatories:edit;
//   * approve or withdraw an indicator, approve a scoring methodology: a researcher (or the Super Administrator) holding
//     observatories:approve_indicators — the decision is recorded with person, date and methodology reference.
// No AI. No score, index or ranking is computed anywhere (see scoringStatus).
import type { Db } from '../../../db.js';
import { getSetting } from '../../config/store.js';
import { CODEBOOK, SEED_ORIGIN, UPDATE_FREQUENCIES, VALUE_TYPES, LAYERS, type AllowedValue } from './codebook.js';
import { RULES } from './derive.js';
import { monthlyGate } from '../../publishing/monthly-gate.js';

export interface Actor { name: string; staffId: string; role: string }
export class GovError extends Error {
  constructor(public readonly code: string, public readonly status: 400 | 403 | 404 | 409 = 400, public readonly detail?: unknown) { super(code); }
}

export const CODEBOOK_FIELDS = ['dimension', 'layer', 'name', 'concept', 'operational_definition', 'unit', 'value_type', 'allowed_values', 'source_description', 'coding_rules',
  'evidence_requirements', 'missing_data_treatment', 'update_frequency', 'limitations', 'derivation'] as const;
type CodebookField = typeof CODEBOOK_FIELDS[number];
const TEXT_FIELDS = ['name', 'concept', 'operational_definition', 'unit', 'source_description', 'coding_rules', 'evidence_requirements', 'missing_data_treatment', 'limitations'] as const;
export const REQUIRED_FOR_APPROVAL = TEXT_FIELDS;

const snapshotOf = (r: Record<string, unknown>) => Object.fromEntries(CODEBOOK_FIELDS.map((k) => [k, r[k] ?? null]));

/** Writes the draft codebook seeded from the brief. Never overwrites an indicator that exists. */
export async function seedCodebook(outer: Db, by = 'governance seed') {
  return outer.transaction(async (db) => {
    let created = 0, kept = 0;
    for (const [i, s] of CODEBOOK.entries()) {
      const ins = (await db.query<{ id: string }>(`INSERT INTO gov_indicators (id, dimension, layer, name, concept, operational_definition, unit, value_type, allowed_values, source_description,
          coding_rules, evidence_requirements, missing_data_treatment, update_frequency, limitations, derivation, origin, position, created_by, updated_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$19) ON CONFLICT (id) DO NOTHING RETURNING id`,
        [s.id, s.dimension, s.layer, s.name, s.concept, s.operational_definition, s.unit, s.value_type, JSON.stringify(s.allowed_values), s.source_description,
          s.coding_rules, s.evidence_requirements, s.missing_data_treatment, s.update_frequency, s.limitations, s.derivation, SEED_ORIGIN, (i + 1) * 10, by])).rows[0];
      if (!ins) { kept++; continue; }
      await db.query(`INSERT INTO gov_indicator_versions (indicator_id, version, snapshot, saved_by, change_note) VALUES ($1, 1, $2::jsonb, $3, $4) ON CONFLICT DO NOTHING`,
        [s.id, JSON.stringify(snapshotOf(s as unknown as Record<string, unknown>)), by, 'Draft seeded from the brief\'s dimensions (awaiting a researcher\'s approval).']);
      created++;
    }
    return { created, kept, total: CODEBOOK.length };
  });
}

// ------------------------------------------------------------------ indicators

export async function listIndicators(db: Db, f: { status?: string; dimension?: string; layer?: string } = {}) {
  const w: string[] = [], p: unknown[] = [];
  for (const k of ['status', 'dimension', 'layer'] as const) if (f[k]) { p.push(f[k]); w.push(`i.${k} = $${p.length}`); }
  return (await db.query<any>(`SELECT i.*, d.label AS dimension_label, d.position AS dimension_position,
      (SELECT count(*)::int FROM gov_observations o WHERE o.indicator_id = i.id AND o.review_state = 'proposed') AS proposed,
      (SELECT count(*)::int FROM gov_observations o WHERE o.indicator_id = i.id AND o.review_state = 'confirmed') AS confirmed
    FROM gov_indicators i JOIN gov_dimensions d ON d.id = i.dimension ${w.length ? 'WHERE ' + w.join(' AND ') : ''}
    ORDER BY d.position, i.position, i.id`, p)).rows;
}

export async function getIndicator(db: Db, id: string) {
  const i = (await db.query<any>(`SELECT i.*, d.label AS dimension_label FROM gov_indicators i JOIN gov_dimensions d ON d.id = i.dimension WHERE i.id = $1`, [id])).rows[0];
  if (!i) return null;
  const versions = (await db.query<any>(`SELECT version, snapshot, saved_by, saved_at, change_note FROM gov_indicator_versions WHERE indicator_id = $1 ORDER BY version DESC`, [id])).rows;
  const decisions = (await db.query<any>(`SELECT id, version, decision, staff_name, staff_role, decided_at, methodology_ref, note FROM gov_indicator_approvals WHERE indicator_id = $1 ORDER BY decided_at DESC, id DESC`, [id])).rows;
  return { ...i, versions, decisions };
}

function validateCodebook(v: Partial<Record<CodebookField, unknown>>) {
  const bad = (field: string, why: string) => { throw new GovError('invalid', 400, { field, why }); };
  if (v.layer !== undefined && !(String(v.layer) in LAYERS)) bad('layer', 'unknown layer');
  if (v.value_type !== undefined && !(VALUE_TYPES as readonly string[]).includes(String(v.value_type))) bad('value_type', 'one of categorical, count, amount, date, text');
  if (v.update_frequency !== undefined && !(UPDATE_FREQUENCIES as readonly string[]).includes(String(v.update_frequency))) bad('update_frequency', 'unknown frequency');
  if (v.derivation !== undefined && v.derivation !== null && !RULES[String(v.derivation)]) bad('derivation', 'unknown rule');
  if (v.allowed_values !== undefined) {
    if (!Array.isArray(v.allowed_values)) bad('allowed_values', 'a list');
    const codes = new Set<string>();
    for (const a of v.allowed_values as AllowedValue[]) {
      if (!a || typeof a.code !== 'string' || !/^[a-z_]{1,40}$/.test(a.code) || typeof a.label !== 'string' || !a.label.trim() || typeof a.definition !== 'string' || !a.definition.trim()) bad('allowed_values', 'each value needs a code (a–z, _), a label and a definition');
      if (codes.has(a.code)) bad('allowed_values', 'codes must be distinct');
      codes.add(a.code);
    }
  }
  for (const k of TEXT_FIELDS) if (v[k] !== undefined && (typeof v[k] !== 'string' || String(v[k]).length > 6000)) bad(k, 'text up to 6,000 characters');
  if (v.name !== undefined && !String(v.name).trim()) bad('name', 'required');
}

/** A new draft indicator (a person). */
export async function createIndicator(outer: Db, input: Record<string, unknown>, actor: Actor) {
  if (typeof input.id !== 'string' || !/^GOV-[A-Z]{3}-[0-9]{2}$/.test(input.id)) throw new GovError('invalid', 400, { field: 'id', why: 'GOV-XXX-00' });
  const v = Object.fromEntries(CODEBOOK_FIELDS.filter((k) => input[k] !== undefined).map((k) => [k, input[k]])) as Partial<Record<CodebookField, unknown>>;
  validateCodebook(v);
  for (const k of ['dimension', 'layer', 'name', 'value_type', 'update_frequency'] as const) if (v[k] === undefined) throw new GovError('invalid', 400, { field: k, why: 'required' });
  return outer.transaction(async (db) => {
    if ((await db.query(`SELECT 1 FROM gov_indicators WHERE id = $1`, [input.id])).rows.length) throw new GovError('exists', 409);
    await db.query(`INSERT INTO gov_indicators (id, dimension, layer, name, concept, operational_definition, unit, value_type, allowed_values, source_description, coding_rules,
        evidence_requirements, missing_data_treatment, update_frequency, limitations, derivation, origin, position, created_by, updated_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,'person',(SELECT coalesce(max(position), 0) + 10 FROM gov_indicators),$17,$17)`,
      [input.id, v.dimension, v.layer, v.name, v.concept ?? '', v.operational_definition ?? '', v.unit ?? '', v.value_type, JSON.stringify(v.allowed_values ?? []), v.source_description ?? '',
        v.coding_rules ?? '', v.evidence_requirements ?? '', v.missing_data_treatment ?? '', v.update_frequency, v.limitations ?? '', v.derivation ?? null, actor.name]);
    const row = (await db.query<any>(`SELECT * FROM gov_indicators WHERE id = $1`, [input.id])).rows[0];
    await db.query(`INSERT INTO gov_indicator_versions (indicator_id, version, snapshot, saved_by, change_note) VALUES ($1, 1, $2::jsonb, $3, $4)`,
      [input.id, JSON.stringify(snapshotOf(row)), actor.name, typeof input.change_note === 'string' ? input.change_note.slice(0, 500) : 'Created']);
    return row;
  });
}

/**
 * Edits the codebook entry. Every change makes a new version; an approved indicator becomes a draft again (a researcher
 * approves the new version). Editing the coding rules of an indicator with a derivation detaches the derivation unless
 * `keep_derivation` says the rule still matches the new wording.
 */
export async function updateIndicator(outer: Db, id: string, input: Record<string, unknown>, actor: Actor) {
  const v = Object.fromEntries(CODEBOOK_FIELDS.filter((k) => input[k] !== undefined).map((k) => [k, input[k]])) as Partial<Record<CodebookField, unknown>>;
  validateCodebook(v);
  return outer.transaction(async (db) => {
    const cur = (await db.query<any>(`SELECT * FROM gov_indicators WHERE id = $1`, [id])).rows[0];
    if (!cur) throw new GovError('not_found', 404);
    if (cur.status === 'withdrawn') throw new GovError('withdrawn', 409);
    const changed = (Object.keys(v) as CodebookField[]).filter((k) => JSON.stringify(v[k] ?? null) !== JSON.stringify(cur[k] ?? null));
    if (!changed.length) return { indicator: cur, changed: [] as string[], new_version: false };
    if (changed.includes('coding_rules') && cur.derivation && !input.keep_derivation && !changed.includes('derivation')) { v.derivation = null; changed.push('derivation'); }
    const next = { ...cur, ...v };
    const version = cur.version + 1;
    await db.query(`UPDATE gov_indicators SET dimension = $2, layer = $3, name = $4, concept = $5, operational_definition = $6, unit = $7, value_type = $8, allowed_values = $9::jsonb,
        source_description = $10, coding_rules = $11, evidence_requirements = $12, missing_data_treatment = $13, update_frequency = $14, limitations = $15, derivation = $16,
        version = $17, status = 'draft', approved_version = NULL, approved_by_staff = NULL, approved_by_name = NULL, approved_at = NULL, methodology_ref = NULL, approval_note = NULL, approval_basis = 'person',
        updated_by = $18, updated_at = now() WHERE id = $1`,
      [id, next.dimension, next.layer, next.name, next.concept, next.operational_definition, next.unit, next.value_type, JSON.stringify(next.allowed_values ?? []), next.source_description,
        next.coding_rules, next.evidence_requirements, next.missing_data_treatment, next.update_frequency, next.limitations, next.derivation ?? null, version, actor.name]);
    const row = (await db.query<any>(`SELECT * FROM gov_indicators WHERE id = $1`, [id])).rows[0];
    await db.query(`INSERT INTO gov_indicator_versions (indicator_id, version, snapshot, saved_by, change_note) VALUES ($1,$2,$3::jsonb,$4,$5)`,
      [id, version, JSON.stringify(snapshotOf(row)), actor.name, typeof input.change_note === 'string' && input.change_note.trim() ? input.change_note.slice(0, 500) : `Changed: ${changed.join(', ')}`]);
    return { indicator: row, changed, new_version: true, was_approved: cur.status === 'approved' };
  });
}

/** A researcher's decision on the current version: approve (with the methodology reference) or withdraw. */
export async function decideIndicator(outer: Db, id: string, input: { decision?: unknown; methodology_ref?: unknown; note?: unknown; version?: unknown }, actor: Actor) {
  const decision = input.decision;
  if (decision !== 'approve' && decision !== 'withdraw') throw new GovError('invalid', 400, { field: 'decision', why: 'approve or withdraw' });
  const ref = typeof input.methodology_ref === 'string' ? input.methodology_ref.trim() : '';
  if (!ref || ref.length > 500) throw new GovError('methodology_ref_required', 400);
  const note = typeof input.note === 'string' && input.note.trim() ? input.note.trim().slice(0, 1000) : null;
  return outer.transaction(async (db) => {
    const cur = (await db.query<any>(`SELECT * FROM gov_indicators WHERE id = $1`, [id])).rows[0];
    if (!cur) throw new GovError('not_found', 404);
    // The decision is about the version the researcher read.
    if (input.version !== undefined && Number(input.version) !== cur.version) throw new GovError('version_changed', 409, { current: cur.version });
    if (decision === 'approve') {
      if (cur.status === 'approved') throw new GovError('already_approved', 409);
      if (cur.status === 'withdrawn') throw new GovError('withdrawn', 409);
      const missing = REQUIRED_FOR_APPROVAL.filter((k) => !String(cur[k] ?? '').trim());
      if (missing.length) throw new GovError('codebook_incomplete', 409, { missing });
      if (cur.value_type === 'categorical' && !(cur.allowed_values ?? []).length) throw new GovError('codebook_incomplete', 409, { missing: ['allowed_values'] });
      await db.query(`UPDATE gov_indicators SET status = 'approved', approval_basis = 'person', approved_version = version, approved_by_staff = $2, approved_by_name = $3, approved_at = now(), methodology_ref = $4, approval_note = $5,
          updated_by = $3, updated_at = now() WHERE id = $1`, [id, actor.staffId, actor.name, ref, note]);
    } else {
      if (cur.status === 'withdrawn') throw new GovError('withdrawn', 409);
      await db.query(`UPDATE gov_indicators SET status = 'withdrawn', updated_by = $2, updated_at = now() WHERE id = $1`, [id, actor.name]);
    }
    await db.query(`INSERT INTO gov_indicator_approvals (indicator_id, version, decision, staff_id, staff_name, staff_role, methodology_ref, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, cur.version, decision === 'approve' ? 'approved' : 'withdrawn', actor.staffId, actor.name, actor.role, ref, note]);
    return (await db.query<any>(`SELECT * FROM gov_indicators WHERE id = $1`, [id])).rows[0];
  });
}

// ------------------------------------------------------------------ observations

const isoDay = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (v: unknown, max = 2000) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const safeUrl = (v: unknown) => { const s = str(v, 2000); if (!s) return null; try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.toString() : null; } catch { return null; } };

export async function listObservations(db: Db, f: { indicator?: string; jurisdiction?: string; review_state?: string; origin?: string; page?: number; pageSize?: number } = {}) {
  const w: string[] = [], p: unknown[] = [];
  if (f.indicator) { p.push(f.indicator); w.push(`o.indicator_id = $${p.length}`); }
  if (f.jurisdiction) { p.push(f.jurisdiction); w.push(`o.jurisdiction = $${p.length}`); }
  if (f.review_state) { p.push(f.review_state); w.push(`o.review_state = $${p.length}`); }
  if (f.origin === 'derived') w.push(`o.origin LIKE 'derived:%'`); else if (f.origin === 'person') w.push(`o.origin = 'person'`);
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const size = Math.min(Math.max(f.pageSize ?? 50, 1), 200), page = Math.max(f.page ?? 1, 1);
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM gov_observations o ${where}`, p)).rows[0]!.n;
  const items = (await db.query<any>(`SELECT o.*, i.name AS indicator_name, i.status AS indicator_status, i.version AS indicator_current_version, i.value_type, i.allowed_values, c.name AS jurisdiction_name
    FROM gov_observations o JOIN gov_indicators i ON i.id = o.indicator_id JOIN countries c ON c.code = o.jurisdiction ${where}
    ORDER BY CASE o.review_state WHEN 'proposed' THEN 0 WHEN 'confirmed' THEN 1 ELSE 2 END, o.indicator_id, c.name, o.period DESC, o.id LIMIT ${size} OFFSET ${(page - 1) * size}`, p)).rows;
  const counts = (await db.query<any>(`SELECT review_state, count(*)::int AS n FROM gov_observations GROUP BY 1`)).rows;
  return { items, total, page, pages: Math.max(1, Math.ceil(total / size)), counts };
}

/** A person records an observation: a value with source and evidence, or a missing-data state. It is confirmed by that person. */
export async function recordObservation(outer: Db, input: Record<string, unknown>, actor: Actor) {
  const ind = (await outer.query<any>(`SELECT * FROM gov_indicators WHERE id = $1`, [input.indicator_id])).rows[0];
  if (!ind) throw new GovError('not_found', 404);
  if (ind.status === 'withdrawn') throw new GovError('withdrawn', 409);
  const status = String(input.value_status ?? '');
  if (!['value', 'not_collected', 'not_applicable', 'no_evidence_found'].includes(status)) throw new GovError('invalid', 400, { field: 'value_status' });
  const period = str(input.period, 10);
  if (!period || !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(period)) throw new GovError('invalid', 400, { field: 'period', why: 'YYYY, YYYY-MM or YYYY-MM-DD' });
  const row = {
    value_code: status === 'value' && ind.value_type === 'categorical' ? str(input.value_code, 40) : null,
    value_number: status === 'value' && (ind.value_type === 'count' || ind.value_type === 'amount') && input.value_number !== undefined && input.value_number !== null && input.value_number !== '' ? Number(input.value_number) : null,
    value_currency: status === 'value' && ind.value_type === 'amount' ? str(input.value_currency, 3) : null,
    value_date: status === 'value' && ind.value_type === 'date' ? str(input.value_date, 10) : null,
    value_text: status === 'value' && ind.value_type === 'text' ? str(input.value_text, 2000) : null,
  };
  if (row.value_number !== null && !Number.isFinite(row.value_number)) throw new GovError('invalid', 400, { field: 'value_number' });
  return outer.transaction(async (db) => {
    const prior = (await db.query<{ id: number }>(`SELECT id FROM gov_observations WHERE indicator_id = $1 AND jurisdiction = $2 AND period = $3 AND review_state = 'confirmed'`,
      [ind.id, input.jurisdiction, period])).rows[0];
    if (prior && !input.replace) throw new GovError('observation_exists', 409, { id: prior.id });
    if (prior) await db.query(`UPDATE gov_observations SET review_state = 'withdrawn', decision_note = $2 WHERE id = $1`, [prior.id, `Replaced by ${actor.name}.`]);
    const r = (await db.query<any>(`INSERT INTO gov_observations (indicator_id, indicator_version, jurisdiction, period, as_of, value_status, value_code, value_number, value_currency, value_date, value_text,
        source_url, source_title, source_publisher, evidence_quote, coding_note, search_note, searched_on, review_state, origin, created_by, confirmed_by_staff, confirmed_by_name, confirmed_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'confirmed','person',$19,$20,$19,now()) RETURNING *`,
      [ind.id, ind.version, input.jurisdiction, period, isoDay(input.as_of) ? input.as_of : null, status, row.value_code, row.value_number, row.value_currency, row.value_date, row.value_text,
        safeUrl(input.source_url), str(input.source_title, 300), str(input.source_publisher, 300), str(input.evidence_quote, 1500), str(input.coding_note, 2000),
        status === 'no_evidence_found' ? str(input.search_note, 2000) : null, status === 'no_evidence_found' && isoDay(input.searched_on) ? input.searched_on : null,
        actor.name, actor.staffId])).rows[0];
    return r;
  });
}

/** A person confirms a proposal (optionally after reading its evidence); any other confirmed one of the period is replaced. */
export async function decideObservation(outer: Db, id: number, input: { decision?: unknown; note?: unknown }, actor: Actor) {
  const decision = input.decision;
  if (decision !== 'confirm' && decision !== 'reject') throw new GovError('invalid', 400, { field: 'decision', why: 'confirm or reject' });
  const note = str(input.note, 1000);
  if (decision === 'reject' && !note) throw new GovError('reason_required', 400);
  return outer.transaction(async (db) => {
    const o = (await db.query<any>(`SELECT * FROM gov_observations WHERE id = $1`, [id])).rows[0];
    if (!o) throw new GovError('not_found', 404);
    if (o.review_state !== 'proposed') throw new GovError('wrong_state', 409, { state: o.review_state });
    if (decision === 'confirm') await gated(db, id);
    if (decision === 'reject') {
      await db.query(`UPDATE gov_observations SET review_state = 'rejected', decision_note = $2, confirmed_by_name = NULL WHERE id = $1`, [id, `${note} (${actor.name})`]);
    } else {
      await db.query(`UPDATE gov_observations SET review_state = 'withdrawn', decision_note = $1 WHERE indicator_id = $2 AND jurisdiction = $3 AND period = $4 AND review_state = 'confirmed'`,
        [`Replaced by a confirmed proposal (${actor.name}).`, o.indicator_id, o.jurisdiction, o.period]);
      await db.query(`UPDATE gov_observations SET review_state = 'confirmed', confirmation_basis = 'person', confirmation_decision = NULL, confirmed_by_staff = $2, confirmed_by_name = $3, confirmed_at = now(), decision_note = coalesce($4, decision_note), recheck_reason = NULL WHERE id = $1`,
        [id, actor.staffId, actor.name, note]);
    }
    return (await db.query<any>(`SELECT * FROM gov_observations WHERE id = $1`, [id])).rows[0];
  });
}

/** The owner's per-database approval of a monthly update (modules/publishing/monthly-gate.ts). */
async function gated(db: Db, id: number | string) {
  try { await monthlyGate(db, 'governance-implementation', id); } catch (e) {
    if ((e as { code?: string }).code === 'monthly_approval_required') throw new GovError('monthly_approval_required', 409, { message: (e as Error).message, run: (e as { runId?: number }).runId });
    if ((e as { code?: string }).code === 'run_stamp_missing') throw new GovError('run_stamp_missing', 409, { message: (e as Error).message });
    throw e;
  }
}

/** The parts of a proposed (or withdrawn) observation that may be corrected before a decision: its source, dates, evidence. */
export const OBSERVATION_EDITABLE = ['source_url', 'source_title', 'source_publisher', 'as_of', 'evidence_quote', 'coding_note', 'evidence_refs'] as const;
function cleanObservationPatch(patch: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const k of OBSERVATION_EDITABLE) {
    if (!(k in patch)) continue;
    const v = patch[k];
    if (k === 'source_url') { const u = v == null || v === '' ? null : safeUrl(v); if (v != null && v !== '' && !u) throw new GovError('invalid', 400, { field: k, why: 'an http(s) address' }); out[k] = u; }
    else if (k === 'as_of') { if (v != null && v !== '' && !isoDay(v)) throw new GovError('invalid', 400, { field: k, why: 'YYYY-MM-DD' }); out[k] = v || null; }
    else if (k === 'evidence_refs') { if (!Array.isArray(v)) throw new GovError('invalid', 400, { field: k, why: 'a list' }); out[k] = v; }
    else out[k] = str(v, k === 'evidence_quote' ? 1500 : k === 'coding_note' ? 2000 : 300);
  }
  return out;
}
/**
 * Corrects the source, dates or evidence of an observation that is not confirmed (a person, or an independent check named
 * in `note`). The value itself is never changed here: a different value is a new observation.
 */
export async function correctObservation(db: Db, id: number, patch: Record<string, unknown>, by: string, note: string) {
  const v = cleanObservationPatch(patch);
  const keys = Object.keys(v);
  if (!keys.length) return (await db.query<any>(`SELECT * FROM gov_observations WHERE id = $1`, [id])).rows[0] ?? null;
  const sets = keys.map((k, i) => `${k} = $${i + 2}${k === 'evidence_refs' ? '::jsonb' : ''}`);
  const r = (await db.query<any>(`UPDATE gov_observations SET ${sets.join(', ')}, decision_note = left(concat_ws(' ', decision_note, $${keys.length + 2}::text), 2000)
      WHERE id = $1 AND review_state IN ('proposed','withdrawn') RETURNING *`,
    [id, ...keys.map((k) => (k === 'evidence_refs' ? JSON.stringify(v[k]) : v[k])), `Corrected (${keys.join(', ')}) by ${by}: ${note}`.slice(0, 600)])).rows[0];
  if (!r) throw new GovError('wrong_state', 409);
  return r;
}

/** How an approval by the owner's decision is recorded (migration 257): the decision, never a person's staff account. */
export interface GovOwnerDecision { name: string; reference: string; note: string }
/**
 * Approves an indicator's CURRENT version by the owner's decision (24 Nov 2026, after an independent check of the
 * definitions): approval_basis 'owner_decision', no staff account, the decision kept in the append-only record.
 */
export async function approveIndicatorByOwnerDecision(outer: Db, id: string, o: GovOwnerDecision & { version: number }) {
  return outer.transaction(async (db) => {
    const cur = (await db.query<any>(`SELECT * FROM gov_indicators WHERE id = $1`, [id])).rows[0];
    if (!cur) throw new GovError('not_found', 404);
    if (Number(o.version) !== cur.version) throw new GovError('version_changed', 409, { current: cur.version });
    if (cur.status !== 'draft') throw new GovError(cur.status === 'approved' ? 'already_approved' : 'withdrawn', 409);
    const missing = REQUIRED_FOR_APPROVAL.filter((k) => !String(cur[k] ?? '').trim());
    if (missing.length) throw new GovError('codebook_incomplete', 409, { missing });
    await db.query(`UPDATE gov_indicators SET status = 'approved', approval_basis = 'owner_decision', approved_version = version, approved_by_staff = NULL, approved_by_name = $2, approved_at = now(),
        methodology_ref = $3, approval_note = $4, updated_by = $2, updated_at = now() WHERE id = $1`, [id, o.name, o.reference, o.note]);
    await db.query(`INSERT INTO gov_indicator_approvals (indicator_id, version, decision, staff_id, staff_name, staff_role, methodology_ref, note, basis) VALUES ($1,$2,'approved',NULL,$3,'owner decision',$4,$5,'owner_decision')`,
      [id, cur.version, o.name, o.reference, o.note]);
    return (await db.query<any>(`SELECT * FROM gov_indicators WHERE id = $1`, [id])).rows[0];
  });
}

/**
 * Confirms a PROPOSED observation by the owner's decision (after an independent source check), coded under the
 * indicator's current version. Any other confirmed observation of the period is replaced, as in decideObservation.
 */
export async function confirmObservationByOwnerDecision(outer: Db, id: number, o: GovOwnerDecision) {
  return outer.transaction(async (db) => {
    const ob = (await db.query<any>(`SELECT o.*, i.version AS current_version FROM gov_observations o JOIN gov_indicators i ON i.id = o.indicator_id WHERE o.id = $1`, [id])).rows[0];
    if (!ob) throw new GovError('not_found', 404);
    if (ob.review_state !== 'proposed') throw new GovError('wrong_state', 409, { state: ob.review_state });
    await gated(db, id);
    await db.query(`UPDATE gov_observations SET review_state = 'withdrawn', decision_note = $1 WHERE indicator_id = $2 AND jurisdiction = $3 AND period = $4 AND review_state = 'confirmed'`,
      [`Replaced by an observation confirmed by ${o.name}.`, ob.indicator_id, ob.jurisdiction, ob.period]);
    await db.query(`UPDATE gov_observations SET review_state = 'confirmed', indicator_version = $5, confirmation_basis = 'owner_decision', confirmation_decision = $2, confirmed_by_staff = NULL, confirmed_by_name = $3,
        confirmed_at = now(), decision_note = left(concat_ws(' ', decision_note, $4::text), 2000), recheck_reason = NULL WHERE id = $1`, [id, o.reference, o.name, o.note, ob.current_version]);
    return (await db.query<any>(`SELECT * FROM gov_observations WHERE id = $1`, [id])).rows[0];
  });
}

/** A confirmed observation is withdrawn by a person, with a reason (it stops being public). */
export async function withdrawObservation(db: Db, id: number, reason: unknown, actor: Actor) {
  const note = str(reason, 1000);
  if (!note) throw new GovError('reason_required', 400);
  const r = (await db.query<any>(`UPDATE gov_observations SET review_state = 'withdrawn', decision_note = $2 WHERE id = $1 AND review_state IN ('confirmed','proposed') RETURNING *`, [id, `${note} (${actor.name})`])).rows[0];
  if (!r) throw new GovError('not_found', 404);
  return r;
}

// ------------------------------------------------------------------ scoring: a disabled framework

export const SCORING_GATE = 'governance.scoring_enabled';

/**
 * What scoring support exists. Nothing computes a score, an index or a ranking: there is no code path for it. A future
 * computation would need the gate switched on by the Super Administrator AND a methodology approved by a researcher, and
 * would still be a separate, reviewed change to this code; the public API returns per-indicator observations only.
 */
export async function scoringStatus(db: Db) {
  const gate = Boolean(await getSetting<boolean>(db, SCORING_GATE));
  const m = (await db.query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM gov_scoring_methodologies GROUP BY 1`)).rows;
  const approved = m.find((x) => x.status === 'approved')?.n ?? 0;
  return { gate_enabled: gate, methodologies: Object.fromEntries(m.map((x) => [x.status, x.n])), approved_methodologies: approved, computation: 'none' as const,
    note: 'No composite score, index or ranking is computed. Scoring needs a methodology approved by a researcher and the configuration gate switched on, and even then no computation is implemented.' };
}

export async function listMethodologies(db: Db) {
  return (await db.query<any>(`SELECT id, name, description, reference, indicator_ids, status, approved_by_name, approved_at, created_by, created_at FROM gov_scoring_methodologies ORDER BY created_at DESC`)).rows;
}

export async function recordMethodology(db: Db, input: Record<string, unknown>, actor: Actor) {
  const id = str(input.id, 60), name = str(input.name, 200), description = str(input.description, 6000);
  if (!id || !/^[a-z0-9-]{3,60}$/.test(id) || !name || !description) throw new GovError('invalid', 400, { why: 'id (a–z, 0–9, -), name and description are required' });
  const ids = Array.isArray(input.indicator_ids) ? input.indicator_ids.filter((x): x is string => typeof x === 'string' && /^GOV-[A-Z]{3}-[0-9]{2}$/.test(x)) : [];
  const r = (await db.query<any>(`INSERT INTO gov_scoring_methodologies (id, name, description, reference, indicator_ids, created_by) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING RETURNING *`,
    [id, name, description, str(input.reference, 500), ids, actor.name])).rows[0];
  if (!r) throw new GovError('exists', 409);
  return r;
}

/** A researcher approves or withdraws a methodology record. Approval enables nothing by itself (see scoringStatus). */
export async function decideMethodology(db: Db, id: string, input: { decision?: unknown; reference?: unknown }, actor: Actor) {
  if (input.decision !== 'approve' && input.decision !== 'withdraw') throw new GovError('invalid', 400, { field: 'decision' });
  const cur = (await db.query<any>(`SELECT * FROM gov_scoring_methodologies WHERE id = $1`, [id])).rows[0];
  if (!cur) throw new GovError('not_found', 404);
  if (input.decision === 'approve') {
    const ref = str(input.reference, 500) ?? cur.reference;
    if (!ref) throw new GovError('methodology_ref_required', 400);
    return (await db.query<any>(`UPDATE gov_scoring_methodologies SET status = 'approved', reference = $2, approved_by_staff = $3, approved_by_name = $4, approved_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
      [id, ref, actor.staffId, actor.name])).rows[0];
  }
  return (await db.query<any>(`UPDATE gov_scoring_methodologies SET status = 'withdrawn', updated_at = now() WHERE id = $1 RETURNING *`, [id])).rows[0];
}

export async function overview(db: Db) {
  const ind = (await db.query<any>(`SELECT status, layer, count(*)::int AS n FROM gov_indicators GROUP BY 1, 2`)).rows;
  const byDim = (await db.query<any>(`SELECT d.id, d.label, d.position, count(i.id)::int AS n, count(i.id) FILTER (WHERE i.status = 'approved')::int AS approved FROM gov_dimensions d
    LEFT JOIN gov_indicators i ON i.dimension = d.id GROUP BY d.id, d.label, d.position ORDER BY d.position`)).rows;
  const obs = (await db.query<any>(`SELECT review_state, count(*)::int AS n FROM gov_observations GROUP BY 1`)).rows;
  const pub = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM gov_public_observations`)).rows[0]!.n;
  return { indicators: ind, dimensions: byDim, observations: Object.fromEntries(obs.map((x) => [x.review_state, x.n])), public_observations: pub, scoring: await scoringStatus(db) };
}
