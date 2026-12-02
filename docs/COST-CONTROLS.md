# Cost controls (aipolicy 2.0, Phase 1)

How aipolicy keeps AI and platform spending inside the owner's limits, for the owner and for engineers.
Brief: *AIPOLICY 2.0 — Master Implementation Prompt*, Parts IV–VII and XII.E, with the owner's amendments of
30 Nov 2026 (docs/architecture/DECISIONS.md). Code: `api/src/ai/` and `api/src/admin/cost-control.ts`.
Migrations: 268, 274–280.

**AI stays switched off.** Nothing in this phase switches AI on, adds a key or contacts a provider. AI runs only after
the owner says "switch AI on" *and* a Super Administrator types those words in Settings → AI & automation.

---

## 0. In plain words (for the owner)

| Your decision | How the platform enforces it |
|---|---|
| Operational AI (daily news, monthly update, newsletter, extraction, verification, everything except the chat) at most **US$40 a month** | One ledger of US$40. Before every AI request the expected cost is *reserved*; if it does not fit, the request is refused before anything is sent. After the request the real cost is booked and the rest released. |
| Ask aipolicy chat for **paying subscribers only** | The server checks for an active, paid subscription before every question (Phase 6 commerce is built — docs/COMMERCE.md — but nothing is for sale yet: no product is published and payments are in Stripe test mode only, so in practice nobody holds one today). |
| At most **US$3 of AI per paying account a month**, paid from real revenue | A second, separate ledger: US$3 per account per month (no carry-over, no transfer, no reset by changing plans) **and** a total funded by collected subscription money (a share you set, after a reserve for fees and taxes). |
| Whole platform at most **US$70 a month** | Ledger C in the Cost Control Centre: your fixed costs (Claude subscription share, Hetzner server, mailbox, domain, e-mail service — lines prepared, amounts for you to enter) plus operational AI, against US$70. A budget change that would not fit is refused. |
| Claude is the main AI provider | Routine work goes to the cheapest Claude model (Haiku), work marked complex to Sonnet, Opus only if an administrator assigns it to a task by name. No price is guessed: every Claude price is "to be confirmed" and the model is refused until an administrator enters the current price. |
| AI stays off until you say "switch AI on" | Only a Super Administrator can unpause, by typing exactly `switch AI on`; the attempt by anyone else is refused and logged. |

Where: **Settings → Cost Control Centre** (`#/cost-control`). Super Administrators, Administrators (the brief's
Platform Administrator) and the new **Finance Administrator** can change financial settings; every change asks for a
reason and is written to the activity log.

**What the cap cannot guarantee** (§9): the provider's invoice. Set a spending limit or a prepaid balance in the
Anthropic (and, if used, OpenAI) console at or below US$40.

---

## 1. One central AI gateway

`api/src/ai/llm.ts` is the gateway and the **only** module that imports a provider SDK (`@anthropic-ai/sdk`, `openai`),
creates a provider client or uses a provider key. Every AI call in the code base — `ai.json`, `ai.raw` (Lab
benchmark), `ai.embed`, `ai.image` — goes through `createAi()`; the server, the worker, the preview and the three
command-line tools create their client with it. Callers receive the `Ai` interface only.

Order of checks before a provider is contacted (each can only refuse):

1. `AI_ENABLED` and the owner's pause (`ai/control.ts`).
2. The AI task registry row (`ai/tasks.ts`): switched off, the task's own limits, its model and complexity.
3. The model catalogue (`ai/catalogue.ts`): missing, unpriced, **unconfirmed price**, unavailable or disabled → refused.
4. Token and request limits (`ai/limits.ts`).
5. The master control's daily and monthly ceilings (operational spending only).
6. The ledger reservation (`ai/budget.ts`), with the global switches, entitlement (Ask), shares, thresholds,
   concurrency and idempotency.

After the request — success, failure or timeout — every attempt is written to `ai_runs`, and the reservation is
settled with the actual cost from the provider's usage; the unused part is released.

The frontends never call a provider: the site and the admin panel only call the aipolicy API.

**Tested by** `api/test/ai-gateway.test.ts` (static, fails the build): only `src/ai/llm.ts` imports an SDK or
creates a client; no module addresses a provider host or reads a key (only `config.ts` loads them); `fakeAi` (the test
stand-in) is not used outside tests; no source or built bundle of the site or admin (`site/src`, `site/public`,
`site/dist`, `admin/src`, `admin/dist`, `admin/demo-dist`) contains a provider SDK, host or key; neither frontend
depends on a provider package.

## 2. The operational ledger (A): US$40 a month

* **Cap** = the master control's monthly ceiling (`settings 'ai.control'.monthlyUsd`), default and maximum **40**
  (migration 274 lowered a stored 45 and logged the old value). The daily ceiling (default US$1.50) still applies.
* **Shares** (migration 279, `settings 'ai.budget'.shares`): the former separate area budgets are now shares *inside*
  the 40, each enforced by its own counter row: daily news 20, monthly cycle 14, newsletter 1, manual tasks (Lab,
  illustrations, briefings, search) 3, unallocated 2. The shares can never sum above the cap. The news budget
  (`news.budget`, was 60 a month / 3 a day → 20 / 0.70) and the newsletter budget (`newsletter.budget`, was 10 → 1 a
  month, 2 → 1 an edition) were rewritten to fit; the old values are in the activity log.
* **Reservation** (`reserve()`): ONE conditional `UPDATE … SET reserved = reserved + estimate WHERE spent + reserved +
  estimate ≤ limit AND in_flight < concurrency AND <threshold policy> RETURNING` per counter row
  (`ai_budget_counters`: ledger, month, scope `global` / `share:<name>` / `account:<id>`), inside one transaction.
  Under PostgreSQL READ COMMITTED a waiting UPDATE re-checks its WHERE clause against the row the first transaction
  committed; PGlite executes one statement at a time. Parallel requests therefore cannot overspend on either engine.
* **Estimate**: input tokens ≈ characters ÷ 3 (conservative) at the catalogue's input price, plus the output-token
  limit of the request at the output price, × (1 + allowed retries).
* **Settlement** (`settle()`): actual cost from the provider's usage; unknown → the reservation is charged; a failed
  request with no usage → released. A reservation that never reports back (crashed process) expires after the
  execution limit and is **charged in full**.
* **Thresholds** (configurable, `ai.budget.thresholds`) of the nominal cap: **50 %** inform; **70 %** warn and review
  scheduled tasks; **85 %** nonessential AI stopped; **95 %** only tasks that are essential *and* explicitly authorised
  (Cost Control Centre → Models & tasks); **100 %** hard stop. Daily-news tasks are seeded essential (not authorised).
* **Safety margin** (`ai.budget.safetyMarginUsd`, default US$2): new requests stop at cap − margin.
* **Notifications**: each threshold reached opens an admin alert (`sys_alerts`, category `budget`, key
  `budget:<ledger>:<month>:<threshold>`), shown on System health and e-mailed once by the `system-health` job to the
  Super, Platform and Finance Administrators.
* **Attribution**: every ledger entry (`ai_ledger_entries`) carries task, workflow, agent, pillar, provider, model
  and (Ask) the account; `ai_runs` rows point to their entry.

## 3. Modes, routing and no escalation

* **Modes** (migration 268, `ai_tasks.mode`): A daily news, B monthly cycle, C Ask aipolicy, manual. Only A and B
  start switched on; C, manual tasks, the Daily Briefing (`news.daily`), `intel.search` and the two unbuilt tasks start
  off (Part VII 7.5). The gateway does not yet refuse a B task outside an open monthly cycle: that needs the cycle
  flag of Phase 4.
* **Routing** (migration 280, owner 30 Nov 2026): the default provider is the first of `AI_PROVIDER_ORDER`, now
  `anthropic,openai`. For Claude: routine tasks → `claude-haiku-5-5`, tasks marked complex → `claude-sonnet-5-5`
  (`settings 'ai.routing'`); a model assigned to a task by name (`ai_tasks.model`) wins — the only way Opus is used.
  For OpenAI: the task's or the caller's model. The provider is never switched silently: without the owner's
  Anthropic key nothing is called. Embeddings and images remain OpenAI-only.
* **No automatic escalation**: after a failure only the fallback model an administrator assigned to that model in the
  catalogue (`ai_models.fallback_model`) is tried, and only if it is not more expensive; otherwise the failure is
  recorded and the request stops. The Anthropic server-side model fallback is not used. Retries are bounded
  (`maxRetries`, default 1), same model, done by the gateway inside the reservation (SDK retries are 0); a timed-out
  attempt is recorded with estimated tokens and `cost_estimated = true`. Failures are listed for review in the Cost
  Control Centre.
* **Lab benchmark** (`experiments.arm2`): a money limit per run (default US$2; a stored "none" reads as US$2),
  operational ledger, manual share.

## 4. Ask aipolicy ledger (B) and entitlements

* **Entitlement** (migration 275, `api/src/account/entitlements.ts`): `hasEntitlement(account, 'ask_aipolicy')` is true
  only for an `active` subscription inside its period whose plan includes the feature, with a `paid`, not refunded
  payment for that period, or for an active seat on a paid institutional licence that includes it (Phase 6,
  docs/COMMERCE.md §5; never in a trial, a grace period or before an institution's invoice is paid). Since Phase 6 the
  Stripe webhook and the licences write these tables; while the owner has published no product and payments are in test
  mode only, nobody is entitled in practice — correct.
* **Routes**: `POST /v1/research-assistant/answer` and `POST /v1/intel/ask` (both AI chats) answer 401 when signed out,
  403 `{error:'subscription_required'}` without entitlement, 429 over the per-account / per-address hourly limits
  (`ratelimit.ts`, limits from `ai.limits`), 503 while AI is paused or the task is off, 409 for a repeated
  `Idempotency-Key`. The gateway checks the entitlement again.
* **Per account**: US$3 a calendar month (`ai.budget.ask.perUserUsd`, never above 3), counter `account:<id>`: no
  rollover (a new month is a new row), no transfer, no negative balance, not reset by a plan change (the counter
  belongs to the account and month), parallel sessions serialised on the account's row; requests per hour/day limited.
* **Revenue-backed**: allocation = collected revenue of the month (paid, not refunded) × (1 − reserve %) × AI share %
  (`ai.budget.ask.reservePct` 25, `revenueSharePct` 30). When it is used up, Ask is refused even if the account's US$3
  remain. Since Phase 5 the allocation is also capped at **paying accounts × US$3** (`askAllocation`: the lower of the
  revenue-backed amount and that cap), so total Ask spend can exceed neither; no revenue or no paying account = 0 =
  every Ask AI request refused. Usage per month (pseudonymous per account, refusals, cost vs revenue): Cost Control
  Centre → "Ask aipolicy usage" (`GET /admin/api/cost-control/ask-usage`; docs/RESEARCH-ASSISTANT.md §9). Any AI made for an account (e.g. the search embedding behind an answer) is charged to this ledger.
* **Public non-chat endpoints kept as they are** (owner's restriction applies to the chat): `GET /v1/research-assistant/meta`,
  `POST /plan`, `POST /results` (guided keyword research, no AI), `POST /export` and `/sessions` (signed-in readers).
  `GET /v1/intel/search` stays public but is **keyword/index only**; semantic re-ranking (an embedding per query) runs
  only if an administrator switches "public semantic search" on (default off), on the operational ledger.

## 4a. Free Ask questions: one per free account, a daily overall cap (owner, 2 Dec 2026)

Every free account gets ONE Ask aipolicy question with a full AI answer (docs/RESEARCH-ASSISTANT.md §8a). Its cost is
**not** in the revenue-backed Ask ledger (that belongs to paying accounts): the gateway charges it to the **operational
ledger, share "manual"** (workflow `ask_free`, nonessential; exempt from the manual-approval rule, stopped by the
"Ask off" switch). The share and the master cap bound the money in any case; the daily cap bounds the number of answers.

**Default cap: 13 free questions a day** (`DEFAULT_FREE_DAILY_CAP`, `api/src/modules/research-assistant/free.ts`;
setting `ask.free_questions.dailyCap`, migration 374; changed only by a Super Administrator):

| Step | Figure |
|---|---|
| Operational cap | US$40 a month − safety margin US$2 = US$38, in shares: daily news 20, monthly cycle 14, newsletter 1, manual 3 |
| Budget for free questions | half of the manual share: **US$1.50 a month** ÷ 31 days = US$0.048 a day |
| One answer, input | prompt ≈2,700 characters + up to 10 records × ≈1,200 characters ≈ 15,000 characters ÷ 3 (the gateway's estimate) ≈ **5,000 tokens** |
| One answer, output | at most **2,500 tokens** (`answer.ts` maxTokens) |
| Routed model | `ask_aipolicy` is routine → `claude-haiku-5-5`, list price **US$0.10 / US$0.50** per million tokens (to be confirmed in the model catalogue before AI is switched on) |
| Per attempt | 5,000 × 0.10/10⁶ + 2,500 × 0.50/10⁶ = US$0.0005 + US$0.00125 = **US$0.00175** |
| Reserved by the gateway | × (1 + maxRetries 1) = **US$0.0035** |
| Daily cap | floor(US$1.50 ÷ 31 ÷ US$0.0035) = floor(13.8) = **13** |
| Worst case a month | 13 × 31 × US$0.0035 ≈ US$1.41 reserved; actual cost about half (one attempt, shorter answers) |

If an administrator marks the task complex (`claude-sonnet-5-5`, US$2 / US$10): US$0.035 per attempt, US$0.07 reserved,
and the same arithmetic gives **0 a day**. The admin page (Ask aipolicy usage → Free questions) recomputes this "derived"
figure from the current catalogue, routing and limits next to the setting, so a change of model or price is visible.
When the cap is reached the API answers 429 `free_daily_cap`: "Free questions are used up for today — try again
tomorrow, or subscribe." The account keeps its free question. Paying subscribers are not affected.

## 5. Model catalogue

`ai_models` (migration 276, 279, 280) is the only price source of the gateway: provider, model, input/output (and
cached) price per million tokens, price per image, context limit, maximum output, capabilities, availability, status,
fallback model, **price last checked** and **price confirmed**. Seeded from the previous `settings 'ai.prices'`.
Prices are never hard-coded from memory: the Claude models are listed without prices ("to be confirmed from the
provider's current price list"); the OpenAI list prices of August 2025 are unconfirmed; the two read from OpenAI's page
on 18 Nov 2026 are confirmed. An unconfirmed price is refused, so no budget is computed from a guess. Entering both
prices in the Cost Control Centre confirms them.

## 6. Token and request limits

`settings 'ai.limits'` (migration 277; bounds in `ai/limits.ts`): max input tokens, max output tokens, document size,
documents per request, records per batch, concurrent requests, execution time, retries, Ask requests per account per
hour and day, per address per hour, concurrent requests per account. Enforced in the gateway before any call
(`LimitExceeded`); concurrency in the reservation itself.

## 7. Platform cost ledger (C): US$70 base ceiling

`platform_costs` (migrations 277, 280): fixed monthly costs by category — Claude subscription, hosting, database,
e-mail, domain, external data services, other. **Standing lines** (period empty) apply every month until changed;
a month line replaces one for that month. Seeded lines, amounts **not entered** (owner to fill): Claude subscription
share, Hetzner server (API, worker and database — the database runs on the server, no Supabase Pro), mailbox, domain,
e-mail sending service. The total is shown as incomplete while amounts are missing.
**No double counting**: AI API spending comes only from ledger A; there is no "AI API" category; the Claude
subscription is a fixed cost, never an API charge. Ask aipolicy is revenue-funded and shown beside the ceiling.
A separate **external data API budget** (`ai.budget.platform.externalDataUsd`, default 0). A budget change is refused
when operational cap + this month's fixed costs + the external data budget would exceed the ceiling.

## 8. Cost Control Centre (admin)

`#/cost-control` (`admin/src/pages/core/CostControl.jsx`, API `api/src/admin/cost-control.ts`, area `finance`).
Ledgers A/B/C with shares and forecast (labelled *Projection, not a measurement*), provider-limit notes; costs by
workflow, agent, pillar, provider, model, task and account; recent requests with their cost; history of 12 months;
anomalies; failures to review; CSV export. Controls: switch off all operational AI, daily news, Ask aipolicy; postpone
the monthly update's AI stages; require manual approval (per-task approval windows); switch agents and tasks on/off;
budgets, shares, thresholds, margin, per-account limit, revenue share and reserve, platform ceiling, external data
budget; model prices and fallbacks; task model assignment, complexity, essential/authorised; limits; fixed costs.
None of these can switch AI on or raise a value above the owner's decisions (40 / 3 / 70: refused with 409). The
demo build shows sample data, labelled as such.

**Only a Super Administrator can switch AI on** (`PUT /admin/api/automation/ai-control` with `confirm: "switch AI on"`,
capability `ai:switch_on`); Administrators can pause. Role **Finance Administrator** (`finance_admin`, migration 278):
the Cost Control Centre and System health (read).

## 9. Provider-side limits and billing delays (brief 6.10)

Application controls cannot alone guarantee the invoice:
* providers bill in arrears and may adjust charges later; taxes and currency conversion are added on the invoice;
* requests already running finish after a stop; a timed-out request may still be billed (the gateway charges it at
  its estimate);
* SDK or network retries outside the gateway are disabled, but a provider may count a request the gateway never saw
  complete.

Therefore: (1) set a **hard spending limit or prepaid balance** in the Anthropic console (and OpenAI, if a key is ever
added) at or below the operational cap; (2) keep the safety margin; (3) compare the Cost Control Centre's month with
the provider invoice every month and enter any difference as a note; (4) do not describe the US$40 as guaranteed
unless the provider account's own limit is confirmed.

## 10. Retention

`ai_runs` (usage log) is still deleted after 13 months by the retention job. The financial record is
`ai_ledger_entries` + `ai_budget_counters` + `platform_costs`, which no job deletes (kept ≥ 10 years; confirm the
period with the accountant). Personal data there is minimal: the Ask account appears only as its random account id
(pseudonymous; unlinkable once the account is deleted); no prompt, question or answer is stored.

## 11. Acceptance tests (brief Part XII.E, and D where it concerns cost)

All in `api/test/`, run on PGlite (`npm test`) and PostgreSQL (`npm run test:pg`).

| Acceptance test | Where |
|---|---|
| Operational AI cannot exceed the cap through application-controlled requests | `cost-controls.test.ts` "parallel requests cannot overspend…", "reservations … atomic…", "the safety margin…" |
| Research Assistant expenditure is separately accounted for | `cost-controls.test.ts` "every request is reserved per account…" (nothing on the operational ledger; `ai_runs.ledger = 'ask'`); `research-assistant.test.ts` |
| The US$70 base ceiling is visible in the Admin Panel | `cost-controls.test.ts` "Super, Platform and Finance Administrators…" (`platform.ceilingUsd`), admin click-through `#/cost-control` |
| Claude subscription costs allocated to aipolicy are included | same test (category `claude_subscription` in ledger C; seeded line without amount) |
| Provider costs are reconciled | "parallel requests…" (spent = actual usage, reserved = 0), "a failed request … timed-out …" |
| Budget reservations are atomic | "reservations at the database level are atomic…" (40 parallel, exactly 10), "parallel requests…" |
| Failed requests release unused reservations | "a failed request releases its reservation…", "reservations … atomic…" (settled with 0 → released) |
| No AI provider can be called directly from the frontend | `ai-gateway.test.ts` "no frontend calls an AI provider…" |
| No agent can bypass the central gateway | `ai-gateway.test.ts` "one central AI gateway (static)" |
| Budget exhaustion stops new billable operations | "thresholds 85/95/100 %…" (hard stop), "the safety margin…" |
| Provider-side limits and billing delays are documented | this file §9; `providerNotes` in the Cost Control Centre (asserted in the admin test) |
| XII.D Free / unpaid / expired users cannot access; eligible paid users can; checked server-side | "entitlement on the server…", "the routes: … 401, 403…", `research-assistant.test.ts` |
| XII.D Every request has a cost reservation; US$3 per user; parallel requests cannot bypass; plan change does not reset | "every request is reserved per account…" |
| XII.D Revenue-backed allocation is enforced | "revenue-backed: …" |
| No automatic escalation; bounded retries | `ai.test.ts` "no automatic escalation…", "a failed request … timed-out …" |
| Global controls work, none bypasses safeguards | "global controls…", "Super, Platform and Finance Administrators…" |
| Only the Super Administrator switches AI on | "only the Super Administrator switches AI on…" |
| AI stays off; free AI paths closed | "a fresh database is paused…", "public Hub search makes no AI call by default…" |
| Claude primary, routing, unconfirmed prices refused | "the default configuration puts Claude first…" |
| One US$40 ledger: shares, data migration with old values logged; Lab money limit | "one US$40 ledger: …" |
| Financial ledger survives the ai_runs retention | "the financial ledger survives…" |
