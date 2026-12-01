# Wording pack — Commerce (DRAFT for the owner's approval)

Status: **DRAFT, not approved.** Every text below is returned to the public by the API (`/v1/commerce/*`) or seeded in
the catalogue, and will be shown on the site's pricing and account pages and in the app. Nothing here is a price: prices
are the owner's decision and are not set. Please approve, change or strike each line. Answers that carry these texts
also carry `wording: "draft"` until approval. CLAUDE.md rules apply: Ask aipolicy is "in build" and paid-only; Intelligence
Hub real-time alerts are never sold.

## A. Product names and descriptions (seeded drafts, migration 301; editable in Commerce → Catalogue)

| Key | Name | Description |
|---|---|---|
| individual_monthly | Individual (monthly) | One reader account, billed monthly. Includes Ask aipolicy (in build). |
| individual_annual | Individual (annual) | One reader account, billed yearly. Includes Ask aipolicy (in build). |
| institutional | Institutional licence | Seats for an organisation, contract and invoice. |
| data_licence_institutional | Data licence (institutional) | Licence terms for the published data of selected databases (aipolicy's own work is CC BY 4.0; third-party content keeps its terms; Bias Registry: published aggregates only). |
| api_access_monthly | API access (monthly) | API keys for premium API endpoints (none are premium yet). |

(The seeded descriptions start with "DRAFT:" in the database so they cannot be published by mistake as final text.)

## B. What a plan includes (feature labels, `account/entitlements.ts FEATURE_LABEL`)

| Key | Label |
|---|---|
| ask_aipolicy | Ask aipolicy research assistant (in build) |
| premium_databases | Premium database views |
| advanced_analytics | Advanced analytics |
| premium_downloads | Premium downloads and data licence files |
| premium_reports | Premium intelligence reports |
| api_access | API access (premium endpoints, own API keys) |
| institutional_admin | Institutional administration (seats) |

Note for the owner: today no database view, analytics page, download or report is premium — every existing page and
download stays as it is. These labels describe what a plan WILL unlock once you decide which features are premium.

## C. Messages returned by the public API

| Where | Text |
|---|---|
| `GET /products`, nothing published | Plans and prices have not been published yet. |
| `GET /products`, published | Prices in US dollars. |
| payments not set up (503) | Payments are not set up yet. |
| product not found (409) | This product does not exist. |
| draft / no price (409) | This product is not available yet. |
| invoice-billed product (409) | This product is arranged by contract. Please contact us. |
| no Stripe price linked (409) | This product cannot be bought online yet. |
| already subscribed (409) | You already have this plan. You can manage it in your account. |
| Stripe unreachable (502) | The payment page could not be opened. Please try again later. |
| portal without a payment account (409) | There is no payment account to manage yet. |
| cancel a subscription that is not running (409) | This subscription is not running. |
| licence claim refused (403) | This licence is not open to your account. |
| licence full (409) | All seats of this licence are taken. |
| already seated (409) | You already have a seat. |
| API key without plan (403) | API keys come with an API access plan. |
| too many keys (409) | At most 3 active keys. Revoke one first. |
| premium endpoint without key (401) | This endpoint needs an API key with API access. |
| premium endpoint, plan not active (402) | This API key has no active API access plan. |

## D. Texts the site will need (not in the API yet; to be written with the site engineer)

Proposed, for approval: "Ask aipolicy is available to paying subscribers. It is in build." · "Cancel any time: your plan
runs until the end of the period you paid for." · "Payments are handled by Stripe; aipolicy never sees your card
details." · "Institutions: contact us for a licence with seats and an invoice." · "The aipolicy Monthly newsletter stays
free." · "Prices in US dollars." No claim about live features: real-time alerts are never part of a plan (CLAUDE.md
rule 4).

## E. Site pages (DRAFT, 1 December 2026 — for approval)

The pricing page (`/pricing/`) and the account page's plan sections. All lines are **new** (old: — none; the page did not
exist). Where a line repeats a §C/§D proposal it is marked ⟵. Plan names, descriptions, prices and feature labels are
not here: they come from the API (§A, §B). `/pricing/` stays unlisted (menu, app More page, sitemap; noindex) until
`site/src/content/arms/five-arms.json` `pricing.listed` is set to true by the owner.

### E1. `/pricing/` — `site/src/content/pricing.json`

| Key | Old | New |
|---|---|---|
| `pageTitle` | — | Pricing — aipolicy |
| `metaDescription` | — | Plans and licences for aipolicy: individual plans, institutional licences, data licences and API access. Prices are shown here once they are published. |
| `eyebrow` | — | Pricing |
| `title` | — | Plans and licences |
| `lede` | — | Paid plans for individual readers, licences for institutions and API access. What each plan includes and what it costs is shown here once it is published. |
| `loading` | — | Loading the plans… |
| `notOpen` | — | Subscriptions are not open yet. Plans and prices have not been published. |
| `unavailable` | — | The plans could not be loaded. Check your connection and try again. |
| `retry` | — | Try again |
| `paymentsNotSetUp` | — | Payments are not set up yet. Plans cannot be bought online for now. ⟵ |
| `checkoutCancelled` | — | Checkout was cancelled. Nothing was charged. |
| `pricesNote` | — | Prices in US dollars. ⟵ |
| `includes` | — | Includes |
| `interval.month` | — | per month |
| `interval.year` | — | per year |
| `interval.one_time` | — | one payment |
| `interval.invoice` | — | by contract |
| `allowances.seats` | — | {n} seats |
| `allowances.access_days` | — | {n} days of access |
| `trial` | — | {n}-day trial (Ask aipolicy is not included in a trial) |
| `subscribe` | — | Subscribe |
| `opening` | — | Opening the payment page… |
| `signInToSubscribe` | — | Sign in to subscribe |
| `contact` | — | Contact us |
| `notOnline` | — | Not available online yet |
| `alreadySubscribed` | — | You already have this plan. |
| `toAccount` | — | Go to your account |
| `checkoutFailed` | — | The payment page could not be opened. Please try again later. |
| `ask.kicker` | — | Ask aipolicy |
| `ask.badge` | — | In build |
| `ask.text` | — | Ask aipolicy is available to paying subscribers. It is in build. ⟵ |
| `institutions.title` | — | Institutions and data licences |
| `institutions.text` | — | Institutions: contact us for a licence with seats and an invoice. Data licences cover the published data of selected databases: aipolicy's own work is under CC BY 4.0, third-party content keeps its own terms, and the Bias Registry is licensed only as its published aggregate tables. |
| `institutions.link` | — | Contact us about a licence |
| `notesTitle` | — | Good to know |
| `notes[0]` | — | Cancel any time: your plan runs until the end of the period you paid for. ⟵ |
| `notes[1]` | — | Payments are handled by Stripe; aipolicy never sees your card details. ⟵ |
| `notes[2]` | — | The aipolicy Monthly newsletter stays free. ⟵ |
| `notes[3]` | — | Prices in US dollars. ⟵ |

### E2. Account page, plan sections — `site/src/content/account/commerce.json`

| Key | Old | New |
|---|---|---|
| `title` | — | Your plan |
| `none` | — | You have no paid plan. Your free reader account stays as it is. |
| `seePlans` | — | See plans |
| `checkoutWaiting` | — | Thank you. Your payment is being confirmed… |
| `checkoutDone` | — | Your plan is active. |
| `checkoutSlow` | — | Your payment is still being confirmed. Your plan appears here as soon as Stripe has told us; refresh this page in a minute. |
| `status.incomplete` | — | Waiting for payment |
| `status.trialing` | — | Trial |
| `status.active` | — | Active |
| `status.past_due` | — | Payment due |
| `status.suspended` | — | Suspended |
| `status.cancelled` | — | Cancelled |
| `status.expired` | — | Ended |
| `status.refunded` | — | Refunded |
| `interval.month` | — | Monthly |
| `interval.year` | — | Annual |
| `renews` | — | Renews on {date} |
| `endsOn` | — | Ends on {date} |
| `endedOn` | — | Ended on {date} |
| `trialEnds` | — | Trial ends on {date} |
| `graceUntil` | — | Payment failed: features stay on until {date} (Ask aipolicy stops at once). |
| `includes` | — | Your account includes |
| `until` | — | until {date} |
| `cancel` | — | Cancel at the end of the period |
| `cancelConfirm` | — | Your plan stays active until {date} and then ends. Nothing more is charged. |
| `cancelYes` | — | Yes, cancel at the end of the period |
| `keep` | — | Keep my plan |
| `resume` | — | Keep my plan (undo the cancellation) |
| `cancelled` | — | Your plan will end on {date}. |
| `resumed` | — | Your plan continues. |
| `manage` | — | Manage billing |
| `manageNote` | — | Card, invoices and receipts are on Stripe's page; aipolicy never sees your card details. |
| `failed` | — | That did not work. Please try again later. |
| `licencesTitle` | — | Institutional licence |
| `licenceLine` | — | {organisation} — licence {reference}, until {date} |
| `claimTitle` | — | Join your institution's licence |
| `claimText` | — | If your organisation has an aipolicy licence open to its e-mail domain, enter the licence reference you were given. The address you sign in with must be at that domain. |
| `claimLabel` | — | Licence reference |
| `claimPlaceholder` | — | LIC-2026-0001 |
| `claimButton` | — | Join the licence |
| `claimOpen` | — | Have a licence reference from your organisation? |
| `claimDone` | — | You now have a seat on this licence. |
| `claimInvalid` | — | Enter the reference as it was given to you, for example LIC-2026-0001. |
| `keysTitle` | — | API keys |
| `keysIntro` | — | Keys for the aipolicy API that come with your API access plan. At most 3 active keys. |
| `keysNone` | — | No API keys yet. |
| `keyName` | — | Name of the new key |
| `keyNamePlaceholder` | — | e.g. My research script |
| `keyCreate` | — | Create a key |
| `keyShownOnce` | — | Copy this key now. It is shown only once; aipolicy keeps only a fingerprint of it. |
| `keyCopy` | — | Copy |
| `keyCopied` | — | Copied |
| `keyDone` | — | I have copied it |
| `keyCreated` | — | Created {date} |
| `keyLastUsed` | — | last used {date} |
| `keyNeverUsed` | — | never used |
| `keyRevoked` | — | Revoked |
| `keyRevoke` | — | Revoke |
| `keyRevokeConfirm` | — | Revoke this key? Programs using it stop working at once. |
| `keyLimit` | — | At most 3 active keys. Revoke one first. ⟵ |
| `keyDocs` | — | API documentation |
| `deleteNote` | — | Deleting the account also sets your paid plan to end at the end of the period you paid for. Billing records are kept without your name or address. |

### E3. Changed behaviour of existing approved text (no wording change)

- Account page, "Free reader account" (`account.free`, approved): no longer shown when the account holds a paid feature.
- Account page, delete section: for an account with a paid feature the new line `deleteNote` (E2) is added under the
  approved `account.deleteText`.
- Ask aipolicy box, "Subscribe to ask" (approved DRAFT in WORDING-PACK-ASK.md): unchanged; its link `/pricing/` now
  reaches the page instead of a 404.
- API messages shown as they come (§C), e.g. "This licence is not open to your account.", "You already have a seat.".

No Changelog entry is proposed until the owner lists Pricing (the page is unlisted and states no claim about live
features). Intelligence Hub real-time alerts are not mentioned on either page (CLAUDE.md rule 4).
