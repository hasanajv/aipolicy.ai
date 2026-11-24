# AI Procurement & Vendor Database (dataset 6; M3.5–M3.8)

## In plain words (for the owner)

A record of public procurement of AI systems and services: prior information notices, calls for tenders, awards and
contracts that public authorities publish — who buys, from whom, at which stage, for how much, and which human
oversight, audit, transparency, data-protection and accountability clauses the published documents disclose. It is the
second observatory on the shared scaffold (`docs/OBSERVATORY-SCAFFOLD.md`), built exactly like the Enforcement &
Litigation Tracker: a definition plus one table.

Four rules are built into the code, the screens and the database:

- **A tender is not an award.** A supplier, an award date, a contract status, a contract id and an awarded value can only
  be recorded when the sources show an award (stage "Award" or "Contract"); a call for tenders has none of them.
- **An award is not a deployment.** "Use of the system" is its own field: "Use not evidenced" unless a person records a
  source that states the system is in use. Nothing derives it from an award or a contract in force.
- **A supplier is not the model developer.** Separate fields; the developer needs its own source; nothing copies one
  into the other. No field implies another.
- **A value only with its currency, its kind and its source** (estimated, framework maximum, awarded, contract total,
  amount obligated). Values of different kinds are never added up.

And for the five clauses: each is either **disclosed** — the text as published, with its source — or **not disclosed**
in the documents consulted. Never inferred; the collectors never fill them.

**Nothing is public without a person.** Every collected notice is a candidate; a person checks it, completes it and
publishes it. AI is off and not used: notices are selected by written keyword and code rules.

Status today (18 Nov 2026, evening, after your decisions): 29 sources linked (4 collected automatically; SAM.gov
included, switched on once you store the api.data.gov key in the configuration centre; 22 read by a person, now including
Rwanda with its own CC BY-NC-SA licence and Prozorro, Kenya PPRA and Croatia with "licence not stated by the publisher";
2 not collected: AusTender robots, paid aggregators), connectors proven with saved real responses, **0 candidates and 0
published** in the preview copy (the sandbox cannot resolve public names: the first live run happens on the server),
public API built, public pages **listed** on the website and in the app (§7; migration 110, Changelog v1.13.0). Export
for you: `reports/Procurement database 2026-11-18.csv` — headers only, because the database holds no record yet.

## 1. Record structure (brief §4.6)

Common columns (`obs_records`): id `PR-` + 8 hex, title, summary (our words), country, other countries, jurisdiction,
main date (award date, else the tender publication date), editorial state, provenance, reviewer, last checked, next
review, record and source version, approval and publication by a person. Specific columns (`pr_procurements`,
migration 075; the migration plan's `pr_tenders`/`pr_contracts`/`pr_parties` are one table on the scaffold — the stage is
a field, the parties are entity mentions, the notices are sources):

| Brief field | Column(s) | Rule |
|---|---|---|
| Procurement ID / contract ID | `procurement_id`, `notice_id`, `contract_id` | contract id only with an award |
| Country | `country` (+ `jurisdiction`) | required |
| Authority (entity) | `authority_name`, `authority_entity_id` (AUTH, INST, DEPT, ORG) | required |
| Procuring organisation | `procuring_org_name`, `procuring_org_entity_id` | where another body ran the procedure |
| Supplier (entity) | `supplier_name`, `supplier_entity_id` (CO, ORG, INST), `other_suppliers` (as published) | only with an award; required for one |
| Subcontractor (entity) | `subcontractor_name`, `subcontractor_entity_id` | only with an award |
| AI system / technology (entity optional) | `ai_system_name`, `ai_system_entity_id` (SYS, MOD); `technology` + `technology_basis` (stated by source / keyword rule / person) | technology required; keyword rule is a warning |
| (developer, separate) | `model_developer_name`, `model_developer_entity_id`, `model_developer_source_url` | needs its own source |
| Description | `description_original`, `description_language` (as published) | |
| Category | `procurement_category` (goods, services, works, mixed), `classification_codes` (CPV/UNSPSC/PSC/NAICS as published) | |
| Value, currency | `value_amount`, `value_currency`, `value_type`, `value_source_url` | all four together; awarded kinds only with an award |
| Award date, duration, renewal | `award_date`, `contract_start`, `contract_end`, `duration`, `renewal_options`; `tender_published_on`, `tender_deadline` | award date required for an award |
| Tender status / contract status | `procurement_stage`, `tender_status`, `contract_status`, `status_as_of` | contract status only with an award |
| Method, purpose, sector | `procurement_method`, `purpose`, `sector` | sector required |
| (use of the system) | `deployment_status` (not evidenced / evidenced), `deployment_source_url` | evidenced needs its source |
| Disclosed clauses ×5 | `{oversight,audit,transparency,data_protection,accountability}_clause_status` / `_text` / `_source` | status required; text only when disclosed, with source |
| Source document | `obs_sources` → `doc_documents` | at least one official source; the stage has its source |
| Verification | `ev_verification` (8 dimensions), `ev_claims` | |
| (internal) | `selection_basis` | the rule that selected a collected notice; never public |

Database constraints (migration 075): `pr_tender_is_not_award`, `pr_value_with_currency_and_source`,
`pr_no_currency_without_value`, `pr_award_is_not_deployment`, `pr_supplier_is_not_developer`, `pr_clauses_never_inferred`.
The admin API returns each as 400 with the rule in words.

## 2. Checklist items (besides the scaffold's)

Blocking: no award facts without an award; the stage has its source (for an award: an award notice, a published
contract, a register entry or an audit report, marked "establishes the status"); value with currency, kind and a source
cited on the record; developer with its own source cited on the record; "use stated" with its source cited on the
record; each disclosed clause quoted with a source cited on the record; the conditional required fields. Warnings: the
technology was assigned by a keyword rule; the title or summary says "deployed", "in use" … without evidence of use.
Information: "Shown publicly with the notes: A tender is not an award (for tenders). An award is not a deployment. The
supplier is not necessarily the developer."

## 3. Sources (M3.6) — free public sources only

Checked on 18 Nov 2026 with one request each through the session's proxy (not from the server):

| Source | Access | How | Licence |
|---|---|---|---|
| EU TED Search API v3 (`eu-ted-search-api`) | public, **no key** (anonymous search) | collected weekly, POST `/v3/notices/search`, 8-day window, full-text pre-filter on the strong terms, ≤ 5 pages × 100 | reuse free with acknowledgement (Decision 2011/833/EU) |
| EU TED daily packages (`eu-ted-bulk-packages`) | public, no key | registered; eForms XML reader is a follow-up | same |
| UK Contracts Finder OCDS (`gb-contracts-finder-ocds`) | public, no key | collected weekly, `publishedFrom/To`, cursor pages | OGL v3.0 |
| UK Find a Tender OCDS (`gb-find-a-tender-ocds`) | public, no key (answers take up to ~50 s) | collected weekly, `updatedFrom/To`, cursor pages, 120 s timeout | OGL v3.0 |
| US USAspending.gov awards (`us-usaspending-awards-api`) | public, no key | collected weekly, POST `spending_by_award`, keywords, contract award types A–D | public domain |
| US SAM.gov opportunities (`us-sam-opportunities-api`) | free key (api.data.gov), **included — switches on when the owner stores the api.data.gov key in the configuration centre** | connector `sam-opportunities`, GET `/opportunities/v2/search` (`postedFrom/To`, title keyword, offset pages); key from `resolveSecret('api_data_gov_key')` (the `API_DATA_GOV_KEY` environment variable wins), sent in the `X-Api-Key` header, never in a stored address; without a key nothing is requested and the schedule lists it under `waiting_for_key` | public domain |
| OCP Data Registry (`int-ocp-data-registry`) | public | discovery of OCDS publishers | per publisher |
| 16 national OCDS publishers (Québec SEAO, Bulgaria PPA, Brazil Compras.gov.br, ChileCompra, Germany BMI procurement office, Netherlands TenderNed, Peru OECE, South Africa eTenders, Public Contracts Scotland, Zambia ZPPA, Ecuador SERCOP, Guatemala Guatecompras, Honduras ONCAE, Greece Diavgeia, Dominican Republic DGCP, Uganda PPDA) | public | registered, read by a person from the registry's bulk files until a streaming reader exists | CC BY 4.0 / CC0 / PDDL / OGL / CC BY 3.0 EC / ODbL / ODC-BY as stated |
| AusTender OCDS API (`au-austender-ocds`) | **not collected: robots** | its robots.txt answers 403 (the shared client treats that as closed) | CC BY 3.0 AU |
| Rwanda RPPA (`rw-rppa-ocds`) | public — **included** (owner, 18 Nov 2026 evening) | read by a person from the OCDS bulk file; its records keep their own licence, shown per source on the record page and in the "Licence of the source content" column of every download; our CC BY 4.0 does not apply to them | CC BY-NC-SA 4.0 |
| Ukraine Prozorro, Kenya PPRA, Croatia Narodne Novine | public — **included** (owner, 18 Nov 2026 evening) | read by a person from the OCDS bulk files, with full source attribution | "licence not stated by the publisher", shown per record and in downloads |
| Commercial tender aggregators (`int-commercial-tender-databases`) | **not collected: paid access** | never | |

No portal that forbids automated access is scraped; only APIs and open-data files are read.

## 4. Selection rules (deterministic, no AI) — `src/modules/datasets/procurement/selection.ts`

A collected notice becomes a candidate when (1) a **strong term** appears in its title or description (artificial
intelligence, machine learning, deep learning, neural network, large language model / LLM, generative AI, computer
vision, facial recognition, natural language processing, chatbot, "AI-based/-powered/-assisted/-driven", AI model /
system / solution / platform; künstliche Intelligenz, maschinelles Lernen, Gesichtserkennung, KI-gestützt …;
intelligence artificielle, apprentissage automatique, reconnaissance faciale, IA générative …; inteligencia artificial,
inteligência artificial, intelligenza artificiale; kunstmatige intelligentie; artificiell intelligens, kunstig
intelligens, tekoäly; sztuczna inteligencja; umělá inteligence; inteligență artificială; изкуствен интелект; τεχνητή
νοημοσύνη), or (2) a **weak term** (AI, KI, IA, ML in capitals; algorithm, algorithmic, automated decision(-making),
predictive analytics, risk scoring, profiling, image/speech recognition, text mining, RPA; Algorithmus, algorithme,
algoritmo, décision automatisée …) appears **and** the notice carries an IT or research code: CPV 48 (software), 72 (IT
services), 73 (R&D), 302 (computer equipment); UNSPSC 43, 8111; US PSC D…, 7…, AJ…; NAICS 5415, 5182, 5417. Short
capital abbreviations match only in capitals as whole words ("Ai", "aid" never match); accents and case are folded
otherwise. The rule that fired is stored (`selection_basis`) and shown to the reviewer. The technology is assigned by a
second written rule (facial recognition → biometric identification, chatbot → language technology …) and marked
"keyword rule" until a person confirms it. TED's full-text search is only a pre-filter; the local rule decides.

## 5. Connectors and collection (M3.7)

`connectors.ts`: three dataset connectors on the shared interface, claimed by `connector_config.adapter`
(`ted-search-v3`, `ocds-releases`, `usaspending-awards`), through the one HTTP client (`core/http.ts`, which now accepts
POST with a body for search endpoints). Each returns the API responses as documents (stored by licence, M4.4) and one
item per notice, normalised to what the notice states. OCDS parties' contact points (names, e-mails, telephones of
officials) are never read. `collect.ts`: `collectForProcurement` (refuses unlinked, switched-off and non-free sources),
one candidate per notice (key `collected:<source>:<notice>`; an address already cited is not added again), a review note
naming the rule, the stage, several suppliers ("one record per contract") and other records with the same procurement
identifier (tender and award are separate notices: possible duplicate). Entities are matched only by exact name (an
alias of exactly one existing entity of the right type and country); none is created. Queue job
`procurement_collect_source` (one per source and day; transient failures retried); worker job `procurement-collect`
daily 05:40 UTC queues sources whose last attempt is older than their frequency (weekly). Admin: *Observatories →
Procurement & Vendors → "Queue collection"* (all collected sources now) and *"Link sources and propose related records"*.

Tests use saved real responses committed as fixtures (`api/test/fixtures/procurement/`: TED search, Contracts Finder,
Find a Tender two pages, USAspending; trimmed, contact points and party addresses removed, licence in each file).
SAM.gov (fourth connector, `sam-opportunities`): no key exists in this sandbox, so its fixture
(`sam-opportunities.json`) is a **constructed** sample in the documented response shape, labelled as such; the test
proves that nothing is requested without the key, that a key stored in the configuration centre switches it on, that
the environment variable wins, and that the key never reaches a stored address or an attempt message.

## 6. Relationships (M3.8) — `links.ts`

Proposed only, never confirmed automatically: `store.ts` coerces a system actor's "confirmed" to "proposed", and the
constraint `obs_links_confirmed_by_a_person` refuses a confirmed link without its person.
- **procurement → Algorithm Register entry**: the record's authority entity is the entry's `public_body` entity (or that
  department's parent) **and** the supplier is the entry's developer (same entity or same folded name) or the named AI
  system is the entry's name. One signal alone proposes nothing. Basis `shared_entity_and_name`, the signals in the note.
- **procurement → impact assessment** (`HAS_ASSESSMENT`): an assessment record of the future Impact Assessment Registry
  naming the same authority entity **and** citing the same document or naming the same AI system entity. 0 today.
Public pages show only confirmed links to public records (Register entries now included in the public "related" list).

## 7. Public explorer and API — listed since 18 Nov 2026, evening

Owner's instruction of 18 Nov 2026, evening (`docs/architecture/DECISIONS.md`, "Procurement decisions", item 1): listed
like the existing databases; the draft wording in `site/src/content/procurement.json` is approved unchanged (Changelog
v1.13.0). Exactly as for the tracker (`docs/ENFORCEMENT.md` §5):
- `/procurement/` and `/procurement/methodology/` indexed and in the sitemap; `/procurement/record/?id=PR-…` `noindex`
  like every record page; no draft banner; Hub breadcrumb. Empty state: "No procurement record has been published yet.
  Records appear here once a person has checked them against their sources."
- Intelligence Hub entrance panel "P" (website and app; "Records published", "Countries" from `/v1/procurement/meta`);
  app More → Databases.
- "Use the data": CSV, Excel and JSON (new `/v1/procurement/export.json`) behind the reader account, with the two licence
  columns per record (aipolicy's work CC BY 4.0; the source content's own licence, e.g. `CC-BY-NC-SA-4.0` for Rwanda,
  "licence not stated by the publisher" for Prozorro, Kenya PPRA, Croatia). The record page shows each source's licence.
- Migration 110: `ds_datasets.public = true`, description and coverage from the page texts verbatim;
  `methodology.wording = 'approved'`.

## 8. Rollback

`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'procurement'`: every public route answers 404;
records stay internal.

## 9. Deferred

Bulk readers (TED eForms packages, OCDS JSONL bulk files of the OCP registry); the SAM.gov key itself (the owner stores
it in the configuration centre: Free data-portal keys → api.data.gov key); splitting multi-supplier framework notices into one record per contract (a person does it now); value
conversion and trends (values of different kinds/currencies are not combined); supplier profiles and timelines as public
pages ([COPY]); ~~raw storage of OCDS responses keeps officials' contact points~~ — owner decision B7 (24 Nov 2026): metadata only;
every procurement connector (TED, OCDS, USAspending, SAM.gov) marks its responses `metadataOnly`, so the runner keeps
metadata and the checksum, never a copy (copies stored before that date are not deleted by the code).
