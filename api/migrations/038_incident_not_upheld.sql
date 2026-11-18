-- AI Incident Map: a fourth status group, "not upheld" (owner's decision of 18 November 2026: every verifiable,
-- publicly supported case is included and classified correctly, also those the organisation won).
--
-- Two new legal statuses: claim_rejected_or_no_violation_found and decision_annulled. No constraint lists the legal
-- statuses (the application validates them), but im_cases.status_group is a generated column whose expression does
-- (migration 035), so a case with a new status would get NULL as its group. Migration 035 is not edited: the column
-- is replaced here. Nothing depends on it (no index, no view, no other generated column). DROP + ADD instead of
-- ALTER COLUMN … SET EXPRESSION, which only PostgreSQL 17 and later know; the values are computed again from
-- legal_status when the column is added, so nothing is lost.
ALTER TABLE im_cases DROP COLUMN IF EXISTS status_group;
ALTER TABLE im_cases ADD COLUMN status_group text GENERATED ALWAYS AS (CASE
    WHEN legal_status IN ('final_court_ruling','regulator_decision','official_inquiry_finding','acknowledged_by_operator') THEN 'established'
    WHEN legal_status IN ('court_ruling_under_appeal','regulator_decision_under_appeal','settlement_no_admission','pending_litigation','regulator_investigation_open') THEN 'alleged_or_pending'
    WHEN legal_status IN ('study_or_audit_finding','reported_only') THEN 'reported'
    WHEN legal_status IN ('claim_rejected_or_no_violation_found','decision_annulled') THEN 'not_upheld' END) STORED;
