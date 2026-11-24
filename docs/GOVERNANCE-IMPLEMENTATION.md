# AI Governance Implementation Observatory (dataset 10; M3.25–M3.27)

## In plain words (for the owner)

The brief asks for "a researcher-controlled indicator framework, not an arbitrary ranking". This is that framework, built
as infrastructure: researchers decide what is measured and how; the platform keeps the definitions, the evidence and the
decisions, and never turns them into a score.

- **A codebook.** Each indicator has a concept, an operational definition, a unit, a source, coding rules, evidence
  requirements, a missing-data treatment, an update frequency and limitations; a dimension (legislation … research
  capacity, the brief's 14) and a layer: **de jure** (what law provides), **institutional capacity** (bodies, mandates,
  registers, resources) or **de facto** (what is observably done). Every indicator has versions.
- **Researchers approve.** A seeded indicator is a **draft awaiting a researcher's approval**. A researcher (or the Super
  Administrator) approves a version, and the approval is recorded with the person, the date and the methodology reference.
  Changing an approved indicator makes a new version, which is a draft again. **Only approved indicators show values.**
- **Observations.** One value of one indicator for one jurisdiction and period — only with its source and the evidence the
  coding rules require. Missing data is a **state**, never a value: "not collected" (the default), "not applicable" (with
  the reason) and "no evidence found" (with what was searched and when). None of them can be shown as 0 or "no" — the
  database stores no value for them.
- **Proposals from our own data.** Where the platform's published data answers an indicator exactly (an AI law in force
  in the Law & Standards Database, an official register held by the Global Algorithm Register, a complaint route documented
  in the Accountability & Remedy Observatory once records are published, …), a written rule **proposes** the value with the
  published records it rests on. A person reads the evidence and confirms or rejects. A rule never proposes "no".
- **No composite score, no index, no ranking.** The database refuses an indicator that is a score, an index, a rank or a
  composite; no table or column holds a score; the public API never returns an aggregate or orders jurisdictions by value
  (tested). A scoring methodology can be recorded and approved by a researcher, but the gate is **off** and nothing computes
  with it.

AI is off and not used. Only free public data (the platform's own published records and official sources).

## 1. Where it lives

| Part | Files |
|---|---|
| Migration | `api/migrations/145_governance_implementation.sql`; listing, downloads, search: `146_governance_implementation_listed.sql` |
| Draft codebook (seed) | `api/src/modules/datasets/governance-implementation/codebook.ts` |
| Codebook, approvals, observations, scoring status | `…/governance-implementation/store.ts` |
| Derivation rules | `…/governance-implementation/derive.ts` |
| Public shapes | `…/governance-implementation/public.ts`; route `api/src/routes/governance.ts` at `/v1/governance-implementation` |
| Downloads | `…/governance-implementation/export.ts` (codebook and confirmed observations; CSV, Excel, JSON); gate rows in `api/src/account/downloads.ts` `DOWNLOADS` |
| Admin API | `api/src/admin/governance.ts` at `/admin/api/governance`; rows in `ROUTE_CAPABILITIES` (`admin/permissions.ts`) |
| Admin UI | `admin/src/pages/observatory/Governance.jsx` (`#/governance`, tab "Governance Implementation" in Observatories); demo `admin/src/demo-governance.js` |
| Public pages (listed, migration 146) | `site/src/pages/governance-implementation/{index,codebook,indicator,jurisdiction}.astro`, `site/src/components/observatory/Governance*.{astro,jsx}`, wording `site/src/content/governance-implementation.json` |
| Setting | `governance.scoring_enabled` (configuration centre, Publication rules; Super Administrator; default off) |
| Tests | `api/test/governance-implementation.test.ts` |

It is deliberately **not** on the record scaffold (`OBSERVATORY-SCAFFOLD.md`): its unit is an observation of a defined
indicator, not a record about an organisation. Migration 145 changed no shared constraint list; migration 146 adds the dataset to two of them
(`reader_downloads.database`, `search_documents.doc_type`). It keeps its own version and decision tables (no record
versions, verification dimensions or link relations).

## 2. Tables (migration 145)

| Table | What | Rules in the database |
|---|---|---|
| `gov_dimensions` | the brief's 14 dimensions with definitions | — |
| `gov_indicators` | the codebook entry: id `GOV-XXX-00`, dimension, layer, name, concept, operational definition, unit, value type (`categorical` with its codes and definitions, `count`, `amount`, `date`, `text`), source, coding rules, evidence requirements, missing-data treatment, update frequency, limitations, derivation rule, version, status draft / approved / withdrawn, approval (person, date, methodology reference, approved version) | `gov_indicator_approved_by_a_person`, `gov_indicator_complete_when_approved`, `gov_indicator_categorical_has_values`, **`gov_indicator_not_composite`** (no value type "score"; name and unit may not describe a score, index, rank or composite), trigger `gov_indicator_approved_is_frozen` |
| `gov_indicator_versions` | every saved version (snapshot, who, when, why) | — |
| `gov_indicator_approvals` | each researcher decision: indicator, version, approved / withdrawn, person, role, date, methodology reference, note | append-only (trigger `gov_append_only`); references an existing version |
| `gov_observations` | indicator + version, jurisdiction (`countries`), period, as of, value status, value (code / number / amount + currency / date / text), source, evidence quote, evidence records (the platform's published records), coding note, search note and date, review state proposed / confirmed / rejected / withdrawn, origin `person` or `derived:<rule>`, confirmation (person, date), internal decision and re-check notes | `gov_obs_value_with_source_and_evidence`, **`gov_obs_missing_has_no_value`**, `gov_obs_no_evidence_found_documented`, `gov_obs_not_applicable_explained`, `gov_obs_confirmed_by_a_person`, `gov_obs_derived_states_a_value`, trigger `gov_observation_matches_indicator` (code of the list, whole count, amount with currency …); one confirmed observation per indicator, jurisdiction and period |
| `gov_scoring_methodologies` | methodology records (name, description, reference, indicators, status, approval) — **no scores** | `gov_methodology_approved_by_a_person` |
| view `gov_public_observations` | **the only source of public values**: confirmed by a person, indicator approved, coded under its approved version, dataset in development | — |

`ds_datasets`: `governance-implementation` → `in_development`, `public = false` (`true` since migration 146, §7), CC BY 4.0 (aipolicy's codebook and coding),
citation, `record_unit = 'observation'`, pages `/governance-implementation/` and `/governance-implementation/codebook/`.

## 3. The draft codebook (seeded 23 Nov 2026 from the brief's dimensions)

41 indicators, **all draft, awaiting a researcher's approval** (origin `seed:brief-2026-11-18`). The seed never overwrites
an existing indicator. "Derived" = a written rule proposes values from the platform's published data.

| Dimension | De jure | Institutional capacity | De facto | Derived |
|---|---:|---:|---:|---:|
| Legislation | 4 | — | — | 3 (LEG-01 AI-specific binding law in force, LEG-02 AI bill pending, LEG-03 national AI strategy) |
| Institutional responsibilities | 1 | 2 | — | — |
| Regulatory capacity | 1 | 2 | — | — |
| Public-sector transparency | 1 | — | 1 | — |
| Registers | 1 | 2 | 1 | 3 (REG-01 national register, REG-02 sub-national register, REG-03 entries held) |
| Impact-assessment requirements and publication | 2 | — | 1 | 1 (IAS-03 completed assessment published) |
| Procurement transparency | 1 | — | 2 | 1 (PRC-02 award published) |
| Oversight requirements | 3 | — | — | — |
| Complaint and appeal mechanisms | 1 | 1 | 1 | 2 (CMP-01 right in law, CMP-02 documented complaint route) |
| Enforcement | 1 | — | 2 | 1 (ENF-02 final decision published) |
| Standards adoption | 1 | 1 | 1 | 2 (STD-01 referenced in law, STD-03 use stated by a public body) |
| Independent oversight | — | 2 | 1 | — |
| Participation | — | 1 | 1 | — |
| Research capacity | — | 2 | — | — |
| **Total (41)** | **17** | **13** | **11** | **13** |

Coding conventions written into every entry: "no" only when an official source states the absence, quoted; absence of
evidence is "no evidence found" with the search; counts and amounts exactly as the source states them, never summed across
bodies or estimated; the period is the calendar year described, "as of" the date the status was last confirmed. Instruments
of a union are coded for the union (EU), not its member states.

## 4. Derivation rules (`derive.ts`) — deterministic, published data only

| Rule | Proposes | From |
|---|---|---|
| `law_ai_law_in_force` | LEG-01 "yes" | published Law & Standards records: legal, law or regulation, AI-specific, binding, in force / partially / fully applicable / amended; country = jurisdiction |
| `law_ai_bill_pending` | LEG-02 "yes" | published legal records, AI-specific, status before adoption |
| `law_national_ai_strategy` | LEG-03 "yes" | published policy records, national AI strategy, adopted / being implemented / completed |
| `register_national`, `register_subnational` | REG-01 / REG-02 "yes" | Algorithm Register sources of kind "official register", level national/supranational or regional/local, **entries held** (ingested, at least one entry not withdrawn or hidden), with their address — registers run by researchers, NGOs or private persons are never held as official |
| `register_entries` | REG-03 count | the same registers (all levels): entries held, not withdrawn, not hidden |
| `impact_assessment_published` | IAS-03 "yes" | published Impact Assessment records, completed, document or summary published at an address |
| `procurement_award_published` | PRC-02 "yes" | published Procurement records at stage award or contract |
| `accountability_right_in_law` | CMP-01 "yes" | published Accountability records: explanation / human review / contest, legal basis quoted, formally in force |
| `accountability_documented_route` | CMP-02 "yes" | published Accountability records: administrative complaint or appeal, ombuds or equality-body complaint, procedure documented (or observed in use) at an official address |
| `enforcement_final_decision` | ENF-02 "yes" | published Enforcement records, final decision, official decision address |
| `standards_referenced_in_law`, `standards_use_stated` | STD-01 / STD-03 "yes" | published Standards Implementation records with a recognition in law and its official reference; public-sector application "stated applied" |

Every proposal carries its source (the platform's published page of the first record, or the register's official address)
and **all** the records it rests on (`evidence_refs`: type, id, title, official address, page). Runs are idempotent; a
proposal the data no longer gives is withdrawn; a confirmed derived observation the data no longer gives is flagged for a
person (`recheck_reason`); a confirmed observation of the same value stands. Editing an indicator's coding rules detaches its
derivation unless the editor states that the rule still matches. Other datasets are read in SQL only (boundary rule R1); a
table that does not exist gives no proposal. The Accountability rules read only that observatory's **published** records
(none yet), as agreed with its engineer.

## 5. Permissions and admin

| Route (below `/admin/api`) | Capability | Who |
|---|---|---|
| `/governance/approval/…` (list, one entry, decide on an indicator or a methodology) | `observatories:approve_indicators` (new special capability) | Researcher, Super Administrator |
| `/governance/…` (overview, codebook edit, observations, proposals; prepare / derive: administrators inside) | `observatories:view` / `observatories:edit` | Admins, analysts, editors (reviewers read); advisors 403 |

Workspace `#/governance` (tab "Governance Implementation" in the Observatories section): codebook list with status and
proposal counts, "Write the draft codebook and propose values" and "Propose values again" (administrators), indicator page
(edit = new version; approved → draft again; versions and decisions), observations page (proposals with their evidence
records: confirm / reject with a reason; record an observation — a value with source and quoted evidence, or a missing-data
state). Researchers open `#/governance/approval`: read the entry as it stands, give the methodology reference, approve this
version (or withdraw). Every change is in the activity log. Demo: sample indicators and proposals only (demo user Valon
Hasanaj, Super Administrator).

## 6. Public API (`/v1/governance-implementation`, read-only)

`GET /meta` (what it is, rules, dimensions, layers, value states, counts of approved/draft indicators, public
observations, jurisdictions with a public observation and jurisdictions with a confirmed **value** (`jurisdictions_with_confirmed_values`:
a confirmed missing-data state is not a value), the download addresses, licence, citation, `wording: "approved"` since
migration 146, `per_indicator_only: true`); `GET /indicators` (the codebook, drafts
labelled "Draft — awaiting a researcher's approval"; filters dimension, layer, status); `GET /indicators/:id` (entry,
versions, decisions — "by a researcher", no staff names — and, for an approved indicator, its public observations listed by
jurisdiction **name**); `GET /jurisdictions` (jurisdictions in scope by name, with only "has public observations");
`GET /jurisdictions/:code` (each approved indicator on its own, grouped by dimension, its observation or "not collected").
A missing-data state has `value_*: null` and its own label. 404 everywhere unless the dataset is `in_development`.

**Never**: a score, index, rank, total across indicators, weighting or an order of jurisdictions by value (test walks every
key of every response, also with an approved methodology and the gate switched on — the responses are byte-identical).

## 7. Public pages and listing — listed since 23 Nov 2026 (migration 146)

Listed under the owner's instruction of 18 Nov 2026, evening (`docs/architecture/DECISIONS.md`, "Procurement decisions",
item 1: every observatory database listed on the website like the others, with CSV/Excel/JSON downloads for signed-in
readers; it covers this observatory's draft wording), as the Accountability & Remedy Observatory was
(`docs/ACCOUNTABILITY-REMEDY.md` §7, migration 141); Changelog v1.13.7. Listing approves no indicator and confirms no
observation: all 41 indicators are still drafts awaiting a researcher, and no value is public.

- **Wording.** The texts in `site/src/content/governance-implementation.json` are approved unchanged, apart from what
  listing needs: the draft banner (`common.draftBanner`) removed; the panel labels added (`panel`: tag "G" — A, B, M, E, P,
  I, V, S and R are taken —, "Database · In development", "Indicators approved", "Jurisdictions with confirmed values");
  the "Use the data" labels added (`use`: "Use the data", "Download (CSV, Excel, JSON) — free reader account", the
  codebook note, "Confirmed observations" and its note, the shared two-licence sentence, the three format labels). The
  **standing note** ("This observatory is a framework of indicators defined and approved by researchers. Each indicator is
  shown on its own, per jurisdiction. It is not a ranking, and it has no overall score or index.") stays in the header of
  every page directly under the lede, and its last sentence is the foot of the Hub panel. The Hub header sentence "Two
  open databases…" is unchanged (awaiting the owner).
- **Pages.** `/governance-implementation/` (home) and `/governance-implementation/codebook/` (the methodology) indexed and
  in the sitemap; `/governance-implementation/indicator/?id=…` and `/governance-implementation/jurisdiction/?code=…` are
  record-like: `noindex` and out of the sitemap (`astro.config.mjs` excludes `governance-implementation/(indicator|jurisdiction)`).
  Hub breadcrumb ("Intelligence Hub / AI Governance Implementation Observatory", `GovernanceShell.astro` `section`). No
  colour scale, bar or map: values are words and numbers with their sources.
- **Intelligence Hub entrance** (website and app): panel "G" after the Accountability panel (`HubEntrance.jsx`
  `ObservatoryPanels`, same `Panel`, decorative ledger motif with its own pattern). Its figures are honest counts, never a
  score: "Indicators approved" (`counts.indicators_approved`) and "Jurisdictions with confirmed values"
  (`counts.jurisdictions_with_confirmed_values`), both 0 today. **Explore menu** (`content/navigation.json`) and the app's
  More → Explore (`content/app.json`, existing icon "target") list it after the Accountability observatory.
- **Downloads** (home page, "Use the data"; `DownloadLink`: free reader account, two-minute ticket, `reader_downloads` with
  `database = 'governance-implementation'`): `/v1/governance-implementation/codebook.{csv,xlsx,json}` — every indicator of
  the public codebook (withdrawn entries excluded) with status, status label ("Draft — awaiting a researcher's approval" /
  "Approved by a researcher"), version, approval (version, date, methodology reference — never a staff name) and every
  codebook field, plus "Licence of aipolicy's work" (CC BY 4.0: the codebook is aipolicy's own work; one licence column
  only — owner decision B9 of 24 Nov 2026: no second column, one is accurate);
  `/v1/governance-implementation/observations.{csv,xlsx,json}` — **only** rows of `gov_public_observations` (confirmed by a
  person, indicator approved, its approved version), one per indicator, jurisdiction and period, ordered by jurisdiction
  **name**, indicator and period, with value or missing-data state, source, the evidence quotation as a short quotation of
  at most 300 characters (`EXPORT_QUOTE`), the platform records it rests on, origin and confirmation date, and two licence
  columns (aipolicy's work CC BY 4.0; the source content's licence from the source registry, matched by the source
  address's host, else "the source's own terms"). The Excel files carry a "Read me" sheet (what the file holds, the
  standing note, licence, citation) and a "Value states" sheet. **Never** a total, score, index, rank, weighting or order
  by value: `test/governance-implementation.test.ts` walks every key, column and sheet name of all six files (also with an
  approved methodology and the scoring gate on — the files are identical) and checks one row per public observation.
- **Search.** The codebook's indicators (draft and approved, with their status; never withdrawn ones, never an
  observation or a value) are indexed as `doc_type = 'governance-implementation'` from the view `gov_search_rows`
  (migration 146; trigger on `gov_indicators`; `search-sync` reconciles them). As for every observatory, they are not yet
  a group of the public `/v1/search` (`SEARCH_TYPES`; result labels are a [COPY] decision).
- **API and dataset list:** migration 146 sets `public = true` (listed by `/v1/datasets`, position 160: after
  accountability, before standards-implementation), replaces the internal "Planned (brief §4.10)…" description by
  `home.description` and sets the coverage to `common.devNote` (verbatim; `test/datasets.test.ts`); name and citation
  unchanged; only a row still carrying the earlier values is changed. `/v1/governance-implementation/meta` says
  `wording: "approved"`.

## 8. Results on a copy of the preview database (23 Nov 2026)

`scratchpad/p3g-pg` (fresh copy of `p3e-pg`; migrations 136, 140 — the Accountability work as it stood — and 145 applied):
codebook 41 created; **132 proposals**, 0 confirmed, 0 public: LEG-01 28 jurisdictions (incl. EU), LEG-02 35, LEG-03 44,
REG-01 8 (CA, CH, EE, GB, NL, NZ, US, UY), REG-02 6 (CA, ES, FI, FR, GB, US), REG-03 11 (entries held: US 4,089, NL 1,662,
CA 889, GB 189, EE 131, CH 116, ES 52, FR 40, UY 35, FI 15, NZ 3 — facts about the registers, not a measure of anything);
the seven rules on other observatories proposed nothing (no published records there yet). A second run changed nothing.
Coverage run: governance observations counted per jurisdiction (proposals as candidates, 0 published). Registers the
Register lists but does not hold (for example AU, DE, NO, CO, MX) are not proposed; a person may code them.

Listing run (`scratchpad/p3h-pg`, fresh copy of `p3g-pg`; migrations 146 and the parallel 150 applied): codebook 41
created, 132 proposals, 0 public; 41 indicator documents in the search index, `search-sync` reconciliation passed with 0
changes; `/v1/datasets` lists eleven datasets; the downloads answer 401 without a reader account.

## 9. Rollback

`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'governance-implementation'`: every public route (the
downloads too) answers 404, `gov_public_observations` is empty and the next `search-sync` removes the indicators from the
index. The tables stay; nothing else depends on them.

## 10. Deferred

The researchers' approval of each indicator and of any methodology (owner/researchers, M3.25 [OWNER]); a review-list queue for proposals (today they are in the workspace; a queue changes the shared
queue count); a menu entry for researchers (they open `#/governance/approval` directly); a scheduled monthly derivation job
(today: the admin buttons); four-eyes rule (the person who edits a version may also approve
it if they are a researcher); sub-national observations (the `countries` list only); manual collection of the 28 non-derived
indicators by researchers from official sources; any scoring computation — only after an approved methodology, the gate, and
a separate reviewed change; indicators as a group of the public `/v1/search` (result labels, [COPY]); a length limit at
entry for evidence quotations from pages that are not openly licensed (exports already cut them to 300 characters).
