// The kind of risk evidence of a record of the AI Risk Intelligence Observatory, decided by a PERSON (migration 291;
// docs/OBSERVATORIES.md §4.3). The written rules per database (draws.ts) set it for incidents, enforcement, model risks and
// bias evaluations; research is "not classified" until a person decides. A decision needs a staff account and a reason;
// it supersedes the earlier one (kept). Never AI.
import type { Db } from '../../db.js';
import { drawSql } from './draws.js';
import { RISK_CATEGORIES, RISK_EVIDENCE, type RiskEvidence } from './taxonomy.js';

export class RiskDecisionError extends Error { constructor(public readonly field: string, m: string) { super(m); } }

export interface RiskDecisionInput { record_key: string; evidence: RiskEvidence; categories?: string[]; reason: string; source_url?: string | null }

export async function decideRisk(outer: Db, b: RiskDecisionInput, staff: { id: string; name: string }) {
  if (!(b.evidence in RISK_EVIDENCE)) throw new RiskDecisionError('evidence', 'documented_event, potential_risk or speculative_scenario');
  const cats = [...new Set(b.categories ?? [])];
  if (cats.some((c) => !RISK_CATEGORIES.includes(c))) throw new RiskDecisionError('categories', 'unknown risk category');
  if (!b.reason || b.reason.trim().length < 10) throw new RiskDecisionError('reason', 'a reason of at least 10 characters');
  if (b.source_url && !/^https?:\/\/\S{3,2000}$/.test(b.source_url)) throw new RiskDecisionError('source_url', 'a web address');
  const drawn = (await outer.query(`SELECT 1 FROM (${drawSql('ai-risk')}) d WHERE d.record_key = $1 LIMIT 1`, [b.record_key])).rows.length;
  if (!drawn) throw new RiskDecisionError('record_key', 'not a record of the AI Risk Intelligence Observatory');
  return outer.transaction(async (db) => {
    const prev = (await db.query<{ id: number; evidence: string }>(`UPDATE obsv_risk_decisions SET superseded_at = now() WHERE record_key = $1 AND superseded_at IS NULL RETURNING id::int AS id, evidence`, [b.record_key])).rows[0] ?? null;
    const row = (await db.query<{ id: number }>(`INSERT INTO obsv_risk_decisions (record_key, evidence, categories, reason, source_url, decided_by, decided_by_staff) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id::int AS id`,
      [b.record_key, b.evidence, cats, b.reason.trim().slice(0, 2000), b.source_url ?? null, staff.name, staff.id])).rows[0]!;
    return { id: row.id, previous: prev };
  });
}

export async function riskDecisions(db: Db, recordKey: string) {
  return (await db.query<any>(`SELECT id::int AS id, evidence, categories, reason, source_url, decided_by, decided_at, superseded_at FROM obsv_risk_decisions WHERE record_key = $1 ORDER BY id DESC`, [recordKey])).rows;
}
