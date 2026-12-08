// Generic importer of the Phase 3 research files (Monday prompt of 7 Dec 2026, Phase 3, "Method for each dataset", steps
// 4 and 5): ONE importer for the eight research datasets, each mapped into its existing tables.
//
//   npm run research:import -- --dataset <id> --file <path> [--dry-run] [--complete-back-to YYYY-MM-DD|none] [--recheck] [--no-after]
//   ids: enforcement · incidents · algorithm-register · remedy · law-standards · rules-in-practice · evaluation-audit · observatories
//   (the files: api/data/research-2026-12/p3-<id>/batch-N.jsonl; the batch's 10% check gate in batch-N-check.md / .json beside it,
//   per-record verdicts optionally in batch-N-check.jsonl, as for the Phase 2 importers)
//
// One JSON line = one candidate record in the dataset's own spec field names (snake_case), plus
//   quotes { field: supporting quote } · sources [{ url, title?, publisher?, retrieved?, quote?, source_type?, role?, licence_or_terms? }]
//   check { status: passed | not_sampled | uncertain | failed, notes?, date?, gate? } · held_reason · block (the time block, e.g.
//   "2026-09-07..2026-12-07" or "2025") · notes · names_private_individual · record_dataset / part (routing inside a dataset)
//
// Where each dataset goes (the existing tables; nothing new is created):
//   enforcement        → obs_records / enf_actions (scaffold ENFORCEMENT)
//   remedy             → obs_records / acc_mechanisms (scaffold ACCOUNTABILITY)
//   evaluation-audit   → obs_records / evo_evaluations (scaffold EVALUATIONS)
//   observatories      → obs_records of the observatory record datasets (record_dataset; default observatory-developments)
//   algorithm-register → algo_systems (register entries; the register source is registered in algo_sources when new), or
//                        obs_records / ia_assessments for impact assessments (record_dataset impact-assessments, or assessment_type)
//   incidents          → im_cases (+ im_sources, im_timeline), validated by the Incident Map's own validateCase
//   law-standards      → intel_proposals, applied into intel_records by applyProposal (the Law & Standards path)
//   rules-in-practice  → part "standards": obs_records / std_adoptions; part "governance": gov_observations (an approved
//                        indicator is needed); part "state-duties" (or a line with duty_id / existing_duty_id /
//                        delivery_status): a proposed DELIVERY status of a duty already coded (plain id SD-<law>-<nnn>)
//                        becomes a CANDIDATE version of its sd_delivery record (never published here: every change of a
//                        duty on the state is a person's, owner decision of 1 Dec 2026, enforced by the database). A NEW
//                        duty, or a line that only adds a related fact to a duty ("SD-… (related: …)"), is not imported:
//                        duties are coded from the law's own text in a codebook release (state-duties-release) — reported,
//                        never guessed; the line stays in its research file as a lead
//
// STEP 4, CLEAN (mechanical, no AI): links (http/https only, no user:password, tracking parameters and #fragments removed),
// dates (YYYY, YYYY-MM or YYYY-MM-DD; "7 December 2026" and timestamps are rewritten), the dataset's required fields, and
// a DUPLICATE PRE-CHECK against the records already in the target (same source address, or the same title + date +
// jurisdiction) and inside the batch. A duplicate is not imported (the report names the record it repeats). After the
// import the platform's own deduplication runs (dedup engine: it proposes pairs; nothing is merged).
//
// STEP 5, DECISION P (owner, 2 Dec 2026): a record is PUBLISHED with the label "not yet reviewed by a person" (human_review
// = bulk_published_no_individual_review; it is then in "Published, awaiting your review" or its dataset's own review screen)
// only when ALL hold: check status "passed" (or "not_sampled" in a batch whose gate passed); the batch gate passed; no
// held_reason; no private individual named; the clean step raised nothing a person must decide; the dataset's own blocking
// checklist is closed. Otherwise:
//   uncertain / held_reason / gate failed or not recorded / clean issue → imported UNPUBLISHED into the review list, with the
//     reason (pub_holds for the scaffold and governance; hold_reason in the Incident Map queue; a pending proposal with its
//     review reasons for Law & Standards; hidden with its reason for the Register);
//   failed (the checker contradicted it) → NOT imported: recorded as DROPPED with the reason in the report. Nothing is ever
//     deleted: the research line stays in its file.
// Afterwards (unless --dry-run or --no-after): coverage, search sync, verification sync, deduplication, the dataset snapshot,
// and "complete back to <date>" per dataset (settings key research.complete_back_to; Phase 3 "Honest charts").
// Idempotent: each line has a stable key (research:<dataset>:<id>); a line already imported is counted as existing.
// The platform's AI is never called.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import '../modules/datasets/index.js';
import { observatory } from '../modules/observatory/registry.js';
import { cleanValue, createRecord, publishByOwnerDecision, ObservatoryError, type Actor, type OwnerDecision } from '../modules/observatory/store.js';
import type { ObservatoryDef } from '../modules/observatory/types.js';
import { shortQuote } from '../modules/observatory/public.js';
import type { ObsClaim, ObsSource } from '../modules/observatory/types.js';
import { addHold } from '../modules/publishing/holds.js';
import { readGate, readVerdicts, type Gate } from './where-to-turn-import.js';
import { MISSING_CODE_SET } from '../modules/research-data/missing.js';
import { classifyText, TAXONOMY_VERSION } from '../modules/observatories/taxonomy.js';

export const RESEARCH_DATASETS = ['enforcement', 'incidents', 'algorithm-register', 'remedy', 'law-standards', 'rules-in-practice', 'evaluation-audit', 'observatories'] as const;
export type ResearchDataset = (typeof RESEARCH_DATASETS)[number];
export const RESEARCH_ROOT = fileURLToPath(new URL('../../data/research-2026-12/', import.meta.url));
export const CHECK_NAME = 'independent source check 2026-12 (Phase 3 research)';
export const IMPORT_ACTOR = 'import (research 2026-12, decision P)';        // a bulk actor: never shown as a person's review
export const LAW_ACTOR = 'Snapshot research-2026-12 publication';            // the Law & Standards bulk-publication actor pattern
export const DECISION: Omit<OwnerDecision, 'checkedOn' | 'note'> = {
  approver: 'Owner decision P of 2 December 2026 (publish first, review later)',
  publisher: 'Phase 3 research publication',
  reference: 'docs/architecture/DECISIONS.md, 2 Dec 2026, "Publish first, review later (decision P, owner)"; independent check of the research batch (Phase 3)',
};
/** Owner decision Q (8 Dec 2026, docs/prompts/MONDAY-PROGRESS.md): the same mechanism and label as decision P ("not yet reviewed by a
 *  person"), with Q's own reference. Chosen with --decision Q (observatory record datasets; the default stays P). */
export const DECISION_Q: Omit<OwnerDecision, 'checkedOn' | 'note'> = {
  approver: 'Owner decision Q of 8 December 2026 (publish what fits its dataset; no approval needed this time)',
  publisher: 'Phase 3 research publication',
  reference: 'Owner decision Q of 8 December 2026 (docs/prompts/MONDAY-PROGRESS.md); independent check of the research batch (deep research)',
};
export type DecisionCode = 'P' | 'Q';
export const decisionOf = (code: DecisionCode | null | undefined) => (code === 'Q' ? DECISION_Q : DECISION);
const SYSTEM: Actor = { name: 'research importer (Phase 3)', kind: 'system' };

/** The observatory record datasets an "observatories" line may name (commitments-tracker has its own importer). */
export const OBSERVATORY_RECORD_DATASETS = ['observatory-developments', 'ai-models', 'safety-commitments', 'safety-frameworks', 'strategic-measures', 'ai-risk-register', 'ai-security-incidents',
  'ai-risk-assessments', 'socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai', 'research-publications'];

// ------------------------------------------------------------------ the line
export type CheckStatus = 'passed' | 'not_sampled' | 'uncertain' | 'failed';
export interface ResearchSource { url: string; title?: string; publisher?: string; retrieved?: string; retrieved_at?: string; quote?: string; source_type?: string; type?: string; role?: string; date?: string; language?: string; licence_or_terms?: string; [k: string]: unknown }
export interface ResearchLine {
  id?: string; quotes?: Record<string, string>; sources?: ResearchSource[];
  check?: { status?: string; notes?: string; date?: string; gate?: string } | null; held_reason?: string | null; block?: string | null; notes?: string | null;
  names_private_individual?: boolean; record_dataset?: string; part?: string; date_retrieved?: string;
  [field: string]: unknown;
}

export function checkStatus(v: unknown): CheckStatus | null {
  const s = String(v ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  // verified_via_proxy (DEEP-RESEARCH-PLAN.md proxy-source rule): checked in full through a proxy of an official site that
  // refuses automated access; it passes like "passed", and the reader note is stored with the record (proxyProvenance)
  if (['passed', 'pass', 'confirmed', 'ok', 'supported', 'verified', 'verified_via_proxy'].includes(s)) return 'passed';
  if (['not_sampled', 'unsampled', 'not_checked_sampled_out', 'not_in_sample'].includes(s)) return 'not_sampled';
  if (['uncertain', 'unclear', 'partly_supported', 'partial'].includes(s)) return 'uncertain';
  if (['failed', 'fail', 'rejected', 'contradicted', 'not_supported', 'dropped'].includes(s)) return 'failed';
  return null;
}

// ------------------------------------------------------------------ clean step (links, dates, required fields)
const TRACKING = /^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|ref_src|_hsenc|_hsmi)$/i;
/** A clean web address, or null: http(s) only, no user name or password, tracking parameters and the #fragment removed. */
export function cleanUrl(v: unknown): string | null {
  if (typeof v !== 'string' || !v.trim()) return null;
  let u: URL;
  try { u = new URL(v.trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || !u.hostname.includes('.')) return null;
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.hash = '';
  return u.toString();
}
/** The address used to compare two records: scheme, www., trailing slash and letter case of the host ignored. */
export function urlKey(v: unknown): string | null {
  const c = cleanUrl(v);
  if (!c) return null;
  const u = new URL(c);
  return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`;
}
const MONTHS: Record<string, string> = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
/** YYYY, YYYY-MM or YYYY-MM-DD, or null. Timestamps are cut to their day; "7 December 2026", "December 7, 2026", "07/12/2026" (day first) are rewritten. */
export function cleanDate(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  const valid = (y: string, m?: string, d?: string) => {
    if (m && (Number(m) < 1 || Number(m) > 12)) return null;
    if (d) { const t = new Date(`${y}-${m}-${d}T00:00:00Z`); if (Number.isNaN(t.getTime()) || t.getUTCDate() !== Number(d)) return null; }
    return [y, m, d].filter(Boolean).join('-');
  };
  let m = s.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/);
  if (m) return valid(m[1]!, m[2], m[3]);
  m = s.match(/^(\d{1,2})\.?\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})$/);
  if (m && MONTHS[m[2]!.toLowerCase()]) return valid(m[3]!, MONTHS[m[2]!.toLowerCase()], m[1]!.padStart(2, '0'));
  m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m && MONTHS[m[1]!.toLowerCase()]) return valid(m[3]!, MONTHS[m[1]!.toLowerCase()], m[2]!.padStart(2, '0'));
  m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{4})$/);
  if (m && MONTHS[m[1]!.toLowerCase()]) return valid(m[2]!, MONTHS[m[1]!.toLowerCase()]);
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return valid(m[3]!, m[2]!.padStart(2, '0'), m[1]!.padStart(2, '0'));
  return null;
}
const isUrlField = (k: string) => k === 'url' || /(_url|_source|_link)$/.test(k);
// update_to names the existing record a line updates (deep research round 2), never a date
const isDateField = (k: string) => k !== 'update_to' && (k === 'date' || k === 'period' || k === 'status_as_of' || /(_on|_date|^date_|_from|_to|_as_of)$/.test(k) || k === 'date_key' || k === 'date_start' || k === 'retrieved');
const NOT_STATED = ['not stated', 'not recorded', 'unknown', 'n/a'];
const SKIP_CLEAN = new Set(['quotes', 'sources', 'check', 'held_reason', 'block', 'notes', 'id', 'timeline', 'related', 'translation']);

export interface Cleaned { line: ResearchLine; issues: string[]; errors: string[] }
/** The mechanical clean: links and dates rewritten or reported; the dataset's required fields checked. */
export function cleanLine(raw: ResearchLine, required: readonly (string | string[])[]): Cleaned {
  const line: ResearchLine = { ...raw };
  const issues: string[] = [], errors: string[] = [];
  for (const [k, v] of Object.entries(raw)) {
    if (SKIP_CLEAN.has(k) || v == null || v === '') continue;
    if (isUrlField(k) && typeof v === 'string') {
      // "not stated" is the honest value for an address the source does not give (rule 7): left empty, not a clean issue
      if (NOT_STATED.includes(v.trim().toLowerCase())) { line[k] = null; continue; }
      const c = cleanUrl(v);
      if (!c) { issues.push(`${k}: "${v.slice(0, 80)}" is not a usable web address`); line[k] = null; } else line[k] = c;
    } else if (isDateField(k) && (typeof v === 'string' || typeof v === 'number')) {
      const s = String(v).trim().toLowerCase();
      if (NOT_STATED.includes(s)) { line[k] = null; continue; }
      const c = cleanDate(v);
      if (!c) { issues.push(`${k}: "${String(v).slice(0, 40)}" is not a date (YYYY, YYYY-MM or YYYY-MM-DD)`); line[k] = null; } else line[k] = c;
    }
  }
  const sources: ResearchSource[] = [];
  for (const [i, s] of (Array.isArray(raw.sources) ? raw.sources : []).entries()) {
    const url = cleanUrl(s?.url);
    if (!url) { issues.push(`sources[${i}]: no usable web address, left out`); continue; }
    if (sources.some((x) => urlKey(x.url) === urlKey(url))) continue;
    const retrieved = cleanDate(s.retrieved ?? s.retrieved_at);
    sources.push({ ...s, url, retrieved: retrieved && retrieved.length === 10 ? retrieved : undefined, date: cleanDate(s.date) ?? undefined });
  }
  line.sources = sources;
  if (!sources.length) errors.push('no source with a usable web address (every record links to its official primary source)');
  for (const r of required) {
    const alts = Array.isArray(r) ? r : [r];
    if (alts.some((f) => line[f] != null && String(line[f]).trim() !== '')) continue;
    // Collection rule C4: a value the sources do not give is written null with its reason code in "missing" (e.g.
    // { country: null, missing: { country: "not_found" } }). That is the same honest gap as "not stated": imported EMPTY and
    // held for a person to fill (a clean issue), never dropped as invalid (8 Dec 2026, deep-thin-evals-third).
    const missing = (raw.missing && typeof raw.missing === 'object' ? raw.missing : {}) as Record<string, unknown>;
    const coded = alts.find((f) => typeof missing[f] === 'string' && MISSING_CODE_SET.has(String(missing[f])));
    if (coded) issues.push(`${coded}: not given by the sources (${String(missing[coded])}), left empty for a person to fill`);
    else errors.push(`required field missing: ${alts.join(' or ')}`);
  }
  return { line, issues, errors };
}

// ------------------------------------------------------------------ targets
export type TargetKind = 'scaffold' | 'incident' | 'register' | 'law' | 'governance' | 'state-duty' | 'unsupported';
export interface Target { kind: TargetKind; dataset: string; def?: ObservatoryDef; why?: string }

/** The duty a state-duties line proposes a delivery status for: a plain coded id only ("SD-eu-ai-act-009"), never "new" or "SD-… (related: …)". */
export function plainDutyId(x: ResearchLine): string | null {
  const v = String(x.duty_id ?? x.existing_duty_id ?? '').trim();
  return /^SD-[a-z0-9][a-z0-9-]{2,59}-[0-9]{3}$/.test(v) ? v : null;
}

/** Which existing table a line of a research dataset goes to. */
export function targetOf(dataset: ResearchDataset, x: ResearchLine): Target {
  const scaffold = (id: string): Target => { const def = observatory(id); return def ? { kind: 'scaffold', dataset: id, def } : { kind: 'unsupported', dataset: id, why: `no record definition ${id}` }; };
  const part = String(x.part ?? x.record_dataset ?? '').trim().toLowerCase();
  switch (dataset) {
    case 'enforcement': return scaffold('enforcement');
    case 'remedy': return scaffold('accountability');
    case 'evaluation-audit': return scaffold('evaluations');
    case 'incidents': return { kind: 'incident', dataset: 'incident-map' };
    case 'law-standards': return { kind: 'law', dataset: 'law-and-standards' };
    case 'algorithm-register':
      return part === 'impact-assessments' || part === 'impact_assessment' || (x.assessment_type != null && x.name_original == null) ? scaffold('impact-assessments') : { kind: 'register', dataset: 'algorithm-register' };
    case 'rules-in-practice':
      if (part === 'standards' || part === 'standards-implementation' || (!part && x.standard_reference != null)) return scaffold('standards-implementation');
      if (part === 'governance' || part === 'governance-implementation' || (!part && x.indicator_id != null)) return { kind: 'governance', dataset: 'governance-implementation' };
      if (part === 'state-duties' || part === 'state_duties' || (!part && (x.duty_id != null || x.existing_duty_id != null || x.delivery_status != null))) {
        const raw = String(x.duty_id ?? x.existing_duty_id ?? '').trim();
        if (plainDutyId(x)) return { kind: 'state-duty', dataset: 'state-duties' };
        if (/^SD-[a-z0-9-]+-\d{3}\b/.test(raw)) return { kind: 'unsupported', dataset: 'state-duties', why: `adds a related fact to ${raw.slice(0, 120)} without proposing that record's own status: a lead for the person who reviews that duty, not a delivery record` };
        return { kind: 'unsupported', dataset: 'state-duties', why: `a new duty on the state (${String(x.law_id ?? x.law ?? 'law not stated').slice(0, 80)}): duties are coded from the law's own text in a codebook release (npm run state-duties:release), never from a research line; kept as a lead` };
      }
      return { kind: 'unsupported', dataset: 'rules-in-practice', why: 'the line names no part (standards, governance or state-duties) and has none of their key fields' };
    case 'observatories': {
      const id = String(x.record_dataset ?? observatoryRecordDataset(x));
      return OBSERVATORY_RECORD_DATASETS.includes(id) ? scaffold(id) : { kind: 'unsupported', dataset: id, why: `"${id}" is not an observatory record dataset (${OBSERVATORY_RECORD_DATASETS.join(', ')})` };
    }
  }
}

/** Per target: research field names that differ from the record's field names (the spec's synonyms). */
export const ALIASES: Record<string, Record<string, string>> = {
  enforcement: { authority: 'authority_name', regulator: 'authority_name', respondent: 'respondent_name', decision_date: 'decided_on', date_of_decision: 'decided_on', decision_url: 'official_decision_url',
    source_url: 'official_decision_url', fine_amount: 'sanction_amount', amount: 'sanction_amount', currency: 'sanction_currency', fine_currency: 'sanction_currency', case_number: 'case_reference', status: 'procedural_status', laws: 'legal_frameworks', main_date: 'date_key' },
  accountability: { institution: 'institution_name', legal_basis: 'legal_basis_instrument', remedies: 'remedy_types' },
  evaluations: { evaluator: 'evaluator_name', system: 'system_name', developer: 'developer_name', deployer: 'deployer_name', report_date: 'published_on', publication_date: 'published_on', url: 'report_url' },
  'impact-assessments': { authority: 'authority_name', system: 'ai_system_name', url: 'document_url' },
  'standards-implementation': { standard: 'standard_reference', body: 'standard_body', adopting_body: 'adopting_body_name' },
  'observatory-developments': { url: 'source_url', date: 'event_date', quote: 'source_quote', publisher: 'source_publisher' },
};
/** Per target: the fields without which the record cannot be built (alternatives in an inner list). */
export const REQUIRED: Record<string, (string | string[])[]> = {
  enforcement: ['title', 'country', 'authority_name', 'respondent_name', ['decided_on', 'date_key', 'opened_on']],
  accountability: ['title', 'country', 'mechanism_type'],
  evaluations: ['title', 'country', 'system_name', 'evaluator_name'],
  'impact-assessments': ['title', 'country', 'authority_name'],
  'standards-implementation': ['title', 'country', 'standard_reference'],
  'observatory-developments': ['title', 'observatory', 'kind', ['event_date', 'date_key']],
  'incident-map': ['title', 'country', 'summary', ['date_key', 'date_start']],
  'algorithm-register': ['jurisdiction', 'public_body', 'name_original', 'entry_url'],
  'law-and-standards': ['title', 'country', 'kind'],
  'governance-implementation': ['indicator_id', 'jurisdiction', 'period', 'value_status'],
  'state-duties': ['delivery_status', 'evidence_url'],
  'public-opinion-ai': ['title', 'survey', 'organisation', 'question_key', 'question_wording', 'answer', 'published_on', 'result_text'],   // the record definition's required fields (source_url is the line's primary source)
};
export const requiredOf = (t: Target) => REQUIRED[t.dataset] ?? ['title'];

/** Rename synonyms and split "US-CA" style jurisdictions into country + jurisdiction. */
export function aliased(t: Target, x: ResearchLine): ResearchLine {
  const a = ALIASES[t.dataset] ?? {};
  const out: ResearchLine = { ...x };
  for (const [from, to] of Object.entries(a)) if (out[from] != null && out[to] == null) { out[to] = out[from]; delete out[from]; }
  if (t.kind === 'scaffold' || t.kind === 'incident' || t.kind === 'law') {
    const c = String(out.country ?? out.jurisdiction ?? '').trim().toUpperCase();
    if (/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(c)) { out.country = c.slice(0, 2); if (t.kind === 'scaffold' && out.jurisdiction == null) out.jurisdiction = c; }
    else if (out.country == null && /^([A-Z]{2}|EU|INT)$/.test(c)) out.country = c;
  }
  return t.kind === 'law' ? lawShape(out) : OBSERVATORY_RECORD_DATASETS.includes(t.dataset) && isObservatoryResearchLine(out) ? observatoryShape(t.dataset, out) : out;
}

// ------------------------------------------------------------------ observatories (Phase 3, briefs 8-11)
/**
 * The observatory research files are written in ONE shared shape for the four observatories (observatory by its public
 * name, tracker, record_type, kind and evidence status in words, plus the facts of each kind: closing dates, survey
 * fieldwork, citations). The record definitions are narrower. A line goes to:
 *   - ai-models          when record_type is "ai-models" and it names the model (model_name);
 *   - strategic-measures when record_type is "strategic-measures" and its track is "investment" (the table holds public AI
 *     investments only, migration 355; export controls and thresholds are kept as developments, Law & Standards holds them);
 *   - otherwise the generic item of every observatory, observatory-developments (a dated development with its source's
 *     own words). The specialised definitions (risk register, indicators, opinion, frameworks) need coded fields the
 *     research does not carry (question wording, series keys, risk domains); a line is never forced into them.
 * Values are coded by fixed tables (observatory, kind, evidence status, weights access); a value the table does not know
 * is left as written, so the record definition refuses it and the record is held for a person (never guessed). The facts
 * the target has no field for (status in words, opening and closing dates, fieldwork, sample, citation) are kept in the
 * record's summary as the research states them, and the research's record_type and tracker in selection_basis.
 */
const code = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/&/g, ' ').replace(/[\s/-]+/g, '_').replace(/_+/g, '_');
/** A line in the shared research shape (observatory named in words, or a record_type), not already in a definition's own fields. */
export function isObservatoryResearchLine(x: ResearchLine): boolean {
  return x.record_type != null || x.tracker != null || (typeof x.observatory === 'string' && /\s/.test(x.observatory));
}
export function observatoryRecordDataset(x: ResearchLine): string {
  const rt = String(x.record_type ?? '').trim();
  if (rt === 'ai-models' && str(x.model_name)) return 'ai-models';
  // Strategic Measures holds public AI investments only (migration 355): thresholds and export controls are governance
  // instruments of AI Law & Standards, so such a line is kept as a dated development of its observatory (never forced in)
  // (deep research, Frontier AI chips: an investment line that states no amount and currency, e.g. a law creating a special
  // account, cannot be an investment record, database rule ogm_track_fields; it is kept as a dated development)
  if (rt === 'strategic-measures' && code(x.track) === 'investment' && str(x.amount_text ?? x.amount_stated) && str(x.currency)) return 'strategic-measures';
  if (isPublicationLine(x)) return 'research-publications';
  return 'observatory-developments';
}
/** The observatory key of a line: the public name and its tracker → the observatory the records are kept under (grouping.ts). */
export function observatoryKey(name: unknown, tracker: unknown): string | null {
  const n = String(name ?? '').toLowerCase(), tr = code(tracker);
  if (/^(frontier-ai|ai-safety|ai-risk|ai-geopolitics|ai-socioeconomic|ai-research)$/.test(n)) return n;
  if (/frontier/.test(n)) return ['export_controls', 'thresholds', 'strategies', 'instruments'].includes(tr) ? 'ai-geopolitics' : 'frontier-ai';
  if (/policy pipeline|geopolitic/.test(n)) return 'ai-geopolitics';
  if (/safety|risk/.test(n)) return ['assessments', 'incidents', 'risks', 'risk'].includes(tr) ? 'ai-risk' : /risk/.test(n) && !/safety/.test(n) ? 'ai-risk' : 'ai-safety';
  if (/society|socioeconomic/.test(n)) return 'ai-socioeconomic';
  if (/research/.test(n)) return 'ai-research';
  return null;
}
const DEVELOPMENT_KIND: [RegExp, string][] = [
  // a "model update" (a new version of a recorded model, e.g. DeepSeek-V3.1-Terminus) is a model release in the codebook's
  // own definition ("an AI model or a new version of one"; deep research round 2, Frontier AI)
  [/^model[ _](release|update)/, 'model_release'], [/^compute/, 'compute_infrastructure'], [/^conference|workshop/, 'conference'], [/incident/, 'incident'],
  [/evaluation|assessment/, 'evaluation'], [/survey|statistic|indicator/, 'statistic'], [/^analysis|^research|study/, 'research_milestone'],
  // deep research round 2, AI & Society: a working paper, policy brief or research brief of an international organisation
  // (ILO) is a research publication, not a policy the body adopts
  [/working paper|policy brief|research brief|^government research/, 'research_milestone'],
  [/strategy|investment programme|public programme/, 'strategy_or_investment'],
  // a consultation, an export rule or an investment restriction is a policy instrument a public body publishes (draft or final)
  [/framework|policy|guidance|guideline|consultation|export control|restriction|rule|order|prohibition/, 'framework_or_policy'],
  // a product deployment, a platform (API) release or a weights-access programme has no kind of its own in the codebook:
  // "other" (the research's own kind stays in selection_basis). Without a kind the database refuses even a held record
  // (obd_quoted), so these lines would never reach the review list (deep research round 2, Frontier AI)
  [/^(product deployment|platform release|weights access)/, 'other'],
  // deep research round 2, AI Safety & Risk: a government's announced measures, an agreement, memorandum or joint statement
  // between public bodies, a call for information, official recommendations and a best-practice document are a policy,
  // guideline or commitment of a public body; an evidence review is a research publication; explainers (technical
  // primers), partnerships, network meetings and statements, and status reports have no kind of their own: "other" (the
  // research's own kind stays in selection_basis)
  [/^government measure|agreement|memorandum|joint statement|^call for (information|evidence|input)|recommendation|best[- ]practice/, 'framework_or_policy'],
  [/evidence review|research agenda/, 'research_milestone'], [/experiment report/, 'evaluation'],
  [/^(official explainer|technical primer|partnership|international cooperation|official status report)/, 'other'],
  // deep research, Frontier AI chips and compute: a compute threshold in a rule (reporting requirement, investment
  // notification), an entity listing and an import tariff on AI chips are policy instruments a public body publishes; an
  // export-promotion programme is a public programme; a single export licence approval has no kind of its own: "other"
  // (the research's own kind stays in selection_basis)
  [/^threshold|entity listing|tariff/, 'framework_or_policy'], [/export promotion/, 'strategy_or_investment'], [/licen[cs]e \(approval\)|licen[cs]e approval/, 'other'],
  // (held lines need a kind too, or the database refuses them before they reach the review list, obd_quoted): a
  // technology-transfer control is a rule; a government-to-government chip deal is a stated investment; a trade
  // investigation has no kind of its own
  [/technology transfer control/, 'framework_or_policy'], [/^chip deal/, 'strategy_or_investment'], [/^trade investigation/, 'other'],
];
export function developmentKind(v: unknown): string | null {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  return DEVELOPMENT_KIND.find(([re]) => re.test(s))?.[1] ?? s;
}
export function evidenceCode(v: unknown): string | null {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  if (/^announced by (the|its) actor/.test(s)) return 'announced_by_actor';
  if (/^official record/.test(s)) return 'official_record';
  if (/^reported by (a )?third party/.test(s)) return 'reported_by_third_party';
  if (/^scheduled by (its|the) organi[sz]er/.test(s)) return 'scheduled_by_organiser';
  return code(s);
}
export function weightsCode(v: unknown): string | null {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  if (/^open[ _-]weights?/.test(s)) return 'open_weights';
  if (/^closed[ _-]weights?/.test(s)) return 'closed_weights';
  if (/^not[ _-]stated/.test(s)) return 'not_stated';
  return code(s);
}
const NOT_STATED_TEXT = /^not (stated|captured|recorded|given)\b/i;
const GAZETTE_HOST = /(^|\.)(federalregister\.gov|govinfo\.gov|legislation\.gov\.uk|eur-lex\.europa\.eu)$/;
const hostOfUrl = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
/** Facts the target has no field for, kept in the summary as the research states them (never re-worded into a status). */
const SUMMARY_FACTS: [string, string][] = [
  ['instrument_type', 'Instrument'], ['status', 'Status'], ['citation', 'Citation'], ['document_number', 'Document number'], ['rin', 'RIN'], ['signed_on', 'Signed'], ['published_on', 'Published'],
  ['effective_on', 'Takes effect'], ['opens_on', 'Opens'], ['closes_on', 'Closes'], ['comments_close_on', 'Comments close'], ['application_deadline', 'Applications close'], ['scheduled_for', 'Scheduled for'],
  ['upcoming_date', 'Next date'], ['incident_date', 'Incident date'], ['affected_party', 'Affected party'], ['risk_category', 'Risk category'], ['evidence_level', 'Evidence level'], ['assessed_by', 'Assessed by'],
  ['subject_position', 'Position of the subject'], ['framework_name', 'Framework'], ['version', 'Version'], ['model', 'Model'], ['indicator', 'Indicator'], ['value', 'Value'], ['fieldwork', 'Fieldwork'],
  ['sample_size', 'Sample'], ['method', 'Method'], ['data_source', 'Data source'], ['source_survey', 'Survey'], ['outcome', 'Outcome'], ['countries', 'Countries'], ['also_in', 'Also in'],
];
/** Deep research, Safety research thin section (8 Dec 2026): a research OUTPUT of a safety institute or a lab (tracker
 *  "research", a publication kind) that carries its bibliographic record with the title as published is a Research
 *  Publications record (the Safety research view of the AI Safety Observatory reads that record type; as a dated
 *  development it would never reach the view). A line without the title as published (an item whose page gives only a
 *  title in another language, or a blog summary) and the non-publication kinds (a funding call, an evaluation programme)
 *  stay developments: a title is never written for it. */
const PUBLICATION_KINDS = /^(research publication|technical report|risk management report|research agenda|evaluation (method|report)|guidance)$/;
export function isPublicationLine(x: ResearchLine): boolean {
  const b = x.bibliographic as Record<string, unknown> | undefined;
  return code(x.tracker) === 'research' && !!b && typeof b === 'object' && !!str(b.title_as_published) && PUBLICATION_KINDS.test(String(x.kind ?? '').trim().toLowerCase());
}
/** The research's publication type in words → the record's vocabulary. A blog post is "other" (never called a report). */
export function publicationType(v: unknown): string {
  const s = String(v ?? '').trim().toLowerCase();
  if (/blog/.test(s)) return 'other';
  if (/^preprint/.test(s)) return 'preprint';
  if (/^(technical )?report$/.test(s)) return 'report';
  if (/^working[ _]paper/.test(s)) return 'working_paper';
  if (/^journal/.test(s)) return 'journal_article';
  if (/^conference/.test(s)) return 'conference_paper';
  return 'other';
}
/** A research line → a Research Publications record: bibliographic metadata as the research recorded it from the page
 *  (title as published, venue, identifiers, the institution page as the publication's address), topics by the taxonomy's
 *  written keyword rules over the title and the quoted words (basis keyword_rule), the source's own category kept as its
 *  category. Authors withheld by the research (no individuals named) stay empty; the importer publishes such a record
 *  with that required field waived and its reason (missing.authors). */
export function publicationShape(x: ResearchLine): ResearchLine {
  const b = (x.bibliographic ?? {}) as Record<string, unknown>;
  const out: ResearchLine = {};
  for (const k of LINE_META) if (x[k] !== undefined) out[k] = x[k];
  const title = str(b.title_as_published)!;
  const topics = classifyText(`${title} ${str(x.source_quote) ?? ''}`);
  const arxiv = str(b.arxiv_id)?.replace(/^arxiv:/i, '') ?? null;
  const doi = str(b.doi)?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') ?? null;
  const landing = cleanUrl(b.landing_url) ?? cleanUrl(x.source_url) ?? x.sources?.[0]?.url ?? null;
  const orgs = Array.isArray(b.author_organisations) ? (b.author_organisations as unknown[]).map((o) => String(o).replace(/\s*\(.*\)\s*$/, '').trim()).filter(Boolean) : [];
  Object.assign(out, {
    title, country: x.country ?? null, published_on: x.event_date ?? null, venue: str(b.venue), publication_type: publicationType(b.publication_type),
    authors: [], affiliations: orgs, landing_url: landing, arxiv_id: arxiv && /^\d{4}\.\d{4,5}(v\d+)?$/.test(arxiv) ? arxiv : null, doi: doi && /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null,
    source_categories: str(b.aisi_category) ? [str(b.aisi_category)] : [], topics: topics.map((t) => t.code), topics_basis: topics.length ? 'keyword_rule' : null,
    language: str(x.sources?.[0]?.language) ?? 'en', missing: x.missing ?? null,
    selection_basis: `Phase 3 research 2026-12 (${[x.observatory, x.tracker, str(x.kind)].filter(Boolean).join(' · ')}); research output listed by ${str(x.source_publisher) ?? 'its publisher'}; taxonomy v${TAXONOMY_VERSION}${topics.length ? `: ${topics.map((t) => `${t.code} (${t.matched.slice(0, 3).join(', ')})`).join('; ')}` : ': no topic rule matched'}`.slice(0, 1000),
  });
  if (str(x.title) && str(x.title) !== title) out.summary = String(x.title).slice(0, 2000);
  const hostType = (u: string) => { const h = hostOfUrl(u); return h === 'arxiv.org' ? 'repository_record' : h === 'doi.org' ? 'publisher_record' : 'institution_page'; };
  out.sources = (x.sources ?? []).map((s, i) => ({ ...s, source_type: hostType(s.url), role: s.role ?? (i === 0 ? 'establishes_status' : 'supporting') }));
  for (const k of ['proxy_note', 'check_result', 'source_access']) if (x[k] != null && out[k] == null) out[k] = x[k];
  for (const k of Object.keys(out)) if (out[k] == null) delete out[k];
  return out;
}
/** Research Publications: the identifiers that make two records the same publication (unique in the table). */
export const publicationKeys = (x: { arxiv_id?: unknown; doi?: unknown; [k: string]: unknown }) => [str(x.arxiv_id) ? `arxiv|${String(x.arxiv_id).replace(/v\d+$/, '')}` : null, str(x.doi) ? `doi|${String(x.doi).toLowerCase()}` : null].filter(Boolean) as string[];
/** The meta fields of a research line, kept whatever the target. */
const LINE_META = ['id', 'quotes', 'sources', 'check', 'held_reason', 'block', 'notes', 'translation', 'names_private_individual', 'possible_duplicate_of', 'record_dataset', 'date_retrieved', 'title', 'jurisdiction', 'country'];
export function observatoryShape(dataset: string, x: ResearchLine): ResearchLine {
  if (dataset === 'research-publications') return publicationShape(x);
  const out: ResearchLine = {};
  for (const k of LINE_META) if (x[k] !== undefined) out[k] = x[k];
  const used = new Set<string>(LINE_META);
  const take = (k: string) => { used.add(k); const v = x[k]; return typeof v === 'string' && NOT_STATED_TEXT.test(v.trim()) ? null : v ?? null; };
  const actors = Array.isArray(x.actors) ? (x.actors as unknown[]).map(String) : typeof x.actors === 'string' ? [x.actors] : [];
  const evidence = evidenceCode(x.evidence_status);
  const primary = cleanUrl(x.source_url) ?? x.sources?.[0]?.url ?? null;
  let sourceType: (s: ResearchSource) => string;
  if (dataset === 'ai-models') {
    used.add('developer'); used.add('weights_access'); used.add('modalities');
    Object.assign(out, { model_name: take('model_name'), developer_name: x.developer_name ?? x.developer ?? actors[0] ?? null, announced_on: take('announced_on') ?? x.event_date ?? null,
      weights_access: weightsCode(x.weights_access) ?? 'not_stated', licence_stated: take('licence_stated'), parameters_stated: take('parameters_stated'), model_card_url: take('model_card_url'),
      framework_stated: take('framework_stated'), version_label: take('version_label'), announcement_url: primary });
    if (Array.isArray(x.modalities) && x.modalities.length) { out.modalities = (x.modalities as unknown[]).map((m) => code(m)); out.modalities_source_url = primary; }   // database rule aim_stated_with_source
    if (out.framework_stated) out.framework_source_url = primary;
    if (out.weights_access !== 'not_stated') out.weights_source_url = primary;
    const devHost = hostOfUrl(primary);
    sourceType = (s) => (hostOfUrl(s.url) === devHost || /announcement|blog|news/i.test(String(s.title ?? '')) ? 'developer_announcement' : 'other');
  } else if (dataset === 'strategic-measures') {
    const title = String(x.title ?? '');
    const bis = actors.some((a) => /Bureau of Industry and Security/i.test(a));
    const status = code(x.status);
    Object.assign(out, { track: code(take('track')), jurisdiction: x.jurisdiction ?? null, event_date: take('event_date'), effective_date: take('effective_on') ?? take('effective_date'),
      measure_type: /entity list/i.test(title) ? 'entity_listing' : bis ? 'export_rule' : null, issuing_body: actors.length === 1 ? actors[0] : null,
      status: status === 'in_force' ? 'in_force' : null, status_quote: status === 'in_force' ? str(x.quotes?.status) : null, status_url: status === 'in_force' && str(x.quotes?.status) ? primary : null,
      amount_text: take('amount_text') ?? take('amount_stated'), amount_value: typeof x.amount_value === 'number' ? x.amount_value : null, currency: take('currency'),
      fr_document_number: take('document_number'), source_url: take('source_url'), source_publisher: take('source_publisher'), source_quote: take('source_quote'), evidence_status: evidence });
    if (out.status) used.add('status');
    used.add('evidence_status');
    sourceType = (s) => (GAZETTE_HOST.test(hostOfUrl(s.url)) ? 'official_record' : 'official_page');
  } else if (dataset === 'public-opinion-ai') {
    // Public Opinion on AI (deep research, thin sections, 8 Dec 2026): a line routed here by record_dataset carries the
    // survey's own coded fields (question wording, answer, result as published); they are taken as written, a "not stated"
    // value is left empty (a required one is then held with its reason code, rule C4), and nothing is guessed
    used.add('observatory'); used.add('kind'); used.add('evidence_status'); used.add('actors');
    for (const k of ['survey', 'organisation', 'question_key', 'question_wording', 'answer', 'field_start', 'field_end', 'published_on', 'sample_stated', 'result_text', 'source_quote']) out[k] = take(k);
    used.add('result_value'); out.result_value = typeof x.result_value === 'number' ? x.result_value : null;
    out.source_url = primary; used.add('source_url');
    if (x.missing && typeof x.missing === 'object') out.missing = x.missing;   // the reason codes of empty values (cleanLine, rule C4)
    sourceType = () => 'survey_report';
  } else {
    used.add('observatory'); used.add('kind'); used.add('evidence_status'); used.add('actors');
    Object.assign(out, { observatory: observatoryKey(x.observatory, x.tracker) ?? x.observatory, kind: developmentKind(x.kind), actors, event_date: take('event_date'),
      source_url: take('source_url'), source_publisher: take('source_publisher'), source_quote: take('source_quote'), evidence_status: evidence, official_url: take('official_url'), location: take('location') });
    const pub = String(x.source_publisher ?? '').toLowerCase();
    const own = actors.some((a) => pub && (pub.includes(a.toLowerCase().replace(/\s*\(.*\)$/, '')) || a.toLowerCase().includes(pub)));
    sourceType = (s) => evidence === 'announced_by_actor' ? 'actor_announcement' : evidence === 'official_record' ? (GAZETTE_HOST.test(hostOfUrl(s.url)) ? 'official_record' : 'official_page')
      : evidence === 'scheduled_by_organiser' ? 'official_page' : own ? 'official_page' : 'other';
  }
  // the facts the target has no field for: kept in the summary, as written
  const facts: string[] = [];
  for (const [k, label] of SUMMARY_FACTS) {
    if (used.has(k) || x[k] == null || out[k] != null) continue;
    const v = Array.isArray(x[k]) ? (x[k] as unknown[]).join(', ') : typeof x[k] === 'object' ? JSON.stringify(x[k]) : String(x[k]);
    if (v.trim()) facts.push(`${label}: ${v.trim()}`);
  }
  const summary = [str(x.summary), facts.join('. ')].filter(Boolean).join(' ');
  if (summary) out.summary = summary.length > 1500 ? `${summary.slice(0, 1496)} ...` : summary;
  const ownKind = out.kind === 'other' && str(x.kind) ? `kind: ${str(x.kind)}` : null;   // the research's own words for a kind coded "other"
  out.selection_basis = `Phase 3 research 2026-12 (${[x.observatory, x.tracker, x.record_type, ownKind].filter(Boolean).join(' · ')})`.slice(0, 300);
  out.sources = (x.sources ?? []).map((s, i) => ({ ...s, source_type: s.source_type ?? s.type ?? sourceType(s), role: s.role ?? (i === 0 ? 'establishes_status' : 'supporting') }));
  // carried for the importer only (no record field takes them; set after the summary so the facts above still list them):
  // the bill or file number (dated steps on one gazette page, devStepKey) and the proxy-source reader note (proxyProvenance)
  for (const k of ['bill_number', 'proxy_note', 'check_result', 'source_access']) if (x[k] != null && out[k] == null) out[k] = x[k];
  for (const k of Object.keys(out)) if (out[k] == null) delete out[k];
  return out;
}

const LAW_DATES = ['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'enforcement_on', 'ends_on'];
/** Law & Standards: the research field names and values the intel record does not take as they are (Phase 3, dataset 5).
 *  - a date field holding words ("2027-01-08 (end of feedback period)", "Executive Order N-9-26 sets 1 May 2027 for ..."):
 *    a leading YYYY-MM-DD is kept as the date; the words are never turned into a date (rule 7) but kept, as written, in
 *    the record's detail text ("Dates: ...") and in the proposal's research notes;
 *  - "not stated" values are left empty (as in the existing records), never stored as text;
 *  - reference_number → gazette_ref, responsible_body → responsibilities (when those are empty);
 *  - a policy "published" is the policy status "adopted" (its label: "Adopted or published");
 *  - a state, province or canton gets the "subnational" tag the existing state-law records carry. */
export function lawShape(x: ResearchLine): ResearchLine {
  const out: ResearchLine = { ...x };
  const notes: string[] = [];
  for (const f of LAW_DATES) {
    const v = out[f];
    if (typeof v !== 'string' || !v.trim() || NOT_STATED.includes(v.trim().toLowerCase()) || cleanDate(v)) continue;
    const m = v.trim().match(/^(\d{4}-\d{2}-\d{2})\b[\s,;:.-]*(.*)$/);
    if (m && cleanDate(m[1])) { out[f] = m[1]; if (m[2]!.trim()) notes.push(`${f.replace(/_on$/, '').replace(/_/g, ' ')}: ${m[1]} ${m[2]!.trim()}`); }
    else { out[f] = null; notes.push(`${f.replace(/_on$/, '').replace(/_/g, ' ')}: ${v.trim()}`); }
  }
  for (const [k, v] of Object.entries(out)) if (typeof v === 'string' && NOT_STATED.includes(v.trim().toLowerCase()) && !SKIP_CLEAN.has(k)) out[k] = null;
  // An international standard or agreement (ISO/IEC, ETSI: "country": "not stated", "jurisdiction": "International (ISO and
  // IEC)") has no country: "INT" here, stored as an international record (intel_records.country null), never guessed.
  if (out.country == null && /^international\b/i.test(String(out.jurisdiction ?? '').trim())) out.country = 'INT';
  if (out.gazette_ref == null && str(out.reference_number)) out.gazette_ref = str(out.reference_number);
  if (out.responsibilities == null && str(out.responsible_body)) out.responsibilities = str(out.responsible_body);
  const kind = String(out.kind ?? '').trim().toLowerCase();
  if ((kind === 'policy' || kind === 'research') && String(out.status ?? '').trim().toLowerCase() === 'published') out.status = 'adopted';
  // a published draft of a policy document (NIST "initial public draft") is "in preparation"; "drafted" is a law's status
  if ((kind === 'policy' || kind === 'research') && String(out.status ?? '').trim().toLowerCase() === 'drafted') out.status = 'in_preparation';
  if (/\((state|province|territory|canton|land|region)\)/i.test(String(out.jurisdiction ?? ''))) {
    const tags = Array.isArray(out.tags) ? (out.tags as unknown[]).map(String) : [];
    if (!tags.includes('subnational')) out.tags = [...tags, 'subnational'];
  }
  if (notes.length) {
    out.date_notes = notes;
    const add = `Dates: ${notes.join('; ')}.`;
    out.summary_detail = str(out.summary_detail) ? `${str(out.summary_detail)} ${add}` : add;
  }
  return out;
}

// ------------------------------------------------------------------ duplicate pre-check
const normTitle = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const dupKey = (title: unknown, date: unknown, jurisdiction: unknown) => {
  const t = normTitle(title), d = cleanDate(date) ?? '', j = String(jurisdiction ?? '').trim().toUpperCase();
  return t && d ? `${t}|${d}|${j}` : null;
};
export interface DupIndex { urls: Map<string, string>; keys: Map<string, string>; refs?: Map<string, string> }
/** An official reference (bill or act number) for comparing two records: "SB 813" ≈ "SB 813; Chapter 12". */
export const refKey = (v: unknown) => { const s = normTitle(String(v ?? '').split(';')[0]); return s && !['not stated', 'not recorded', 'unknown', 'n a'].includes(s) ? s : null; };
/** A remedy route (AI Remedy Database): its kind of mechanism + the provision it rests on. One law text (one source address)
 *  holds many routes (deep research round 2: AI Act Articles 85, 87 and 110; a complaint and a right to object in one data
 *  protection act), so the address alone does not make two routes the same. */
export const routeKey = (type: unknown, provision: unknown) => {
  const t = normTitle(type); if (!t) return null;
  const p = normTitle(provision);
  return `route|${t}|${['not stated', 'not recorded', 'unknown', 'n a', 'none stated'].includes(p) ? '' : p}`;
};
const isRemedy = (t: Target) => t.kind === 'scaffold' && t.dataset === 'accountability';
/** AI Models: one developer page (a release-notes page, a changelog, a series repository) announces many models, so the
 *  address alone does not make two releases the same; the model name does (deep research round 2, Frontier AI: six xAI
 *  models on one release-notes page were "duplicates"). */
const isModels = (t: Target) => t.kind === 'scaffold' && t.dataset === 'ai-models';
/** Evaluation & Audit: one report (a Court of Audit report, an institute post) can evaluate several systems, each its own
 *  record; the same report address with a different system name is a different evaluation (deep research, thin sections,
 *  8 Dec 2026: three false duplicates in deep-thin-evals-gov). The same report and system stays a duplicate. */
const isEvaluations = (t: Target) => t.kind === 'scaffold' && t.dataset === 'evaluations';
/** Enforcement & Litigation: an authority's annual report describes several matters, each its own action; the same report
 *  address (a primary source typed official_report) with a different named respondent is a different action (core-countries round 2, 8 Dec 2026: the FDPIC's
 *  33rd annual report covers both the X/Grok preliminary inquiry and a formal investigation of another company). The same
 *  address and respondent, or no respondent named on either side, stays a duplicate. */
const isEnforcement = (t: Target) => t.kind === 'scaffold' && t.dataset === 'enforcement';
/** The line's primary source is an official report (an annual or activity report), not a decision of one matter. */
const fromOfficialReport = (x: ResearchLine) => { const u = urlKey(primaryUrl(x)); return !!u && (x.sources ?? []).some((s) => urlKey(s.url) === u && s.source_type === 'official_report'); };
export const respondentKey = (name: unknown) => { const k = systemKey(name); return k ? `respondent|${k.slice(7)}` : null; };
/** AI Security Incidents: CISA's Known Exploited Vulnerabilities catalog is one page listing many entries, so the address
 *  alone does not make two entries the same; the CVE id does (deep research, thin sections, 8 Dec 2026: eleven KEV entries
 *  were "duplicates" of the first). The same page and CVE stays a duplicate. */
const isSecurityIncidents = (t: Target) => t.kind === 'scaffold' && t.dataset === 'ai-security-incidents';
export const cveKey = (...v: unknown[]) => { const m = /\bCVE-\d{4}-\d{4,}\b/i.exec(v.map((x) => (Array.isArray(x) ? x.join(' ') : String(x ?? ''))).join(' ')); return m ? `cve|${m[0].toUpperCase()}` : null; };
export const systemKey = (name: unknown) => { const n = normTitle(name); return n && !['not stated', 'not recorded', 'unknown', 'n a'].includes(n) ? `system|${n}` : null; };
/** Public Opinion on AI: one survey report (a topline PDF, a chart page) holds many results, one per question, country and
 *  answer option; the same report with a different question, country or answer is a different result (deep research, thin
 *  sections, 8 Dec 2026: 789 of 805 Ipsos/KPMG/Pew/OECD results were "duplicates" of the first row of their report). The same
 *  report, question key, country and answer stays a duplicate. */
const isOpinion = (t: Target) => t.kind === 'scaffold' && t.dataset === 'public-opinion-ai';
/** AI Socioeconomic Indicators: one statistical API table address (Statistics Denmark ITAV28, Statistics Finland 13vg, SCB)
 *  holds several series, one per size class or indicator code, each release on its own date; the same address with another
 *  series key or release date is a different record (deep research, AI & Society economy slice, 8 Dec 2026: 3 of 11 series
 *  were "duplicates" of the first series of their table). The same series key and release date stays a duplicate. */
const isIndicators = (t: Target) => t.kind === 'scaffold' && t.dataset === 'socioeconomic-indicators';
export const seriesKey = (key: unknown, release: unknown) => {
  const k = String(key ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return k && !NOT_STATED_TEXT.test(k) ? `series|${k}|${String(release ?? '').trim().slice(0, 10)}` : null;
};
export const findingKey = (question: unknown, country: unknown, answer: unknown) => {
  const q = normTitle(question), a = normTitle(answer), c = String(country ?? '').trim().toUpperCase();
  return q && a ? `finding|${q}|${c}|${a}` : null;
};
/** Field Developments: one official page (the AI Act implementation timeline, a bill's stage page) holds several dated steps;
 *  the same page with a different step date is a different development (deep research, thin sections, 8 Dec 2026). */
const isDevelopments = (t: Target) => t.kind === 'scaffold' && t.dataset === 'observatory-developments';
/** Research Publications: the same arXiv identifier or DOI is the same publication (unique indexes of rp_publications). */
const isPublications = (t: Target) => t.kind === 'scaffold' && t.dataset === 'research-publications';
export const stepKey = (d: unknown) => { const s = String(d ?? '').trim().slice(0, 10); return /^\d{4}(-\d{2}){0,2}$/.test(s) ? `step|${s}` : null; };
/** A dated step of one instrument: the step date plus the bill or file number where the line gives one. One official page (a
 *  parliamentary gazette) can carry the same day's step for several bills (world slice: two Mexican AI initiatives, files 7550
 *  and 8135, in one committee agreement of 9 July 2026). Two steps differ when their dates differ, or when BOTH name a bill
 *  and the bills differ; a step without a bill number on the same date stays a duplicate (never guessed). */
export const devStepKey = (d: unknown, bill?: unknown) => { const k = stepKey(d); const b = refKey(bill); return k && b ? `${k}|bill|${b}` : k; };
export const stepsDiffer = (a: string | null | undefined, b: string | null | undefined) => {
  if (!a || !b?.startsWith('step|')) return false;
  const [da, ba] = a.split('|bill|'), [db, bb] = b.split('|bill|');
  return da !== db || (!!ba && !!bb && ba !== bb);
};
export const modelKey = (name: unknown) => { const n = normTitle(name); return n ? `model|${n}` : null; };
/** Two references that both exist and differ: one official page (a Governor's release) can announce many laws. */
const refsDiffer = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && !a.startsWith(b) && !b.startsWith(a);
/** The primary source address of a line (the field the spec names for it, else its first source). */
export function primaryUrl(x: ResearchLine): string | null {
  for (const f of ['official_decision_url', 'official_url', 'entry_url', 'report_url', 'document_url', 'source_url', 'official_reference_url', 'status_source_url', 'complaint_page_url'])
    if (typeof x[f] === 'string' && cleanUrl(x[f])) return cleanUrl(x[f]);
  return x.sources?.[0]?.url ?? null;
}
export const lineDate = (x: ResearchLine) => x.date_key ?? x.decided_on ?? x.event_date ?? x.published_on ?? x.adopted_on ?? x.start_date ?? x.period ?? x.date_start ?? null;
export const lineJurisdiction = (x: ResearchLine) => x.jurisdiction ?? x.country ?? null;
export const lineTitle = (x: ResearchLine) => x.title ?? x.name_original ?? null;

/** The existing records of a target, by source address and by title + date + jurisdiction. */
export async function existingIndex(db: Db, t: Target): Promise<DupIndex> {
  const idx: DupIndex = { urls: new Map(), keys: new Map(), refs: new Map() };
  const put = (rows: { id: string; url?: string | null; title?: string | null; d?: string | null; j?: string | null; ref?: string | null }[]) => {
    for (const r of rows) {
      const rk = refKey(r.ref); if (rk) idx.refs!.set(r.id, rk);
      const u = urlKey(r.url); if (u && !idx.urls.has(u)) idx.urls.set(u, r.id);
      if (u && rk && !idx.urls.has(`${u}#${rk}`)) idx.urls.set(`${u}#${rk}`, r.id);
      const k = dupKey(r.title, r.d, r.j); if (k && !idx.keys.has(k)) idx.keys.set(k, r.id);
    }
  };
  const has = async (tb: string) => (await db.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [tb])).rows[0]?.t != null;
  if (t.kind === 'scaffold') {
    // the primary source of each record (its first source): a shared supporting page (a law text) is not a duplicate
    put((await db.query<any>(`SELECT DISTINCT ON (r.id) r.id, s.url FROM obs_sources s JOIN obs_records r ON r.id = s.record_id WHERE r.dataset = $1 ORDER BY r.id, s.position, s.id`, [t.dataset])).rows);
    const tb = t.def!.recordType;
    const cols = new Set((await db.query<{ c: string }>(`SELECT column_name AS c FROM information_schema.columns WHERE table_name = $1`, [tb])).rows.map((r) => r.c));
    const dcol = ['date_key', 'event_date', 'decided_on', 'published_on'].find((c) => cols.has(c));
    // the country may sit on the record (obs_records.country) or on the specific table; a specific table may have only one of them
    const rcols = new Set((await db.query<{ c: string }>(`SELECT column_name AS c FROM information_schema.columns WHERE table_name = 'obs_records'`)).rows.map((r) => r.c));
    const jparts = [cols.has('jurisdiction') ? 't.jurisdiction' : null, cols.has('country') ? 't.country' : null, rcols.has('country') ? 'r.country' : null].filter(Boolean);
    const jcol = jparts.length > 1 ? `coalesce(${jparts.join(', ')})` : jparts[0] ?? 'NULL';
    put((await db.query<any>(`SELECT r.id, r.title, ${dcol ? `t.${dcol}::text` : 'NULL'} AS d, ${jcol} AS j FROM obs_records r JOIN ${tb} t ON t.id = r.id WHERE r.dataset = $1`, [t.dataset])).rows);
    if (isRemedy(t) && cols.has('mechanism_type'))
      for (const r of (await db.query<any>(`SELECT t.id, t.mechanism_type, ${cols.has('legal_basis_provision') ? 't.legal_basis_provision' : 'NULL'} AS p,
          (SELECT s.url FROM obs_sources s WHERE s.record_id = t.id ORDER BY s.position, s.id LIMIT 1) AS url FROM ${tb} t`)).rows) {
        const rk = routeKey(r.mechanism_type, r.p); if (!rk) continue;
        idx.refs!.set(r.id, rk);
        const u = urlKey(r.url); if (u && !idx.urls.has(`${u}#${rk}`)) idx.urls.set(`${u}#${rk}`, r.id);
      }
    if (isDevelopments(t) && dcol)
      for (const r of (await db.query<any>(`SELECT t.id, t.${dcol}::text AS d FROM ${tb} t`)).rows) { const sk = stepKey(r.d); if (sk) idx.refs!.set(r.id, sk); }
    // a development's own source address (its source_url) when its first listed source is another copy (a govinfo copy of a
    // Federal Register page): without it a re-run compared a line only with the first source, and a second line on the same
    // page and date was published twice (deep research, Frontier AI chips, tfc-021/022)
    if (isDevelopments(t) && cols.has('source_url')) put((await db.query<any>(`SELECT t.id, t.source_url AS url FROM ${tb} t`)).rows);
    if (isOpinion(t) && cols.has('question_key') && cols.has('answer'))
      for (const r of (await db.query<any>(`SELECT t.id, t.question_key, t.answer, ${jcol} AS j, (SELECT s.url FROM obs_sources s WHERE s.record_id = t.id ORDER BY s.position, s.id LIMIT 1) AS url
          FROM ${tb} t JOIN obs_records r ON r.id = t.id WHERE r.dataset = $1`, [t.dataset])).rows) {
        const fk = findingKey(r.question_key, r.j, r.answer); if (!fk) continue;
        idx.refs!.set(r.id, fk);
        const u = urlKey(r.url); if (u && !idx.urls.has(`${u}#${fk}`)) idx.urls.set(`${u}#${fk}`, r.id);
      }
    if (isIndicators(t) && cols.has('series_key'))
      for (const r of (await db.query<any>(`SELECT t.id, t.series_key, t.release_date::text AS d, t.source_url AS url FROM ${tb} t`)).rows) {
        const sk = seriesKey(r.series_key, r.d); if (!sk) continue;
        idx.refs!.set(r.id, sk);
        const u = urlKey(r.url); if (u && !idx.urls.has(`${u}#${sk}`)) idx.urls.set(`${u}#${sk}`, r.id);
      }
    if (isEvaluations(t) && cols.has('system_name'))
      for (const r of (await db.query<any>(`SELECT t.id, t.system_name FROM ${tb} t`)).rows) { const sk = systemKey(r.system_name); if (sk) idx.refs!.set(r.id, sk); }
    if (isEnforcement(t) && cols.has('respondent_name'))
      for (const r of (await db.query<any>(`SELECT t.id, t.respondent_name FROM ${tb} t`)).rows) { const rk = respondentKey(r.respondent_name); if (rk) idx.refs!.set(r.id, rk); }
    if (isSecurityIncidents(t))
      for (const r of (await db.query<any>(`SELECT id, title FROM obs_records WHERE dataset = $1`, [t.dataset])).rows) { const ck = cveKey(r.title); if (ck) idx.refs!.set(r.id, ck); }
    if (isPublications(t))
      for (const r of (await db.query<any>(`SELECT t.id, t.arxiv_id, t.doi, t.landing_url AS url FROM ${tb} t`)).rows) {
        for (const k of publicationKeys(r)) if (!idx.urls.has(k)) idx.urls.set(k, r.id);
        const u = urlKey(r.url); if (u && !idx.urls.has(u)) idx.urls.set(u, r.id);
      }
    if (isModels(t) && cols.has('model_name'))
      for (const r of (await db.query<any>(`SELECT t.id, t.model_name FROM ${tb} t`)).rows) {
        const mk = modelKey(r.model_name); if (mk) idx.refs!.set(r.id, mk);
      }
  } else if (t.kind === 'incident' && await has('im_cases')) {
    put((await db.query<any>(`SELECT case_id AS id, url FROM im_sources`)).rows);
    put((await db.query<any>(`SELECT id, title, date_key AS d, country AS j FROM im_cases`)).rows);
  } else if (t.kind === 'register' && await has('algo_systems')) {
    // A register entry is identified by its source and the source's own record id, and is the same system as an entry of
    // the same body with the same name. Never by address: many entries share one PDF or one catalogue page whose
    // fragment (#page=18, #id=17) is not part of the compared address (deep research round 2: 118 false duplicates).
    for (const r of (await db.query<any>(`SELECT id, source_id, source_record_id, name_original, public_body, jurisdiction FROM algo_systems`)).rows) {
      idx.refs!.set(r.id, `${r.source_id}|${r.source_record_id}`);
      const k = registerKey(r); if (k && !idx.keys.has(k)) idx.keys.set(k, r.id);
    }
  } else if (t.kind === 'law' && await has('intel_records')) {
    put((await db.query<any>(`SELECT id::text AS id, official_url AS url, title, coalesce(adopted_on, introduced_on, published_on, announced_on)::text AS d, country AS j, gazette_ref AS ref FROM intel_records WHERE deleted_at IS NULL`)).rows);
    put((await db.query<any>(`SELECT 'proposal:' || id::text AS id, fields->>'official_url' AS url, title, NULL AS d, country AS j, fields->>'gazette_ref' AS ref FROM intel_proposals WHERE action = 'create' AND status IN ('pending','needs_research')`)).rows);
  } else if (t.kind === 'state-duty' && await has('sd_delivery')) {
    put((await db.query<any>(`SELECT 'sd:' || id AS id, evidence_url AS url FROM sd_delivery WHERE evidence_url IS NOT NULL`)).rows);
    put((await db.query<any>(`SELECT 'sd:' || delivery_id || ':v' || id AS id, evidence_url AS url FROM sd_delivery_versions WHERE evidence_url IS NOT NULL AND state IN ('candidate','published')`)).rows);
  } else if (t.kind === 'governance' && await has('gov_observations')) {
    put((await db.query<any>(`SELECT 'gov:' || id AS id, source_url AS url, indicator_id AS title, period AS d, jurisdiction AS j FROM gov_observations WHERE review_state IN ('proposed','confirmed')`)).rows);
  }
  return idx;
}
/** Register entries: the same public body + system name + jurisdiction (normalised). */
export const registerKey = (x: { jurisdiction?: unknown; public_body?: unknown; name_original?: unknown }) => {
  const b = normTitle(x.public_body), n = normTitle(x.name_original), j = String(x.jurisdiction ?? '').trim().toUpperCase();
  return b && n ? `register|${j}|${b}|${n}` : null;
};
/** The record a line repeats, or null. Same source address, or the same title + date + jurisdiction. */
export function findDuplicate(idx: DupIndex, x: ResearchLine, t: Target): string | null {
  if (t.kind === 'register') {
    const k = registerKey(x as any), id = k ? idx.keys.get(k) : undefined;
    // the same source record imported before is "existing" (writeRegister), not a duplicate
    return id && idx.refs?.get(id) !== `${str(x.source_id)}|${str(x.source_record_id)}` ? id : null;
  }
  if (isPublications(t)) {
    for (const k of publicationKeys(x)) if (idx.urls.has(k)) return idx.urls.get(k)!;
    const lu = urlKey(x.landing_url); if (lu && idx.urls.has(lu)) return idx.urls.get(lu)!;
  }
  const u = urlKey(primaryUrl(x));
  const xr = t.kind === 'law' ? refKey(x.gazette_ref ?? x.reference_number) : isRemedy(t) ? routeKey(x.mechanism_type, x.legal_basis_provision) : isModels(t) ? modelKey(x.model_name) : isEvaluations(t) ? systemKey(x.system_name) : isEnforcement(t) ? (fromOfficialReport(x) ? respondentKey(x.respondent_name) : null) : isSecurityIncidents(t) ? cveKey(x.instrument_ids, x.title) : isOpinion(t) ? findingKey(x.question_key, lineJurisdiction(x), x.answer) : isIndicators(t) ? seriesKey(x.series_key, x.release_date) : null;
  if (u && xr && idx.urls.has(`${u}#${xr}`)) return idx.urls.get(`${u}#${xr}`)!;
  if (u && idx.urls.has(u)) {
    // Law & Standards: one official page (a Governor's release, a package of bills) can announce several laws; the same
    // page with a different bill or act number is a different record (Phase 3, dataset 5)
    const id = idx.urls.get(u)!;
    if (isRemedy(t)) { if (!refsDiffer(xr, idx.refs?.get(id))) return id; }
    else if (isModels(t) || isEvaluations(t) || (isEnforcement(t) && xr) || isSecurityIncidents(t) || isOpinion(t) || isIndicators(t)) { if (!(xr && idx.refs?.get(id) && xr !== idx.refs.get(id))) return id; }
    else if (isDevelopments(t)) { const a = devStepKey(cleanDate(lineDate(x)) ?? lineDate(x), x.bill_number), b = idx.refs?.get(id); if (!stepsDiffer(a, b)) return id; }
    else if (!(t.kind === 'law' && refsDiffer(xr, idx.refs?.get(id)))) return id;
  }
  // AI Models: a release already recorded under the same model name (from another page) is the same release
  if (isModels(t) && xr) for (const [id, r] of idx.refs ?? []) if (r === xr) return id;
  const k = t.kind === 'governance' ? dupKey(x.indicator_id, x.period, x.jurisdiction) : dupKey(lineTitle(x), lineDate(x), lineJurisdiction(x));
  return k ? idx.keys.get(k) ?? null : null;
}
const remember = (idx: DupIndex, x: ResearchLine, t: Target, id: string) => {
  if (t.kind === 'register') { const k = registerKey(x as any); if (k) { idx.keys.set(k, id); (idx.refs ??= new Map()).set(id, `${str(x.source_id)}|${str(x.source_record_id)}`); } return; }
  const u = urlKey(primaryUrl(x)); if (u && !idx.urls.has(u)) idx.urls.set(u, id);
  if (isPublications(t)) { for (const k of publicationKeys(x)) idx.urls.set(k, id); const lu = urlKey(x.landing_url); if (lu && !idx.urls.has(lu)) idx.urls.set(lu, id); }
  if (isRemedy(t)) { const rr = routeKey(x.mechanism_type, x.legal_basis_provision); if (rr) { (idx.refs ??= new Map()).set(id, rr); if (u) idx.urls.set(`${u}#${rr}`, id); } }
  if (isModels(t)) { const mk = modelKey(x.model_name); if (mk) { (idx.refs ??= new Map()).set(id, mk); if (u) idx.urls.set(`${u}#${mk}`, id); } }
  if (isEvaluations(t)) { const sk = systemKey(x.system_name); if (sk) { (idx.refs ??= new Map()).set(id, sk); if (u) idx.urls.set(`${u}#${sk}`, id); } }
  if (isEnforcement(t) && fromOfficialReport(x)) { const rk = respondentKey(x.respondent_name); if (rk) { (idx.refs ??= new Map()).set(id, rk); if (u) idx.urls.set(`${u}#${rk}`, id); } }
  if (isOpinion(t)) { const fk = findingKey(x.question_key, lineJurisdiction(x), x.answer); if (fk) { (idx.refs ??= new Map()).set(id, fk); if (u) idx.urls.set(`${u}#${fk}`, id); } }
  if (isIndicators(t)) { const sk = seriesKey(x.series_key, x.release_date); if (sk) { (idx.refs ??= new Map()).set(id, sk); if (u) idx.urls.set(`${u}#${sk}`, id); } }
  if (isDevelopments(t)) { const sk = devStepKey(cleanDate(lineDate(x)) ?? lineDate(x), x.bill_number); if (sk) (idx.refs ??= new Map()).set(id, sk); }
  if (isSecurityIncidents(t)) { const ck = cveKey(x.instrument_ids, x.title); if (ck) { (idx.refs ??= new Map()).set(id, ck); if (u) idx.urls.set(`${u}#${ck}`, id); } }
  const rk = t.kind === 'law' ? refKey(x.gazette_ref ?? x.reference_number) : null;
  if (rk) { (idx.refs ??= new Map()).set(id, rk); if (u) idx.urls.set(`${u}#${rk}`, id); }
  const k = t.kind === 'governance' ? dupKey(x.indicator_id, x.period, x.jurisdiction) : dupKey(lineTitle(x), lineDate(x), lineJurisdiction(x)); if (k) idx.keys.set(k, id);
};

// ------------------------------------------------------------------ decision
export interface Decision { publish: boolean; drop: string | null; holdReasons: string[]; status: CheckStatus | null }
/** Decision P: published, held (imported unpublished with the reasons) or dropped (failed check; reported, not imported). */
export function decide(x: ResearchLine, o: { gate: Gate; verdict?: { status: string | null; notes: string | null }; issues?: string[] }): Decision {
  const status = checkStatus(x.check?.status) ?? checkStatus(o.verdict?.status) ?? null;
  const gateFailed = o.gate === 'failed' || /fail/i.test(String(x.check?.gate ?? '')) || /GATE FAILED/i.test(`${x.held_reason ?? ''} ${x.check?.notes ?? ''}`);
  if (status === 'failed') return { publish: false, drop: `the independent check failed it${x.check?.notes ? `: ${String(x.check.notes).slice(0, 300)}` : o.verdict?.notes ? `: ${o.verdict.notes.slice(0, 300)}` : ''}`, holdReasons: [], status };
  const r: string[] = [];
  if (typeof x.held_reason === 'string' && x.held_reason.trim()) r.push(x.held_reason.trim());
  if (x.names_private_individual) r.push('names a private individual');
  if (gateFailed) r.push('GATE FAILED: the batch failed the 10% check gate');
  else if (o.gate !== 'passed') r.push('the batch\'s 10% check gate is not recorded');
  if (status === 'uncertain') r.push(`the independent check: uncertain${x.check?.notes ? ` (${String(x.check.notes).slice(0, 300)})` : ''}`);
  else if (status === 'not_sampled' && o.gate !== 'passed') r.push('not in the checked sample, and the batch gate did not pass');
  else if (!status) r.push('no result of the independent check is recorded');
  for (const i of o.issues ?? []) r.push(`clean step: ${i}`);
  return { publish: r.length === 0, drop: null, holdReasons: r, status };
}

// ------------------------------------------------------------------ mapping into the scaffold
/** A free-text sanction ("administrative fine; compliance order") → the one SANCTION_TYPE code: each measure (";"-separated,
 *  brackets ignored) is matched by keyword and the heaviest wins (fine > ban > order > damages > settlement payment > reprimand >
 *  warning > none). No keyword: null (left out and reported, so a person decides; never guessed). The researcher's full text stays
 *  in the record's outcome. */
const SANCTION_ORDER: [string, RegExp][] = [
  ['fine', /\b(fine|fined|civil penalt(y|ies)|administrative penalt(y|ies))\b/], ['ban', /\b(ban|bans|banned|suspension|suspend(ed)?|prohibit(ion|ed)?)\b/],
  ['order', /\b(order|orders|compliance order|cease and desist|injunction)\b/], ['damages', /\b(damages|compensation)\b/],
  ['settlement_payment', /\b(settlement payment|payment|redress)\b/], ['reprimand', /\breprimand\b/], ['warning', /\bwarning\b/], ['none', /^(none|no sanction)\b/],
];
export function sanctionCode(v: string): string | null {
  const parts = v.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/\s*;\s*/).map((x) => x.trim()).filter(Boolean);
  for (const [code, re] of SANCTION_ORDER) if (parts.some((p) => re.test(p))) return code;
  return null;
}
/** Official hosts (governments, courts, EU bodies, US state sites): a page there is the authority's own publication. */
const OFFICIAL_HOST = /(\.gov|\.gov\.[a-z]{2,3}|\.gob\.[a-z]{2}|\.gouv\.[a-z]{2}|\.gc\.ca|\.europa\.eu|\.state\.[a-z]{2}\.us|\.mp\.br|\.admin\.ch|\.bund\.de|\.go\.(jp|kr))$/i;
const hostOf = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, '').toLowerCase(); } catch { return null; } };
/** Named official hosts whose domain does not say so (European regulators and court publication services; each the authority's
 *  own site, checked by hand, deep research round 2 Europe, 8 Dec 2026). A subdomain of a listed host counts too. */
export const NAMED_OFFICIAL_HOSTS = ['garanteprivacy.it', 'agcm.it', 'aepd.es', 'dataprotection.ie', 'datenschutz-hamburg.de', 'autoriteitpersoonsgegevens.nl',
  'justiz.bayern.de', 'gesetze-bayern.de', 'justiz.nrw.de', 'olg-koeln.nrw.de',
  // Deep research round 2 (Americas, Asia-Pacific, rest), 8 Dec 2026: the Florida Attorney General's own site.
  'myfloridalegal.com'];
export const isOfficialHost = (h: string | null) => !!h && (OFFICIAL_HOST.test(`.${h}`) || NAMED_OFFICIAL_HOSTS.some((n) => h === n || h.endsWith(`.${n}`)));
/**
 * Enforcement sources the research left untyped: the page at the official decision address is the decision (a court
 * judgment for litigation); another page on the same host or on an official host is the authority's announcement; anything
 * else stays "other" (never counted as official). The first decision, else the first announcement, establishes the status.
 * Typed sources are kept as the research gave them.
 */
export function inferEnforcementSources(x: ResearchLine, sources: ObsSource[]) {
  const dec = urlKey(x.official_decision_url), decHost = hostOf(x.official_decision_url);
  for (const s of sources) {
    if (s.source_type && s.source_type !== 'other') continue;
    const h = hostOf(s.url);
    s.source_type = dec && urlKey(s.url) === dec ? (x.action_type === 'litigation' ? 'court_judgment' : 'official_decision')
      : h && (h === decHost || isOfficialHost(h)) ? 'authority_announcement' : 'other';
  }
  if (!sources.some((s) => s.role === 'establishes_status' || s.role === 'official_decision')) {
    const first = sources.find((s) => s.source_type === 'official_decision' || s.source_type === 'court_judgment') ?? sources.find((s) => s.source_type === 'authority_announcement');
    if (first) first.role = 'establishes_status';
  }
}
/**
 * Evaluation sources the research left untyped: the page at the report address is the evaluation report; another page on an
 * official host (a safety institute or public body) is that body's publication; anything else stays "other" (never counted
 * as official). The report page establishes the record when no source does. Typed sources are kept as the research gave them.
 */
export function inferEvaluationSources(x: ResearchLine, sources: ObsSource[]) {
  const rep = urlKey(x.report_url);
  for (const s of sources) {
    if (s.source_type && s.source_type !== 'other') continue;
    const h = hostOf(s.url);
    s.source_type = rep && urlKey(s.url) === rep ? 'evaluation_report' : h && OFFICIAL_HOST.test(`.${h}`) ? 'authority_publication' : 'other';
  }
  if (!sources.some((s) => s.role === 'establishes_status' || s.role === 'official_decision')) {
    const first = sources.find((s) => s.source_type === 'evaluation_report');
    if (first) first.role = 'establishes_status';
  }
}
/**
 * AI Security Incidents: the research names its sources in its own words (deep research, thin sections, 8 Dec 2026); the
 * dataset has five source types. A MITRE ATLAS case study is the knowledge base; a government advisory, report or
 * vulnerability record is the public body's own publication; a statement, bulletin or disclosure by the developer or
 * operator of the affected AI system (or of the misused one) is its own report; anything else (a security company's threat
 * report, the press) stays "other" and never counts as official. A type already in the dataset's list is kept.
 */
export const SECURITY_SOURCE_TYPE: Record<string, string> = {
  atlas_case_study: 'knowledge_base', government_advisory: 'official_page', government_vulnerability_record: 'official_page', government_report: 'official_report',
  developer_threat_report: 'developer_report', developer_statement: 'developer_report', developer_index_page: 'developer_report', vendor_security_bulletin: 'developer_report',
  vendor_statement: 'developer_report', victim_disclosure: 'developer_report',
};
export function inferSecuritySources(sources: ObsSource[], known: Record<string, unknown>) {
  for (const s of sources) {
    const t = String(s.source_type ?? '');
    if (!(t in known)) s.source_type = SECURITY_SOURCE_TYPE[t] ?? 'other';
  }
}
/**
 * Field Developments and the socioeconomic record types: the research names some sources in its own words (deep research,
 * thin sections, AI & Society economy slice, 8 Dec 2026). A statistics office's release, table or document, a survey report
 * and an official document are the body's own page; a body's press release about its own statistics or programme is its own
 * announcement; a news report is the press; an abstract mirror in a bibliographic database (RePEc, OpenAlex, Europe PMC) is a
 * research record there, never official; a secondary reprint stays "other". In the socioeconomic record types a
 * bibliographic database is the bibliographic index and any other unknown word is "other". A type already in the dataset's
 * list is kept.
 */
export const OBSERVATORY_SOURCE_TYPE: Record<string, Record<string, string>> = {
  'observatory-developments': {
    official_table: 'official_page', official_document: 'official_page', survey_report: 'official_page', statistical_api: 'official_page',
    press_release: 'actor_announcement', news: 'press', bibliographic_database: 'research', secondary_reprint: 'other',
  },
  'socioeconomic-indicators': { bibliographic_database: 'bibliographic_index' },
  'socioeconomic-evidence': { bibliographic_database: 'bibliographic_index' },
};
export function inferObservatorySources(dataset: string, sources: ObsSource[], known: Record<string, unknown>) {
  const map = OBSERVATORY_SOURCE_TYPE[dataset]; if (!map) return;
  for (const s of sources) {
    const t = String(s.source_type ?? '');
    if (!(t in known)) s.source_type = map[t] ?? 'other';
  }
}
/** A source role as the research wrote it ("establishes the status", "official decision") → the role code; else supporting. */
export const sourceRole = (r: unknown) => {
  const k = String(r ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return ['official_decision', 'establishes_status', 'supporting', 'background'].includes(k) ? k : /^establishes(_the)?_status$/.test(k) ? 'establishes_status' : 'supporting';
};
/**
 * AI Remedy Database sources the research left without a role (deep research round 2): the official text the legal basis
 * (else the formal status, else the institution) is quoted from establishes the route; else the first official source.
 * A source marked by the research is kept as it is.
 */
export function inferRemedySources(x: ResearchLine, sources: ObsSource[], official: readonly string[]) {
  if (sources.some((s) => s.role === 'establishes_status' || s.role === 'official_decision')) return;
  const isOfficial = (s: ObsSource) => official.includes(String(s.source_type ?? ''));
  for (const f of ['legal_basis_source', 'formal_status_source', 'institution_source']) {
    const u = urlKey(x[f]); if (!u) continue;
    const hit = sources.find((s) => isOfficial(s) && urlKey(s.url) === u);
    if (hit) { hit.role = 'establishes_status'; return; }
  }
  const first = sources.find(isOfficial);
  if (first) first.role = 'establishes_status';
}
/**
 * The institution as the remedy record stores it (database rule acc_institution_has_its_source): "kind of body only" carries
 * no name, so a generic designation the research wrote there ("the controller", "the creditor") is left out (the kind
 * says it); "kind of body only" with no kind from the list ("not named") is "institution not stated".
 */
export function normaliseLegalBasis(fields: Record<string, unknown>, sources: ObsSource[]) {
  // "none stated by a source" names the source that states none (database rule acc_legal_basis_has_its_source): the
  // research left it empty where the route's own official document (e.g. a charter without legal force) is that source
  if (fields.legal_basis_status === 'none_stated' && !fields.legal_basis_source) {
    const est = sources.find((s) => s.role === 'establishes_status') ?? sources[0];
    if (est) fields.legal_basis_source = est.url;
  }
}
export function normaliseInstitution(fields: Record<string, unknown>) {
  if (fields.institution_status === 'kind_only') {
    delete fields.institution_name; delete fields.institution_entity_id;
    if (!fields.institution_kind || fields.institution_kind === 'not_named') fields.institution_status = 'not_stated';
  } else if (fields.institution_status === 'not_stated') { delete fields.institution_name; delete fields.institution_entity_id; }
}
/** Per record definition: research values that name a code in other words (applied before the vocabulary check). */
const VALUE_SYNONYMS: Record<string, Record<string, (v: string, x: ResearchLine) => string | null>> = {
  enforcement: {
    // a matter not yet decided needs the respondent's position; "not stated" there means none was found in the sources read,
    // which the tracker records in its own words (definition help); on a decided matter the field stays empty as before
    respondent_position: (v, x) => (NOT_STATED.includes(v.trim().toLowerCase()) && NOT_FINAL_STATUSES.includes(String(x.procedural_status ?? '')) ? 'No public statement found in the sources consulted.' : null),
    sanction_type: (v) => sanctionCode(v),
    // "not stated" for a decided matter: no appeal is known from the sources read ("No appeal known"); "pending": an appeal is lodged
    // "none" (e.g. the respondent accepted the decision or said it will not appeal; the quote stays in appeal_note): no appeal is
    // known ("No appeal known", never guessed as "not applicable"); "possible (the court says the ruling is not final …)": "possible"
    appeal_status: (v) => ({ 'not stated': 'none_known', 'not recorded': 'none_known', none: 'none_known', pending: 'lodged', 'appeal pending': 'lodged', 'court challenge pending': 'lodged' } as Record<string, string>)[v.trim().toLowerCase()]
      ?? (/^possible\b/i.test(v.trim()) ? 'possible' : null),
  },
  // the sector list has no life-sciences code: such evaluations (e.g. biological protein models) are "other", never a guessed sector
  evaluations: { sector: (v) => (/^(life[_ -]?sciences?|biology|biosciences?|biotech(nology)?)$/i.test(v.trim()) ? 'other' : null) },
};
const NOT_FINAL_STATUSES = ['investigation', 'complaint', 'preliminary_finding', 'under_appeal'];   // enforcement definition NOT_FINAL
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
/** One line → the scaffold record input: known fields only (an unusable value is left out and reported), sources, claims. */
export function mapScaffold(def: ObservatoryDef, x: ResearchLine) {
  const fields: Record<string, unknown> = {};
  const issues: string[] = [];
  for (const f of def.fields) {
    if (!(f.name in x) || x[f.name] == null) continue;
    let v = x[f.name];
    const syn = VALUE_SYNONYMS[def.dataset]?.[f.name];
    if (syn && typeof v === 'string' && !(f.vocab && v in f.vocab)) v = syn(v, x) ?? v;
    if (typeof v === 'string' && !(f.vocab && v in f.vocab) && NOT_STATED.includes(v.trim().toLowerCase())) continue;   // "not stated": the field stays empty (rule 7)
    if ((f.kind === 'list' || f.kind === 'countries') && typeof v === 'string') v = v.split(/\s*[;,]\s*/).filter(Boolean);
    if (f.kind === 'enum' && typeof v === 'string' && !(f.vocab && v in f.vocab)) { const k = v.trim().toLowerCase().replace(/\s+/g, '_'); v = f.vocab && k in f.vocab ? k : k.replace(/-/g, '_'); }
    try { fields[f.name] = cleanValue(f, v); } catch (e) { issues.push(`${f.name}: ${(e as any).extra?.why ?? (e as Error).message}`.slice(0, 200)); }
  }
  // A text quoted from a source whose licence the registry has not recorded as open may be a short quotation only
  // (quoteLimit, decision of 23 Nov 2026): a longer passage the research quoted in full is cut at a word and marked "…"
  // (deep research round 2: three EU and Minnesota passages of 315 to 370 characters). The cut text stays word for word.
  const shortened = new Set<string>();
  for (const f of def.fields) {
    if (!f.quoteLimit || typeof fields[f.name] !== 'string' || [...String(fields[f.name])].length <= f.quoteLimit.max) continue;
    fields[f.name] = shortQuote(fields[f.name], f.quoteLimit.max); shortened.add(f.name);
  }
  if (!fields.date_key && def.fields.some((f) => f.name === 'date_key')) { const d = cleanDate(lineDate(x)); if (d) fields.date_key = d; }
  if (!fields.status_as_of && def.fields.some((f) => f.name === 'status_as_of')) {
    const d = cleanDate(x.check?.date ?? x.date_retrieved ?? x.sources?.[0]?.retrieved); if (d && d.length === 10) fields.status_as_of = d;
  }
  const sources: ObsSource[] = (x.sources ?? []).map((s) => ({ url: s.url, title: str(s.title), publisher: str(s.publisher), source_type: str(s.source_type) ?? 'other',
    role: sourceRole(s.role), quote: str(s.quote), date: s.date ?? null, language: str(s.language),
    ok: true, last_checked: s.retrieved ? `${s.retrieved}T00:00:00Z` : null, origin: 'research' } as unknown as ObsSource));
  if (def.dataset === 'enforcement') inferEnforcementSources(x, sources);
  if (def.dataset === 'ai-security-incidents') inferSecuritySources(sources, def.sourceTypes);
  inferObservatorySources(def.dataset, sources, def.sourceTypes);
  if (def.dataset === 'accountability') { inferRemedySources(x, sources, def.officialSourceTypes ?? []); normaliseInstitution(fields); normaliseLegalBasis(fields, sources); }
  if (def.dataset === 'evaluations') {
    inferEvaluationSources(x, sources);
    // "independence not stated" carries no statement (database rule evo_independence_has_its_source): a passage the research
    // quoted about the evaluator's relationship stays in the research line, it is not stored as an independence statement
    if (fields.independence === 'not_stated') { delete fields.independence_text; delete fields.independence_source; }
  }
  const known = new Set(def.fields.map((f) => f.name));
  const a = ALIASES[def.dataset] ?? {};
  const claims: ObsClaim[] = [];
  for (const [k, q] of Object.entries(x.quotes ?? {})) {
    const field = a[k] ?? k;
    if (!known.has(field) || !str(q)) continue;
    if (def.dataset === 'evaluations' && fields.independence === 'not_stated' && (field === 'independence_text' || field === 'independence_source')) continue;
    const head = String(q).replace(/\s+/g, ' ').trim().slice(0, 60);
    const i = sources.findIndex((s) => (s.quote ?? '').replace(/\s+/g, ' ').includes(head));
    claims.push({ field, quote: shortened.has(field) ? String(fields[field]) : String(q).trim(), source_index: i >= 0 ? i : sources.length ? 0 : null } as ObsClaim);
  }
  return { fields, sources, claims, issues };
}

/**
 * Remedy OUTCOME lines (record_kind "remedy_outcome": compensation paid, decisions reversed, systems withdrawn). Until
 * 8 Dec 2026 the record had no outcome fields, so these lines were held. Owner decision 6 of 8 Dec 2026 added them
 * (migration 391: outcome type, amount, currency, what the amount is, people covered, outcome date and status, the
 * official source and a quotation). The research writes the outcome in free text (amount "2,000 or 500 per person; …"),
 * so the structured values come from a reviewed sidecar file next to the research file, `<name>.outcomes.jsonl` (one line
 * per research key, each value traceable to a quotation of the line), or from the same keys on the line itself. A line
 * is published only when its outcome has a type, an official source cited on the line and a quotation from it; a sidecar
 * line marked `left_out` keeps the record unpublished with that reason. Nothing is guessed from the free text.
 */
export const OUTCOME_KEYS = ['outcome_type', 'outcome_other_types', 'outcome_amount', 'outcome_currency', 'outcome_amount_note', 'outcome_people_covered', 'outcome_people_note',
  'outcome_date', 'outcome_status', 'outcome_source_url', 'outcome_source_quote', 'outcome_quote_translation'] as const;
export const isRemedyOutcome = (t: Target, x: ResearchLine) => t.dataset === 'accountability' && String(x.record_kind ?? '').trim().toLowerCase() === 'remedy_outcome';
/** The reviewed outcome values of a research file (`<file>.outcomes.jsonl` beside `<file>.jsonl`), by research key. */
export function readOutcomeSidecar(file: string): Map<string, Record<string, unknown>> {
  const side = file.replace(/\.jsonl$/, '') + '.outcomes.jsonl';
  const out = new Map<string, Record<string, unknown>>();
  if (!fs.existsSync(side)) return out;
  for (const l of fs.readFileSync(side, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    const v = JSON.parse(l) as Record<string, unknown>;
    if (typeof v.key === 'string') out.set(v.key, v);
  }
  return out;
}
/** The line with its sidecar outcome merged in (outcome keys and a `left_out` reason only; the research values stay as they are). */
export function withOutcome(x: ResearchLine, side: Map<string, Record<string, unknown>>): ResearchLine {
  const o = typeof x.key === 'string' ? side.get(x.key) : undefined;
  if (!o) return x;
  const y: ResearchLine = { ...x };
  for (const k of OUTCOME_KEYS) if (k in o) y[k] = o[k];
  if (typeof o.left_out === 'string' && o.left_out.trim()) y.outcome_left_out = o.left_out.trim();
  return y;
}
/** Law & Standards: a line the researcher or the checker calls an update of an existing record is held (merging is the owner's call). */
const UPDATE_OF_EXISTING = /\b(updates?|update of)\s+(the|an)\s+existing record|merged?\s+(into|there)\b|should be merged/i;
export function outcomeIssues(t: Target, x: ResearchLine): string[] {
  if (t.kind === 'law') {
    const text = `${str(x.notes) ?? ''} ${str(x.check?.notes) ?? ''}`;
    return UPDATE_OF_EXISTING.test(text) ? ['probably an update of an existing record (the research notes say so): held so the owner decides whether it is merged there, not shown twice'] : [];
  }
  if (OBSERVATORY_RECORD_DATASETS.includes(t.dataset) && str(x.possible_duplicate_of))
    return [`possible duplicate of an existing record (research note: ${str(x.possible_duplicate_of)!.slice(0, 300)}): held so a person decides whether it is new or belongs to that record, never shown twice`];
  if (!isRemedyOutcome(t, x)) return [];
  if (str(x.outcome_left_out)) return [`remedy outcome left out of publication: ${str(x.outcome_left_out)}`];
  const src = urlKey(x.outcome_source_url);
  const cited = src ? (x.sources ?? []).find((s) => urlKey(s.url) === src) : undefined;
  const official = cited && ['official_legal_text', 'official_gazette', 'institution_page', 'official_guidance', 'annual_report', 'decision'].includes(String(cited.source_type ?? ''));
  if (str(x.outcome_type) && official && str(x.outcome_source_quote)) return [];
  const v = (k: string) => { const s = x[k] == null ? null : Array.isArray(x[k]) ? (x[k] as unknown[]).join(', ') : typeof x[k] === 'object' ? JSON.stringify(x[k]) : String(x[k]); return s && s.trim() ? `${k}: ${s.trim()}` : null; };
  const kept = ['outcome_kind', 'outcome_date', 'outcome_status', 'amount', 'currency', 'people_covered', 'related_cases', 'practical_status', 'practical_text', 'practical_source'].map(v).filter(Boolean).join(' | ');
  return [`remedy outcome record without a structured outcome (type, an official source cited on the record and a quotation from it; migration 391): held until one is recorded (outcome values kept here: ${kept || 'none'})`];
}
/**
 * The line as the mechanism table can hold it: the research's practical_* answer describes the OUTCOME (an offer announced,
 * money paid), not how a route to a remedy works in practice, and the table's rules for practice (evidence of use, the
 * guidance address) refuse it. It is therefore stored as "not assessed" (kept verbatim in the hold reason; never guessed).
 */
export function asMechanism(t: Target, x: ResearchLine): ResearchLine {
  if (!isRemedyOutcome(t, x)) return x;
  const y: ResearchLine = { ...x, practical_status: 'not_assessed', practical_text: null, practical_source: null };
  // no structured outcome (or left out): no outcome column is written (database rule acc_outcome_has_its_source); the
  // research's own outcome_date and free-text values stay in the line and in the hold reason
  if (outcomeIssues(t, x).length) for (const k of OUTCOME_KEYS) delete y[k];
  return y;
}

// ------------------------------------------------------------------ outcome
/** A refusal's reason for the report: the message plus, for a store's validation refusal, the field and why it was refused
 *  (a bare "invalid" said nothing about which field; deep research, thin sections, 8 Dec 2026). */
export function refusalReason(e: unknown): string {
  const msg = (e as Error)?.message ?? String(e);
  const extra = (e as { extra?: unknown })?.extra;
  const x = extra && typeof extra === 'object' ? extra as Record<string, unknown> : null;
  const detail = x ? [x.field, x.message ?? x.why].filter((v) => v != null && v !== '').map(String).join(': ') : '';
  return (detail ? `${msg} (${detail})` : msg).slice(0, 500);
}
export interface LineResult { line: number; id: string | null; research_id: string | null; target: string; outcome: 'published' | 'held' | 'dropped' | 'duplicate' | 'existing' | 'invalid' | 'unsupported'; reason: string | null }
/** The research file an obs_records key was imported from, when the record says so (its hold's report, or the
 *  publication note "(<file>.jsonl, line n)"); true only when that file is known and differs from `file`. */
export async function keyFromOtherFile(db: Db, key: string, file: string): Promise<boolean> {
  const rec = (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE key = $1`, [key])).rows[0];
  if (!rec) return false;
  const files = new Set<string>();
  for (const r of (await db.query<{ report: string | null }>(`SELECT report FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1`, [rec.id])).rows) if (r.report) files.add(r.report);
  for (const r of (await db.query<{ note: string | null }>(`SELECT note FROM obs_history WHERE record_id = $1 AND note LIKE '%.jsonl, line %'`, [rec.id])).rows) {
    const m = /\(([^(),]+\.jsonl), line \d+\)/.exec(r.note ?? ''); if (m) files.add(m[1]!);
  }
  return files.size > 0 && !files.has(file);
}

export interface FileOutcome {
  dataset: ResearchDataset; file: string; gate: Gate; dry_run: boolean; lines: number;
  counts: Record<LineResult['outcome'], number>; per_target: Record<string, Partial<Record<LineResult['outcome'], number>>>; results: LineResult[];
  complete_back_to: string | null; report: string | null; after?: Record<string, unknown>;
}

/** The earliest start of the time blocks a batch covers ("2026-09-07..2026-12-07" → 2026-09-07, "2025" → 2025-01-01). */
export function blockStart(block: unknown): string | null {
  const s = String(block ?? '').trim();
  if (!s) return null;
  const first = s.split(/\s*(?:\.\.|\/|–|—| to )\s*/)[0]!;
  const d = cleanDate(first.replace(/^(\d{4})-Q([1-4])$/, (_, y, q) => `${y}-${String((Number(q) - 1) * 3 + 1).padStart(2, '0')}`));
  if (!d) return null;
  return d.length === 4 ? `${d}-01-01` : d.length === 7 ? `${d}-01` : d;
}

// ------------------------------------------------------------------ verified_via_proxy: the reader note
/** A line checked through a proxy source (check status or check_result "verified_via_proxy") whose reader note names the
 *  official address ("... checked via <proxy>. Readers can verify it at <official URL>."): the evidence of its source quote
 *  as a field provenance row (migration 388), so the public record shows the proxy note beside the quote, labelled
 *  "not yet reviewed by a person". Null when the line is not a proxy line or names no official address. */
export function proxyProvenance(x: ResearchLine): { field: string; value: string; quote: string; translation: string | null; source_url: string; archive_url: string | null; official_url: string; proxy_name: string; check_note: string | null; checked_on: string | null; retrieved: string | null; checked_by: string | null } | null {
  const proxied = [x.check?.status, x.check_result, x.source_access].some((v) => String(v ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_') === 'verified_via_proxy');
  if (!proxied) return null;
  const note = str(x.proxy_note);
  const official = cleanUrl(note ? /Readers can verify it at (\S+?)\.?(?:\s|$)/.exec(note)?.[1] : null) ?? cleanUrl(x.official_url);
  const sourceUrl = cleanUrl(x.source_url) ?? cleanUrl(x.sources?.[0]?.url);
  const quote = str(x.source_quote) ?? str(x.sources?.[0]?.quote);
  if (!official || !sourceUrl || !quote) return null;
  const src = (x.sources ?? []).find((s) => s.url === x.source_url) ?? x.sources?.[0];
  const tr = (x.translation ?? (src as any)?.translation) as unknown;
  const proxyName = (note ? /checked via (.+?)\. Readers can verify/.exec(note)?.[1]?.trim() : null) ?? (() => { try { return new URL(sourceUrl).hostname.replace(/^www\./, ''); } catch { return sourceUrl; } })();
  const day = (v: unknown) => { const d = cleanDate(v); return d && d.length === 10 ? d : null; };
  return { field: 'source_quote', value: quote, quote, translation: typeof tr === 'string' ? tr : (tr as any)?.text ?? null, source_url: sourceUrl, archive_url: cleanUrl((src as any)?.archive_url),
    official_url: official, proxy_name: proxyName, check_note: str(x.check?.notes)?.slice(0, 2000) ?? null, checked_on: day(x.check?.date), retrieved: day(src?.retrieved), checked_by: str((x.check as any)?.checked_by) };
}
async function writeProxyProvenance(c: Ctx, def: ObservatoryDef, id: string, x: ResearchLine) {
  const p = proxyProvenance(x);
  if (!p) return;
  await c.db.query(`INSERT INTO rec_field_provenance (subject_type, subject_id, field, value, quote, translation, source_url, archive_url, check_result,
      official_url, proxy_name, check_note, checked_on, retrieved, checked_by, research_file, research_line, version, imported_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'verified_via_proxy',$9,$10,$11,$12::date,$13::date,$14,$15,$16,NULL,$17) ON CONFLICT DO NOTHING`,
    [def.recordType, id, p.field, p.value, p.quote, p.translation, p.source_url, p.archive_url, p.official_url, p.proxy_name, p.check_note, p.checked_on, p.retrieved, p.checked_by,
      path.relative(path.resolve(RESEARCH_ROOT, '../..'), c.file), String(x.id ?? c.n), IMPORT_ACTOR]);
}

// ------------------------------------------------------------------ writers per target
type Ctx = { db: Db; file: string; n: number; key: string; checkedOn: string; recheck?: boolean; decision?: DecisionCode };

/** Required fields a line may leave empty when it gives the reason (rule C4): Research Publications authors withheld by the
 *  research (no individuals named) or not stated by the page. Every other blocking checklist item still blocks. */
export function relaxedFor(t: Target, x: ResearchLine): { relaxRequired?: string[] } {
  const why = (x.missing as Record<string, unknown> | undefined)?.authors;
  return isPublications(t) && str(why) && !(Array.isArray(x.authors) && x.authors.length) ? { relaxRequired: ['authors'] } : {};
}
async function writeScaffold(c: Ctx, t: Target, x: ResearchLine, d: Decision, extraIssues: string[]): Promise<LineResult['outcome'] | { outcome: LineResult['outcome']; id: string; reason: string | null }> {
  const def = t.def!;
  const m = mapScaffold(def, x);
  const reasons = [...d.holdReasons, ...m.issues.map((i) => `clean step: ${i}`), ...extraIssues];
  const { id, created } = await createRecord(c.db, def, { key: c.key, fields: m.fields, sources: m.sources, claims: m.claims, origin: 'research:2026-12', origin_ref: String(x.id ?? '') }, SYSTEM);
  if (!created) return { outcome: 'existing', id, reason: null };
  await writeProxyProvenance(c, def, id, x);
  const hold = async (reason: string) => {
    await addHold(c.db, { subject_type: 'obs_records', subject_id: id, dataset: t.dataset, title: String(m.fields.title ?? x.title ?? id), check_name: CHECK_NAME, checked_on: c.checkedOn,
      verdict: d.status ?? 'not_recorded', reason: reason.slice(0, 2000), checked_urls: m.sources.map((s) => s.url), evidence: str(x.check?.notes), report: path.basename(c.file) });
    return { outcome: 'held' as const, id, reason };
  };
  if (reasons.length) return hold(reasons.join('; '));
  try {
    await publishByOwnerDecision(c.db, def, id, { ...decisionOf(c.decision), ...relaxedFor(t, x), checkedOn: c.checkedOn, note: `Published under decision ${c.decision ?? 'P'} after the independent check (${path.basename(c.file)}, line ${c.n}).` });
    return { outcome: 'published', id, reason: null };
  } catch (e) {
    const why = e instanceof ObservatoryError ? `${e.code}: ${((e.extra as any)?.open ?? []).join(' | ') || e.message}` : (e as Error).message;
    return hold(`not published: ${why}`);
  }
}

/** The Incident Map key of a research line (stable across runs, so a re-run finds the case it created). */
export const incidentSlug = (id: unknown, file: string, n: number) => `research-${String(id ?? `${path.basename(file, '.jsonl')}-${n}`)}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').slice(0, 110);

async function writeIncident(c: Ctx, x: ResearchLine, d: Decision, extraIssues: string[]) {
  const { validateCase, publicId } = await import('../incidents/validate.js');
  const { addHistory, addChange, setFields, replaceSources, replaceTimeline, checklist, ensureFeeds } = await import('../incidents/store.js');
  const { TEXT_FIELDS, ARRAY_FIELDS, NUMBER_FIELDS, INTERNAL_FIELDS } = await import('../incidents/constants.js');
  const slug = incidentSlug(x.id, c.file, c.n);
  // Rule 7 (never guess): a start date the source does not state ("not stated", emptied by the clean step) is stored EMPTY and
  // the case held with that reason. The case validator wants a date, so the key date stands in for the validation only; it is
  // never written as the start (the case's own checklist then also lists "Start" as an empty required field).
  const noStart = !str(x.date_start) && !!str(x.date_key);
  const v = validateCase({ ...x, key: slug, ...(noStart ? { date_start: x.date_key } : {}), sources: (x.sources ?? []).map((s) => ({ ...s, retrieved_at: s.retrieved ?? s.retrieved_at ?? null })),
    review_note: x.held_reason ?? null }, 'research 2026-12');
  if (!v.case) return { outcome: 'invalid' as const, id: null, reason: v.errors.join('; ') };
  const row = noStart ? { ...v.case, date_start: null as unknown as string } : v.case;
  if (noStart) extraIssues = [...extraIssues, 'start date (date_start) not stated in the sources: left empty for a person to set'];
  const existing = (await c.db.query<{ id: string }>(`SELECT id FROM im_cases WHERE key = $1`, [row.key])).rows[0];
  if (existing) return { outcome: 'existing' as const, id: existing.id, reason: null };
  // A line that updates an existing case is held, and the case it updates is named for the person who merges it
  const updateTo = str(x.update_to);
  const reasons = [...d.holdReasons, ...(updateTo ? [`update to the existing case "${updateTo.slice(0, 200)}": merge into it, do not publish as a new case`] : []), ...extraIssues];
  await ensureFeeds(c.db);
  return c.db.transaction(async (tx) => {
    let id = publicId(row.key);
    if ((await tx.query(`SELECT 1 FROM im_cases WHERE id = $1`, [id])).rows.length) id = publicId(row.key, 8);
    await tx.query(`INSERT INTO im_cases (id, key, title, country, year, collector, state, import_snapshot, imported_at, created_by, status_source_url) VALUES ($1,$2,$3,$4,$5,$6,'in_review',$7,now(),$8,$9)`,
      [id, row.key, row.title, row.country, Number(String(row.date_key ?? row.date_start).slice(0, 4)) || null, row.collector, `research-2026-12:${path.basename(c.file)}`, IMPORT_ACTOR,
        cleanUrl(x.status_source_url) ?? row.sources[0]?.url ?? null]);
    await setFields(tx, id, Object.fromEntries([...TEXT_FIELDS, ...ARRAY_FIELDS, ...NUMBER_FIELDS, 'related', ...INTERNAL_FIELDS].map((f) => [f, (row as any)[f]])));
    await replaceSources(tx, id, row.sources);
    await replaceTimeline(tx, id, row.timeline);
    await addHistory(tx, id, IMPORT_ACTOR, 'imported', [], `From the Phase 3 research file ${path.basename(c.file)}, line ${c.n}.`);
    // The case's own checklist: blocking items keep it in review (the review note is not a blocker here: it is the held reason)
    const cur = (await tx.query<any>(`SELECT * FROM im_cases WHERE id = $1`, [id])).rows[0];
    const open = checklist({ ...cur, sources: row.sources.map((s) => ({ ...s, ok: true })), state: 'in_review', review_note: null }).filter((i) => !i.ok && !i.warn).map((i) => i.text);
    const all = [...reasons, ...open.map((t) => `checklist: ${t}`)];
    if (all.length) {
      await tx.query(`UPDATE im_cases SET hold_reason = $2 WHERE id = $1`, [id, `Held for the owner's review (Phase 3 research, decision P): ${all.join('; ')}`.slice(0, 2000)]);
      await addHistory(tx, id, IMPORT_ACTOR, 'flag', [], `Held for the owner's review: ${all.join('; ')}`.slice(0, 2000));
      return { outcome: 'held' as const, id, reason: all.join('; ') };
    }
    await tx.query(`UPDATE im_cases SET state = 'published', published_at = now(), published_by = $2, first_published_at = now(), public_updated_at = now() WHERE id = $1`, [id, IMPORT_ACTOR]);
    await addHistory(tx, id, IMPORT_ACTOR, 'published', [{ field: 'state', from: 'in_review', to: 'published' }], 'Published under decision P (owner, 2 Dec 2026) after the independent check: not yet reviewed by a person.');
    await addChange(tx, id, 'added', null, IMPORT_ACTOR);
    return { outcome: 'published' as const, id, reason: null };
  });
}

/** One register field: "not stated" / "not recorded" is the code not_stated in a coded field and empty (null) in a free-text or
 *  date field, as in the register's own entries (a literal "not stated" would break date filters and charts). */
export function mapRegisterField(f: string, v: unknown, NS: Set<string>, NC: Set<string>): unknown {
  const missing = v == null || (typeof v === 'string' && (!v.trim() || NOT_STATED.includes(v.trim().toLowerCase()) || v.trim().toLowerCase() === 'not_stated'));
  if (missing) return NS.has(f) ? 'not_stated' : NC.has(f) ? 'not_coded' : null;
  return v;
}

/** Short forms the research uses for register codes (constants.ts ENUMS). */
export const REGISTER_CODE_ALIASES: Record<string, Record<string, string>> = {
  public_body_type: { agency: 'agency_or_regulator', regulator: 'agency_or_regulator', ministry: 'ministry_or_department', department: 'ministry_or_department' },
};

async function writeRegister(c: Ctx, x: ResearchLine, d: Decision, extraIssues: string[]) {
  const { stableId, norm } = await import('../algorithms/merge.js');
  const { SPEC_FIELDS, ENUMS, kindOf } = await import('../algorithms/constants.js');
  const { insertSystems } = await import('../algorithms/store.js');
  const entry = cleanUrl(x.entry_url)!;
  const host = new URL(entry).hostname.replace(/^www\./, '');
  // The register source: the one named, else the one whose address shares the host; a new official register is registered.
  let sourceId = str(x.source_id);
  if (!sourceId || !(await c.db.query(`SELECT 1 FROM algo_sources WHERE id = $1`, [sourceId])).rows.length) {
    const known = (await c.db.query<{ id: string }>(`SELECT id FROM algo_sources WHERE url ILIKE $1 OR data_url ILIKE $1 ORDER BY position, id LIMIT 1`, [`%${host}%`])).rows[0]?.id;
    if (known && !sourceId) sourceId = known;
    else {
      sourceId = sourceId ?? `research-${host.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`.slice(0, 80);
      await c.db.query(`INSERT INTO algo_sources (id, name, owner, jurisdiction, level, kind, url, collector, notes, refresh_mode) VALUES ($1,$2,$3,$4,$5,'official_register',$6,'research 2026-12',$7,'none') ON CONFLICT (id) DO NOTHING`,
        [sourceId, str(x.register_name) ?? host, str(x.register_owner), str(x.jurisdiction), str(x.level), str(x.register_url) ?? `https://${host}/`, 'Registered by the Phase 3 research import (7 Dec 2026); monthly collection not set up.']);
    }
  }
  const snap = (await c.db.query<{ id: string }>(`SELECT id FROM algo_snapshots ORDER BY imported_at DESC, id DESC LIMIT 1`)).rows[0]?.id
    ?? (await c.db.query<{ id: string }>(`INSERT INTO algo_snapshots (id, kind, data_as_of, manifest, created_by) VALUES ('research-2026-12','baseline',now(),'{"research":"Phase 3, 7 Dec 2026"}'::jsonb,$1) ON CONFLICT (id) DO UPDATE SET id = EXCLUDED.id RETURNING id`, [IMPORT_ACTOR])).rows[0]!.id;
  const recordId = str(x.source_record_id) ?? `${norm(str(x.public_body))}|${norm(str(x.name_original))}`;
  const id = stableId(sourceId, recordId);
  if ((await c.db.query(`SELECT 1 FROM algo_systems WHERE id = $1`, [id])).rows.length) return { outcome: 'existing' as const, id, reason: null };
  const NS = new Set(['status', 'developer_type', 'impact_assessment', 'personal_data', 'technology', 'automation_level']);
  const NC = new Set(['policy_area', 'policy_area_basis', 'function', 'function_basis', 'technology_basis', 'automation_basis']);
  const row: Record<string, unknown> = { id, kind: kindOf(sourceId) };
  for (const f of SPEC_FIELDS) row[f] = mapRegisterField(f, x[f], NS, NC);
  // Coded fields take only the register's codes: a known short form is mapped ("agency" → agency_or_regulator); any other
  // value is never stored as a code — the field is left uncoded and the entry held for a person (deep research round 2).
  for (const [f, codes] of Object.entries(ENUMS)) {
    if (!(SPEC_FIELDS as readonly string[]).includes(f) || row[f] == null) continue;
    const v = REGISTER_CODE_ALIASES[f]?.[String(row[f])] ?? String(row[f]);
    if (v in codes) { row[f] = v; continue; }
    extraIssues = [...extraIssues, `${f} "${row[f]}" is not a register code: left uncoded for a person`];
    row[f] = NS.has(f) ? 'not_stated' : NC.has(f) ? 'not_coded' : null;
  }
  // An English name the source does not give is aipolicy's translation: never stored as the source's English name (name_en =
  // "English name (if the source gives one)"); it goes to the notes, marked "translation: aipolicy" (Extra research rules).
  const tr = (x.translation && typeof x.translation === 'object' ? x.translation : null) as Record<string, unknown> | null;
  const trNote: string[] = [];
  if (tr && /aipolicy/i.test(String(tr.marked ?? tr.note ?? ''))) {
    if (str(tr.name_en) && (!str(x.name_en) || str(x.name_en) === str(tr.name_en))) { row.name_en = null; trNote.push(`English name (translation: aipolicy): ${str(tr.name_en)}`); }
    if (str(tr.description_en)) trNote.push(`Description opening in English (translation: aipolicy): ${str(tr.description_en)}`);
  }
  Object.assign(row, { source_id: sourceId, source_record_id: recordId, entry_url: entry, level: str(x.level) ?? 'other_public',
    retrieved_at: `${cleanDate(x.retrieved_at ?? x.date_retrieved ?? x.sources?.[0]?.retrieved) ?? new Date().toISOString().slice(0, 10)}T00:00:00Z`,
    notes: [str(x.notes), ...trNote, `Phase 3 research ${path.basename(c.file)} line ${c.n}`].filter(Boolean).join(' · ') });
  const inserted = await insertSystems(c.db, [row as any], snap);
  if (!inserted.length) return { outcome: 'existing' as const, id, reason: null };
  const reasons = [...d.holdReasons, ...extraIssues];
  if (reasons.length) {
    await c.db.query(`UPDATE algo_systems SET hidden_at = now(), hidden_reason = $2 WHERE id = $1`, [id, `Held for the owner's review (Phase 3 research, decision P): ${reasons.join('; ')}`.slice(0, 2000)]);
    return { outcome: 'held' as const, id, reason: reasons.join('; ') };
  }
  return { outcome: 'published' as const, id, reason: null };
}

async function writeLaw(c: Ctx, x: ResearchLine, d: Decision, extraIssues: string[]) {
  const { EDITABLE, applyProposal } = await import('../intel/records.js');
  const { KINDS, SUBTYPES } = await import('../intel/taxonomy.js');
  const { ensureLawReviews } = await import('../intel/review.js');
  const prior = (await c.db.query<{ id: string; target_id: string | null; status: string; review_reasons: string[] | null }>(`SELECT id::text AS id, target_id::text AS target_id, status, review_reasons FROM intel_proposals WHERE extras->'research'->>'key' = $1 LIMIT 1`, [c.key])).rows[0];
  // --recheck: a proposal this importer wrote that is still pending ONLY because publishing it failed ("not published: …",
  // e.g. a status the kind does not take, since mapped) is re-mapped from its line and published; anything else stays.
  const retry = !!prior && c.recheck && !prior.target_id && prior.status === 'pending' && (prior.review_reasons ?? []).some((r) => r.startsWith('not published:'));
  if (prior && !retry) return { outcome: 'existing' as const, id: prior.target_id ?? `proposal:${prior.id}`, reason: null };
  const fields: Record<string, unknown> = {};
  for (const f of EDITABLE) if (x[f] != null && f !== 'institution_id' && f !== 'country') fields[f] = x[f];
  if (!fields.official_url) fields.official_url = primaryUrl(x);
  fields.analysis_origin = 'editor';   // written by the research helpers from the sources, not by the platform's AI
  const reasons = [...d.holdReasons, ...extraIssues];
  const kind = String(fields.kind ?? '');
  if (!(KINDS as readonly string[]).includes(kind)) reasons.push(`kind "${kind}" is not one of ${KINDS.join(', ')}`);
  else if (!fields.subtype || !(String(fields.subtype) in (SUBTYPES as any)[kind])) reasons.push(`subtype "${fields.subtype ?? ''}" is not a subtype of ${kind}`);
  const evidence = [
    ...Object.entries(x.quotes ?? {}).filter(([, q]) => str(q)).map(([field, quote]) => {
      const s = (x.sources ?? []).find((y) => (y.quote ?? '').includes(String(quote).slice(0, 60))) ?? x.sources?.[0];
      return { field, quote, url: s?.url, source_title: str(s?.title), publisher: str(s?.publisher), published_on: s?.date && s.date.length === 10 ? s.date : null };
    }),
    ...(x.sources ?? []).filter((s) => s.quote && !Object.values(x.quotes ?? {}).includes(s.quote)).map((s) => ({ field: 'record', quote: s.quote, url: s.url, source_title: str(s.title), publisher: str(s.publisher), published_on: null })),
  ].filter((e) => e.url);
  if (retry) {
    if (reasons.length) return { outcome: 'held' as const, id: `proposal:${prior!.id}`, reason: reasons.join('; ') };
    await c.db.query(`UPDATE intel_proposals SET fields = $2::jsonb, kind = $3, review_reasons = array(SELECT r FROM unnest(review_reasons) r WHERE r NOT LIKE 'not published:%') WHERE id = $1::uuid`,
      [prior!.id, JSON.stringify(fields), kind || 'legal']);
  }
  const p = retry ? prior!.id : (await c.db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, extras, evidence, checks, confidence, impact, review_reasons, status, origin)
    VALUES ('record','create',$1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7::jsonb,$8,'normal',$9,'pending','import:research-2026-12') RETURNING id::text AS id`,
    [str(x.country)?.toUpperCase() === 'INT' ? null : str(x.country)?.toUpperCase() ?? null, kind || 'legal', String(x.title).slice(0, 500), JSON.stringify(fields),
      JSON.stringify({ research: { key: c.key, dataset: 'law-standards', file: path.basename(c.file), line: c.n, id: x.id ?? null, block: x.block ?? null, held_reason: x.held_reason ?? null, date_notes: x.date_notes ?? null, notes: str(x.notes) } }),
      JSON.stringify(evidence), JSON.stringify({ independent_check: d.status ?? 'not_recorded', notes: x.check?.notes ?? null, checked_on: c.checkedOn }),
      d.status === 'passed' ? 'high' : 'medium', reasons.length ? reasons.map((r) => r.slice(0, 500)) : ['Phase 3 research (decision P)']])).rows[0]!.id;
  if (reasons.length) return { outcome: 'held' as const, id: `proposal:${p}`, reason: reasons.join('; ') };
  try {
    const id = await applyProposal(c.db, p, { actor: LAW_ACTOR, publish: true, note: `Published under decision P after the independent check (Phase 3 research ${path.basename(c.file)}, line ${c.n}): not yet reviewed by a person.` });
    await c.db.query(`UPDATE intel_records SET last_verified_at = $2::date WHERE id = $1`, [id, c.checkedOn]);
    await ensureLawReviews(c.db);
    return { outcome: 'published' as const, id: String(id), reason: null };
  } catch (e) {
    await c.db.query(`UPDATE intel_proposals SET review_reasons = review_reasons || $2::text[] WHERE id = $1::uuid`, [p, [`not published: ${(e as Error).message.slice(0, 300)}`]]);
    return { outcome: 'held' as const, id: `proposal:${p}`, reason: `not published: ${(e as Error).message}` };
  }
}

async function writeGovernance(c: Ctx, x: ResearchLine, d: Decision, extraIssues: string[]) {
  const { confirmObservationByOwnerDecision } = await import('../modules/datasets/governance-implementation/store.js');
  const ind = (await c.db.query<any>(`SELECT id, value_type, status FROM gov_indicators WHERE id = $1`, [x.indicator_id])).rows[0];
  if (!ind) return { outcome: 'invalid' as const, id: null, reason: `indicator "${x.indicator_id}" does not exist` };
  const prior = (await c.db.query<{ id: number }>(`SELECT id FROM gov_observations WHERE coding_note LIKE $1 LIMIT 1`, [`%[${c.key}]%`])).rows[0];
  if (prior) return { outcome: 'existing' as const, id: `gov:${prior.id}`, reason: null };
  const status = String(x.value_status);
  const quote = str(x.evidence_quote) ?? str(Object.values(x.quotes ?? {})[0]) ?? str(x.sources?.[0]?.quote);
  const r = (await c.db.query<{ id: number }>(`INSERT INTO gov_observations (indicator_id, indicator_version, jurisdiction, period, as_of, value_status, value_code, value_number, value_currency, value_date, value_text,
      source_url, source_title, source_publisher, evidence_quote, coding_note, search_note, searched_on, review_state, origin, created_by)
    SELECT i.id, i.version, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'proposed', 'derived:research_import', $18 FROM gov_indicators i WHERE i.id = $1 RETURNING id`,
    [ind.id, x.jurisdiction, x.period, cleanDate(x.as_of)?.length === 10 ? x.as_of : null, status, str(x.value_code), x.value_number ?? null, str(x.value_currency), cleanDate(x.value_date), str(x.value_text),
      primaryUrl(x), str(x.source_title) ?? str(x.sources?.[0]?.title), str(x.source_publisher) ?? str(x.sources?.[0]?.publisher), quote,
      `${str(x.coding_note) ?? ''} [${c.key}]`.trim(), str(x.search_note), cleanDate(x.searched_on), IMPORT_ACTOR])).rows[0]!.id;
  const reasons = [...d.holdReasons, ...extraIssues];
  if (ind.status !== 'approved') reasons.push(`indicator ${ind.id} is not approved`);
  const hold = async (reason: string) => {
    await addHold(c.db, { subject_type: 'gov_observations', subject_id: String(r), dataset: 'governance-implementation', title: `${ind.id} · ${x.jurisdiction} · ${x.period}`, check_name: CHECK_NAME,
      checked_on: c.checkedOn, verdict: d.status ?? 'not_recorded', reason: reason.slice(0, 2000), checked_urls: (x.sources ?? []).map((s) => s.url), evidence: str(x.check?.notes), report: path.basename(c.file) });
    return { outcome: 'held' as const, id: `gov:${r}`, reason };
  };
  if (reasons.length) return hold(reasons.join('; '));
  try {
    await confirmObservationByOwnerDecision(c.db, r, { name: DECISION.publisher, reference: DECISION.reference, note: `Phase 3 research ${path.basename(c.file)}, line ${c.n}: confirmed under decision P, not yet reviewed by a person.` });
    return { outcome: 'published' as const, id: `gov:${r}`, reason: null };
  } catch (e) { return hold(`not published: ${(e as Error).message}`); }
}

/** Research delivery statuses → sd_delivery statuses ("done, date not established" is "done" with the basis not_established). */
const SD_STATUS: Record<string, string> = { done: 'done', done_date_not_established: 'done', done_after_deadline: 'done_after_deadline', partly: 'partly', as_reported_by_commission: 'as_reported_by_commission',
  no_official_notice_found: 'no_official_notice_found', not_yet_due: 'not_yet_due', not_assessed: 'not_assessed', not_yet_checked: 'not_assessed' };
export const SD_PERSON_RULE = 'a delivery status of a duty on the state is decided by a person (owner decision of 1 Dec 2026: every change after the first release is a person\'s); waiting in Admin → Duties on the state → candidates';

/** rules-in-practice, part state-duties: the proposed status of a coded duty → a candidate version of its delivery record. */
async function writeStateDuty(c: Ctx, x: ResearchLine, d: Decision, dryRun = false) {
  const { setDelivery } = await import('../modules/datasets/state-duties/delivery.js');
  const { EVIDENCE_KINDS, EVIDENCED_STATUSES } = await import('../modules/datasets/state-duties/codebook.js');
  const dutyId = plainDutyId(x)!;
  const tag = `[${c.key}]`;
  const prior = (await c.db.query<{ id: string }>(`SELECT 'sd:' || delivery_id || ':v' || id AS id FROM sd_delivery_versions WHERE change_reason LIKE $1 UNION ALL SELECT 'sd:' || id FROM sd_delivery WHERE review_note LIKE $1 LIMIT 1`, [`%${tag}%`])).rows[0];
  if (prior) return { outcome: 'existing' as const, id: prior.id, reason: null };
  const units = (await c.db.query<{ unit_code: string }>(`SELECT unit_code FROM sd_units WHERE duty_id = $1 ORDER BY (unit_code = 'self') DESC, unit_code`, [dutyId])).rows;
  if (!units.length) return { outcome: 'invalid' as const, id: null, reason: `no coded duty ${dutyId} (or it has no unit)` };
  const unit = str(x.unit_code) ?? (units[0]!.unit_code === 'self' || units.length === 1 ? units[0]!.unit_code : null);
  if (!unit || !units.some((u) => u.unit_code === unit)) return { outcome: 'unsupported' as const, id: null, reason: `duty ${dutyId} has ${units.length} units and the line names none of them` };
  const status = SD_STATUS[String(x.delivery_status ?? '').trim().toLowerCase()];
  if (!status) return { outcome: 'invalid' as const, id: null, reason: `delivery_status "${String(x.delivery_status).slice(0, 40)}" is not a status of the codebook` };
  const cur = (await c.db.query<any>(`SELECT id::text AS id, status, state FROM sd_delivery WHERE duty_id = $1 AND unit_code = $2 AND period = 'once'`, [dutyId, unit])).rows[0];
  if (cur && cur.state === 'published' && cur.status === status && String(x.delivery_status) !== 'done_date_not_established')
    return { outcome: 'existing' as const, id: `sd:${cur.id}`, reason: `the published record already says "${status}"; re-confirmed as of ${str(x.status_as_of) ?? 'the check'}, nothing to change` };
  if (cur && cur.state !== 'published') return { outcome: 'unsupported' as const, id: `sd:${cur.id}`, reason: `the delivery record is ${cur.state} and waits for a person; the line is kept as a lead for that review` };
  const evidenced = (EVIDENCED_STATUSES as readonly string[]).includes(status);
  const kind = str(x.evidence_kind);
  if (evidenced && !(EVIDENCE_KINDS as readonly string[]).includes(kind ?? '')) return { outcome: 'invalid' as const, id: null, reason: `evidence_kind "${kind}" is not an official source kind (${EVIDENCE_KINDS.join(', ')})` };
  const reasons = [SD_PERSON_RULE, ...d.holdReasons];
  if (dryRun) return { outcome: 'held' as const, id: cur ? `sd:${cur.id}` : null, reason: reasons.join('; ') };
  const notStated = (v: unknown) => { const s = str(v); return s && !NOT_STATED.includes(s.toLowerCase()) ? s : null; };
  const retrieved = x.sources?.find((s) => s.retrieved)?.retrieved ?? c.checkedOn;
  const note = `Phase 3 research ${path.basename(c.file)}, line ${c.n} ${tag}; independent check: ${d.status ?? 'not recorded'}. ${notStated(x.notes) ?? ''}`.trim();
  const r = await setDelivery(c.db, {
    duty_id: dutyId, unit_code: unit, status: status as any,
    delivered_on: x.delivery_status === 'done_date_not_established' ? null : cleanDate(x.delivered_on),
    delivered_on_basis: x.delivery_status === 'done_date_not_established' ? 'not_established' : cleanDate(x.delivered_on) ? 'stated_in_document' : null,
    delivered_on_note: notStated(x.delivered_on_basis), part_note: status === 'partly' ? (notStated(x.part_note) ?? notStated(x.notes) ?? notStated(x.what)) : null,
    evidence: evidenced ? { evidence_url: cleanUrl(x.evidence_url) ?? primaryUrl(x)!, evidence_title: notStated(x.evidence_title), evidence_publisher: notStated(x.evidence_publisher), evidence_kind: kind as any,
      evidence_quote: String(notStated(x.evidence_quote) ?? str(Object.values(x.quotes ?? {})[0]) ?? '').slice(0, 1500), evidence_date: cleanDate(x.evidence_date), evidence_retrieved_at: retrieved } : null,
    as_of: cleanDate(x.status_as_of)?.length === 10 ? cleanDate(x.status_as_of) : null, origin: 'ai_research', note: cur ? null : note,
  }, { kind: 'system', name: IMPORT_ACTOR }, { kind: 'status_change', reason: note.slice(0, 2000) });
  return { outcome: 'held' as const, id: r.version_id ? `sd:${r.delivery_id}:v${r.version_id}` : `sd:${r.delivery_id}`, reason: reasons.join('; ') };
}

/**
 * --recheck: a record this importer created and still holds (a candidate with an open hold of this check) is re-mapped from
 * its research line after a mapping fix: the corrected fields and sources are written as a system correction (named in the
 * record's trail; never a person's edit), and when decision P now allows it, it is published and its hold closed with a dated
 * note. Dry run: reports what would happen. Anything a person touched (another state, or no open hold) is left alone (null).
 */
async function recheckHeld(db: Db, t: Target, x: ResearchLine, d: Decision, id: string, file: string, n: number, dryRun = false) {
  const rec = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1`, [id])).rows[0];
  const holds = (await db.query<{ id: number; checked_on: string }>(`SELECT id, checked_on::text AS checked_on FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1 AND state = 'held' AND check_name = $2`, [id, CHECK_NAME])).rows;
  if (!rec || rec.state !== 'candidate' || !holds.length) return null;
  const m = mapScaffold(t.def!, asMechanism(t, x));
  const reasons = [...d.holdReasons, ...m.issues.map((i) => `clean step: ${i}`), ...outcomeIssues(t, x)];
  if (dryRun) return { outcome: reasons.length ? 'held' as const : 'published' as const, reason: reasons.join('; ') || null };
  const { applyCheckCorrections } = await import('../modules/observatory/store.js');
  const { decideHold } = await import('../modules/publishing/holds.js');
  await applyCheckCorrections(db, t.def!, id, { fields: m.fields, sources: m.sources }, SYSTEM.name, `Research import re-mapped from ${path.basename(file)} line ${n} after an importer mapping fix (source types, "not stated" values, sanction and appeal codes).`);
  if (reasons.length) return { outcome: 'held' as const, reason: reasons.join('; ') };
  try {
    const outcome = isRemedyOutcome(t, x);
    await publishByOwnerDecision(db, t.def!, id, { ...DECISION, checkedOn: String(holds[0]!.checked_on).slice(0, 10), note: outcome
      ? `Published under decision P after the independent check (${path.basename(file)}, line ${n}); held earlier only because the record had no outcome fields. Owner decision 6 of 8 Dec 2026 added them (migration 391); the outcome is recorded with its official source and a quotation.`
      : `Published under decision P after the independent check (${path.basename(file)}, line ${n}); held earlier only by an importer mapping fault since corrected.` });
    for (const h of holds) await decideHold(db, h.id, 'published', { name: SYSTEM.name, staffId: null }, outcome ? 'outcome fields added (owner decision 6 of 8 Dec 2026, migration 391); published under decision P, not yet reviewed by a person' : 'importer mapping corrected; published under decision P, not yet reviewed by a person');
    return { outcome: 'published' as const, reason: null };
  } catch (e) {
    if (!(e instanceof ObservatoryError)) throw e;
    return { outcome: 'held' as const, reason: `not published: ${e.code}: ${((e.extra as any)?.open ?? []).join(' | ') || e.message}` };
  }
}

/**
 * A line that re-checks a record already in the dataset (recheck_of: its id). Only a CANDIDATE nobody has decided on is
 * touched: the re-checked fields and sources are written as a system correction (named in the record's trail), then it is
 * published under the decision (the "not yet reviewed by a person" label) or held with the reasons (a line marked hold, a
 * re-check decision other than publish). A published record, one in review or archived, or one already held by this check
 * is left alone ("existing", so a re-run changes nothing). Null when recheck_of names no record of this dataset (the line
 * then goes the normal way, held as a possible duplicate).
 */
async function recheckExisting(c: Ctx, t: Target, x: ResearchLine, d: Decision, target: string, dryRun: boolean): Promise<{ outcome: LineResult['outcome']; id: string; reason: string | null } | null> {
  const rec = (await c.db.query<{ id: string; state: string }>(`SELECT id, state FROM obs_records WHERE id = $1 AND dataset = $2`, [target, t.dataset])).rows[0];
  if (!rec) return null;
  if (rec.state !== 'candidate') return { outcome: 'existing', id: rec.id, reason: rec.state === 'published' ? null : `the record is ${rec.state}: left to the person handling it` };
  const open = (await c.db.query(`SELECT 1 FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1 AND state = 'held' AND check_name = $2`, [rec.id, CHECK_NAME])).rows.length;
  if (open) return { outcome: 'existing', id: rec.id, reason: 'already held by this check' };
  const def = t.def!;
  const m = mapScaffold(def, x);
  const decision = str(x.recheck_decision);
  const reasons = [...d.holdReasons, ...m.issues.map((i) => `clean step: ${i}`), ...(decision && decision.toLowerCase() !== 'publish' ? [`re-check decision: ${decision}`] : [])];
  if (dryRun) return { outcome: reasons.length ? 'held' : 'published', id: rec.id, reason: reasons.join('; ') || null };
  const { applyCheckCorrections } = await import('../modules/observatory/store.js');
  await applyCheckCorrections(c.db, def, rec.id, { fields: m.fields, sources: m.sources, claims: m.claims }, SYSTEM.name, `Re-checked against its sources by the research of ${path.basename(c.file)} (line ${c.n}); the re-checked fields and sources replace the collector's.`);
  await writeProxyProvenance(c, def, rec.id, x);
  const hold = async (reason: string) => {
    await addHold(c.db, { subject_type: 'obs_records', subject_id: rec.id, dataset: t.dataset, title: String(m.fields.title ?? x.title ?? rec.id), check_name: CHECK_NAME, checked_on: c.checkedOn,
      verdict: d.status ?? 'not_recorded', reason: reason.slice(0, 2000), checked_urls: m.sources.map((s) => s.url), evidence: str(x.check?.notes), report: path.basename(c.file) });
    return { outcome: 'held' as const, id: rec.id, reason };
  };
  if (reasons.length) return hold(reasons.join('; '));
  try {
    await publishByOwnerDecision(c.db, def, rec.id, { ...decisionOf(c.decision), checkedOn: c.checkedOn, note: `Published under decision ${c.decision ?? 'P'} after the independent re-check (${path.basename(c.file)}, line ${c.n}).` });
    return { outcome: 'published', id: rec.id, reason: null };
  } catch (e) {
    // the monthly run-stamp gate (migration 358, fail closed) is never passed by an import: a collector's candidate without a
    // run stamp waits, corrected, for the owner's approval of a monthly update
    if (e instanceof ObservatoryError && e.code === 'run_stamp_missing')
      return hold('not published: the monthly run-stamp gate (migration 358) refuses it, a collector\'s candidate without a run stamp; re-checked and corrected here, it waits for the owner\'s approval of a monthly update (or an owner decision letting decision Q pass the gate)');
    const why = e instanceof ObservatoryError ? `${e.code}: ${((e.extra as any)?.open ?? []).join(' | ') || e.message}` : (e as Error).message;
    return hold(`not published: ${why}`);
  }
}

// ------------------------------------------------------------------ one file
export async function importResearchFile(db: Db, dataset: ResearchDataset, file: string, o: { dryRun?: boolean; recheck?: boolean; completeBackTo?: string | null; decision?: DecisionCode; log?: (s: string) => void } = {}): Promise<FileOutcome> {
  if (!RESEARCH_DATASETS.includes(dataset)) throw new Error(`unknown research dataset "${dataset}" (${RESEARCH_DATASETS.join(', ')})`);
  const log = o.log ?? (() => {});
  const gate = readGate(file), verdicts = readVerdicts(file);
  const out: FileOutcome = { dataset, file: path.basename(file), gate, dry_run: !!o.dryRun, lines: 0, counts: { published: 0, held: 0, dropped: 0, duplicate: 0, existing: 0, invalid: 0, unsupported: 0 },
    per_target: {}, results: [], complete_back_to: null, report: null };
  const indexes = new Map<string, DupIndex>();
  const outcomes = dataset === 'remedy' ? readOutcomeSidecar(file) : new Map<string, Record<string, unknown>>();
  const text = fs.readFileSync(file, 'utf8').split('\n');
  let earliest: string | null = null;
  for (let i = 0; i < text.length; i++) {
    if (!text[i]!.trim()) continue;
    out.lines++;
    const n = i + 1;
    const push = (r: Omit<LineResult, 'line'>) => {
      out.results.push({ line: n, ...r });
      out.counts[r.outcome]++;
      (out.per_target[r.target] ??= {})[r.outcome] = ((out.per_target[r.target]![r.outcome] ?? 0) + 1);
    };
    let raw: ResearchLine;
    try { raw = JSON.parse(text[i]!); if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('not a JSON object'); raw = withOutcome(raw, outcomes); }
    catch (e) { push({ id: null, research_id: null, target: dataset, outcome: 'invalid', reason: `line is not JSON: ${(e as Error).message.slice(0, 200)}` }); continue; }
    const b = blockStart(raw.block); if (b && (!earliest || b < earliest)) earliest = b;
    const rid = str(raw.id) ?? str(raw.research_id);   // some research files name the id research_id (Rules in Practice)
    const t = targetOf(dataset, raw);
    if (t.kind === 'unsupported') { push({ id: null, research_id: rid, target: t.dataset, outcome: 'unsupported', reason: t.why ?? 'not supported' }); continue; }
    const cl = cleanLine(aliased(t, raw), requiredOf(t));
    const x = cl.line;
    if (cl.errors.length) { push({ id: null, research_id: rid, target: t.dataset, outcome: 'invalid', reason: cl.errors.join('; ') }); continue; }
    const d = decide(x, { gate, verdict: rid ? verdicts.get(rid) as any : undefined, issues: cl.issues });
    if (d.drop) { push({ id: null, research_id: rid, target: t.dataset, outcome: 'dropped', reason: d.drop }); continue; }
    let key = `research:${dataset}:${rid ?? `${path.basename(file)}:${n}`}`;
    // Two research files may reuse one id (deep research round 2: the Safety & Risk and the AI & Society files both
    // number r2s-001..): a key imported from ANOTHER file is not this line. Such a line gets a file-qualified key, so it
    // is imported once (and found again on a re-run) instead of being counted as "existing" and silently skipped.
    if (rid && t.kind === 'scaffold' && await keyFromOtherFile(db, key, path.basename(file))) key = `research:${dataset}:${path.basename(file)}:${rid}`;
    if (!indexes.has(t.dataset)) indexes.set(t.dataset, await existingIndex(db, t));
    const idx = indexes.get(t.dataset)!;
    // A line imported before is "existing" (idempotent), not a duplicate: look its key up first.
    const already = t.kind === 'scaffold' ? (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE key = $1`, [key])).rows[0]?.id
      : t.kind === 'incident' ? (await db.query<{ id: string }>(`SELECT id FROM im_cases WHERE key = $1`, [incidentSlug(raw.id, file, n)])).rows[0]?.id
      : t.kind === 'state-duty' ? (await db.query<{ id: string }>(`SELECT 'sd:' || delivery_id || ':v' || id AS id FROM sd_delivery_versions WHERE change_reason LIKE $1 UNION ALL SELECT 'sd:' || id FROM sd_delivery WHERE review_note LIKE $1 LIMIT 1`, [`%[${key}]%`])).rows[0]?.id
      : t.kind === 'law' ? (await db.query<{ id: string }>(`SELECT coalesce(target_id::text, 'proposal:' || id::text) AS id FROM intel_proposals WHERE extras->'research'->>'key' = $1 LIMIT 1`, [key])).rows[0]?.id : null;
    if (already && o.recheck && t.kind === 'scaffold') {
      const r = await recheckHeld(db, t, x, d, already, file, n, !!o.dryRun);
      if (r) { push({ id: already, research_id: rid, target: t.dataset, outcome: r.outcome, reason: r.reason }); log(`${t.dataset} ${already} ${r.outcome} (recheck)`); continue; }
    }
    // a law line with --recheck goes on to writeLaw, which re-publishes only a proposal held by a publishing failure
    if (already && !(o.recheck && !o.dryRun && t.kind === 'law')) { push({ id: already, research_id: rid, target: t.dataset, outcome: 'existing', reason: null }); continue; }
    if (already) {
      const checkedOnL = cleanDate(x.check?.date) ?? new Date().toISOString().slice(0, 10);
      const r: any = await writeLaw({ db, file, n, key, checkedOn: checkedOnL.length === 10 ? checkedOnL : new Date().toISOString().slice(0, 10), recheck: true }, x, d, outcomeIssues(t, x));
      push({ id: r.id ?? null, research_id: rid, target: t.dataset, outcome: r.outcome, reason: r.reason ?? null });
      continue;
    }
    // A re-check of a record already in the dataset (recheck_of names it, e.g. a collector's candidate): that record is
    // corrected and published or held, never created a second time (deep research, thin sections, 8 Dec 2026)
    if (t.kind === 'scaffold' && str(x.recheck_of)) {
      const checkedOnR = cleanDate(x.check?.date) ?? new Date().toISOString().slice(0, 10);
      const r = await recheckExisting({ db, file, n, key, checkedOn: checkedOnR.length === 10 ? checkedOnR : new Date().toISOString().slice(0, 10), decision: o.decision }, t, x, d, str(x.recheck_of)!, !!o.dryRun);
      if (r) { push({ id: r.id, research_id: rid, target: t.dataset, outcome: r.outcome, reason: r.reason }); log(`${t.dataset} ${r.id} ${r.outcome} (re-check)`); continue; }
    }
    const dup = findDuplicate(idx, x, t);
    if (dup) { push({ id: dup, research_id: rid, target: t.dataset, outcome: 'duplicate', reason: `the same record is already there: ${dup}` }); continue; }
    remember(idx, x, t, rid ?? key);
    const extra = outcomeIssues(t, x);
    if (t.kind === 'state-duty') {
      // never published here; the dry run reads the database (unit, current status) but writes nothing
      const checkedOnSd = cleanDate(x.check?.date) ?? new Date().toISOString().slice(0, 10);
      try {
        const r = await writeStateDuty({ db, file, n, key, checkedOn: checkedOnSd.length === 10 ? checkedOnSd : new Date().toISOString().slice(0, 10) }, x, d, !!o.dryRun);
        push({ id: r.id ?? null, research_id: rid, target: t.dataset, outcome: r.outcome, reason: r.reason ?? null });
        log(`${t.dataset} ${r.id} ${r.outcome}`);
      } catch (e) { push({ id: null, research_id: rid, target: t.dataset, outcome: 'invalid', reason: (e as Error).message.slice(0, 500) }); }
      continue;
    }
    if (o.dryRun) { const r = [...d.holdReasons, ...extra, ...(t.kind === 'scaffold' ? mapScaffold(t.def!, asMechanism(t, x)).issues.map((i) => `clean step: ${i}`) : [])]; push({ id: null, research_id: rid, target: t.dataset, outcome: r.length ? 'held' : 'published', reason: r.join('; ') || null }); continue; }
    const checkedOn = cleanDate(x.check?.date) ?? cleanDate(x.date_retrieved) ?? x.sources?.find((s) => s.retrieved)?.retrieved ?? new Date().toISOString().slice(0, 10);
    const c: Ctx = { db, file, n, key, checkedOn: checkedOn.length === 10 ? checkedOn : new Date().toISOString().slice(0, 10), recheck: !!o.recheck, decision: o.decision };
    try {
      const r: any = t.kind === 'scaffold' ? await writeScaffold(c, t, asMechanism(t, x), d, extra) : t.kind === 'incident' ? await writeIncident(c, x, d, []) : t.kind === 'register' ? await writeRegister(c, x, d, [])
        : t.kind === 'law' ? await writeLaw(c, x, d, extra) : await writeGovernance(c, x, d, []);
      push({ id: r.id ?? null, research_id: rid, target: t.dataset, outcome: r.outcome, reason: r.reason ?? null });
      log(`${t.dataset} ${r.id} ${r.outcome}`);
    } catch (e) { push({ id: null, research_id: rid, target: t.dataset, outcome: 'invalid', reason: refusalReason(e) }); }
  }
  // "none": the newest block is still open, so the dataset is not complete back to any date yet (nothing is recorded)
  out.complete_back_to = o.completeBackTo === 'none' ? null : o.completeBackTo ?? earliest;
  return out;
}

// ------------------------------------------------------------------ afterwards: coverage, search, verification, dedup, snapshot, complete-back-to
export const COMPLETE_BACK_TO_KEY = 'research.complete_back_to';
/** Stores "complete back to <date>" per database (the earlier of the stored and the new date wins: research goes backwards). */
export async function recordCompleteBackTo(db: Db, dataset: ResearchDataset, date: string, by: string) {
  const cur = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = $1`, [COMPLETE_BACK_TO_KEY])).rows[0]?.value ?? {};
  const value = typeof cur === 'string' ? JSON.parse(cur) : cur;
  const prev = value[dataset]?.date as string | undefined;
  value[dataset] = { date: prev && prev < date ? prev : date, updated_on: new Date().toISOString().slice(0, 10), note: 'research complete back to this date; older years are the next round (Phase 3, Honest charts)' };
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, $3, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [COMPLETE_BACK_TO_KEY, JSON.stringify(value), by]);
  return value[dataset];
}

export async function afterImport(db: Db, out: FileOutcome, o: { snapshotCounts?: { registryPublicMin: number; registryCellMin: number } } = {}) {
  const targets = Object.keys(out.per_target).filter((t) => (out.per_target[t]!.published ?? 0) + (out.per_target[t]!.held ?? 0) > 0);
  const after: Record<string, unknown> = {};
  const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
  if (targets.length) {
    await step('verification', async () => { const { runVerificationSync } = await import('./verification-sync.js'); const r: any = await runVerificationSync(db, 'research-import'); return { ok: true, ...(r?.reconciliation ? { checks: r.reconciliation.length } : {}) }; });
    await step('search', async () => { const { runSearchSync } = await import('./search-sync.js'); const r: any = await runSearchSync(db, 'research-import'); return { ok: true, documents: r?.documents ?? r?.total ?? null }; });
    await step('dedup', async () => { const { runDedupJob } = await import('./dedup.js'); const r = await runDedupJob(db, 'research-import', targets); return r.datasets.map((x) => ({ dataset: x.dataset, proposed: x.proposed, open: x.open })); });
    await step('coverage', async () => { const { runCoverage } = await import('./coverage.js'); await runCoverage(db, 'research-import'); return { ok: true }; });
    await step('snapshot', async () => {
      const { snapshotAll } = await import('./dataset-snapshots.js');
      const ids = (await db.query<{ id: string }>(`SELECT id FROM ds_datasets WHERE id = ANY($1::text[])`, [targets])).rows.map((r) => r.id);
      return ids.length ? (await snapshotAll(db, o.snapshotCounts ?? { registryPublicMin: 50, registryCellMin: 10 }, ids, 'research-import')).map((s) => ({ dataset: s.dataset, version: s.version, created: s.created })) : [];
    });
  }
  if (out.complete_back_to) await step('complete_back_to', () => recordCompleteBackTo(db, out.dataset, out.complete_back_to!, 'research-import'));
  return after;
}

/** The report beside the research file (never replaces the research file; one per run kind). */
export function writeReport(out: FileOutcome, file: string) {
  const base = file.replace(/\.jsonl$/, '');
  const f = `${base}-import${out.dry_run ? '-dry-run' : ''}.json`;
  const dropped = out.results.filter((r) => ['dropped', 'invalid', 'unsupported', 'duplicate'].includes(r.outcome));
  fs.writeFileSync(f, JSON.stringify({ ...out, report: path.basename(f), written: new Date().toISOString(), dropped_or_not_imported: dropped.map((r) => ({ line: r.line, research_id: r.research_id, outcome: r.outcome, reason: r.reason, repeats: r.outcome === 'duplicate' ? r.id : undefined })) }, null, 1));
  return f;
}

export async function runResearchImport(db: Db, dataset: ResearchDataset, file: string, o: { dryRun?: boolean; recheck?: boolean; completeBackTo?: string | null; decision?: DecisionCode; after?: boolean; report?: boolean; log?: (s: string) => void } = {}) {
  const out = await importResearchFile(db, dataset, file, o);
  if (!o.dryRun && o.after !== false) out.after = await afterImport(db, out);
  if (o.report !== false) out.report = writeReport(out, file);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const val = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] ?? null : (args.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? null); };
  const dataset = val('--dataset') as ResearchDataset | null;
  const file = val('--file');
  const completeBackTo = val('--complete-back-to');
  if (!dataset || !RESEARCH_DATASETS.includes(dataset) || !file) {
    console.error(`usage: npm run research:import -- --dataset <${RESEARCH_DATASETS.join('|')}> --file <batch.jsonl> [--dry-run] [--complete-back-to YYYY-MM-DD|none] [--recheck] [--no-after] [--decision P|Q]`);
    process.exit(2);
  }
  if (completeBackTo && completeBackTo !== 'none' && !/^\d{4}-\d{2}-\d{2}$/.test(completeBackTo)) { console.error('--complete-back-to wants YYYY-MM-DD or none'); process.exit(2); }
  const decision = (val('--decision') ?? 'P').toUpperCase();
  if (decision !== 'P' && decision !== 'Q') { console.error('--decision wants P or Q'); process.exit(2); }
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  process.env.AI_ENABLED = '0';   // the platform's AI stays off
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const db = await openDb(url);
  await migrate(db);   // pending migrations first, always
  const r = await runResearchImport(db, dataset, path.resolve(file), { dryRun: args.includes('--dry-run'), recheck: args.includes('--recheck'), completeBackTo, after: !args.includes('--no-after'), decision: decision as DecisionCode });
  const { results, ...summary } = r;
  console.log(JSON.stringify(summary, null, 1));
  await db.close();
}
