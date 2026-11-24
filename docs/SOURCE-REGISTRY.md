# Source registry (central list of sources)

Milestones M1.5 (read side) and M1.6 (write side) of `docs/architecture/migration-plan.md`. Brief §6; data model in
`docs/architecture/data-architecture.md` §3.

## In plain words

Before this, the platform kept its sources in four places: the News and Hub list (`news_sources`, seeded from
`news-sources.json` and `hub-sources.json`), the Algorithm Register's list (`algo_sources`), the Incident Map's
intake feeds (`im_feeds`) and a few addresses written in the code (OECD, the generated GDELT searches). There is now
**one list of every source** (`src_sources`), with the fields the brief asks for: who publishes it, country and
jurisdiction, type, official or secondary, addresses (website, feed, API, data file), languages, the datasets it feeds,
how it is read, whether it may be collected, licence, terms, robots.txt policy, rate limit, the name of any key it
needs, how often it is read, its last success and attempt, reliability, who is responsible, and notes.

Only free, public sources are collected (owner's rule of 18 November 2026). A source that needs payment is recorded
as **"Not collected: paid access"** and is never fetched; the same holds for sources refused by their terms, robots.txt,
a login, or that are not available.

The collectors have not been rewritten: each still reads its own settings table until Phase 4 moves them onto the
registry. The registry is kept in step with those tables automatically, and an edit made in the registry is written
through to them.

## 1. Tables (migration `043_source_registry.sql`)

| Table | What it holds |
|---|---|
| `src_sources` | one row per source (columns documented in the migration) |
| `src_attempts` | connectivity tests from the admin (`kind = 'test'`); collection attempts move here in Phase 4 |
| `src_changes` | history of every row: who changed what (`{field: [before, after]}`), when and why; the sync writes here as `sync` |
| `news_sources.registry_id`, `algo_sources.registry_id`, `im_feeds.registry_id` | the registry row of each connector row (nullable; the collectors do not read it) |

Invariants enforced by the database: `authority_tier` is 1–4; a source whose `access` is not `public` or
`free_registration` cannot be `enabled` (`src_sources_not_collected_off`); one registry row per connector row
(`src_sources_legacy_idx`).

## 2. Sync and backfill (`src/modules/sources/sync.ts`, `src/jobs/sources-sync.ts`)

Worker job **`sources-sync`** (hourly; no network, no AI), CLI **`npm run sources:sync`**, and the admin button
**Sync now** run the same steps:

1. The existing seeder loads the JSON seed files into `news_sources` (`intel/sources.ts syncHubSources`; rows edited in
   the admin are left alone, as before).
2. **Seeds imported once.** The first run marks every seeded row `managed_in_admin`, so later edits to the JSON files no
   longer overwrite the database, and records the import (file checksums, row count) in settings
   `sources.seeds_imported`. From then on the files only add sources that are new to them. Change a seeded source in
   the admin (Sources & datasets → All sources), not in the file.
3. Every connector row gets a registry row (ids kept; when an id exists in two connector tables the second gets a prefix,
   e.g. `im-fr-cnil`). The generated GDELT searches (`policy-search-*`, `gdelt-*-policy`, `gdelt-*-debate`, `gdelt-*-eu`;
   about 600 rows when the jobs have run) are registered as **four family rows** (`gdelt-country-news`,
   `gdelt-country-policy`, `gdelt-country-debate`, `gdelt-eu-ai-act`); each generated row points at its family.
   Sources defined in code (`code-sources.ts`): the two OECD indexes and the paid standards texts.
4. A connector row that disappeared keeps its registry row, switched off, with `legacy_missing_at` and a history line.
5. The data-access rule reaches the collectors: a source recorded as not collectable is switched off in its connector
   table (also when someone switches it on again in an older screen).
6. **Reconciliation**: every connector row must have a registry row (directly or through its family) and the counts
   must match; otherwise the run fails and the whole sync is rolled back. The counts are in the job's `job_runs.stats`.

Running it again changes nothing (tested).

## 3. Who owns which field

| Field group | Owner | Effect of an edit in the registry |
|---|---|---|
| name, website, feed address, country, jurisdiction, institution, languages, frequency, priority (News & Hub sources) | `news_sources` | written through in the same transaction; the row becomes `managed_in_admin` |
| name, feed address, country, institution (publisher), language (Incident Map feeds) | `im_feeds` | written through |
| everything of a Register source except on/off | `algo_sources` (loaded from the Register snapshot; public on the Register pages) | read-only here |
| definition of a code-defined source | the code | read-only here |
| on/off | the connector table (`active`, `enabled`, `refresh_enabled`) | written through; refused for sources nothing can collect |
| category, official, authority tier, access and its note, licence (not Register), terms, robots policy, rate limit, key name, trusted, owner, notes | the registry | stored here; never overwritten by the sync (`managed_in_registry`) |

Rows created in the registry that no existing collector reads (a source of a planned observatory, a manual or paid
source) are `origin = 'registry'`: everything is editable. Since M4.3 such a source is collected by the **generic
connector of its method** (section 9) once a person switches it on; a method without a generic connector (socrata,
ckan, gov_uk_search, browser) keeps it switched off (`collection = 'none'`). Registry-only since M4.3/M4.4:
`connector_config` (the connector's settings and field mapping; editable for registry rows, mirrored from the
collector's table for the others) and `raw_storage` (whether copies of its documents may be kept; all origins).

## 4. One authority scale

The platform scale is `authority_tier` 1–4, the verification engine's existing host-based tier:

| Tier | Meaning |
|---|---|
| 1 | Official primary source (government, regulator, parliament, court, gazette, official register) |
| 2 | Intergovernmental organisation or standards body |
| 3 | Reputable secondary source (news agency, established media, research, civil society) |
| 4 | Other (specialist or discovery source, company, search index, non-official compilation) |

The four existing scales are **kept unchanged** and copied verbatim into `native_labels`; the tier is derived from them
by fixed rules (`src/modules/sources/vocab.ts`), recorded in `authority_basis`:

| Existing scale | Its values (meaning unchanged) | Rule for the tier |
|---|---|---|
| `news_sources.tier` | 1 primary/official or wire · 2 established newsroom · 3 specialist or discovery | not used for the tier (it ranks news). The category decides: official → 1, wire and established media → 3, specialist, company, search → 4 |
| `news_sources.grade` (Hub) | A official primary · B intergovernmental/standards · C/D secondary · E other | A → 1, B → 2, C and D → 3, E → 4 (decides when set; a search index stays 4) |
| `algo_sources.kind` (Register) | official_register, official_survey, oversight_compendium, research_compilation, academic_repository, non_official_open_database, commercial_ai_category | official register and survey → 1; oversight compendium → 2 until a person confirms; research, academic and non-official open database → 3; commercial → 4 |
| `im_cases.evidence_grade` (Incident Map) | A, B, C | **not mapped**: it grades the evidence base of a case, not a source; it stays the public grade |

A person may override the tier in the registry (`authority_basis = 'manual'`); that never changes a native label.

## 5. Access values

`public` · `free_registration` (a free account or key the owner creates; the key's **name** goes in `auth_secret_name`) ·
`not_collected_paid` (**"Not collected: paid access"**) · `not_collected_terms` · `not_collected_robots` ·
`not_collected_login` · `not_collected_technical` · `not_collected_scope`. For Register sources that were listed but not
ingested, the stated reason is kept verbatim in `access_note` and classed by ordered rules (`accessOfNotIngested`); a
person can correct the class.

## 6. API

Public (`src/routes/sources.ts`): `GET /v1/sources?q=&dataset=&country=&category=&access=&page=` and
`GET /v1/sources/:id`. Non-sensitive fields only (no notes, owner, terms or robots notes, rate limits, key names,
connector settings, connector ids or error texts); discovered sources not yet trusted, internal sources and sources of
datasets that are not listed publicly are not listed. Since 23 Nov 2026 the rule is `ds_datasets.public = true` (plus the
publications News and the Weekly, `kind = 'publication'`, whose sources were and stay public); before, only `planned`
datasets were hidden, so a dataset in development but unlisted had its sources shown. A source feeding only unlisted
datasets is hidden; a source shared with a listed dataset is shown with the unlisted dataset ids removed from `datasets`; a
source tied to no dataset is not listed (unchanged). `access=not_collected` lists everything registered but not collected.

Admin (`src/admin/sources.ts`, area `sources`: admin, analyst, editor; advisors have no access): list with search and
filters (dataset, country, type, access, tier, origin, on/off, health), `GET /sources/meta` (vocabularies and, in
`dataset_status`, each dataset's kind, status and listing, from which the screen derives its labels: "(planned)" only for a
planned dataset, "(not listed publicly)" for an observatory in development not yet listed), `GET /sources/:id`
(fields, which are editable, history, tests, the collector's own log, family members), `POST /sources`,
`PUT /sources/:id`, `POST /sources/:id/enable`, `POST /sources/:id/test`, `POST /sources/sync`. Editing is limited
server-side to the roles of the datasets a source feeds (News, Law & Standards, Register → editors; Incident Map →
analysts; planned observatories → admins). Every write is in the activity log and in `src_changes`.

**Test connectivity** makes one polite request through the existing SSRF-safe helper (`news/web.ts`: robots.txt first,
public addresses only with every redirect checked, size cap, timeout, the project's User-Agent). Only status, content
type, size and time are stored. Sources recorded as paid, login, robots or terms are not tested at all.

## 7. Backfill on a copy of the preview database (18 Nov 2026)

On `scratchpad/p1-pg` (a copy of `scratchpad/pglive`, migrations 040–043 applied):

| Origin | Rows |
|---|---:|
| `news_sources` (157 from `news-sources.json` + 36 from `hub-sources.json`; the table was empty before the seeder ran) | 193 |
| `algo_sources` | 77 |
| `im_feeds` | 19 |
| code (2 OECD, 4 GDELT families, 3 paid standards texts) | 9 |
| **total** | **298** |

Reconciliation: 193/193, 77/77, 19/19 linked; a second run: 0 created, 0 updated, 298 unchanged. Three id collisions
between connector tables were kept apart (`im-fr-cnil`, `im-nl-ap`, `im-se-imy`). Access: public 254, not collected 44
(scope 22, technical 14, **paid 3**, terms 2, login 2, robots 1). The generated GDELT families had 0 members in that
copy because the news and discovery jobs have never run there.

## 8. Not done yet

- The existing collectors (News/Hub crawler, Register refresh, Incident Map intake) still read their own tables and run
  on their own schedules; they are moved onto the queue as per-source jobs in M4.5/M4.6. Since M4.3 every collection
  through a connector (generic, or a dataset connector by "Collect now") writes its attempt to `src_attempts`; the
  existing collectors' runs do not yet.
- No generic connector yet for `socrata`, `ckan`, `gov_uk_search` (the Register adapters cover their sources) or
  `browser`; keys for `free_registration` sources (`auth_secret_name`) cannot be configured until the configuration
  centre (M6.7), so such sources are refused by the connectors.
- `docs/NEWS-SOURCES.md` and `docs/POLICY-SOURCES.md` are still hand-maintained; generating them from the registry is a
  follow-up.
- Discovered-source suggestions (`intel_source_suggestions`, news discovery) are unified in M4.10 (done 18 Nov 2026, §10).
- `publisher_entity` has its foreign key to `ent_entities` since migration 046 (M1.7, `docs/ENTITIES-AND-EVIDENCE.md`); the values are not filled yet (a person or a later matching step links each publisher).

## 9. Collection methods and connectors (M4.3, 18 Nov 2026)

`src_sources.connector` is the **collection method**. The connector registry (`src/modules/connectors/registry.ts`)
picks the connector for a source: a dataset connector that claims the source wins; otherwise the generic connector
of the method. Every connector reads through the one HTTP client (`src/core/http.ts`: SSRF guard with DNS pinning,
fail-closed DNS, robots.txt with 401/403 = closed, per-host gap and concurrency, size limits, time-outs, retries for
5xx/time-outs, conditional requests, User-Agent per purpose) and returns documents and items; the runner stores the
documents (`docs/ENTITIES-AND-EVIDENCE.md` §9) and records the attempt.

**Only free public sources (owner's rule, 18 Nov 2026).** The runner refuses, before any request, a source whose
`access` is not `public` or `free_registration`, whose `collection` is `none`, or that is `manual`. robots.txt and the
address rules cannot be switched off per source. A source that needs a key is refused until keys can be configured.

| Method (`connector`) | Family | Connector | Reads | Settings in `connector_config` |
|---|---|---|---|---|
| `rss` | feed | generic-rss | `feed_url` (RSS 2.0, RSS 1.0, Atom) | `mapping` for undated/odd feeds, `fetch_items`, `max_items` |
| `api_json`, `api_xml` | api | generic-api | `api_url` (+ `params`) | `rowsPath`, `mapping`, `pagination` {param, start, step, max_pages} |
| `csv`, `xlsx`, `json`, `xml` | dataset | generic-dataset | `data_url` | `mapping`, `delimiter`, `headerRow`, `sheet`, `rowsPath`, `max_items` |
| `html_page` | html | generic-html-page | `website` (one page) | `url` |
| `html_listing` | html | generic-html-listing | `website` (links on the page) | `link_pattern`, `any_host`, `min_text` (default 25), `fetch_items` |
| `sitemap` | html | generic-sitemap | `url`, else robots.txt `Sitemap:`, else `/sitemap.xml` | `link_pattern`, `fetch_items` |
| `pdf` | pdf | generic-pdf | `data_url` (one PDF) | `url` |
| `pdf_index` | pdf | generic-pdf-index | `website` (PDF links; fetched, at most 20) | `link_pattern`, `max_items` |
| `search_api` | search | generic-search | `url` with `{query}` | `queries`, `rowsPath`, `mapping`, `format` (json/xml) |
| `manual` | manual | manual | nothing automatically; a person submits an address (*Evidence → Raw document storage*) | — |
| (Register sources with an adapter) | dataset | register-adapter | the adapter's official files (`algorithms/adapters/*`) | in code |
| (Incident Map feeds, `im_feeds`) | feed | incident-feed | the feed or page, keyword rules of the intake | in `im_feeds` |
| (News and Hub sources, `news_sources`) | feed | news-source | the newsroom reader (`previewSource`) | in `news_sources` |

**Field mapping.** `mapping` maps item fields to paths in a row: `{"url": "link", "title": ["name.en", "name"],
"published": "date", "key": "id", "buyer": "organisation.name"}`. `url`, `title`, `published`, `summary` and `key` are
the item's own fields (relative URLs are resolved against the source address); any other name becomes a field of the
item. A value is a dot path or a list of paths (the first non-empty one wins). Without a mapping the usual names are
used and the row itself is kept. Example of a CSV source collected by configuration alone:

```json
{ "connector": "csv", "data_url": "https://data.example.gouv.fr/marches-ia.csv", "licence": "Licence Ouverte 2.0",
  "connector_config": { "delimiter": ";", "mapping": { "key": "id", "title": "objet", "url": "lien", "published": "date_publication", "buyer": "acheteur" } } }
```

**Guards.** A tabular source (dataset or API) that returns fewer than half the rows of its last successful collection
(and that had at least 10) is refused (`error_class = validation`; documents are still recorded as retrieved, nothing
is used) — the Register's guard, generalised. A failure of one source never affects another: each is its own queue job.

**Schedule.** The worker job `collect-sources` (every 30 minutes) queues `collect_source` jobs for registry-managed
sources (`origin = 'registry'`) that are enabled, trusted, automatic, free public, without a key, of a configurable
method and due (`next_run_at`, set to now + `frequency_hours`, default 24, after each attempt). One job per source and
hour (idempotency key `collect:<id>:<hour>`), one running job per source (concurrency key `source:<id>`); network
failures and 5xx are retried with the queue's backoff, everything else is recorded on the source (attempt, health:
last status/error, consecutive failures, reliability). Legacy-backed sources keep their collectors' schedules; their
health is mirrored from their collector by `sources-sync`. "Collect now" (admin, source page) queues one collection of
any collectable source through its connector.

**Since M4.5/M4.6 (18 Nov 2026):** the monthly Register refresh and the Incident Map intake and link check run as
per-source queue jobs (`register_source`, `incident_feed`, `incident_links`), and every try of a Register source or
an intake feed is an attempt in `src_attempts` (with its job) against the source's registry entry, which is created
from `algo_sources` / `im_feeds` when the hourly sync has not seen it yet. Their downloads are stored through the
document store under the same licence rule (`docs/ALGORITHM-REGISTER.md`, `docs/INCIDENT-MAP.md`).

## Observatory subscriptions (M3.0/M3.2, 18 Nov 2026)

An observatory links the registered sources it uses in `obs_dataset_sources` (role, whether its own job collects the
source, keyword rules); `sources-sync` keeps the observatory's id in `src_sources.datasets`. Code-defined sources
(`code-sources.ts`) may now carry a generic-connector configuration (`config`) and a licence. The Enforcement &
Litigation Tracker added 12 sources (one collected by configuration: the GOV.UK search API for CMA cases; CourtListener
recorded as "needs free account — owner creates"; commercial legal databases as "not collected: paid access") and
linked 27 existing ones — see `ENFORCEMENT.md` §3.

## AI Procurement & Vendor Database (M3.6, 18 Nov 2026)

Defined in `src/modules/sources/code-sources.ts` (section "AI Procurement & Vendor Database"), linked in
`src/modules/datasets/procurement/sources.ts`; details in `docs/PROCUREMENT.md` §3. Free public sources only.

- **Collected automatically (4)** by the database's own job through three dataset connectors
  (`src/modules/datasets/procurement/connectors.ts`, chosen by `connector_config.adapter`): `eu-ted-search-api`
  (`ted-search-v3`, POST, anonymous), `gb-contracts-finder-ocds` and `gb-find-a-tender-ocds` (`ocds-releases`, GET with a
  date window, cursor pagination by `links.next`, only on the publisher's own host), `us-usaspending-awards-api`
  (`usaspending-awards`, POST, no key). Origin `code`, so the generic `collect-sources` scheduler leaves them to
  `procurement-collect`.
- **SAM.gov (1), included (owner, 18 Nov 2026 evening):** `us-sam-opportunities-api` — access `free_registration`,
  "included — switches on when the owner stores the api.data.gov key in the configuration centre". Connector
  `sam-opportunities` (`connector_config.secret = 'api_data_gov_key'`); the procurement collector reads the key with
  `resolveSecret()` (the `API_DATA_GOV_KEY` environment variable wins) and sends it in the `X-Api-Key` header. Without a
  key nothing is requested: `collectForProcurement` refuses and `scheduleProcurementCollection` lists it in
  `waiting_for_key`.
- **Registered, read by a person (18):** `eu-ted-bulk-packages`, `int-ocp-data-registry` (discovery) and 16 national OCDS
  publishers from the OCP Data Registry with their stated licences (CA-QC CC BY 4.0, BG CC0, BR CC BY 4.0, CL CC0,
  DE-BMI CC0, NL TenderNed CC0, PE CC BY 4.0, ZA PDDL, GB-Scotland OGL, ZM CC BY 4.0, EC CC BY 3.0 EC, GT CC BY 4.0,
  HN CC BY 4.0, GR Diavgeia CC BY 4.0, DO ODbL, UG ODC-BY).
- **Included by the owner's decisions of 18 Nov 2026 evening (4), read by a person like the others:** `rw-rppa-ocds`
  (licence `CC-BY-NC-SA-4.0`, kept per record and shown in downloads; our CC BY 4.0 does not apply),
  `ua-prozorro-ocds`, `ke-ppra-ocds`, `hr-narodne-novine-ocds` (no licence stated: `terms_note` "Licence not stated by
  the publisher …", shown per record and in downloads as "licence not stated by the publisher"). Access `public`,
  collection `manual`. The per-record wording comes from `SOURCE_LICENCE_SQL` (`modules/observatory/public.ts`).
- **Not collected (2):** `au-austender-ocds` (`not_collected_robots`: robots.txt of the API host answers 403),
  `int-commercial-tender-databases` (**"not collected: paid access"**).

Shared client change: `core/http.ts` `RequestOptions.method` accepts `POST` with a `body` (JSON by default) for public
search endpoints that take their query as a body; a POST is never conditional (no ETag / Last-Modified headers).
Robots.txt, the SSRF rules, per-host gaps and retries apply unchanged.


## AI Impact Assessment Registry (M3.10, 18 Nov 2026)

Defined in `src/modules/sources/code-sources.ts` (section "AI Impact Assessment Registry"), linked in
`src/modules/datasets/impact-assessments/sources.ts`; details in `docs/IMPACT-ASSESSMENTS.md` §3. Free public sources
only; each new address checked with one request through the session proxy on 18 Nov 2026.

- **Collected automatically (1):** `ca-open-government-aia-ckan` — Canada's Open Government Portal, CKAN
  `package_search?fq=collection:aia` (no key; robots.txt allows `/data/api`, crawl-delay 20 s; weekly), dataset connector
  `ckan-aia` (`src/modules/datasets/impact-assessments/connectors.ts`), licence Open Government Licence – Canada.
  Catalogue metadata only; the JSON questionnaire files (respondent names) are never read. Origin `code`, so the generic
  `collect-sources` scheduler leaves it to `impact-assessments-collect`.
- **Read through the Algorithm Register (7, already registered):** `ca-aia-open-government`, `nl-algoritmeregister`,
  `uk-atrs`, `us-federal-ai-inventory-2025`, `us-ct-ai-inventory`, `ca-toronto-ai-register` (licence not stated, flagged
  in the Register), `fr-odap-inventaire` — their impact-assessment field feeds the register seed.
- **Registered, read by a person (1):** `nl-rijksoverheid-dpia` (CC0 1.0).
- **Not available yet (1, already registered):** `eu-ai-act-database` (FRIA summaries of public deployers, AI Act
  Annex VIII C).
- **Not collected (2):** `us-dhs-privacy-impact-assessments` (`not_collected_robots`: HTTP 403 to an automated request),
  `int-commercial-ai-assessment-databases` (`not_collected_paid`).

## AI System Evaluation & Audit Observatory (M3.14, 18 Nov 2026)

Defined in `src/modules/sources/code-sources.ts` (section "AI System Evaluation & Audit Observatory"), linked in
`src/modules/datasets/evaluations/sources.ts` (with per-source keyword rules); details in `docs/EVALUATIONS.md` §3. Free
public sources only, official publishers first; each new address and licence checked with one request through the
session proxy on 18 Nov 2026.

- **Collected automatically (2), by GENERIC connectors (configuration only, no new connector code):**
  `gb-aisi-evaluations` — UK AI Security Institute sitemap (`sitemap`, link pattern = evaluations of named models; robots.txt
  only declares the sitemap; no licence stated on the site: linked and cited, raw copies metadata only);
  `us-nist-caissi-evaluations` — the NIST CAISSI page (`html_listing`, link pattern = news addresses naming an assessment or
  evaluation, `min_text: 0`; NIST "public information"; robots.txt allows). Weekly, by `evaluations-collect`.
  Note: the shared link parser canonicalises hosts without `www.`, so link patterns accept `(www\.)?`.
- **Read through the Algorithm Register (5, already registered):** `ca-aia-open-government` (peer reviews under the
  Directive on Automated Decision-Making), `nl-algoritmeregister`, `es-ct-registre-ia`, `us-sf-ai-use-inventory`,
  `us-vt-ai-inventory` — addresses their sources label as evaluation, audit, peer-review or test reports feed the seed.
- **Registered, read by a person (4):** `us-nist-frte` (NIST public information), `uk-ico-audits` (OGL v3.0; listing loaded by
  script), `nl-rekenkamer-algoritmes` (CC0), `sg-aiverify-foundation` (© AI Verify Foundation, no open licence: link only).
- **Discovery, not collected (2):** `int-arxiv-api` (descriptive metadata CC0 1.0 per its API terms; research papers are
  cited by a person), `int-openalex-api` (`free_registration`: an unauthenticated request was refused for lack of a key —
  the owner creates the free key).
- **Not collected (2):** `us-gao-reports` (`not_collected_robots`: robots.txt answered HTTP 403 to an automated request;
  the feed itself answered 200, but the platform treats a refused robots.txt as "everything disallowed"),
  `int-commercial-ai-evaluation-services` (`not_collected_paid`).
## 10. Source discovery, unified (M4.10, 18 Nov 2026)

Migration `085_source_suggestions.sql`; code `api/src/modules/discovery/` (`rules.ts` deterministic rules,
`suggestions.ts` the list and the decisions, `run.ts` the run), worker job `source-discovery` (daily 04:35 UTC; CLI
`npm run sources:discover`, `--offline` skips the network), admin API `/admin/api/sources/suggestions`, admin page
*Sources & datasets → Suggested sources*. **No AI** anywhere: every rule is a fixed pattern and is recorded with what it
matched.

**One list.** `src_suggestions` holds one row per address (matching key: host without `www`, lower case, path without
trailing slash, query kept). A second finding of the same address adds its method and evidence instead of a new row.
Each row records how it was found (`found_by`, `rules`), the evidence (`[{method, rule, found_on, text, detail, at}]`,
newest first, 20 kept), the proposed country, category, datasets, languages and collection method, whether the address
looks official (host rules), what robots.txt says, the terms page and licence found, whether it is free and public (and
why), and — when a registered source is on the same site — that source as a merge candidate. An address that is already
registered is not suggested (a registered home page also stops suggestions of that site's home page; its feeds and pages
are still suggested, as merge candidates).

| Path (`found_by`) | Where it comes from |
|---|---|
| `hub_link` | official-looking sites linked from pages the Hub crawler read (`intel/crawler.ts`, now writing here too; the earlier `intel_source_suggestions` rows are imported once and decisions taken on either page are kept in step) |
| `hub_wikidata` | the country discovery job (`discover_sources`, Wikidata): **changed** — a found institution, newspaper or AI organisation is now a suggestion with its Wikidata item as evidence, no longer an active source; a site already monitored is still linked to the country |
| `hub_press` | outlets that keep appearing in a country's press searches (`promoteDomains`): **changed** the same way |
| `news_discovery` | press domains the newsroom marks "Suggested" (switched-off `web-…` rows): suggested for merge with that registered row |
| `document_link` | addresses written in documents collected from official sources (Hub documents of grade A; stored text of connector documents of official registry sources) that the fixed rules classify as a register, regulator, court, legislative portal or gazette, procurement portal, standards body or open-data portal |
| `rss_autodiscovery` | `<link rel="alternate" type="application/rss+xml">` on the home page of a registered official site without a feed, or of a suggested site |
| `sitemap` | `Sitemap:` lines in robots.txt |
| `url_pattern` | publication pages on such a site found by link text or path in the main languages in scope (news, press, decisions and sanctions, publications and guidance, consultations, legislation) |
| `open_data_catalogue` | free catalogue search APIs without a key: CKAN `package_search` (Data.gov, data.gov.uk, open.canada.ca, data.gov.au, opendata.swiss, data.gov.ie) and the Socrata Discovery API, for "algorithm register", "algorithmic transparency", "AI inventory", "AI use case inventory", "automated decision", "algorithmic impact assessment", "AI procurement", "AI contracts"; only datasets whose title or description speak of algorithms or AI; catalogue list editable in settings `discovery.settings` |
| `manual` | a person (admin page "Suggest a source"; sources area) |

**Network.** Probes and catalogue searches go through the one HTTP client (SSRF guard with DNS pinning, robots.txt,
per-host politeness, size limits). At most 40 registered sites and 40 suggestions per run (each again after 30 days);
catalogues weekly. A failure is recorded for that target only (`src_discovery_probes`). Nothing logs in or goes around a
paywall: a sign-in form, paywall phrases, 401/402/403 or a robots.txt refusal make the suggestion "not free and public"
with the matching `not_collected_*` access.

**Decisions (class C, administrators only).** *Accept*: a `src_sources` row is created through the registry's own
create function (write-through rules and history apply), **switched off** until a person switches it on, `trusted` (a
person accepted it), with the findings (licence, terms page, robots.txt, access, languages) and a note pointing at the
suggestion; a "not free and public" finding can only be registered as not collected. *Reject*: with a reason. *Merge*:
with an existing source; optionally fills that source's **empty** fields only (feed, data or API address, website,
languages, licence, country), never overwriting; a `suggestion_merged` history line. Every decision is in the activity
log. Editors and analysts can read the list and suggest a source by hand; the read-only reviewer can read.

**Review list.** Queue `source_suggestion` (class C) in the unified review tasks; a suggestion still pending in the Hub's
earlier list is counted there (`hub_source`) until decided, so nothing is listed twice.

**On the preview copy** (`scratchpad/p4d-pg`): the offline steps found nothing to suggest (no Hub suggestions, no crawled
or connector documents with stored text on the copy); the network steps cannot run in the sandbox. On the live server the
first runs probe the 157 registered official sites without a feed, 40 per run.

## Standards Implementation Tracker (M3.18, 23 Nov 2026)

Defined in `src/modules/sources/code-sources.ts` (section "Standards Implementation Tracker"), linked in
`src/modules/datasets/standards-implementation/sources.ts`; details in `docs/STANDARDS-IMPLEMENTATION.md` §3. Free public
sources only: official acts and free public metadata; the standards texts themselves stay "not collected: paid access".
Each new address, robots rule and licence checked with one request through the session proxy on 23 Nov 2026. 8 new code
sources; 22 linked in all.

- **Collected automatically (1), by a GENERIC connector (configuration only):** `eu-ec-ai-act-standardisation` — the
  Commission's "Standardisation of the AI Act" page (`html_listing`, `any_host`, link pattern = EUR-Lex ELI or OJ L
  addresses; CC BY 4.0 per the Commission legal notice; robots.txt allows `/en/policies/`). Monthly, by `standards-collect`.
  Note: the shared link parser removes a trailing slash from paths (`…/TXT/PDF?uri=OJ%3AL_…`), so the pattern accepts
  `PDF/?` and an encoded colon.
- **Official acts, read through the seed and by a person (1 new + 2 linked):** `eu-oj-harmonised-standards-ai` (EUR-Lex
  answered an automated request with an empty challenge response, HTTP 202; acts are read from the documents already
  retrieved for Law & Standards records), `eu-eurlex-rss`, `eu-eurlex-webservice` (free account, owner).
- **Read through the Algorithm Register (9, already registered):** `nl-algoritmeregister`, `uk-atrs`,
  `us-federal-ai-inventory-2025`, `us-sf-ai-use-inventory`, `gb-sct-ai-register`, `es-pv-catalogo-algoritmos`,
  `fi-helsinki-ai-register`, `au-nsw-ombudsman-adm-compendium` (secondary: an ombudsman's compendium), `eu-jrc-pstw`
  (secondary: a research compilation) — entries whose own text names a catalogue standard feed the seed.
- **Registered, read by a person (4):** `eu-cen-cenelec-ai-topic` (no licence stated: link only), `int-etsi-sai`
  (deliverables free to download, reproduction needs an ETSI licence: metadata only), `int-ieee-sa-standards` (metadata
  only), `us-nist-ai-rmf` (NIST public information).
- **Not collected (2 new + 3 linked):** `eu-cen-cenelec-catalogue` (`not_collected_robots`: robots.txt `Disallow: /`),
  `int-iso-catalogue` (`not_collected_robots`: challenge page, HTTP 403, for robots.txt and the open-data page); the three
  paid standards texts registered in M1.5 (`int-iso-standards-texts`, `int-iec-standards-texts`,
  `eu-cen-cenelec-standards-texts`, `not_collected_paid`) are linked to the tracker unchanged.

## AI Accountability & Remedy Observatory (M3.22, 23 Nov 2026)

Defined in `src/modules/sources/code-sources.ts` (section "AI Accountability & Remedy Observatory"), linked in
`src/modules/datasets/accountability/sources.ts`; details in `docs/ACCOUNTABILITY-REMEDY.md` §3. Free public sources only.
Each new address and licence checked with one request through the session proxy on 23 Nov 2026. 8 new code sources; 17
linked in all.

- **Read by the observatory's legal-text step (1):** `eu-publications-cellar-legal-texts` — the Publications Office of the
  EU serves the official text of an act by CELEX number (`/resource/celex/<n>` → 303 → XHTML 200); EU reuse (Decision
  2011/833/EU). One request per act, only when an administrator runs "prepare"; a 202 or empty answer is a refusal. EUR-Lex
  itself answered automated requests with an empty challenge (HTTP 202), so its ELI addresses are cited, not read.
- **Official complaint and help pages, read through the institution seed (5 registered + 6 new):** `uk-ico` (OGL v3.0),
  `fr-cnil` (texts CC BY-ND 4.0 FR), `it-garante` (no licence stated), `de-bfdi` (© BfDI), `ke-odpc` (all rights reserved);
  new: `nl-ap-complaints` (copyright, own use permitted), `eu-ombudsman-complaints` (script-rendered page),
  `gb-phso-complaints` (all rights reserved), `nl-nationale-ombudsman-complaints` (no licence stated),
  `fr-defenseur-des-droits` (public information freely reusable), `nl-college-rechten-mens` (reuse permitted unless
  stated). Pages without an open licence are linked and cited; only their title is quoted.
- **Registered, read by a person (3):** `ca-opc` (no answer through the proxy), `ie-dpc` (complaint page not found),
  `edps` (HTTP 403).
- **Not collected (1 new + 1 linked):** `int-coe-treaty-office` (`not_collected_robots`: the treaty page and text answered
  HTTP 403); `int-commercial-legal-databases` (`not_collected_paid`, registered by the Enforcement tracker) linked.


## 11. Checked licences recorded in the registry (23 Nov 2026; migration 160)

Until now an engineer's licence check lived in the code (`code-sources.ts` `licence`, `terms_note`), in an observatory
module's notes (`modules/datasets/accountability/sources.ts` `INSTITUTION_PAGES`) and in the observatory docs; for sources
registered from a connector table (e.g. `uk-ico`, a newsroom row) it never reached `src_sources.licence` — the field the
short-quotation limit reads (`modules/observatory/licence.ts` `isOpenReuseLicence`, SQL `aip_open_reuse_licence`;
`ACCOUNTABILITY-REMEDY.md` §7). The existing `sources-sync` now records them; nothing is written by hand in a database copy.

- **Columns (migration `160_source_licence_checks.sql`):** `licence_checked_on` (the date the publisher's licence statement
  was read; NULL = no check recorded) and `licence_basis` (`code: code-sources.ts`, `code: checked-licences.ts`, `person`,
  or NULL for a legacy value). Shown in the source detail (`GET /admin/api/sources/:id`).
- **Code sources:** `code-sources.ts` `LICENCE_CHECKED_ON` gives each section's check date (18 Nov 2026: Enforcement,
  Procurement, Impact Assessments, Evaluations; 23 Nov 2026: Standards, Accountability); 51 of the 85 code sources carry a
  date (38 of them with an open licence; 6 checked with no licence stated). The sync writes the licence and the date with
  `licence_basis = 'code: code-sources.ts'`.
- **Sources registered from connector tables:** `modules/sources/checked-licences.ts` (5 rows, word for word as
  `INSTITUTION_PAGES` records them; a test keeps both equal). Sync step 2b (`applyCheckedLicences`) writes licence, date and
  basis only where the registry has no licence yet or still holds this list's earlier value; a history line
  `licence_checked` per change.
- **A person's value wins:** a licence edited in the registry sets `licence_basis = 'person'` and the date; the sync never
  overwrites it — now also for code sources (before, the sync reset a code source's licence to the code value).
- **Never invented:** only what a module or doc states was checked. A page whose check found no licence keeps an empty
  licence (with its check date); a source nobody checked (OECD indexes, GDELT families, `eu-ombudsman-complaints`, the
  catalogues refused by robots.txt, the law-monitor feeds) gets nothing.

| Source | Before (registry) | Now (registry) | Checked | Recorded in | Quotation limit |
|---|---|---|---|---|---|
| `uk-ico` | — | OGL-UK-3.0 | 23 Nov 2026 | accountability `INSTITUTION_PAGES`, ACCOUNTABILITY-REMEDY §3 | **restricted → open** |
| `eu-oj-harmonised-standards-ai` | — | EU-reuse-2011/833 | 23 Nov 2026 | STANDARDS-IMPLEMENTATION §3 (licence column) | **restricted → open** |
| `fr-cnil` | — | CC-BY-ND-4.0-FR (texts) | 23 Nov 2026 | accountability `INSTITUTION_PAGES` | restricted (no-derivatives) |
| `de-bfdi` | — | © BfDI (not stated) | 23 Nov 2026 | idem | restricted |
| `ke-odpc` | — | all rights reserved | 23 Nov 2026 | idem | restricted |
| `it-garante` | — | — (no licence stated; date recorded) | 23 Nov 2026 | idem | restricted |
| `nl-ap-complaints` | — | copyright AP; own use including copying permitted on conditions (copyright page) | 23 Nov 2026 | code-sources terms note, `INSTITUTION_PAGES` | restricted |
| `gb-phso-complaints` | — | all rights reserved | 23 Nov 2026 | idem | restricted |
| `nl-college-rechten-mens` | — | reuse permitted unless stated otherwise (copyright page) | 23 Nov 2026 | idem | restricted (not a named open licence) |
| `int-etsi-sai` | — | deliverables free to download; reproduction needs an ETSI copyright licence | 23 Nov 2026 | STANDARDS-IMPLEMENTATION §3 | restricted |
| `sg-aiverify-foundation` | — | © AI Verify Foundation (no open licence stated) | 18 Nov 2026 | EVALUATIONS §3 | restricted |
| 39 code sources whose licence was already in the code (OGL, CC0, CC BY, EU reuse, US public domain, NIST public information, OCDS publishers' licences …) | as before | unchanged | 18 or 23 Nov 2026 | their section | unchanged |
| `ua-prozorro-ocds`, `ke-ppra-ocds`, `hr-narodne-novine-ocds`, `gb-aisi-evaluations`, `eu-cen-cenelec-ai-topic`, `nl-nationale-ombudsman-complaints` | — | — (no licence stated; date recorded) | 18 or 23 Nov 2026 | their section | restricted (unchanged) |

**Effect on the quotation limit: 2 restricted → open flips** (`uk-ico`, `eu-oj-harmonised-standards-ai`); no open → restricted
flip. Of the 13 registry sources the Accountability observatory's records cite (§7 of its doc), 3 are now openly licensed
(the EU Publications Office, the Défenseur des droits and, new, the ICO): a text citing the ICO complaint page is no longer
limited to 300 characters. `eu-oj-harmonised-standards-ai` feeds the Standards tracker, which has no quotation limit; its
exports' "Licence of the source content" column now shows the licence instead of "the source's own terms".

**Stated in code but not recorded as checked (left unchanged, for a person to confirm in the registry):** `eu-cellar-sparql`,
`eu-eurlex-rss`, `eu-eurlex-webservice` (terms note "EUR-Lex reuse is free (Commission Decision 2011/833/EU)"),
`us-congress-api` (US public domain), `us-courtlistener-api` ("free to reuse"), `gb-legislation-ukpga-feed` and
`gb-legislation-uksi-feed` (OGL in the code, no check date recorded: the licence is kept, no date is invented). Algorithm
Register licences stay owned by `algo_sources`. Tests: `test/research-exports.test.ts` ("licences checked by an engineer").

## 12. Source audit of 24 Nov 2026 (Register sources and the whole registry)

Report: `reports/SOURCE-AUDIT-REGISTER-SOURCES-2026-11-24.md` (working folder, outside this repository). Changes made here:

- **Listed-but-not-ingested Register sources** (`algo_sources.ingested = false`) carry the default kind `official_register`,
  so the sync classed every one of them as an official register (tier 1), including NGO and academic databases, an arXiv
  paper, a journalist's tracker and a vendor demo site. `modules/sources/register-source-classes.ts` now gives the
  publisher's class for the 37 of them that are not official registers (checked on the publishers' pages);
  `sync.ts` (`fromRegister`) applies it, with `authority_basis = 'audit: register-source-classes.ts (2026-11-24)'`, while
  a person has not edited the row. The native label (`register.kind`) is unchanged. The vendor demo
  (`x-onconcourse-demos`) is `trusted = false`, so the public source list leaves it out.
- **`official` for intergovernmental organisations and standards bodies** defined in code (OECD, Council of Europe, ISO,
  IEC, CEN-CENELEC, ETSI, IEEE) is now `false`, as `OFFICIAL_CATEGORIES` and their `news_sources` rows already say; tier 2
  is unchanged.
- **`eu-eurlex-rss`**: the EUR-Lex RSS help page moved (404); website is now
  `https://eur-lex.europa.eu/content/help/search/predefined-rss.html`.
Test: `test/sources.test.ts` ("classes a listed-but-not-ingested Register source by its audited publisher …").
