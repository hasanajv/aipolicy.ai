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

The pages are **drafts**: unlisted (noindex, out of the sitemap, linked from no page or menu), with a draft banner, and
all their wording is in **one file for your approval in one sitting**: `site/src/content/hub/intelligence.json`.

Today most of the new observatories have **0 published records** (their candidates are waiting for review), no governance
indicator is approved yet and no cross-database link is confirmed yet. The pages say so plainly.

## 1. Where it lives

| Part | Files |
|---|---|
| Module (shared, SQL only, no AI) | `api/src/modules/intelligence/` — `notes.ts` (method notes, link names; DRAFT), `datasets.ts` (one adapter per database: public filter, jurisdiction, dates, year, sector, record page, provenance), `sectors.ts` (table of correspondences), `countries.ts` (country profiles, list, comparison of jurisdictions), `sector-profiles.ts`, `trends.ts`, `organisations.ts`, `related.ts` (confirmed links), `index.ts` (`API_WORDING`) |
| Public API | `api/src/routes/intelligence.ts`, mounted at `/v1/intelligence` in `app.ts` |
| Observatory record pages | `modules/observatory/public.ts`: the record's `related` list now comes from `related.ts` (confirmed links, **both directions**, both ends public); additive fields `direction`, `relation_label`, `dataset` |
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

## 7. Draft wording for approval

All in `site/src/content/hub/intelligence.json`: page titles, ledes, headings, labels and notes of the eight pages; the
"How this is counted" list; the method notes of the API (`apiNotes`, identical to `notes.ts`), the link names
(`relationLabels`), and the API's own texts (`api`: counting rules per database, sector names and notes, organisation kinds
and roles, grouping basis). After approval: set `_status` to approved, set `related.showOnListedPages` to `true`, remove
the draft banner, decide whether to link the pages (e.g. from the Coverage page or the Hub entrance), add a Changelog entry.

## 8. Deferred

- Typed relationships with their own evidence (`rel_relationships`, M5.1) for every dataset: today only observatory links
  (`obs_links`) are cross-database; Law & Standards relationships and dedup links are within one database.
- An admin screen to confirm proposed links in bulk (links are confirmed in each observatory's record editor today).
- Organisation list performance on large data: a materialised view of published mentions (a migration 155+) if needed.
- Region, supplier, legal-status, evidence-status and technology comparisons (brief §9); research exports (CSV/Excel) of
  profiles and series; OpenAPI description (Phase 8).
- Sub-national profiles; Bias Registry time series (needs the Registry's own rule for periods).
- Public listing of the pages and the record-page section — waits for the owner's approval of the wording.
