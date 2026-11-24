# Intelligence layer — profiles, comparisons, time series, cross-database links (Phase 5, deterministic parts)

Milestones M5.2–M5.6 of `docs/architecture/migration-plan.md` (brief §5, §9, §15, §16), built on 23 Nov 2026 with AI off.
No migration was needed: everything is read with SQL from the existing tables (migrations 155–159 stay unused).

## In plain words (for the owner)

For every jurisdiction in scope, every organisation named in our records and every sector, the platform can now say what
each of the eleven databases holds — **counting only records a person has checked and published** — with the date of
the latest update and, for each figure, where it comes from. A jurisdiction without records gets an explicit "missing
coverage" section ("no records published yet"), never "no activity". Two to six jurisdictions or sectors can be put side
by side; columns are always in name order, and counts of different databases are never added together, weighted or
scored. Published records can be counted by year, always under the caveat that **a change in coverage is not a change in
prevalence**. Records of different databases are shown as related only when **a person confirmed the link**; links a
rule proposed never appear.

**Listed since 24 Nov 2026** (owner approval pack A1.1–A1.3, "All recommended"; Changelog v1.14.0): the wording in
`site/src/content/hub/intelligence.json` is approved and unchanged, the draft banner is gone, the index, organisations,
sectors, compare and over-time pages are indexed and in the sitemap (one jurisdiction, organisation or sector stays
noindex, like every record page), the pages are linked from the Coverage page and the Hub entrance, the API answers
`wording: "approved"`, and "Related records in other databases" shows on the Law & Standards record, Register entry and
Incident Map case pages (`related.showOnListedPages: true`).

Today most of the new observatories have **0 published records** (their candidates are waiting for review), no governance
indicator is approved yet and no cross-database link is confirmed yet. The pages say so plainly.

## 1. Where it lives

| Part | Files |
|---|---|
| Module (shared, SQL only, no AI) | `api/src/modules/intelligence/` — `notes.ts` (method notes, link names; DRAFT), `datasets.ts` (one adapter per database: public filter, jurisdiction, dates, year, sector, record page, provenance), `sectors.ts` (table of correspondences), `countries.ts` (country profiles, list, comparison of jurisdictions), `sector-profiles.ts`, `trends.ts`, `organisations.ts`, `related.ts` (confirmed links), `index.ts` (`API_WORDING`) |
| Public API | `api/src/routes/intelligence.ts`, mounted at `/v1/intelligence` in `app.ts` |
| Observatory record pages | `modules/observatory/public.ts`: the record's `related` list now comes from `related.ts` (confirmed links, **both directions**, both ends public); additive fields `direction`, `relation_label`, `dataset`. Since M5.1 `related.ts` reads the unified relationship layer (`rel_all`, §9) |
| Bias Registry rule | `modules/coverage/public.ts` `biasRegistryCounts` exported (unchanged rule) |
| Pages (DRAFT, unlisted) | `site/src/pages/intelligence-hub/profiles/{index,country,organisations,organisation,sectors,sector,compare,trends}.astro`; components `site/src/components/hub/profiles/*` (`ProfilesShell.astro`, `lib.jsx`, one component per page, `RelatedRecords.jsx`, `RelatedFromQuery.jsx`) |
| Record pages | `RelatedFromQuery` added to the Incident Map case, Law & Standards record and Register entry pages; it renders **nothing** until `related.showOnListedPages` is set to `true` in the content file (after approval) and a link is confirmed |
| Wording | `site/src/content/hub/intelligence.json` (`_status: DRAFT…`; `apiNotes`, `relationLabels` and `api` mirror the API's texts verbatim — tested) |
| Sitemap | `site/astro.config.mjs`: `intelligence-hub/profiles` excluded |
| Tests | `api/test/intelligence.test.ts` (8 tests) |

## 2. The databases and how each is counted

Every block of figures carries `provenance`: table, method ("counted live from the published records at the time of the
request"), time, and the rules below. Only databases with `ds_datasets.public` and not `planned` take part (observatories:
`in_development`, as their own routes); setting a database back to `planned` removes it everywhere (tested).

| Database | Published means | Jurisdiction | Year (time series) | Latest update | Sector |
|---|---|---|---|---|---|
| Incident Map | `im_cases.state = published` | country of the incident | incident year | latest publication / public update | `sector` |
| Law & Standards | published, not deleted or merged | jurisdiction of the instrument (no country → database total only) | first recorded date: adoption, else publication, introduction, announcement | latest change | `sectors[]` |
| Algorithm Register | not hidden, not withdrawn | source register's jurisdiction | year introduced, as stated by the source | latest retrieval | `policy_area`, split **stated by the source / keyword rule** |
| Six record observatories | `obs_records.state = published` (a person approved and published) | record's country | record's main date | latest publication / public update | `sector` (Procurement, Impact Assessments, Evaluations, Standards Implementation), `sectors[]` (Accountability); Enforcement none |
| Governance Implementation | `gov_public_observations` (confirmed, indicator approved) | observation's jurisdiction | — (not a record count) | — | — |
| Bias Registry | aggregate only, the Registry's public rule (consent, not declined/merged/not credible; nothing below `REGISTRY_PUBLIC_MIN`; any country count below `REGISTRY_CELL_MIN` withheld) | report country | never | never | never |

Primary-source coverage is read from the **latest daily coverage run** (`cov_cells`, M4.11) and dated; before the first run
it is `null` ("not computed yet").

## 3. API (`/v1/intelligence`, read-only, `wording: "draft"` in every response, cache 5 min, rate-limited)

| Endpoint | Returns |
|---|---|
| `GET /meta` | method notes; per database: counted or not, sector field, provenance rules |
| `GET /countries` | the 199 jurisdictions in scope **by name**, each with `published_in` (databases with published records) and whether governance observations exist — no counts per jurisdiction |
| `GET /countries/:code` | profile: per database `published`, `latest_update`, `latest_records` (5, newest publication first), `primary_source_coverage`, provenance; Law & Standards also published institutions; Bias Registry aggregate block; `governance` (approved indicators only, each with its observation or "not collected"); `missing_coverage` (databases without published records, without primary-source coverage, approved indicators not collected, the absence note) |
| `GET /compare?jurisdictions=A,B[,…6]` | per database and jurisdiction: published, latest update, primary-source coverage; governance indicators side by side; columns **by name** whatever the order asked |
| `GET /compare?sectors=a,b[,…6][&jurisdiction=X]` | per database and sector: published (Register split by basis); sectors by name |
| `GET /sectors` | sectors by name, published per database, records under no sector, the table of correspondences |
| `GET /sectors/:code[?jurisdiction=X]` | per database: published, latest records; jurisdictions with records **by name**; its codes |
| `GET /trends[?dataset=&jurisdiction=&sector=]` | per database: `points` (year, published), `no_year_recorded`, total of that database; `caveat` = the coverage/prevalence note; no Bias Registry |
| `GET /organisations[?q=&type=&country=&role=&dataset=&page=&pageSize≤100]` | organisations named by published records, **by name**: kind, regulator flag (Law & Standards institution types AI regulator, data protection authority, digital regulator), roles, databases, number of published records naming it, grouping status |
| `GET /organisations/:id` | names used in published records, parent and units, records per database with the role and the name as given, confirmed links among those records; a merged id answers 404 `{error: 'merged', moved_to}` |
| `GET /related/:type/:id` | `type` ∈ `im_cases`, `intel_records`, `algo_systems`, `obs_records`: confirmed links both directions; 404 when the record is not public |

Errors: unknown jurisdiction/sector/dataset/type → 400 or 404; never a 500 from a bad parameter.

**Never** (tested by walking every key of every response): a rank, score, index, weighting, rating, percentile, "top",
composite or a total across databases; jurisdictions, organisations and sectors are ordered by name.

## 4. Organisation profiles: what is grouped and what is shown

Built from `ent_entities` (types AUTH, DEPT, INST, ORG, CO; not merged, not rejected) and their live `ent_mentions` **on
published records only** (Incident Map deployer/developer, Register public body/developer, observatory entity fields such as
respondent, authority, deployer, institution), plus Law & Standards institutions (the institution record itself and the
records it issued). An entity no published record names has no public profile (404). The grouping rule is the entity
sync's (same folded name, same scope); open duplicate-review pairs are never joined; the profile states whether a person
reviewed the grouping. Shown name: the entity's name when a published record gives it, else the first name the records
give. Never shown: identifiers, notes, signals, confidence, match method, staff names. Today every organisation entity is a
candidate (grouped automatically, not reviewed), and the pages say so.

## 5. Sectors: the table of correspondences

`sectors.ts` maps each database's own codes to 22 profile sectors (the brief's list — health, welfare, employment,
education, migration, policing and justice, finance, insurance, tax, housing, public administration, transport, defence —
plus sectors a database records that the list does not name: research and statistics, consumer services and platforms,
media, elections, data protection, environment and energy, agriculture, economy, culture). A code counts under one sector
only (tested). Notes: the Incident Map's "finance, credit and insurance" counts under Finance; the observatories' `finance`
means public finance (Accountability: finance and credit). Codes "other", "not stated", "not coded", "general-purpose",
"cross-sector" count under no sector and are shown as such.

## 6. Results on a copy of the preview database (23 Nov 2026)

`scratchpad/p5a-pg` (copy of `p3h-pg`; nothing published; the coverage job was run once so primary-source coverage has a
date; the preview server applied the migrations present in the repository at the time). 199 jurisdictions in scope: 126
with published records in at least one database, 73 with none. 4,823 organisations named by published records (all
candidates). 0 confirmed cross-database links (the 528 links on the copy are all proposed: none appears). 0 published
records in the six record observatories and 0 public governance observations — every profile says "No records published
yet" for them. Time series: Incident Map 184 (by incident year), Law & Standards 366 (15 without a date), Algorithm
Register 9,821 (4,994 without a stated year). Response times on PGlite: profiles 10–50 ms, sectors list ~0.2 s,
organisation list ~1.4–2 s (all entities × published mentions; acceptable, see §8).

Screenshots (1440 and 390): `scratchpad/p5a/shots/*.png`.

## 7. Wording (approved 24 Nov 2026; what was submitted)

All in `site/src/content/hub/intelligence.json`: page titles, ledes, headings, labels and notes of the eight pages; the
"How this is counted" list; the method notes of the API (`apiNotes`, identical to `notes.ts`), the link names
(`relationLabels`), and the API's own texts (`api`: counting rules per database, sector names and notes, organisation kinds
and roles, grouping basis). After approval: set `_status` to approved, set `related.showOnListedPages` to `true`, remove
the draft banner, decide whether to link the pages (e.g. from the Coverage page or the Hub entrance), add a Changelog entry.

## 8. Deferred

- ~~Typed relationships with their own evidence (`rel_relationships`, M5.1)~~ and ~~an admin screen to confirm proposed links in bulk~~: built 23 Nov 2026, §9.
- Organisation list performance on large data: a materialised view of published mentions (a migration 155+) if needed.
- Region, supplier, legal-status, evidence-status and technology comparisons (brief §9); research exports (CSV/Excel) of
  profiles and series; OpenAPI description (Phase 8).
- Sub-national profiles; Bias Registry time series (needs the Registry's own rule for periods).
- ~~Public listing of the pages and the record-page section~~ — done 24 Nov 2026 (approval pack A1).

## 9. Typed relationships across every dataset (M5.1, 23 Nov 2026)

Migration `175_relationships.sql`; code `api/src/modules/relationships/` (`store.ts` review and decisions, `rules.ts` proposal
rules, `canonical.ts` M2.8), `api/src/admin/relationships.ts`, `api/src/jobs/relationships.ts`; admin *Sources & datasets →
Relationships* (`admin/src/pages/core/Relationships.jsx`, demo `admin/src/demo-relationships.js`). Tests
`api/test/relationships.test.ts` (7 tests). No AI; no public copy change.

### In plain words (for the owner)

Every link between two records — an enforcement action and the incident it concerns, an assessment and the Register system
it assesses, a research output and an evaluation, a law and the law it amends, two Register entries of one system, and the
new "this municipality uses this system" / "this company provides this system" links read from the official registers — is
now in **one list**, with the same vocabulary, its evidence and who decided it. A rule can only **propose**; only a person
**confirms** or **rejects**, always with a reason, and the database itself refuses a confirmation without a signed-in
person. Only confirmed links between public records can ever appear on a public page, and today nothing new is shown
publicly (the public related-records list reads the same confirmed observatory links as before).

### 9.1 Tables and the unified view

| Object | What it holds |
|---|---|
| `rel_types` | the vocabulary: the brief's 13 types (USES, PROVIDES, PUBLISHED, ASSOCIATED_WITH, ADDRESSED_BY, REGULATES, APPLIES_TO, HAS_ASSESSMENT, HAS_EVALUATION, AWARDED, INVESTIGATES, RELATES_TO, APPLIES_IN) and the specific types the datasets already use (APPLIES, ASSESSES, EVALUATES, CONCERNS_STANDARD, REFERENCED_IN_LAW, HAS_LEGAL_BASIS, the Law & Standards types AMENDS … INTERPRETS, institution roles ISSUED, RESPONSIBLE_FOR, SUPERVISES, ENFORCES, CONSULTED_ON, research DISCUSSES, CITES, REPLICATES, USES_DATA) each with the brief type it belongs to (`family`, `family_reverse` when the brief's phrase reads the other way: ASSESSES → the system HAS_ASSESSMENT); SAME_SYSTEM is an identity link (family NULL). Symmetric types are stored with the smaller end first. A **table**, so a new type is one INSERT and no shared CHECK list has to be rebuilt |
| `rel_end_types` | the record tables a relationship can join: `im_cases`, `intel_records`, `intel_institutions`, `algo_systems`, `obs_records`, `research_outputs`, `ent_entities` |
| `rel_native_types` | each existing link table's own value → the vocabulary (kept verbatim as `native_relation`) |
| `rel_relationships` | relationships made in this layer: relation, ends, `directed`, `basis` (`rule` with `rule` + `rules_version`, or `person`), `risk` (`low` only for a rule), `status` proposed / confirmed / rejected, proposer and time, **decided_by + decided_by_staff + decided_at + decision_reason** (constraint `rel_decided_by_a_person`: a decided row needs a staff account and a reason), `gone_at` (a rule's proposal whose source no longer states it: kept, out of the list) |
| `rel_evidence` | per relationship: document (`doc_documents`), passage (`doc_passages`), claim (`ev_claims`), address, quotation, location, what it shows |
| `rel_decisions` | every decision taken through the layer, for any origin, **append-only** (UPDATE/DELETE/TRUNCATE refused), with the batch id and a snapshot (ends, relation, basis, evidence) |
| `rel_all` (view) | `rel_relationships` + `obs_links` + `dd_links` + `research_output_links` + `intel_relationships` + `intel_record_institutions`: key (`rel:`, `obs:`, `dd:`, `rol:`, `ilr:`, `iri:`), origin and origin id, relation, native relation, ends, basis and the origin's own basis, risk, status, proposer, decider, time, reason, the evidence document, `decidable_here` |

**Why a view and not a copy.** The existing tables are written and read by their own screens, public pages and tests
(observatory record editor and seeds, duplicate review, research outputs, the Law & Standards editor and public API). The
view reads them live, so nothing drifts and no row or value is lost: each row keeps its origin, its id and its native value
(tested: one row in the view per row of each table). Status of origins without a proposed/confirmed state, by fixed rules,
never upgraded: `dd_links` confirmed (a row exists only after a person's decision); `intel_relationships` confirmed only when
`published` and created by a staff account's name, else proposed; `intel_record_institutions` confirmed only when the record
was verified by a staff account's name (the snapshot publication is not a review), else proposed. Who/when/why of an
observatory link decided through this layer come from `rel_decisions` (obs_links itself records only `confirmed_by`).

**Risk.** `low` = an observatory link with basis `seed_origin` (the record was created from that entry or case) and the two
register rules below; everything else (shared document, shared entity and name, a person's proposal, research and Law
links) is `standard` and decided one by one.

### 9.2 Proposal rules (rules version 1, `rules.ts`)

| Rule | Proposes | Evidence |
|---|---|---|
| `register_public_body` | (entity) **USES** (Register entry) — the entry names the body as its public body (M1.7 mention, role `public_body`) | the entry's record claim (`ev_claims` field `record`: the register's document and address) and the field verbatim |
| `register_developer` | (entity) **PROVIDES** (Register entry) — the entry names an external developer (role `developer`) | the same |

Withdrawn entries and merged or rejected entities propose nothing. Co-mention is never a relationship. A second run creates
nothing; a proposal whose mention disappeared is marked gone (and comes back when the source states it again); a decided
relationship is never touched (tested).

### 9.3 Review and decisions

Admin API `/admin/api/relationships` (route capability `sources:view` / `sources:edit`; a person sees a relationship only when
both records are in areas their role opens — Incident Map: incidents; Law & Standards and Register: hub; observatories;
research outputs: experiments; entities: sources — and decides only with the edit right of both areas; advisors have no
access): `GET /` (filters status, origin, relation, basis, risk, record type, id; default open proposals), `GET /summary`,
`GET /:key` (both records side by side with their key facts and public state, the relationship's evidence, each side's own
sources — the shared document first — and the decisions), `POST /:key/decide` `{decision: confirm|reject|reopen, reason}`,
`POST /batch` `{keys, decision, reason}`, `POST /` (a person proposes, evidence required), `POST /rules/run`
(administrators).

A decision is carried out on the origin's own table, as its own screen would: observatory links through the scaffold's
`decideLink` (state, `confirmed_by`, the record's trail `link_confirmed`/`link_rejected`/`link_reopened` and a new record
version); research output links (`decided_by`, `decided_at`, `decision_note`); layer relationships. Duplicate-review links and
the Law & Standards links are listed with "decided in …" and refused here (409). Every decision: `rel_decisions` and the
activity log. A SAME_SYSTEM decision updates the canonical Register systems in the same transaction (M2.8).

**Batches**: only open, low-risk, rule-based proposals the person can decide; at most `publication.batch_max_low_risk`
(configuration centre, default 25); one reason for all; **all or nothing** (one refused key → nothing decided, the refusals
listed).

Job `relationships` (daily 04:45 UTC, after the deduplication engine; `npm run relationships:run`): the rules, then the
canonical systems.

### 9.4 Public reading

`related.ts` reads `rel_all`: confirmed rows of origin `obs_links` (as before) and of the layer itself, both ends public,
only relation types that have a public name in `notes.ts` / `intelligence.json` (no new public text), the layer's own rows only
between two databases. All existing intelligence and observatory tests pass unchanged.

### 9.5 Results on a copy of the preview database (23 Nov 2026)

`scratchpad/p51-pg` (copy of `p5a-pg`, migrations 175–176 applied, the job run twice; deleted afterwards). Rules: first run
~35 s on PGlite, second ~16 s with nothing new.

| Origin | Relation | Basis / risk | Proposed | Confirmed | Rejected |
|---|---|---|---:|---:|---:|
| rel_relationships | USES (register public body) | rule / low | 9,818 | 0 | 0 |
| rel_relationships | PROVIDES (register developer) | rule / low | 3,131 | 0 | 0 |
| obs_links | ASSESSES | rule / low (seed origin) 273; standard 34 | 307 | 0 | 0 |
| obs_links | RELATES_TO | rule / standard | 182 | 0 | 0 |
| obs_links | HAS_LEGAL_BASIS | rule / low 11; standard 11 | 22 | 0 | 0 |
| obs_links | EVALUATES | rule / low 16; standard 1 | 17 | 0 | 0 |
| dd_links, research_output_links, intel_relationships, intel_record_institutions | — | — | 0 | 0 | 0 |

13,477 relationships in the layer, all proposed (528 observatory links + 12,949 rule proposals, each with one evidence row
pointing at the entry's record claim and document). Nothing confirmed, so nothing new can appear publicly.

### 9.6 Deferred

- AI-suggested relationships (class B) once AI is switched on — as labelled proposals only.
- More deterministic rules: procurement AWARDED (procuring body → supplier), Incident Map deployer USES, Law & Standards
  institutions REGULATES; APPLIES_IN from jurisdictions.
- Mirroring the open proposals into the unified review list (`rev_tasks`) as one queue per dataset; today the Relationships
  page is the one list.
- Deciding Law & Standards relationships and institution roles here (they stay in the record editor, which publishes them).
- Public relationship explorer and system page (M5.2 [COPY]).
- Rules run time on large data (a set-based "gone" check is ~16 s on PGlite for 13k proposals).
