// M5.1 — relationship PROPOSALS by fixed rules (no AI). A rule only proposes (status 'proposed', basis 'rule', with the
// rule's code and version and its evidence); a person confirms or rejects in the relationships review list.
//
// Rules version 1 (both "low risk": a structured field of an official register, read verbatim):
//   register_public_body  Algorithm Register entry names a public body, matched to a canonical entity (M1.7 mention,
//                         role public_body) → (entity) USES (entry). Evidence: the entry's record claim (ev_claims, field
//                         'record': the register's own entry, its document and address) and the field as written.
//   register_developer    the entry names an external developer, matched to an entity (role developer) → (entity)
//                         PROVIDES (entry). Same evidence.
// Co-mention is not a relationship: nothing is proposed from two records naming the same thing.
//
// Idempotent: an existing relationship (proposed, confirmed or rejected) is never changed, except that a proposal whose
// source no longer states it (the mention is gone, the entity merged or rejected, the entry withdrawn) is marked gone
// (kept, out of the review list) and comes back if the source states it again. A decided relationship is never touched.
import type { Db } from '../../db.js';

export const RULES_VERSION = 1;
export const RULES = {
  register_public_body: { relation: 'USES', role: 'public_body', what: 'The official register names this body as the public body of the entry' },
  register_developer: { relation: 'PROVIDES', role: 'developer', what: 'The official register names this organisation as the developer of the entry' },
} as const;

export async function runRelationshipRules(outer: Db, o: { rules?: (keyof typeof RULES)[] } = {}) {
  const out: Record<string, { stated: number; created: number; gone: number; back: number }> = {};
  for (const [code, r] of Object.entries(RULES) as [keyof typeof RULES, typeof RULES[keyof typeof RULES]][]) {
    if (o.rules && !o.rules.includes(code)) continue;
    out[code] = await outer.transaction(async (db) => {
      // What the source states now: one row per (entity, entry), the first mention's field as written.
      const stated = `SELECT DISTINCT ON (m.entity_id, m.subject_id) m.entity_id, m.subject_id, m.raw_value, m.field FROM ent_mentions m
          JOIN ent_entities e ON e.id = m.entity_id AND e.status NOT IN ('merged','rejected')
          JOIN algo_systems a ON a.id = m.subject_id AND a.withdrawn_at IS NULL
          WHERE m.subject_type = 'algo_systems' AND m.role = $1 AND m.gone_at IS NULL ORDER BY m.entity_id, m.subject_id, m.id`;
      const created = (await db.query<{ id: string; to_id: string; raw_value: string | null; field: string }>(`
          WITH s AS (${stated}), ins AS (
            INSERT INTO rel_relationships (relation, from_type, from_id, to_type, to_id, directed, basis, rule, rules_version, risk, proposed_by)
            SELECT $2, 'ent_entities', s.entity_id, 'algo_systems', s.subject_id, true, 'rule', $3, $4, 'low', 'rule: ' || $3 FROM s
            ON CONFLICT (relation, from_type, from_id, to_type, to_id) DO NOTHING RETURNING id, to_id, from_id)
          SELECT ins.id::text AS id, ins.to_id, s.raw_value, s.field FROM ins JOIN s ON s.entity_id = ins.from_id AND s.subject_id = ins.to_id`,
      [r.role, r.relation, code, RULES_VERSION])).rows;
      for (const c of created) {
        await db.query(`INSERT INTO rel_evidence (relationship_id, document_id, claim_id, url, quotation, location, what, added_by)
            SELECT $1, c.document_id, c.id, coalesce(c.url, a.entry_url), $2, $3, $4, 'rule: ' || $5 FROM algo_systems a
            LEFT JOIN LATERAL (SELECT x.id, x.document_id, x.url FROM ev_claims x WHERE x.subject_type = 'algo_systems' AND x.subject_id = a.id AND x.field = 'record' AND x.superseded_at IS NULL ORDER BY x.id LIMIT 1) c ON true
            WHERE a.id = $6`,
        [Number(c.id), c.raw_value?.slice(0, 4000) ?? null, `register field ${c.field}`, r.what, code, c.to_id]);
      }
      const gone = (await db.query(`UPDATE rel_relationships x SET gone_at = now(), updated_at = now() WHERE x.rule = $1 AND x.status = 'proposed' AND x.gone_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM (${stated.replace('$1', '$2')}) s WHERE s.entity_id = x.from_id AND s.subject_id = x.to_id) RETURNING x.id`, [code, r.role])).rows.length;
      const back = (await db.query(`UPDATE rel_relationships x SET gone_at = NULL, updated_at = now() WHERE x.rule = $1 AND x.status = 'proposed' AND x.gone_at IS NOT NULL
          AND EXISTS (SELECT 1 FROM (${stated.replace('$1', '$2')}) s WHERE s.entity_id = x.from_id AND s.subject_id = x.to_id) RETURNING x.id`, [code, r.role])).rows.length;
      const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${stated}) s`, [r.role])).rows[0]!.n;
      return { stated: n, created: created.length, gone, back };
    });
  }
  return out;
}
