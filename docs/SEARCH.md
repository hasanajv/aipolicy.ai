# Search: one index over every public dataset

Milestone M2.12 of `docs/architecture/migration-plan.md`. Brief §15 (global search), §17 (search: exact, partial,
filters, facets, aliases, languages, relevance; never indexes confidential content). Migration
`061_search_documents.sql`; code `api/src/modules/search/sync.ts` (index job), `api/src/routes/search.ts` (`/v1/search`);
job `search-sync`. No website copy changed; the response shape of `/v1/search` is unchanged (fields only added).
**aipolicy 2.0 global search (WP2.3, 30 Nov 2026): see §9** — one registry of search sources (migrations 281–283), every
public type in one ranked list, filters by arm, database, type, country, region, evidence class and date, facets,
pagination, highlighting, related records from the knowledge graph, graph entities as a source. No AI.

## What is indexed — and what never is

`search_documents` holds one row per **public** record: Law & Standards records and institutions, countries, AIPolicy
News articles, AIPolicy Weekly editions, research outputs, AI Incident Map cases, Algorithm Register entries. The view
`search_source` is the single definition, with each dataset's own public filter:

| Type | Public filter (same as its own route) | Indexed text |
|---|---|---|
| record | `state = 'published'`, not deleted, not merged | title, original-language title (A); the record's entity names (B); summary, scope, obligations, objectives, details, provisions, positions (C) |
| institution | published, not deleted | name, original name (A); entity names (B); mandate (C) |
| country | has a public profile (`slug`) | name, ISO code (A); translations and other names from the country entity (B) |
| news | `published` with a slug | headline (A); dek, body, tags (C) |
| newsletter | distributed, numbered; the approved version | headline (A); every text of the approved version (C) |
| research | public, published or completed, published to the library | title (A); authors, institution (B); summary, topic (C) — plus the personal/internal-detail scan at query time |
| incident | `state = 'published'` | title, case name, id (A); system, deployer, developer, place, names of mentioned entities (B); summary, what the system did, outcome (C) |
| algorithm | not hidden, not withdrawn | original-language and English name, id (A); public body, sub-national unit, developer, names of mentioned entities (B); description (C) |

**Never in the index:** Bias Registry reports (no Registry table is read), internal notes (Incident Map editor and
review notes, hold reasons, state reasons; Register internal notes, hiding reasons and the importers' notes; country
research notes; news research notes; the Weekly editorial note; entity notes and attributes; institution powers notes),
unpublished, held or rejected cases, hidden or withdrawn register entries, unpublished/deleted/merged records, unsent
editions, non-public research. `pub_state` is always `published` (database CHECK). `test/search-index.test.ts` checks
each of these with a unique word, both through `/v1/search` and directly in the table.

## How it is kept up to date

* **Row triggers** on `intel_records`, `intel_institutions`, `countries`, `news_stories`, `newsletter_editions`,
  `newsletter_versions`, `research_outputs`, `im_cases`, `algo_systems` refresh the one document concerned on insert,
  update and delete (publish, unpublish, hide, edit, merge, delete).
* **`search-sync`** (worker, daily 03:00 UTC after `entities-sync`; CLI `npm run search:sync`): entity names change in
  bulk in the nightly entity sync, so aliases are refreshed here; it also repairs any drift (a table restored with
  triggers off) and reconciles per type: documents = public rows, no document outside the public view, no document that
  differs from its source. A failure rolls the run back. A second run changes nothing.

## Matching and ranking

* Folding: `aip_search_fold` = `unaccent` (where the extension exists; schema-qualified, two-argument form) then
  `aip_fold` (migration 037). Punctuation becomes a space in the word index (`aip_search_words`), as on the query side.
* Words and **word beginnings** only (`simple` tsvector, prefix tsquery): "Uber" finds "Uber Eats", never
  "Gubernamental"; "acts" never finds "Facts".
* Ranking: **exact** (the query equals a name: title, original or English title, an alias, an id or country code) >
  **every word whole** > **word beginnings**; ties by full-text rank (titles weigh most), then date (records, news,
  editions, research, cases) or name. Each item carries `match`.
* **Near spellings** (pg_trgm, where present) only when nothing else matches: names must be similar as a whole
  (`<<%`) and each typed word must be a word beginning or a near spelling of a name word of about the same length
  ("transparancy" → "transparency", but "internal" never → "international"). The response says `fuzzy: true`.
* **Aliases**: an entity's other names, translations and abbreviations (M1.7) find the record ("DA-2026", "Deutschland",
  "SBE"). Names of entities a case or entry mentions (deployers, public bodies) are indexed with it at weight B.

## API (`/v1/search`, additive)

Parameters as before (`q`, `type`, `country`, `limit`) plus `dataset` (`law-and-standards`, `countries`, `news`,
`weekly`, `research`, `incident-map`, `algorithm-register`). Response as before (`q`, `type`, `country`, `total`,
`counts`, `groups[]` with the same item fields) plus `dataset`, `fuzzy`, `facets.dataset[]` (`{id, count}`) and
`facets.country[]` (`{code, name, count}`, every country of the matching documents without the country filter), and
`items[].match`. A country filter matches every country a document concerns (an Incident Map case's other countries;
research outputs' countries). `/v1/search/suggest` reads the names of the index (titles and own aliases, never body
text).

## Figures (18 Nov 2026, copy of the preview database)

Index: 10,719 documents (Register entries 9,821, records 366, countries 199, cases 184, institutions 149; news, Weekly
and research are empty in that copy). First fill inside the migration; `search-sync`: PGlite 52 s, PostgreSQL 16 28 s
(a full recomputation; 0 changes on the second run; reconciliation passed). Example searches, whole `/v1/search` request
in process (8 groups + facets), PostgreSQL 16 / PGlite:

| Query | Total | Top results | PostgreSQL | PGlite |
|---|---|---|---|---|
| artificial intelligence act | 157 | record "Draft Act on Artificial Intelligence" (whole words) | 22 ms | 80 ms |
| AI Act | 1,091 | records 114, cases 22, entries 955 | 38 ms | 258 ms |
| Kenya | 4 | country Kenya (exact), the Kenyan strategy, 2 cases | 11 ms | 33 ms |
| Deutschland | 1 | country Germany (exact, by its translation) | 19 ms | 67 ms |
| sao paulo | 5 | 4 cases (São Paulo), 1 entry | 17 ms | 29 ms |
| Uber (country=NL) | 39 (2) | the Uber deactivation case first | 19 (22) ms | 21 (25) ms |
| SBE | 5 | register entries of a body abbreviated SBE (alias) | 10 ms | 46 ms |
| chatbot (country=NL) | 625 (46) | entry "Chatbot" (exact) | 19 (25) ms | 55 (61) ms |
| Algoritmic Transparancy | 1 | "Algorithmic Transparency Standard" (fuzzy) | 55 ms | 82 ms |
| suggest "germ" | — | Germany | 17 ms | 5 ms |

## Not done yet

* Saved searches for reader accounts (M5.7; synonyms and cross-dataset facets built 23 Nov 2026, §8); result-group labels for new groups on `/search/` and any visible use of the
  facets on the site need the owner's approval (**[COPY]**).
* Accent folding treats "über" as "uber" (as before M2.12): German texts with "über" match "Uber".
* Admin universal search over the index: built 23 Nov 2026 (M6.5, `docs/ADMIN-CONTROL-CENTRE.md` §9); the public `/v1/search` is unchanged.

## 8. Search v2, backend parts (M5.7, 23 Nov 2026, migration 194)

* **Synonyms** (`search_synonyms`, `modules/search/synonyms.ts`): a term and an expression it also stands for, folded
  with the index's own folding. Only rows a person **approved** (Sources & datasets → Search synonyms, `datasets:edit`;
  append-only history, activity log) are applied; the seven seed rows (GDPR, AI Act, AI, DSA, RGPD, DSGVO, LGPD) are
  **proposed only**, so results are unchanged until someone approves one. A word or run of words equal to an approved
  term also matches the expression as a phrase (`gdpr` → `gdpr:* | general:* <-> data:* <-> protection:* <->
  regulation:*`). With no approved synonym the queries are exactly the old ones. A widened query skips the near-spelling
  fallback (its terms are explicit) and the answer says `synonyms_applied`.
* **Facets across datasets** (additive fields of `/v1/search`): `facets.year` (the document's own date, every dataset)
  and `facets.type` (document type and dataset), over every matching published document with the type, dataset and
  country filters. `/search/` does not show them: their labels are a DRAFT
  (`site/src/content/drafts/public-fields.json` → `searchFacets`).
* Not built: saved searches for reader accounts (needs reader-account wording, [COPY]).

## 9. Global search (aipolicy 2.0, Phase 2, WP2.3 — 30 Nov 2026)

Spec Pillar 3 "Global search"; audit `docs/architecture/AIPOLICY-2.0-AUDIT.md` §12 WP2.3. Migrations `281_search_sources.sql`,
`282_search_graph_entities.sql`, `283_search_rebuild.sql`; code `api/src/routes/search.ts`, `api/src/modules/search/`
(`sync.ts`, `highlight.ts`, `related.ts`); tests `api/test/global-search.test.ts` (plus the existing `search.test.ts`,
`search-index.test.ts`). The existing index (`search_documents`) is extended, not duplicated. **No AI**: no route of
`/v1/search` imports the AI gateway or makes a model call (test: a counting fake AI stays at 0 calls for both layouts,
related records, suggestions and the near-spelling fallback). Semantic re-ranking remains only in the Hub search behind
the administrator switch "public semantic search" (off; `docs/COST-CONTROLS.md`).

### 9.1 What search covers — the registry of sources

`search_sources` has one row per document type: the **adapter** (a view in the shape of `search_source`, 061, that yields
the type's public rows with its dataset's own public filter), the **dataset**, the public **arm** (DECISIONS 30 Nov 2026,
five arms) and the **record family** in the Knowledge Engine (gives the evidence class and the related records).

| Type | Adapter | Arm | Evidence class / related |
|---|---|---|---|
| `record`, `institution` (Law & Standards) | `search_source` | databases | yes |
| `country` (country profiles) | `search_source` | databases | — |
| `incident` (AI Incident Map), `algorithm` (Algorithm Register) | `search_source` | databases | yes |
| `enforcement`, `impact-assessments`, `evaluations`, `standards-implementation`, `accountability` | `obs_search_source` | databases | yes |
| `governance-implementation` (the codebook's indicators) | `gov_search_source` | databases | — |
| `news`, `newsletter` | `search_source` | news-publications | — |
| `research` (public research outputs) | `search_source` | research | — |
| `ai-models`, `research-publications` (Observatories arm, migration 290) | `obs_search_source` | observatories | yes |
| `entity` (public knowledge-graph entities, migration 282) | `ke_search_source` | — (not an arm) | related |

So the **ten databases** are covered through the same public filters as the common record layer (`ke_public_records`):
nine of them, because the **Bias Registry is never a source** (no Registry table is read; test with a unique word in a
report). The observatory scaffold's adapter now also requires the dataset to be listed publicly (`ds_datasets.public`, as
`ke_public_records` and `GET /v1/datasets` do); before, a dataset not yet listed was indexed once it was no longer
"planned". The AI-models dataset (another engineer's migrations 290–292) is registered but not listed publicly yet
(owner approval of its wording), so none of its records is in the index until then. **Research Publications**
(migration 365, methodology audit D4 of 1 Dec 2026) is the one exception: it stays out of the Databases index
(`ds_datasets.public = false`; it is shown through the AI Research observatory's paper tracker and its own page), but
its published records are in the index — the adapter admits `d.public OR d.id = 'research-publications'`. A hit opens
`/research-publications/?q=<id>`. The adapter's status test is now "neither planned nor retired". The six
intelligence observatories are lenses without records of their own (docs/OBSERVATORIES.md) and are not a source.

**Graph entities** (282): canonical entities that are not merged or rejected and are the end of at least one public
edge — the rule of the public graph API (a stated edge when the record that states it and both ends are public; a
relationship when a person confirmed it and both ends are public; proposals never). Name, original name and other names
are indexed; never notes, attributes or identifiers. Country entities are left out (the country profiles are the country
results). An entity result's address is the graph API (`/v1/graph/entities/{id}`): the website has no entity page yet.

**Adding a source** (the one line): write a view in the shape of `search_source` (16 columns, same types) that yields only
public rows, then

    SELECT aip_search_register('<doc_type>', '<adapter view>', '<dataset>', '<arm or NULL>', '<record family or NULL>');

(adds the type to the doc_type list, records the source and rebuilds `search_source_all`), and keep it current with a row
trigger `EXECUTE FUNCTION aip_search_trigger('<doc_type>', '<id column>')`. A dataset on the observatory scaffold needs
no view and no trigger (`obs_search_source` and the `obs_records` trigger already serve every scaffold dataset): only
the register line with adapter `obs_search_source` and record family `obs_records`. A type that is not registered is
never indexed.

### 9.2 Index columns added (281)

`arm`, `evidence_class` (a `ke_evidence_classes` code, `not_classified` for a record of the common layer no rule can
classify, NULL for documents outside the layer: countries, news, editions, research outputs, indicators, entities),
`record_key` (`<family>:<id>`, the graph node), `regions` (`countries.region` of every country the document concerns),
`date_start` / `date_end` (the document's date as a period: "2024" = the whole year, "2025-03" = March). Indexes on
each; the text indexes of 061 are unchanged.

### 9.3 API

`GET /v1/search` (OpenAPI 1.10.0; `docs/API.md` changelog). Earlier parameters and the grouped response are unchanged;
everything below is additive.

* `layout=groups` (default): one group per type, as the website's page shows them; `groups=` names the groups (default:
  the eight website groups; the others on request); `type=` returns one group, with `limit` and now `page`.
* `layout=list`: one ranked list across every registered type, `page` (1–500) and `page_size` (1–50), `total`, `pages`.
* Filters (both layouts, lists separated by commas): `type`/`types`, `dataset`, `arm`, `country` (ISO, EU, INT; any
  country a document concerns), `region`, `evidence_class`, `from`, `to` (YYYY, YYYY-MM or YYYY-MM-DD; a document dated
  by year or month matches when its period overlaps). Unknown types or datasets: 400.
* Facets with counts: `arm`, `dataset`, `type`, `country` (top 30, with names), `region`, `evidence_class`, `year`. Each
  facet counts with every filter except its own (so the other choices stay visible); the grouped layout keeps its earlier
  `dataset` (complete counts) and `type` (all filters) facets.
* Ranking (no weighting by type or source): exact name > every word whole > word beginnings; then (list layout) documents
  whose name holds every word; then full-text rank (titles weigh most), date, title. Near spellings only when nothing
  matches (`fuzzy: true`); approved synonyms as before (§8).
* Every result: `dataset`, `arm`, `countries`, `regions`, `evidence_class`, `record_key`, `match` and **`highlight`**
  (`title`, `snippet`: HTML-escaped text in which only `<mark>` is markup; the passage is cut around the first matching
  word of the summary, else of the body; matching follows the index: word beginnings over folded text, so "sao" marks
  "São" and "acts" never marks "Facts").
* **`related`** (list layout by default; `related=1` in the grouped layout): the hit's public neighbours in the knowledge
  graph, at most 5, ordered by kind (records, then organisations and other entities, then countries), relation and key —
  never by importance; each with relation label (draft wording, as the graph API), direction, basis (stated/confirmed),
  the website address where one exists (a record's page, a country's profile) and the graph API address; `total` of
  public neighbours and `more: true` when more than 400 edges per direction were read.
* `GET /v1/search/sources`: the registered types with dataset, arm and number of documents; the evidence class codes.

The website's search page (`site/src/components/search/GlobalSearch.jsx`) reads the grouped layout with `groups=` set to
the eight groups it has labels for — data wiring only, no wording or design change. Showing the other types, the facets
or the related records on the site needs approved labels (**[COPY]**: the labels in the API are draft).

### 9.4 Refresh

* **Incremental, on publish/unpublish**: `aip_search_refresh(type, id)` now goes through the registry, so every existing
  row trigger (061: Law & Standards, countries, news, editions, research, Incident Map, Register; 066: the scaffold
  databases; 146: Governance Implementation) refreshes the one document with its new columns; a type that is not
  registered is only removed. Entities: a trigger on `ent_entities` (name, original name, country, type, status) — a
  merge or rejection removes the entity at once.
* **Full rebuild** (`aip_search_build_new()`, used by the job `search-sync` and CLI `npm run search:sync`): every
  registered type, one statement per type; reconciliation per registered type; a second run changes nothing. It also
  brings in what triggers cannot see: entity names (entities-sync), new public graph edges (knowledge-sync) and evidence
  classes (verification dimensions). **Hand-over** (`api/src/worker.ts` belongs to WP4.1): run `search-sync` after
  `knowledge-sync` once that job is scheduled (docs/KNOWLEDGE-ENGINE.md §6); until then entity results follow the graph
  at the next daily `search-sync`.

### 9.5 Figures (copy of `pg-final-v4`, 30 Nov 2026; the original was never written)

The copy was migrated (281–283, 286–292 and the pending Phase 1 migrations), `knowledge:sync` was run (33,231 stated
edges) and then `search:sync`. PostgreSQL 16 figures are from the same data loaded into a throw-away PostgreSQL 16 server.

**Index: 16,447 documents** — Algorithm Register 9,821; graph entities 5,426; Law & Standards records 285 and
institutions 143; countries 199; Impact Assessments 192; Incident Map 183; Enforcement 75; Governance Implementation
indicators 41; Standards Implementation 40; Accountability 28; Evaluations 14; news, newsletter editions, research outputs,
AI models and research publications 0 (none published or listed in that copy). Evidence classes: official, not
independently verified 8,197; secondary reporting 2,443; AI-generated interpretation 138; research finding 1; verified 2;
none (outside the record layer: countries, indicators, entities) 5,666.

`search-sync`: PostgreSQL 16 ≈ 35 s, PGlite ≈ 62 s (full recomputation; the Register's 9,821 entries take 28 s of it, as
before WP2.3); second run 0 changes; reconciliation passed; content hashes identical on both engines. Row triggers
(static SQL with cached plans): publishing 200 Incident Map cases in one statement takes 1.5 s on PGlite (≈ 7 ms a row). Whole `/v1/search` requests in process, warm (PostgreSQL 16 /
PGlite), list layout with related records and all facets unless noted:

| Query | Total | Top results | PostgreSQL | PGlite |
|---|---|---|---|---|
| artificial intelligence act | 175 | records "Draft Act on Artificial Intelligence", "Artificial Intelligence Basic Act" | 34–42 ms | 91–155 ms |
| AI Act | 1,109 | register entries named "AI Act …" (word) | 52–57 ms | 80–124 ms |
| Kenya | 7 | country Kenya (exact), 2 cases | 29–41 ms | 55–67 ms |
| Deutschland | 1 | country Germany (exact, by translation) | 8–10 ms | 21–31 ms |
| sao paulo | 9 | 2 cases, an enforcement record | 27–38 ms | 47–60 ms |
| chatbot, country=NL | 47 | entries "Chatbot" (exact) | 26–28 ms | 55 ms |
| Algoritmic Transparancy | 1 | "Algorithmic Transparency Standard" (fuzzy) | 27–29 ms | 55–94 ms |
| facial recognition, arm=databases, region=Europe, from=2020 | 14 | Incident Map cases | 22–32 ms | 40–53 ms |
| data protection, evidence_class=official_unverified, page 3 | 175 | impact assessments | 30–36 ms | 52–58 ms |
| microsoft, types=entity | 138 | entity Microsoft (exact) | 21–25 ms | 40–45 ms |
| AI Act, grouped layout as the website asks | 1,071 | 8 groups | 39–47 ms | 66–69 ms |

### 9.6 Not done / limits

* The website shows none of the new types, facets, highlights or related records yet: labels need the owner's approval
  ([COPY]); the API labels are draft.
* Entity results have no website page (graph API address only). Entity names come from the registers' fields as written,
  so some are long phrases (e.g. a developer field that is a sentence); entity-name quality is a Knowledge Engine matter.
* A record's own aliases and the names of entities it mentions change with the nightly entity sync, as before; a rejected
  entity's name stays in the text of the records that mention it until the next `search-sync`.
* Evidence classes follow verification changes at the next `search-sync` (no trigger on `ev_verification`, which changes
  in bulk).
