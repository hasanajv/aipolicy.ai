// Change detection everywhere (M4.8; docs/CHANGE-DETECTION.md; migration 080). Brief §8: detect → store new version →
// diff → affected records → field-level suggestions → evidence → review → keep previous version → publish per approval.
//
//   detect     a document gets a new content version (checksum changed): the paragraph-level diff of its extracted text
//              is stored compactly (chg_changes) — from the stored texts where a copy may be kept, otherwise from the
//              paragraph fingerprints every version keeps, with the new text in memory at the moment it is retrieved
//   affected   the records whose claims rest on the document (ev_claims, with their passages): a quotation no longer
//              found in the new text, a claimed value (title, name, date) no longer stated, a date that now reads
//              differently next to where the old one was; the records that watch it (chg_watches, M2.7)
//   suggest    one field-level SUGGESTION per record and field (chg_suggestions) with the evidence: the old passage and
//              the closest new one. Never an edit. Material suggestions go to review (rev_tasks queue `source_change`)
//              with a priority by dataset and by the importance of the field; Law & Standards suggestions that carry a
//              value become proposals in the existing proposal flow (routing handlers, registered by the dataset)
//   apply      only a person applies a change, in the record's own editor or by approving the proposal; the record
//              version (rec_versions) is written there, and the suggestion keeps the version number it led to
//   missing    a page that answers 404/410 is NOT proof that a record is invalid: a "source unavailable" suggestion and
//              review task, never a status change; the task is closed when the source answers again
//
// Paths that observe changes: storeDocument (connectors, the law monitor, manual submissions) calls onNewVersion with the
// text in memory; scanChanges finds the changes recorded by every other writer (evidence-sync copies of verification
// checks, crawler versions of the Hub). Both meet in one row per change (change_key). Shared module (rule R4): reads the
// dataset tables in SQL only; dataset behaviour (proposals) comes in through registerChangeRouter.
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from '../../db.js';
import { storageRoot } from '../../core/storage.js';
import { observatories } from '../observatory/registry.js';
import { addedParagraphs, closestParagraph, containsQuote, datesIn, diffParagraphs, fingerprintsOf, isDateValue, packFp, paragraphWith, paragraphsOf, passage, unpackFp, valueInText } from './text.js';
import { matchLegalEvents, type LegalMatch } from './rules.js';

// ------------------------------------------------------------------ subjects
export interface SubjectInfo { type: string; dataset: string; area: string; base: number; link: (id: string) => string; table: string }
const STATIC: Record<string, Omit<SubjectInfo, 'type'>> = {
  intel_records: { dataset: 'law-and-standards', area: 'hub', base: 3, link: (id) => `#/hub/records/${id}`, table: 'intel_records' },
  intel_institutions: { dataset: 'law-and-standards', area: 'hub', base: 4, link: () => '#/hub/directory', table: 'intel_institutions' },
  im_cases: { dataset: 'incident-map', area: 'reports', base: 3, link: (id) => `#/incident-map/case/${id}`, table: 'im_cases' },
  algo_systems: { dataset: 'algorithm-register', area: 'hub', base: 5, link: () => '#/hub/register', table: 'algo_systems' },
};
/** The dataset, admin area, base priority and admin link of a record type (the four datasets and every observatory). */
export function subjectInfo(type: string): SubjectInfo | null {
  const s = STATIC[type];
  if (s) return { type, ...s };
  const o = observatories().find((d) => d.recordType === type);
  return o ? { type, dataset: o.dataset, area: o.area, base: 3, link: (id) => `#/observatory/${o.slug}/record/${id}`, table: o.recordType } : null;
}
export const AREA_OF_DATASET_SQL = `CASE s.dataset WHEN 'law-and-standards' THEN 'hub' WHEN 'algorithm-register' THEN 'hub' WHEN 'incident-map' THEN 'reports' ELSE 'observatories' END`;

const HIGH = /^(status|binding|title|original_title|name|original_name|in_force_on|applicable_on|adopted_on|published_on|enforcement_on|ends_on|introduced_on|announced_on|procedural_status|finding|outcome|decision_date|deployment_status|retired|_current_status|_entry_into_force|_later_change|source|record)$/;
const LOW = /^(policy_area|function|technology|automation_level|summary|summary_detail|key_provisions|implications|type|_document_kind|jurisdiction)$/;
export function importanceOf(field: string): 'high' | 'normal' | 'low' { return HIGH.test(field) || /_on$/.test(field) ? 'high' : LOW.test(field) ? 'low' : 'normal'; }
export function priorityOf(info: SubjectInfo, field: string, kind: string): number {
  const imp = importanceOf(field);
  let p = info.base + (imp === 'high' ? -1 : imp === 'low' ? 2 : 0) + (kind === 'source_unavailable' ? 1 : 0) + (kind === 'source_changed' ? 3 : 0);
  return Math.max(1, Math.min(9, p));
}

async function currentValue(db: Db, info: SubjectInfo, id: string, field: string): Promise<unknown> {
  if (!/^[a-z][a-z0-9_]*$/.test(field)) return null;
  const sql = STATIC[info.type] ? `SELECT to_jsonb(t) -> $2 AS v FROM ${info.table} t WHERE t.id::text = $1`
    : `SELECT (to_jsonb(o) || to_jsonb(x)) -> $2 AS v FROM obs_records o JOIN ${info.table} x ON x.id = o.id WHERE o.id = $1`;
  return (await db.query<{ v: unknown }>(sql, [id, field])).rows[0]?.v ?? null;
}

// ------------------------------------------------------------------ texts of versions
const TEXT_PATH = /^(text|evidence)\/[0-9a-f]{64}(-[0-9a-f]{8})?\.txt$/;
export function readText(rel: string | null | undefined, root = storageRoot()): string | null {
  if (!rel || !TEXT_PATH.test(rel)) return null;
  try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return null; }
}
interface VersionRow { id: number; document_id: string; checksum_sha256: string | null; text_path: string | null; paragraph_fp: string | null; storage_policy: string | null; origin_table: string; origin_id: string; http_status: number | null; retrieved_at: Date | string | null; language: string | null }
const VCOLS = `v.id::int AS id, v.document_id::text AS document_id, v.checksum_sha256, v.text_path, v.paragraph_fp, v.storage_policy, v.origin_table, v.origin_id, v.http_status, v.retrieved_at, v.language`;
/** The extracted text of a version where the platform holds it (a stored text file, or the crawler's own text). */
async function versionText(db: Db, v: VersionRow, root?: string): Promise<string | null> {
  const t = readText(v.text_path, root);
  if (t != null) return t;
  if (v.origin_table === 'intel_document_versions') return (await db.query<{ text: string | null }>(`SELECT text FROM intel_document_versions WHERE id::text = $1`, [v.origin_id])).rows[0]?.text ?? null;
  return null;
}
async function storeFp(db: Db, versionId: number, paras: string[]) {
  await db.query(`UPDATE doc_versions SET paragraph_fp = $2, paragraphs = $3 WHERE id = $1 AND paragraph_fp IS NULL`, [versionId, packFp(fingerprintsOf(paras)), paras.length]);
}

// ------------------------------------------------------------------ suggestions
export interface SuggestionInput {
  change_id?: number | null; legal_event_id?: number | null; key: string; info: SubjectInfo; subject_id: string; field: string; claim_id?: number | null;
  kind: 'quote_missing' | 'value_changed' | 'value_missing' | 'source_unavailable' | 'legal_event' | 'source_changed';
  suggested?: unknown; old_passage?: string | null; new_passage?: string | null; old_version_id?: number | null; new_version_id?: number | null; rule: string; material?: boolean;
}
export async function addSuggestion(db: Db, s: SuggestionInput): Promise<number | null> {
  const cur = s.field === 'record' || s.field === 'source' ? null : await currentValue(db, s.info, s.subject_id, s.field);
  const material = s.material ?? true;
  const r = (await db.query<{ id: number }>(`INSERT INTO chg_suggestions (change_id, legal_event_id, suggestion_key, dataset, subject_type, subject_id, field, claim_id, kind, current_value, suggested_value,
      old_passage, new_passage, old_version_id, new_version_id, rule, material, priority, importance)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13,$14,$15,$16,$17,$18,$19) ON CONFLICT (suggestion_key) DO NOTHING RETURNING id::int AS id`,
    [s.change_id ?? null, s.legal_event_id ?? null, s.key, s.info.dataset, s.info.type, s.subject_id, s.field, s.claim_id ?? null, s.kind, cur == null ? null : JSON.stringify(cur),
      s.suggested == null ? null : JSON.stringify(s.suggested), passage(s.old_passage), passage(s.new_passage), s.old_version_id ?? null, s.new_version_id ?? null, s.rule, material,
      material ? priorityOf(s.info, s.field, s.kind) : 9, s.kind === 'source_changed' ? 'low' : importanceOf(s.field)])).rows[0];
  return r?.id ?? null;
}

/** Fields a legal event is about (the Law & Standards router turns it into a concrete proposal). */
const EVENT_FIELD: Record<LegalMatch['type'], string> = { amendment: 'status', repeal: 'status', entry_into_force: 'in_force_on', institutional_change: 'status', draft: 'record', consultation: 'record', guidance: 'record' };
const RECORD_EVENTS: LegalMatch['type'][] = ['amendment', 'repeal', 'entry_into_force', 'draft', 'consultation', 'guidance'];
const INSTITUTION_EVENTS: LegalMatch['type'][] = ['institutional_change', 'guidance', 'consultation'];

export async function addLegalEvent(db: Db, e: {
  key: string; type: string; subject_type: string | null; subject_id: string | null; change_id?: number | null; document_id?: string | null; source_id?: string | null;
  origin: 'document_change' | 'listed_item' | 'crawler_document'; item_url?: string | null; item_title?: string | null; language?: string | null; rule: string; matched_text?: string | null;
  date?: string | null; number?: string | null; basis?: string | null; state?: string; note?: string | null;
}): Promise<number | null> {
  return (await db.query<{ id: number }>(`INSERT INTO chg_legal_events (event_key, event_type, subject_type, subject_id, change_id, document_id, source_id, origin, item_url, item_title, language, rule, matched_text,
      detected_date, detected_number, match_basis, state, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) ON CONFLICT (event_key) DO NOTHING RETURNING id::int AS id`,
    [e.key, e.type, e.subject_type, e.subject_id, e.change_id ?? null, e.document_id ?? null, e.source_id ?? null, e.origin, e.item_url ?? null, e.item_title?.slice(0, 500) ?? null, e.language ?? null, e.rule,
      e.matched_text?.slice(0, 1000) ?? null, e.date ?? null, e.number ?? null, e.basis ?? null, e.state ?? 'detected', e.note ?? null])).rows[0]?.id ?? null;
}

// ------------------------------------------------------------------ content changes
export interface Side { versionId: number | null; checksum: string | null; ref: string; text: string | null; fp: string[] | null }
export interface DetectInput { documentId: string; from: Side; to: Side; keepExcerpts: boolean; detectedBy: string; language?: string | null }
export interface DetectResult { change_id: number; suggestions: number; legal_events: number; affected: number; material: boolean; unchanged_text: boolean }

/** Records one content change of a document and the suggestions for the records that rest on it. Idempotent (change_key). */
export async function detectContentChange(db: Db, i: DetectInput): Promise<DetectResult | null> {
  const key = `${i.documentId}|${i.from.checksum ?? i.from.ref}|${i.to.checksum ?? i.to.ref}|${i.to.versionId ?? i.to.ref}`;
  if ((await db.query(`SELECT 1 FROM chg_changes WHERE change_key = $1`, [key])).rows.length) return null;
  const oldParas = i.from.text != null ? paragraphsOf(i.from.text) : null, newParas = i.to.text != null ? paragraphsOf(i.to.text) : null;
  const oldFp = oldParas ? fingerprintsOf(oldParas) : i.from.fp, newFp = newParas ? fingerprintsOf(newParas) : i.to.fp;
  const basis = oldParas && newParas ? 'stored_text' : oldFp && newFp ? 'fingerprints' : newParas ? 'new_text_only' : 'none';
  const d = oldFp && newFp ? diffParagraphs(oldFp, newFp, { oldParas, newParas, keepText: i.keepExcerpts }) : null;
  const sameText = !!d && d.hunks.length === 0;   // the bytes changed, not the text (markup, a time stamp outside the text)
  const change = (await db.query<{ id: number }>(`INSERT INTO chg_changes (document_id, kind, change_key, from_version_id, to_version_id, from_checksum, to_checksum, from_ref, to_ref, detected_by, text_basis, diff, stats, excerpts_kept, state)
    VALUES ($1,'content_changed',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13,$14) ON CONFLICT (change_key) DO NOTHING RETURNING id::int AS id`,
    [i.documentId, key, i.from.versionId, i.to.versionId, i.from.checksum, i.to.checksum, i.from.ref, i.to.ref, i.detectedBy, basis, JSON.stringify(d?.hunks ?? []),
      JSON.stringify(d?.stats ?? { old_paragraphs: oldFp?.length ?? null, new_paragraphs: newFp?.length ?? null }), i.keepExcerpts && !!d, sameText ? 'no_records' : 'detected'])).rows[0];
  if (!change) return null;
  const res: DetectResult = { change_id: change.id, suggestions: 0, legal_events: 0, affected: 0, material: false, unchanged_text: sameText };
  if (sameText) return res;

  const touched = new Map<string, { info: SubjectInfo; id: string; any: boolean }>();
  const touch = (info: SubjectInfo, id: string, any = false) => { const k = `${info.type}|${id}`; const t = touched.get(k) ?? { info, id, any: false }; t.any ||= any; touched.set(k, t); };
  const add = async (s: Omit<SuggestionInput, 'change_id' | 'old_version_id' | 'new_version_id'>) => {
    if (await addSuggestion(db, { ...s, change_id: change.id, old_version_id: i.from.versionId, new_version_id: i.to.versionId })) { res.suggestions++; if (s.material !== false) res.material = true; }
    touch(s.info, s.subject_id, true);
  };

  // 1. claims resting on this document
  const claims = (await db.query<any>(`SELECT c.id::int AS id, c.subject_type, c.subject_id, c.field, c.claim_text, c.value, coalesce(c.quote, p.text) AS quote, c.quote_found, c.value_in_text
    FROM ev_claims c LEFT JOIN doc_passages p ON p.id = c.passage_id
    WHERE c.document_id = $1 AND c.superseded_at IS NULL AND c.legacy_missing_at IS NULL AND c.subject_type <> 'intel_proposals' ORDER BY c.id`, [i.documentId])).rows;
  for (const c of claims) {
    const info = subjectInfo(c.subject_type);
    if (!info) continue;
    touch(info, c.subject_id);
    if (!newParas || !i.to.text) continue;   // no new text: the change is recorded, the claims cannot be checked
    const base = `${change.id}|${c.subject_type}|${c.subject_id}|${c.field}`;
    if (c.quote) {
      const foundNew = containsQuote(i.to.text, c.quote);
      const foundOld = i.from.text != null ? containsQuote(i.from.text, c.quote) : c.quote_found !== false;
      if (!foundNew && foundOld) {
        const oldP = (oldParas && paragraphWith(oldParas, c.quote)) || c.quote;
        const close = closestParagraph(newParas, oldP);
        let suggested: string | null = null;
        if (close && (/_on$/.test(c.field) || isDateValue(c.claim_text))) {
          const before = new Set(datesIn(oldP).map((x) => x.value));
          suggested = datesIn(close.text).map((x) => x.value).find((v) => !before.has(v)) ?? null;
        }
        await add({ key: `${base}|${suggested ? 'value_changed' : 'quote_missing'}`, info, subject_id: c.subject_id, field: c.field, claim_id: c.id, kind: suggested ? 'value_changed' : 'quote_missing',
          suggested, old_passage: oldP, new_passage: close?.text ?? null, rule: suggested ? 'quotation gone; a different date in the closest paragraph' : 'quotation no longer found in the new text' });
        continue;
      }
    }
    const claimed = typeof c.value === 'string' ? c.value : c.field !== 'record' && !c.field.startsWith('_') && typeof c.claim_text === 'string' && c.claim_text.length <= 300 ? c.claim_text : null;
    if (!claimed) continue;
    const nowIn = valueInText(i.to.text, claimed);
    const wasIn = i.from.text != null ? valueInText(i.from.text, claimed) : c.value_in_text === true;
    if (!wasIn || nowIn) continue;
    const oldP = oldParas?.find((p) => valueInText(p, claimed)) ?? null;
    const close = oldP ? closestParagraph(newParas, oldP) : null;
    let suggested: string | null = null;
    if (close && isDateValue(claimed)) {
      const before = new Set(datesIn(oldP!).map((x) => x.value));
      suggested = datesIn(close.text).map((x) => x.value).find((v) => !before.has(v) && v !== claimed) ?? null;
    }
    await add({ key: `${base}|${suggested ? 'value_changed' : 'value_missing'}`, info, subject_id: c.subject_id, field: c.field, claim_id: c.id, kind: suggested ? 'value_changed' : 'value_missing',
      suggested, old_passage: oldP ?? claimed, new_passage: close?.text ?? null, rule: suggested ? 'claimed date replaced by another date in the same passage' : 'claimed value no longer stated in the new text' });
  }

  // 2. records that watch this document (M2.7: official address, website, primary sources) and the legal-change rules
  const watchers = (await db.query<{ subject_type: string; subject_id: string }>(`SELECT DISTINCT w.subject_type, w.subject_id FROM chg_watches w JOIN doc_documents d ON d.url_key = w.url_key
    WHERE d.id = $1 AND w.active`, [i.documentId])).rows;
  for (const w of watchers) { const info = subjectInfo(w.subject_type); if (info) touch(info, w.subject_id); }
  if (newParas && oldFp) {
    const added = addedParagraphs(oldFp, newParas).map((x) => newParas[x]!);
    const text = added.join('\n');
    for (const t of touched.values()) {
      if (t.info.type !== 'intel_records' && t.info.type !== 'intel_institutions') continue;
      const types = t.info.type === 'intel_records' ? RECORD_EVENTS : INSTITUTION_EVENTS;
      const cur = t.info.type === 'intel_records' ? (await db.query<{ in_force_on: string | null }>(`SELECT in_force_on FROM intel_records WHERE id::text = $1`, [t.id])).rows[0] : null;
      let n = 0;
      for (const m of matchLegalEvents(text, { language: i.language, types })) {
        if (m.type === 'entry_into_force' && cur && m.date && cur.in_force_on && (m.date === cur.in_force_on || m.date.startsWith(cur.in_force_on) && cur.in_force_on.length < m.date.length)) continue;
        if (++n > 5) break;
        const evId = await addLegalEvent(db, { key: `${m.rule}|${t.info.type}:${t.id}|change:${change.id}|${m.date ?? m.number ?? m.sentence.slice(0, 80)}`, type: m.type, subject_type: t.info.type, subject_id: t.id,
          change_id: change.id, document_id: i.documentId, origin: 'document_change', language: m.language, rule: m.rule, matched_text: m.sentence, date: m.date, number: m.number, basis: 'watched document' });
        if (!evId) continue;
        res.legal_events++;
        await add({ key: `${change.id}|${t.info.type}|${t.id}|event:${evId}`, legal_event_id: evId, info: t.info, subject_id: t.id, field: EVENT_FIELD[m.type], kind: 'legal_event',
          suggested: m.type === 'entry_into_force' ? m.date : null, old_passage: null, new_passage: m.sentence, rule: m.rule });
      }
    }
  }
  // 3. a record that rests on the document but has no field-level finding: the change is recorded for it (not material)
  for (const t of touched.values()) if (!t.any) await add({ key: `${change.id}|${t.info.type}|${t.id}|source`, info: t.info, subject_id: t.id, field: 'source', kind: 'source_changed', material: false,
    old_passage: null, new_passage: null, rule: newParas ? 'document changed; no recorded claim affected' : 'document changed; its text is not available to check the claims' });
  res.affected = new Set([...(await db.query<{ k: string }>(`SELECT DISTINCT subject_type || '|' || subject_id AS k FROM chg_suggestions WHERE change_id = $1`, [change.id])).rows.map((r) => r.k)]).size;
  await db.query(`UPDATE chg_changes SET affected = $2, material = $3, state = CASE WHEN $2 = 0 THEN 'no_records' ELSE 'detected' END WHERE id = $1`, [change.id, res.affected, res.material]);
  return res;
}

/** The hook of storeDocument: a new content version was stored with its text in memory (also when no copy may be kept). */
export async function onNewVersion(db: Db, i: { documentId: string; versionId: number; checksum: string; previousChecksum: string | null; text: string; policy: string; detectedBy: string; language?: string | null; root?: string }): Promise<DetectResult | null> {
  const newParas = paragraphsOf(i.text);
  await storeFp(db, i.versionId, newParas);
  await noteAvailable(db, i.documentId, i.versionId, i.detectedBy);
  const prev = (await db.query<VersionRow>(`SELECT ${VCOLS} FROM doc_versions v WHERE v.document_id = $1 AND v.id <> $2 AND v.checksum_sha256 IS NOT NULL
      ORDER BY (v.checksum_sha256 = $3) DESC, v.retrieved_at DESC NULLS LAST, v.id DESC LIMIT 1`, [i.documentId, i.versionId, i.previousChecksum ?? ''])).rows[0];
  if (!prev || prev.checksum_sha256 === i.checksum) return null;
  const oldText = await versionText(db, prev, i.root);
  return detectContentChange(db, { documentId: i.documentId, detectedBy: i.detectedBy, keepExcerpts: i.policy === 'raw_stored', language: i.language,
    from: { versionId: prev.id, checksum: prev.checksum_sha256, ref: `doc_versions:${prev.id}`, text: oldText, fp: unpackFp(prev.paragraph_fp) },
    to: { versionId: i.versionId, checksum: i.checksum, ref: `doc_versions:${i.versionId}`, text: i.text, fp: null } });
}

// ------------------------------------------------------------------ availability (a missing page is not proof)
async function lastChange(db: Db, documentId: string) {
  return (await db.query<{ id: number; kind: string }>(`SELECT id::int AS id, kind FROM chg_changes WHERE document_id = $1 AND kind IN ('unavailable','available_again') ORDER BY id DESC LIMIT 1`, [documentId])).rows[0] ?? null;
}
/** The source answered 404/410. One change per outage and a "source unavailable" suggestion per record resting on it. */
export async function recordUnavailable(db: Db, i: { documentId: string; status: number; detectedBy: string; versionId?: number | null }): Promise<{ change_id: number; suggestions: number } | null> {
  const last = await lastChange(db, i.documentId);
  if (last?.kind === 'unavailable') return null;   // already recorded for this outage
  const change = (await db.query<{ id: number }>(`INSERT INTO chg_changes (document_id, kind, change_key, to_version_id, http_status, detected_by, text_basis, state)
    VALUES ($1,'unavailable',$2,$3,$4,$5,'none','detected') ON CONFLICT (change_key) DO NOTHING RETURNING id::int AS id`,
    [i.documentId, `${i.documentId}|unavailable|after:${last?.id ?? 0}`, i.versionId ?? null, i.status, i.detectedBy])).rows[0];
  if (!change) return null;
  const subjects = (await db.query<{ subject_type: string; subject_id: string }>(`SELECT DISTINCT subject_type, subject_id FROM ev_claims WHERE document_id = $1 AND superseded_at IS NULL AND legacy_missing_at IS NULL AND subject_type <> 'intel_proposals'
    UNION SELECT w.subject_type, w.subject_id FROM chg_watches w JOIN doc_documents d ON d.url_key = w.url_key WHERE d.id = $1 AND w.active`, [i.documentId])).rows;
  let n = 0;
  for (const s of subjects) {
    const info = subjectInfo(s.subject_type);
    if (!info) continue;
    if (await addSuggestion(db, { change_id: change.id, key: `${change.id}|${s.subject_type}|${s.subject_id}|unavailable`, info, subject_id: s.subject_id, field: 'source', kind: 'source_unavailable',
      rule: `HTTP ${i.status}: the source no longer answers (not proof that the record is invalid)`, new_version_id: i.versionId ?? null })) n++;
  }
  await db.query(`UPDATE chg_changes SET affected = $2, material = $2 > 0, state = CASE WHEN $2 = 0 THEN 'no_records' ELSE 'detected' END WHERE id = $1`, [change.id, n]);
  return { change_id: change.id, suggestions: n };
}
/** The source answered again: the outage is closed and its open "source unavailable" suggestions are superseded. */
export async function noteAvailable(db: Db, documentId: string, versionId: number | null, by: string): Promise<boolean> {
  const last = await lastChange(db, documentId);
  if (last?.kind !== 'unavailable') return false;
  const ins = (await db.query(`INSERT INTO chg_changes (document_id, kind, change_key, to_version_id, detected_by, text_basis, state) VALUES ($1,'available_again',$2,$3,$4,'none','routed')
    ON CONFLICT (change_key) DO NOTHING RETURNING id`, [documentId, `${documentId}|available|after:${last.id}`, versionId, by])).rows.length;
  await db.query(`UPDATE chg_suggestions SET state = 'superseded', decided_by = 'change detection', decided_at = now(), decision_note = 'The source answered again'
    WHERE change_id = $1 AND kind = 'source_unavailable' AND state = 'open'`, [last.id]);
  return ins > 0;
}

// ------------------------------------------------------------------ the scan (changes recorded by other writers)
interface ScanState { doc_version_id: number; intel_version_id: number }
async function scanState(db: Db): Promise<ScanState | null> {
  return (await db.query<{ value: ScanState }>(`SELECT value FROM settings WHERE key = 'changes.scan'`)).rows[0]?.value ?? null;
}
async function saveScan(db: Db, s: ScanState) {
  await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('changes.scan', $1::jsonb, 'change-detect') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [JSON.stringify(s)]);
}
export interface ScanResult { baseline: boolean; versions_scanned: number; crawler_versions_scanned: number; content_changes: number; unavailable: number; available_again: number; suggestions: number; legal_events: number; fingerprints: number }

/**
 * Finds the changes among versions recorded since the last scan (evidence-sync copies of verification retrievals,
 * crawler versions, connector versions the hook did not see). The first run sets the starting point without reporting
 * the history as changes, unless `backfill` (then every earlier pair of versions is compared once).
 */
export async function scanChanges(db: Db, o: { backfill?: boolean; limit?: number; root?: string } = {}): Promise<ScanResult> {
  const r: ScanResult = { baseline: false, versions_scanned: 0, crawler_versions_scanned: 0, content_changes: 0, unavailable: 0, available_again: 0, suggestions: 0, legal_events: 0, fingerprints: 0 };
  const maxV = Number((await db.query<{ n: number }>(`SELECT coalesce(max(id), 0)::int AS n FROM doc_versions`)).rows[0]!.n);
  const maxI = Number((await db.query<{ n: number }>(`SELECT coalesce(max(id), 0)::int AS n FROM intel_document_versions`)).rows[0]!.n);
  let st = await scanState(db);
  if (!st) {
    if (!o.backfill) { await saveScan(db, { doc_version_id: maxV, intel_version_id: maxI }); return { ...r, baseline: true }; }
    st = { doc_version_id: 0, intel_version_id: 0 };
  }
  const limit = o.limit ?? 5000;
  // Path A: doc_versions in order of recording.
  const vs = (await db.query<VersionRow>(`SELECT ${VCOLS} FROM doc_versions v WHERE v.id > $1 ORDER BY v.id LIMIT $2`, [st.doc_version_id, limit])).rows;
  for (const v of vs) {
    r.versions_scanned++;
    st.doc_version_id = v.id;
    const prev = (await db.query<VersionRow>(`SELECT ${VCOLS} FROM doc_versions v WHERE v.document_id = $1 AND v.id <> $2 AND (v.checksum_sha256 IS NOT NULL OR v.http_status IN (404,410))
        AND (v.retrieved_at < $3 OR (v.retrieved_at = $3 AND v.id < $2) OR ($3::timestamptz IS NULL AND v.id < $2)) ORDER BY v.retrieved_at DESC NULLS LAST, v.id DESC LIMIT 1`,
      [v.document_id, v.id, v.retrieved_at])).rows[0];
    if (v.http_status === 404 || v.http_status === 410) {
      if (prev && prev.checksum_sha256 && (await recordUnavailable(db, { documentId: v.document_id, status: v.http_status, detectedBy: 'change-scan', versionId: v.id }))) r.unavailable++;
      continue;
    }
    if (!v.checksum_sha256) continue;
    if (await noteAvailable(db, v.document_id, v.id, 'change-scan')) r.available_again++;
    const text = await versionText(db, v, o.root);
    if (text != null && !v.paragraph_fp) { await storeFp(db, v.id, paragraphsOf(text)); r.fingerprints++; }
    const base = prev?.checksum_sha256 ? prev : (await db.query<VersionRow>(`SELECT ${VCOLS} FROM doc_versions v WHERE v.document_id = $1 AND v.id < $2 AND v.checksum_sha256 IS NOT NULL ORDER BY v.id DESC LIMIT 1`, [v.document_id, v.id])).rows[0];
    if (!base || base.checksum_sha256 === v.checksum_sha256) continue;
    const oldText = await versionText(db, base, o.root);
    const d = await detectContentChange(db, { documentId: v.document_id, detectedBy: 'change-scan', keepExcerpts: v.storage_policy === 'raw_stored', language: v.language,
      from: { versionId: base.id, checksum: base.checksum_sha256, ref: `doc_versions:${base.id}`, text: oldText, fp: unpackFp(base.paragraph_fp) },
      to: { versionId: v.id, checksum: v.checksum_sha256, ref: `doc_versions:${v.id}`, text, fp: unpackFp(v.paragraph_fp) } });
    if (d) { r.content_changes++; r.suggestions += d.suggestions; r.legal_events += d.legal_events; }
  }
  // Path B: the Hub crawler keeps the earlier text in intel_document_versions and the current one on intel_documents.
  const ivs = (await db.query<any>(`SELECT v.id::int AS id, v.document_id::text AS intel_id, v.content_hash, v.text, x.canonical_url, x.url, x.language, x.title,
      (SELECT jsonb_build_object('id', n.id, 'hash', n.content_hash, 'text', n.text) FROM intel_document_versions n WHERE n.document_id = v.document_id AND n.id > v.id ORDER BY n.id LIMIT 1) AS next,
      x.content_hash AS cur_hash, x.text AS cur_text FROM intel_document_versions v JOIN intel_documents x ON x.id = v.document_id WHERE v.id > $1 ORDER BY v.id LIMIT $2`, [st.intel_version_id, limit])).rows;
  for (const iv of ivs) {
    r.crawler_versions_scanned++;
    st.intel_version_id = iv.id;
    const to = iv.next ? { ref: `intel_document_versions:${iv.next.id}`, hash: iv.next.hash, text: iv.next.text } : { ref: `intel_documents:${iv.intel_id}@${iv.cur_hash}`, hash: iv.cur_hash, text: iv.cur_text };
    if (!to.hash || to.hash === iv.content_hash) continue;
    const url = iv.canonical_url ?? iv.url;
    const doc = (await db.query<{ id: string }>(`INSERT INTO doc_documents (url, url_key, title, language, collection_method, retrieval_state, legacy) VALUES (split_part(btrim($1), '#', 1), aip_url_key($1), $2, $3, 'crawler', 'retrieved', jsonb_build_object('intel_documents', $4::text))
      ON CONFLICT (url_key) DO UPDATE SET updated_at = doc_documents.updated_at RETURNING id::text AS id`, [url, iv.title, iv.language, iv.intel_id])).rows[0]!;
    const d = await detectContentChange(db, { documentId: doc.id, detectedBy: 'change-scan (Hub crawler)', keepExcerpts: false, language: iv.language,
      from: { versionId: null, checksum: iv.content_hash, ref: `intel_document_versions:${iv.id}`, text: iv.text, fp: null },
      to: { versionId: null, checksum: to.hash, ref: to.ref, text: to.text, fp: null } });
    if (d) { r.content_changes++; r.suggestions += d.suggestions; r.legal_events += d.legal_events; }
  }
  await saveScan(db, st);
  return r;
}

// ------------------------------------------------------------------ routing (dataset handlers) and outcomes
export interface ChangeRouter { dataset: string; route(db: Db, suggestionIds: number[]): Promise<{ proposed: number }> }
const ROUTERS = new Map<string, ChangeRouter>();
export function registerChangeRouter(r: ChangeRouter) { ROUTERS.set(r.dataset, r); }

/** Hands open material suggestions to their dataset's router (Law & Standards: proposals), then marks changes routed. */
export async function routeChanges(db: Db): Promise<{ changes: number; proposed: number }> {
  let proposed = 0;
  for (const [dataset, router] of ROUTERS) {
    const ids = (await db.query<{ id: number }>(`SELECT id::int AS id FROM chg_suggestions WHERE dataset = $1 AND state = 'open' AND material AND proposal_id IS NULL ORDER BY id`, [dataset])).rows.map((x) => x.id);
    if (ids.length) proposed += (await router.route(db, ids)).proposed;
  }
  const changes = (await db.query(`UPDATE chg_changes SET state = 'routed', routed_at = now() WHERE state = 'detected' RETURNING id`)).rows.length;
  await syncOutcomes(db);
  return { changes, proposed };
}
/** A proposal decided in Verify decides its suggestions: approved → applied (with the record version it wrote), rejected → dismissed. */
export async function syncOutcomes(db: Db): Promise<number> {
  return (await db.query(`UPDATE chg_suggestions s SET state = CASE p.status WHEN 'approved' THEN 'applied' WHEN 'rejected' THEN 'dismissed' ELSE 'superseded' END,
      decided_by = coalesce(p.reviewer, 'proposal flow'), decided_at = coalesce(p.decided_at, now()), decision_note = p.decision_note,
      applied_version = CASE WHEN p.status = 'approved' THEN (SELECT max(v.version) FROM rec_versions v WHERE v.subject_type = s.subject_type AND v.subject_id = s.subject_id) END
    FROM intel_proposals p WHERE p.id = s.proposal_id AND s.state = 'proposed' AND p.status IN ('approved','rejected','superseded') RETURNING s.id`)).rows.length;
}

export class DecisionError extends Error { constructor(public code: string, m: string) { super(m); } }
/**
 * A person decides a suggestion that is not in the proposal flow. "Applied" means the person made the change in the
 * record's own editor (versioned there): it is accepted only when the record has a version newer than the suggestion,
 * and keeps that version's number. "Dismissed" needs a note. Nothing here edits a record.
 */
export async function decideSuggestion(db: Db, id: number, d: { decision: 'applied' | 'dismissed'; note?: string | null; actor: string }) {
  const s = (await db.query<any>(`SELECT * FROM chg_suggestions WHERE id = $1`, [id])).rows[0];
  if (!s) throw new DecisionError('not_found', 'No such suggestion');
  if (s.state !== 'open') throw new DecisionError('decided', s.state === 'proposed' ? 'This suggestion is a proposal: decide it in Verify' : 'Already decided');
  const note = d.note?.trim() || null;
  if (d.decision === 'dismissed' && !note) throw new DecisionError('note_required', 'Say why the suggestion is dismissed');
  let version: number | null = null;
  if (d.decision === 'applied') {
    const v = (await db.query<{ version: number; at: Date }>(`SELECT version, at FROM rec_versions WHERE subject_type = $1 AND subject_id = $2 ORDER BY version DESC LIMIT 1`, [s.subject_type, s.subject_id])).rows[0];
    if (!v || new Date(v.at) <= new Date(s.created_at)) throw new DecisionError('no_new_version', 'Make the change in the record\'s own editor first (it is versioned there); then mark the suggestion applied');
    version = v.version;
  }
  await db.query(`UPDATE chg_suggestions SET state = $2, decided_by = $3, decided_at = now(), decision_note = $4, applied_version = $5 WHERE id = $1`, [id, d.decision, d.actor, note, version]);
  return { id, state: d.decision, applied_version: version };
}

// ------------------------------------------------------------------ reading (admin)
export async function changeSummary(db: Db, datasets: string[]) {
  const one = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows[0];
  return {
    changes: await one(`SELECT count(*)::int AS all, count(*) FILTER (WHERE kind = 'content_changed')::int AS content, count(*) FILTER (WHERE kind = 'unavailable')::int AS unavailable,
      count(*) FILTER (WHERE material)::int AS material, count(*) FILTER (WHERE detected_at > now() - interval '30 days')::int AS last30 FROM chg_changes`),
    suggestions: (await db.query<any>(`SELECT dataset, state, count(*)::int AS n FROM chg_suggestions WHERE dataset = ANY($1::text[]) AND material GROUP BY 1, 2 ORDER BY 1, 2`, [datasets])).rows,
    legal_events: (await db.query<any>(`SELECT event_type, state, count(*)::int AS n FROM chg_legal_events GROUP BY 1, 2 ORDER BY 1, 2`)).rows,
    watches: await one(`SELECT count(*) FILTER (WHERE active)::int AS active, count(*) FILTER (WHERE active AND next_check_at <= now())::int AS due, max(last_checked_at) AS last_checked FROM chg_watches`),
    last_scan: (await db.query<{ value: unknown }>(`SELECT value FROM settings WHERE key = 'changes.scan'`)).rows[0]?.value ?? null,
  };
}
export async function listChanges(db: Db, q: { kind?: string; dataset?: string; page?: string }, datasets: string[]) {
  const params: unknown[] = [datasets];
  const w = [`(c.affected = 0 OR EXISTS (SELECT 1 FROM chg_suggestions s WHERE s.change_id = c.id AND s.dataset = ANY($1::text[])))`];
  if (q.kind && ['content_changed', 'unavailable', 'available_again'].includes(q.kind)) { params.push(q.kind); w.push(`c.kind = $${params.length}`); }
  if (q.dataset) { params.push(q.dataset); w.push(`EXISTS (SELECT 1 FROM chg_suggestions s WHERE s.change_id = c.id AND s.dataset = $${params.length})`); }
  const page = Math.max(1, Math.min(1000, Number(q.page) || 1));
  const items = (await db.query<any>(`SELECT c.id::int AS id, c.kind, c.detected_at, c.detected_by, c.text_basis, c.stats, c.affected, c.material, c.state, c.http_status, d.url, d.title,
      (SELECT count(*)::int FROM chg_suggestions s WHERE s.change_id = c.id AND s.state = 'open' AND s.material) AS open_suggestions
    FROM chg_changes c JOIN doc_documents d ON d.id = c.document_id WHERE ${w.join(' AND ')} ORDER BY c.detected_at DESC, c.id DESC LIMIT 50 OFFSET ${(page - 1) * 50}`, params)).rows;
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM chg_changes c WHERE ${w.join(' AND ')}`, params)).rows[0]!.n);
  return { items, total, page };
}
const TITLE_SQL = `CASE s.subject_type WHEN 'intel_records' THEN (SELECT title FROM intel_records WHERE id::text = s.subject_id) WHEN 'intel_institutions' THEN (SELECT name FROM intel_institutions WHERE id::text = s.subject_id)
  WHEN 'im_cases' THEN (SELECT title FROM im_cases WHERE id = s.subject_id) WHEN 'algo_systems' THEN (SELECT to_jsonb(a)->>'name' FROM algo_systems a WHERE a.id = s.subject_id)
  ELSE (SELECT title FROM obs_records WHERE id = s.subject_id) END`;
export async function changeDetail(db: Db, id: number, datasets: string[]) {
  const c = (await db.query<any>(`SELECT c.*, c.id::int AS id, d.url, d.title, d.source_id, d.licence FROM chg_changes c JOIN doc_documents d ON d.id = c.document_id WHERE c.id = $1`, [id])).rows[0];
  if (!c) return null;
  const suggestions = (await db.query<any>(`SELECT s.*, s.id::int AS id, ${TITLE_SQL} AS subject_title FROM chg_suggestions s WHERE s.change_id = $1 ORDER BY s.material DESC, s.priority, s.id`, [id])).rows;
  const visible = suggestions.filter((s) => datasets.includes(s.dataset)).map((s) => ({ ...s, link: subjectInfo(s.subject_type)?.link(s.subject_id) ?? null }));
  const events = (await db.query<any>(`SELECT * FROM chg_legal_events WHERE change_id = $1 ORDER BY id`, [id])).rows.filter((e) => datasets.includes('law-and-standards'));
  return { change: c, suggestions: visible, hidden_suggestions: suggestions.length - visible.length, legal_events: events };
}
export async function listSuggestions(db: Db, q: { state?: string; dataset?: string; kind?: string; page?: string }, datasets: string[]) {
  const params: unknown[] = [datasets];
  const w = ['s.dataset = ANY($1::text[])', 's.material'];
  const state = ['open', 'proposed', 'applied', 'dismissed', 'superseded'].includes(q.state ?? '') ? q.state : 'open';
  params.push(state); w.push(`s.state = $${params.length}`);
  if (q.dataset) { params.push(q.dataset); w.push(`s.dataset = $${params.length}`); }
  if (q.kind) { params.push(q.kind); w.push(`s.kind = $${params.length}`); }
  const page = Math.max(1, Math.min(1000, Number(q.page) || 1));
  const items = (await db.query<any>(`SELECT s.id::int AS id, s.change_id, s.dataset, s.subject_type, s.subject_id, s.field, s.kind, s.current_value, s.suggested_value, s.old_passage, s.new_passage, s.rule, s.priority,
      s.importance, s.state, s.proposal_id, s.created_at, ${TITLE_SQL} AS subject_title FROM chg_suggestions s WHERE ${w.join(' AND ')} ORDER BY s.priority, s.created_at DESC LIMIT 50 OFFSET ${(page - 1) * 50}`, params)).rows;
  return { items: items.map((s) => ({ ...s, link: subjectInfo(s.subject_type)?.link(s.subject_id) ?? null })), page };
}
