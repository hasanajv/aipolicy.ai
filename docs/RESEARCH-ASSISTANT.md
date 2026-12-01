# Ask aipolicy — research assistant (in build)

Built 24 November 2026 (owner, finishing package item 9, `docs/architecture/DECISIONS.md`; brief §10). Migrations
`220_research_assistant.sql` and `221_ai_task_ask_aipolicy.sql` (222–224 unused). CLAUDE.md rule 4: always labelled
"in build". **Changed 30 Nov 2026 (owner):** the Ask aipolicy chat (the AI answering mode, `POST /answer`, and
`POST /v1/intel/ask`) is for **paying subscribers only**, checked on the server, with its own cost ledger (US$3 per
account a month, revenue-backed): docs/COST-CONTROLS.md §4. The guided (non-AI) research below stays public.

## 1. In plain words (for the owner)

A researcher writes what they want to study (and may choose databases, jurisdictions, a sector and years). The assistant
**maps those words to the platform's data with written keyword rules — no AI** — and shows which databases and fields
can answer it, what each cannot answer, and then counts, compares and lists the matching **published** records with
their sources, licences and a ready citation. Signed-in readers can export the result (CSV, Excel, JSON, R) and save the
session. Nothing is invented: when the data cannot answer, the page says so.

The **answer in words (AI)** is built and **off**: it runs only through the existing AI gate as the new task
`ask_aipolicy`, which is seeded switched off with no budget of its own. While AI is paused (it is) the page shows the
guided mode only. Nothing here changes the AI pause or the ceilings.

Page: **`/research-assistant/`** (website and app; same page). Linked (24 Nov 2026, database placement) by one small
line, "Ask aipolicy: research assistant (in build)", on the Intelligence Hub entrance (so also the app's AI Hub tab) and on
the AI Bias arm page (`site/src/content/arms/databases.json` `researchAssistant`); not in the header. Saved sessions are
described on the privacy page (reader accounts, "What we store."). The older `/intelligence-hub/ask/` page
("Ask Intelligence Hub", `POST /v1/intel/ask`) is unchanged.

## 2. Where it lives

| Part | Files |
|---|---|
| Module (SQL, no AI except `answer.ts`) | `api/src/modules/research-assistant/` — `rules.ts` (keyword rules), `plan.ts` (mapping), `query.ts` (catalogue, counts, records, citations), `store.ts` (page switch, usage counts, saved sessions), `export.ts` (CSV/Excel/JSON/R), `answer.ts` (AI mode, off) |
| Public API | `api/src/routes/research-assistant.ts`, mounted at `/v1/research-assistant` (`app.ts`); listed in `NOT_DESCRIBED` of `routes/openapi.ts` (in build) |
| Admin API | `api/src/admin/research-assistant.ts`, mounted at `/admin/api/automation/research-assistant` (area `automation`: administrators; covered by the `/automation` row of the route table) |
| Prompt | `api/prompts/ask-aipolicy.md` |
| Website / app | `site/src/pages/research-assistant/index.astro`, `site/src/components/research-assistant/ResearchAssistant.jsx`; `site/src/lib/account.js` (`readerToken`, one export added) |
| Wording | `site/src/content/research-assistant.json` (all new words of the page) |
| Admin page | Research → **Research Assistant** (`#/research-assistant`; until 25 Nov 2026 under Settings), with **Data it uses** (`GET /admin/api/automation/research-assistant/sources`: every database it reads, published records it can see, counted live; the search index's last refresh): `admin/src/pages/core/ResearchAssistant.jsx`, `main.jsx`, `sections.jsx`, demo `demo-backlog.js` |
| Tests | `api/test/research-assistant.test.ts` (7 tests); `api/test/ai-tasks.test.ts` (seed assertion: `ask_aipolicy` is the one task seeded off) |

## 3. Guided mode: how a question is mapped (no AI)

`POST /v1/research-assistant/plan {text, choices?}` → nothing stored.

1. **Theme rules** (`TOPIC_RULES`, 12 themes) → databases. A rule matches when one of its terms occurs as whole words in
   the folded text (lower case, accents removed). E.g. "discrimination" → *Incidents and harms* → AI Incident Map, Bias
   Registry; "court", "fine" → *Enforcement and litigation* → Enforcement Tracker.
2. **Sector rules** (`SECTOR_RULES`) → the intelligence layer's profile sectors (`modules/intelligence/sectors.ts`),
   whose open table of correspondences maps each sector to each database's own codes.
3. **Jurisdictions**: names of jurisdictions in scope (`countries`), plus a short list of common other names (UK, USA, EU,
   Holland…), longest names first.
4. **Years**: four-digit years; "since/after/from 2020" → from; "before/until" → to; two years → range; one → that year.
5. **Data dictionaries** (`<api>/dictionary.json`): fields whose label, or one of whose value labels, contains a word.
6. **Remaining words** (not stop words) → words looked for in the published records (search index); the reader can drop
   them, and the results give the count without them.

Databases: those chosen first, then those a rule suggested; with neither, every listed database. Each carries its reason
(the theme and the word). When no rule matched, `matched_nothing: true` and the page says so. Every rule is published
by `GET /meta`.

## 4. Guided mode: what is returned

- `GET /meta`: in build, `subscription: false`, the AI mode's state, the rules, sectors, jurisdictions in scope, and per
  listed database: what it can answer (list records, filter by jurisdiction, year, sector, words), **missing data**
  (published records without a jurisdiction, a year, a sector counted), limits (`aggregate_only`, `not_record_based`,
  `no_sector_field`, `no_records_published`), coverage text, limitations, method page, dictionary, licence, citation,
  provenance; and the approved method notes (published only; absence of records ≠ absence of activity; not a ranking;
  coverage change ≠ prevalence change; confirmed links only).
- `POST /results {query, page}`: per database — count; count without the words / without the sector filter where that
  applies; **comparison by jurisdiction** (every jurisdiction asked, by name, zeros shown as "no records published
  yet") and **by year** (in order, plus "without a recorded year"); the matching published records **by title** (20 per
  page): id, title, jurisdiction, year, published summary (≤ 280 characters), record page, up to three source links,
  licence of aipolicy's work and of the source content, the recommended citation with the record id and address, and
  related records from **links confirmed by a person** only (`relatedRecords`); the dictionary entries of the fields used
  (jurisdiction, year, sector). A database that cannot take a filter says so (`applicable: false` with the reason) and is
  not guessed. An unlisted database takes no part and is named in `not_available`.
- **Published only**: every count and record comes through the intelligence layer's adapters (the same public filter as
  each database's own route; listed and not planned only); words are matched in `search_documents` (published rows
  only). The Bias Registry (aggregate only) and the Governance Implementation Observatory (indicator observations) list
  no records here.
- **Never a ranking or a score**: counts of different databases are never added; lists by name, years in order, records
  by title (tested by walking every key of every answer).

Exports (`POST /export?format=csv|xlsx|json|r {query}`), signed-in readers only (bearer session, as every bulk download;
401 otherwise): one row per published record (database, id, title, jurisdiction, year, record page, three sources, two
licences, dates, citation), at most 5,000 per database; Excel with a "Read me" sheet (query, licences, method notes); R as
a zip with the CSV, a base-R `load.R` with variable labels, and README. Formula-like cells are prefixed with `'`. The
shared R format being built for the databases' downloads (migrations 215–219) can replace `export.ts`'s R writer when it
lands; the columns stay.

Saved sessions (`GET|POST /sessions`, `GET|DELETE /sessions/:id`): a signed-in reader's own only (another reader gets
404); title, the text and the choices; at most 50; deleted with the account (cascade).

## 5. AI answering mode (built, off)

Since aipolicy 2.0 Phase 1: signed-out → 401; no paid subscription with Ask aipolicy → 403 `subscription_required`;
per-account and per-address hourly limits; the cost is reserved in the Ask ledger (docs/COST-CONTROLS.md).

`POST /v1/research-assistant/answer {question, datasets?, jurisdictions?}`:
retrieval over `search_documents` (record databases that are listed; never news, Weekly, research outputs, Registry
reports or internal notes) → `ai.json({ task: 'ask_aipolicy', prompt: 'ask-aipolicy' })` → statements typed `fact`,
`allegation`, `finding` or `interpretation`, each citing a retrieved record (uncited statements and unknown citations are
removed and counted), numbers not found in the sources reported, limits, `insufficient` when the records do not answer.

It cannot run unless all of these allow it: AI configured and switched on in the environment, the owner's master control
not paused, the model priced, the daily and monthly ceilings, **and** the task row `ask_aipolicy` switched on (seeded
off, migration 221) within its own limits (all unset). `aiAvailability` reads the same controls for the page (state
`paused`, `task_off`, …) and changes nothing. Refusals answer 503 `ai_unavailable` with `guided: true`.

To switch it on later (owner says "switch AI on"): AI & automation → unpause; Settings → AI tasks → `ask_aipolicy` →
On (reason required), optionally its own budget.

## 6. Admin and privacy

Research → **Research Assistant** (administrators; owner, 25 Nov 2026: "make sure I see where the Research Assistant is and if
he is feeding itself with platform databases, too"): where it is, its status (guided mode on, AI answers off), **Data it
uses** — each database of the catalogue (`query.ts` `catalogue`) with the number of PUBLISHED records the assistant can see
(the same public rule as each database's own route), its filters and limits, and the search index behind its word search —, page shown/hidden (switch with a required reason, activity log),
the AI mode's state (read-only; changed on AI tasks / AI & automation), counts per event for the last 30 days, per
database and per day, and the number of saved sessions and reader accounts holding them — **never their content**.

`ra_usage_daily` has only `day, event, dataset, n` (tested): no question, filter value, reader, address or user agent. A
question is stored only in a session the reader saved. When the page is hidden, the public API answers 404
`not_available` except `/meta` (`visible: false`) and a reader's own list and deletion of saved sessions.

The privacy page does not yet mention saved research sessions; the page itself says what saving keeps. Adding a
sentence to the privacy page is a copy decision for the owner.

## 7. Wording added (verbatim in `site/src/content/research-assistant.json`)

Title "Research assistant", badge "In build", eyebrow "Ask aipolicy"; lede, the in-build notice ("In build. Not part of
any subscription. It works from published records only, maps your words with written keyword rules (no AI), and never
adds records or sources of its own."), step labels, theme names, limit sentences, results, export, sessions, AI and state
texts. Changelog entry: see `site/src/content/changelog.json` (24 Nov 2026).

## 8. Not done / deferred

- Links in the header, menus, Hub entrance and app tabs (regrouping engineer).
- OpenAPI description of these routes (listed in `NOT_DESCRIBED` while in build).
- Value-level filters from the dictionaries (e.g. an enforcement action type): matched fields are shown, filters stay
  jurisdiction, year, sector and words across databases.
- Bias Registry aggregate figures inside the results (its own page shows them under its thresholds).
