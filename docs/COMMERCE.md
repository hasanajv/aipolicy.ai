# Commerce — plans, payments, entitlements, licences, CRM and revenue (aipolicy 2.0 Phase 6)

Status: **built, payments in Stripe TEST mode only, nothing for sale.** Built 1 December 2026 (brief Pillar 7, Phase 6;
audit WP6.1–WP6.3). Public wording is a DRAFT for the owner (`docs/WORDING-PACK-COMMERCE.md`). The site's pricing and
account pages are built (1 Dec 2026, §15); /pricing/ stays unlisted until the owner lists it.

## 0. In plain words (for the owner)

- There is now a **product catalogue** in the admin panel (Commerce → Catalogue): individual monthly and annual plans, an
  institutional licence, a data licence and API access. **None has a price** and none is for sale. You set each price
  and publish each product yourself; until then nothing can be bought. Names and contents are drafts for you.
- **Payments go through Stripe**, in **test mode** only (no real money). With no Stripe key on the server, the payment
  buttons answer "payments not set up" and everything else works. A live Stripe key is refused unless you set
  `STRIPE_ALLOW_LIVE=1` yourself. aipolicy never sees or stores card details.
- **Who gets what** is decided on the server from paid subscriptions and paid licences only. Expired, unpaid, refunded or
  suspended means no access at once. **Ask aipolicy stays paid-only** and is never given in a trial, in a grace period
  or before an institution's invoice is paid.
- The **Ask aipolicy budget** (US$3 per paying account, revenue-backed) now reads the real collected money and the real
  number of paying accounts.
- **Institutions** get licences with seats, a domain, a term and licence terms per database; their invoices are recorded
  by hand (contracted → invoiced → paid).
- A small **CRM** (customers, contacts, notes, deals) and a **revenue page** that never mixes actual, invoiced,
  contracted and projected revenue.
- Only **Finance Administrators and you (Super Administrator)** can open Commerce. Prices, publishing, trials, the grace
  period, premium API endpoints and access-before-payment are **your** decisions only.

## 1. Where it lives

| Part | Files |
|---|---|
| Migrations | `api/migrations/301_commerce_products.sql` … `306_commerce_revenue.sql` |
| Entitlements | `api/src/account/entitlements.ts` (hasEntitlement, entitledAccounts, collectedRevenue, organisationHasEntitlement) |
| Core | `api/src/commerce/catalogue.ts`, `lifecycle.ts`, `stripe.ts`, `licences.ts`, `revenue.ts`, `api-access.ts` |
| Public API | `api/src/routes/commerce.ts` (mounted at `/v1/commerce`), premium gate in `api/src/app.ts` |
| Admin API | `api/src/admin/commerce.ts` (mounted at `/admin/api/commerce`), area `commerce` + `commerce:publish` in `permissions.ts` |
| Admin UI | `admin/src/pages/commerce/**`, menu group "Commerce" (`sections.jsx`), route `#/commerce…` (`main.jsx`), demo `admin/src/demo-commerce.js` |
| Tests | `api/test/commerce.test.ts`, `api/test/commerce-admin.test.ts`, helpers `api/test/commerce-helpers.ts` |

The Ask ledger (`api/src/ai/budget.ts askAllocation`) is unchanged in code: it already reads `collectedRevenue` and
`entitledAccounts`; those now read real state. Its contract stays `min(revenue-backed, paying × US$3)`.

## 2. Product catalogue (migration 301)

A product has a key, name, kind (`plan`, `addon`, `data_licence`, `api_access`, `service`), audience, billing (`month`,
`year`, `one_time`, `invoice`), the **entitlements** it grants, usage allowances (numbers, owner decisions, e.g.
`{"seats": 10, "access_days": 365}`), a price in US$ (NULL = **not set**), an optional Stripe test price id, trial days
and a status (`draft` → `published` → `retired`).

Entitlements (features): `ask_aipolicy`, `premium_databases`, `advanced_analytics`, `premium_downloads`,
`premium_reports`, `api_access`, `institutional_admin`. Intelligence Hub real-time alerts are **not** a feature and must
not be sold (CLAUDE.md rule 4).

Rules: a product is created as a draft without a price; only the Super Administrator (`commerce:publish`) sets a price,
publishes, retires or authorises a trial; the database refuses a published product without a price
(`commerce_products_published_has_price`). A product can be **sold by checkout** only when it is published, has a price,
is not billed by invoice and has a Stripe test price linked (and, for one-time products with entitlements, an
`access_days` allowance). Entitlements and billing of a published product change only by the owner. Products are never
deleted; every change is in `commerce_product_events`.

Seeded drafts (no price, not published): Individual (monthly), Individual (annual), Institutional licence, Data licence
(institutional), API access (monthly).

## 3. Owner settings (`commerce_settings`, with history)

| Setting | Default | Meaning |
|---|---|---|
| `trials_enabled` | **false** | Trials exist only when this is on AND the product has authorised trial days. Trials never include Ask aipolicy. |
| `grace_days` | **0** | After a failed payment the plan's features (never Ask) stay on for this many days. |
| `premium_endpoints` | **none** | Public API path prefixes that need a paid API key (§9). |

Changed only by the Super Administrator, with a reason; every change in `commerce_settings_history` and the activity log.

## 4. Subscription lifecycle (migration 302; `commerce/lifecycle.ts`)

One state machine: `incomplete`, `trialing`, `active`, `past_due`, `suspended`, `cancelled`, `expired`, `refunded`.
Events: activate, start_trial, renew, payment_failed, cancel, expire, refund (full refunds only; a partial refund
changes no state), suspend, reactivate (back to the status before the suspension), and plan changes (upgrade/downgrade:
the features follow the new product at once). A forbidden move is refused (admin) or logged as not applied (webhook): a
payment never lifts an administrator's suspension and never revives a refunded subscription. Cancel at period end is a
flag; the **expiry sweep** (`POST /admin/api/commerce/sweep`, and after every applied webhook) closes subscriptions whose
period has ended (cancelled when set to cancel, expired when not renewed within two days) and expires licences past
their end date. Access never depends on the sweep: it stops at the end of the paid period.

Every transition is in `subscription_events` (append-only: source, actor, Stripe event id, reason).

**Billing records outlive the reader account.** Migration 302 changes the account link of `account_subscriptions` and
`subscription_payments` from ON DELETE CASCADE to SET NULL; records stay under the pseudonymous billing customer
(`commerce_billing_customers.id`). (Audit finding "Retention of billing records after account deletion".)

## 5. Entitlements (`account/entitlements.ts`)

An account holds a feature when:
1. **Subscription**: status `active`, inside its current period, with a `paid`, not refunded payment covering now; or,
   for non-Ask features only, `past_due` within `grace_until` after an earlier paid payment, or `trialing` until
   `trial_end`.
2. **Licence seat**: an active seat on a licence that is `active`, inside its term (end date inclusive), includes the
   feature, and has a **paid** invoice — or, for non-Ask features only, the owner allowed access before payment.

`entitledAccounts('ask_aipolicy')` counts the same set; `collectedRevenue(period)` = Stripe payments paid that month (net
of partial refunds), plus institutional invoices paid that month, minus refunds made that month on earlier receipts and
all invoice refunds of the month; never below 0; US$ only. It never counts projected revenue, unpaid invoices, failed
payments, cancelled or expected subscriptions (brief 6.4).

## 6. Payments: Stripe, TEST MODE (`commerce/stripe.ts`)

- Environment only: `STRIPE_SECRET_KEY` (`sk_test_…` or a restricted `rk_test_…`), `STRIPE_WEBHOOK_SECRET` (`whsec_…`).
  Never in the database, the panel or a log. Without them: checkout, portal, cancellation through Stripe and the webhook
  answer **503 `payments_not_set_up`**.
- **Live keys refused** (`sk_live_`/`rk_live_`) unless the owner sets `STRIPE_ALLOW_LIVE=1`; live-mode webhook events are
  refused under the same rule.
- Checkout: Stripe-hosted Checkout, mode `subscription` (monthly/annual) or `payment` (one-time). aipolicy sends only a
  pseudonymous billing-customer id (`client_reference_id` and metadata `aip_customer`, `aip_product`) — never an e-mail
  address or a name. Stripe collects the payment details. Success → `<site>/account/?checkout=success`; cancel →
  `<site>/pricing/?checkout=cancelled`.
- Customer portal: Stripe-hosted (card, invoices, receipts, plan changes, cancellation), return to `<site>/account/`.
- **Webhook** `POST /v1/commerce/webhooks/stripe`: raw body verified against `Stripe-Signature` (5-minute tolerance).
  Handled: `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.created`,
  `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`. Others: recorded as ignored.
  - **Idempotent by event id** (`commerce_webhook_events`; only id, type, object id, outcome, attempts — never the
    payload). A processed event is answered `duplicate`.
  - **Out of order**: subscription updates older than the newest applied one are ignored (`provider_event_at`); a period
    only moves forward; a payment row is keyed by the Stripe invoice id (a failed attempt later paid becomes paid; a paid
    one never goes back). An event about an object we do not know yet is created from our own metadata, or **deferred
    with HTTP 409** so Stripe retries it; nothing is written for a deferred event.
  - Each event is applied in one database transaction; an error rolls it back and answers 500 (Stripe retries).
- Request body limit of the public API (64 KB) also applies to the webhook.
- Reconciliation (admin): payments whose amount differs from the catalogue price (discount, tax, proration), active
  subscriptions without a paid period, deferred/failed webhook events, active licences without a paid invoice.
- Tests sign payloads locally (`stripe.webhooks.generateTestHeaderString`) and use a fake provider: **no network call to
  Stripe in any test**. The official `stripe` npm SDK (23.2.0) is in `api/package.json`.

**Owner set-up (test mode)**: in a Stripe test account, create one Price per product (US$, the same amount as in the
catalogue), paste each `price_…` id into the product (Commerce → Catalogue), add a webhook endpoint
`https://api.aipolicy.ai/v1/commerce/webhooks/stripe` with the seven events above, put the test secret key and the
webhook signing secret into the server environment, and enable the customer portal in the Stripe dashboard.

## 7. Licences and institutional invoices (migrations 304, 305)

Licence: customer, product (its entitlements are copied), seats, optional e-mail domain with self-service seat claim,
term, contract value (contracted), signed date, and **terms**: use (personal research, academic, commercial,
institutional), redistribution (none, internal, with attribution), geography (worldwide or ISO codes), update frequency,
datasets with scope. Terms never exceed the dataset licences (065, 230): attribution always required (CC BY 4.0);
third-party content keeps its own terms (stated on every licence); a dataset whose licence is not decided cannot be
licensed; **the Bias Registry (and any aggregate-only dataset) only as its published aggregate tables** — also a database
CHECK. Status: draft → active ↔ suspended → cancelled/expired. Seats: by e-mail of an existing reader account (admin) or
claimed by a reader of the licence's domain (`auto_join`). Running licences keep their terms; seats, end date and
contract value may change.

Invoice (manual): draft → issued (number `AIP-YYYY-NNNN`, issue and due date; amount, customer and number fixed — also a
database trigger) → paid (day and amount received; not in the future) or void / written off (with a reason). Refunds of
paid invoices are recorded with a reason. Never deleted; all steps in `commerce_invoice_events`.

## 8. CRM and the Advisory firewall (migration 303)

Customers (organisations or individuals; segment, country, domain), contacts (name, role, optional work e-mail —
erasable on request: the fields are blanked, the row stays), notes (append-only), deals (service: institutional
subscription, enterprise, data licence, API access, training, research service, advisory, sponsorship, report; stages
lead → qualified → proposal → negotiation → won/lost, with append-only stage history).

Firewall (CLAUDE.md rule 8): the CRM has no link to Bias Registry cases, unpublished research or the firewall register,
and never reads them. An **advisory** deal may link its Advisory engagement; the CRM shows only the engagement's stage and
"independence review cleared / pending / not cleared" (never the reason or the register's names), and the deal **cannot
be won** before the review is cleared. Advisors (and every role other than Finance and Super Administrators) have no
access to Commerce.

## 9. API access for paying customers (`commerce/api-access.ts`; migration 304)

Builds on the M8.4 keys (hashed at rest with SHA-256, shown once, per-key rate limits, revoked never deleted). New:
`scopes` (`premium`), and an owner — a reader account (self-service, up to 3 active keys, while the account holds
`api_access`) or a CRM organisation (issued by Finance; works while one of its licences with `api_access` is paid).

Premium gate (after the key check on `/v1/*`): a request to a premium path needs a key with the `premium` scope whose
owner holds `api_access` now — 401 `api_key_required` without a key, 402 `api_plan_required` without an active plan. A
lapsed, refunded or suspended plan closes the premium endpoints at once without revoking the key.

**Premium endpoints — owner decision, default NONE of the existing ones.** Built-in premium: only the new
`GET /v1/commerce/api/plan`. The owner may list path prefixes (`premium_endpoints`, e.g. `/v1/analysis`); account,
commerce, health, form and report routes cannot be listed. The website does not send API keys, so gating a path would
close it on the website too — list a path only when that is intended.

## 10. Refunds

Stripe refunds arrive by `charge.refunded` (each refund once, by its Stripe id). Partial: the payment stays paid, net
amount counts, access stays. Full: the payment becomes refunded, the subscription `refunded`, access ends at once.
Invoice refunds are recorded by hand. Refunds reduce collected revenue in the month they are made.

## 11. Revenue analytics (`commerce/revenue.ts`; migration 306)

`GET /admin/api/commerce/revenue?period=YYYY-MM`, computed live:

| Kind | Content |
|---|---|
| **Actual** (collected) | Stripe payments and paid invoices of the month, net of refunds; by kind; refunds |
| **Invoiced** | institutional invoices issued in the month + Stripe charges attempted (paid, failed, pending) |
| **Contracted** | active licences' contract values, the part not yet invoiced, deals won in the month |
| **Projected** (never spent against) | MRR (paying subscriptions, annual ÷ 12, + active licences' contract value per month of term), ARR = MRR × 12, renewals due in 30 days, licence renewals in 90 days, weighted pipeline |

Also: subscriptions by status, churn (ended this month ÷ paying at the month's start), renewals, failed payments, past
due, outstanding and overdue invoices, revenue by product, and **costs beside revenue**: operational AI (US$40 ledger),
Ask aipolicy AI and its allocation, fixed platform costs (Cost Control Centre lines; incomplete while lines are empty),
contribution. A month can be frozen as an append-only snapshot.

## 12. Public API (for the site's pricing and account pages)

| Method and path | Who | Answer |
|---|---|---|
| `GET /v1/commerce/products` | anyone | `{ products: [{ key, name, kind, audience, billing, description, price: { amount_usd, currency, interval } , entitlements: [{ key, label }], allowances, trial_days, purchase: "checkout"\|"contact"\|"unavailable" }], payments_available, currency, wording: "draft", note }` — empty until the owner publishes |
| `POST /v1/commerce/checkout` `{ product }` | signed-in reader (`Authorization: Bearer`) | `{ url }` (Stripe Checkout); 401, 503 `payments_not_set_up`, 409 `product_not_available` (`reason`, `message`) or `already_subscribed`, 429, 502 `payment_provider_unavailable` |
| `GET /v1/commerce/me` | signed-in reader | `{ subscriptions: [{ id, status, plan, name, interval, period_start, period_end, cancel_at_period_end, trial_end, grace_until, managed_by }], licences, entitlements: [{ key, label, source, until }], payments, portal_available, wording }` |
| `POST /v1/commerce/portal` | signed-in reader | `{ url }` (Stripe customer portal); 503; 409 `no_billing_account` |
| `POST /v1/commerce/cancel` / `resume` `{ subscription_id }` | signed-in reader | cancel at the end of the paid period, or undo; `{ status, cancel_at_period_end }`; 404, 409 `not_cancellable`, 503 |
| `POST /v1/commerce/licences/claim` `{ licence }` | signed-in reader | a seat on a licence of the reader's e-mail domain; 403 `not_eligible` (one answer for every reason), 409 `seats_full` / `already_seated` |
| `GET/POST /v1/commerce/api-keys`, `POST /v1/commerce/api-keys/:id/revoke` | signed-in reader with `api_access` | own keys; POST `{ name }` → `{ key, shown_once: true, … }` (403 `subscription_required`, 409 `too_many_keys`) |
| `GET /v1/commerce/api/plan` | `X-API-Key` with API access | premium: the key's scopes, limits, plan status |
| `POST /v1/commerce/webhooks/stripe` | Stripe | §6 |

OpenAPI (1.13.0) describes `GET /v1/commerce/products` and `GET /v1/commerce/api/plan`; the reader's own routes and the
webhook are listed as not part of the data API (like `/v1/account/*`).

## 13. Admin (Commerce menu group)

Revenue (with payments status and the owner's settings), Catalogue, Subscriptions (with reconciliation and the sweep),
Customers & deals, Licences, Invoices, API keys. Area `commerce`: Super Administrator and Finance Administrator (view and
change); `commerce:publish` (Super Administrator only): prices, publishing, retiring, trials, settings, access before
payment. Every change is in the activity log and the record's own history. The demo build (`npm run build:demo`) shows
labelled sample data (drafts without prices, sample customers, a sample licence and invoices).

## 14. Open items and hand-offs

**Owner decisions needed**: Stripe test account and its two keys; plan names and contents; **prices**; which products to
publish; trial policy (off); grace period (0 days); premium API endpoints (none); whether Platform Administrators should
also see Commerce (currently not); approval of the draft wording (`WORDING-PACK-COMMERCE.md`); later, live payments
(`STRIPE_ALLOW_LIVE=1`), taxes/VAT handling (Stripe Tax or manual) and the terms of sale/refund policy pages.

**Site engineer (pricing and account pages)**: use §12. Show prices only from `GET /v1/commerce/products` (never
hard-code); show "Subscribe" only when `purchase === "checkout"` and `payments_available`; "Contact us" for `contact`.
After checkout Stripe returns to `/account/?checkout=success` (the subscription appears once the webhook has arrived —
poll `GET /v1/commerce/me` for a few seconds) and cancel returns to `/pricing/?checkout=cancelled`. Ask aipolicy's
"Subscribe to ask" button can link to `/pricing/`. Wording from the wording pack, marked draft.

**Lead / integration**: optional: add the commerce history tables (`subscription_events`, `commerce_product_events`,
`commerce_settings_history`, `commerce_deal_events`, `commerce_notes`, `commerce_licence_events`,
`commerce_invoice_events`, `commerce_refunds`, `commerce_revenue_snapshots`) to `APPEND_ONLY_TABLES` in
`api/src/db-roles.ts` (they are already protected by triggers); optionally register the expiry sweep as a daily worker
job (not needed for correctness); `DELETE /v1/account/me` could also cancel a running Stripe subscription (today the
billing records are kept pseudonymous and the subscription continues in Stripe until cancelled there or in the portal).

## 15. Site pages and follow-ups (built 1 December 2026)

- **`/pricing/`** (`site/src/pages/pricing.astro`, `components/account/Pricing.jsx`, wording `content/pricing.json`,
  DRAFT): reads `GET /v1/commerce/products` in the browser; no plan, price or feature is written into the page. States:
  loading; API unreachable ("could not be loaded", Try again); nothing published ("Subscriptions are not open yet");
  products but payments not set up (products shown, "Payments are not set up yet", no Subscribe); open ("Subscribe" only
  for `purchase === "checkout"` with `payments_available`; "Sign in to subscribe" when signed out; "Contact us" for
  `contact`; "Not available online yet" otherwise). `?checkout=cancelled` shows "Checkout was cancelled". Ask aipolicy
  note keeps "In build"; institutions and data licences → `/contact/`. **Unlisted**: noindex, out of the sitemap, the
  aipolicy menu and the app's More page while `five-arms.json` `pricing.listed` is false. Only Stripe addresses
  (`*.stripe.com`) returned by checkout/portal are followed.
- **Account page** (`components/account/Subscription.jsx`, `ApiKeys.jsx`, wording `content/account/commerce.json`, DRAFT):
  "Your plan" — subscriptions (status, renews/ends on, trial end, grace), cancel at period end (with a confirmation) and
  undo, "Manage billing" (portal, only when `portal_available`), licence seats, what the account includes; after Stripe
  `/account/?checkout=success` it asks `/me` every 2 s for 20 s until the subscription is active, then says so (or that
  confirmation is still pending). Licence seat: "Have a licence reference…?" form, or a link `/account/?licence=LIC-…`
  an institution can send its staff (opens the form pre-filled). API keys (only while the account holds `api_access`):
  create (key shown once with Copy), list, revoke with confirmation, at most 3 active. The section is shown only to a
  reader with a plan, seat or feature, after checkout, with a licence link, or once Pricing is listed — so nothing new
  appears for free readers today. Works in the app build (same session in localStorage `aipolicy_reader_session`).
- **Account deletion** (`api/src/commerce/deletion.ts`, called first in `DELETE /v1/account/me`): running Stripe
  subscriptions are set to cancel at the end of the paid period (`cancel_scheduled`, actor "account deletion"). Deletion
  never fails or waits more than 8 s for Stripe: without payments set up, on an error or a timeout the cancellation is
  **pending** (`cancel_on_deletion_pending` event). Pending = a Stripe subscription with no account, still running and not
  set to cancel (no new table). Admin: Commerce → Subscriptions → Reconciliation → "Deleted accounts still billed in
  Stripe" (`deleted_accounts_still_billed` in `GET /admin/api/commerce/reconciliation`).
- **Daily job `commerce-sweep`** (`api/src/worker.ts`, 03:50 UTC, housekeeping mode, no AI, area automation): the expiry
  sweep plus the retry of pending deletion cancellations (no-op while payments are not set up).
- **Append-only**: the nine commerce history tables are in `APPEND_ONLY_TABLES` (`api/src/db-roles.ts`); the runtime role
  gets SELECT, INSERT only on them (they also keep their triggers).

Owner decisions from the site work: approve the wording (WORDING-PACK-COMMERCE.md §E); when to list Pricing
(`pricing.listed`); whether deleting an account should cancel at period end (built) or at once; whether an invoice-billed
product with a price should show that price on the page (it does today, as "by contract"); and that after checkout from
the installed app Stripe returns to the website's `/account/` (the app shares no storage with it, so the reader may need
to sign in there once).
