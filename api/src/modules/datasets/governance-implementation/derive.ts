// Deterministic derivation (no AI, no network): where the platform's own PUBLISHED data answers a de jure, institutional or
// de facto indicator exactly as its coding rules say, a written rule PROPOSES the value with its evidence (the published
// records it rests on). A person confirms every proposal (gov_obs_confirmed_by_a_person); nothing derived is public before.
//
// A rule only ever proposes a VALUE. Where the data shows nothing, nothing is proposed: absence in our data is not evidence
// of absence, so a derivation never proposes "no", 0 or a missing-data state (gov_obs_derived_states_a_value).
//
// Reads other datasets' tables in SQL only (boundary rule R1: no import of another dataset module). A table that does not
// exist yet (an observatory not built on this database) gives no proposal.
import type { Db } from '../../../db.js';
import { jobStamp } from '../../jobs/context.js';

export interface DerivedRow { j: string; n: number; refs: Record<string, unknown>[] }
export interface Rule {
  id: string; label: string;
  /** the value proposed from a row: a code of the indicator's list, or a count */
  value: (r: DerivedRow) => { value_code?: string; value_number?: number };
  /** a table that must exist for the rule to run */
  needs: string;
  sql: string;
  source: (r: DerivedRow) => { source_url: string; source_title: string; source_publisher: string };
}

const SITE = 'https://aipolicy.ai';
const LAW = (cond: string) => `
  SELECT r.country AS j, count(*)::int AS n,
    jsonb_agg(jsonb_build_object('type', 'intel_records', 'dataset', 'law-and-standards', 'id', r.id::text, 'title', r.title, 'status', r.status, 'subtype', r.subtype,
      'official_url', r.official_url, 'page', '/intelligence-hub/record/?id=' || r.id::text) ORDER BY r.title, r.id) AS refs
  FROM intel_records r JOIN countries c ON c.code = r.country
  WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL AND ${cond}
  GROUP BY r.country`;
const REGISTERS = (levels: string[]) => `
  SELECT s.jurisdiction AS j, sum(x.n)::int AS n,
    jsonb_agg(jsonb_build_object('type', 'algo_sources', 'dataset', 'algorithm-register', 'id', s.id, 'title', s.name, 'owner', s.owner, 'level', s.level,
      'official_url', s.url, 'entries_held', x.n, 'retrieved_at', s.retrieved_at) ORDER BY s.id) AS refs
  FROM algo_sources s JOIN countries c ON c.code = s.jurisdiction
  JOIN LATERAL (SELECT count(*)::int AS n FROM algo_systems a WHERE a.source_id = s.id AND a.withdrawn_at IS NULL AND a.hidden_at IS NULL) x ON true
  WHERE s.kind = 'official_register' AND s.ingested AND s.url IS NOT NULL AND x.n > 0 AND s.level IN (${levels.map((l) => `'${l}'`).join(', ')})
  GROUP BY s.jurisdiction`;
/** Published records of an observatory on the shared scaffold, joined to its own table. */
const OBS = (dataset: string, table: string, slug: string, urlCol: string, cond: string) => `
  SELECT o.country AS j, count(*)::int AS n,
    jsonb_agg(jsonb_build_object('type', 'obs_records', 'dataset', '${dataset}', 'id', o.id, 'title', o.title,
      'official_url', coalesce(${urlCol}, (SELECT s.url FROM obs_sources s WHERE s.record_id = o.id ORDER BY s.position LIMIT 1)), 'page', '/${slug}/record/?id=' || o.id) ORDER BY o.id) AS refs
  FROM obs_records o JOIN ${table} x ON x.id = o.id JOIN countries c ON c.code = o.country
  WHERE o.dataset = '${dataset}' AND o.state = 'published' AND ${cond}
  GROUP BY o.country`;

const firstPage = (r: DerivedRow) => `${SITE}${String(r.refs[0]?.page ?? '/')}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const yes = () => ({ value_code: 'yes' });
const lawSource = (r: DerivedRow) => ({ source_url: firstPage(r), source_title: `Global AI Law & Standards Database: ${plural(r.n, 'published record', 'published records')}`, source_publisher: 'aipolicy (records resting on the official texts)' });
const registerSource = (r: DerivedRow) => ({ source_url: String(r.refs[0]?.official_url), source_title: `Global Algorithm Register: ${plural(r.refs.length, 'official register', 'official registers')} held`, source_publisher: String(r.refs[0]?.owner ?? 'official register') });
const obsSource = (name: string) => (r: DerivedRow) => ({ source_url: firstPage(r), source_title: `${name}: ${plural(r.n, 'published record', 'published records')}`, source_publisher: 'aipolicy (records resting on official sources)' });

export const RULES: Record<string, Rule> = {
  law_ai_law_in_force: { id: 'law_ai_law_in_force', label: 'Law & Standards: AI-specific binding law or regulation in force', needs: 'intel_records', value: yes, source: lawSource,
    sql: LAW(`r.kind = 'legal' AND r.subtype IN ('law','regulation') AND r.ai_relation = 'ai_specific' AND r.binding IS TRUE AND r.status IN ('in_force','partially_applicable','fully_applicable','amended')`) },
  law_ai_bill_pending: { id: 'law_ai_bill_pending', label: 'Law & Standards: AI-specific bill or draft pending', needs: 'intel_records', value: yes, source: lawSource,
    sql: LAW(`r.kind = 'legal' AND r.ai_relation = 'ai_specific' AND r.status IN ('announced','under_consultation','drafted','introduced','under_review')`) },
  law_national_ai_strategy: { id: 'law_national_ai_strategy', label: 'Law & Standards: national AI strategy adopted', needs: 'intel_records', value: yes, source: lawSource,
    sql: LAW(`r.kind = 'policy' AND r.subtype = 'national_ai_strategy' AND r.status IN ('adopted','being_implemented','completed')`) },
  register_national: { id: 'register_national', label: 'Algorithm Register: official register at national or Union level, entries held', needs: 'algo_sources', value: yes, source: registerSource,
    sql: REGISTERS(['national', 'supranational']) },
  register_subnational: { id: 'register_subnational', label: 'Algorithm Register: official register at regional or local level, entries held', needs: 'algo_sources', value: yes, source: registerSource,
    sql: REGISTERS(['regional', 'local']) },
  register_entries: { id: 'register_entries', label: 'Algorithm Register: entries held from the jurisdiction\'s official registers', needs: 'algo_sources', value: (r) => ({ value_number: r.n }), source: registerSource,
    sql: REGISTERS(['national', 'supranational', 'regional', 'local', 'other_public']) },
  impact_assessment_published: { id: 'impact_assessment_published', label: 'Impact Assessment Registry: completed assessment published', needs: 'ia_assessments', value: yes, source: obsSource('AI Impact Assessment Registry'),
    sql: OBS('impact-assessments', 'ia_assessments', 'impact-assessments', 'x.document_url', `x.completion_status = 'completed' AND x.document_availability IN ('published','summary_published') AND x.document_url IS NOT NULL`) },
  procurement_award_published: { id: 'procurement_award_published', label: 'Procurement & Vendor Database: award or contract published', needs: 'pr_procurements', value: yes, source: obsSource('AI Procurement & Vendor Database'),
    sql: OBS('procurement', 'pr_procurements', 'procurement', 'NULL::text', `x.procurement_stage IN ('award','contract')`) },
  accountability_right_in_law: { id: 'accountability_right_in_law', label: 'Accountability & Remedy: right to explanation, human review or contest, quoted and in force', needs: 'acc_mechanisms', value: yes, source: obsSource('AI Accountability & Remedy Observatory'),
    sql: OBS('accountability', 'acc_mechanisms', 'accountability', 'x.legal_basis_source', `x.mechanism_type IN ('right_to_explanation','human_review','contest_or_object') AND x.legal_basis_status = 'quoted' AND x.formal_status = 'in_force'`) },
  accountability_documented_route: { id: 'accountability_documented_route', label: 'Accountability & Remedy: complaint or appeal route documented by an official body', needs: 'acc_mechanisms', value: yes, source: obsSource('AI Accountability & Remedy Observatory'),
    sql: OBS('accountability', 'acc_mechanisms', 'accountability', 'x.guidance_url', `x.mechanism_type IN ('administrative_complaint','administrative_appeal','ombuds_complaint','equality_body_complaint') AND x.practical_status IN ('documented_procedure','observed_in_use') AND x.guidance_url IS NOT NULL`) },
  enforcement_final_decision: { id: 'enforcement_final_decision', label: 'Enforcement & Litigation: final decision published', needs: 'enf_actions', value: yes, source: obsSource('AI Regulatory Enforcement & Litigation Tracker'),
    sql: OBS('enforcement', 'enf_actions', 'enforcement', 'x.official_decision_url', `x.procedural_status = 'final_decision' AND x.official_decision_url IS NOT NULL`) },
  standards_referenced_in_law: { id: 'standards_referenced_in_law', label: 'Standards Implementation: standard referenced in law or an official act', needs: 'std_adoptions', value: yes, source: obsSource('Standards Implementation Tracker'),
    sql: OBS('standards-implementation', 'std_adoptions', 'standards-implementation', 'x.official_reference_url', `x.recognition_kind IS NOT NULL AND x.official_reference IS NOT NULL`) },
  standards_use_stated: { id: 'standards_use_stated', label: 'Standards Implementation: public body states it applies a standard', needs: 'std_adoptions', value: yes, source: obsSource('Standards Implementation Tracker'),
    sql: OBS('standards-implementation', 'std_adoptions', 'standards-implementation', 'NULL::text', `x.evidence_type = 'public_sector_application' AND x.adoption_status = 'stated_applied'`) },
};

const refKey = (refs: unknown) => JSON.stringify(((refs as { type?: string; id?: string; entries_held?: number }[]) ?? []).map((r) => [r.type, r.id, r.entries_held ?? null]).sort());

export interface DeriveStats { rule: string; indicator: string; jurisdictions: number; proposed: number; updated: number; unchanged: number; matches_confirmed: number; withdrawn: number; recheck: number; skipped?: string }

/**
 * Runs every rule of every indicator that names one (draft or approved; never a withdrawn one) and writes proposals for
 * the year of `now`. Idempotent: a second run with the same data changes nothing.
 */
export async function deriveProposals(outer: Db, by = 'governance-derive', now = new Date()): Promise<DeriveStats[]> {
  const period = String(now.getUTCFullYear());
  const asOf = now.toISOString().slice(0, 10);
  const indicators = (await outer.query<{ id: string; version: number; derivation: string }>(
    `SELECT id, version, derivation FROM gov_indicators WHERE derivation IS NOT NULL AND status <> 'withdrawn' ORDER BY id`)).rows;
  const out: DeriveStats[] = [];
  for (const ind of indicators) {
    const rule = RULES[ind.derivation];
    const st: DeriveStats = { rule: ind.derivation, indicator: ind.id, jurisdictions: 0, proposed: 0, updated: 0, unchanged: 0, matches_confirmed: 0, withdrawn: 0, recheck: 0 };
    out.push(st);
    if (!rule) { st.skipped = 'unknown rule'; continue; }
    if (!(await outer.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [rule.needs])).rows[0]?.t) { st.skipped = `table ${rule.needs} does not exist`; continue; }
    const origin = `derived:${rule.id}`;
    await outer.transaction(async (db) => {
      const rows = (await db.query<DerivedRow>(rule.sql)).rows;
      st.jurisdictions = rows.length;
      const seen = new Set<string>();
      for (const r of rows) {
        seen.add(r.j);
        const v = rule.value(r);
        const s = rule.source(r);
        const vals = { value_code: v.value_code ?? null, value_number: v.value_number ?? null };
        const same = (o: any) => (o.value_code ?? null) === vals.value_code && (o.value_number == null ? null : Number(o.value_number)) === vals.value_number && refKey(o.evidence_refs) === refKey(r.refs);
        const confirmed = (await db.query<any>(`SELECT id, value_code, value_number, evidence_refs, origin FROM gov_observations WHERE indicator_id = $1 AND jurisdiction = $2 AND period = $3 AND review_state = 'confirmed'`, [ind.id, r.j, period])).rows[0];
        const open = (await db.query<any>(`SELECT id, value_code, value_number, evidence_refs FROM gov_observations WHERE indicator_id = $1 AND jurisdiction = $2 AND period = $3 AND origin = $4 AND review_state = 'proposed'`, [ind.id, r.j, period, origin])).rows[0];
        // A confirmed observation of the same value stands (a person's own coding is compared by value; a confirmed
        // derivation also by its evidence, so a change of the records it rests on is proposed again).
        if (confirmed && (confirmed.origin === origin ? same(confirmed) : (confirmed.value_code ?? null) === vals.value_code && (confirmed.value_number == null ? null : Number(confirmed.value_number)) === vals.value_number)) {
          st.matches_confirmed++;
          if (confirmed.origin === origin) await db.query(`UPDATE gov_observations SET recheck_reason = NULL WHERE id = $1 AND recheck_reason IS NOT NULL`, [confirmed.id]);
          if (open) { await db.query(`UPDATE gov_observations SET review_state = 'withdrawn', decision_note = 'Same as the confirmed observation.' WHERE id = $1`, [open.id]); st.withdrawn++; }
          continue;
        }
        const note = confirmed ? 'Differs from the confirmed observation for this period: a person decides which one stands.' : null;
        if (open) {
          if (same(open)) { st.unchanged++; continue; }
          await db.query(`UPDATE gov_observations SET indicator_version = $2, value_code = $3, value_number = $4, source_url = $5, source_title = $6, source_publisher = $7, evidence_refs = $8::jsonb,
              as_of = $9, decision_note = $10, coding_note = $11 WHERE id = $1`,
            [open.id, ind.version, vals.value_code, vals.value_number, s.source_url, s.source_title, s.source_publisher, JSON.stringify(r.refs), asOf, note, `Proposed by the rule "${rule.label}".`]);
          st.updated++;
          continue;
        }
        await db.query(`INSERT INTO gov_observations (indicator_id, indicator_version, jurisdiction, period, as_of, value_status, value_code, value_number, source_url, source_title, source_publisher,
            evidence_refs, coding_note, review_state, origin, created_by, decision_note, run_id, collector_job_id)
          VALUES ($1,$2,$3,$4,$5,'value',$6,$7,$8,$9,$10,$11::jsonb,$12,'proposed',$13,$14,$15,$16,$17)`,
          [ind.id, ind.version, r.j, period, asOf, vals.value_code, vals.value_number, s.source_url, s.source_title, s.source_publisher, JSON.stringify(r.refs), `Proposed by the rule "${rule.label}".`, origin, by, note, jobStamp().runId, jobStamp().jobId]);
        st.proposed++;
      }
      // Proposals the data no longer gives are withdrawn; confirmed derived observations it no longer gives are flagged for a person.
      for (const o of (await db.query<{ id: number; jurisdiction: string; review_state: string }>(
        `SELECT id, jurisdiction, review_state FROM gov_observations WHERE indicator_id = $1 AND period = $2 AND origin = $3 AND review_state IN ('proposed','confirmed')`, [ind.id, period, origin])).rows) {
        if (seen.has(o.jurisdiction)) continue;
        if (o.review_state === 'proposed') { await db.query(`UPDATE gov_observations SET review_state = 'withdrawn', decision_note = 'The platform''s published data no longer gives this value.' WHERE id = $1`, [o.id]); st.withdrawn++; }
        else if ((await db.query(`UPDATE gov_observations SET recheck_reason = 'The platform''s published data no longer gives this value: check it again.' WHERE id = $1 AND recheck_reason IS NULL RETURNING id`, [o.id])).rows.length) st.recheck++;
      }
    });
  }
  return out;
}
