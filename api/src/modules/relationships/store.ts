// M5.1 — one typed relationship layer across every dataset (brief §5; migration 175; docs/INTELLIGENCE.md §9).
//
// Reads the unified view `rel_all` (relationships made in this layer, rel_relationships, plus every existing link table:
// obs_links, dd_links, research_output_links, intel_relationships, intel_record_institutions — which stay where they are)
// and decides proposals. The rules:
//   * Only a PERSON decides (confirm, reject, reopen), always with a reason; a rule or a job can only propose. The
//     database refuses a decided rel_relationships row without a staff account (rel_decided_by_a_person) and an
//     obs_links confirmation without a person (migration 075).
//   * A decision on an existing link is carried out on its own table, the way its own screen does it (observatory links
//     through the scaffold's decideLink: trail and record version; research output links: decided_by, decided_at, note).
//     dd_links (duplicate review), intel_relationships and intel_record_institutions are decided in their own screens
//     (duplicate review, the Law & Standards record editor): listed here, not decided here.
//   * Every decision taken here is in rel_decisions (append-only) with a snapshot of what was decided.
//   * Batches only for LOW-RISK RULE-BASED proposals (risk 'low': a link to the record an observatory record was created
//     from, or a structured field of an official register), at most `publication.batch_max_low_risk` at once; a batch is
//     all or nothing.
// No AI anywhere; nothing here is public (the public related-records list reads confirmed links only, intelligence/related.ts).
import { randomUUID } from 'node:crypto';
import type { Db } from '../../db.js';
import { observatory } from '../observatory/registry.js';
import { decideLinkIn, type Actor } from '../observatory/store.js';
import { syncCanonicalSystems } from './canonical.js';

export class RelError extends Error {
  constructor(public code: string, public status: 400 | 403 | 404 | 409, message?: string, public extra: Record<string, unknown> = {}) { super(message ?? code); }
}

export const END_TYPES = ['im_cases', 'intel_records', 'intel_institutions', 'algo_systems', 'obs_records', 'research_outputs', 'ent_entities'] as const;
export const ORIGINS = ['rel_relationships', 'obs_links', 'dd_links', 'research_output_links', 'intel_relationships', 'intel_record_institutions'] as const;
export const DECIDED_IN: Record<string, string> = {
  dd_links: 'Duplicate review (Sources & datasets → Duplicates)',
  intel_relationships: 'the Law & Standards record editor',
  intel_record_institutions: 'the Law & Standards record editor',
};
/** The admin area that holds a record of each end type (a person sees a relationship only when both ends are theirs). */
export const AREA_OF_END: Record<string, string> = { im_cases: 'incidents', intel_records: 'hub', intel_institutions: 'hub', algo_systems: 'hub', obs_records: 'observatories', research_outputs: 'experiments', ent_entities: 'sources' };
const AREA_SQL = (col: string) => `CASE ${col} ${Object.entries(AREA_OF_END).map(([t, a]) => `WHEN '${t}' THEN '${a}'`).join(' ')} ELSE 'admin' END`;

export interface RelRow {
  key: string; origin: string; origin_id: string; relation: string; native_relation: string; directed: boolean;
  from_type: string; from_id: string; to_type: string; to_id: string; basis: 'rule' | 'person'; basis_detail: string; risk: 'low' | 'standard';
  status: 'proposed' | 'confirmed' | 'rejected'; proposed_by: string; proposed_at: string; decided_by: string | null; decided_at: string | null; decision_reason: string | null;
  note: string | null; document_id: string | null; decidable_here: boolean; gone: boolean;
}
export interface EndInfo { type: string; id: string; exists: boolean; title: string; dataset: string | null; country: string | null; state: string | null; public: boolean; link: string; facts: Record<string, unknown> }

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
const row = (r: any): RelRow => ({ ...r, proposed_at: iso(r.proposed_at)!, decided_at: iso(r.decided_at) });
const KEY = /^(rel|obs|rol|ilr|iri|dd):[A-Za-z0-9_:.\-]{1,300}$/;

// ------------------------------------------------------------------ the two ends of a relationship

/** Title, dataset, state and the key facts of every end (admin view: records not public are included, marked). */
export async function endsInfo(db: Db, refs: { type: string; id: string }[]): Promise<Map<string, EndInfo>> {
  const out = new Map<string, EndInfo>();
  const ids = (t: string) => [...new Set(refs.filter((r) => r.type === t).map((r) => r.id))];
  const put = (type: string, rows: any[], f: (r: any) => Omit<EndInfo, 'type' | 'id' | 'exists'>) => { for (const r of rows) out.set(`${type}|${r.id}`, { type, id: String(r.id), exists: true, ...f(r) }); };
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let x = ids('im_cases');
  if (x.length) put('im_cases', (await db.query(`SELECT id, title, country, state, deployer, date_key FROM im_cases WHERE id = ANY($1::text[])`, [x])).rows,
    (r) => ({ title: r.title, dataset: 'incident-map', country: r.country, state: r.state, public: r.state === 'published', link: '#/incident-map', facts: { deployer: r.deployer, date: r.date_key } }));
  x = ids('intel_records').filter((v) => UUID.test(v));
  if (x.length) put('intel_records', (await db.query(`SELECT id::text AS id, title, country, state, kind, status, deleted_at, merged_into FROM intel_records WHERE id = ANY($1::uuid[])`, [x])).rows,
    (r) => ({ title: r.title, dataset: 'law-and-standards', country: r.country, state: r.state, public: r.state === 'published' && !r.deleted_at && !r.merged_into, link: `#/hub/records/${r.id}`, facts: { kind: r.kind, status: r.status } }));
  x = ids('intel_institutions').filter((v) => UUID.test(v));
  if (x.length) put('intel_institutions', (await db.query(`SELECT id::text AS id, name, country, state, type FROM intel_institutions WHERE id = ANY($1::uuid[])`, [x])).rows,
    (r) => ({ title: r.name, dataset: 'law-and-standards', country: r.country, state: r.state, public: r.state === 'published', link: '#/hub/directory', facts: { type: r.type } }));
  x = ids('algo_systems');
  if (x.length) put('algo_systems', (await db.query(`SELECT id, coalesce(name_en, name_original) AS title, name_original, jurisdiction, public_body, developer, source_id, entry_url, hidden_at, withdrawn_at FROM algo_systems WHERE id = ANY($1::text[])`, [x])).rows,
    (r) => ({ title: r.title, dataset: 'algorithm-register', country: r.jurisdiction, state: r.withdrawn_at ? 'withdrawn' : r.hidden_at ? 'hidden' : 'listed', public: !r.hidden_at && !r.withdrawn_at, link: '#/hub/register',
      facts: { name_original: r.name_original, public_body: r.public_body, developer: r.developer, source: r.source_id, entry_url: r.entry_url } }));
  x = ids('obs_records');
  if (x.length) put('obs_records', (await db.query(`SELECT id, dataset, title, country, state, date_key FROM obs_records WHERE id = ANY($1::text[])`, [x])).rows,
    (r) => ({ title: r.title, dataset: r.dataset, country: r.country, state: r.state, public: r.state === 'published', link: `#/observatory/${observatory(r.dataset)?.slug ?? r.dataset}/record/${r.id}`, facts: { date: r.date_key } }));
  x = ids('research_outputs').filter((v) => UUID.test(v));
  if (x.length) put('research_outputs', (await db.query(`SELECT id::text AS id, title, kind, status AS state FROM research_outputs WHERE id = ANY($1::uuid[])`, [x])).rows,
    (r) => ({ title: r.title, dataset: null, country: null, state: r.state, public: false, link: '#/research-outputs', facts: { kind: r.kind } }));
  x = ids('ent_entities');
  if (x.length) put('ent_entities', (await db.query(`SELECT id, name, type, country, status, merged_into FROM ent_entities WHERE id = ANY($1::text[])`, [x])).rows,
    (r) => ({ title: r.name, dataset: null, country: r.country, state: r.status, public: false, link: `#/entities/${r.id}`, facts: { type: r.type, merged_into: r.merged_into } }));
  for (const r of refs) if (!out.has(`${r.type}|${r.id}`)) out.set(`${r.type}|${r.id}`, { type: r.type, id: r.id, exists: false, title: `${r.id} (not found)`, dataset: null, country: null, state: null, public: false, link: '', facts: {} });
  return out;
}

// ------------------------------------------------------------------ reading

const FILTERS = ['status', 'origin', 'relation', 'basis', 'risk', 'type', 'q', 'gone', 'page', 'pageSize'] as const;
export type ListQuery = Partial<Record<typeof FILTERS[number], string>>;

/** The review list: proposals by default (gone proposals left out), both ends in the person's areas. */
export async function listRelationships(db: Db, q: ListQuery, areas: string[]) {
  const where: string[] = [`(${AREA_SQL('r.from_type')}) = ANY($1::text[])`, `(${AREA_SQL('r.to_type')}) = ANY($1::text[])`];
  const params: unknown[] = [areas];
  const add = (sql: (n: number) => string, v: unknown) => { params.push(v); where.push(sql(params.length)); };
  const status = q.status && ['proposed', 'confirmed', 'rejected', 'all'].includes(q.status) ? q.status : 'proposed';
  if (status !== 'all') add((n) => `r.status = $${n}`, status);
  if (q.gone !== '1') where.push('NOT r.gone');
  if (q.origin && (ORIGINS as readonly string[]).includes(q.origin)) add((n) => `r.origin = $${n}`, q.origin);
  if (q.relation && /^[A-Z_]{2,40}$/.test(q.relation)) add((n) => `(r.relation = $${n} OR r.native_relation = $${n})`, q.relation);
  if (q.basis === 'rule' || q.basis === 'person') add((n) => `r.basis = $${n}`, q.basis);
  if (q.risk === 'low' || q.risk === 'standard') add((n) => `r.risk = $${n}`, q.risk);
  if (q.type && (END_TYPES as readonly string[]).includes(q.type)) add((n) => `(r.from_type = $${n} OR r.to_type = $${n})`, q.type);
  if (q.q && q.q.trim()) add((n) => `(r.from_id = $${n} OR r.to_id = $${n} OR r.key = $${n})`, q.q.trim());
  const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || 50));
  const page = Math.max(1, Number(q.page) || 1);
  const w = where.join(' AND ');
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM rel_all r WHERE ${w}`, params)).rows[0]!.n;
  const rows = (await db.query<any>(`SELECT r.* FROM rel_all r WHERE ${w} ORDER BY r.proposed_at DESC, r.key LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, params)).rows.map(row);
  const ends = await endsInfo(db, rows.flatMap((r) => [{ type: r.from_type, id: r.from_id }, { type: r.to_type, id: r.to_id }]));
  const types = await relTypes(db);
  return {
    items: rows.map((r) => ({ ...r, label: types.get(r.relation)?.label ?? r.relation, from: ends.get(`${r.from_type}|${r.from_id}`), to: ends.get(`${r.to_type}|${r.to_id}`),
      decided_in: r.decidable_here ? null : DECIDED_IN[r.origin] ?? null, batchable: r.decidable_here && r.status === 'proposed' && r.basis === 'rule' && r.risk === 'low' && !r.gone })),
    total, page, pageSize, status,
  };
}

export async function relTypes(db: Db) {
  const rows = (await db.query<any>(`SELECT code, in_brief, family, family_reverse, is_symmetric, label, inverse_label, description FROM rel_types ORDER BY in_brief DESC, code`)).rows;
  return new Map(rows.map((r) => [r.code as string, r]));
}

/** Counts by origin, relation, basis, risk and status (everything, not only the person's areas: numbers only). */
export async function summaryOf(db: Db, areas: string[]) {
  const counts = (await db.query<any>(`SELECT r.origin, r.relation, r.basis, r.risk, r.status, r.gone, count(*)::int AS n FROM rel_all r
      WHERE (${AREA_SQL('r.from_type')}) = ANY($1::text[]) AND (${AREA_SQL('r.to_type')}) = ANY($1::text[]) GROUP BY 1,2,3,4,5,6 ORDER BY 1,2,3,4,5,6`, [areas])).rows;
  return { counts, types: [...(await relTypes(db)).values()], origins: ORIGINS, decided_in: DECIDED_IN };
}

export async function getRow(db: Db, key: string): Promise<RelRow | null> {
  if (!KEY.test(key)) return null;
  const r = (await db.query<any>(`SELECT * FROM rel_all WHERE key = $1`, [key])).rows[0];
  return r ? row(r) : null;
}

/** Evidence of one relationship, for the side-by-side view: what the origin records, and each end's own source entries. */
export async function evidenceOf(db: Db, r: RelRow) {
  const items: { kind: string; side: 'relationship' | 'from' | 'to'; what: string; url?: string | null; title?: string | null; quotation?: string | null; location?: string | null; document_id?: string | null; claim_id?: number | null }[] = [];
  if (r.origin === 'rel_relationships') {
    for (const e of (await db.query<any>(`SELECT e.*, d.url AS doc_url, d.title AS doc_title, p.text AS passage, c.quote AS claim_quote, c.url AS claim_url FROM rel_evidence e
        LEFT JOIN doc_documents d ON d.id = e.document_id LEFT JOIN doc_passages p ON p.id = e.passage_id LEFT JOIN ev_claims c ON c.id = e.claim_id WHERE e.relationship_id = $1 ORDER BY e.id`, [Number(r.origin_id)])).rows)
      items.push({ kind: 'evidence', side: 'relationship', what: e.what, url: e.url ?? e.doc_url ?? e.claim_url, title: e.doc_title, quotation: e.quotation ?? e.passage ?? e.claim_quote, location: e.location, document_id: e.document_id, claim_id: e.claim_id == null ? null : Number(e.claim_id) });
  }
  if (r.origin === 'research_output_links' && r.basis === 'rule') items.push({ kind: 'rule', side: 'relationship', what: `Matched by the rule: ${r.basis_detail}` });
  if (r.origin === 'dd_links') {
    const c = (await db.query<any>(`SELECT c.score, c.reasons, c.decided_by, c.decision_note FROM dd_candidates c JOIN dd_links k ON k.candidate_id = c.id WHERE k.subject_type || ':' || k.left_id || ':' || k.right_id = $1`, [r.origin_id])).rows[0];
    if (c) items.push({ kind: 'rule', side: 'relationship', what: `Duplicate review pair, score ${Number(c.score).toFixed(2)}: ${(c.reasons ?? []).map((x: any) => `${x.label} (${x.weight > 0 ? '+' : ''}${x.weight})`).join('; ')}` });
  }
  if (r.document_id) {
    const d = (await db.query<any>(`SELECT id::text AS id, url, title, publisher FROM doc_documents WHERE id = $1`, [r.document_id])).rows[0];
    if (d) items.push({ kind: 'shared_document', side: 'relationship', what: 'The document the link rests on', url: d.url, title: d.title ?? d.publisher, document_id: d.id });
  }
  // Each end's own sources that cite the shared document (or, without one, its first sources), quoted as recorded.
  for (const side of ['from', 'to'] as const) {
    const type = side === 'from' ? r.from_type : r.to_type, id = side === 'from' ? r.from_id : r.to_id;
    if (type === 'obs_records') {
      for (const s of (await db.query<any>(`SELECT url, title, quote, supports FROM obs_sources WHERE record_id = $1 ORDER BY (document_id IS NOT DISTINCT FROM $2::uuid) DESC, position LIMIT 3`, [id, r.document_id])).rows)
        items.push({ kind: 'source', side, what: s.supports ?? 'Source of the record', url: s.url, title: s.title, quotation: s.quote });
    } else if (type === 'im_cases') {
      for (const s of (await db.query<any>(`SELECT url, title, quote FROM im_sources WHERE case_id = $1 ORDER BY (aip_url_key(url) = (SELECT aip_url_key(d.url) FROM doc_documents d WHERE d.id = $2::uuid)) DESC NULLS LAST, id LIMIT 3`, [id, r.document_id])).rows)
        items.push({ kind: 'source', side, what: 'Source of the case', url: s.url, title: s.title, quotation: s.quote });
    } else if (type === 'algo_systems') {
      const a = (await db.query<any>(`SELECT entry_url, source_id, public_body, developer FROM algo_systems WHERE id = $1`, [id])).rows[0];
      if (a) items.push({ kind: 'source', side, what: `Entry of the official register ${a.source_id} (public body: ${a.public_body ?? 'not stated'}; developer: ${a.developer ?? 'not stated'})`, url: a.entry_url });
    } else if (type === 'intel_records') {
      for (const s of (await db.query<any>(`SELECT url, quote FROM intel_evidence WHERE record_id::text = $1 ORDER BY id LIMIT 2`, [id])).rows)
        items.push({ kind: 'source', side, what: 'Evidence of the record', url: s.url, quotation: s.quote });
    }
  }
  return items;
}

export async function detailOf(db: Db, key: string, areas: string[]) {
  const r = await getRow(db, key);
  if (!r || !areas.includes(AREA_OF_END[r.from_type] ?? 'admin') || !areas.includes(AREA_OF_END[r.to_type] ?? 'admin')) return null;
  const ends = await endsInfo(db, [{ type: r.from_type, id: r.from_id }, { type: r.to_type, id: r.to_id }]);
  const t = (await relTypes(db)).get(r.relation);
  const decisions = (await db.query<any>(`SELECT decision, reason, decided_by, batch_id, decided_at FROM rel_decisions WHERE rel_key = $1 ORDER BY id DESC`, [key])).rows.map((d) => ({ ...d, decided_at: iso(d.decided_at) }));
  return { relationship: { ...r, label: t?.label ?? r.relation, inverse_label: t?.inverse_label ?? r.relation, family: t?.family ?? null, decided_in: r.decidable_here ? null : DECIDED_IN[r.origin] ?? null },
    from: ends.get(`${r.from_type}|${r.from_id}`), to: ends.get(`${r.to_type}|${r.to_id}`), evidence: await evidenceOf(db, r), decisions };
}

// ------------------------------------------------------------------ deciding

export type Decision = 'confirmed' | 'rejected' | 'reopened';
export interface Person { name: string; staffId: string }

async function snapshot(db: Db, r: RelRow) {
  const ends = await endsInfo(db, [{ type: r.from_type, id: r.from_id }, { type: r.to_type, id: r.to_id }]);
  const ev = await evidenceOf(db, r);
  const e = (t: string, id: string) => { const x = ends.get(`${t}|${id}`)!; return { type: t, id, title: x.title, state: x.state }; };
  return { relation: r.relation, native_relation: r.native_relation, from: e(r.from_type, r.from_id), to: e(r.to_type, r.to_id), basis: r.basis, basis_detail: r.basis_detail, risk: r.risk, status_before: r.status,
    evidence: ev.slice(0, 10).map((x) => ({ kind: x.kind, side: x.side, what: x.what, url: x.url ?? null })) };
}

/** One decision, in the caller's transaction. Throws RelError for a refused one. */
async function decideIn(db: Db, r: RelRow, decision: Decision, reason: string, who: Person, batchId: string | null) {
  if (!r.decidable_here) throw new RelError('decided_elsewhere', 409, `This link is decided in ${DECIDED_IN[r.origin] ?? 'its own screen'}.`);
  if (decision === 'reopened' ? r.status === 'proposed' : r.status !== 'proposed') throw new RelError('wrong_state', 409, decision === 'reopened' ? 'This relationship is still proposed.' : 'Only a proposed relationship can be confirmed or rejected.');
  if (r.gone && decision === 'confirmed') throw new RelError('gone', 409, 'The rule no longer proposes this relationship (its source changed); it cannot be confirmed.');
  const snap = await snapshot(db, r);
  const to = decision === 'reopened' ? 'proposed' : decision;
  if (r.origin === 'rel_relationships') {
    await db.query(to === 'proposed'
      ? `UPDATE rel_relationships SET status = 'proposed', decided_by = NULL, decided_by_staff = NULL, decided_at = NULL, decision_reason = NULL, updated_at = now() WHERE id = $1`
      : `UPDATE rel_relationships SET status = $2, decided_by = $3, decided_by_staff = $4, decided_at = now(), decision_reason = $5, updated_at = now() WHERE id = $1 AND status = 'proposed'`,
    to === 'proposed' ? [Number(r.origin_id)] : [Number(r.origin_id), to, who.name, who.staffId, reason]);
  } else if (r.origin === 'obs_links') {
    const ds = (await db.query<{ dataset: string }>(`SELECT dataset FROM obs_records WHERE id = $1`, [r.from_id])).rows[0]?.dataset;
    const d = ds ? observatory(ds) : null;
    if (!d) throw new RelError('not_found', 404, 'The observatory of this record is not loaded.');
    const actor: Actor = { name: who.name, kind: 'person', staffId: who.staffId };
    const res = await decideLinkIn(db, d, r.from_id, Number(r.origin_id), decision, actor, reason);
    if (!res) throw new RelError('not_found', 404);
  } else if (r.origin === 'research_output_links') {
    await db.query(to === 'proposed'
      ? `UPDATE research_output_links SET state = 'proposed', decided_by = NULL, decided_at = NULL, decision_note = NULL WHERE id = $1`
      : `UPDATE research_output_links SET state = $2, decided_by = $3, decided_at = now(), decision_note = $4 WHERE id = $1 AND state = 'proposed'`,
    to === 'proposed' ? [Number(r.origin_id)] : [Number(r.origin_id), to, who.name, reason.slice(0, 1000)]);
  }
  await db.query(`INSERT INTO rel_decisions (rel_key, origin, decision, reason, decided_by, decided_by_staff, batch_id, snapshot) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [r.key, r.origin, decision, reason, who.name, who.staffId, batchId, JSON.stringify(snap)]);
  if (r.relation === 'SAME_SYSTEM') await syncCanonicalSystems(db, who.name);
  return { key: r.key, from: r.status, to };
}

const cleanReason = (s: unknown) => (typeof s === 'string' ? s.trim().slice(0, 2000) : '');

export async function decide(outer: Db, key: string, decision: Decision, reason: unknown, who: Person) {
  const why = cleanReason(reason);
  if (!why) throw new RelError('reason_required', 400, 'Every decision needs a reason.');
  if (!who.staffId) throw new RelError('person_required', 403, 'Only a signed-in person can decide.');
  return outer.transaction(async (db) => {
    const r = await getRow(db, key);
    if (!r) throw new RelError('not_found', 404);
    return decideIn(db, r, decision, why, who, null);
  });
}

/** A batch of LOW-RISK RULE-BASED proposals, all or nothing, at most `limit`. */
export async function decideBatch(outer: Db, keys: string[], decision: 'confirmed' | 'rejected', reason: unknown, who: Person, limit: number, areasEdit: string[]) {
  const why = cleanReason(reason);
  if (!why) throw new RelError('reason_required', 400, 'Every decision needs a reason.');
  const list = [...new Set(keys)];
  if (!list.length) throw new RelError('empty', 400, 'Choose at least one relationship.');
  if (list.length > limit) throw new RelError('batch_too_large', 400, `At most ${limit} relationships at once (configuration centre: publication.batch_max_low_risk).`, { limit });
  const batchId = randomUUID();
  return outer.transaction(async (db) => {
    const refused: { key: string; why: string }[] = [];
    const rows: RelRow[] = [];
    for (const k of list) {
      const r = await getRow(db, k);
      if (!r) { refused.push({ key: k, why: 'not found' }); continue; }
      if (!areasEdit.includes(AREA_OF_END[r.from_type] ?? 'admin') || !areasEdit.includes(AREA_OF_END[r.to_type] ?? 'admin')) refused.push({ key: k, why: 'needs the edit right of both records’ areas' });
      else if (!r.decidable_here) refused.push({ key: k, why: `decided in ${DECIDED_IN[r.origin]}` });
      else if (r.status !== 'proposed' || r.gone) refused.push({ key: k, why: 'not an open proposal' });
      else if (r.basis !== 'rule' || r.risk !== 'low') refused.push({ key: k, why: 'not a low-risk rule-based proposal: decide it on its own' });
      else rows.push(r);
    }
    if (refused.length) throw new RelError('batch_refused', 400, 'Nothing was decided: some relationships cannot be decided in a batch.', { refused });
    const done = [];
    for (const r of rows) done.push(await decideIn(db, r, decision, why, who, batchId));
    return { batch_id: batchId, decided: done.length, items: done };
  });
}

// ------------------------------------------------------------------ a person proposes a relationship

export interface NewRelationship { relation: string; from_type: string; from_id: string; to_type: string; to_id: string; note?: string | null;
  evidence: { url?: string | null; document_id?: string | null; claim_id?: number | null; quotation?: string | null; location?: string | null; what: string }[] }

export async function proposeByPerson(outer: Db, input: NewRelationship, who: Person, areasEdit: string[]) {
  const t = (await relTypes(outer)).get(input.relation);
  if (!t) throw new RelError('invalid', 400, 'Unknown relation type.');
  if (!(END_TYPES as readonly string[]).includes(input.from_type) || !(END_TYPES as readonly string[]).includes(input.to_type)) throw new RelError('invalid', 400, 'Unknown record type.');
  if (!areasEdit.includes(AREA_OF_END[input.from_type]!) || !areasEdit.includes(AREA_OF_END[input.to_type]!)) throw new RelError('forbidden', 403, 'Proposing needs the edit right of both records’ areas.');
  const ev = (input.evidence ?? []).filter((e) => e && typeof e.what === 'string' && e.what.trim() && (e.url || e.document_id || e.claim_id || e.quotation));
  if (!ev.length) throw new RelError('evidence_required', 400, 'A relationship needs evidence: a source address, document or claim, with what it shows. Being mentioned together is not a relationship.');
  let a = { type: input.from_type, id: String(input.from_id).trim() }, b = { type: input.to_type, id: String(input.to_id).trim() };
  if (a.type === b.type && a.id === b.id) throw new RelError('invalid', 400, 'A record cannot be related to itself.');
  const ends = await endsInfo(outer, [a, b]);
  for (const e of [a, b]) if (!ends.get(`${e.type}|${e.id}`)?.exists) throw new RelError('invalid', 400, `${e.type} ${e.id} does not exist.`);
  if (t.is_symmetric && `${a.type}|${a.id}` > `${b.type}|${b.id}`) [a, b] = [b, a];
  return outer.transaction(async (db) => {
    const r = (await db.query<{ id: string }>(`INSERT INTO rel_relationships (relation, from_type, from_id, to_type, to_id, directed, basis, risk, note, proposed_by)
        VALUES ($1,$2,$3,$4,$5,$6,'person','standard',$7,$8) ON CONFLICT (relation, from_type, from_id, to_type, to_id) DO NOTHING RETURNING id::text AS id`,
      [input.relation, a.type, a.id, b.type, b.id, !t.is_symmetric, input.note?.toString().slice(0, 2000) ?? null, who.name])).rows[0];
    if (!r) throw new RelError('exists', 409, 'This relationship is already recorded.');
    for (const e of ev.slice(0, 20)) await db.query(`INSERT INTO rel_evidence (relationship_id, document_id, claim_id, url, quotation, location, what, added_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [Number(r.id), e.document_id ?? null, e.claim_id ?? null, e.url?.toString().slice(0, 2000) ?? null, e.quotation?.toString().slice(0, 4000) ?? null, e.location?.toString().slice(0, 300) ?? null, e.what.trim().slice(0, 1000), who.name]);
    return { key: `rel:${r.id}` };
  });
}
