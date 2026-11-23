// Duplicate review (M4.9): the list, the side-by-side comparison and a person's decisions on a pair. Never silent:
//
//   same       field-by-field choice; the record kept is changed by its dataset's own write functions (so the record
//              versions, publication events and the dataset's own history follow); the losing record is archived by the
//              same functions and kept as a redirect (dd_redirects). Publication states are respected: a published
//              record is never merged into one that is not published, and the record kept keeps its own state.
//              Algorithm Register: source-level entries stay as their sources publish them; "same" records the pair as
//              one system (dd_links 'same_system').
//   different  remembered; never proposed again.
//   related    dd_links 'related'; both records unchanged.
//   defer / reopen.
// Every decision is a dd_decisions row (and an activity-log entry, written by the admin route).
//
// Canonical entities go through the same flow; their pairs stay in ent_match_candidates and their merge is the
// reversible entity merge of M1.7 (modules/entities/store.ts).
//
// The merge itself of a legacy dataset (Law & Standards, Incident Map) is registered by the admin composition
// (admin/dedup.ts), because shared modules do not call into legacy dataset code (boundary rule R4).
import { z } from 'zod';
import type { Db } from '../../db.js';
import { decideReview, editEntity, EntityError } from '../entities/store.js';
import { observatory } from '../observatory/registry.js';
import { ObservatoryError, loadRecord as loadObs, moveRecord as moveObs, updateRecord as updateObs } from '../observatory/store.js';
import type { Reason } from './engine.js';
import { syncCanonicalSystems } from '../relationships/canonical.js';

export class DedupError extends Error {
  constructor(public readonly code: string, public readonly status: 400 | 403 | 404 | 409 = 400, message?: string, public readonly extra: Record<string, unknown> = {}) { super(message ?? code); }
}
export interface Actor { name: string; staffId?: string | null; admin?: boolean }

// ------------------------------------------------------------------ datasets: fields, admin area, link

interface SubjectDef {
  label: string; table: string; idCast: string;
  /** Admin area whose roles see the pairs (view) and decide them (edit). */
  area: string;
  mode: 'merge' | 'link_only';
  /** Fields shown side by side; `merge` ones may be taken from the losing record. */
  fields: { name: string; label: string; merge?: boolean }[];
  title: (r: any) => string;
  pub: (r: any) => string;
  link: (r: any, dataset: string) => string;
}
const F = (names: string, merge = true) => names.split(' ').map((n) => ({ name: n, label: n.replace(/_/g, ' '), merge }));
export const SUBJECTS: Record<string, SubjectDef> = {
  intel_records: {
    label: 'Law & Standards record', table: 'intel_records', idCast: '::text', area: 'hub', mode: 'merge',
    fields: [...F('title original_title original_language subtype status binding announced_on introduced_on adopted_on published_on in_force_on applicable_on ends_on official_url gazette_ref summary scope'), ...F('kind country state', false)],
    title: (r) => r.title, pub: (r) => (r.state === 'published' ? 'published' : r.state === 'archived' ? 'archived' : 'in_review'), link: (r) => `#/hub/records/${r.id}`,
  },
  im_cases: {
    label: 'Incident Map case', table: 'im_cases', idCast: '', area: 'incidents', mode: 'merge',
    fields: [...F('title case_name summary what_the_system_did place date_start date_key sector system_name system_type deployer deployer_type developer outcome people_affected'), ...F('country legal_status state', false)],
    title: (r) => r.title, pub: (r) => (r.state === 'published' ? 'published' : r.state === 'unpublished' ? 'unpublished' : r.state === 'rejected' ? 'archived' : 'in_review'), link: (r) => `#/incident-map/case/${r.id}`,
  },
  algo_systems: {
    label: 'Algorithm Register entry', table: 'algo_systems', idCast: '', area: 'hub', mode: 'link_only',
    fields: F('name_original name_en jurisdiction public_body source_id entry_url status start_date developer description_original', false),
    title: (r) => r.name_original ?? r.name_en ?? r.id, pub: (r) => (r.hidden_at ? 'unpublished' : r.withdrawn_at ? 'archived' : 'published'), link: () => '#/hub/register',
  },
  obs_records: {
    label: 'Observatory record', table: 'obs_records', idCast: '', area: 'observatories', mode: 'merge',
    fields: [...F('title summary date_key'), ...F('country jurisdiction record_type state key', false)],
    title: (r) => r.title, pub: (r) => r.pub_state ?? r.state, link: (r, dataset) => `#/observatory/${observatory(dataset)?.slug ?? dataset}/record/${r.id}`,
  },
  ent_entities: {
    label: 'Canonical entity', table: 'ent_entities', idCast: '', area: 'sources', mode: 'merge',
    fields: [...F('name'), ...F('type country status confidence origin', false)],
    title: (r) => r.name, pub: (r) => r.status, link: (r) => `#/entities/${r.id}`,
  },
};
/** The admin area of a dataset's pairs. */
export const areaOfDataset = (dataset: string) => (dataset === 'entities' ? 'sources' : dataset === 'law-and-standards' || dataset === 'algorithm-register' ? 'hub' : dataset === 'incident-map' ? 'incidents' : 'observatories');

// ------------------------------------------------------------------ merge handlers

export interface MergeInput { keep: any; drop: any; dataset: string; fields: string[]; reason: string; actor: Actor }
export type MergeHandler = (db: Db, x: MergeInput) => Promise<Record<string, unknown>>;
const HANDLERS = new Map<string, MergeHandler>();
/** Registered by the admin composition for legacy datasets (admin/dedup.ts); observatories and entities are built in. */
export function registerMergeHandler(subjectType: string, fn: MergeHandler) { HANDLERS.set(subjectType, fn); }

// Observatories: the scaffold's own functions (each its own transaction; versions, history and public change list follow).
registerMergeHandler('obs_records', async (db, x) => {
  const d = observatory(x.dataset);
  if (!d) throw new DedupError('unknown_dataset', 400);
  const actor = { name: x.actor.name, kind: 'person' as const, staffId: x.actor.staffId ?? null, admin: x.actor.admin };
  const applied: Record<string, unknown> = { fields: x.fields };
  try {
    if (x.fields.length) await updateObs(db, d, x.keep.id, { fields: Object.fromEntries(x.fields.map((f) => [f, x.drop[f] ?? null])) }, actor, { note: `Merged with duplicate record ${x.drop.id}: ${x.reason}` });
    const why = `Merged into ${x.keep.id} (duplicate): ${x.reason}`;
    const drop = await loadObs(db, d, x.drop.id);
    const moves: string[] = [];
    if (drop?.state === 'published') { await moveObs(db, d, x.drop.id, 'unpublished', actor, why); moves.push('unpublished'); }
    else if (drop?.state === 'candidate' || drop?.state === 'in_review') { await moveObs(db, d, x.drop.id, 'rejected', actor, why); moves.push('rejected'); }
    await moveObs(db, d, x.drop.id, 'archived', actor, why); moves.push('archived');
    applied.moves = moves;
  } catch (e) {
    if (e instanceof ObservatoryError) throw new DedupError(e.code, 409, `The observatory refused the change: ${e.code}`, (e as any).extra ?? {});
    throw e;
  }
  return applied;
});

// ------------------------------------------------------------------ reading

const rowOf = async (db: Db, subject: string, id: string) => {
  const s = SUBJECTS[subject];
  if (!s) return null;
  return (await db.query<{ r: any }>(`SELECT to_jsonb(t) - 'search' - 'search_fold' - 'search_text' AS r FROM ${s.table} t WHERE t.id${s.idCast} = $1`, [id])).rows[0]?.r ?? null;
};

/** Pairs key: "rec-<id>" (dd_candidates) or "ent-<id>" (ent_match_candidates). */
export const parseKey = (key: string): { kind: 'rec' | 'ent'; id: number } | null => {
  const m = /^(rec|ent)-(\d{1,15})$/.exec(key);
  return m ? { kind: m[1] as 'rec' | 'ent', id: Number(m[2]) } : null;
};

const ENT_SELECT = `SELECT 'ent-' || m.id AS key, m.id::int AS id, 'entities' AS dataset, 'ent_entities' AS subject_type, m.left_id, m.right_id, m.score::float AS score,
    CASE WHEN m.score >= 0.85 THEN 'high' WHEN m.score >= 0.7 THEN 'medium' ELSE 'low' END AS band, coalesce(m.reasons, '[]'::jsonb) AS reasons, m.signals->>'method' AS block,
    CASE m.state WHEN 'merged' THEN 'same' WHEN 'distinct' THEN 'different' ELSE m.state END AS state, m.decided_by, m.decided_at, m.decision_note, m.created_at AS first_seen_at,
    l.name AS left_title, r.name AS right_title, l.country AS left_country, r.country AS right_country
  FROM ent_match_candidates m LEFT JOIN ent_entities l ON l.id = m.left_id LEFT JOIN ent_entities r ON r.id = m.right_id`;
const titleSql = (side: 'left' | 'right') => `CASE c.subject_type WHEN 'intel_records' THEN (SELECT x.title FROM intel_records x WHERE x.id::text = c.${side}_id)
    WHEN 'im_cases' THEN (SELECT x.title FROM im_cases x WHERE x.id = c.${side}_id) WHEN 'algo_systems' THEN (SELECT coalesce(x.name_original, x.name_en) FROM algo_systems x WHERE x.id = c.${side}_id)
    ELSE (SELECT x.title FROM obs_records x WHERE x.id = c.${side}_id) END`;
const countrySql = (side: 'left' | 'right') => `CASE c.subject_type WHEN 'intel_records' THEN (SELECT x.country FROM intel_records x WHERE x.id::text = c.${side}_id)
    WHEN 'im_cases' THEN (SELECT x.country FROM im_cases x WHERE x.id = c.${side}_id) WHEN 'algo_systems' THEN (SELECT x.jurisdiction FROM algo_systems x WHERE x.id = c.${side}_id)
    ELSE (SELECT x.country FROM obs_records x WHERE x.id = c.${side}_id) END`;
const REC_SELECT = `SELECT 'rec-' || c.id AS key, c.id::int AS id, c.dataset, c.subject_type, c.left_id, c.right_id, c.score::float AS score, c.band, c.reasons, c.block, c.state,
    c.decided_by, c.decided_at, c.decision_note, c.first_seen_at, ${titleSql('left')} AS left_title, ${titleSql('right')} AS right_title, ${countrySql('left')} AS left_country, ${countrySql('right')} AS right_country
  FROM dd_candidates c`;

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : (d as string | null) ?? null);
const shape = (r: any) => ({ ...r, decided_at: iso(r.decided_at), first_seen_at: iso(r.first_seen_at), reasons: (r.reasons ?? []) as Reason[] });

/** Datasets of pairs a person may see (by the admin areas their role opens). */
export async function datasetsVisible(db: Db, canView: (area: string) => boolean): Promise<string[]> {
  const all = (await db.query<{ dataset: string }>(`SELECT DISTINCT dataset FROM dd_candidates UNION SELECT 'entities' UNION SELECT unnest(ARRAY['law-and-standards','incident-map','algorithm-register'])`)).rows.map((r) => r.dataset);
  return all.filter((d) => canView(areaOfDataset(d))).sort();
}

export async function listPairs(db: Db, q: { dataset?: string; state?: string; band?: string; q?: string; page?: string }, visible: string[]) {
  const datasets = q.dataset ? visible.filter((d) => d === q.dataset) : visible;
  const state = q.state && ['open', 'deferred', 'same', 'different', 'related', 'superseded', 'all'].includes(q.state) ? q.state : 'open';
  const page = Math.max(1, Math.min(10_000, Number(q.page) || 1)), size = 50;
  const parts: string[] = [];
  const params: unknown[] = [datasets.filter((d) => d !== 'entities')];
  if (params[0] && (params[0] as string[]).length) parts.push(`SELECT * FROM (${REC_SELECT} WHERE c.dataset = ANY($1::text[])) a`);
  if (datasets.includes('entities')) parts.push(`SELECT * FROM (${ENT_SELECT}) b`);
  if (!parts.length) return { total: 0, page, pageSize: size, items: [], summary: [] };
  const where: string[] = [];
  if (state === 'open') where.push(`u.state IN ('open','deferred')`); else if (state !== 'all') where.push(`u.state = '${state}'`);
  if (q.band && ['high', 'medium', 'low'].includes(q.band)) where.push(`u.band = '${q.band}'`);
  if (q.q?.trim()) { params.push(`%${q.q.trim().slice(0, 120).replace(/[%_\\]/g, (m) => '\\' + m)}%`); where.push(`(aip_fold(coalesce(u.left_title,'')) ILIKE aip_fold($${params.length}) OR aip_fold(coalesce(u.right_title,'')) ILIKE aip_fold($${params.length}) OR u.left_id = $${params.length + 1} OR u.right_id = $${params.length + 1})`); params.push(q.q.trim()); }
  const union = `(${parts.join(' UNION ALL ')}) u${where.length ? ` WHERE ${where.join(' AND ')}` : ''}`;
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${union}`, params)).rows[0]!.n);
  const items = (await db.query<any>(`SELECT * FROM ${union} ORDER BY u.score DESC, u.key LIMIT ${size} OFFSET ${(page - 1) * size}`, params)).rows.map(shape);
  const summary = await summaryOf(db, datasets);
  return { total, page, pageSize: size, items, summary };
}

export async function summaryOf(db: Db, datasets: string[]) {
  const rec = (await db.query<any>(`SELECT dataset, state, band, count(*)::int AS n FROM dd_candidates WHERE dataset = ANY($1::text[]) GROUP BY 1, 2, 3`, [datasets])).rows;
  const ent = datasets.includes('entities') ? (await db.query<any>(`SELECT 'entities' AS dataset, CASE state WHEN 'merged' THEN 'same' WHEN 'distinct' THEN 'different' ELSE state END AS state,
      CASE WHEN score >= 0.85 THEN 'high' WHEN score >= 0.7 THEN 'medium' ELSE 'low' END AS band, count(*)::int AS n FROM ent_match_candidates GROUP BY 1, 2, 3`)).rows : [];
  const last = (await db.query<any>(`SELECT id::int AS id, started_at, finished_at, run_by, error FROM dd_runs ORDER BY id DESC LIMIT 1`)).rows[0] ?? null;
  return { counts: [...rec, ...ent], last_run: last ? { ...last, started_at: iso(last.started_at), finished_at: iso(last.finished_at) } : null };
}

async function pairRow(db: Db, key: string) {
  const k = parseKey(key);
  if (!k) return null;
  const r = (await db.query<any>(k.kind === 'rec' ? `${REC_SELECT} WHERE c.id = $1` : `${ENT_SELECT} WHERE m.id = $1`, [k.id])).rows[0];
  return r ? { ...shape(r), kind: k.kind } : null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The side-by-side comparison: both records, field by field, with what differs and which fields can be taken over. */
export async function comparePair(db: Db, key: string, visible: string[]) {
  const p = await pairRow(db, key);
  if (!p || !visible.includes(p.dataset)) return null;
  const s = SUBJECTS[p.subject_type]!;
  const [left, right] = await Promise.all([rowOf(db, p.subject_type, p.left_id), rowOf(db, p.subject_type, p.right_id)]);
  const side = (r: any) => (r ? { id: r.id, title: s.title(r), pub_state: s.pub(r), state: r.state ?? r.status ?? null, link: s.link(r, p.dataset), exists: true } : { exists: false });
  const fields = s.fields.map((f) => ({ name: f.name, label: f.label, mergeable: s.mode === 'merge' && !!f.merge, left: left?.[f.name] ?? null, right: right?.[f.name] ?? null, same: same(left?.[f.name], right?.[f.name]) }));
  let extra: Record<string, unknown> = {};
  if (p.subject_type === 'im_cases') {
    const src = async (id: string) => (await db.query<any>(`SELECT url, title, publisher, date FROM im_sources WHERE case_id = $1 ORDER BY position, id`, [id])).rows;
    extra = { left_sources: await src(p.left_id), right_sources: await src(p.right_id) };
  }
  if (p.subject_type === 'ent_entities') {
    const names = async (id: string) => (await db.query<any>(`SELECT alias, kind, language FROM ent_aliases WHERE entity_id = $1 ORDER BY kind = 'name' DESC, alias`, [id])).rows;
    const mentions = async (id: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ent_mentions WHERE entity_id = $1 AND gone_at IS NULL`, [id])).rows[0]!.n;
    extra = { left_names: await names(p.left_id), right_names: await names(p.right_id), left_mentions: await mentions(p.left_id), right_mentions: await mentions(p.right_id) };
  }
  const decisions = (await db.query<any>(`SELECT decision, kept_id, merged_id, fields, applied, reason, actor, at FROM dd_decisions WHERE subject_type = $1 AND candidate_id = $2 ORDER BY id DESC`,
    [p.subject_type, p.id])).rows.map((d) => ({ ...d, at: iso(d.at) }));
  const redirect = (await db.query<any>(`SELECT from_id, to_id FROM dd_redirects WHERE subject_type = $1 AND from_id IN ($2, $3)`, [p.subject_type, p.left_id, p.right_id])).rows;
  return { pair: p, subject: { label: s.label, mode: s.mode, area: s.area }, left: side(left), right: side(right), fields, ...extra, decisions, redirects: redirect,
    publication_rule: 'A published record is never merged into a record that is not published; the record kept keeps its own publication state.' };
}

// ------------------------------------------------------------------ deciding

export const decisionSchema = z.object({
  decision: z.enum(['same', 'different', 'related', 'defer', 'reopen']),
  keep: z.string().trim().max(80).optional(),
  /** field → 'left' | 'right': the value the record kept ends up with. */
  fields: z.record(z.string().max(60), z.enum(['left', 'right'])).optional(),
  reason: z.string().trim().min(3).max(1000),
  confirm: z.boolean().optional(),
}).strict();
export type Decision = z.infer<typeof decisionSchema>;

async function logDecision(db: Db, p: any, b: Decision, extra: { kept?: string | null; merged?: string | null; fields?: Record<string, string>; applied?: Record<string, unknown> }, actor: Actor) {
  await db.query(`INSERT INTO dd_decisions (candidate_id, subject_type, left_id, right_id, decision, kept_id, merged_id, fields, applied, reason, actor) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11)`,
    [p.id, p.subject_type, p.left_id, p.right_id, b.decision, extra.kept ?? null, extra.merged ?? null, JSON.stringify(extra.fields ?? {}), JSON.stringify(extra.applied ?? {}), b.reason, actor.name]);
}

export async function decidePair(db: Db, key: string, b: Decision, actor: Actor, visible: string[]) {
  const p = await pairRow(db, key);
  if (!p || !visible.includes(p.dataset)) throw new DedupError('not_found', 404);
  const s = SUBJECTS[p.subject_type]!;
  const openish = p.state === 'open' || p.state === 'deferred';
  if (b.decision === 'reopen') {
    if (p.state === 'same') throw new DedupError('merged', 409, p.kind === 'ent' ? 'Undo the entity merge instead.' : 'A merge is not reopened: the losing record is archived and versioned; restore it in its dataset if the merge was wrong.');
    if (p.state === 'open') return { state: 'open' };
  } else if (!openish) throw new DedupError('decided', 409, 'Already decided; reopen it first.');

  // ---- canonical entities: the M1.7 functions
  if (p.kind === 'ent') {
    try {
      if (b.decision === 'same') {
        if (b.confirm !== true) throw new DedupError('confirm', 400, 'A merge needs confirmation.');
        if (b.keep !== p.left_id && b.keep !== p.right_id) throw new DedupError('invalid', 400, 'Say which of the two is kept.');
        const drop = b.keep === p.left_id ? p.right_id : p.left_id;
        const dropRow = await rowOf(db, 'ent_entities', drop);
        const r = await decideReview(db, p.id, { decision: 'merge', keep: b.keep, reason: b.reason, confirm: true }, actor);
        const takeName = b.fields?.name && (b.fields.name === 'left' ? p.left_id : p.right_id) === drop;
        if (takeName && dropRow) await editEntity(db, b.keep!, { name: dropRow.name, reason: `Name of the merged entity ${drop} kept: ${b.reason}` }, actor);
        await logDecision(db, p, b, { kept: b.keep, merged: drop, fields: b.fields, applied: { ...(r as object), name_taken: !!takeName } }, actor);
        return { state: 'same', kept: b.keep, merged: drop, ...(r as object) };
      }
      if (b.decision === 'related') {
        await db.transaction(async (tx) => {
          await tx.query(`UPDATE ent_match_candidates SET state = 'related', decided_by = $2, decided_at = now(), decision_note = $3 WHERE id = $1`, [p.id, actor.name, b.reason]);
          await tx.query(`INSERT INTO dd_links (subject_type, left_id, right_id, relation, candidate_id, note, created_by) VALUES ('ent_entities',$1,$2,'related',$3,$4,$5) ON CONFLICT DO NOTHING`, [p.left_id, p.right_id, p.id, b.reason, actor.name]);
          await logDecision(tx, p, b, {}, actor);
        });
        return { state: 'related' };
      }
      if (b.decision === 'reopen' && p.state === 'related') {
        await db.transaction(async (tx) => {
          await tx.query(`UPDATE ent_match_candidates SET state = 'open', decided_by = NULL, decided_at = NULL, decision_note = $2 WHERE id = $1`, [p.id, b.reason]);
          await tx.query(`DELETE FROM dd_links WHERE subject_type = 'ent_entities' AND left_id = $1 AND right_id = $2`, [p.left_id, p.right_id]);
          await logDecision(tx, p, b, {}, actor);
        });
        return { state: 'open' };
      }
      await decideReview(db, p.id, { decision: b.decision === 'different' ? 'distinct' : b.decision === 'defer' ? 'defer' : 'reopen', reason: b.reason }, actor);
      await logDecision(db, p, b, {}, actor);
      return { state: b.decision === 'different' ? 'different' : b.decision === 'defer' ? 'deferred' : 'open' };
    } catch (e) {
      if (e instanceof EntityError) throw new DedupError(e.code, e.status, e.message);
      throw e;
    }
  }

  // ---- dataset records
  if (b.decision === 'different' || b.decision === 'defer' || b.decision === 'reopen' || b.decision === 'related') {
    const to = { different: 'different', defer: 'deferred', reopen: 'open', related: 'related' }[b.decision];
    await db.transaction(async (tx) => {
      await tx.query(`UPDATE dd_candidates SET state = $2, decided_by = $3, decided_at = CASE WHEN $2 = 'open' THEN NULL ELSE now() END, decision_note = $4 WHERE id = $1`,
        [p.id, to, b.decision === 'reopen' ? null : actor.name, b.reason]);
      if (b.decision === 'related') await tx.query(`INSERT INTO dd_links (subject_type, left_id, right_id, relation, candidate_id, note, created_by) VALUES ($1,$2,$3,'related',$4,$5,$6) ON CONFLICT DO NOTHING`,
        [p.subject_type, p.left_id, p.right_id, p.id, b.reason, actor.name]);
      if (b.decision === 'reopen') await tx.query(`DELETE FROM dd_links WHERE subject_type = $1 AND left_id = $2 AND right_id = $3 AND relation = 'related'`, [p.subject_type, p.left_id, p.right_id]);
      await logDecision(tx, p, b, {}, actor);
    });
    return { state: to };
  }

  // same
  if (b.confirm !== true) throw new DedupError('confirm', 400, 'Confirm that the two records are the same.');
  if (b.keep !== p.left_id && b.keep !== p.right_id) throw new DedupError('invalid', 400, 'Say which of the two records is kept.');
  const keepSide = b.keep === p.left_id ? 'left' : 'right';
  const dropId = keepSide === 'left' ? p.right_id : p.left_id;
  const keep = await rowOf(db, p.subject_type, b.keep!), drop = await rowOf(db, p.subject_type, dropId);
  if (!keep || !drop) throw new DedupError('record_gone', 409, 'One of the two records no longer exists.');
  if (s.mode === 'link_only') {
    // Algorithm Register: each entry is what its source publishes; nothing is changed or hidden. The pair is one system.
    await db.transaction(async (tx) => {
      await tx.query(`INSERT INTO dd_links (subject_type, left_id, right_id, relation, candidate_id, note, created_by) VALUES ($1,$2,$3,'same_system',$4,$5,$6) ON CONFLICT (subject_type, left_id, right_id) DO UPDATE SET relation = 'same_system', note = EXCLUDED.note`,
        [p.subject_type, p.left_id, p.right_id, p.id, b.reason, actor.name]);
      await tx.query(`UPDATE dd_candidates SET state = 'same', kept_id = $2, decided_by = $3, decided_at = now(), decision_note = $4 WHERE id = $1`, [p.id, b.keep, actor.name, b.reason]);
      await logDecision(tx, p, b, { kept: b.keep, merged: null, applied: { link: 'same_system', entries_changed: 0 } }, actor);
      // M2.8: the confirmed link groups the entries into a canonical system record (entries untouched), in the same unit.
      await syncCanonicalSystems(tx, actor.name);
    });
    const sys = (await db.query<{ system_id: string }>(`SELECT system_id FROM algo_canonical_members WHERE entry_id = $1`, [p.left_id])).rows[0]?.system_id ?? null;
    return { state: 'same', kept: b.keep, merged: null, link: 'same_system', canonical_system: sys };
  }
  const keepPub = s.pub(keep), dropPub = s.pub(drop);
  if (dropPub === 'published' && keepPub !== 'published') {
    throw new DedupError('publication_mismatch', 409, 'The losing record is published and the record kept is not. Keep the published record (its address stays public), or publish the other first.');
  }
  // Fields the record kept takes from the losing record: those the person chose on the losing side, mergeable, and different.
  const take = s.fields.filter((f) => f.merge && b.fields?.[f.name] && b.fields[f.name] !== keepSide && !same(keep[f.name], drop[f.name])).map((f) => f.name);
  const handler = HANDLERS.get(p.subject_type);
  if (!handler) throw new DedupError('no_merge', 409, 'Merging is not available for this dataset here.');
  const applied = await handler(db, { keep, drop, dataset: p.dataset, fields: take, reason: b.reason, actor });
  await db.transaction(async (tx) => {
    await tx.query(`INSERT INTO dd_redirects (subject_type, from_id, to_id, candidate_id, created_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (subject_type, from_id) DO UPDATE SET to_id = EXCLUDED.to_id, candidate_id = EXCLUDED.candidate_id`,
      [p.subject_type, dropId, b.keep, p.id, actor.name]);
    // Older redirects to the losing record now point at the record kept.
    await tx.query(`UPDATE dd_redirects SET to_id = $3 WHERE subject_type = $1 AND to_id = $2`, [p.subject_type, dropId, b.keep]);
    await tx.query(`UPDATE dd_candidates SET state = 'same', kept_id = $2, decided_by = $3, decided_at = now(), decision_note = $4 WHERE id = $1`, [p.id, b.keep, actor.name, b.reason]);
    await tx.query(`UPDATE dd_candidates SET state = 'superseded', superseded_reason = $3 WHERE subject_type = $1 AND state IN ('open','deferred') AND (left_id = $2 OR right_id = $2)`,
      [p.subject_type, dropId, `Record ${dropId} was merged into ${b.keep}`]);
    await logDecision(tx, p, b, { kept: b.keep, merged: dropId, fields: b.fields, applied: { ...applied, fields_taken: take } }, actor);
  });
  return { state: 'same', kept: b.keep, merged: dropId, fields_taken: take, applied };
}
