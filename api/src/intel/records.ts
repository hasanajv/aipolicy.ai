// Records: the only way verified intelligence is written.
//   - every change writes a version (snapshot + field-by-field changes + reason + evidence + actor); nothing is
//     overwritten silently and any version can be restored;
//   - approving a proposal creates or updates the record, stores its evidence, milestones, provisions and relationships,
//     links its institution, and writes a development (and one for every change of legal status);
//   - automatic publication only through rules an administrator switched on (settings "intel.rules"), never for
//     proposals that carry review reasons such as a new legal instrument or a change of status.
import type { Db } from '../db.js';
import { DEVELOPMENT_CATEGORIES, LEGAL_STATUSES, statusesFor, type Kind } from './taxonomy.js';
import { enqueue } from './queue.js';
import { recordVersion } from '../modules/publishing/versions.js';
import { monthlyGate } from '../modules/publishing/monthly-gate.js';

export const EDITABLE = ['kind', 'subtype', 'country', 'institution_id', 'title', 'original_title', 'original_language', 'title_machine_translated', 'status', 'ai_relation', 'binding',
  'announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'enforcement_on', 'ends_on', 'scope', 'regulated_entities', 'technologies', 'risk_classification',
  'main_obligations', 'transparency', 'human_oversight', 'data_governance', 'accountability', 'rights_implications', 'penalties', 'f_risk_based', 'f_transparency', 'f_human_oversight',
  'f_data_governance', 'f_accountability', 'f_rights', 'f_penalties', 'f_public_sector', 'f_sandbox', 'objectives', 'budget', 'budget_amount', 'budget_currency', 'responsibilities',
  'speaker', 'position_type', 'main_positions', 'summary', 'summary_detail', 'key_provisions', 'implications', 'analysis_origin', 'sectors', 'themes', 'tags', 'official_url', 'gazette_ref'] as const;
/** Institution fields an update proposal may change (M2.7). */
export const INSTITUTION_FIELDS = ['name', 'original_name', 'type', 'mandate', 'legal_basis', 'responsibilities', 'supervisory_powers', 'enforcement_powers', 'powers_note', 'website', 'established_on', 'status'] as const;
const ARRAYS = new Set(['regulated_entities', 'technologies', 'sectors', 'themes', 'tags']);
const ANALYSIS = new Set(['summary', 'summary_detail', 'key_provisions', 'implications']);

interface RulesConfig { enabled: boolean; minConfidence: 'high' | 'medium'; grades: string[]; allowReviewReasons: boolean }
export async function autoRules(db: Db): Promise<RulesConfig> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'intel.rules'`)).rows[0]?.value ?? {};
  return { enabled: !!v.autoPublish, minConfidence: v.minConfidence === 'medium' ? 'medium' : 'high', grades: Array.isArray(v.grades) && v.grades.length ? v.grades : ['A'], allowReviewReasons: false };
}
/** Explicit, documented criteria. Proposals with any review reason (new law, status change, low confidence …) always go to a person. */
export function passesAutoRules(r: RulesConfig, p: { confidence: string; grade: string | null; reasons: string[] }) {
  if (!r.enabled || p.reasons.length) return false;
  if (r.minConfidence === 'high' && p.confidence !== 'high') return false;
  if (p.confidence === 'low') return false;
  return !!p.grade && r.grades.includes(p.grade);
}

const snapshot = async (db: Db, id: string) => {
  const row = (await db.query<any>('SELECT * FROM intel_records WHERE id = $1', [id])).rows[0];
  if (row) delete row.search;
  return row;
};

async function writeVersion(db: Db, id: string, changes: { field: string; from: unknown; to: unknown }[], o: { actor: string; reason: string; proposalId?: string | null; evidenceIds?: number[]; verification?: string | null }) {
  const snap = await snapshot(db, id);
  await db.query(`INSERT INTO intel_record_versions (record_id, version, snapshot, changes, reason, evidence_ids, proposal_id, actor, verification) VALUES ($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7,$8,$9)`,
    [id, snap.version, JSON.stringify(snap), JSON.stringify(changes), o.reason, o.evidenceIds ?? [], o.proposalId ?? null, o.actor, o.verification ?? null]);
  await recordVersion(db, 'intel_records', id, { by: o.actor, reason: o.reason, origin: 'intel.records' });   // shared record versions (M1.11)
}

function clean(patch: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const k of EDITABLE) if (k in patch) out[k] = ARRAYS.has(k) ? (Array.isArray(patch[k]) ? patch[k] : []) : patch[k] === '' ? null : patch[k];
  if (out.status && out.kind && !(statusesFor(out.kind as Kind) as Record<string, string>)[out.status as string]) throw Object.assign(new Error(`invalid status "${out.status}" for ${out.kind}`), { code: 'invalid' });
  return out;
}

/** Versioned update of a record (editors and approvals). Returns the changes made. */
export async function updateRecord(db: Db, id: string, patch: Record<string, unknown>, o: { actor: string; reason: string; proposalId?: string | null; evidenceIds?: number[]; verification?: 'human' | 'automatic' | null; editor?: boolean; correction?: boolean }) {
  const cur = await snapshot(db, id);
  if (!cur) throw Object.assign(new Error('not found'), { code: 'not_found' });
  const p = clean({ kind: cur.kind, ...patch });
  if (!patch.kind) delete p.kind;
  if (p.status && !patch.kind && !(statusesFor(cur.kind) as Record<string, string>)[p.status as string]) throw Object.assign(new Error(`invalid status "${p.status}"`), { code: 'invalid' });
  const changes = Object.entries(p).filter(([k, v]) => JSON.stringify(cur[k] ?? null) !== JSON.stringify(v ?? null)).map(([field, to]) => ({ field, from: cur[field] ?? null, to }));
  if (!changes.length && !o.verification) return [];
  if (o.editor && changes.some((c) => ANALYSIS.has(c.field))) p.analysis_origin = cur.analysis_origin === 'ai' ? 'mixed' : cur.analysis_origin;
  const keys = Object.keys(p).filter((k) => changes.some((c) => c.field === k) || k === 'analysis_origin');
  const sets = keys.map((k, i) => `${k} = $${i + 2}`);
  const params: unknown[] = [id, ...keys.map((k) => p[k])];
  if (o.verification) { params.push(o.actor, o.verification); sets.push(`last_verified_at = now(), verified_by = $${params.length - 1}, verification = $${params.length}`); }
  await db.query(`UPDATE intel_records SET ${[...sets, 'version = version + 1', 'updated_at = now()'].join(', ')} WHERE id = $1`, params);
  await writeVersion(db, id, changes, o);
  // A change of legal status found in new evidence is itself a development, dated by the record's date for the new
  // status. Our own correction of a record (an editor's edit, a restored version, a merge, a correction from the
  // primary-source review) is not an event in the world: it is in the record's public history, never in the feed.
  const st = changes.find((c) => c.field === 'status');
  if (st && cur.state === 'published' && !o.editor && !o.correction) { const rec = { ...cur, ...p, id }; await addDevelopment(db, rec, { category: 'status_change', headline: `${cur.title}: ${labelOf(cur.kind, st.from as string)} → ${labelOf(cur.kind, st.to as string)}`,
    event_on: cur.kind === 'legal' ? rec[STATUS_DATE[st.to as string] ?? ''] ?? null : null, actor: o.actor }); }
  await enqueue(db, { type: 'embed', record_id: id, priority: 8 });
  return changes;
}
/** The date column that records when a legal instrument reached a status. */
const STATUS_DATE: Record<string, string> = { announced: 'announced_on', introduced: 'introduced_on', adopted: 'adopted_on', published: 'published_on', in_force: 'in_force_on', partially_applicable: 'in_force_on',
  fully_applicable: 'applicable_on', repealed: 'ends_on', withdrawn: 'ends_on', superseded: 'ends_on', vetoed: 'ends_on', rejected: 'ends_on', lapsed: 'ends_on' };
const labelOf = (kind: string, s: string | null) => (s ? (statusesFor(kind as Kind) as Record<string, string>)[s] ?? s : 'no status');

async function addDevelopment(db: Db, rec: any, d: { category: string; headline: string; event_on?: string | null; summary?: string | null; significance?: number; actor: string; source_url?: string | null; document_id?: string | null; grade?: string | null }) {
  const sig = d.significance ?? (rec.kind === 'legal' && rec.ai_relation === 'ai_specific' && d.category !== 'implementation' ? 3 : 2);
  await db.query(`INSERT INTO intel_developments (headline, country, category, institution_id, event_on, published_on, summary, significance, status_after, record_id, document_id, source_url, source_title, grade, confidence, state, sectors, verified_by, last_checked_at, published_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,now(),CASE WHEN $16 = 'published' THEN now() END)`,
    [d.headline.slice(0, 300), rec.country, d.category in DEVELOPMENT_CATEGORIES ? d.category : 'government_announcement', rec.institution_id ?? null, d.event_on ?? null, new Date().toISOString().slice(0, 10),
      d.summary ?? rec.summary ?? null, sig, rec.status ?? null, rec.id, d.document_id ?? null, d.source_url ?? rec.official_url ?? null, null, d.grade ?? rec.evidence_grade ?? null, rec.confidence ?? null,
      rec.state === 'published' ? 'published' : 'verified', rec.sectors ?? [], d.actor]);
}

async function findOrCreateInstitution(db: Db, country: string | null, inst: { name: string; original_name?: string | null; type?: string }, actor: string, verified: boolean) {
  const ex = (await db.query<{ id: string }>(`SELECT id FROM intel_institutions WHERE coalesce(country,'INT') = coalesce($1,'INT') AND (lower(name) = lower($2) OR lower(coalesce(original_name,'')) = lower($3)) AND deleted_at IS NULL LIMIT 1`,
    [country, inst.name, inst.original_name ?? inst.name])).rows[0];
  if (ex) return ex.id;
  const { rows } = await db.query<{ id: string }>(`INSERT INTO intel_institutions (country, name, original_name, type, state, created_by, last_verified_at, verified_by, published_at)
    VALUES ($1,$2,$3,$4,$5,$6,CASE WHEN $7 THEN now() END,CASE WHEN $7 THEN $6 END,CASE WHEN $7 THEN now() END) RETURNING id`,
    [country, inst.name, inst.original_name ?? null, inst.type ?? 'other', verified ? 'published' : 'awaiting_verification', actor, verified]);
  await recordVersion(db, 'intel_institutions', rows[0]!.id, { by: actor, reason: 'Created with a record that names it', origin: 'intel.findOrCreateInstitution' });
  return rows[0]!.id;
}

async function storeEvidence(db: Db, recordId: string | null, institutionId: string | null, proposalId: string, ev: any[], actor: string, automatic: boolean) {
  const ids: number[] = [];
  for (const e of ev) {
    const { rows } = await db.query<{ id: number }>(`INSERT INTO intel_evidence (record_id, institution_id, proposal_id, document_id, field, claim, quote, url, source_title, publisher, grade, published_on, retrieved_at, doc_hash, quote_found, human_verified, verified_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now(),$13,$14,$15,$16) RETURNING id`,
      [recordId, institutionId, proposalId, e.document_id ?? null, e.field, e.claim ?? null, e.quote ?? null, e.url, e.source_title ?? null, e.publisher ?? null, e.grade ?? null, e.published_on ?? null, e.doc_hash ?? null,
        e.quote_found ?? null, !automatic, automatic ? null : actor]);
    ids.push(rows[0]!.id);
  }
  return ids;
}

/** Approve a proposal (optionally with the reviewer's edits). Returns the record or institution id. */
export async function applyProposal(outer: Db, proposalId: string, o: { actor: string; automatic?: boolean; publish?: boolean; edits?: Record<string, unknown>; note?: string }) {
  // One transaction, with the proposal row locked first: two reviewers (or a reviewer and an automatic rule) approving at
  // once cannot both create the record, and a failure halfway leaves nothing behind.
  return outer.transaction(async (db) => {
  await db.query(`SELECT 1 FROM intel_proposals WHERE id = $1 FOR UPDATE`, [proposalId]);
  const p = (await db.query<any>(`SELECT p.*, d.canonical_url AS doc_url, d.grade AS doc_grade FROM intel_proposals p LEFT JOIN intel_documents d ON d.id = p.document_id WHERE p.id = $1`, [proposalId])).rows[0];
  if (!p) throw Object.assign(new Error('not found'), { code: 'not_found' });
  if (p.status !== 'pending' && p.status !== 'needs_research') throw Object.assign(new Error('already decided'), { code: 'decided' });
  const verification = o.automatic ? 'automatic' : 'human';
  const publish = o.publish !== false;
  // A proposal a monthly run brought in is published only once the owner has approved Law & Standards for that run.
  if (publish) await monthlyGate(db, 'law-and-standards', p.id);   // by its run stamp (migration 358)
  const fields = { ...p.fields, ...(o.edits ?? {}) };
  let targetId: string;
  if (p.target_type === 'institution' && p.action === 'update' && p.target_id) {
    // An update of an existing institution (M2.7: institutional changes detected in its official sources): only the
    // listed fields change; the institution's version (M1.11) is written below. Before M2.7 every institution proposal
    // created an institution.
    const f = Object.fromEntries(Object.entries(fields).filter(([k]) => (INSTITUTION_FIELDS as readonly string[]).includes(k)));
    const keys = Object.keys(f);
    const sets = [...keys.map((k, i) => `${k} = $${i + 2}`), 'last_verified_at = now()', `verified_by = $${keys.length + 2}`, 'updated_at = now()'];
    const r = await db.query(`UPDATE intel_institutions SET ${sets.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING id`, [p.target_id, ...keys.map((k) => f[k] ?? null), o.actor]);
    if (!r.rows.length) throw Object.assign(new Error('institution not found'), { code: 'not_found' });
    targetId = p.target_id;
    await storeEvidence(db, null, targetId, p.id, p.evidence, o.actor, !!o.automatic);
  } else if (p.target_type === 'institution') {
    const { rows } = await db.query<{ id: string }>(`INSERT INTO intel_institutions (country, name, original_name, type, mandate, established_on, supervisory_powers, enforcement_powers, website, state, confidence, created_by, last_verified_at, verified_by, published_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now(),$12,CASE WHEN $10 = 'published' THEN now() END) RETURNING id`,
      [p.country, fields.name, fields.original_name ?? null, fields.type ?? 'other', fields.mandate ?? null, fields.established_on ?? null, fields.supervisory_powers ?? 'unknown', fields.enforcement_powers ?? 'unknown',
        fields.website ?? null, publish ? 'published' : 'verified', p.confidence, o.actor]);
    targetId = rows[0]!.id;
    await storeEvidence(db, null, targetId, p.id, p.evidence, o.actor, !!o.automatic);
  } else if (p.action === 'create') {
    const f = clean(fields);
    if (!f.kind || !f.subtype || !f.title) throw Object.assign(new Error('kind, subtype and title are required'), { code: 'invalid' });
    const instId = p.extras?.institution?.name ? await findOrCreateInstitution(db, p.country, p.extras.institution, o.actor, true) : (f.institution_id as string | undefined) ?? null;
    const cols = Object.keys(f).filter((k) => k !== 'institution_id');
    const vals = cols.map((k) => f[k]);
    const grade = (p.evidence as any[]).map((e) => e.grade).filter(Boolean).sort()[0] ?? p.doc_grade ?? null;
    const { rows } = await db.query<{ id: string }>(`INSERT INTO intel_records (${[...cols, 'country', 'institution_id', 'state', 'confidence', 'evidence_grade', 'verification', 'origin', 'last_verified_at', 'verified_by', 'published_at', 'created_by'].join(', ')})
      VALUES (${[...cols.map((_, i) => `$${i + 1}`), ...Array.from({ length: 7 }, (_, i) => `$${cols.length + i + 1}`), 'now()', `$${cols.length + 8}`, publish ? 'now()' : 'NULL', `$${cols.length + 8}`].join(', ')}) RETURNING id`,
      [...vals, p.country, instId, publish ? 'published' : 'verified', p.confidence, grade, verification, o.automatic ? 'pipeline' : (o.edits && Object.keys(o.edits).length ? 'editor' : 'pipeline'), o.actor]);
    targetId = rows[0]!.id;
    if (instId) await db.query(`INSERT INTO intel_record_institutions (record_id, institution_id, role) VALUES ($1,$2,'responsible') ON CONFLICT DO NOTHING`, [targetId, instId]);
    const evIds = await storeEvidence(db, targetId, null, p.id, p.evidence, o.actor, !!o.automatic);
    await writeVersion(db, targetId, Object.entries(f).map(([field, to]) => ({ field, from: null, to })), { actor: o.actor, reason: o.note || 'Created from verified evidence', proposalId: p.id, evidenceIds: evIds, verification });
  } else {
    targetId = p.target_id;
    const evIds = await storeEvidence(db, targetId, null, p.id, p.evidence, o.actor, !!o.automatic);
    await updateRecord(db, targetId, fields, { actor: o.actor, reason: o.note || 'Update from new evidence', proposalId: p.id, evidenceIds: evIds, verification, correction: !!p.extras?.law_review });
    if (publish) await db.query(`UPDATE intel_records SET state = 'published', published_at = coalesce(published_at, now()) WHERE id = $1 AND state IN ('verified','awaiting_verification')`, [targetId]);
  }
  if (p.target_type === 'record') {
    const rec = (await db.query<any>('SELECT * FROM intel_records WHERE id = $1', [targetId])).rows[0];
    const ex = p.extras ?? {};
    for (const m of ex.milestones ?? []) await db.query(`INSERT INTO intel_milestones (record_id, country, kind, title, due_on, status, source_url, state, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [targetId, rec.country, ['entry_into_force', 'applicability', 'compliance_deadline', 'implementation_deadline', 'consultation_close', 'review', 'vote', 'reporting', 'event'].includes(m.kind) ? m.kind : 'other', m.title, m.due_on,
        m.due_on < new Date().toISOString().slice(0, m.due_on.length) ? 'met' : 'scheduled', p.doc_url, rec.state === 'published' ? 'published' : 'verified', o.actor]);
    for (const [i, pr] of (ex.provisions ?? []).entries()) await db.query(`INSERT INTO intel_provisions (record_id, ref, heading, text_original, obligation_type, url, sort) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [targetId, pr.ref, pr.heading ?? null, pr.quote, pr.obligation_type ?? null, p.doc_url, i]);
    for (const r of ex.relationships ?? []) {
      const to = r.target_id ? r.target_id : (await db.query<{ id: string }>(`SELECT id FROM intel_records WHERE id <> $1 AND (lower(title) = lower($2) OR lower(coalesce(original_title,'')) = lower($2)) AND deleted_at IS NULL LIMIT 1`, [targetId, r.target_title])).rows[0]?.id;
      if (to && to !== targetId) await db.query(`INSERT INTO intel_relationships (from_id, to_id, type, note, state, created_by) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`, [targetId, to, r.type, r.target_title, 'published', o.actor]);
    }
    if (ex.development) await addDevelopment(db, rec, { ...ex.development, actor: o.actor, source_url: p.doc_url, document_id: p.document_id, grade: p.doc_grade });
    else if (p.action === 'create' && rec.state === 'published') await addDevelopment(db, rec, { category: rec.kind === 'legal' ? (LEGAL_STATUSES[rec.status]?.group === 'pre' ? 'legislative_proposal' : 'new_legislation') : rec.kind === 'policy' ? 'strategy' : rec.kind === 'consultation' ? 'consultation' : rec.kind === 'court' ? 'court_decision' : rec.kind === 'enforcement' ? 'enforcement' : rec.kind === 'agreement' ? 'international' : rec.kind === 'discussion' ? 'debate' : 'report',
      headline: rec.title, event_on: rec.adopted_on ?? rec.introduced_on ?? rec.published_on ?? rec.announced_on, actor: o.actor, source_url: p.doc_url, document_id: p.document_id, grade: p.doc_grade });
  }
  // The source checks and verification decisions made on the proposal follow it onto the record or institution it
  // became, so the public page shows the same evidence the reviewer saw. Rows are added, never rewritten.
  if (p.verification_outcome) {
    const col = p.target_type === 'institution' ? 'institution_id' : 'record_id';
    const table = p.target_type === 'institution' ? 'intel_institutions' : 'intel_records';
    await db.query(`UPDATE intel_source_checks SET ${col} = $2 WHERE proposal_id = $1 AND ${col} IS NULL`, [p.id, targetId]);
    await db.query(`INSERT INTO intel_record_verifications (run_id, ${col}, outcome, confidence_existence, confidence_status, confidence_implementation, check_ids, supported_fields, unresolved_fields, contradictions, proposed_corrections, summary, needs_human_review, decided_by, created_at)
      SELECT run_id, $2, outcome, confidence_existence, confidence_status, confidence_implementation, check_ids, supported_fields, unresolved_fields, contradictions, proposed_corrections, summary, needs_human_review, decided_by, created_at
      FROM intel_record_verifications WHERE proposal_id = $1 ORDER BY id`, [p.id, targetId]);
    await db.query(`UPDATE ${table} SET verification_outcome = $2, verification_at = $3 WHERE id = $1`, [targetId, p.verification_outcome, p.verification_at]);
  }
  await db.query(`UPDATE intel_proposals SET status = 'approved', reviewer = $2, decision_note = $3, auto = $4, decided_at = now(), target_id = coalesce(target_id, $5) WHERE id = $1`, [p.id, o.actor, o.note ?? null, !!o.automatic, targetId]);
  if (p.document_id) await db.query(`UPDATE intel_documents SET state = $2, record_id = coalesce(record_id, $3) WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM intel_proposals x WHERE x.document_id = $1 AND x.status = 'pending')`, [p.document_id, publish ? 'published' : 'verified', p.target_type === 'record' ? targetId : null]);
  // A record verified from a page an external database (e.g. OECD STIP Compass) pointed to is linked back to that entry.
  if (p.document_id && p.target_type === 'record') await db.query(`UPDATE intel_external_refs SET record_id = coalesce(record_id, $2) WHERE id = (SELECT external_ref_id FROM intel_documents WHERE id = $1)`, [p.document_id, targetId]);
  // Shared record versions (M1.11): the record or institution as it stands after the approval (publication, verification outcome).
  await recordVersion(db, p.target_type === 'institution' ? 'intel_institutions' : 'intel_records', targetId, { by: o.actor, reason: o.note || (o.automatic ? 'Approved by the automatic rules' : 'Approved proposal'), origin: 'intel.applyProposal' });
  return targetId;
  });
}

export async function rejectProposal(db: Db, id: string, actor: string, note: string, status: 'rejected' | 'needs_research' = 'rejected') {
  const p = (await db.query<any>('SELECT * FROM intel_proposals WHERE id = $1', [id])).rows[0];
  if (!p) throw Object.assign(new Error('not found'), { code: 'not_found' });
  if (!['pending', 'needs_research'].includes(p.status)) throw Object.assign(new Error('already decided'), { code: 'decided' });
  await db.query(`UPDATE intel_proposals SET status = $2, reviewer = $3, decision_note = $4, decided_at = CASE WHEN $2 = 'rejected' THEN now() END WHERE id = $1`, [id, status, actor, note]);
  if (p.document_id && status === 'rejected') await db.query(`UPDATE intel_documents SET state = 'rejected' WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM intel_proposals x WHERE x.document_id = $1 AND x.status IN ('pending','approved','needs_research'))`, [p.document_id]);
  if (p.document_id && status === 'needs_research') await enqueue(db, { type: 'process_document', document_id: p.document_id, priority: 2, requested_by: actor });
}

/** Restore a previous version: its values become a new version (history is never rewritten). */
export async function restoreVersion(db: Db, id: string, version: number, actor: string, reason: string) {
  const v = (await db.query<{ snapshot: any }>('SELECT snapshot FROM intel_record_versions WHERE record_id = $1 AND version = $2', [id, version])).rows[0];
  if (!v) throw Object.assign(new Error('version not found'), { code: 'not_found' });
  const patch: Record<string, unknown> = {};
  for (const k of EDITABLE) if (k in v.snapshot) patch[k] = v.snapshot[k];
  return updateRecord(db, id, patch, { actor, reason: `Restored version ${version}: ${reason}`, editor: true });
}

/** Two records that are the same instrument: move everything to `keep`, archive `drop` with a pointer to `keep`. */
export async function mergeRecords(db: Db, keep: string, drop: string, actor: string, reason: string) {
  if (keep === drop) throw Object.assign(new Error('same record'), { code: 'invalid' });
  for (const t of ['intel_evidence', 'intel_provisions', 'intel_targets', 'intel_milestones', 'intel_implementation', 'intel_developments']) await db.query(`UPDATE ${t} SET record_id = $1 WHERE record_id = $2`, [keep, drop]);
  await db.query(`UPDATE intel_documents SET record_id = $1 WHERE record_id = $2`, [keep, drop]);
  await db.query(`UPDATE intel_relationships SET from_id = $1 WHERE from_id = $2 AND to_id <> $1 AND NOT EXISTS (SELECT 1 FROM intel_relationships r WHERE r.from_id = $1 AND r.to_id = intel_relationships.to_id AND r.type = intel_relationships.type)`, [keep, drop]);
  await db.query(`UPDATE intel_relationships SET to_id = $1 WHERE to_id = $2 AND from_id <> $1 AND NOT EXISTS (SELECT 1 FROM intel_relationships r WHERE r.to_id = $1 AND r.from_id = intel_relationships.from_id AND r.type = intel_relationships.type)`, [keep, drop]);
  await db.query(`DELETE FROM intel_relationships WHERE from_id = $1 OR to_id = $1`, [drop]);
  await db.query(`INSERT INTO intel_record_institutions (record_id, institution_id, role) SELECT $1, institution_id, role FROM intel_record_institutions WHERE record_id = $2 ON CONFLICT DO NOTHING`, [keep, drop]);
  await db.query(`UPDATE intel_records SET merged_into = $1, state = 'archived', version = version + 1, updated_at = now() WHERE id = $2`, [keep, drop]);
  await writeVersion(db, drop, [{ field: 'merged_into', from: null, to: keep }, { field: 'state', from: null, to: 'archived' }], { actor, reason: `Merged into ${keep}: ${reason}` });
  await db.query(`UPDATE intel_records SET version = version + 1, updated_at = now() WHERE id = $1`, [keep]);
  await writeVersion(db, keep, [{ field: 'merged', from: drop, to: keep }], { actor, reason: `Merged ${drop} into this record: ${reason}` });
}

/**
 * The editor's individual review of a bulk-published record (M2.6, intel/review.ts): who stands behind the record
 * (`verified_by`, internal) and its verification mode change; no field of the record changes. Versioned like every other
 * change. The version's change list names only the review step, never the person (public history shows the reason).
 */
export async function setEditorReview(db: Db, id: string, o: { actor: string; verifiedBy: string; verification: 'human' | 'automatic' | null; reason: string; from: string; to: string }) {
  const cur = await snapshot(db, id);
  if (!cur) throw Object.assign(new Error('not found'), { code: 'not_found' });
  await db.query(`UPDATE intel_records SET verified_by = $2, verification = $3, version = version + 1, updated_at = now() WHERE id = $1`, [id, o.verifiedBy, o.verification]);
  await writeVersion(db, id, [{ field: 'verification', from: o.from, to: o.to }], { actor: o.actor, reason: o.reason, verification: o.verification });
  return (await db.query<{ version: number }>(`SELECT version FROM intel_records WHERE id = $1`, [id])).rows[0]!.version;
}

export async function setRecordState(db: Db, id: string, state: 'published' | 'verified' | 'archived' | 'rejected' | 'awaiting_verification', actor: string, reason: string) {
  const cur = await snapshot(db, id);
  if (!cur) throw Object.assign(new Error('not found'), { code: 'not_found' });
  if (cur.state === state) return;
  await db.query(`UPDATE intel_records SET state = $2, published_at = CASE WHEN $2 = 'published' THEN coalesce(published_at, now()) ELSE published_at END, version = version + 1, updated_at = now() WHERE id = $1`, [id, state]);
  await writeVersion(db, id, [{ field: 'state', from: cur.state, to: state }], { actor, reason });
}
