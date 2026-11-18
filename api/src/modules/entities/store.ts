// Canonical entities: reading and the person-made changes (M1.7). Search, detail (names, identifiers, the records that
// name it, history), edit, names, identifiers, merge with confirmation (reversible), undo a merge, split, and decisions
// on the duplicate-review queue. Every change writes ent_changes; the admin route also writes the activity log.
import { z } from 'zod';
import type { Db } from '../../db.js';
import { extensions, fuzzyMatchSql } from '../../core/extensions.js';
import { ALIAS_KINDS, STATUSES, TYPES, newEntityId, type EntityType } from './vocab.js';

export class EntityError extends Error {
  constructor(public readonly code: string, public readonly status: 400 | 404 | 409 = 400, message?: string) { super(message ?? code); }
}
interface Actor { name: string }

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ?? null);
const PAGE = 50;

// ------------------------------------------------------------------ reading

export interface ListQuery { q?: string; type?: string; country?: string; status?: string; origin?: string; page?: string; review?: string }

export async function listEntities(db: Db, q: ListQuery) {
  const ext = await extensions(db);
  const where: string[] = [], params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  if (q.q?.trim()) {
    const term = p(q.q.trim());
    where.push(`(e.id = ${term} OR EXISTS (SELECT 1 FROM ent_aliases a WHERE a.entity_id = e.id AND ${fuzzyMatchSql(ext, 'a.alias', term)}) OR EXISTS (SELECT 1 FROM ent_identifiers i WHERE i.entity_id = e.id AND i.value = ${term}))`);
  }
  if (q.type && q.type in TYPES) where.push(`e.type = ${p(q.type)}`);
  if (q.country) where.push(`e.country = ${p(q.country.toUpperCase())}`);
  if (q.status && q.status in STATUSES) where.push(`e.status = ${p(q.status)}`); else where.push(`e.status <> 'merged'`);
  if (q.origin) where.push(`e.origin = ${p(q.origin)}`);
  if (q.review === '1') where.push(`EXISTS (SELECT 1 FROM ent_match_candidates m WHERE m.state = 'open' AND (m.left_id = e.id OR m.right_id = e.id))`);
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const page = Math.max(1, Number(q.page) || 1);
  const order = q.q?.trim() && ext.pg_trgm ? `similarity(e.name_fold, aip_fold($1)) DESC, e.name` : `e.name`;
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ent_entities e ${w}`, params)).rows[0]!.n;
  const items = (await db.query<any>(`SELECT e.id, e.type, e.name, e.country, e.status, e.confidence, e.origin, e.dataset_ref, e.parent_id,
      (SELECT name FROM ent_entities x WHERE x.id = e.parent_id) AS parent_name,
      (SELECT count(*)::int FROM ent_mentions m WHERE m.entity_id = e.id AND m.gone_at IS NULL) AS mentions,
      (SELECT count(*)::int FROM ent_aliases a WHERE a.entity_id = e.id) AS aliases,
      (SELECT count(*)::int FROM ent_match_candidates m WHERE m.state = 'open' AND (m.left_id = e.id OR m.right_id = e.id)) AS open_review
    FROM ent_entities e ${w} ORDER BY ${order} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
  const summary = (await db.query<any>(`SELECT count(*) FILTER (WHERE status <> 'merged')::int AS total, count(*) FILTER (WHERE status = 'candidate')::int AS candidates,
      count(*) FILTER (WHERE status = 'merged')::int AS merged, (SELECT count(*)::int FROM ent_match_candidates WHERE state = 'open') AS open_review,
      (SELECT count(*)::int FROM ent_mentions WHERE entity_id IS NULL AND gone_at IS NULL AND match = 'ambiguous') AS ambiguous,
      (SELECT max(synced_at) FROM ent_entities) AS last_sync FROM ent_entities`)).rows[0];
  const byType = Object.fromEntries((await db.query<any>(`SELECT type, count(*)::int AS n FROM ent_entities WHERE status <> 'merged' GROUP BY 1`)).rows.map((r) => [r.type, r.n]));
  return { items, total, page, pageSize: PAGE, summary: { ...summary, last_sync: iso(summary.last_sync), by_type: byType } };
}

/** Where a mention's record is shown in the admin (and its title). */
const SUBJECT_LABEL: Record<string, string> = {
  algo_systems: `(SELECT coalesce(name_en, name_original) FROM algo_systems x WHERE x.id = m.subject_id)`,
  im_cases: `(SELECT title FROM im_cases x WHERE x.id = m.subject_id)`,
  intel_records: `(SELECT title FROM intel_records x WHERE x.id::text = m.subject_id)`,
};

export async function getEntity(db: Db, id: string, mentionPage = 1) {
  const e = (await db.query<any>(`SELECT e.*, (SELECT name FROM ent_entities x WHERE x.id = e.parent_id) AS parent_name, (SELECT name FROM ent_entities x WHERE x.id = e.merged_into) AS merged_into_name
    FROM ent_entities e WHERE e.id = $1`, [id])).rows[0];
  if (!e) return null;
  const aliases = (await db.query<any>(`SELECT id::int AS id, alias, language, kind, source, created_by, created_at FROM ent_aliases WHERE entity_id = $1 ORDER BY kind = 'name' DESC, kind, alias`, [id])).rows;
  const identifiers = (await db.query<any>(`SELECT scheme, value, source, verified, created_by, created_at FROM ent_identifiers WHERE entity_id = $1 ORDER BY scheme`, [id])).rows;
  const mentionTotal = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ent_mentions WHERE entity_id = $1`, [id])).rows[0]!.n;
  const byRole = (await db.query<any>(`SELECT subject_type, role, count(*)::int AS n FROM ent_mentions WHERE entity_id = $1 AND gone_at IS NULL GROUP BY 1, 2 ORDER BY 3 DESC`, [id])).rows;
  const label = `CASE m.subject_type ${Object.entries(SUBJECT_LABEL).map(([t, s]) => `WHEN '${t}' THEN ${s}`).join(' ')} END`;
  const mentions = (await db.query<any>(`SELECT m.id::int AS id, m.subject_type, m.subject_id, m.field, m.ordinal, m.raw_value, m.name, m.role, m.country_scope, m.match, m.confidence, m.signals, m.gone_at,
      ${label} AS subject_title FROM ent_mentions m WHERE m.entity_id = $1 ORDER BY m.gone_at NULLS FIRST, m.subject_type, m.subject_id LIMIT 100 OFFSET $2`, [id, (Math.max(1, mentionPage) - 1) * 100])).rows;
  const children = (await db.query<any>(`SELECT id, type, name, status FROM ent_entities WHERE parent_id = $1 AND status <> 'merged' ORDER BY name LIMIT 200`, [id])).rows;
  const merges = (await db.query<any>(`SELECT g.id::int AS id, g.from_id, g.into_id, f.name AS from_name, t.name AS into_name, g.reason, g.actor, g.at, g.undone_at, g.undone_by, g.undo_reason,
      jsonb_array_length(g.moved->'mentions') AS mentions_moved, jsonb_array_length(g.moved->'aliases') AS aliases_moved
    FROM ent_merges g JOIN ent_entities f ON f.id = g.from_id JOIN ent_entities t ON t.id = g.into_id WHERE g.from_id = $1 OR g.into_id = $1 ORDER BY g.at DESC`, [id])).rows;
  const review = (await db.query<any>(`SELECT m.id::int AS id, m.score, m.signals, m.state, CASE WHEN m.left_id = $1 THEN m.right_id ELSE m.left_id END AS other_id,
      o.name AS other_name, o.type AS other_type, o.country AS other_country, o.status AS other_status
    FROM ent_match_candidates m JOIN ent_entities o ON o.id = CASE WHEN m.left_id = $1 THEN m.right_id ELSE m.left_id END
    WHERE (m.left_id = $1 OR m.right_id = $1) ORDER BY m.state = 'open' DESC, m.score DESC LIMIT 50`, [id])).rows;
  const changes = (await db.query<any>(`SELECT id::int AS id, at, actor, action, changes, note FROM ent_changes WHERE entity_id = $1 ORDER BY at DESC, id DESC LIMIT 100`, [id])).rows;
  // A country or jurisdiction is named by a column of every dataset: counted live, not stored as mentions.
  let records: { dataset: string; n: number }[] = [];
  if (e.type === 'CTRY' || (e.type === 'JUR' && !e.parent_id)) {
    records = (await db.query<any>(`SELECT 'Algorithm Register' AS dataset, count(*)::int AS n FROM algo_systems WHERE jurisdiction = $1
      UNION ALL SELECT 'Incident Map', count(*)::int FROM im_cases WHERE country = $1 OR $1 = ANY(other_countries)
      UNION ALL SELECT 'Law & Standards records', count(*)::int FROM intel_records WHERE country = $1 AND deleted_at IS NULL
      UNION ALL SELECT 'Law & Standards institutions', count(*)::int FROM intel_institutions WHERE country = $1 AND deleted_at IS NULL
      UNION ALL SELECT 'Source registry', count(*)::int FROM src_sources WHERE country = $1`, [e.country])).rows;
  }
  return {
    entity: { ...e, created_at: iso(e.created_at), updated_at: iso(e.updated_at), synced_at: iso(e.synced_at) },
    aliases: aliases.map((a) => ({ ...a, created_at: iso(a.created_at) })), identifiers: identifiers.map((i) => ({ ...i, created_at: iso(i.created_at) })),
    mentions: { total: mentionTotal, by_role: byRole, items: mentions.map((m) => ({ ...m, gone_at: iso(m.gone_at) })), page: mentionPage, pageSize: 100 },
    records, children, merges: merges.map((g) => ({ ...g, at: iso(g.at), undone_at: iso(g.undone_at) })), review, changes: changes.map((c) => ({ ...c, at: iso(c.at) })),
  };
}

export async function listReview(db: Db, q: { state?: string; type?: string; country?: string; method?: string; page?: string }) {
  const where: string[] = [], params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  where.push(`m.state = ${p(['open', 'merged', 'distinct', 'deferred'].includes(q.state ?? '') ? q.state : 'open')}`);
  if (q.type && q.type in TYPES) where.push(`(l.type = ${p(q.type)} OR r.type = $${params.length})`);
  if (q.country) where.push(`(l.country = ${p(q.country.toUpperCase())} OR r.country = $${params.length})`);
  if (q.method) where.push(`m.signals->>'method' = ${p(q.method)}`);
  const w = `WHERE ${where.join(' AND ')}`;
  const page = Math.max(1, Number(q.page) || 1);
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ent_match_candidates m JOIN ent_entities l ON l.id = m.left_id JOIN ent_entities r ON r.id = m.right_id ${w}`, params)).rows[0]!.n;
  const side = (x: string) => `jsonb_build_object('id', ${x}.id, 'type', ${x}.type, 'name', ${x}.name, 'country', ${x}.country, 'status', ${x}.status, 'origin', ${x}.origin, 'dataset_ref', ${x}.dataset_ref,
    'parent_name', (SELECT name FROM ent_entities y WHERE y.id = ${x}.parent_id),
    'mentions', (SELECT count(*)::int FROM ent_mentions mm WHERE mm.entity_id = ${x}.id AND mm.gone_at IS NULL),
    'aliases', (SELECT coalesce(jsonb_agg(a.alias ORDER BY a.alias), '[]'::jsonb) FROM (SELECT alias FROM ent_aliases WHERE entity_id = ${x}.id LIMIT 8) a))`;
  const items = (await db.query<any>(`SELECT m.id::int AS id, m.score, m.signals, m.state, m.decided_by, m.decided_at, m.decision_note, m.created_at, ${side('l')} AS left, ${side('r')} AS right
    FROM ent_match_candidates m JOIN ent_entities l ON l.id = m.left_id JOIN ent_entities r ON r.id = m.right_id ${w} ORDER BY m.score DESC, m.id LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
  const counts = Object.fromEntries((await db.query<any>(`SELECT state, count(*)::int AS n FROM ent_match_candidates GROUP BY 1`)).rows.map((r) => [r.state, r.n]));
  return { items: items.map((i) => ({ ...i, decided_at: iso(i.decided_at), created_at: iso(i.created_at) })), total, page, pageSize: PAGE, counts };
}

// ------------------------------------------------------------------ changes made by a person

const change = (db: Db, entity: string, actor: string, action: string, changes: Record<string, unknown> = {}, note: string | null = null) =>
  db.query(`INSERT INTO ent_changes (entity_id, actor, action, changes, note) VALUES ($1,$2,$3,$4::jsonb,$5)`, [entity, actor, action, JSON.stringify(changes), note]);

async function must(db: Db, id: string, lock = false) {
  const e = (await db.query<any>(`SELECT * FROM ent_entities WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
  if (!e) throw new EntityError('not_found', 404);
  return e;
}

const reason = z.string().trim().min(3).max(1000);
export const editSchema = z.object({
  name: z.string().trim().min(1).max(500).optional(), name_original: z.string().trim().max(500).nullable().optional(), language: z.string().trim().regex(/^[a-z]{2,3}$/).nullable().optional(),
  type: z.enum(Object.keys(TYPES) as [EntityType, ...EntityType[]]).optional(), country: z.string().trim().regex(/^([A-Z]{2}|EU|INT)$/).nullable().optional(),
  status: z.enum(['candidate', 'active', 'historical', 'rejected']).optional(), parent_id: z.string().trim().max(40).nullable().optional(), notes: z.string().trim().max(4000).nullable().optional(),
  reason: reason.optional(),
}).strict();

export async function editEntity(outer: Db, id: string, b: z.infer<typeof editSchema>, actor: Actor) {
  return outer.transaction(async (db) => {
    const e = await must(db, id, true);
    if (e.status === 'merged') throw new EntityError('merged', 409, 'This entity was merged into another; edit that one (or undo the merge).');
    if (b.parent_id) { if (b.parent_id === id) throw new EntityError('invalid', 400, 'An entity cannot be its own parent.'); await must(db, b.parent_id); }
    if (b.country) { const ok = (await db.query(`SELECT 1 FROM countries WHERE code = $1`, [b.country])).rows.length; if (!ok) throw new EntityError('invalid', 400, 'Unknown country code.'); }
    const changes: Record<string, [unknown, unknown]> = {};
    for (const k of ['name', 'name_original', 'language', 'type', 'country', 'status', 'parent_id', 'notes'] as const) if (b[k] !== undefined && (b[k] ?? null) !== (e[k] ?? null)) changes[k] = [e[k] ?? null, b[k] ?? null];
    if (!Object.keys(changes).length) return {};
    const keys = Object.keys(changes);
    await db.query(`UPDATE ent_entities SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, managed_by_person = true, updated_at = now() WHERE id = $1`, [id, ...keys.map((k) => changes[k]![1])]);
    if (changes.name) {
      await db.query(`DELETE FROM ent_aliases WHERE entity_id = $1 AND kind = 'name'`, [id]);
      await db.query(`DELETE FROM ent_aliases WHERE entity_id = $1 AND alias_fold = aip_fold($2) AND kind <> 'name'`, [id, b.name]);   // the new name is no longer an "other" name
      await db.query(`INSERT INTO ent_aliases (entity_id, alias, language, kind, source, created_by) VALUES ($1,$2,$3,'name','admin',$4)`, [id, b.name, b.language ?? e.language, actor.name]);
      await db.query(`INSERT INTO ent_aliases (entity_id, alias, language, kind, source, created_by) VALUES ($1,$2,$3,'alias','admin (earlier preferred name)',$4) ON CONFLICT (entity_id, alias_fold, kind) DO NOTHING`, [id, e.name, e.language, actor.name]);
    }
    await change(db, id, actor.name, 'edited', changes, b.reason ?? null);
    return changes;
  });
}

export const aliasSchema = z.object({ alias: z.string().trim().min(1).max(500), language: z.string().trim().regex(/^[a-z]{2,3}$/).nullable().optional(),
  kind: z.enum(Object.keys(ALIAS_KINDS).filter((k) => k !== 'name') as [string, ...string[]]), valid_from: z.string().trim().max(20).nullable().optional(), valid_to: z.string().trim().max(20).nullable().optional(),
  reason: reason.optional() }).strict();

export async function addAlias(db: Db, id: string, b: z.infer<typeof aliasSchema>, actor: Actor) {
  const e = await must(db, id);
  if (e.status === 'merged') throw new EntityError('merged', 409);
  const r = await db.query<{ id: number }>(`INSERT INTO ent_aliases (entity_id, alias, language, kind, valid_from, valid_to, source, created_by) VALUES ($1,$2,$3,$4,$5,$6,'admin',$7)
    ON CONFLICT (entity_id, alias_fold, kind) DO NOTHING RETURNING id::int AS id`, [id, b.alias, b.language ?? null, b.kind, b.valid_from ?? null, b.valid_to ?? null, actor.name]);
  if (!r.rows.length) throw new EntityError('exists', 409, 'This name is already recorded with that kind.');
  await change(db, id, actor.name, 'alias_added', { alias: b.alias, kind: b.kind, language: b.language ?? null }, b.reason ?? null);
  return { id: r.rows[0]!.id };
}

export async function removeAlias(db: Db, id: string, aliasId: number, actor: Actor, why: string | null) {
  const a = (await db.query<any>(`SELECT id, alias, kind, alias_fold FROM ent_aliases WHERE id = $1 AND entity_id = $2`, [aliasId, id])).rows[0];
  if (!a) throw new EntityError('not_found', 404);
  if (a.kind === 'name') throw new EntityError('preferred_name', 400, 'The preferred name cannot be removed; rename the entity instead.');
  await db.query(`DELETE FROM ent_aliases WHERE id = $1`, [aliasId]);
  // The fold is kept in the history so the sync does not add the same name back.
  await change(db, id, actor.name, 'alias_removed', { alias: a.alias, kind: a.kind, alias_fold: a.alias_fold }, why);
}

export const identifierSchema = z.object({ scheme: z.string().trim().regex(/^[a-z0-9][a-z0-9:_.\-]{1,40}$/), value: z.string().trim().min(1).max(200), reason: reason.optional() }).strict();

export async function addIdentifier(db: Db, id: string, b: z.infer<typeof identifierSchema>, actor: Actor) {
  const e = await must(db, id);
  if (e.status === 'merged') throw new EntityError('merged', 409);
  const other = (await db.query<{ entity_id: string }>(`SELECT entity_id FROM ent_identifiers WHERE scheme = $1 AND value = $2`, [b.scheme, b.value])).rows[0];
  if (other) throw new EntityError('exists', 409, other.entity_id === id ? 'Already recorded.' : `This identifier belongs to ${other.entity_id}. Merge the two entities if they are the same.`);
  // Entered by a person who looked it up: verified.
  await db.query(`INSERT INTO ent_identifiers (scheme, value, entity_id, source, verified, created_by) VALUES ($1,$2,$3,'admin',true,$4)`, [b.scheme, b.value, id, actor.name]);
  await change(db, id, actor.name, 'identifier_added', { scheme: b.scheme, value: b.value }, b.reason ?? null);
}

export async function removeIdentifier(db: Db, id: string, scheme: string, value: string, actor: Actor, why: string | null) {
  const r = await db.query(`DELETE FROM ent_identifiers WHERE entity_id = $1 AND scheme = $2 AND value = $3 AND source = 'admin' RETURNING scheme`, [id, scheme, value]);
  if (!r.rows.length) throw new EntityError('not_found', 404, 'Only identifiers entered in the admin can be removed here; the others come from the datasets.');
  await change(db, id, actor.name, 'identifier_removed', { scheme, value }, why);
}

// ------------------------------------------------------------------ merge, undo, split

export const mergeSchema = z.object({ into: z.string().trim().min(3).max(40), reason, confirm: z.literal(true), candidate_id: z.number().int().positive().optional() }).strict();

/** Merge `fromId` into `intoId`. Moves names, identifiers, mentions and children; both ids stay; recorded for undo. */
export async function mergeEntities(outer: Db, fromId: string, intoId: string, why: string, actor: Actor, candidateId?: number) {
  if (fromId === intoId) throw new EntityError('invalid', 400, 'An entity cannot be merged into itself.');
  return outer.transaction(async (db) => {
    const from = await must(db, fromId, true), into = await must(db, intoId, true);
    if (from.status === 'merged' || into.status === 'merged') throw new EntityError('merged', 409, 'One of the two entities is already merged into another.');
    if (from.dataset_ref && into.dataset_ref) throw new EntityError('two_records', 409, 'Both entities are records of a dataset. Merge the records in their dataset first; the entities follow.');
    // Names: the merged entity's preferred name becomes an "other name" of the kept one. Same-fold names already there are dropped (recorded).
    const aliases = (await db.query<any>(`SELECT id::int AS id, alias, kind, alias_fold FROM ent_aliases WHERE entity_id = $1`, [fromId])).rows;
    const movedAliases: { id: number; kind: string; alias: string; language?: string | null; dropped?: boolean }[] = [];
    for (const a of aliases) {
      const kind = a.kind === 'name' ? 'alias' : a.kind;
      const clash = (await db.query(`SELECT 1 FROM ent_aliases WHERE entity_id = $1 AND alias_fold = $2 AND kind = $3`, [intoId, a.alias_fold, kind])).rows.length
        || (a.kind === 'name' && (await db.query(`SELECT 1 FROM ent_aliases WHERE entity_id = $1 AND alias_fold = $2 AND kind = 'name'`, [intoId, a.alias_fold])).rows.length);
      if (clash) { movedAliases.push({ id: a.id, kind: a.kind, alias: a.alias, dropped: true }); continue; }
      await db.query(`UPDATE ent_aliases SET entity_id = $2, kind = $3 WHERE id = $1`, [a.id, intoId, kind]);
      movedAliases.push({ id: a.id, kind: a.kind, alias: a.alias });
    }
    const dropped = movedAliases.filter((a) => a.dropped).map((a) => a.id);
    const droppedRows = dropped.length ? (await db.query<any>(`SELECT id::int AS id, alias, language, kind, source, created_by FROM ent_aliases WHERE id = ANY($1::bigint[])`, [dropped])).rows : [];
    if (dropped.length) await db.query(`DELETE FROM ent_aliases WHERE id = ANY($1::bigint[])`, [dropped]);
    const identifiers = (await db.query<any>(`UPDATE ent_identifiers SET entity_id = $2 WHERE entity_id = $1 RETURNING scheme, value`, [fromId, intoId])).rows.map((r) => [r.scheme, r.value]);
    const mentions = (await db.query<any>(`UPDATE ent_mentions SET entity_id = $2, updated_at = now() WHERE entity_id = $1 RETURNING id::int AS id`, [fromId, intoId])).rows.map((r) => r.id);
    const children = (await db.query<any>(`UPDATE ent_entities SET parent_id = $2, updated_at = now() WHERE parent_id = $1 AND id <> $2 RETURNING id`, [fromId, intoId])).rows.map((r) => r.id);
    await db.query(`UPDATE ent_entities SET status = 'merged', merged_into = $2, updated_at = now(), managed_by_person = true WHERE id = $1`, [fromId, intoId]);
    if (candidateId) await db.query(`UPDATE ent_match_candidates SET state = 'merged', decided_by = $2, decided_at = now(), decision_note = $3 WHERE id = $1`, [candidateId, actor.name, why]);
    await db.query(`UPDATE ent_match_candidates SET state = 'merged', decided_by = $3, decided_at = now(), decision_note = $4 WHERE state <> 'merged' AND left_id = LEAST($1, $2) AND right_id = GREATEST($1, $2)`, [fromId, intoId, actor.name, why]);
    const moved = { aliases: movedAliases, dropped_aliases: droppedRows, identifiers, mentions, children, from_status: from.status, from_managed: from.managed_by_person };
    const g = (await db.query<{ id: number }>(`INSERT INTO ent_merges (from_id, into_id, candidate_id, moved, reason, actor) VALUES ($1,$2,$3,$4::jsonb,$5,$6) RETURNING id::int AS id`,
      [fromId, intoId, candidateId ?? null, JSON.stringify(moved), why, actor.name])).rows[0]!.id;
    await change(db, fromId, actor.name, 'merged_into', { merged_into: [null, intoId] }, why);
    await change(db, intoId, actor.name, 'merged', { absorbed: fromId, aliases: movedAliases.length - dropped.length, identifiers: identifiers.length, mentions: mentions.length }, why);
    return { merge_id: g, moved: { aliases: movedAliases.length - dropped.length, identifiers: identifiers.length, mentions: mentions.length, children: children.length } };
  });
}

/** Undo a merge exactly: everything it moved goes back (rows that a later change moved elsewhere stay where they are). */
export async function undoMerge(outer: Db, mergeId: number, why: string, actor: Actor) {
  return outer.transaction(async (db) => {
    const g = (await db.query<any>(`SELECT * FROM ent_merges WHERE id = $1 FOR UPDATE`, [mergeId])).rows[0];
    if (!g) throw new EntityError('not_found', 404);
    if (g.undone_at) throw new EntityError('undone', 409, 'This merge has already been undone.');
    const from = await must(db, g.from_id, true);
    if (from.merged_into !== g.into_id) throw new EntityError('changed', 409, 'The merged entity has changed since; undo the later merge first.');
    const m = g.moved;
    let back = 0;
    for (const a of m.aliases as { id: number; kind: string; dropped?: boolean }[]) {
      if (a.dropped) continue;
      back += (await db.query(`UPDATE ent_aliases SET entity_id = $2, kind = $3 WHERE id = $1 AND entity_id = $4 RETURNING id`, [a.id, g.from_id, a.kind, g.into_id])).rows.length;
    }
    for (const a of (m.dropped_aliases ?? []) as any[]) {
      await db.query(`INSERT INTO ent_aliases (entity_id, alias, language, kind, source, created_by) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (entity_id, alias_fold, kind) DO NOTHING`,
        [g.from_id, a.alias, a.language ?? null, a.kind, a.source, a.created_by]);
    }
    // If the merged entity's preferred name was dropped as a clash and not restored, give it its name back.
    if (!(await db.query(`SELECT 1 FROM ent_aliases WHERE entity_id = $1 AND kind = 'name'`, [g.from_id])).rows.length) {
      await db.query(`INSERT INTO ent_aliases (entity_id, alias, language, kind, source, created_by) VALUES ($1,$2,$3,'name','undo of a merge',$4)`, [g.from_id, from.name, from.language, actor.name]);
    }
    for (const [scheme, value] of m.identifiers as [string, string][]) await db.query(`UPDATE ent_identifiers SET entity_id = $3 WHERE scheme = $1 AND value = $2 AND entity_id = $4`, [scheme, value, g.from_id, g.into_id]);
    if ((m.mentions as number[]).length) await db.query(`UPDATE ent_mentions SET entity_id = $2, updated_at = now() WHERE id = ANY($1::bigint[]) AND entity_id = $3`, [m.mentions, g.from_id, g.into_id]);
    if ((m.children as string[]).length) await db.query(`UPDATE ent_entities SET parent_id = $2, updated_at = now() WHERE id = ANY($1::text[]) AND parent_id = $3`, [m.children, g.from_id, g.into_id]);
    await db.query(`UPDATE ent_entities SET status = $2, merged_into = NULL, managed_by_person = $3, updated_at = now() WHERE id = $1`, [g.from_id, m.from_status === 'merged' ? 'candidate' : m.from_status, !!m.from_managed]);
    await db.query(`UPDATE ent_merges SET undone_at = now(), undone_by = $2, undo_reason = $3 WHERE id = $1`, [mergeId, actor.name, why]);
    if (g.candidate_id) await db.query(`UPDATE ent_match_candidates SET state = 'open', decided_by = NULL, decided_at = NULL, decision_note = $2 WHERE id = $1`, [g.candidate_id, `merge undone: ${why}`]);
    await db.query(`UPDATE ent_match_candidates SET state = 'open', decision_note = $3 WHERE state = 'merged' AND left_id = LEAST($1, $2) AND right_id = GREATEST($1, $2)`, [g.from_id, g.into_id, `merge undone: ${why}`]);
    await change(db, g.from_id, actor.name, 'unmerged', { merged_into: [g.into_id, null] }, why);
    await change(db, g.into_id, actor.name, 'unmerged', { released: g.from_id }, why);
    return { ok: true, aliases_back: back };
  });
}

export const splitSchema = z.object({ name: z.string().trim().min(1).max(500), type: z.enum(Object.keys(TYPES) as [EntityType, ...EntityType[]]).optional(),
  alias_ids: z.array(z.number().int().positive()).max(500).default([]), mention_ids: z.array(z.number().int().positive()).max(5000).default([]), reason, confirm: z.literal(true) }).strict();

/** Split: a new entity takes the chosen names and the chosen records' mentions. The two are recorded as distinct. */
export async function splitEntity(outer: Db, id: string, b: z.infer<typeof splitSchema>, actor: Actor) {
  return outer.transaction(async (db) => {
    const e = await must(db, id, true);
    if (e.status === 'merged') throw new EntityError('merged', 409);
    if (!b.alias_ids.length && !b.mention_ids.length) throw new EntityError('invalid', 400, 'Choose the names or the records that belong to the new entity.');
    const own = (await db.query<{ id: number; kind: string }>(`SELECT id::int AS id, kind FROM ent_aliases WHERE entity_id = $1 AND id = ANY($2::bigint[])`, [id, b.alias_ids])).rows;
    if (own.length !== b.alias_ids.length) throw new EntityError('invalid', 400, 'A chosen name does not belong to this entity.');
    if (own.some((a) => a.kind === 'name')) throw new EntityError('invalid', 400, 'The preferred name stays with this entity.');
    const ownM = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ent_mentions WHERE entity_id = $1 AND id = ANY($2::bigint[])`, [id, b.mention_ids])).rows[0]!.n;
    if (ownM !== b.mention_ids.length) throw new EntityError('invalid', 400, 'A chosen record does not name this entity.');
    const type = (b.type ?? e.type) as EntityType;
    const nid = newEntityId(type);
    await db.query(`INSERT INTO ent_entities (id, type, name, language, country, jurisdiction, parent_id, attributes, status, confidence, origin, managed_by_person, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,'{}'::jsonb,'active',$8,'admin',true,$9)`, [nid, type, b.name, e.language, e.country, e.jurisdiction, e.parent_id, e.confidence, actor.name]);
    if (b.alias_ids.length) await db.query(`UPDATE ent_aliases SET entity_id = $2 WHERE id = ANY($1::bigint[])`, [b.alias_ids, nid]);
    await db.query(`DELETE FROM ent_aliases WHERE entity_id = $1 AND alias_fold = aip_fold($2)`, [nid, b.name]);
    await db.query(`INSERT INTO ent_aliases (entity_id, alias, language, kind, source, created_by) VALUES ($1,$2,$3,'name','admin (split)',$4)`, [nid, b.name, e.language, actor.name]);
    if (b.mention_ids.length) await db.query(`UPDATE ent_mentions SET entity_id = $2, match = 'person', updated_at = now() WHERE id = ANY($1::bigint[])`, [b.mention_ids, nid]);
    const [l, r] = id < nid ? [id, nid] : [nid, id];
    await db.query(`INSERT INTO ent_match_candidates (left_id, right_id, score, signals, state, decided_by, decided_at, decision_note) VALUES ($1,$2,0,'{"method":"split"}'::jsonb,'distinct',$3,now(),$4)
      ON CONFLICT (left_id, right_id) DO UPDATE SET state = 'distinct', decided_by = $3, decided_at = now(), decision_note = $4`, [l, r, actor.name, b.reason]);
    await change(db, nid, actor.name, 'split_from', { from: id, aliases: b.alias_ids.length, mentions: b.mention_ids.length }, b.reason);
    await change(db, id, actor.name, 'split', { into: nid, aliases: b.alias_ids, mentions: b.mention_ids }, b.reason);
    return { id: nid };
  });
}

export const decisionSchema = z.object({ decision: z.enum(['merge', 'distinct', 'defer', 'reopen']), keep: z.string().trim().max(40).optional(), reason, confirm: z.boolean().optional() }).strict();

export async function decideReview(db: Db, candidateId: number, b: z.infer<typeof decisionSchema>, actor: Actor) {
  const m = (await db.query<any>(`SELECT * FROM ent_match_candidates WHERE id = $1`, [candidateId])).rows[0];
  if (!m) throw new EntityError('not_found', 404);
  if (b.decision === 'merge') {
    if (m.state !== 'open' && m.state !== 'deferred') throw new EntityError('decided', 409, 'Already decided; reopen it first.');
    if (b.confirm !== true) throw new EntityError('confirm', 400, 'A merge needs confirmation.');
    if (b.keep !== m.left_id && b.keep !== m.right_id) throw new EntityError('invalid', 400, 'Say which of the two entities is kept.');
    const from = b.keep === m.left_id ? m.right_id : m.left_id;
    return mergeEntities(db, from, b.keep!, b.reason, actor, candidateId);
  }
  if (b.decision === 'reopen') {
    if (m.state === 'merged') throw new EntityError('merged', 409, 'Undo the merge instead.');
    await db.query(`UPDATE ent_match_candidates SET state = 'open', decided_by = NULL, decided_at = NULL, decision_note = $2 WHERE id = $1`, [candidateId, b.reason]);
    return { ok: true };
  }
  if (m.state === 'merged') throw new EntityError('merged', 409, 'Undo the merge instead.');
  await db.query(`UPDATE ent_match_candidates SET state = $2, decided_by = $3, decided_at = now(), decision_note = $4 WHERE id = $1`, [candidateId, b.decision === 'distinct' ? 'distinct' : 'deferred', actor.name, b.reason]);
  for (const e of [m.left_id, m.right_id]) await change(db, e, actor.name, b.decision === 'distinct' ? 'marked_distinct' : 'review_deferred', { other: e === m.left_id ? m.right_id : m.left_id }, b.reason);
  return { ok: true };
}
