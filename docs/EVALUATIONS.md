# AI System Evaluation & Audit Observatory (dataset 7; M3.13–M3.16)

## In plain words (for the owner)

A record of published evaluations of AI systems and models: pre-deployment tests by AI safety and security institutes,
audits by public auditors and regulators, peer reviews of public-sector algorithms, red-teaming exercises, benchmark
studies by public testing programmes, and research studies — who evaluated which version of which system, when, how,
whether the evaluator is independent, and what the report states. It is the fourth observatory on the shared scaffold
(`docs/OBSERVATORY-SCAFFOLD.md`), built exactly like the Impact Assessment Registry: one definition plus one table
(`evo_evaluations`, migration 120).

Five rules are built into the code, the screens and the database:

- **A result applies only to what was tested.** Every record states the version, the configuration and the test period
  as the report states them, or says the report does not state them. No result, finding or outcome can be recorded until
  all three are answered (database constraint), and every record is shown with that sentence.
- **Nothing is inferred.** A pass/fail, a score or a rating is stored only verbatim as the report states it, with the
  report as its source and a person's check. Our own summary may not report one that is not recorded (blocking item).
  Results are quoted, never re-computed, and never compared across reports.
- **Who evaluated, and whether independent, only with a source.** Never assumed from the publisher, the address or the
  kind of organisation; the seed and the collectors never fill them. Without a source the record says "independence not
  stated".
- **Self-reports are labelled.** An evaluation by the developer of the system (evaluator of kind "developer", the same
  entity or the same name as the developer) is "self-reported by the developer" — set by rule, required by the database,
  shown on every page — and never "independent".
- **Our words never certify.** Our title and summary may not say a system "is safe / secure / compliant / lawful / fair /
  unbiased" (blocking checklist item and a database trigger); a report's own conclusion is quoted with its source.

Links to Algorithm Register entries, Procurement records and Impact Assessments are **proposed** by rules that need
**two signals** and shown only after a person confirms them.

**Nothing is public without a person.** Every candidate is checked, completed and published by a person. AI is off and not
used: candidates are selected by written rules.

## 1. Record structure (brief §4.7)

Common columns (`obs_records`): id `EV-` + 8 hex, title, summary (our words), country (of the evaluator; for a system used
by a public body, where it is used), other countries, jurisdiction, main date (end of the test period, else its start,
else the publication date), editorial state, provenance, reviewer, last checked, next review, versions, approval and
publication by a person. Specific columns (`evo_evaluations`, migration 120):

| Brief field | Column(s) | Rule |
|---|---|---|
| ID | `obs_records.id` (`EV-…`) | stable |
| System / model | `system_name` (required), `system_entity_id` (SYS, MOD), `system_kind` (AI model, AI system, public-sector algorithm) | link `EVALUATES` → Register entry proposed |
| Developer | `developer_name`, `developer_entity_id`, `developer_source` | only with its source |
| (organisation using it) | `deployer_name`, `deployer_entity_id` | the signal for links |
| Model and system version | `version_status` / `version_tested` / `version_source` | stated with source, or not stated |
| (configuration) | `configuration_status` / `configuration_tested` / `configuration_source` | idem |
| Dates (tested) | `tested_status` / `tested_from` / `tested_to` / `tested_source` | idem |
| Evaluator | `evaluator_name` (required), `evaluator_entity_id`, `evaluator_kind` (10 kinds incl. developer), `evaluator_source`, `evaluator_basis` | only with its source |
| (independence) | `independence` (independent as stated, commissioned, joint with developer, self-reported by developer, internal to the user, not stated), `independence_text` (quoted), `independence_source` | never assumed |
| Publication, date | `publisher_name`, `publisher_entity_id`, `published_on`, `report_title`, `report_url`, `report_availability`, `report_language` | address only for a published report |
| Type | `evaluation_type` (11 kinds) + `type_basis` | keyword rule = warning |
| Categories | `category` (main; the brief's ten + security, other) + `category_basis`, `other_categories` (codes) | keyword rule = warning |
| (outcome) | `outcome_stated` (verbatim), `outcome_scheme`, `outcome_source`, `outcome_basis` (checked in document) | never inferred |
| Methodology, benchmark, sample, population, task, groups / fairness dimensions, performance-safety-robustness-transparency measures (results), main findings, limitations, statistical uncertainty, replication | `{methodology,benchmark,sample,population,task,groups,results,findings,limitations,uncertainty,replication}_status` / `_text` / `_source` | quoted with source or "not stated" |
| (sector) | `sector` (incl. general-purpose) | required |
| Source / evidence, verification | `obs_sources` → `doc_documents`; `ev_verification` (8 dimensions); `ev_claims` | an official/primary source marked "establishes the status" |
| (internal) | `selection_basis` | the rule that created a candidate; never public |

The migration plan's `evo_results` is not a separate table: results are quoted as each report states them, so no value is
stored that could be compared across incompatible metrics.

Database constraints (migration 120): `evo_scope_quoted`, `evo_result_bound_to_scope`, `evo_outcome_never_inferred`,
`evo_evaluator_has_its_source`, `evo_independence_has_its_source`, `evo_developer_has_its_source`,
`evo_self_report_labelled`, `evo_report_with_address`, `evo_contents_never_inferred`, and the trigger `evo_never_certifies`
on `obs_records` (only rows of this dataset; "found not safe" is allowed). The admin API returns each as 400 with the rule in
words. Relation `EVALUATES` added to `obs_links` (read from its constraint in both stored forms and extended; the migration
stops if the list cannot be read).

## 2. Checklist items (besides the scaffold's)

Blocking: no certifying words; no pass/fail, score or rating in our words unless the report's outcome is recorded; a
result only with the version, configuration and test period answered; each stated scope item, the evaluator, the
independence, the developer, the outcome (checked in the report), the report address and each stated content item with
its source cited on the record; a source marked "establishes the status"; the developer's own evaluation labelled
self-reported; other categories from the list. Warnings: kind or category by keyword rule; a comparison in our words
("outperforms", "better than", "ranked" …: state metric, population, task and context); "robust / accurate / reliable" in
our words; independence not stated. Information: "Shown publicly with the notes: This result applies only to the version,
configuration and date tested (…). It does not show that the system is safe, fair or compliant." + "Self-reported by the
developer." or "Independence not stated."

Normalisation: main date; independence and availability default to "not stated"; an evaluator who is the developer (kind,
entity or name) → "self-reported by the developer" with the evaluator's source. Nothing else is filled.

## 3. Sources (M3.14) — free public sources only

Checked on 18 Nov 2026 with one request each through the session's proxy (not from the server):

| Source | Access | How | Licence |
|---|---|---|---|
| UK AI Security Institute, sitemap (`gb-aisi-evaluations`) | public (robots.txt only declares the sitemap; 223 addresses) | **collected weekly**, generic `sitemap` connector, link pattern `/blog/pre-deployment-evaluation-of-…`, `/blog/our-evaluation-of-…`, the international joint testing exercise | not stated on the site: linked and cited, no text copied |
| NIST CAISSI (formerly CAISI) page (`us-nist-caissi-evaluations`) | public (robots.txt allows; `/caisi` redirects to `/caissi`) | **collected weekly**, generic `html_listing`, link pattern = news addresses naming an assessment or evaluation | NIST public information |
| Algorithm Register sources: `ca-aia-open-government`, `nl-algoritmeregister`, `es-ct-registre-ia`, `us-sf-ai-use-inventory`, `us-vt-ai-inventory` | public (already registered) | read through the seed (§4) | as registered |
| NIST FRTE (`us-nist-frte`) | public (HTTP 200) | read by a person | NIST public information |
| ICO audits and overview reports (`uk-ico-audits`) | public (HTTP 200; listing loaded by script) | read by a person | OGL v3.0 (site footer) |
| Netherlands Court of Audit, algorithms (`nl-rekenkamer-algoritmes`) | public (HTTP 200) | read by a person | CC0 (copyright page) |
| AI Verify Foundation (`sg-aiverify-foundation`) | public (HTTP 200) | read by a person | © AI Verify Foundation, no open licence: link only |
| arXiv API (`int-arxiv-api`) | public (HTTP 200) | discovery, a person cites; not collected | metadata CC0 1.0 (API terms) |
| OpenAlex API (`int-openalex-api`) | **needs a free key** (refused without one) | not collected until the owner creates the key | CC0 |
| US GAO reports RSS (`us-gao-reports`) | **not collected: refused** (robots.txt HTTP 403; feed 200) | a person may read GAO audits | public domain |
| Commercial evaluation / benchmark / audit services | **not collected: paid access** | never | |

The GOV.UK search API for the AI Security Institute was also checked: it lists press releases and corporate pages, no
evaluations, so it is not registered.

## 4. Selection rules (deterministic, no AI)

**Algorithm Register seed** (`seed.ts`): register entries (not withdrawn, not hidden) whose impact-assessment field holds
an address that the source's own words just before it name as an evaluation, audit, peer-review or test report (peer
review, audit / auditrapport / auditoria, fairness analysis, bias test, technical review, evaluation / validation report
or study, red team, test report, double-blind study). One candidate per address; the label (last sentence, with the
field name when short) becomes the report title. An address in a line about a planned or pending evaluation is never a
report; an AIA results document or a GBA+ analysis is not an evaluation. The kind and category are read by written
keyword rules from the label (marked "keyword rule"). Filled: system and organisation as the entry names them (kind
"public-sector algorithm"), the report address ("published"), the entry as the source that establishes the record, a
proposed `EVALUATES` link to the entry (basis "seed origin"). **Never filled:** evaluator, independence, version,
configuration, test period, outcome, contents (the review note says so, and names what the label says about a reviewer
only as text for the person). Entries that only state in a field that testing or a review happened ("Pre-deployment
testing conducted: Yes", "Independent review: Internal Independent Review / CAIO Review") are counted and not seeded.

**Collection** (`collect.ts`): the generic connector's link pattern selects the addresses; the source's keywords
(`obs_dataset_sources.keywords`) must match the title or the address words. One candidate per address (key
`collected:<source>:<url>`), none when the address is already cited by an evaluation record. Filled: the listed title
(or a title read from the address, marked for replacement), the publisher (the site's institution — never taken as the
evaluator), the report address, kind/category by keyword rule. A sitemap's last-modified date is not a publication date
and is only noted.

## 5. Connector and collection (M3.15)

No new connector: two generic connectors by configuration (`code-sources.ts`). `collectForEvaluations` refuses unlinked,
switched-off and non-free sources. Queue job `evaluation_collect_source` (one per source and day; transient failures
retried); worker job `evaluations-collect` daily 06:05 UTC queues sources whose last attempt is older than their
frequency (weekly). Admin: *Observatories → Evaluations → "Queue collection"* and *"Link sources, create candidates from
the Algorithm Register and propose related records"*. Tests use a trimmed real NIST page (public information) and a
**constructed** sitemap (the AISI site states no licence) in `api/test/fixtures/evaluations/`.

## 6. Relationships (M3.16) — `links.ts`

Proposed only, never confirmed automatically, stored on the evaluation:
- **evaluation → Algorithm Register entry** (`EVALUATES`): same organisation (deployer entity = the entry's public-body
  entity or its department's parent, or the same folded name in the same country) + a shared document (an address the
  record cites is the entry's page, or the report address appears in the entry's impact-assessment field) or the same
  system name.
- **evaluation → impact assessment** (`RELATES_TO`, target `obs_records`): deployer = the assessment's organisation
  (entity, or folded name + country) + a document both cite (URL key) or the same system (entity or folded name).
- **evaluation → procurement record** (`RELATES_TO`): deployer entity = contracting authority or procuring organisation
  + a document both cite or the same system.
One signal proposes nothing; more than 20 targets of one kind for a record = ambiguous, nothing proposed. Public pages show
only confirmed links to public records.

## 7. Public explorer and API — listed since 23 Nov 2026 (migration 130)

API `/v1/evaluations` (scaffold §6): list with filters and facets (kind, category, kind of system, version / configuration
/ test period stated, evaluator kind, independence, availability, groups, uncertainty, sector, country, year), detail with
labels and definitions, meta, methodology (`wording: "approved"`), changes, CSV / Excel / JSON behind the reader-account
gate.

Listed under the owner's instruction of 18 Nov 2026, evening (`docs/architecture/DECISIONS.md`, "Procurement decisions",
item 1: observatory databases listed on the website like the others, with downloads), exactly as the Impact Assessment
Registry was (`docs/IMPACT-ASSESSMENTS.md` §7, migration 125); Changelog v1.13.4. The draft texts in
`site/src/content/evaluations.json` are approved unchanged, apart from what listing needs: the draft banner
(`common.draftBanner`) removed, the panel labels added (`panel`: tag "V" — "E" is the Enforcement panel's —, "Database ·
In development", "Records published", "Countries") and the shared record-page label "Licence of the source content"
(`record.licence`). The download line and the "Use the data" labels were already the other databases'.

- **Pages:** `/evaluations/` (explorer) and `/evaluations/methodology/` indexed and in the sitemap;
  `/evaluations/record/?id=EV-…` stays `noindex` and out of the sitemap (`astro.config.mjs` excludes `evaluations/record`
  only), like every record page. Hub breadcrumb ("Intelligence Hub / AI System Evaluation & Audit Observatory",
  `EvaluationShell.astro` `section`). Empty state: "No evaluation has been published yet. Records appear here once a
  person has checked them against their sources."
- **Intelligence Hub entrance** (website and app): panel "V" after the Impact Assessment panel (`HubEntrance.jsx`
  `ObservatoryPanels`, same `Panel`), "Records published" and "Countries" read live from `/v1/evaluations/meta`
  (published records only). **Explore menu** (header, mobile menu; `content/navigation.json` `exploreMenu`) and the app's
  More → Explore group (`content/app.json`, existing icon "ruler") list it after the AI Impact Assessment Registry.
- **Downloads** ("Use the data", `components/observatory/UseData.jsx`): CSV, Excel and JSON of the published records with
  the current filters, through `DownloadLink` (free reader account, ticket, `reader_downloads`); two licence columns per
  record (aipolicy's work CC BY 4.0; the source content's own licence from the source registry). The record page now shows
  each source's licence.
- **API and dataset list:** migration 130 sets `ds_datasets.public = true` (listed by `/v1/datasets`, position 130:
  after procurement, before enforcement), replaces the internal "Planned (brief §4.7)…" description by
  `explorer.description` and sets the coverage to `common.devNote` (both verbatim; `test/datasets.test.ts`); name and
  citation unchanged. Only a row still carrying the earlier values is changed.

## 8. Status on a copy of the preview database (18 Nov 2026)

See `docs/architecture/implementation-status.md` (log entry of 18 Nov 2026, M3.13–M3.16) for the run on
`scratchpad/p3d-pg` (copy of `p3c-pg`). In short: 15 sources linked; **16 candidates** from the Algorithm Register
(Canada 10 peer reviews, Netherlands 3 Amsterdam reports, Spain 1, US 2); 134 register entries stating only that testing or a
review took place, not seeded; links proposed: 16 seed-origin + 1 same-name to Register entries, 14 to impact assessments,
0 to procurement records, 0 confirmed; live collection refused by the sandbox's fail-closed DNS (recorded); the 18 Nov
responses of the two collected sources hold **8** addresses that the rules select (5 AISI, 3 NIST), expected on the first
run on the server; **0 published**.

## 9. Rollback

`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'evaluations'` (a planned dataset may not be public):
every public route answers 404; records stay internal. To unlist the pages as well, remove the Hub panel, the Explore
entries (`content/navigation.json` `exploreMenu`, `content/app.json`) and add `evaluations` back to the sitemap exclusion. Dropping the trigger `evo_never_certifies` restores plain writes to `obs_records`.

## 10. Deferred

A reader for the reports themselves (scope, evaluator, independence and contents as **suggestions** for a person, never
filled automatically; class B once AI is allowed); per-model pages and a "same system, other versions" view (each record
keeps its own scope; never merged into one score); the US federal inventory's structured "pre-deployment testing" and
"independent review" statements (134 entries) as candidates — owner decision B5 (24 Nov 2026): **no** (no report to check them against); GAO reports (robots refusal) and the ICO
audit listing (script-loaded) read by a person; OpenAlex once the owner creates the free key; research papers (arXiv) by a
person only; a NIST FRTE record per published report; deduplication of the same evaluation published by two institutes
(e.g. a joint UK–US assessment on both sites) by the dedup engine (two candidates today).
