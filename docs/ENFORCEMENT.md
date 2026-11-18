# AI Regulatory Enforcement & Litigation Tracker (dataset 8; M3.1–M3.4)

## In plain words (for the owner)

A record of formal legal actions concerning AI systems — investigations, complaints and lawsuits, preliminary findings,
decisions and judgments, appeals, settlements, closures — by courts, regulators, data protection authorities, equality
bodies and competition or consumer authorities. It is the first observatory built on the shared scaffold
(`docs/OBSERVATORY-SCAFFOLD.md`). It is related to, but separate from, the Incident Map: a record is about the **legal
action**, and links to an Incident Map case where both rest on the same source.

Two rules are built into the code, the screens and the database:

- **An investigation is never a finding of wrongdoing.** The *procedural status* says how far a matter has got; the
  *finding* says what a deciding body found. Where no body has decided (investigation, complaint), where the matter was
  settled, closed without a finding or the decision was overturned, the finding is "No finding" — set automatically and
  enforced by the database. A sanction amount can only be recorded for a decision, a decision under appeal or a
  settlement.
- **Nothing is public without a person's approval.** Every record starts as a candidate; a person completes it from its
  official sources, sends it to review and publishes it. The database refuses a published record without the approving
  person's staff account. AI is off and is not used.

Status today (18 Nov 2026): **133 candidates** in review from our own Incident Map data, **0 published**, 39 sources
linked (12 newly registered), public API built, public pages built as **drafts, unlisted** (wording below awaits your
approval).

## 1. Record structure (brief §4.8)

Common columns (`obs_records`): id `EN-` + 8 hex, title, summary, country, other countries, jurisdiction, main date
(the decision date, else the opening date), editorial state, provenance, reviewer, last checked, next review, record
version, approval and publication by a person. Specific columns (`enf_actions`, migration 067):

| Field | Column | Notes |
|---|---|---|
| Type of action | `action_type` | regulatory, litigation, other |
| Authority or court (entity) | `authority_name`, `authority_entity_id` | entity types AUTH, INST, DEPT, ORG |
| Respondent (entity) | `respondent_name`, `respondent_entity_id` | CO, ORG, AUTH, INST, DEPT |
| AI system (entity, optional) | `ai_system_name`, `ai_system_entity_id` | SYS, MOD |
| Legal framework | `legal_frameworks` (as cited), `legal_framework_entity_ids` (internal) | |
| Alleged violation | `alleged_violation` | required |
| Opening / decision date | `opened_on`, `decided_on` | decision date required for decided statuses |
| Procedural status | `procedural_status` | investigation, complaint, preliminary_finding, final_decision, under_appeal, overturned, settled, closed_without_finding |
| Status as of | `status_as_of` | required |
| Finding | `finding` | none, preliminary_violation, violation, no_violation, not_stated — constrained by the status |
| Outcome | `outcome` | required for decided statuses and preliminary findings |
| Fine or sanction with currency | `sanction_type`, `sanction_amount`, `sanction_currency` | ISO 4217; only for decided or settled |
| Remedy | `remedy` | |
| Appeal | `appeal_status`, `appeal_note` | required for decided statuses |
| Final status | `final_status` | pending (set automatically while not final), final, unknown |
| Official decision | `official_decision_url`, `case_reference` | warning when a decided record has no address |
| Respondent's position | `respondent_position` | required while not final (CLAUDE.md rule 6) |
| Source documents | `obs_sources` → `doc_documents` | at least one official source |
| Procedural steps | `obs_events` | |
| Verification | `ev_verification` (8 dimensions), `ev_claims` | |

Allowed findings per status (constraint `enf_no_finding_without_decision`, `FINDINGS_ALLOWED` in code):
investigation, complaint, settled, closed without a finding, overturned → none; preliminary finding → none,
preliminary violation, no violation; final decision, under appeal → violation, no violation, not stated.

## 2. Checklist items of the tracker (in addition to the scaffold's)

Blocking: the procedural status has its source (a source marked "establishes the status" or "official decision"); the
finding agrees with the status ("An investigation is never a finding of wrongdoing: …"); no sanction on an undecided
matter; plus the conditional required fields (decision date, outcome, appeal, respondent's position, currency).
Warnings: a decided record without the official decision's address; the title or summary of an undecided matter uses
words that state a finding ("fined", "violated", "unlawful" …) without "alleged". Information: "Shown publicly with the
note: Not decided. An investigation or a complaint is not a finding of wrongdoing."

## 3. Sources (M3.2) — free public sources only

`api/src/modules/datasets/enforcement/sources.ts` links registered sources to the tracker (`obs_dataset_sources`);
new ones are defined in `api/src/modules/sources/code-sources.ts` (registered by `sources-sync`).

- **Already registered, linked (27):** DPA, regulator and court feeds and pages of the Incident Map intake, newsroom and
  Hub crawler — CNIL (en, fr), OPC Canada, CFPB, EEOC, AP (NL), IMY (SE), ACCC, EDPB news, CJEU press (collected);
  ICO enforcement, FTC (press, news), DPC Ireland, Garante, EDÖB, OAIC, EDPS, AEPD, BfDI, AP, Datatilsynet, PIPC, ANPD,
  PDPC, CMA, ICO (read by a person).
- **Newly registered (12):** `gb-cma-cases-api` (GOV.UK search API for CMA cases, OGL v3.0, collected by configuration),
  `eu-edpb-oss-decisions` (EDPB register of final one-stop-shop decisions), `eu-edpb-binding-decisions`,
  `eu-curia-infocuria`, `eu-cellar-sparql` (EUR-Lex case-law metadata, free, no key), `coe-hudoc`,
  `us-ftc-cases-proceedings`, `fr-cnil-sanctions`, `es-aepd-resoluciones`, `ca-opc-investigations` — read by a person
  until a connector configuration is set and tested; **`us-courtlistener-api` recorded as "needs free account — owner
  creates"** (access `free_registration`, switched off, no key stored; the API answers 401 without a token);
  `int-commercial-legal-databases` recorded as **"not collected: paid access"**.
- Addresses were checked with one request each on 18 Nov 2026 (200, or a redirect to the address registered).

## 4. Candidates (M3.3)

| Source of candidates | Count (copy of the preview DB, p3a-pg) |
|---|---|
| Incident Map cases whose legal status is a legal action | **133** (regulator decision 35, final court ruling 35, settlement 22, pending litigation 17, regulator decision under appeal 7, court ruling under appeal 6, claim rejected / no violation 6, regulator investigation 3, decision annulled 2); 132 from published cases, 1 from a case still in review |
| Law & Standards records of kind enforcement/court, enforcement developments, implementation updates | **0** — the snapshot contains none (checked: no `enforcement`/`court` records, no such development categories, no implementation updates; the one headline hit is an implementing decree, not an enforcement action) |
| First collection (11 collected sources) | **0** — every attempt was refused by the shared HTTP client's fail-closed DNS in this sandbox (no direct DNS; egress only through a proxy). Recorded in `src_attempts`; not bypassed. The collection path is proven by the test with a stubbed fetcher and runs daily on the server (`enforcement-collect`, 05:10 UTC) |

Mapped procedural statuses: final decision 76, settled 22, complaint 17, under appeal 13, investigation 3, overturned 2.
133 links to their Incident Map case (proposed, all with the shared document); 133 respondent entities resolved from the
Incident Map's own deployer mentions; 89 with an official source copied (44 rest only on the status source of another
type, which the checklist will flag); authority named for 89 (publisher of the decisive source), finding set by rule
for 50; 30 countries. Excluded by design: inquiry findings, operator acknowledgements, studies, press-only cases.

What a candidate copies from its case: the legal status (mapped by rule), status date, outcome (decided statuses),
sanction (decided or settled only), respondent and its entity, AI system name, the respondent's position, and the legal
sources (court and regulator documents, official reports, the source that establishes the status) with quotations and
link health. It does **not** copy the incident's title, summary or description of the harm. The reviewer writes the
summary and the alleged violation about the legal action, adds dates and the finding, and confirms the link.

Commands: admin *Observatories → Enforcement & Litigation → "Link sources and create candidates from our data"* and
*"Queue collection"* (admins); worker job `enforcement-collect`; queue job `enforcement_collect_source`.

## 5. Public explorer (M3.4, [COPY])

API `/v1/enforcement` (see the scaffold doc §6) is live for published records (none yet). Pages built and **unlisted**
(no navigation link, `noindex`, excluded from the sitemap, not in `/v1/datasets` because `ds_datasets.public = false`):
`/enforcement/` (explorer), `/enforcement/record/?id=EN-…`, `/enforcement/methodology/`. Texts in
`site/src/content/enforcement.json`, marked `_status: DRAFT`. The methodology rules served by the API carry
`wording: "draft"`. To list the pages after approval: set `public = true` in `ds_datasets`, add a navigation entry
(M8.6 "Explore" menu), remove `noindex` from `EnforcementShell.astro` and the sitemap exclusion, and change
`methodology.wording` to `approved`.

## 6. Rollback

Set `ds_datasets.status = 'planned'` for `enforcement`: every public route answers 404. Records stay internal.
