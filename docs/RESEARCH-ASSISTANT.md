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

## 9. Phase 5: the Ask aipolicy chat (paying subscribers only; 30 Nov 2026)

**One assistant.** `POST /v1/research-assistant/answer` is THE chat. The former Intelligence Hub "Ask"
(`POST /v1/intel/ask`) is an alias of the same handler (`askHandler`, routes/research-assistant.ts): same entitlement
check, limits, retrieval, AI task (`ask_aipolicy`) and ledger; its answers carry `alias_of`. The task `intel.ask` is not
called any more (migration 300 keeps it switched off and relabels it). The Hub's Ask page shows the same box.

**Access, on the server, for every request.** Signed out → 401 `unauthorized`; no paid, current subscription with the
feature → 403 `subscription_required` (`hasEntitlement`, account/entitlements.ts: a paid, current subscription or
a seat on a paid institutional licence, written since Phase 6 by the Stripe webhook and the licences — docs/COMMERCE.md;
while no product is published and payments are in test mode only, nobody is entitled in practice). One account per subscription seat: a subscription row belongs to one reader account,
and the ledger, the limits and the allowance are keyed by that account, so a second session or address shares them.
`GET /access` tells the page what to show (cosmetic only).

**Abuse protection** (all refusals logged in `ask_refusals`, migration 299, by reason and channel, never with text):
question 8–500 characters; at most 10 earlier questions per conversation (`history`); text that instructs the system
("ignore previous instructions", "system prompt", "call the tool", markup or SQL aimed at the system) refused as
`instruction_like`; per account 5 a minute, `ai.limits` per hour and per day; per address per hour; the admin's daily
ceiling for everyone ("Ask questions per day"). The model has no tools: retrieval runs before it, from the reader's words
only, and the records reach it as data.

**Grounding: deterministic retrieval first** (`evidence.ts`, no AI): the public search index (published rows only, record
keys and evidence classes of the Knowledge Engine), never the Bias Registry (excluded by dataset as well) and never the
retired Procurement database. Fixes from testing:
1. a year filter keeps records **without a date** (marked "undated", counted), in the chat and in the guided results;
2. "binding" / "non-binding" / "soft law" read the **legal-status field** (`intel_records.binding`) of Law & Standards
   records, never the words in their text; records whose status is not recorded are counted, not guessed;
3. **regions and groups** ("Africa", "EU member states", "Latin America", "G7", "Western Balkans" …) resolve to their
   jurisdictions (countries table regions/subregions plus written member lists, dated); "South Africa" stays a country;
4. an empty answer says **which** empty: `no_match` (records exist, none match) or `no_records_published`; the guided
   results' limits and the by-jurisdiction table make the same distinction (`published_any`).

**Two modes.** *Evidence-only* (what runs while AI is off, i.e. now): the retrieved records with key, link, date or
"undated", evidence class, plus how the question was read; nothing is composed. *AI* (built, off): the gateway composes
statements from those records only (task `ask_aipolicy`, routine model claude-haiku-5-5 unless an administrator assigns
another; no escalation; a model with an unconfirmed price is refused and logged `model_price_unconfirmed`); uncited
statements are removed; the estimate is reserved in the Ask ledger before the provider is contacted and settled or
released after (also on failure). An exhausted US$3 allowance answers 429 `allowance_exhausted` with a plain message and
the evidence-only records; an exhausted revenue-backed allocation (or no revenue: allocation 0) gives the evidence-only
answer. The allocation is the lower of the revenue-backed amount and paying accounts × US$3 (ai/budget.ts).

**Usage reporting.** Cost Control Centre → "Ask aipolicy usage" (`#/ask-usage`; `GET /admin/api/cost-control/ask-usage`,
finance area: Super, Platform and Finance Administrators; read-only): ledger, paying accounts, revenue, allocation,
cost vs revenue (contribution after Ask AI cost, cost per paying account, unused allowances), usage per account under a
pseudonym (keyed hash; never e-mail or id), accounts at their limit, requests by mode, refusals by reason. No question
text exists to show (`ask_requests` stores counts only), so staff never read anyone's questions.

### 8a. One free question per free account, and the chat layout (owner decision of 2 Dec 2026)

Amends the 30 Nov decision (paying subscribers only); docs/architecture/DECISIONS.md, last entry. CLAUDE.md rule 4 still
says "paying subscribers only": the owner approves its new wording.

**Access.** Signed out → 401 `unauthorized` with `free_question: "sign_in"`. A signed-in account without the paid
entitlement has ONE free question (`modules/research-assistant/free.ts`, migration 374 `ask_free_questions`, one row per
account, primary key = the account):
1. already used → 403 `subscription_required`, `free_question: "used"` (the paywall; logged `free_question_used`);
2. the same length, conversation, instruction and rate-limit checks as for subscribers;
3. AI cannot answer (switched off, paused, task off, limit) → 503 `answers_not_started` with `ai_state`; the free
   question is **not** used (logged `free_ai_off`). No evidence-only list is passed off as the free answer;
4. the daily overall cap (settings `ask.free_questions.dailyCap`, default 13) reached → 429 `free_daily_cap` with the
   message "Free questions are used up for today — try again tomorrow, or subscribe." (logged `free_daily_cap`);
5. the claim (one `INSERT … WHERE today's count < cap ON CONFLICT DO NOTHING`), then the AI answer through the gateway
   charged to the **operational** ledger, share "manual" (workflow `ask_free`; `forFreeQuestion` in ai/llm.ts), never to
   the revenue-backed Ask ledger. Answer delivered → the row becomes `answered` with its cost and `ask_requests.free`
   is set; the provider failed or the budget refused → the claim is withdrawn (503 `unavailable`), the reader keeps it.
Paying subscribers are not affected (no cap, no free row; evidence-only answers while AI is off, as before).
`GET /access` adds `free: { per_account, used, cap_reached, available }` and `history_key` (a pseudonym of the account).

**The cap arithmetic** is in docs/COST-CONTROLS.md §3a (13 a day from half of the US$3 "manual" share at the Haiku list
price). Admin: Cost Control Centre → Ask aipolicy usage shows free questions today against the cap, this month, by day,
cost, refusals, and the derived figure from the current catalogue; only a Super Administrator changes the cap
(`PUT /admin/api/cost-control/ask-usage/free {dailyCap, reason}`, written to the activity log).

**The chat** (`site/src/components/ask/AskChat.jsx`, `site/src/styles/ask-chat.css`, page `/ask/`): conversations on
the left (a drawer below 860 px), the chat in the middle (the reader's questions on the right, answers on the left with
the aipolicy avatar, statements with numbered source chips linking to the records, Copy and Sources actions), the
composer pinned at the bottom (auto-growing, Enter sends, Shift+Enter a new line), "Try asking" starter cards on an empty
chat, a typing indicator while the API answers (the API does not stream). Cards stand in for an answer: "Sign in to ask
your free question" (e-mail link back to `/ask/?ask=<question>`), the paywall (plan and price from
`GET /v1/commerce/products`, Subscribe → `/pricing/`, the guided research page), the daily cap, and "Answers start when
the service opens" (only while AI is off). **History is not stored on the server** (no question text is stored anywhere):
conversations are kept in the browser's localStorage under `aipolicy_ask_chats:<history_key>` (at most 25), so another
account on the same browser does not see them; signed out, nothing is kept. Wording DRAFT: `content/ask-chat.json`.
The former `AskBox.jsx` is removed.

**Site placement** (wording DRAFT: docs/WORDING-PACK-ASK.md; superseded for the chat by §8a). `AskBox.jsx` with `arm="research"` on `/research/` is the
chat; on `/databases/`, `/observatories/`, `/analysis/` and the Hub's Ask page the same box sends the question to
`/research/?ask=…#ask`. Non-subscribers see the box, examples, "Subscribe to ask" (→ `/pricing/`, built in Phase 6
and reachable; it lists only published plans — "Subscriptions are not open yet" until the owner publishes one — and
stays unlisted/noindex until `five-arms.json` `pricing.listed` is true) and a link to the free guided page. "In build" stays.

**What the app must render (hand-off to the app engineer).** The app is the same site built with `PUBLIC_APP=1`; its
Research tab opens `/research/`, which already contains `<AskBox client:load arm="research" />` directly under the hero
(anchor `#ask`). The app shell must: keep `/research/` (and `/research/?ask=…`) as the Research tab's page, not replace
it with an app-only page; keep `/research-assistant/` reachable (the guided page linked from the box); not strip
`site/src/styles/arms.css`; leave the reader session in localStorage `aipolicy_reader_session` (the box sends it as
`Authorization: Bearer`). Nothing else is app-specific: access is checked by the API.
