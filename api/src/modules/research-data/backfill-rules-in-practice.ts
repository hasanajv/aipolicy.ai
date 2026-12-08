// Backfill of the Rules in Practice datasets (Track B1 of docs/prompts/DATASET-EXCELLENCE-PLAN.md): Governance
// Implementation observations (gov_observations), Standards Implementation records (std_adoptions, ST-) and the
// delivery records of Duties on the State (sd_delivery). A backfill line names its table ("table") and fills one EMPTY
// field of one existing record. Each dataset keeps its own rules and its own way of changing a record:
//
//   gov_observations  A confirmed observation is never edited in place (the dataset corrects only proposals, and "a
//                     different value is a new observation"). A filled evidence quotation therefore becomes a NEW
//                     PROPOSED observation: a copy of the confirmed one with the quotation added. It is public only once a
//                     person confirms it (decideObservation), which then replaces the confirmed one. The observation holds
//                     exactly one value (gov_obs_value_with_source_and_evidence); for an indicator coded by a list
//                     ("yes"/"no"), an instrument name (value_text) has no field of its own: blocked, for an editor.
//   std_adoptions     An observatory record: filled through applyCheckCorrections (a new record version, the public change
//                     log), the line's source cited on the record when missing; a date from the record's own source gets
//                     its "Date: source" companion (effective_source) where empty; a sector must be a code of the list.
//   sd_delivery       A published delivery record changes only through a new CANDIDATE version (kind correction, the
//                     ledger is append-only) that waits for a person (publishDeliveryVersion). Evidence belongs only to a
//                     status that claims something (the "no claim" rule): on "no official notice found" it is blocked.
// A field that already holds a value is NEVER overwritten (conflict, for an editor).
import type { Db } from '../../db.js';
import type { FullRecord, ObsSource } from '../observatory/types.js';
import { applyCheckCorrections, loadRecord } from '../observatory/store.js';
import { SECTOR, STANDARDS_IMPLEMENTATION } from '../datasets/standards-implementation/definition.js';
import { EVIDENCED_STATUSES } from '../datasets/state-duties/codebook.js';
import { setDelivery, type DeliveryInput } from '../datasets/state-duties/delivery.js';

export interface RipLine {
  id: string; record_id: string; table?: string | null; field: string; value: unknown; quote: string; source_url: string;
  language?: string | null; effective_source?: string | null; value_basis?: string | null; check_result: string;
}
export interface RipOutcome {
  subjectType: string; subjectId: string; version: number | null;
  filled: { line: RipLine; value: string }[]; conflicts: { line: RipLine; existing: unknown }[]; blocked: { line: RipLine; rule: string }[];
  derived: { field: string; from: unknown; to: unknown }[];
}
export const RIP_TABLES = ['gov_observations', 'std_adoptions', 'sd_delivery'] as const;
export type RipTable = (typeof RIP_TABLES)[number];
export const RIP_FIELDS: Record<RipTable, Record<string, true>> = {
  gov_observations: { evidence_quote: true, value_text: true },
  std_adoptions: { effective_on: true, sector: true, status_as_of: true, standard_published_on: true },
  sd_delivery: { evidence_date: true, evidence_url: true, evidence_quote: true },
};
/** Of the delivery fields, only the page date is filled here; the evidence address and words go with a status a reviewer sets. */
const SD_FILLABLE = new Set(['evidence_date']);
/** The table of a line: named on the line, or an ST- record id. */
export const ripTableOf = (l: { table?: unknown; record_id: string }): RipTable | null =>
  (RIP_TABLES as readonly string[]).includes(String(l.table)) ? (l.table as RipTable) : /^ST-/.test(l.record_id) ? 'std_adoptions' : null;

const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && !v.length);
const PARTIAL_DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);
const empty = (t: string, id: string): RipOutcome => ({ subjectType: t, subjectId: id, version: null, filled: [], conflicts: [], blocked: [], derived: [] });

// ------------------------------------------------------------------ Governance Implementation observations
/** Plan for one observation (pure). `valueType`: the indicator's value type. */
export function planGovFill(cur: Record<string, any>, valueType: string, lines: RipLine[]) {
  const out = { fill: {} as Record<string, string>, filled: [] as { line: RipLine; value: string }[], conflicts: [] as { line: RipLine; existing: unknown }[], blocked: [] as { line: RipLine; rule: string }[] };
  for (const l of lines) {
    const value = String(l.value ?? '').trim();
    if (!RIP_FIELDS.gov_observations[l.field]) { out.blocked.push({ line: l, rule: `field ${l.field} is not filled by this importer` }); continue; }
    if (l.field === 'value_text' && valueType !== 'text') {
      out.blocked.push({ line: l, rule: `gov_obs_value_with_source_and_evidence: an observation holds exactly one value; this indicator is coded from its list (value "${String(cur.value_code ?? cur.value_number ?? cur.value_date ?? '')}"), so the instrument's name has no field of its own and is not stored as a second value; an editor may name it in the coding note` });
      continue;
    }
    if (!isEmpty(cur[l.field])) { out.conflicts.push({ line: l, existing: cur[l.field] }); continue; }
    if (l.field === 'evidence_quote' && value.length > 1500) { out.blocked.push({ line: l, rule: 'an evidence quotation is at most 1,500 characters' }); continue; }
    if (cur.value_status !== 'value') { out.blocked.push({ line: l, rule: `the observation records no value (${String(cur.value_status)}); evidence belongs to a value` }); continue; }
    out.fill[l.field] = value;
    out.filled.push({ line: l, value });
  }
  return out;
}

const GOV_COPY = ['indicator_id', 'indicator_version', 'jurisdiction', 'period', 'as_of', 'value_status', 'value_code', 'value_number', 'value_currency', 'value_date', 'value_text',
  'source_url', 'source_title', 'source_publisher', 'evidence_quote', 'evidence_refs', 'coding_note', 'search_note', 'searched_on', 'origin'] as const;

export async function applyGovFill(db: Db, id: string, lines: RipLine[], actor: string, note: string): Promise<RipOutcome | null> {
  if (!/^\d+$/.test(id)) return null;
  const cur = (await db.query<any>(`SELECT o.*, i.value_type FROM gov_observations o JOIN gov_indicators i ON i.id = o.indicator_id WHERE o.id = $1`, [id])).rows[0];
  if (!cur) return null;
  const plan = planGovFill(cur, cur.value_type, lines);
  const out = { ...empty('gov_observations', id), filled: plan.filled, conflicts: plan.conflicts, blocked: plan.blocked };
  if (!plan.filled.length) return out;
  const srcNote = plan.filled.filter((f) => f.line.source_url !== cur.source_url).map((f) => ` The quotation for ${f.line.field} comes from ${f.line.source_url}, not from the observation's source.`).join('');
  if (cur.review_state === 'proposed' || cur.review_state === 'withdrawn') {
    // a proposal is corrected in place (correctObservation's rule), only where the field is empty
    const keys = Object.keys(plan.fill);
    const r = await db.query(`UPDATE gov_observations SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, decision_note = left(concat_ws(' ', decision_note, $${keys.length + 2}::text), 2000)
      WHERE id = $1 AND review_state IN ('proposed','withdrawn') AND ${keys.map((k) => `(${k} IS NULL OR btrim(${k}) = '')`).join(' AND ')} RETURNING id`,
      [id, ...keys.map((k) => plan.fill[k]), `Filled (${keys.join(', ')}) by ${actor}: ${note}${srcNote}`.slice(0, 1200)]);
    if (!r.rows.length) return { ...out, filled: [], conflicts: [...out.conflicts, ...plan.filled.map((f) => ({ line: f.line, existing: '(filled meanwhile)' }))] };
    return out;
  }
  if (cur.review_state !== 'confirmed') return { ...out, filled: [], blocked: [...out.blocked, ...plan.filled.map((f) => ({ line: f.line, rule: `the observation is ${cur.review_state}` }))] };
  // a confirmed observation: a new proposal carries the filled value and waits for a person
  const open = (await db.query<{ id: string }>(`SELECT id FROM gov_observations WHERE indicator_id = $1 AND jurisdiction = $2 AND period = $3 AND origin = $4 AND review_state = 'proposed'`,
    [cur.indicator_id, cur.jurisdiction, cur.period, cur.origin])).rows[0];
  if (open) return { ...out, filled: [], blocked: [...out.blocked, ...plan.filled.map((f) => ({ line: f.line, rule: `gov_observations_proposed_uq: an open proposal (${open.id}) for the same indicator, country and period waits for a decision` }))] };
  const row: Record<string, unknown> = Object.fromEntries(GOV_COPY.map((k) => [k, k === 'evidence_refs' ? JSON.stringify(cur[k] ?? []) : cur[k] ?? null]));
  Object.assign(row, plan.fill);
  const cols = [...GOV_COPY, 'review_state', 'created_by', 'decision_note'];
  const vals = [...GOV_COPY.map((k) => row[k]), 'proposed', actor,
    `Backfill B1: proposed to replace confirmed observation ${id} with ${Object.keys(plan.fill).join(', ')} filled from the source; not yet reviewed by a person. ${note}${srcNote}`.slice(0, 2000)];
  const ins = (await db.query<{ id: string }>(`INSERT INTO gov_observations (${cols.join(', ')}) VALUES (${cols.map((k, i) => `$${i + 1}${k === 'evidence_refs' ? '::jsonb' : ''}`).join(', ')}) RETURNING id::text AS id`, vals)).rows[0]!;
  return { ...out, subjectId: ins.id };
}

// ------------------------------------------------------------------ Standards Implementation records
const STD_DATES = new Set(['effective_on', 'status_as_of', 'standard_published_on']);
export function stdSourceTypeOf(url: string): string {
  const h = (() => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } })();
  if (/algoritmes\.overheid\.nl$/.test(h)) return 'official_register';
  if (/(^|\.)publications\.europa\.eu$|(^|\.)eur-lex\.europa\.eu$/.test(h)) return 'official_journal';
  if (/(^|\.)(w3\.org|w3c\.github\.io|nist\.gov|iso\.org|cencenelec\.eu|ieee\.org|etsi\.org)$/.test(h)) return 'standards_body_publication';
  return 'authority_publication';
}

export function planStdFill(cur: FullRecord & Record<string, any>, lines: RipLine[]) {
  const plan = { fields: {} as Record<string, unknown>, sources: null as ObsSource[] | null, filled: [] as { line: RipLine; value: string }[], conflicts: [] as { line: RipLine; existing: unknown }[],
    blocked: [] as { line: RipLine; rule: string }[], derived: [] as { field: string; from: unknown; to: unknown }[] };
  const now = (k: string) => (k in plan.fields ? plan.fields[k] : cur[k]);
  const sources: ObsSource[] = (cur.sources ?? []).map((s) => ({ ...s }));
  let cited = false;
  for (const l of lines) {
    const f = l.field;
    const value = String(l.value ?? '').trim();
    if (!RIP_FIELDS.std_adoptions[f]) { plan.blocked.push({ line: l, rule: `field ${f} is not filled by this importer` }); continue; }
    if (STD_DATES.has(f) && !(f === 'status_as_of' ? ISO_DAY : PARTIAL_DATE).test(value)) { plan.blocked.push({ line: l, rule: f === 'status_as_of' ? 'status_as_of is a day (YYYY-MM-DD)' : 'a date is YYYY, YYYY-MM or YYYY-MM-DD' }); continue; }
    if (f === 'sector' && (!(value in SECTOR) || value === 'not_stated')) { plan.blocked.push({ line: l, rule: `not a sector code of the list: ${value}` }); continue; }
    const existing = now(f);
    if (!isEmpty(day(existing))) { plan.conflicts.push({ line: l, existing: day(existing) }); continue; }
    plan.fields[f] = value;
    if (f === 'effective_on' && isEmpty(now('effective_source'))) {
      const src = l.effective_source && /^https?:\/\//.test(l.effective_source) ? l.effective_source : l.source_url;
      plan.fields.effective_source = src; plan.derived.push({ field: 'effective_source', from: cur.effective_source ?? null, to: src });
    }
    for (const u of new Set([l.source_url, ...(f === 'effective_on' ? [String(plan.fields.effective_source ?? '')] : [])])) {
      if (!u || sources.some((s) => s.url === u)) continue;
      sources.push({ url: u, source_type: stdSourceTypeOf(u), role: 'supporting', language: l.language ?? null } as ObsSource);
      cited = true;
    }
    plan.filled.push({ line: l, value });
  }
  if (cited) plan.sources = sources;
  return plan;
}

export async function applyStdFill(db: Db, id: string, lines: RipLine[], actor: string, note: string): Promise<RipOutcome | null> {
  const cur = await loadRecord(db, STANDARDS_IMPLEMENTATION, id) as (FullRecord & Record<string, any>) | null;
  if (!cur) return null;
  const plan = planStdFill(cur, lines);
  const out: RipOutcome = { ...empty(STANDARDS_IMPLEMENTATION.recordType, id), filled: plan.filled, conflicts: plan.conflicts, blocked: plan.blocked, derived: plan.derived };
  if (!plan.filled.length) return out;
  await applyCheckCorrections(db, STANDARDS_IMPLEMENTATION, id, { fields: plan.fields, ...(plan.sources ? { sources: plan.sources } : {}) }, actor, note, { allowPublished: true });
  const after = await loadRecord(db, STANDARDS_IMPLEMENTATION, id) as FullRecord & Record<string, any>;
  for (const [k, v] of Object.entries(plan.fields)) {
    if (String(day(after[k]) ?? '') !== String(v)) throw new Error(`${id}.${k}: the stored value differs from the line after the write (${JSON.stringify(after[k]).slice(0, 80)})`);
  }
  if (String(day(cur.date_key) ?? '') !== String(day(after.date_key) ?? '')) out.derived.push({ field: 'date_key', from: day(cur.date_key) ?? null, to: day(after.date_key) ?? null });
  return out;
}

// ------------------------------------------------------------------ Duties on the State: delivery records
export function planSdFill(cur: Record<string, any>, lines: RipLine[]) {
  const out = { fill: {} as Record<string, string>, filled: [] as { line: RipLine; value: string }[], conflicts: [] as { line: RipLine; existing: unknown }[], blocked: [] as { line: RipLine; rule: string }[] };
  const evidenced = (EVIDENCED_STATUSES as readonly string[]).includes(cur.status);
  for (const l of lines) {
    const value = String(l.value ?? '').trim();
    if (!SD_FILLABLE.has(l.field)) {
      out.blocked.push({ line: l, rule: !evidenced
        ? `no claim, no evidence: the status "${String(cur.status)}" claims nothing, so the record carries no evidence (fieldsOf); a reviewer decides whether the new source changes the status`
        : `field ${l.field} is not filled by this importer (the address and words of the evidence are set with the status by a reviewer)` });
      continue;
    }
    if (!evidenced) { out.blocked.push({ line: l, rule: `no claim, no evidence: the status "${String(cur.status)}" claims nothing, so the record carries no evidence date (fieldsOf); a reviewer decides whether the new source changes the status` }); continue; }
    if (!PARTIAL_DATE.test(value)) { out.blocked.push({ line: l, rule: 'a date is YYYY, YYYY-MM or YYYY-MM-DD' }); continue; }
    if (!isEmpty(day(cur[l.field]))) { out.conflicts.push({ line: l, existing: day(cur[l.field]) }); continue; }
    if (cur.evidence_url && l.source_url !== cur.evidence_url) { out.blocked.push({ line: l, rule: `the evidence date is the date of the evidence page (${String(cur.evidence_url)}); this date comes from ${l.source_url}` }); continue; }
    out.fill[l.field] = value;
    out.filled.push({ line: l, value });
  }
  return out;
}

export async function applySdFill(db: Db, id: string, lines: RipLine[], actor: string, note: string): Promise<RipOutcome | null> {
  if (!/^\d+$/.test(id)) return null;
  const x = (await db.query<any>(`SELECT * FROM sd_delivery WHERE id = $1`, [id])).rows[0];
  if (!x) return null;
  const plan = planSdFill(x, lines);
  const out: RipOutcome = { ...empty('sd_delivery', id), filled: plan.filled, conflicts: plan.conflicts, blocked: plan.blocked };
  if (!plan.filled.length) return out;
  if (x.state !== 'published' && x.state !== 'candidate') return { ...out, filled: [], blocked: [...out.blocked, ...plan.filled.map((f) => ({ line: f.line, rule: `the record is ${x.state}` }))] };
  const ts = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
  const input: DeliveryInput = {
    duty_id: x.duty_id, unit_code: x.unit_code, period: x.period, status: x.status,
    due_on: day(x.due_on) as string | null, due_on_basis: x.due_on_basis, delivered_on: day(x.delivered_on) as string | null, delivered_on_basis: x.delivered_on_basis,
    delivered_on_note: x.delivered_on_note, part_note: x.part_note, as_of: day(x.as_of) as string | null, origin: x.origin,
    evidence: {
      evidence_url: x.evidence_url, evidence_title: x.evidence_title, evidence_publisher: x.evidence_publisher, evidence_kind: x.evidence_kind,
      evidence_quote: x.evidence_quote, evidence_language: x.evidence_language, evidence_translation: x.evidence_translation,
      evidence_date: plan.fill.evidence_date ?? (day(x.evidence_date) as string | null), evidence_date_basis: plan.fill.evidence_date ? 'stated_in_document' : x.evidence_date_basis,
      evidence_retrieved_at: ts(x.evidence_retrieved_at)!, evidence_sha256: x.evidence_sha256,
    },
  };
  const r = await setDelivery(db, input, { kind: 'system', name: actor } as never, { kind: 'correction', reason: note.slice(0, 2000) });
  const v = r.version_id ? (await db.query<{ v: number }>(`SELECT version_no AS v FROM sd_delivery_versions WHERE id = $1::bigint`, [r.version_id])).rows[0]?.v ?? null : null;
  return { ...out, version: v == null ? null : Number(v) };
}

export const RIP_APPLY: Record<RipTable, (db: Db, id: string, lines: RipLine[], actor: string, note: string) => Promise<RipOutcome | null>> = {
  gov_observations: applyGovFill, std_adoptions: applyStdFill, sd_delivery: applySdFill,
};
