# Search: one index over every public dataset

Milestone M2.12 of `docs/architecture/migration-plan.md`. Brief §15 (global search), §17 (search: exact, partial,
filters, facets, aliases, languages, relevance; never indexes confidential content). Migration
`061_search_documents.sql`; code `api/src/modules/search/sync.ts` (index job), `api/src/routes/search.ts` (`/v1/search`);
job `search-sync`. No website copy changed; the response shape of `/v1/search` is unchanged (fields only added).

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
