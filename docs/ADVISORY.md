# Advisory (Arm 4): engagements, the conflict check and the firewall

Milestone M7.4 (brief §12). Written 18 Nov 2026. Code: `api/src/admin/advisory.ts` (sealed module: only `admin/routes.ts`
imports it), migration `050_advisory_lifecycle.sql`, admin pages *Engagements* and *Firewall register*
(`admin/src/pages/Engagements.jsx`, `Firewall.jsx`), tests `api/test/advisory-lifecycle.test.ts` and `api/test/arms.test.ts`.

**aipolicy does not certify systems** (owner decision 18 Nov 2026; Methodology: "We do not certify systems."). There is
no certification step anywhere: an engagement ends with a report. The website's method is
Scope → Data audit → Measure → Remediate → **Report** (changelog v1.12.4).

## 1. Lifecycle (enforced by the server)

ENQUIRY → SCREENING → CONFLICT CHECK → SCOPING → PROPOSAL → APPROVAL → ENGAGEMENT → DELIVERY → REPORT → CLOSE, plus
DECLINED.

| Move | Condition (`canMove()` in `advisory.ts`) |
| --- | --- |
| one stage forward | always one at a time (`skip_not_allowed`) |
| → conflict check | a screening note (why the request fits; who the client is) — entering the stage runs the conflict check |
| → scoping | a conflict check recorded for the **current** client name (`conflict_check_required`) and independence clear |
| → proposal, approval, engagement, delivery, report | independence clear (`independence_review`) |
| approval → engagement | only through `POST /engagements/:id/approval` (admin, reason ≥ 5 characters): `approval_required` otherwise |
| → engagement, → delivery | the contract confirmed to give the client no veto (`no_veto_required`) |
| one stage back | a note; never back past ENGAGEMENT (an approved engagement is not un-approved by moving it) |
| → closed | from REPORT freely; earlier only with a reason |
| → declined | from any open stage, with a reason |

Work steps inside DELIVERY: Scope, Data audit, Measure, Remediate; "Report" is the REPORT stage itself.

## 2. Conflict check and the firewall register

- Every check is a row in `engagement_conflict_checks` (name checked, entity reference, method, result, matches, who,
  when). It runs at creation (early hold), on entering CONFLICT CHECK, on a client-name or entity-reference change,
  when a firewall entry matching the client is added, and on demand (`POST /engagements/:id/conflict-check`).
- **Name matching** (unchanged): legal forms, accents and punctuation ignored; aliases; whole-word containment of at
  least four letters.
- **Entity hook**: `engagements.client_entity_ref` and `firewall_entries.entity_ref` (free text, no foreign key). The
  default matcher treats equal references as the same organisation. When canonical entities exist (migrations 046–049,
  built in parallel), install a resolver with `setEntityMatcher()` (aliases, parents, subsidiaries); nothing else changes.
- A match puts the engagement on hold. A director's clearance holds until a firewall entry opened **after** it matches.
- Advisors see only "clear" or "under review": never the register, the match, the reason or the decision note.

## 3. Documented approvals

`engagement_approvals`: proposal approvals (approved / rejected) and independence decisions (cleared / declined), each
with approver, role, reason, the stage at the time and the date; also written to the activity log. Advisors see the
proposal approvals of their engagements, never the independence decisions.

## 4. Migration 050 (reversible)

Old → new: enquiry → enquiry · scoping → scoping · proposal → proposal · active → delivery (step kept) · active +
Certify → report · delivered → report · closed → closed · declined → declined. Every original value is kept in
`engagement_stage_map_050`; the reversal SQL is at the end of the migration (tested). Earlier automatic checks are
recorded as `method = 'migrated'`; earlier independence decisions become approval rows. Nothing is deleted.

## 5. Advisors and confidential material

Advisors (role `advisor`) reach only *dashboard*, *advisory* and *enquiries*. `api/test/advisory-lifecycle.test.ts`
calls every Registry report, Incident Map, firewall, research and experiments route (ethics documents included) as an
advisor and expects 403; `api/test/admin-routes.test.ts` proves the same for every route and role.

## 6. Open

- Entity-based matching against the canonical entity tables (after migrations 046–049 land), and checks against the
  Incident Map, Research outputs and the Algorithm Register (migration plan M7.4).
