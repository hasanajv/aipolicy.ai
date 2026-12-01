// aipolicy 2.0, Phase 2, WP2.4 — duplicates ACROSS databases (docs/KNOWLEDGE-ENGINE.md §5; migration 289).
//
// The deduplication engine (engine.ts, M4.9) compares records within one database. This step runs the SAME loaders
// (sources.ts) and the SAME explained scoring rules over all databases together and keeps only pairs of records of two
// different databases. Two adjustments for comparing across databases, both explained in the reasons:
//   * the "kind of record" rule is not applied (every database has its own kinds, so it would count against every pair);
//   * organisations are compared by canonical entity alone, whatever role each record gives it (the Register's public
//     body can be the Incident Map's deployer).
// A pair where one record was compiled from the other (obs_records.origin_ref) is never proposed: it is a known link
// (the graph's DERIVED_FROM edge), not a duplicate. A person decides every pair (`decideCross`); records of different
// databases are never merged: "same" records a confirmed SAME_SUBJECT relationship, "related" a confirmed RELATES_TO,
// "different" is remembered, "defer" waits. No AI, no network.
import type { Db } from '../../db.js';
import { bandOf, generatePairs, RULES_VERSION, THRESHOLD, type Pair } from './engine.js';
import { datasetSources, type DedupRecord } from './sources.js';
import { DedupError } from './decide.js';
import { CROSS_TITLE_SQL as TITLE } from './titles.js';

export const CROSS_RULES_VERSION = 1;
export const CROSS_DECISIONS = ['same', 'related', 'different', 'defer'] as const;
export type CrossDecision = (typeof CROSS_DECISIONS)[number];

/** Recorded origins: obs record key → the key of the record it was compiled from. */
async function originsOf(db: Db): Promise<Map<string, string>> {
  const rows = (await db.query<{ a: string; b: string }>(`SELECT 'obs_records:' || o.id AS a,
      CASE o.origin WHEN 'seed:incident-map' THEN 'im_cases:' WHEN 'seed:algorithm-register' THEN 'algo_systems:' WHEN 'seed:law-and-standards' THEN 'intel_records:' END || o.origin_ref AS b
    FROM obs_records o WHERE o.origin IN ('seed:incident-map', 'seed:algorithm-register', 'seed:law-and-standards') AND o.origin_ref IS NOT NULL`)).rows;
  return new Map(rows.map((r) => [r.a, r.b]));
}

export interface CrossRunResult { run_id: number; records: number; blocks: number; compared: number; proposed: number; derived_skipped: number; created: number; updated: number; superseded: number; decided_kept: number; open: number; ms: number }

/** One run over every database (one transaction). Idempotent: an unchanged corpus changes nothing but last_seen_at. */
export async function runCrossDuplicates(outer: Db, o: { by: string }): Promise<CrossRunResult> {
  const t0 = Date.now();
  const runId = Number((await outer.query<{ id: string }>(`INSERT INTO ke_runs (kind, run_by, rules_version) VALUES ('cross_duplicates', $1, $2) RETURNING id`, [o.by, CROSS_RULES_VERSION])).rows[0]!.id);
  try {
    const res = await outer.transaction(async (db) => {
      const records: DedupRecord[] = [];
      for (const src of await datasetSources(db)) {
        for (const r of await src.load(db)) records.push({ ...r, id: `${r.subject_type}:${r.id}`, kind: null, flagged_with: null, source: null,
          entities: [...new Set(r.entities.map((e) => e.slice(e.lastIndexOf(':') + 1)).filter((e) => e.startsWith('E-')))] });
      }
      const { pairs, stats } = generatePairs(records, { cross: true });
      const origin = await originsOf(db);
      const byId = new Map(records.map((r) => [r.id, r]));
      const kept: Pair[] = [];
      let derivedSkipped = 0;
      for (const p of pairs) {
        if (origin.get(p.left) === p.right || origin.get(p.right) === p.left) { derivedSkipped++; continue; }
        // Two records compiled from the same record of a third database: said in the reasons (no weight: it is context).
        const o = origin.get(p.left);
        if (o && o === origin.get(p.right)) p.reasons.push({ code: 'same_origin', label: 'Both were compiled from the same record of another database', weight: 0, detail: { origin: o } });
        kept.push(p);
      }
      const decided = new Set((await db.query<{ k: string }>(`SELECT left_type || ':' || left_id || '|' || right_type || ':' || right_id AS k FROM ke_cross_candidates WHERE state IN ('same','different','related')`)).rows.map((r) => r.k));
      const fresh = kept.filter((p) => !decided.has(`${p.left}|${p.right}`));
      const split = (k: string) => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)] as const; };
      let created = 0, updated = 0;
      for (let i = 0; i < fresh.length; i += 500) {
        const part = fresh.slice(i, i + 500).map((p) => {
          const [lt, li] = split(p.left), [rt, ri] = split(p.right);
          return { lt, li, rt, ri, ld: byId.get(p.left)!.dataset, rd: byId.get(p.right)!.dataset, score: p.score, band: bandOf(p.score), reasons: p.reasons, block: p.block };
        });
        const rows = (await db.query<{ ins: boolean }>(`INSERT INTO ke_cross_candidates AS c (left_type, left_id, right_type, right_id, left_dataset, right_dataset, score, band, reasons, block, rules_version, last_run_id)
            SELECT x.lt, x.li, x.rt, x.ri, x.ld, x.rd, x.score, x.band, x.reasons, x.block, $1, $2
            FROM jsonb_to_recordset($3::jsonb) AS x(lt text, li text, rt text, ri text, ld text, rd text, score real, band text, reasons jsonb, block text)
          ON CONFLICT (left_type, left_id, right_type, right_id) DO UPDATE SET score = EXCLUDED.score, band = EXCLUDED.band, reasons = EXCLUDED.reasons, block = EXCLUDED.block,
            rules_version = EXCLUDED.rules_version, last_run_id = EXCLUDED.last_run_id, last_seen_at = now(),
            state = CASE WHEN c.state = 'superseded' THEN 'open' ELSE c.state END, superseded_reason = CASE WHEN c.state = 'superseded' THEN NULL ELSE c.superseded_reason END
          WHERE c.state IN ('open','deferred','superseded') RETURNING (xmax = 0) AS ins`, [CROSS_RULES_VERSION, runId, JSON.stringify(part)])).rows;
        for (const r of rows) if (r.ins) created++; else updated++;
      }
      const superseded = (await db.query(`UPDATE ke_cross_candidates SET state = 'superseded', superseded_reason = 'No longer proposed by the rules (a record changed, was removed or is now a known origin)', last_run_id = $1
          WHERE state IN ('open','deferred') AND last_run_id IS DISTINCT FROM $1 RETURNING id`, [runId])).rows.length;
      const open = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ke_cross_candidates WHERE state IN ('open','deferred')`)).rows[0]!.n;
      return { records: stats.records, blocks: stats.blocks, compared: stats.compared, proposed: kept.length, derived_skipped: derivedSkipped, created, updated, superseded, decided_kept: kept.length - fresh.length, open };
    });
    const out = { run_id: runId, ...res, ms: Date.now() - t0 };
    await outer.query(`UPDATE ke_runs SET finished_at = now(), stats = $2::jsonb WHERE id = $1`, [runId, JSON.stringify({ ...out, engine_rules_version: RULES_VERSION, threshold: THRESHOLD })]);
    return out;
  } catch (e) {
    await outer.query(`UPDATE ke_runs SET finished_at = now(), error = $2 WHERE id = $1`, [runId, (e as Error).message.slice(0, 2000)]);
    throw e;
  }
}

// ------------------------------------------------------------------ reading and deciding (admin)

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));

export async function listCross(db: Db, q: { state?: string; band?: string; page?: string }, visible: string[]) {
  const state = ['open', 'deferred', 'same', 'different', 'related', 'superseded', 'all'].includes(q.state ?? '') ? q.state! : 'open';
  const params: unknown[] = [visible];
  const where = [`c.left_dataset = ANY($1::text[])`, `c.right_dataset = ANY($1::text[])`];
  if (state !== 'all') { params.push(state); where.push(`c.state = $${params.length}`); }
  if (q.band && ['high', 'medium', 'low'].includes(q.band)) { params.push(q.band); where.push(`c.band = $${params.length}`); }
  const page = Math.max(1, Number(q.page) || 1), pageSize = 50;
  const w = where.join(' AND ');
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ke_cross_candidates c WHERE ${w}`, params)).rows[0]!.n;
  const items = (await db.query<any>(`SELECT c.id, c.left_type, c.left_id, c.right_type, c.right_id, c.left_dataset, c.right_dataset, c.score, c.band, c.reasons, c.state, c.decided_by, c.decided_at, c.decision_note,
      c.first_seen_at, ${TITLE('c.left_type', 'c.left_id')} AS left_title, ${TITLE('c.right_type', 'c.right_id')} AS right_title
    FROM ke_cross_candidates c WHERE ${w} ORDER BY c.score DESC, c.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, params)).rows
    .map((r) => ({ ...r, decided_at: iso(r.decided_at), first_seen_at: iso(r.first_seen_at) }));
  const counts = (await db.query<any>(`SELECT state, band, count(*)::int AS n FROM ke_cross_candidates c WHERE c.left_dataset = ANY($1::text[]) AND c.right_dataset = ANY($1::text[]) GROUP BY 1, 2 ORDER BY 1, 2`, [visible])).rows;
  return { items, total, page, pageSize, state, counts };
}

export async function crossPair(db: Db, id: number) {
  const c = (await db.query<any>(`SELECT c.*, ${TITLE('c.left_type', 'c.left_id')} AS left_title, ${TITLE('c.right_type', 'c.right_id')} AS right_title FROM ke_cross_candidates c WHERE c.id = $1`, [id])).rows[0];
  if (!c) return null;
  const side = async (t: string, i: string) => (await db.query<any>(`SELECT record_key, subject_type, record_id, dataset, record_type, title, description, country, responsible_institution, organisation,
      published_on, adopted_on, source_url, source_type, source_authority, verification_status, human_review, evidence_class, pub_state, is_public, provenance FROM ke_records WHERE subject_type = $1 AND record_id = $2`, [t, i])).rows[0] ?? null;
  return { pair: { ...c, decided_at: iso(c.decided_at), first_seen_at: iso(c.first_seen_at), last_seen_at: iso(c.last_seen_at) },
    left: await side(c.left_type, c.left_id), right: await side(c.right_type, c.right_id),
    note: 'Records of two databases are never merged: "same" and "related" record a confirmed relationship; both records stay unchanged in their databases.' };
}

export interface CrossActor { name: string; staffId: string }

/** A person's decision on one pair (one transaction). */
export async function decideCross(outer: Db, id: number, decision: CrossDecision, reason: string, actor: CrossActor) {
  if (!CROSS_DECISIONS.includes(decision)) throw new DedupError('invalid_decision', 400);
  const why = (reason ?? '').trim();
  if (!why) throw new DedupError('reason_required', 400);
  if (why.length > 2000) throw new DedupError('reason_too_long', 400);
  return outer.transaction(async (db) => {
    const c = (await db.query<any>(`SELECT * FROM ke_cross_candidates WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!c) throw new DedupError('not_found', 404);
    if (!['open', 'deferred'].includes(c.state)) throw new DedupError('already_decided', 409, undefined, { state: c.state });
    let relId: number | null = null;
    if (decision === 'same' || decision === 'related') {
      const relation = decision === 'same' ? 'SAME_SUBJECT' : 'RELATES_TO';
      relId = Number((await db.query<{ id: string }>(`INSERT INTO rel_relationships (relation, from_type, from_id, to_type, to_id, directed, basis, rule, rules_version, risk, status,
          proposed_by, decided_by, decided_by_staff, decided_at, decision_reason, note)
        VALUES ($1,$2,$3,$4,$5,false,'rule','cross_duplicate',$6,'standard','confirmed','rule: cross_duplicate',$7,$8,now(),$9,$10)
        ON CONFLICT (relation, from_type, from_id, to_type, to_id) DO UPDATE SET status = 'confirmed', decided_by = EXCLUDED.decided_by, decided_by_staff = EXCLUDED.decided_by_staff,
          decided_at = now(), decision_reason = EXCLUDED.decision_reason, gone_at = NULL, updated_at = now()
        RETURNING id`, [relation, c.left_type, c.left_id, c.right_type, c.right_id, CROSS_RULES_VERSION, actor.name, actor.staffId, why,
        `Cross-database duplicate review pair ${c.id} (score ${c.score}, ${c.band})`])).rows[0]!.id);
      const reasons = (c.reasons as { label: string; weight: number; detail?: { urls?: string[] } }[]) ?? [];
      const url = reasons.flatMap((r) => r.detail?.urls ?? [])[0] ?? null;
      await db.query(`INSERT INTO rel_evidence (relationship_id, url, quotation, location, what, added_by) VALUES ($1,$2,$3,'cross-database duplicate review',$4,$5)`,
        [relId, url, reasons.filter((r) => r.weight > 0).map((r) => r.label).join('; ').slice(0, 4000) || 'Reviewed side by side', decision === 'same' ? 'A person found that both records describe the same thing' : 'A person found the two records related', actor.name]);
      await db.query(`INSERT INTO rel_decisions (rel_key, origin, decision, reason, decided_by, decided_by_staff, snapshot) VALUES ($1,'rel_relationships','confirmed',$2,$3,$4,$5::jsonb)`,
        [`rel:${relId}`, why, actor.name, actor.staffId, JSON.stringify({ relation, from: `${c.left_type}:${c.left_id}`, to: `${c.right_type}:${c.right_id}`, cross_candidate: c.id, reasons: c.reasons })]);
    }
    const state = decision === 'defer' ? 'deferred' : decision;
    await db.query(`UPDATE ke_cross_candidates SET state = $2, decided_by = $3, decided_by_staff = $4, decided_at = now(), decision_note = $5, relationship_id = $6 WHERE id = $1`,
      [id, state, actor.name, actor.staffId, why, relId]);
    await db.query(`INSERT INTO dd_decisions (candidate_id, subject_type, left_id, right_id, decision, applied, reason, actor) VALUES ($1,'ke_cross',$2,$3,$4,$5::jsonb,$6,$7)`,
      [id, `${c.left_type}:${c.left_id}`, `${c.right_type}:${c.right_id}`, decision, JSON.stringify(relId ? { relationship: `rel:${relId}` } : {}), why, actor.name]);
    return { id, state, relationship: relId ? `rel:${relId}` : null, left: { dataset: c.left_dataset, type: c.left_type, id: c.left_id }, right: { dataset: c.right_dataset, type: c.right_type, id: c.right_id } };
  });
}
