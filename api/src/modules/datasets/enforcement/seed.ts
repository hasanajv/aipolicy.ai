// First CANDIDATES of the Enforcement & Litigation Tracker from our own data, where the evidence already exists (M3.3):
//
//   Incident Map   cases (published or in review) whose legal status is a legal action: a regulator investigation, a
//                  complaint or lawsuit, a regulator decision, a court ruling (final or under appeal), a settlement, an
//                  annulled decision, a rejected claim. The candidate is about the LEGAL ACTION: it copies the legal
//                  facts (status, status date, outcome, sanction, the respondent, the respondent's position) and the
//                  official sources (court and regulator documents, official reports, and the source that establishes the
//                  status) with their quotations and link health — not the incident's description of the harm. The
//                  action is linked to its case (obs_links, basis "shared source document", proposed until a person
//                  confirms it). Inquiry findings, operator acknowledgements, studies and press reports are not legal
//                  actions and are left out.
//   Law & Standards  records of kind enforcement or court, developments and implementation updates that are enforcement
//                  actions (the snapshot has none today; the query stays so later ones are picked up).
//
// Everything arrives as a candidate (created_by_kind 'system'): a person completes it (summary, alleged violation,
// dates, finding), sends it to review and publishes it. A second run creates nothing new and never changes a candidate
// a person has touched. Reads the other datasets in SQL only (module rule R1).
import type { Db } from '../../../db.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import type { ObsSource } from '../../observatory/types.js';
import { ENFORCEMENT } from './definition.js';

/** Incident Map legal status → what the tracker can say by rule (the finding of a decision is left to a person). */
export const FROM_INCIDENT_STATUS: Record<string, { procedural_status: string; action_type?: string; finding?: string }> = {
  regulator_investigation_open: { procedural_status: 'investigation', action_type: 'regulatory' },
  pending_litigation: { procedural_status: 'complaint', action_type: 'litigation' },
  regulator_decision: { procedural_status: 'final_decision', action_type: 'regulatory' },
  regulator_decision_under_appeal: { procedural_status: 'under_appeal', action_type: 'regulatory' },
  final_court_ruling: { procedural_status: 'final_decision', action_type: 'litigation' },
  court_ruling_under_appeal: { procedural_status: 'under_appeal', action_type: 'litigation' },
  settlement_no_admission: { procedural_status: 'settled' },
  decision_annulled: { procedural_status: 'overturned' },
  claim_rejected_or_no_violation_found: { procedural_status: 'final_decision', finding: 'no_violation' },
};
const SOURCE_TYPE: Record<string, string> = { court_ruling: 'court_judgment', regulator_decision: 'official_decision', official_report: 'official_report', legislative_record: 'official_report',
  operator_statement: 'respondent_statement', peer_reviewed_study: 'research', press: 'press', ngo_report: 'ngo_report' };
const OFFICIAL_IM = ['court_ruling', 'regulator_decision', 'official_report', 'legislative_record'];
const SANCTION_STATUSES = ['final_decision', 'under_appeal', 'settled'];

export const SEED_ACTOR_IM: Actor = { name: 'enforcement seed (from the Incident Map)', kind: 'system' };
export const SEED_ACTOR_LAW: Actor = { name: 'enforcement seed (from Law & Standards)', kind: 'system' };

export async function seedFromIncidentMap(db: Db) {
  const statuses = Object.keys(FROM_INCIDENT_STATUS);
  const cases = (await db.query<any>(`SELECT c.id, c.title, c.case_name, c.country, c.other_countries, c.legal_status, c.status_as_of, c.status_source_url, c.outcome, c.sanction_amount, c.sanction_currency,
      c.deployer, c.system_name, c.subject_position, c.state,
      (SELECT m.entity_id FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id WHERE m.subject_type = 'im_cases' AND m.subject_id = c.id AND m.field = 'deployer' AND m.ordinal = 0 AND m.gone_at IS NULL
         AND e.status <> 'merged' AND e.type IN ('CO','ORG','AUTH','INST','DEPT')) AS deployer_entity,
      coalesce((SELECT jsonb_agg(jsonb_build_object('url', s.url, 'title', s.title, 'publisher', s.publisher, 'type', s.type, 'date', s.date, 'language', s.language, 'quote', s.quote, 'supports', s.supports,
         'http_status', s.http_status, 'ok', s.ok, 'last_checked', s.last_checked) ORDER BY s.position, s.id) FROM im_sources s WHERE s.case_id = c.id), '[]'::jsonb) AS sources
    FROM im_cases c WHERE c.legal_status = ANY($1::text[]) AND c.state IN ('published','in_review') ORDER BY c.id`, [statuses])).rows;
  const stats = { considered: cases.length, created: 0, existing: 0, by_status: {} as Record<string, number>, without_official_source: 0, failed: [] as { id: string; error: string }[] };
  for (const c of cases) {
    const map = FROM_INCIDENT_STATUS[c.legal_status]!;
    const src: any[] = c.sources;
    const statusSrc = src.find((s) => s.url === c.status_source_url) ?? null;
    const picked = src.filter((s) => OFFICIAL_IM.includes(s.type) || s.url === c.status_source_url);
    if (!picked.some((s) => OFFICIAL_IM.includes(s.type))) stats.without_official_source++;
    const list = (picked.length ? picked : src.slice(0, 1));
    const decisive = statusSrc && ['court_ruling', 'regulator_decision'].includes(statusSrc.type) ? statusSrc : src.find((s) => ['court_ruling', 'regulator_decision'].includes(s.type)) ?? null;
    const actionType = map.action_type ?? (decisive?.type === 'court_ruling' ? 'litigation' : decisive?.type === 'regulator_decision' ? 'regulatory' : null);
    const authority = decisive?.publisher?.trim() || null;
    const sanction = SANCTION_STATUSES.includes(map.procedural_status) && c.sanction_amount != null && c.sanction_currency ? Number(c.sanction_amount) : null;
    const sources: ObsSource[] = list.map((s) => ({ url: s.url, title: s.title, publisher: s.publisher, source_type: SOURCE_TYPE[s.type] ?? 'other',
      role: s.url === c.status_source_url ? 'establishes_status' : OFFICIAL_IM.includes(s.type) ? 'supporting' : 'background', date: s.date, language: s.language, quote: s.quote, supports: s.supports,
      http_status: s.http_status, ok: s.ok, last_checked: s.last_checked, origin: 'seed:incident-map' }));
    try {
      const r = await createRecord(db, ENFORCEMENT, {
        key: `incident-map:${c.id}`, origin: 'seed:incident-map', origin_ref: c.id,
        methodNote: `copied from Incident Map case ${c.id} (its legal sources, quotations and link checks); not yet reviewed for the tracker`,
        fields: {
          title: (c.case_name?.trim() || `${authority ?? 'Proceedings'} — ${c.deployer || 'respondent not stated'}`).slice(0, 300),
          country: c.country, other_countries: c.other_countries ?? [],
          procedural_status: map.procedural_status, action_type: actionType, finding: map.finding ?? null,
          authority_name: authority, respondent_name: c.deployer?.trim() || null, respondent_entity_id: c.deployer_entity ?? null, ai_system_name: c.system_name ?? null,
          status_as_of: c.status_as_of ?? null, outcome: map.procedural_status === 'investigation' || map.procedural_status === 'complaint' ? null : c.outcome ?? null,
          sanction_amount: sanction, sanction_currency: sanction != null ? c.sanction_currency : null,
          sanction_type: sanction != null ? (map.procedural_status === 'settled' ? 'settlement_payment' : 'fine') : null,
          official_decision_url: decisive && decisive.url === c.status_source_url ? c.status_source_url : null,
          respondent_position: c.subject_position ?? null,
          review_note: `Candidate from Incident Map case ${c.id} (legal status "${c.legal_status}"${c.state === 'in_review' ? '; the case itself is still in review' : ''}). Check every field against the official decision; `
            + `write the summary and the alleged violation about the legal action (not the incident); add the opening and decision dates${map.procedural_status === 'final_decision' || map.procedural_status === 'under_appeal' ? ' and the finding' : ''}; confirm the link to the case.`,
        },
        sources,
        links: [{ target_type: 'im_cases', target_id: c.id, relation: 'RELATES_TO', basis: 'shared_source_document', state: 'proposed', note: `Both rest on ${statusSrc ? 'the source that establishes the legal status' : 'the same sources'}` }],
      }, SEED_ACTOR_IM);
      if (r.created) { stats.created++; stats.by_status[map.procedural_status] = (stats.by_status[map.procedural_status] ?? 0) + 1; } else stats.existing++;
    } catch (e) { stats.failed.push({ id: c.id, error: (e as Error).message.slice(0, 200) }); }
  }
  // The link points at the document both records cite (the status source, else the first shared one).
  await db.query(`UPDATE obs_links l SET document_id = s.document_id FROM obs_sources s, obs_records o
    WHERE o.id = l.record_id AND o.origin = 'seed:incident-map' AND l.target_type = 'im_cases' AND l.document_id IS NULL AND s.record_id = l.record_id AND s.document_id IS NOT NULL
      AND s.position = (SELECT min(s2.position) FROM obs_sources s2 WHERE s2.record_id = l.record_id AND s2.document_id IS NOT NULL AND (s2.role = 'establishes_status' OR NOT EXISTS (SELECT 1 FROM obs_sources s3 WHERE s3.record_id = l.record_id AND s3.role = 'establishes_status')))`);
  return stats;
}

/** Law & Standards: records of kind enforcement/court, developments and implementation updates that are enforcement actions. */
export async function seedFromLawDatabase(db: Db) {
  const rows = (await db.query<any>(`
      SELECT 'record' AS what, r.id::text AS id, r.title, r.country, r.official_url AS url, r.kind AS detail FROM intel_records r
        WHERE r.kind IN ('enforcement','court') AND r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL
      UNION ALL SELECT 'development', d.id::text, d.headline, d.country, d.source_url, d.category FROM intel_public_developments d
        WHERE d.state = 'published' AND d.category IN ('enforcement','enforcement_action','enforcement_decision','court','court_decision','court_judgment')
      UNION ALL SELECT 'implementation', i.id::text, i.title, i.country, i.source_url, i.kind FROM intel_implementation i
        WHERE i.kind = 'enforcement' AND i.state = 'published'`)).rows;
  const stats = { considered: rows.length, created: 0, existing: 0, failed: [] as { id: string; error: string }[] };
  for (const x of rows) {
    try {
      const r = await createRecord(db, ENFORCEMENT, {
        key: `law-and-standards:${x.what}:${x.id}`, origin: 'seed:law-and-standards', origin_ref: `${x.what}:${x.id}`,
        fields: { title: String(x.title).slice(0, 300), country: x.country && /^[A-Z]{2}$/.test(x.country) ? x.country : null,
          review_note: `Candidate from a Law & Standards ${x.what} (${x.detail}). Complete every field from the official source.` },
        sources: x.url ? [{ url: x.url, source_type: 'authority_announcement', role: 'establishes_status', origin: 'seed:law-and-standards' }] : [],
        links: x.what === 'record' ? [{ target_type: 'intel_records', target_id: x.id, relation: 'RELATES_TO', basis: 'seed_origin', state: 'proposed' }] : [],
      }, SEED_ACTOR_LAW);
      if (r.created) stats.created++; else stats.existing++;
    } catch (e) { stats.failed.push({ id: x.id, error: (e as Error).message.slice(0, 200) }); }
  }
  return stats;
}
