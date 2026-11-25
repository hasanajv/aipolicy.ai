// Publication of the initial collections after the independent source check (owner decision of 24 Nov 2026;
// docs/architecture/DECISIONS.md, "Publish the initial collections after checking"; reports/PUBLICATION-2026-11-24.md).
// Run on a new server by deploy/first-data.sh through jobs/initial-collections-cli.ts (`npm run
// observatories:publish-initial`; in the server image `node dist/jobs/initial-collections-cli.js`); tested by
// test/seed-reproduces-audits.test.ts.
//
// Reads the verdict files of the check (one verdict per record: publish, publish_with_fixes, hold; for the Governance
// indicators approve, approve_with_fixes) and applies them through the platform's own functions:
//   * corrections: exactly the checker's values (observatory/store.ts applyCheckCorrections; Governance
//     updateIndicator / correctObservation), each write with its trail line, claims and record version;
//   * empty summaries: a fixed sentence template over the record's own fields (observatory/template-summary.ts), marked
//     in the record's provenance;
//   * publication: observatory/store.ts publishByOwnerDecision, Governance approveIndicatorByOwnerDecision and
//     confirmObservationByOwnerDecision — approval basis 'owner_decision', never a person's individual review;
//   * holds: pub_holds with the checker's reason, addresses, fixes and evidence (they appear in the Review list).
// Idempotent: a published record, an approved indicator, a confirmed observation and an existing hold are left alone.
// No AI, no network.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import '../modules/datasets/index.js';
import { observatory } from '../modules/observatory/registry.js';
import { applyCheckCorrections, loadRecord, publishByOwnerDecision, ObservatoryError, type OwnerDecision } from '../modules/observatory/store.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED, TEMPLATE_MARK, templateSummary } from '../modules/observatory/template-summary.js';
import type { FullRecord, ObservatoryDef, ObsSource } from '../modules/observatory/types.js';
import { approveIndicatorByOwnerDecision, confirmObservationByOwnerDecision, correctObservation, updateIndicator } from '../modules/datasets/governance-implementation/store.js';
import { addHold } from '../modules/publishing/holds.js';

export const VERDICTS_DIR = fileURLToPath(new URL('../../data/snapshot-2026-11/verification/observatories-2026-11-24/', import.meta.url));
export const CHECK_NAME = 'independent source check 2026-11-24';
export const CHECKED_ON = '2026-11-24';
const REPORTS: Record<string, string> = {
  'impact-assessments': 'reports/VERIFY-IMPACT-ASSESSMENTS-2026-11-24.md', enforcement: 'reports/VERIFY-ENFORCEMENT-ACCOUNTABILITY-2026-11-24.md',
  accountability: 'reports/VERIFY-ENFORCEMENT-ACCOUNTABILITY-2026-11-24.md', evaluations: 'reports/VERIFY-STANDARDS-EVALUATIONS-GOVERNANCE-2026-11-24.md',
  'standards-implementation': 'reports/VERIFY-STANDARDS-EVALUATIONS-GOVERNANCE-2026-11-24.md', 'governance-implementation': 'reports/VERIFY-STANDARDS-EVALUATIONS-GOVERNANCE-2026-11-24.md',
};
export const OBSERVATORY_FILES: Record<string, string> = {
  'impact-assessments': 'verdicts-impact-assessments.json', enforcement: 'verdicts-enforcement.json', accountability: 'verdicts-accountability.json',
  'standards-implementation': 'verdicts-standards-implementation.json', evaluations: 'verdicts-evaluations.json',
};
// Public wording of the decision: no internal file names (final audit of 25 Nov 2026, owner decision of 25 Nov 2026). The
// reports stay named in the holds (admin Review list, REPORTS above) and in this file.
export const OWNER_DECISION_TEXT = 'Owner decision of 24 November 2026, after an independent source check';
const note = (_dataset: string) => `${OWNER_DECISION_TEXT}.`;
export const decisionFor = (dataset: string): OwnerDecision => ({
  approver: 'Owner decision of 24 Nov 2026',
  publisher: 'Initial collections 2026-11-24 publication',
  reference: OWNER_DECISION_TEXT,
  note: note(dataset), checkedOn: CHECKED_ON, relaxRequired: DECISION_RELAXED_REQUIRED[dataset] ?? [], relaxItems: DECISION_RELAXED_ITEMS[dataset] ?? [],
});
const BY_CHECK = 'Independent source check 24 Nov 2026';

export interface Verdict { id: string | number; verdict: string; fixes: Record<string, unknown>; checked_urls?: string[]; evidence?: string; reason?: string; indicator_id?: string; jurisdiction?: string }
export function readVerdicts(dir: string, file: string): Verdict[] { return JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')); }

// ------------------------------------------------------------------ observatory corrections

/**
 * The record patch for the checker's fixes. Notation (reports/VERIFY-*-2026-11-24.md): an ordinary name is a field of the
 * record; `sources[n].field` is the source at position n; `sources[n]: null` removes that source; `null` drops a value.
 * Evaluations name four fields by their meaning: `evaluator` (evaluator_name), `system` (system_name), `self_reported`
 * (independence "self-reported by the developer") and `category`. `year` follows from the main date and is not written.
 * Fields that a corrected value requires by the dataset's own rules (the source and basis of a named evaluator or of the
 * independence) are set to the report the checker read and "stated by the source" — the checker's own evidence; nothing
 * else is added.
 */
export function patchFor(d: ObservatoryDef, r: FullRecord, v: Verdict): { fields: Record<string, unknown>; sources?: ObsSource[]; applied: string[] } {
  const fields: Record<string, unknown> = {};
  let sources: (ObsSource | null)[] | undefined;
  const applied: string[] = [];
  const known = new Set(d.fields.map((f) => f.name));
  for (const [k, val] of Object.entries(v.fixes ?? {})) {
    const m = /^sources\[(\d+)\](?:\.([a-z_]+))?$/.exec(k);
    if (m) {
      sources ??= r.sources.map((s) => ({ ...s }));
      const i = Number(m[1]);
      if (!sources[i]) throw new Error(`${r.id}: no source at position ${i} for fix ${k}`);
      if (!m[2]) { if (val !== null) throw new Error(`${r.id}: ${k} must be null`); sources[i] = null; }
      else {
        // A corrected address replaces the old one wherever the record names it (document, report, a field's source).
        if (m[2] === 'url') for (const f of d.fields) if (f.kind === 'url' && r[f.name] && r[f.name] === sources[i]!.url && !(f.name in (v.fixes ?? {}))) fields[f.name] = val;
        (sources[i] as unknown as Record<string, unknown>)[m[2]] = val;
      }
      applied.push(k);
      continue;
    }
    if (k === 'year') { if (Number(String(fields.date_key ?? r.date_key ?? '').slice(0, 4)) !== Number(val)) throw new Error(`${r.id}: year ${val} does not follow from the date`); continue; }
    if (d.dataset === 'evaluations' && k === 'evaluator') { fields.evaluator_name = val; applied.push(k); continue; }
    if (d.dataset === 'evaluations' && k === 'system') { fields.system_name = val; applied.push(k); continue; }
    if (d.dataset === 'evaluations' && k === 'self_reported') { if (val !== true) throw new Error(`${r.id}: self_reported ${String(val)}`); fields.independence = 'self_reported_by_developer'; applied.push(k); continue; }
    if (d.dataset === 'evaluations' && k === 'category') { fields.category = val; if (val == null) fields.category_basis = null; applied.push(k); continue; }
    if (!known.has(k)) throw new Error(`${r.id}: ${k} is not a field of ${d.dataset}`);
    fields[k] = val;
    applied.push(k);
  }
  if (d.dataset === 'evaluations') {
    // the report the checker read, as it stands after the fixes (a corrected source address replaces the general page)
    const list = (sources ?? r.sources).filter(Boolean) as ObsSource[];
    const replaced = Object.keys(v.fixes ?? {}).find((k) => /^sources\[\d+\]\.url$/.test(k));
    const report = replaced ? String(v.fixes[replaced]) : (r.report_url && list.some((s) => s.url === r.report_url) ? r.report_url : list[0]?.url);
    if ('evaluator_name' in fields && fields.evaluator_name) { fields.evaluator_source = report; fields.evaluator_basis = 'stated_by_source'; }
    if (fields.independence === 'self_reported_by_developer') fields.independence_source = report;
  }
  if (d.dataset === 'standards-implementation' && fields.version_status === 'stated' && !r.version_source) fields.version_source = (sources?.[0] ?? r.sources[0])?.url;
  return { fields, ...(sources ? { sources: sources.filter((s): s is ObsSource => !!s) } : {}), applied };
}

/** The owner's acceptance of the checker's advisory (no fix in the file): Canada's impact levels are word for word in the documents. */
function advisoryPatch(d: ObservatoryDef, r: FullRecord): Record<string, unknown> {
  if (d.dataset === 'impact-assessments' && r.country === 'CA' && r.risk_level_stated && r.risk_level_basis === 'register_extract') return { risk_level_basis: 'checked_in_document' };
  return {};
}

/** A hold of this check exists already (a second run leaves the record as the first one left it), or a later check (the accuracy audit of 26 Nov 2026) holds the record for the owner. */
const isHeld = async (db: Db, type: string, id: string) => (await db.query(`SELECT 1 FROM pub_holds WHERE subject_type = $1 AND subject_id = $2 AND (check_name = $3 OR state = 'held')`, [type, id, CHECK_NAME])).rows.length > 0;

export interface DatasetOutcome { dataset: string; published: string[]; held: string[]; blocked: { id: string; open: string[] }[]; already: number; summaries: number; corrected: number }

export async function applyObservatory(db: Db, dataset: string, verdicts: Verdict[], log: (s: string) => void = () => {}): Promise<DatasetOutcome> {
  const d = observatory(dataset);
  if (!d) throw new Error(`no observatory ${dataset}`);
  const out: DatasetOutcome = { dataset, published: [], held: [], blocked: [], already: 0, summaries: 0, corrected: 0 };
  for (const v of verdicts) {
    const id = String(v.id);
    let r = await loadRecord(db, d, id);
    if (!r) throw new Error(`${dataset}: record ${id} is not in the database`);
    if (r.state === 'published' || await isHeld(db, 'obs_records', id)) { out.already++; continue; }
    const hold = (reason: string, fixes: Record<string, unknown>) => addHold(db, { subject_type: 'obs_records', subject_id: id, dataset, title: r!.title, check_name: CHECK_NAME, checked_on: CHECKED_ON,
      verdict: v.verdict, reason, checked_urls: v.checked_urls ?? [], fixes, evidence: v.evidence ?? null, report: REPORTS[dataset] ?? null });
    if (v.verdict === 'hold') { await hold(v.reason ?? 'held by the check', v.fixes ?? {}); out.held.push(id); continue; }
    if (!['publish', 'publish_with_fixes'].includes(v.verdict)) throw new Error(`${id}: unknown verdict ${v.verdict}`);
    if (!['candidate', 'in_review'].includes(r.state)) { out.blocked.push({ id, open: [`state ${r.state}`] }); continue; }
    const p = patchFor(d, r, v);
    const fields = { ...p.fields, ...advisoryPatch(d, r) };
    if (Object.keys(fields).length || p.sources) {
      await applyCheckCorrections(db, d, id, { fields, sources: p.sources }, BY_CHECK,
        `Corrections of the independent source check of 24 Nov 2026: ${[...p.applied, ...Object.keys(advisoryPatch(d, r)).map((k) => `${k} (advisory accepted by the owner)`)].join(', ')}.`);
      out.corrected++;
      r = (await loadRecord(db, d, id))!;
    }
    if (!String(r.summary ?? '').trim()) {
      const summary = templateSummary(d, r);
      if (summary) {
        await applyCheckCorrections(db, d, id, { fields: { summary, method_note: [r.method_note, `${TEMPLATE_MARK} (api/src/modules/observatory/template-summary.ts).`].filter(Boolean).join('\n') } },
          'Template summary (fixed sentences, no AI)', `${TEMPLATE_MARK}.`);
        out.summaries++;
      }
    }
    try {
      await publishByOwnerDecision(db, d, id, decisionFor(dataset));
      out.published.push(id);
    } catch (e) {
      if (!(e instanceof ObservatoryError) || e.code !== 'checklist_open') throw e;
      const open = (e.extra.open as string[]) ?? [];
      out.blocked.push({ id, open });
      // The check passed it, but the platform's own publication checklist does not: kept back for a person, like a hold.
      await hold(`The check passed this record (${v.verdict.replace(/_/g, ' ')}), but the platform's publication checklist refused it: ${open.join('; ')}. The check's own note: ${v.reason ?? '—'}`, {});
      log(`  ${id}: checklist open: ${open.join(' | ')}`);
    }
  }
  log(`${dataset}: published ${out.published.length}, held ${out.held.length}, refused by the checklist ${out.blocked.length}, already published ${out.already}; corrected ${out.corrected}, template summaries ${out.summaries}`);
  return out;
}

// ------------------------------------------------------------------ Governance indicators

export const DRAFT_SENTENCE = "Draft definition from the brief's dimensions, awaiting a researcher's approval.";
/** Written where the draft sentence was the whole of the limitations (a required field of an approved indicator). */
export const NO_FURTHER_LIMITATIONS = 'No further limitations are recorded beyond the coding rules and the missing-data treatment (approved 24 Nov 2026).';
const sentences = (t: string) => t.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g)?.map((x) => x.trim()).filter(Boolean) ?? [];

/**
 * One wording fix of the checker applied to a text. Instructions: `add: "X"`, `add after the first sentence: "X"`,
 * `add before the draft sentence: "X"`, `replace "A" with "B"`, `replace the last sentence with: "X"`, `delete "X"`,
 * several joined by "; ". Anything else is the new text itself.
 */
export function applyWording(cur: string, instruction: string): string {
  const ops = [...instruction.matchAll(/(add after the first sentence|add before the draft sentence|replace the last sentence with|add|delete|replace):?\s*"((?:[^"\\]|\\.)*)"(?:\s*with\s*"((?:[^"\\]|\\.)*)")?/g)];
  if (!ops.length || !/^(add|delete|replace)\b/.test(instruction.trim())) return instruction;
  let t = cur;
  for (const [, op, a, b] of ops) {
    if (op === 'add') t = `${t.trim()} ${a}`;
    else if (op === 'delete') { if (!t.includes(a!)) throw new Error(`delete: "${a}" not found`); t = t.replace(a!, '').replace(/\s+([,.;)])/g, '$1').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').trim(); }
    else if (op === 'replace') { if (b == null || !t.includes(a!)) throw new Error(`replace: "${a}" not found`); t = t.replace(a!, b); }
    else if (op === 'add after the first sentence') { const s = sentences(t); t = [s[0], a, ...s.slice(1)].join(' '); }
    else if (op === 'add before the draft sentence') { if (!t.includes(DRAFT_SENTENCE)) throw new Error('no draft sentence'); t = t.replace(DRAFT_SENTENCE, `${a} ${DRAFT_SENTENCE}`); }
    else if (op === 'replace the last sentence with') { const s = sentences(t); t = [...s.slice(0, -1), a].join(' '); }
  }
  return t.trim();
}

const TEXT = ['name', 'concept', 'operational_definition', 'unit', 'source_description', 'coding_rules', 'evidence_requirements', 'missing_data_treatment', 'limitations'] as const;
export interface GovOutcome { indicators: { approved: string[]; reworded: string[]; already: number }; observations: { published: number[]; held: number[]; blocked: { id: number; error: string }[]; already: number } }

export async function applyGovernance(db: Db, indicatorVerdicts: Verdict[], observationVerdicts: Verdict[], log: (s: string) => void = () => {}): Promise<GovOutcome> {
  const out: GovOutcome = { indicators: { approved: [], reworded: [], already: 0 }, observations: { published: [], held: [], blocked: [], already: 0 } };
  const dec = { name: 'Owner decision of 24 Nov 2026', reference: OWNER_DECISION_TEXT };
  for (const v of indicatorVerdicts) {
    if (!['approve', 'approve_with_fixes'].includes(v.verdict)) throw new Error(`${v.id}: unknown verdict ${v.verdict}`);
    const cur = (await db.query<any>(`SELECT * FROM gov_indicators WHERE id = $1`, [v.id])).rows[0];
    if (!cur) throw new Error(`indicator ${v.id} is not in the database`);
    if (cur.status === 'approved') { out.indicators.already++; continue; }
    const next: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v.fixes ?? {})) {
      const m = /^allowed_values\[([a-z_]+)\]\.(label|definition)$/.exec(k);
      if (m) {
        const list = ((next.allowed_values ?? cur.allowed_values) as { code: string }[]).map((x) => ({ ...x }));
        const item = list.find((x) => x.code === m[1]) as Record<string, unknown> | undefined;
        if (!item) throw new Error(`${v.id}: no value ${m[1]}`);
        item[m[2]!] = val;
        next.allowed_values = list;
        continue;
      }
      if (!(TEXT as readonly string[]).includes(k)) throw new Error(`${v.id}: ${k} is not a codebook text`);
      next[k] = applyWording(String(next[k] ?? cur[k] ?? ''), String(val));
    }
    // The owner approves now: the draft sentence comes out of every text (the checker: remove it on the day of approval).
    for (const k of TEXT) {
      const t = String(next[k] ?? cur[k] ?? '');
      if (!t.includes(DRAFT_SENTENCE)) continue;
      const cleaned = t.replace(DRAFT_SENTENCE, '').replace(/\s{2,}/g, ' ').trim();
      next[k] = cleaned || (k === 'limitations' ? NO_FURTHER_LIMITATIONS : cleaned);
    }
    const r = await updateIndicator(db, String(v.id), { ...next, keep_derivation: true,
      change_note: `${Object.keys(v.fixes ?? {}).length ? `Wording fixes of the independent check of 24 Nov 2026 (${Object.keys(v.fixes).join(', ')}); ` : ''}draft sentence removed on approval (owner decision of 24 Nov 2026)` },
      { name: BY_CHECK, staffId: '', role: 'independent check' });
    if (Object.keys(v.fixes ?? {}).length) out.indicators.reworded.push(String(v.id));
    await approveIndicatorByOwnerDecision(db, String(v.id), { ...dec, version: r.indicator.version,
      note: `${OWNER_DECISION_TEXT}; not a researcher's individual approval.` });
    out.indicators.approved.push(String(v.id));
  }
  for (const v of observationVerdicts) {
    const id = Number(v.id);
    const o = (await db.query<any>(`SELECT o.*, i.name AS indicator_name, c.name AS country FROM gov_observations o JOIN gov_indicators i ON i.id = o.indicator_id JOIN countries c ON c.code = o.jurisdiction WHERE o.id = $1`, [id])).rows[0];
    if (!o) throw new Error(`observation ${id} is not in the database`);
    if (v.indicator_id && (o.indicator_id !== v.indicator_id || o.jurisdiction !== v.jurisdiction)) throw new Error(`observation ${id}: ${o.indicator_id}/${o.jurisdiction} in the database, ${v.indicator_id}/${v.jurisdiction} in the verdicts`);
    if (o.review_state === 'confirmed' || await isHeld(db, 'gov_observations', String(id))) { out.observations.already++; continue; }
    const value = o.value_code ?? (o.value_number != null ? String(Number(o.value_number)) : o.value_text ?? o.value_date ?? '');
    const hold = (reason: string, fixes: Record<string, unknown>) => addHold(db, { subject_type: 'gov_observations', subject_id: String(id), dataset: 'governance-implementation',
      title: `${o.indicator_id} ${o.indicator_name} — ${o.country} (${o.period}) = ${value}`, check_name: CHECK_NAME, checked_on: CHECKED_ON, verdict: v.verdict, reason, checked_urls: v.checked_urls ?? [], fixes,
      evidence: v.evidence ?? null, report: REPORTS['governance-implementation'] });
    if (v.verdict === 'hold') {
      await hold(o.review_state === 'withdrawn' ? `${v.reason ?? ''} (Already withdrawn by the platform: ${o.decision_note ?? 'no reason recorded'})`.trim() : v.reason ?? 'held by the check', v.fixes ?? {});
      out.observations.held.push(id);
      continue;
    }
    if (!['publish', 'publish_with_fixes'].includes(v.verdict)) throw new Error(`observation ${id}: unknown verdict ${v.verdict}`);
    const patch: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v.fixes ?? {})) {
      if (k === 'evidence_refs') {
        const m = /^remove "([^"]+)"/.exec(String(val));
        if (!m) throw new Error(`observation ${id}: evidence_refs instruction ${val}`);
        const refs = (o.evidence_refs as { id?: string }[]).filter((x) => x.id !== m[1]);
        if (refs.length === o.evidence_refs.length) throw new Error(`observation ${id}: no evidence ${m[1]}`);
        patch.evidence_refs = refs;
      } else if (['source_url', 'source_publisher', 'as_of', 'source_title'].includes(k)) patch[k] = val;
      else throw new Error(`observation ${id}: unknown fix ${k}`);
    }
    // A replaced address no longer has the title of our own record page; the checker gives none, so none is shown.
    if ('source_url' in patch && !('source_title' in patch)) patch.source_title = null;
    try {
      if (Object.keys(patch).length) await correctObservation(db, id, patch, BY_CHECK, 'independent source check of 24 Nov 2026');
      await confirmObservationByOwnerDecision(db, id, { ...dec, note: note('governance-implementation') });
      out.observations.published.push(id);
    } catch (e) {
      out.observations.blocked.push({ id, error: (e as Error).message });
      await hold(`The check passed this observation, but it could not be confirmed: ${(e as Error).message}`, v.fixes ?? {});
    }
  }
  log(`governance: indicators approved ${out.indicators.approved.length} (reworded ${out.indicators.reworded.length}, already ${out.indicators.already}); observations published ${out.observations.published.length}, held ${out.observations.held.length}, refused ${out.observations.blocked.length}, already ${out.observations.already}`);
  return out;
}

export interface RunOutcome { observatories: DatasetOutcome[]; governance: GovOutcome }
/** Everything, in a fixed order. `dir`: the folder holding the seven verdict files. */
export async function publishInitialCollections(db: Db, o: { dir?: string; log?: (s: string) => void } = {}): Promise<RunOutcome> {
  const dir = o.dir ?? VERDICTS_DIR, log = o.log ?? (() => {});
  const observatories: DatasetOutcome[] = [];
  for (const [dataset, file] of Object.entries(OBSERVATORY_FILES)) observatories.push(await applyObservatory(db, dataset, readVerdicts(dir, file), log));
  const governance = await applyGovernance(db, readVerdicts(dir, 'verdicts-gov-indicators.json'), readVerdicts(dir, 'verdicts-gov-observations.json'), log);
  await db.query('INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES (NULL, $1, $2, $3, $4::jsonb)', ['Owner decision of 24 Nov 2026',
    'published the initial collections after the independent source check', 'observatories',
    JSON.stringify({ observatories: observatories.map((x) => ({ dataset: x.dataset, published: x.published.length, held: x.held.length, refused: x.blocked.length })),
      governance: { indicators: governance.indicators.approved.length, observations: governance.observations.published.length, held: governance.observations.held.length } })]);
  // the record-level corrections of the accuracy audit of 26 November 2026 (idempotent; src/jobs/accuracy-audit-2026-11-26.ts)
  const audit = await (await import('./accuracy-audit-2026-11-26.js')).applyObservatoryAudit(db);
  if (audit.changes.length) log(`accuracy audit 26 Nov 2026 · ${audit.changes.length} correction(s), ${audit.held.length} held for the owner`);
  return { observatories, governance };
}

// ------------------------------------------------------------------ the candidate snapshot (a fresh import)

/**
 * The candidates as they stood before the check (exported from the integrated database of 24 Nov 2026), so that a fresh
 * database reproduces the published state: importCandidateSnapshot, then publishInitialCollections. Production builds
 * its candidates with each observatory's "prepare" step from the Incident Map, the Algorithm Register and the Law &
 * Standards Database; this file holds exactly the rows the check judged.
 */
export const CANDIDATES_FILE = path.join(VERDICTS_DIR, 'candidates.json');
interface SnapshotRecord { dataset: string; id: string; key: string; origin: string; origin_ref: string | null; created_by: string; fields: Record<string, unknown>; sources: ObsSource[]; events: unknown[];
  links: unknown[]; claims: unknown[] }
interface CandidateSnapshot { exported_at: string; note: string; records: SnapshotRecord[]; observations: Record<string, unknown>[] }

const SOURCE_KEEP = ['url', 'title', 'publisher', 'source_type', 'role', 'date', 'language', 'quote', 'supports', 'http_status', 'ok', 'last_checked', 'origin'] as const;
/** Reads the candidates of the five observatories and the Governance observations (entity ids are left out: the entity layer is rebuilt by its own sync). */
export async function exportCandidateSnapshot(db: Db): Promise<CandidateSnapshot> {
  const records: SnapshotRecord[] = [];
  for (const dataset of Object.keys(OBSERVATORY_FILES)) {
    const d = observatory(dataset)!;
    for (const { id } of (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE dataset = $1 ORDER BY id`, [dataset])).rows) {
      const r = (await loadRecord(db, d, id))!;
      const fields: Record<string, unknown> = {};
      for (const f of d.fields) if (f.kind !== 'entity' && f.name !== 'legal_framework_entity_ids' && r[f.name] != null && !(Array.isArray(r[f.name]) && !r[f.name].length) && r[f.name] !== '') fields[f.name] = r[f.name];
      for (const k of ['method_note', 'review_note', 'editor_notes'] as const) if (r[k]) fields[k] = r[k];
      records.push({ dataset, id, key: r.key, origin: r.origin, origin_ref: r.origin_ref ?? null, created_by: r.created_by, fields,
        sources: r.sources.map((s) => Object.fromEntries(SOURCE_KEEP.map((k) => [k, s[k] ?? null])) as unknown as ObsSource),
        events: r.events, links: r.links.map((l) => ({ target_type: l.target_type, target_id: l.target_id, relation: l.relation, basis: l.basis, state: 'proposed', note: l.note ?? null })),
        claims: r.claims.map((c) => ({ field: c.field, statement: c.statement, quote: c.quote, source_index: c.source_index, page: c.page, section: c.section })) });
    }
  }
  const observations = (await db.query<Record<string, unknown>>(`SELECT id::int AS id, indicator_id, indicator_version, jurisdiction, period, as_of, value_status, value_code, value_number, value_currency, value_date, value_text,
      source_url, source_title, source_publisher, evidence_quote, evidence_refs, coding_note, search_note, searched_on, review_state, origin, created_by, decision_note, recheck_reason FROM gov_observations ORDER BY id`)).rows
    .map((o) => ({ ...o, value_number: o.value_number == null ? null : Number(o.value_number) }));
  return { exported_at: new Date().toISOString(), note: 'Candidates before the independent source check of 24 Nov 2026 (integrated database). Read by importCandidateSnapshot (src/jobs/initial-collections-2026-11.ts).', records, observations };
}

/** Writes the candidates into a database without them (an existing key is kept as it is; observations keep their ids). */
export async function importCandidateSnapshot(db: Db, file = CANDIDATES_FILE) {
  const { createRecord } = await import('../modules/observatory/store.js');
  const { seedCodebook } = await import('../modules/datasets/governance-implementation/store.js');
  const { upsertCatalogue } = await import('../modules/datasets/standards-implementation/index.js');
  const snap = JSON.parse(fs.readFileSync(file, 'utf8')) as CandidateSnapshot;
  await upsertCatalogue(db);   // the catalogue of standard versions the Standards records link to
  let created = 0;
  for (const r of snap.records) {
    const d = observatory(r.dataset)!;
    const x = await createRecord(db, d, { key: r.key, fields: r.fields, sources: r.sources, events: r.events as never, links: r.links as never, claims: r.claims as never, origin: r.origin, origin_ref: r.origin_ref },
      { name: r.created_by, kind: 'system' });
    if (x.id !== r.id) throw new Error(`candidate ${r.key}: id ${x.id}, expected ${r.id}`);
    if (x.created) created++;
  }
  await seedCodebook(db, 'governance prepare');
  let observations = 0;
  for (const o of snap.observations) {
    const ins = await db.query(`INSERT INTO gov_observations (id, indicator_id, indicator_version, jurisdiction, period, as_of, value_status, value_code, value_number, value_currency, value_date, value_text, source_url, source_title,
        source_publisher, evidence_quote, evidence_refs, coding_note, search_note, searched_on, review_state, origin, created_by, decision_note, recheck_reason)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,$19,$20,$21,$22,$23,$24,$25) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [o.id, o.indicator_id, o.indicator_version, o.jurisdiction, o.period, o.as_of, o.value_status, o.value_code, o.value_number, o.value_currency, o.value_date, o.value_text, o.source_url, o.source_title,
        o.source_publisher, o.evidence_quote, JSON.stringify(o.evidence_refs ?? []), o.coding_note, o.search_note, o.searched_on, o.review_state, o.origin, o.created_by, o.decision_note, o.recheck_reason]);
    observations += ins.rows.length;
  }
  await db.query(`SELECT setval(pg_get_serial_sequence('gov_observations', 'id'), greatest((SELECT coalesce(max(id), 1) FROM gov_observations), 1))`);
  return { records: snap.records.length, created, observations };
}
