// Unified review tasks, read view (M1.12; docs/REVIEW-TASKS.md; migration 053).
//
// Every existing review queue is mirrored into rev_tasks by one idempotent step: an open item gets (or keeps) its task,
// a changed item updates it, an item that left its queue is marked resolved (and reopened if it comes back). The native
// queues stay authoritative and decisions are still taken in their own screens, to which each task links; nothing here
// approves, rejects or publishes anything (that is M6.2, through the modules' own decision functions).
//
// Queues and their automation class (brief §18: A automatable, B AI-assisted and human-approved, C human decision):
//   hub_proposal        intel_proposals pending / needs research          Law & Standards   hub         B (high risk: new legal instrument,
//                       change of status or legal dates, sources disagree — the brief's mandatory human review)
//   law_review          law_review_worklist not yet reviewed (M2.6)          Law & Standards   hub         C (an editor's review)
//   legal_status_brief  intel_legal_status_brief ambiguous, published (M2.5) Law & Standards hub        C (a person maps the status)
//   hub_source          intel_source_suggestions pending                  Law & Standards   hub         C (trusting a source)
//   incident_case       im_cases candidate / in review (held = high)      Incident Map      reports     C (new incidents)
//   incident_review_due im_cases published, past their next review (M2.1) Incident Map    reports     A (a reminder)
//   incident_candidate  im_candidates new (monthly intake, manual sources) Incident Map     reports     B
//   entity_duplicate    ent_match_candidates open / deferred              Entities          sources     B (organisation matching)
//   record_duplicate    dd_candidates open / deferred (M4.9)              per row           per row     B (possible duplicate records)
//   cross_duplicate     ke_cross_candidates open / deferred (2.0 WP2.4)  per row (left)    sources     B (possible duplicates across databases)
//   registry_reports    reports received / screening / triage — ONE COUNT-ONLY TASK; no content, reference or date copied   reports  C
//   advisory_approval   engagements at the approval stage                 Advisory          advisory    C
//   advisory_independence engagements whose independence check is held — administrators only   advisory  C
//   lab_approval        experiments submitted for review (four-eyes)      Research Lab      experiments C (protocol approval)
//   news_draft          news_stories awaiting verification               AIPolicy News     news        B (news drafting)
//   weekly_edition      newsletter_editions awaiting approval / blocked   aipolicy Monthly  newsletter  B
// The Algorithm Register has no request queue for hiding entries (hide/unhide is an immediate admin action), so there
// is nothing to mirror for it.
//
// Reads the legacy tables in SQL only (rule R4); the sealed Registry and Advisory tables are only counted or reduced to
// non-confidential fields (no client names, no report data).
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { CROSS_TITLE_SQL } from '../dedup/titles.js';

export interface QueueDef {
  queue: string; label: string; dataset: string; area: string; legacy_table: string;
  /** Columns: legacy_id, subject_type, subject_id, kind, title, item_count, automation_class, priority, risk, reasons, state, native_state, assignee, link, opened_at, admin_only */
  select: string;
  /** The native open count the mirror must equal (items, or for count-only queues the count carried by the task). */
  native: string;
  /** The select returns two more columns, dataset and area, per row (a queue that spans datasets, M4.8). */
  perRow?: boolean;
}
/**
 * Owner decision 17 (8 Dec 2026): no human review queue. Law & Standards records published on the final decision of the
 * independent judges (scripts/adjudication-apply-*.mts, actor "import (adjudication …, owner decision 17 …)") are not listed
 * as waiting for a person in the primary-source review or the status-mapping queue. Their public label stays "not yet
 * reviewed by a person" (their law_reviews row is kept, not reviewed); an editor can still open them in the review tools.
 */
export const DECIDED_BY_JUDGES = (recordIdSql: string) => `NOT EXISTS (SELECT 1 FROM intel_records j WHERE j.id = ${recordIdSql} AND j.verified_by LIKE 'import (adjudication %owner decision 17%')`;
export const QUEUES: QueueDef[] = [
  { queue: 'hub_proposal', label: 'Law & Standards proposals (Verify)', dataset: 'law-and-standards', area: 'hub', legacy_table: 'intel_proposals',
    select: `SELECT p.id::text AS legacy_id, CASE WHEN p.target_type = 'institution' THEN 'intel_institutions' ELSE 'intel_records' END AS subject_type, p.target_id::text AS subject_id,
      CASE WHEN p.action = 'create' THEN 'new_record' ELSE 'update' END AS kind, coalesce(nullif(p.title, ''), p.fields->>'title', p.fields->>'name', 'Proposal') AS title, 1 AS item_count,
      'B' AS automation_class, CASE WHEN p.impact = 'high' THEN 2 WHEN p.confidence = 'low' THEN 3 ELSE 5 END AS priority,
      CASE WHEN p.impact = 'high' OR EXISTS (SELECT 1 FROM unnest(p.review_reasons) x WHERE x IN ('New legal instrument', 'Change of status', 'Change to legal dates or bindingness') OR x LIKE 'Sources disagree%') THEN 'high' ELSE 'normal' END AS risk,
      coalesce(p.review_reasons, '{}') AS reasons, CASE WHEN p.status = 'needs_research' THEN 'needs_evidence' ELSE 'open' END AS state, p.status AS native_state, NULL::text AS assignee,
      '#/hub/verify/' || p.id AS link, p.created_at AS opened_at, false AS admin_only
      FROM intel_proposals p WHERE p.status IN ('pending','needs_research')`,
    native: `SELECT count(*)::int AS n FROM intel_proposals WHERE status IN ('pending','needs_research')` },
  // M2.6: every bulk-published Law & Standards record until an editor has reviewed it against the primary source.
  // Priority follows the brief's order (binding law in force 3, adopted not in force 4, drafts 5, strategies 6, rest 7).
  { queue: 'law_review', label: 'Law & Standards primary-source review (bulk-published records)', dataset: 'law-and-standards', area: 'hub', legacy_table: 'law_reviews',
    select: `SELECT w.record_id::text, 'intel_records', w.record_id::text, 'editorial_review', w.title, 1, 'C', (w.priority_group + 2), 'normal',
      ARRAY['Bulk-published, not individually reviewed', CASE w.priority_group WHEN 1 THEN 'Binding law in force' WHEN 2 THEN 'Adopted, not yet in force' WHEN 3 THEN 'Drafts and proposals' WHEN 4 THEN 'Strategies and policies' ELSE 'Other instruments' END],
      'open', w.state, NULL::text, '#/hub/law-review/' || w.record_id, (SELECT lr.bulk_published_at FROM law_reviews lr WHERE lr.record_id = w.record_id), false
      FROM law_review_worklist w WHERE w.state <> 'reviewed' AND ${DECIDED_BY_JUDGES('w.record_id')}`,
    native: `SELECT count(*)::int AS n FROM law_review_worklist w WHERE w.state <> 'reviewed' AND ${DECIDED_BY_JUDGES('w.record_id')}` },
  // M2.5: published Law & Standards records whose native status is ambiguous for the brief's legal-status vocabulary
  // (derived in intel_status_briefs by the job legal-status-brief), until a person maps them (here or in the M2.6 note).
  { queue: 'legal_status_brief', label: 'Law & Standards legal status to map (ambiguous native status)', dataset: 'law-and-standards', area: 'hub', legacy_table: 'intel_status_briefs',
    select: `SELECT v.record_id::text, 'intel_records', v.record_id::text, 'editorial_review', r.title, 1, 'C', 6, 'normal',
      CASE WHEN v.mapping_stale THEN ARRAY['The status changed since a person mapped it'] || v.reasons ELSE v.reasons END,
      'open', coalesce(v.native_status, 'no status'), NULL::text, '#/hub/legal-status/' || v.record_id, v.derived_at, false
      FROM intel_legal_status_brief v JOIN intel_records r ON r.id = v.record_id WHERE v.awaiting_person AND v.record_state = 'published' AND ${DECIDED_BY_JUDGES('v.record_id')}`,
    native: `SELECT count(*)::int AS n FROM intel_legal_status_brief v WHERE v.awaiting_person AND v.record_state = 'published' AND ${DECIDED_BY_JUDGES('v.record_id')}` },
  { queue: 'hub_source', label: 'Suggested sources (Law & Standards)', dataset: 'law-and-standards', area: 'hub', legacy_table: 'intel_source_suggestions',
    select: `SELECT s.id::text, NULL::text, NULL::text, 'source_trust', coalesce(s.name, s.domain), 1, 'C', 6, 'normal', ARRAY[s.reason, 'seen ' || s.seen || ' time(s)'], 'open', s.status, NULL::text,
      '#/hub/sources?tab=suggestions', s.created_at, false FROM intel_source_suggestions s WHERE s.status = 'pending'`,
    native: `SELECT count(*)::int AS n FROM intel_source_suggestions WHERE status = 'pending'` },
  // M4.10: the unified suggested-sources list (every discovery path). Suggestions still pending in the Hub's earlier list
  // are counted there (hub_source) until decided, so no item is listed twice.
  { queue: 'source_suggestion', label: 'Suggested sources (all discovery paths)', dataset: 'sources', area: 'sources', legacy_table: 'src_suggestions',
    select: `SELECT s.id::text, NULL::text, NULL::text, 'source_trust', coalesce(s.name, s.domain), 1, 'C', CASE WHEN s.official THEN 5 ELSE 7 END, 'normal',
      array_remove(ARRAY['Found by: ' || array_to_string(s.found_by, ', '), CASE WHEN s.matched_source_id IS NOT NULL THEN 'Same site as a registered source (merge?)' END,
        CASE WHEN s.free_public = 'no' THEN 'Not free and public: ' || coalesce(s.free_public_basis, '') END], NULL), 'open', s.status, NULL::text,
      '#/source-suggestions/' || s.id, s.first_seen_at, false
      FROM src_suggestions s WHERE s.status = 'pending' AND NOT EXISTS (SELECT 1 FROM intel_source_suggestions l WHERE l.status = 'pending' AND ('intel_source_suggestions:' || l.id) = ANY(s.origin_refs))`,
    native: `SELECT count(*)::int AS n FROM src_suggestions s WHERE s.status = 'pending' AND NOT EXISTS (SELECT 1 FROM intel_source_suggestions l WHERE l.status = 'pending' AND ('intel_source_suggestions:' || l.id) = ANY(s.origin_refs))` },
  { queue: 'incident_case', label: 'Incident Map cases in review', dataset: 'incident-map', area: 'reports', legacy_table: 'im_cases',
    select: `SELECT c.id, 'im_cases', c.id, CASE WHEN c.hold_reason IS NOT NULL THEN 'held' WHEN c.state = 'candidate' THEN 'candidate' ELSE 'editorial_review' END, c.title, 1, 'C',
      CASE WHEN c.hold_reason IS NOT NULL THEN 2 WHEN c.state = 'in_review' THEN 3 ELSE 6 END, CASE WHEN c.hold_reason IS NOT NULL THEN 'high' ELSE 'normal' END,
      array_remove(ARRAY[CASE WHEN c.hold_reason IS NOT NULL THEN 'Held for editorial decision' END, CASE WHEN c.import_pending IS NOT NULL THEN 'Import changes waiting' END, CASE WHEN c.state = 'candidate' THEN 'Started, not yet sent to review' END], NULL),
      'open', c.state || CASE WHEN c.hold_reason IS NOT NULL THEN ' (held)' ELSE '' END, NULL::text, '#/incident-map/case/' || c.id, coalesce(c.imported_at, c.created_at), false
      FROM im_cases c WHERE c.state IN ('candidate','in_review')`,
    native: `SELECT count(*)::int AS n FROM im_cases WHERE state IN ('candidate','in_review')` },
  // M2.1: published cases past their next periodic review (interval per status group, settings; incidents/review.ts).
  { queue: 'incident_review_due', label: 'Incident Map cases due for their periodic review', dataset: 'incident-map', area: 'reports', legacy_table: 'im_cases:review',
    select: `SELECT c.id, 'im_cases', c.id, 'editorial_review', c.title, 1, 'A', 5, 'normal',
      array_remove(ARRAY['Next review was due ' || to_char(c.next_review_at, 'YYYY-MM-DD'), CASE WHEN c.dead_primary_source THEN 'First source no longer opens' END,
        CASE WHEN c.last_checked_at IS NULL THEN 'Sources never link-checked' END], NULL),
      CASE WHEN c.reviewer IS NOT NULL THEN 'assigned' ELSE 'open' END, 'published (review due)', c.reviewer, '#/incident-map/case/' || c.id, c.next_review_at, false
      FROM im_cases c WHERE c.review_overdue AND c.state = 'published'`,
    native: `SELECT count(*)::int AS n FROM im_cases WHERE review_overdue AND state = 'published'` },
  { queue: 'incident_candidate', label: 'Incident Map intake candidates', dataset: 'incident-map', area: 'reports', legacy_table: 'im_candidates',
    select: `SELECT k.id::text, NULL::text, NULL::text, 'candidate', coalesce(k.title, k.url), 1, 'B',
      CASE WHEN k.origin = 'manual' THEN 5 ELSE 7 END, CASE WHEN jsonb_array_length(k.possible_duplicates) > 0 THEN 'high' ELSE 'normal' END,
      coalesce(k.matched_keywords, '{}') || CASE WHEN jsonb_array_length(k.possible_duplicates) > 0 THEN ARRAY['Possible duplicate of an existing case or candidate'] ELSE '{}'::text[] END
        || CASE WHEN k.origin = 'manual' THEN ARRAY['Submitted by hand' || coalesce(' (' || k.submitted_by || ')', '')] ELSE '{}'::text[] END, 'open', k.state, NULL::text,
      '#/incident-map/candidates', k.fetched_at, false FROM im_candidates k WHERE k.state = 'new'`,
    native: `SELECT count(*)::int AS n FROM im_candidates WHERE state = 'new'` },
  { queue: 'entity_duplicate', label: 'Entity duplicate review', dataset: 'entities', area: 'sources', legacy_table: 'ent_match_candidates',
    select: `SELECT m.id::text, 'ent_entities', m.left_id, 'duplicate', coalesce(l.name, m.left_id) || ' / ' || coalesce(r.name, m.right_id), 1, 'B',
      CASE WHEN m.score >= 0.95 THEN 4 ELSE 6 END, 'normal', ARRAY(SELECT jsonb_object_keys(CASE WHEN jsonb_typeof(m.signals) = 'object' THEN m.signals ELSE '{}'::jsonb END)),
      CASE WHEN m.state = 'deferred' THEN 'deferred' ELSE 'open' END, m.state, NULL::text, '#/duplicates/ent-' || m.id, m.created_at, false
      FROM ent_match_candidates m LEFT JOIN ent_entities l ON l.id = m.left_id LEFT JOIN ent_entities r ON r.id = m.right_id WHERE m.state IN ('open','deferred')`,
    native: `SELECT count(*)::int AS n FROM ent_match_candidates WHERE state IN ('open','deferred')` },
  // M4.9 the deduplication engine: possible duplicate records of every dataset (one task per pair; side-by-side comparison
  // and the decision in the Duplicates page). The dataset and the admin area are per row.
  { queue: 'record_duplicate', label: 'Possible duplicate records (deduplication engine)', dataset: 'records', area: 'sources', legacy_table: 'dd_candidates', perRow: true,
    select: `SELECT c.id::text, c.subject_type, c.left_id, 'duplicate',
      coalesce(CASE c.subject_type WHEN 'intel_records' THEN (SELECT x.title FROM intel_records x WHERE x.id::text = c.left_id) WHEN 'im_cases' THEN (SELECT x.title FROM im_cases x WHERE x.id = c.left_id)
        WHEN 'algo_systems' THEN (SELECT coalesce(x.name_original, x.name_en) FROM algo_systems x WHERE x.id = c.left_id) ELSE (SELECT x.title FROM obs_records x WHERE x.id = c.left_id) END, c.left_id) || ' / ' || c.right_id,
      1, 'B', CASE c.band WHEN 'high' THEN 4 WHEN 'medium' THEN 5 ELSE 6 END, 'normal',
      ARRAY(SELECT x->>'label' FROM jsonb_array_elements(c.reasons) x WHERE (x->>'weight')::float > 0 ORDER BY (x->>'weight')::float DESC LIMIT 4),
      CASE WHEN c.state = 'deferred' THEN 'deferred' ELSE 'open' END, c.state, NULL::text, '#/duplicates/rec-' || c.id, c.first_seen_at, false, c.dataset,
      CASE WHEN c.dataset IN ('law-and-standards','algorithm-register') THEN 'hub' WHEN c.dataset = 'incident-map' THEN 'incidents' ELSE 'observatories' END
      FROM dd_candidates c WHERE c.state IN ('open','deferred')`,
    native: `SELECT count(*)::int AS n FROM dd_candidates WHERE state IN ('open','deferred')` },
  // aipolicy 2.0 WP2.4: possible duplicates ACROSS databases (one task per pair; side-by-side comparison and the decision
  // in Settings → Sources & data quality → Knowledge Engine). Never merged: "same" records a confirmed relationship.
  { queue: 'cross_duplicate', label: 'Possible duplicates across databases (Knowledge Engine)', dataset: 'records', area: 'sources', legacy_table: 'ke_cross_candidates', perRow: true,
    select: `SELECT c.id::text, c.left_type, c.left_id, 'duplicate',
      ${CROSS_TITLE_SQL('c.left_type', 'c.left_id')} || ' / ' || ${CROSS_TITLE_SQL('c.right_type', 'c.right_id')}, 1, 'B',
      CASE c.band WHEN 'high' THEN 4 WHEN 'medium' THEN 5 ELSE 6 END, 'normal',
      ARRAY(SELECT x->>'label' FROM jsonb_array_elements(c.reasons) x WHERE (x->>'weight')::float > 0 ORDER BY (x->>'weight')::float DESC LIMIT 4),
      CASE WHEN c.state = 'deferred' THEN 'deferred' ELSE 'open' END, c.state, NULL::text, '#/knowledge-engine/cross/' || c.id, c.first_seen_at, false, c.left_dataset, 'sources'
      FROM ke_cross_candidates c WHERE c.state IN ('open','deferred')`,
    native: `SELECT count(*)::int AS n FROM ke_cross_candidates WHERE state IN ('open','deferred')` },
  // Count and link only: the number of reports waiting, nothing about any report.
  { queue: 'registry_reports', label: 'Bias Registry reports awaiting triage', dataset: 'bias-registry', area: 'reports', legacy_table: 'reports',
    select: `SELECT 'awaiting_triage', NULL::text, NULL::text, 'triage', 'Bias Registry reports awaiting triage', n, 'C', 2, 'high', '{}'::text[], 'open', 'received/screening/triage', NULL::text,
      '#/reports', NULL::timestamptz, false FROM (SELECT count(*)::int AS n FROM reports WHERE status IN ('received','screening','triage')) x WHERE n > 0`,
    native: `SELECT count(*)::int AS n FROM reports WHERE status IN ('received','screening','triage')` },
  // No client name or contact: the service and the stage only.
  { queue: 'advisory_approval', label: 'Advisory approvals pending', dataset: 'advisory', area: 'advisory', legacy_table: 'engagements',
    select: `SELECT e.id::text, NULL::text, NULL::text, 'approval', 'Engagement awaiting approval (' || replace(coalesce(e.service, 'service not set'), '_', ' ') || ')', 1, 'C', 3, 'normal',
      ARRAY['Proposal approval by an administrator'], CASE WHEN o.name IS NOT NULL THEN 'assigned' ELSE 'open' END, e.stage, o.name, '#/engagements/' || e.id, e.updated_at, false
      FROM engagements e LEFT JOIN staff_users o ON o.id = e.owner_id WHERE e.stage = 'approval'`,
    native: `SELECT count(*)::int AS n FROM engagements WHERE stage = 'approval'` },
  { queue: 'advisory_independence', label: 'Advisory independence holds (administrators)', dataset: 'advisory', area: 'advisory', legacy_table: 'engagements:independence',
    select: `SELECT e.id::text, NULL::text, NULL::text, 'independence', 'Independence review needed', 1, 'C', 1, 'high', ARRAY['Firewall check held the engagement'], 'open', 'held', NULL::text,
      '#/engagements/' || e.id, e.updated_at, true FROM engagements e WHERE e.independence = 'held' AND e.stage NOT IN ('closed')`,
    native: `SELECT count(*)::int AS n FROM engagements WHERE independence = 'held' AND stage NOT IN ('closed')` },
  { queue: 'lab_approval', label: 'Research Lab approvals pending', dataset: 'research-lab', area: 'experiments', legacy_table: 'experiments',
    select: `SELECT x.id::text, NULL::text, NULL::text, 'approval', x.title, 1, 'C', 3, 'normal', array_remove(ARRAY['Second-person approval of the pre-registered plan', CASE WHEN x.submitted_by IS NOT NULL THEN 'submitted by ' || x.submitted_by END], NULL),
      'open', x.status, NULL::text, '#/experiments/' || x.id, x.updated_at, false FROM experiments x WHERE x.status = 'review'`,
    native: `SELECT count(*)::int AS n FROM experiments WHERE status = 'review'` },
  { queue: 'news_draft', label: 'aipolicy News drafts awaiting the editor', dataset: 'news', area: 'news', legacy_table: 'news_stories',
    select: `SELECT s.id::text, NULL::text, NULL::text, 'editorial_review', coalesce(s.headline, 'Untitled draft'), 1, 'B', CASE WHEN s.breaking THEN 2 ELSE 5 END,
      CASE WHEN coalesce(array_length(s.review_reasons, 1), 0) > 0 THEN 'high' ELSE 'normal' END, coalesce(s.review_reasons, '{}'), 'open', s.status, NULL::text,
      '#/aipolicy-news/articles/' || s.id, coalesce(s.generated_at, s.drafted_at, s.first_seen_at), false FROM news_stories s WHERE s.status = 'awaiting_verification'`,
    native: `SELECT count(*)::int AS n FROM news_stories WHERE status = 'awaiting_verification'` },
  { queue: 'weekly_edition', label: 'aipolicy Monthly editions awaiting approval', dataset: 'weekly', area: 'newsletter', legacy_table: 'newsletter_editions',
    select: `SELECT e.id::text, NULL::text, NULL::text, 'approval', CASE WHEN e.cadence = 'weekly' THEN 'aipolicy Weekly' ELSE 'aipolicy Monthly' END || coalesce(' no. ' || e.number, ' draft') || ', ' || to_char(e.period_start, 'YYYY-MM-DD') || ' to ' || to_char(e.period_end, 'YYYY-MM-DD') || CASE WHEN e.mu_run_id IS NOT NULL THEN ' (after monthly update #' || e.mu_run_id || ')' ELSE '' END, 1, 'B', CASE WHEN e.status = 'blocked' THEN 2 ELSE 3 END,
      CASE WHEN e.status = 'blocked' THEN 'high' ELSE 'normal' END, array_remove(ARRAY[CASE WHEN e.status = 'blocked' THEN coalesce('Blocked: ' || e.block_reason, 'Blocked by a check') END, 'Approval of one exact version'], NULL),
      'open', e.status, NULL::text, '#/newsletter/' || e.id, e.updated_at, false FROM newsletter_editions e WHERE e.status IN ('awaiting_approval','blocked')`,
    native: `SELECT count(*)::int AS n FROM newsletter_editions WHERE status IN ('awaiting_approval','blocked')` },
  // M4.8 change detection: material suggestions from a changed or unavailable source, one task per change and record
  // (Law & Standards suggestions that became proposals are reviewed in the hub_proposal queue instead). The dataset and
  // the admin area are per row; the task opens the change, where the evidence (old and new passage) is shown.
  { queue: 'source_change', label: 'Changed or unavailable sources (change detection)', dataset: 'evidence', area: 'sources', legacy_table: 'chg_suggestions', perRow: true,
    select: `SELECT g.k, g.subject_type, g.subject_id, CASE WHEN g.all_unavailable THEN 'source_unavailable' ELSE 'source_change' END, coalesce(g.title, g.subject_id), 1, 'B', g.priority,
      CASE WHEN g.high THEN 'high' ELSE 'normal' END, g.reasons, 'open', 'open', NULL::text, '#/changes/' || g.change_id, g.opened_at, false, g.dataset, g.area
      FROM (SELECT coalesce('c' || s.change_id, 'e' || s.legal_event_id) || ':' || s.subject_type || ':' || s.subject_id AS k, min(s.change_id) AS change_id, s.subject_type, s.subject_id, min(s.dataset) AS dataset,
          min(CASE s.dataset WHEN 'law-and-standards' THEN 'hub' WHEN 'algorithm-register' THEN 'hub' WHEN 'incident-map' THEN 'reports' ELSE 'observatories' END) AS area,
          bool_and(s.kind = 'source_unavailable') AS all_unavailable, min(s.priority) AS priority, bool_or(s.importance = 'high') AS high, min(s.created_at) AS opened_at,
          array_agg(DISTINCT CASE s.kind WHEN 'quote_missing' THEN 'Quotation no longer in the source: ' || s.field WHEN 'value_changed' THEN 'Value reads differently: ' || s.field
            WHEN 'value_missing' THEN 'Value no longer stated: ' || s.field WHEN 'source_unavailable' THEN 'Source unavailable (not proof the record is invalid)' WHEN 'legal_event' THEN 'Legal change detected: ' || s.rule ELSE 'Source changed' END) AS reasons,
          min(CASE s.subject_type WHEN 'intel_records' THEN (SELECT r.title FROM intel_records r WHERE r.id::text = s.subject_id) WHEN 'intel_institutions' THEN (SELECT i.name FROM intel_institutions i WHERE i.id::text = s.subject_id)
            WHEN 'im_cases' THEN (SELECT m.title FROM im_cases m WHERE m.id = s.subject_id) WHEN 'algo_systems' THEN (SELECT to_jsonb(a)->>'name' FROM algo_systems a WHERE a.id = s.subject_id)
            ELSE (SELECT o.title FROM obs_records o WHERE o.id = s.subject_id) END) AS title
        FROM chg_suggestions s WHERE s.state = 'open' AND s.material GROUP BY 1, s.subject_type, s.subject_id) g`,
    native: `SELECT count(DISTINCT coalesce('c' || change_id, 'e' || legal_event_id) || ':' || subject_type || ':' || subject_id)::int AS n FROM chg_suggestions WHERE state = 'open' AND material` },
  // M7.5 correction requests and organisation responses about public records (docs/CORRECTIONS.md): decided in the
  // Corrections screen, always with a reason. Owner policy of 24 Nov 2026 (migration 201): the answer due date and an open
  // appeal are shown as reasons; a response about an Incident Map case or an enforcement record is priority 2 (3 working days). No contact details are copied into the task; dataset and area per row.
  { queue: 'correction_request', label: 'Correction requests and organisation responses', dataset: 'corrections', area: 'observatories', legacy_table: 'corr_requests', perRow: true,   // queue-level area: the filter option only (every role that reviews any public dataset holds it); each row has its own area
    select: `SELECT r.id, r.subject_type, r.subject_id, CASE WHEN r.kind = 'organisation_response' THEN 'organisation_response' ELSE 'correction' END,
      CASE WHEN r.kind = 'organisation_response' THEN 'Response of ' || coalesce(r.organisation, 'an organisation') || ': ' ELSE 'Correction request: ' END || r.subject_title, 1, 'C',
      CASE WHEN r.kind = 'organisation_response' AND r.dataset IN ('incident-map','enforcement') THEN 2 WHEN r.kind = 'organisation_response' THEN 3 WHEN r.source_url IS NOT NULL THEN 3 ELSE 4 END, CASE WHEN r.kind = 'organisation_response' OR r.dataset = 'incident-map' THEN 'high' ELSE 'normal' END,
      array_remove(ARRAY[CASE WHEN r.kind = 'organisation_response' THEN CASE WHEN r.consent_publish THEN 'Consent to publish given' ELSE 'No consent to publish: cannot be published' END END,
        CASE WHEN r.source_url IS NOT NULL THEN 'Cites a source' END, CASE WHEN r.origin = 'staff' THEN 'Recorded by ' || r.recorded_by END,
        CASE WHEN r.status = 'needs_information' THEN 'Waiting for information' END,
        CASE WHEN r.answer_due_on IS NOT NULL THEN 'Answer due by ' || to_char(r.answer_due_on, 'YYYY-MM-DD') END,
        CASE WHEN r.appeal_requested_at IS NOT NULL AND r.appeal_decided_at IS NULL THEN 'Appeal: decided by another person' END], NULL),
      CASE WHEN r.status = 'needs_information' THEN 'needs_evidence' WHEN r.assignee IS NOT NULL THEN 'assigned' ELSE 'open' END, r.status, r.assignee, '#/corrections/' || r.id, r.created_at, false, r.dataset,
      CASE WHEN r.dataset IN ('law-and-standards','algorithm-register') THEN 'hub' WHEN r.dataset = 'incident-map' THEN 'incidents' WHEN r.dataset = 'news' THEN 'news' ELSE 'observatories' END
      FROM corr_requests r WHERE r.status IN ('received','in_review','needs_information')`,
    native: `SELECT count(*)::int AS n FROM corr_requests WHERE status IN ('received','in_review','needs_information')` },
  // Records HELD by an independent source check (migration 257, pub_holds; reports/PUBLICATION-2026-11-24.md): every
  // database, governance observations included, one task per record, with the checker's reason. Decided in the held
  // list of the Review screen (approve and publish, edit then publish, keep held or reject: admin/held.ts). A held
  // observatory record is not listed again in its observatory's queue (modules/observatory/registry.ts).
  { queue: 'publication_held', label: 'Held by the independent source check (re-check before publishing)', dataset: 'records', area: 'observatories', legacy_table: 'pub_holds', perRow: true,
    select: `SELECT h.id::text, h.subject_type, h.subject_id, 'held', h.title, 1, 'C', 2, 'high',
      ARRAY['Held by the ' || h.check_name || ' (' || to_char(h.checked_on, 'YYYY-MM-DD') || '): ' || left(h.reason, 400),
        CASE WHEN h.fixes <> '{}'::jsonb THEN 'Corrections proposed by the check' ELSE 'No corrections proposed' END,
        jsonb_array_length(h.checked_urls) || ' address(es) checked'], 'open', 'held', NULL::text,
      '#/review?queue=publication_held&hold=' || h.id, h.created_at, false, h.dataset, 'observatories'
      FROM pub_holds h WHERE h.state = 'held'`,
    native: `SELECT count(*)::int AS n FROM pub_holds WHERE state = 'held'` },
];

/** Further queues (one per observatory, M3.0) are registered by modules/observatory/registry.ts when it is defined. */
export function registerQueue(q: QueueDef) {
  const i = QUEUES.findIndex((x) => x.queue === q.queue);
  if (i >= 0) QUEUES[i] = q; else QUEUES.push(q);
}

const COLS = ['legacy_id', 'subject_type', 'subject_id', 'kind', 'title', 'item_count', 'automation_class', 'priority', 'risk', 'reasons', 'state', 'native_state', 'assignee', 'link', 'opened_at', 'admin_only'] as const;

export interface ReviewReconciliation { check: string; expected: number; actual: number; ok: boolean }
export class ReviewReconciliationError extends Error {
  constructor(public readonly reconciliation: ReviewReconciliation[]) { super(`review reconciliation failed: ${reconciliation.filter((r) => !r.ok).map((r) => r.check).join(', ')}`); }
}

/** Mirror every queue. One transaction; a mismatch between a mirrored and a native count rolls it back. */
export async function syncReview(outer: Db, by = 'review-sync') {
  return outer.transaction(async (db) => {
    const stats: Record<string, { open: number; created: number; updated: number; resolved: number; reopened: number }> = {};
    const rec: ReviewReconciliation[] = [];
    for (const q of QUEUES) {
      const rows = (await db.query<any>(`SELECT * FROM (${q.select}) AS x(${[...COLS, ...(q.perRow ? ['row_dataset', 'row_area'] : [])].join(', ')})`)).rows;
      const st = (stats[q.queue] = { open: rows.length, created: 0, updated: 0, resolved: 0, reopened: 0 });
      const seen: string[] = [];
      for (const r of rows) {
        const hash = crypto.createHash('md5').update(JSON.stringify([...COLS, ...(q.perRow ? ['row_dataset', 'row_area'] : [])].map((c) => (r[c] instanceof Date ? r[c].toISOString() : r[c] ?? null)))).digest('hex');
        seen.push(String(r.legacy_id));
        const cur = (await db.query<any>(`SELECT id, content_hash, state FROM rev_tasks WHERE legacy_table = $1 AND legacy_id = $2`, [q.legacy_table, String(r.legacy_id)])).rows[0];
        const vals = [q.queue, q.perRow ? r.row_dataset : q.dataset, q.perRow ? r.row_area : q.area, r.admin_only, r.subject_type, r.subject_id, r.kind, String(r.title).slice(0, 400), r.item_count, r.automation_class, r.priority, r.risk, r.reasons ?? [],
          r.state, r.native_state, r.assignee, r.link, r.opened_at, q.legacy_table, String(r.legacy_id), hash];
        if (!cur) {
          await db.query(`INSERT INTO rev_tasks (queue, dataset, area, admin_only, subject_type, subject_id, kind, title, item_count, automation_class, priority, risk, reasons, state, native_state, assignee, link, opened_at, legacy_table, legacy_id, content_hash)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::text[],$14,$15,$16,$17,$18,$19,$20,$21)`, vals);
          st.created++;
        } else if (cur.content_hash !== hash || cur.state === 'resolved') {
          if (cur.state === 'resolved') st.reopened++; else st.updated++;
          await db.query(`UPDATE rev_tasks SET queue = $1, dataset = $2, area = $3, admin_only = $4, subject_type = $5, subject_id = $6, kind = $7, title = $8, item_count = $9, automation_class = $10, priority = $11, risk = $12,
            reasons = $13::text[], state = $14, native_state = $15, assignee = $16, link = $17, opened_at = $18, content_hash = $21, synced_at = now(), resolved_at = NULL WHERE legacy_table = $19 AND legacy_id = $20`, vals);
        }
      }
      st.resolved = (await db.query(`UPDATE rev_tasks SET state = 'resolved', resolved_at = now(), synced_at = now() WHERE legacy_table = $1 AND state <> 'resolved' AND NOT (legacy_id = ANY($2::text[])) RETURNING id`,
        [q.legacy_table, seen])).rows.length;
      const native = Number((await db.query<{ n: number }>(q.native)).rows[0]!.n);
      const mirrored = Number((await db.query<{ n: number }>(`SELECT coalesce(sum(item_count), 0)::int AS n FROM rev_tasks WHERE legacy_table = $1 AND state <> 'resolved'`, [q.legacy_table])).rows[0]!.n);
      rec.push({ check: `${q.queue}: open items mirrored = native open items`, expected: native, actual: mirrored, ok: native === mirrored });
    }
    if (rec.some((r) => !r.ok)) throw new ReviewReconciliationError(rec);
    await db.query(`INSERT INTO settings (key, value) VALUES ('review.last_sync', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify({ at: new Date().toISOString(), by })]);
    return { stats, reconciliation: rec };
  });
}
