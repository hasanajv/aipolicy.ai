// Record versions and the shared publication-state vocabulary (M1.11; docs/RECORD-VERSIONS.md; migration 049).
//
// `recordVersion` is the hook the datasets' existing write functions call after they have written: it reads the record
// as stored, compares it with its latest version (content hash) and, only when it differs, writes the next version with
// the full snapshot, the field diff, who changed it, why, when, and the publication state at that version (a change of
// publication state is also a pub_events row). Calling it twice changes nothing, so hooks may be generous. The write
// functions are not rewritten; a hook is one call after the write, inside the same transaction when there is one.
//
// `syncVersions` (job "versions-sync") writes version 1 of every record that has none (the backfill) and records a
// change made by a path without a hook as "unattributed", then reconciles: every record has a version, the latest
// version equals the stored record, the latest publication state equals the mapped state of the record.
//
// Reads the dataset tables in SQL only (rule R4).
import type { Db } from '../../db.js';
import { SUBJECTS, type DatasetSubject } from '../quality/fields.js';

export type { DatasetSubject } from '../quality/fields.js';
export const PUB_STATES = {
  draft: 'Draft', in_review: 'In review', published: 'Published', unpublished: 'Unpublished', withdrawn: 'Withdrawn', archived: 'Archived',
} as const;
export type PubState = keyof typeof PUB_STATES;
/** The mapping of each dataset's own states (documentation and admin display; the SQL function aip_pub_state is the rule). */
export const PUB_STATE_MAPPING: Record<DatasetSubject, Record<string, PubState>> = {
  intel_records: { discovered: 'draft', retrieved: 'draft', processing: 'draft', classified: 'draft', awaiting_verification: 'in_review', verified: 'in_review', published: 'published', archived: 'archived', rejected: 'archived', 'deleted after publication': 'withdrawn', 'deleted, never published': 'archived' },
  intel_institutions: { awaiting_verification: 'in_review', verified: 'in_review', published: 'published', archived: 'archived', rejected: 'archived', 'deleted after publication': 'withdrawn', 'deleted, never published': 'archived' },
  im_cases: { candidate: 'draft', in_review: 'in_review', 'in_review (held)': 'in_review', published: 'published', unpublished: 'unpublished', rejected: 'archived' },
  algo_systems: { listed: 'published', hidden: 'unpublished', 'withdrawn by its source': 'archived' },
};

/** The stored record as versioned: the row without volatile columns (search vectors, updated_at, derived sort keys) and
 *  without the dates of routine re-checks (last_verified_at, Register last_seen/retrieved_at): those are observations of
 *  the source, not changes to the record. */
const SNAP: Record<DatasetSubject, string> = {
  intel_records: `SELECT r.id::text AS id, to_jsonb(r) - 'search' - 'updated_at' - 'version' - 'last_verified_at' AS snap FROM intel_records r`,
  intel_institutions: `SELECT r.id::text AS id, to_jsonb(r) - 'search' - 'updated_at' - 'last_verified_at' AS snap FROM intel_institutions r`,
  // A case's sources and timeline are part of it (content only; link-check results are observations, not edits).
  // public_updated_at, dead_primary_source and status_review_due are derived by the publication and the monthly link and
  // status checks; import_pending holds an import's proposed changes until an editor decides (not the case itself).
  // The periodic-review fields (M2.1) are record-keeping, kept in im_history, not changes to the case.
  im_cases: `SELECT r.id AS id, (to_jsonb(r) - 'search' - 'search_fold' - 'updated_at' - 'public_updated_at' - 'dead_primary_source' - 'status_review_due' - 'import_pending'
      - 'reviewer' - 'last_reviewed_at' - 'last_reviewed_by' - 'next_review_at' - 'last_checked_at' - 'review_overdue') || jsonb_build_object(
      'sources', coalesce((SELECT jsonb_agg(jsonb_build_object('url', s.url, 'title', s.title, 'publisher', s.publisher, 'type', s.type, 'date', s.date, 'language', s.language,
        'supports', s.supports, 'quote', s.quote) ORDER BY s.position, s.id) FROM im_sources s WHERE s.case_id = r.id), '[]'::jsonb),
      'timeline', coalesce((SELECT jsonb_agg(jsonb_build_object('date', t.date, 'event', t.event, 'source_index', t.source_index) ORDER BY t.position, t.id) FROM im_timeline t WHERE t.case_id = r.id), '[]'::jsonb)) AS snap
    FROM im_cases r`,
  // last_seen / retrieved_at change at every monthly refresh without any change to the entry: observations, not versions.
  // possible_duplicate_of is the Register's derived "possibly the same system" flag, recomputed over the whole register.
  // name_sort / body_sort are the list's stored sort keys (migration 180), derived from name_original / public_body.
  // first_published (migration 388) enters the snapshot only once filled, so adding the column made no new version.
  algo_systems: `SELECT r.id AS id, (to_jsonb(r) - 'search' - 'search_fold' - 'updated_at' - 'last_seen' - 'retrieved_at' - 'content_hash' - 'body_norm' - 'start_sort' - 'start_year' - 'possible_duplicate_of' - 'name_sort' - 'body_sort' - 'first_published')
      || jsonb_strip_nulls(jsonb_build_object('first_published', r.first_published)) AS snap FROM algo_systems r`,
};
const NATIVE: Record<DatasetSubject, (s: string) => string> = {
  intel_records: (s) => `${s}->>'state'`,
  intel_institutions: (s) => `${s}->>'state'`,
  im_cases: (s) => `(${s}->>'state') || CASE WHEN coalesce(${s}->>'hold_reason', '') <> '' THEN ' (held)' ELSE '' END`,
  algo_systems: (s) => `CASE WHEN coalesce(${s}->>'hidden_at', '') <> '' THEN 'hidden' WHEN coalesce(${s}->>'withdrawn_at', '') <> '' THEN 'withdrawn by its source' ELSE 'listed' END`,
};

/**
 * Further record types (the observatories' tables, M3.0) register their snapshot here: `snap` selects (id, snap) for
 * every record of the type, `native` gives the native state label from a snapshot expression. Registered by
 * modules/observatory/registry.ts when an observatory is defined; nothing else changes for the four datasets.
 */
interface ExtraSubject { snap: string; native: (s: string) => string; history: string }
const EXTRA = new Map<string, ExtraSubject>();
export function registerVersionSubject(t: string, def: ExtraSubject) { EXTRA.set(t, def); }
export const versionSubjects = (): string[] => [...SUBJECTS, ...EXTRA.keys()];
const snapOf = (t: string) => (SNAP as Record<string, string>)[t] ?? EXTRA.get(t)?.snap;
const nativeOf = (t: string) => (NATIVE as Record<string, (s: string) => string>)[t] ?? EXTRA.get(t)!.native;

export interface VersionContext { by: string; reason?: string | null; origin: string }
type Scope = { ids: string[] } | { unversioned: true } | { all: true };

async function capture(db: Db, t: string, scope: Scope, ctx: VersionContext): Promise<number> {
  const params: unknown[] = [t, ctx.by, ctx.reason ?? null, ctx.origin];
  let filter = 'true', lastFilter = 'true';
  if ('ids' in scope) {
    if (!scope.ids.length) return 0;
    params.push(scope.ids);
    filter = `s.id = ANY($5::text[])`; lastFilter = `subject_id = ANY($5::text[])`;
  } else if ('unversioned' in scope) {
    filter = `NOT EXISTS (SELECT 1 FROM rec_versions v WHERE v.subject_type = $1 AND v.subject_id = s.id)`; lastFilter = 'false';
  }
  const snapSql = snapOf(t);
  if (!snapSql) throw new Error(`no version snapshot registered for ${t}`);
  const sql = `WITH cur AS (SELECT s.id, s.snap FROM (${snapSql}) s WHERE ${filter}),
    last AS (SELECT DISTINCT ON (subject_id) subject_id, version, snapshot, content_hash, pub_state FROM rec_versions WHERE subject_type = $1 AND ${lastFilter} ORDER BY subject_id, version DESC),
    next AS (
      SELECT c.id, coalesce(l.version, 0) + 1 AS version, c.snap, md5(c.snap::text) AS hash, l.snapshot AS prev, l.pub_state AS prev_state, l.version IS NOT NULL AS had FROM cur c LEFT JOIN last l ON l.subject_id = c.id
      WHERE l.content_hash IS DISTINCT FROM md5(c.snap::text)
      UNION ALL   -- deleted since the latest version
      SELECT l.subject_id, l.version + 1, NULL::jsonb, 'deleted', l.snapshot, l.pub_state, true FROM last l
      WHERE ${'unversioned' in scope ? 'false' : 'true'} AND l.content_hash <> 'deleted' AND NOT EXISTS (SELECT 1 FROM cur c WHERE c.id = l.subject_id)),
    ins AS (
      INSERT INTO rec_versions (subject_type, subject_id, version, snapshot, changes, content_hash, pub_state, native_state, changed_by, reason, origin)
      SELECT $1, n.id, n.version, n.snap,
        CASE WHEN NOT n.had OR n.prev IS NULL OR n.snap IS NULL THEN '{}'::jsonb ELSE (SELECT coalesce(jsonb_object_agg(k, jsonb_build_object('from', n.prev->k, 'to', n.snap->k)), '{}'::jsonb)
          FROM (SELECT jsonb_object_keys(n.snap) UNION SELECT jsonb_object_keys(n.prev)) kk(k) WHERE (n.prev->k) IS DISTINCT FROM (n.snap->k)) END,
        n.hash, aip_pub_state($1, n.snap), ${nativeOf(t)('n.snap')}, $2, $3, $4
      FROM next n ON CONFLICT (subject_type, subject_id, version) DO NOTHING
      RETURNING subject_id, version, pub_state, changed_by, reason, at),
    ev AS (INSERT INTO pub_events (subject_type, subject_id, version, from_state, to_state, changed_by, reason, at)
      SELECT $1, i.subject_id, i.version, n.prev_state, i.pub_state, i.changed_by, i.reason, i.at FROM ins i JOIN next n ON n.id = i.subject_id
      WHERE n.had AND n.prev_state IS DISTINCT FROM i.pub_state RETURNING 1)
    SELECT count(*)::int AS n FROM ins`;
  return Number((await db.query<{ n: number }>(sql, params)).rows[0]!.n);
}

/**
 * The hook: record the current state of one or more records as their next version, if it differs from the latest one.
 * `origin` names the write function (e.g. "incidents.publishCase"). Returns the number of versions written.
 */
export async function recordVersion(db: Db, t: DatasetSubject | string, ids: string | (string | null | undefined)[], ctx: VersionContext): Promise<number> {
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).filter((x): x is string => !!x).map(String))];
  return capture(db, t, { ids: list }, ctx);
}

export interface VersionsReconciliation { check: string; expected: number; actual: number; ok: boolean }
export class VersionsReconciliationError extends Error {
  constructor(public readonly reconciliation: VersionsReconciliation[]) { super(`versions reconciliation failed: ${reconciliation.filter((r) => !r.ok).map((r) => r.check).join(', ')}`); }
}
const NATIVE_HISTORY: Record<DatasetSubject, string> = { intel_records: 'intel_record_versions', intel_institutions: 'the activity log', im_cases: 'im_history', algo_systems: 'algo_changes and the Register run log' };

/** Backfill version 1 of every record, record unattributed changes, reconcile. One transaction; a mismatch rolls it back. */
export async function syncVersions(outer: Db, by = 'versions-sync') {
  return outer.transaction(async (db) => {
    const created: Record<string, number> = {}, unattributed: Record<string, number> = {};
    for (const t of versionSubjects()) {
      created[t] = await capture(db, t, { unversioned: true }, { by: 'backfill (M1.11)', reason: `Version 1: the record as stored when versioning began (earlier history stays in ${(NATIVE_HISTORY as Record<string, string>)[t] ?? EXTRA.get(t)?.history})`, origin: 'backfill' });
      unattributed[t] = await capture(db, t, { all: true }, { by: `unattributed (detected by ${by})`, reason: 'Changed by a write path that records no version itself; detected by the version sweep', origin: 'sweep' });
    }
    const rec: VersionsReconciliation[] = [];
    const one = async (sql: string) => Number((await db.query<{ n: number }>(sql)).rows[0]!.n);
    const push = (check: string, expected: number, actual: number) => rec.push({ check, expected, actual, ok: expected === actual });
    for (const t of versionSubjects()) {
      const latest = `(SELECT DISTINCT ON (subject_id) * FROM rec_versions WHERE subject_type = '${t}' ORDER BY subject_id, version DESC)`;
      push(`${t}: records = records with a current version`, await one(`SELECT count(*)::int AS n FROM ${t}`), await one(`SELECT count(*)::int AS n FROM ${latest} l WHERE l.content_hash <> 'deleted'`));
      push(`${t}: latest version differs from the stored record`, 0, await one(`SELECT count(*)::int AS n FROM (${snapOf(t)}) s JOIN ${latest} l ON l.subject_id = s.id WHERE l.content_hash <> md5(s.snap::text)`));
      push(`${t}: latest publication state differs from the mapped state`, 0, await one(`SELECT count(*)::int AS n FROM pub_states p JOIN ${latest} l ON l.subject_id = p.subject_id WHERE p.subject_type = '${t}' AND l.pub_state IS DISTINCT FROM p.pub_state`));
      push(`${t}: version numbers with gaps`, 0, await one(`SELECT count(*)::int AS n FROM (SELECT subject_id FROM rec_versions WHERE subject_type = '${t}' GROUP BY 1 HAVING max(version) <> count(*)) g`));
    }
    if (rec.some((r) => !r.ok)) throw new VersionsReconciliationError(rec);
    const group = async (sql: string) => (await db.query<any>(sql)).rows;
    return {
      stats: { backfilled: created, unattributed },
      reconciliation: rec,
      totals: {
        versions: await group(`SELECT subject_type, count(*)::int AS versions, count(DISTINCT subject_id)::int AS records FROM rec_versions GROUP BY 1 ORDER BY 1`),
        pub_states: await group(`SELECT subject_type, pub_state, count(*)::int AS n FROM pub_states GROUP BY 1, 2 ORDER BY 1, 3 DESC`),
        pub_events: await one(`SELECT count(*)::int AS n FROM pub_events`),
      },
    };
  });
}

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ?? null);
/** The admin history of one record: versions (newest first) with their field diffs, and the publication-state changes. */
export async function recordHistory(db: Db, t: DatasetSubject | string, id: string, limit = 100) {
  const versions = (await db.query<any>(`SELECT version, changes, content_hash = 'deleted' AS deleted, pub_state, native_state, changed_by, reason, origin, at
    FROM rec_versions WHERE subject_type = $1 AND subject_id = $2 ORDER BY version DESC LIMIT $3`, [t, id, limit])).rows;
  const events = (await db.query<any>(`SELECT version, from_state, to_state, changed_by, reason, at FROM pub_events WHERE subject_type = $1 AND subject_id = $2 ORDER BY version DESC`, [t, id])).rows;
  const state = (await db.query<any>(`SELECT native_state, pub_state FROM pub_states WHERE subject_type = $1 AND subject_id = $2`, [t, id])).rows[0] ?? null;
  return {
    current: state, states: PUB_STATES,
    versions: versions.map((v) => ({ ...v, at: iso(v.at), changes: Object.entries(v.changes ?? {}).map(([field, d]: [string, any]) => ({ field, from: d?.from ?? null, to: d?.to ?? null })) })),
    events: events.map((e) => ({ ...e, at: iso(e.at) })),
  };
}
export async function versionSnapshot(db: Db, t: DatasetSubject | string, id: string, version: number) {
  const r = (await db.query<any>(`SELECT version, snapshot, pub_state, changed_by, reason, at FROM rec_versions WHERE subject_type = $1 AND subject_id = $2 AND version = $3`, [t, id, version])).rows[0];
  return r ? { ...r, at: iso(r.at) } : null;
}
