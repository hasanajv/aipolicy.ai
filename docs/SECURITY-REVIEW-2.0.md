# Security review of the aipolicy 2.0 surface (Phase 7, 1 December 2026)

Scope: what 2.0 added — commerce (Stripe, entitlements, licences, customer API keys, CRM), Ask aipolicy, the new admin
routes, automation, backups, the new public APIs (search, graph, records, observatories, analysis) and the site pages
that use them. Method: code reading of the routes and guards, plus tests that try the attacks
(`api/test/security-2.0.test.ts`, 8 tests, PGlite and PostgreSQL) and the existing tests named below. No Stripe and no AI
provider was contacted. The earlier platform review is docs/OPERATIONS.md §5.

## Result

No critical or high finding. One medium-impact availability bug was found and **fixed**; four low/informational items
are listed with a proposed fix.

| # | Severity | Finding | Status |
|---|---|---|---|
| S1 | Medium (availability) | `GET /v1/<observatory-scaffold database>/changes?page=<huge>` answered 500: the page number reached `OFFSET` in exponent notation (`api/src/routes/observatory.ts:76`). Seven public databases. Any visitor could produce server errors (log noise, error alerts). | **Fixed**: page clamped to an integer 1…10 000. Test: `security-2.0.test.ts` "every described GET with query parameters answers without a server error…". |
| S2 | Low | The Stripe webhook sits under the general `/v1/*` body limit of 64 KB (`api/src/app.ts:125`). A Stripe event larger than that (an invoice with many lines) would get 413 and be retried by Stripe until it gives up; that state change would never be applied. Not exploitable; a robustness issue. | Open. Fix: mount a larger limit (e.g. 512 KB) for `/v1/commerce/webhooks/stripe` before the general one, or exempt that path. |
| S3 | Low | `nodeWithNeighbours` (`api/src/modules/knowledge/graph.ts:279–320`) loads every edge of a node before slicing the page. Rate-limited (240 per 10 s per client) and the graph is small today; a very connected node could become slow later. | Open. Fix when the graph grows: page in SQL (`LIMIT/OFFSET` or keyset). |
| S4 | Info | The site's Stripe allow-list (`site/src/components/account/format.js` `safeStripeUrl`) also accepts `*.stripe.test`. `.test` is a reserved name nobody can register, so it cannot be abused; it is a leftover for local testing. | Optional: drop `test` from the pattern for production builds. |
| S5 | Info | Licence claims match the reader's e-mail domain **exactly** (no subdomains). Safe because the address is proven by the sign-in link; staff of a subdomain need the licence domain set to that subdomain. | By design; documented here. |

Spot-check outside the 2.0 scope: some admin list routes compute `OFFSET` from a page number the same way; the ones
read (`modules/review/store.ts`) clamp it. They are staff-only; not audited one by one.

## What was checked, and the evidence

### Commerce (`api/src/routes/commerce.ts`, `api/src/commerce/*`)

* **Stripe webhook signature** — verified over the raw body (`constructEventAsync`, 300 s tolerance); missing,
  wrong-secret and tampered bodies refused, nothing stored: `commerce.test.ts` "webhook needs a valid signature over the raw body".
* **Idempotency** — each event id processed once (`commerce_webhook_events`), repeated delivery answered `duplicate`;
  stale or out-of-order events cannot undo a newer state: `commerce.test.ts` "checkout of a published product…", "out-of-order events…".
* **Live keys** — `sk_live_`/`rk_live_` refused unless `STRIPE_ALLOW_LIVE=1`; live-mode events refused under the same
  rule: `commerce.test.ts` "refuses a live key unless the owner sets STRIPE_ALLOW_LIVE=1…". Keys only from the environment, never logged or stored.
* **Entitlements** — derived on the server from subscription + paid payment (no trial or grace for Ask):
  `cost-controls.test.ts` "entitlement on the server…", `commerce.test.ts` failed payment / refunds / trials.
* **IDOR on `/v1/commerce/*`** — every reader route needs a session (401, also with a forged token); cancel/resume look
  the subscription up by `id AND account_id`; key revocation by `id AND account_id`; `/me` and `/api-keys` list only the
  caller's rows; strict schemas refuse extra fields (`account_id`) and non-integers. Tests: `security-2.0.test.ts`
  "every reader commerce route answers 401…", "reader B cannot cancel, resume or see reader A's subscription, nor revoke A's API key".
* **Licence claim domain spoofing** — look-alike, suffix-appended, subdomain and missing-dot addresses all get the same
  403 as an unknown licence (no enumeration); only the exact domain is seated; per-account rate limit (10/min):
  `security-2.0.test.ts` "licence claim: only an address of exactly the licence's domain…".
* **Customer API keys** — random, shown once, SHA-256 hash at rest, scope `premium`, at most 3 active per reader, premium
  endpoints need an entitled key, per-key rate limits: `commerce-admin.test.ts` "API keys: hashed at rest…"; `openapi.test.ts`
  "route limits are counted per key…", "a wrong, revoked or expired key is refused…".
* **Stripe redirects** — success/cancel/return addresses are built on the server from `PUBLIC_SITE_URL`, never from the
  request; the site only follows `https` Stripe hosts: `security-2.0.test.ts` "the Stripe redirect allow-list…", "the checkout success and cancel addresses…".
* **CRM and the Advisory firewall** — no Registry or firewall data in the CRM; an advisory deal is won only after a
  cleared independence review; Finance and Super Administrators only: `commerce-admin.test.ts` "CRM and the Advisory firewall…", "role access…".
* **Billing data and erasure** — billing records pseudonymous, survive erasure without a person; Stripe receives a
  pseudonymous customer id only: `commerce.test.ts` "billing records survive the erasure…", "checkout … pseudonymous customer only".

### Ask aipolicy (`/v1/research-assistant/answer`, `/v1/intel/ask`)

* Both routes: 401 signed out, 403 without a paid entitlement, one hourly limit across both addresses:
  `ask-aipolicy.test.ts` "401 signed out and 403 subscription_required…", "the per-account hourly limit applies across the chat and the Hub alias".
* Prompt injection: questions aimed at the system are refused and logged without text; record texts are passed as
  evidence only; answers come from published records only, each statement cited: `ask-aipolicy.test.ts` "question length, conversation length, instructions aimed at the system…"; `research-assistant.test.ts` AI mode test.
* Data exposure: published records only; the Bias Registry is never cited even when asked for:
  `ask-aipolicy.test.ts` "the Bias Registry is never cited…". Usage is reported under pseudonyms, no question text stored.
* Cost abuse: per-account US$3 reservation, parallel requests cannot pass it, revenue headroom 0 refuses: XII.D in docs/ACCEPTANCE.md.

### Admin (new 2.0 routes)

* **Permission rows** — every admin route has a row in `ROUTE_CAPABILITIES` (deny by default), no stale row, every
  route × every role refused without the capability: `admin-routes.test.ts` (route inventory, 5 tests; passed 1 Dec 2026).
* **Finance / Super Admin areas** — `/cost-control*` area `finance` (Super, Platform, Finance Administrators);
  `/commerce*` area `commerce` (Finance and Super Administrators; prices, publishing, trials only `commerce:publish` = Super Administrator):
  `cost-controls.test.ts` roles test, `commerce-admin.test.ts` "role access…", `acceptance.test.ts` G1–G11.
* **Owner limits** — US$40 / 3 / 70 cannot be raised by any role (409), a stored higher value is read as the limit:
  `cost-controls.test.ts`, `acceptance.test.ts` E1. Only the Super Administrator switches AI on, typing "switch AI on".

### Automation

* Cost increases (more frequent schedules, the cycle schedule on) are confirmed only by a Super Administrator
  (`automation:confirm_cost_increase`, held by `super_admin` only) with the phrase "confirm cost increase"; an
  unaffordable change is refused and cannot be confirmed: `automation.test.ts` WP4.1 tests.
* Mode-B AI runs only inside a cycle's AI window: `acceptance.test.ts` C10/C11.

### Backups (`deploy/backup/*`, read only)

* No credentials in the repository: `npm run check:secrets` → "OK, nothing that looks like a credential" (2016 files);
  `deploy/backup.env.example` holds names with empty values.
* The restore refuses a non-empty target database or files folder unless `--force` (`deploy/backup/restore-from-backup.sh` lines 116–121)
  and checks checksums and every table's row count against the manifest (docs/OPERATIONS.md §9).

### Public APIs: search, graph, records, observatories, analysis

* **Only published records** — `knowledge-engine.test.ts` "the view has exactly the public records of every database…",
  "the public graph shows public nodes and edges only…"; `observatories.test.ts` "records and outputs published only";
  `global-search.test.ts` "finds every public type… drafts never"; `analysis-engine.test.ts` "published records only".
* **SQL injection** — values reach SQL as parameters; identifiers come from fixed tables. Every described GET with
  query parameters was called with SQL meta-characters, 40-digit numbers, `-1`, a 5000-character string and a JSON
  operator: no server error (after the S1 fix): `security-2.0.test.ts`.
* **Pagination and DoS limits** — search `page_size` ≤ 50 (larger → 400), graph entities ≤ 100, node neighbours ≤ 500,
  dataset records capped; rate limits per client on graph and records (240 / 10 s); request bodies ≤ 64 KB; the global
  request budget (docs/OPERATIONS.md §5.5): `security-2.0.test.ts` "page sizes are capped by the server…".

### Site

* **No secrets in bundles** — sources and built output of `site/` and `admin/` scanned for Stripe, Anthropic and OpenAI
  keys, webhook secrets, private keys and (site only) server variable names: none (`security-2.0.test.ts`); no provider
  host or SDK in any frontend (`ai-gateway.test.ts`). The admin's configuration centre names server variables (never values) by design.
* **CSP / headers for the new pages** — the site's headers are generated per build for every page (`site/scripts/security-headers.mjs` → `dist/_headers`, rule `/*`):
  hashed inline scripts, `connect-src 'self'` + the API origin, `form-action 'self'`, `frame-ancestors 'none'`. The new
  pricing/account pages call the API with `fetch` and go to Stripe by top-level navigation (`location.href`), which the
  CSP does not restrict and which `safeStripeUrl` limits to Stripe hosts; no Stripe script or frame is embedded, so
  nothing in the CSP needs changing. `netlify.toml` holds only redirects. API answers keep the deny-all CSP
  (`operations.test.ts` "API answers carry a deny-all CSP…").

## Not covered here

* A penetration test of the deployed server, TLS and Caddy configuration (`deploy/**`, another engineer's area).
* Stripe's dashboard settings (webhook endpoint secret rotation, restricted keys) — owner's account.
* Dependency audit: last run in docs/OPERATIONS.md §5.1; re-run `npm audit` before go-live.
