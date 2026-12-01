# aipolicy 2.0 — acceptance matrix (brief Part XII A–G)

Phase 7, 1 December 2026. Every criterion of Part XII is mapped to the test that proves it, or to the reason it cannot be
proven in a test. The owner's amendments of 30 Nov 2026 apply: the operational AI cap is **US$40** (the brief says 50),
Ask aipolicy is for paying subscribers only (US$3 per account a month, revenue-backed), the base ceiling is US$70.

All tests are in `api/test/`. They use the fake AI (`fakeAi`) or the real gateway (`createAi`) talking to a local
stand-in for the provider's HTTP API: no provider and no Stripe account is contacted, no key is used, AI is unpaused
only inside throw-away test databases. New in Phase 7:

* `api/test/acceptance.test.ts` — 14 tests (criteria not proven on their own by earlier files);
* `api/test/security-2.0.test.ts` — 8 tests (docs/SECURITY-REVIEW-2.0.md).

Run on 1 Dec 2026: PGlite `npx vitest run test/acceptance.test.ts test/security-2.0.test.ts` → 22 passed;
PostgreSQL `npm run test:pg -- test/acceptance.test.ts test/security-2.0.test.ts` → 22 passed. Regression check of the
one code change (below): `enforcement.test.ts`, `admin-routes.test.ts` → passed. `tsc --noEmit --noUnusedLocals`,
`typecheck:tests`, `check:boundaries`, `check:secrets` → clean. (The full suite was not run here; another engineer was
running tests at the same time.)

Legend: **T** proven by an existing test · **N** proven by a new Phase 7 test · **P** partly provable (what is left
and why) · **D** cannot be proven by a test; documented.

Abbreviations: `acc` = acceptance.test.ts, `sec` = security-2.0.test.ts, `cc` = cost-controls.test.ts,
`ask` = ask-aipolicy.test.ts, `auto` = automation.test.ts, `nd` = news-daily.test.ts.

## A. Existing platform

| # | Criterion | Status | Proof |
|---|---|---|---|
| A1 | Existing databases remain accessible | N | `acc` "A1/A4: every database listed before 2.0 is still listed and answers…"; `datasets.test.ts` "lists the four existing datasets…" |
| A2 | Existing records are preserved | N | `acc` "A2: the 2.0 migrations (274 on) remove no table and no row…" (a database built with migrations 001–273, with fixture records, a staff account, a reader account and a session; then 274–309 run on it; every table keeps every row except the derived search index); `acc` "A2 (static): no 2.0 migration contains a destructive statement…" |
| A3 | Existing user accounts remain functional | N | `acc` "A3: an existing reader account still signs in and an existing staff account still reaches the admin…"; `account.test.ts` (sign-in, sessions); `admin-routes.test.ts` "signed in: a role without the route's capability gets 403…" |
| A4 | Existing APIs continue working | T+N | `openapi.test.ts` "every described GET without parameters answers (no 404 or 5xx) on an empty database"; `acc` A1/A4 (a frozen list of 48 pre-2.0 public paths must stay described and answer) |
| A5 | No duplicate databases are introduced | N | `acc` "A5: no duplicate database…" (unique names, API addresses, listed page addresses; each database once in the cycle and schedules; each record once in the Knowledge Engine); `knowledge-engine.test.ts` "proposes pairs across databases…" |
| A6 | No existing functionality is unintentionally removed | P | Proven for the API (`openapi.test.ts` "describes every public route, and only routes that exist"; `acc` A1/A4 frozen list) and the admin (`admin-routes.test.ts` inventory). Old site URLs: checked at build time by `site/scripts/seo-redirects.mjs` + `seo-check.mjs` (fails the build on a missing target), not by a unit test. "Unintentionally removed" for the whole user interface needs the owner's click-through (admin `api/scripts/admin-click-through.mts`, site menus before go-live). |

## B. Daily news

| # | Criterion | Status | Proof |
|---|---|---|---|
| B1 | Runs on its configured daily schedule | T+N | `nd` "one window a day: waits for the configured time, runs once…"; `acc` "B1/B6: one window a day, a run record per day kept as history…" |
| B2 | Targets five articles per day | T | `nd` "at most five a day, counting what was already selected today…" (settings cannot lift the five; admin refuses `maxArticles: 6` in "the Daily Briefing stays off…") |
| B3 | No fabrication when fewer than five verified stories exist | T+N | `nd` "AI switched off: zero articles…"; `acc` "B3/B4: with fewer than five verified stories, fewer articles and the shortfall recorded…" (2 of 5, `not_enough_verified`; no story without a collected item) |
| B4 | Articles contain source references | N | `acc` B3/B4 (every article's attributions are addresses of the collected items of its story) |
| B5 | Duplicate stories are detected | T | `nd` "no duplicate story across days: repeats of published AND rejected stories are set aside before any AI call" |
| B6 | Publication history is maintained | N | `acc` B1/B6 (one `news_daily_runs` row per day, both days kept); `nd` admin page lists the runs |
| B7 | News costs are attributed to the operational budget | T | `nd` "budget exhaustion through the real gateway…" (counter `share:dailyNews` of ledger `operational`; ledger entries `workflow = 'daily_news'`; run cost = ledger) |
| B8 | Generation stops when its budget is exhausted | T | same test (fewer articles, `budget` in the shortfall, spent ≤ share, nothing left reserved) |

## C. Monthly update

| # | Criterion | Status | Proof |
|---|---|---|---|
| C1 | One coordinated update | T | `auto` "stages 1–10 in order; AI calls only while the window is open…"; one running cycle at a time (`startCycle`, unique index) |
| C2 | All seven pillars included | N | `acc` "C2: the one coordinated cycle covers all seven pillars" — 1 databases and 2 observatories (collectors in stages 2–5), 3 Knowledge Engine + search, 4 analysis, 6 the Monthly draft, 7 report + cost shutdown. Pillar 5 (Research: Ask aipolicy, guided research) has no store of its own: it reads the published records, graph and search index the cycle refreshes. |
| C3 | Relevant databases are updated | T | `monthly-update.test.ts` "runs every step of the eleven datasets offline with fixtures…"; `auto` full cycle (`observatory-datasets-collect`) |
| C4 | Duplicate records are prevented | T | `dedup.test.ts` "proposes explained pairs… a second run changes nothing; nothing is merged"; `knowledge-engine.test.ts` cross-database pairs; `monthly-update.test.ts` "nothing is done twice" |
| C5 | Source provenance is preserved | T | `knowledge-engine.test.ts` "stated edges carry provenance…"; `observatories.test.ts` "parses the published metadata exactly…"; `acc` A2 (no row lost) |
| C6 | Knowledge graph relationships are refreshed | T | `auto` full cycle (stage `knowledge-sync` succeeded, before search and analysis); `knowledge-engine.test.ts` "come and go with what the records say" |
| C7 | Affected analytical outputs are recalculated | T | `analysis-engine.test.ts` "reproducible: the second refresh recomputes nothing; a change recomputes only the outputs that read it…"; `auto` full cycle (stage `analysis`) |
| C8 | The monthly newsletter is generated | T | `newsletter-draft-publish.test.ts` "drafts only after the owner decided…", "never sends by itself…"; `auto` full cycle (nothing sent) |
| C9 | An update report is produced | T | `auto` full cycle (`c.report`: costs per stage, sources, approvals, open reservations 0); `monthly-update.test.ts` (report per dataset) |
| C10 | AI workflows stop after completion | T+N | `auto` "a mode-B task is refused outside a cycle…; after the shutdown it is refused again and nothing stays reserved"; `acc` C10/C11 |
| C11 | No continuous AI processing between cycles | N | `acc` "C10/C11: between cycles, EVERY mode-B AI task is refused by the gateway before any provider call…" (all mode-B tasks switched on for the test: 0 provider calls; mode A is daily news only; mode C is Ask aipolicy, a paying reader's request) |

## D. Research Assistant (Ask aipolicy)

| # | Criterion | Status | Proof |
|---|---|---|---|
| D1–D3 | Free, unpaid and expired users cannot access it | T | `cc` "entitlement on the server: free, unpaid, expired, cancelled and refunded accounts have none…"; `ask` "401 signed out and 403 subscription_required without entitlement, on the chat and on the Hub alias…"; `commerce.test.ts` "failed payment: … Ask never in grace", "trials: … non-Ask features only" |
| D4 | Eligible paid users can access it | T | `ask` "a paying subscriber gets the evidence-only answer…"; `cc` entitlement test |
| D5 | Every request checked server-side | T | `cc` "the routes: /v1/research-assistant/answer and /v1/intel/ask need a paying subscriber (401, 403)…" |
| D6 | Every request has a cost reservation | T | `cc` "every request is reserved per account…" |
| D7 | Monthly provider cost per user ≤ US$3 | T | same; `ask` "concurrent requests of one account never overspend its US$3…" |
| D8 | Parallel requests cannot bypass the limit | T | same two tests |
| D9 | Changing plans cannot reset the allowance | T | `cc` "every request is reserved per account: … changing plans resets nothing…"; `commerce.test.ts` "expiry, cancel…, plan change" |
| D10 | Costs separately reported | T | `ask` "usage report (Cost Control Centre)…"; `cc` (ledger `ask`, nothing on the operational ledger) |
| D11 | Revenue-backed allocation enforced | T | `cc` "revenue-backed: …"; `ask` "revenue headroom 0 refuses…"; `commerce.test.ts` "the Ask aipolicy allocation follows real collected revenue…" |

## E. Financial controls

| # | Criterion | Status | Proof |
|---|---|---|---|
| E1 | Operational AI ≤ US$40 a month (owner; brief: 50) | T+N | `cc` "parallel requests cannot overspend…", "reservations … atomic…", "the safety margin…"; `acc` "E1: the operational cap is US$40 even if a stored value says more…" (a stored 50 is read as 40; the admin refuses 50 on both settings) |
| E2 | Research Assistant expenditure separately accounted | T | `cc` "every request is reserved per account…"; `ask` usage report |
| E3 | US$70 ceiling visible in the Admin Panel | T+N | `cc` "Super, Platform and Finance Administrators…" (`platform.ceilingUsd` 70); `acc` E1 |
| E4 | Claude subscription costs included | T | `cc` same test (category `claude_subscription` in ledger C counts against 70). The amount itself is **not entered** (owner to fill in the Cost Control Centre). |
| E5 | Provider costs reconciled | P | Inside the application: `cc` "parallel requests…" (spent = actual usage, reserved = 0), "a failed request … a timed-out one is charged at its estimate…". Against the provider's **invoice**: cannot be tested (no provider account is contacted); monthly manual comparison, docs/COST-CONTROLS.md §9 step 3. |
| E6 | Budget reservations are atomic | T | `cc` "reservations at the database level are atomic: 40 parallel reservations of US$1 against a US$10 cap → exactly 10" (PGlite and PostgreSQL) |
| E7 | Failed requests release reservations | T | `cc` "a failed request releases its reservation…"; `ask` "the reservation is released when the provider fails…" |
| E8 | No provider called from the frontend | T | `ai-gateway.test.ts` "no provider SDK, provider host or provider key name in any frontend file", "the frontends depend on no provider SDK"; `sec` frontend secret scan |
| E9 | No agent bypasses the central gateway | T | `ai-gateway.test.ts` "one central AI gateway (static)" (4 tests); `ask` "only api/src/ai/llm.ts imports a provider SDK…" |
| E10 | Exhaustion stops new billable operations | T | `cc` "thresholds 85/95/100 %…", "the safety margin…"; `nd` budget exhaustion |
| E11 | Provider-side limits and billing delays documented | D | docs/COST-CONTROLS.md §9 (bill in arrears, late adjustments, running requests finish, set a hard limit/prepaid balance in the provider console at or below US$40); shown in the Cost Control Centre (`providerNotes`, asserted in `cc`). The provider console limit itself is the owner's action and cannot be verified from here. |

## F. Future scalability

| # | Criterion | Status | Proof |
|---|---|---|---|
| F1 | Monthly scheduling works by default | T+N | `auto` "increase → awaiting confirmation…" (every target monthly); `acc` "F1–F4…"; `auto` full cycle |
| F2 | Biweekly can be configured | T+N | `auto` "a change whose estimate does not fit…" (knowledge engine biweekly accepted); `acc` F1–F4 (a database set to biweekly, confirmed) |
| F3 | Weekly can be configured | T | `auto` "increase → awaiting confirmation…" (enforcement weekly, confirmed by the Super Administrator) |
| F4 | Manual scheduling works | N | `acc` F1–F4 (set to manual: applied at once, leaves the cycle, still run on request; a cycle can be started by hand) |
| F5 | Frequency changes require cost estimation | T | `auto` "increase → awaiting confirmation…" (estimate before the change; nothing changes before the confirmation) |
| F6 | Unaffordable changes are blocked | T | `auto` "a change whose estimate does not fit the budget is refused and recorded; it cannot be confirmed" |
| F7 | New agents without new provider accounts | N | `acc` "F7: a new agent is a registry row using the ONE gateway and provider account…" (a new `ai_tasks` row, same provider configuration, attributed to its own agent in the ledger and the cost view) |

## G. Admin Panel

`acc` "G1–G11: every monitoring and management item answers in the admin API for the roles that own it, and is refused
to the others" covers all eleven; the existing tests below prove the behaviour behind each page.

| # | Criterion | Admin API | Status | Also |
|---|---|---|---|---|
| G1 | Daily news monitored | `GET /news/daily-runs` | N | `nd` "the Daily Briefing stays off; the admin page lists the runs…" |
| G2 | Monthly update monitored | `GET /automation/cycle`, `GET /monthly-update` | N | `auto`, `monthly-update.test.ts` |
| G3 | Monthly newsletter managed | `GET /newsletter/editions` | N | `newsletter-draft-publish.test.ts` "read, edit, publish…" |
| G4 | Agents activated and deactivated | `GET /agents`, `PUT /agents/:task` | N | `agents-approvals.test.ts` (switch on refused while AI is off; switch off by Administrators) |
| G5 | Schedules changed | `GET/POST /automation/schedules…` | N | `auto` WP4.1 tests |
| G6 | Costs by user, agent, model and module | `GET /cost-control` (`operational.byAgent/byModel/byWorkflow/byPillar/byTask`, `ask.users`) | N | `cc` "a model outside the catalogue … costs are attributed to workflow, agent, pillar, provider and model" |
| G7 | Subscription revenue | `GET /commerce/revenue` | N | `commerce-admin.test.ts` "revenue separates actual, invoiced, contracted and projected…" |
| G8 | Research Assistant usage | `GET /cost-control/ask-usage` | N | `ask` usage report |
| G9 | Failed tasks reviewed | `GET /jobs/dead-letter`, `GET /cost-control` `failures`, `POST /cost-control/failures/:id/review` | N | `automation-centre.test.ts` "dead letter: retry failed, retry one, discard with a note…" |
| G10 | Update approvals managed | `GET /update-approvals`, `POST /update-approvals/batch` | N | `agents-approvals.test.ts` Update Approval Centre (2 tests) |
| G11 | Global financial controls work | `PUT /cost-control/controls` | N | `cc` "global controls: all operational AI off, daily news off, monthly update postponed, manual approval…" |

## Summary

| Group | Criteria | Proven by existing tests | Proven or strengthened by new tests | Partly / not provable here |
|---|---|---|---|---|
| A | 6 | 1 (A4) | 4 new (A1, A2, A3, A5) + A4 strengthened | 1 partly (A6: UI click-through) |
| B | 8 | 5 | 3 new (B3 strengthened, B4, B6) + B1 | 0 |
| C | 11 | 9 | 2 new (C2, C11) + C10 strengthened | 0 |
| D | 11 | 11 | 0 | 0 |
| E | 11 | 9 | E1, E3 strengthened | E5 partly (provider invoice), E11 documentation only |
| F | 7 | 5 | 2 new (F4, F7) + F1, F2 strengthened | 0 |
| G | 11 | 11 (behaviour) | 11 (one test over every admin item and role) | 0 |

## Findings and fixes

* **Fixed** — `api/src/routes/observatory.ts:76` (the `/changes` route of every observatory-scaffold database:
  enforcement, impact assessments, evaluations, standards, accountability, AI models, research publications): a huge
  `?page=` (e.g. 30 digits) reached `OFFSET` in exponent notation and answered **500**. The page is now an integer
  clamped to 1…10 000. Found by `sec` "every described GET with query parameters…".
* **Open (owner)** — E4: the Claude subscription line exists but has no amount; E11: the hard spending limit in the
  Anthropic console has to be set by the owner (COST-CONTROLS §9).
* **Open (documentation)** — A6: the visible site and admin (menus, old URLs) are checked by the build and the owner's
  click-through, not by a unit test.
* Security findings: docs/SECURITY-REVIEW-2.0.md.
