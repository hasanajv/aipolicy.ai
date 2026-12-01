# Activation checklist — features that are built but not shown yet

Owner decision of 1 Dec 2026, "Everything visible is Live" (docs/architecture/DECISIONS.md; CLAUDE.md content rules 1
and 4). A public page shows a feature only when it operates, and then labels it Live. The features below are complete in
code and in the admin panel, but cannot operate yet, so they are **hidden from the public website and the app** until
their prerequisite exists. This list says, for each one, what has to exist, which switch turns it on and what to test.

## How the switch works

- **One file decides:** `site/src/content/features.json`. Each feature has `"on": false` until it is switched on, the
  routes of its pages, and the page its old addresses forward to (`fallback`).
- While a feature is off: its pages are removed from the build (`site/scripts/drop-hidden-pages.mjs`), their addresses
  forward to the fallback with a **temporary** redirect (302, `site/scripts/seo-redirects.mjs`), and every button, link
  and mention keyed to it is left out (`site/src/lib/features.js`: `on(key)`, `shown(item)` for content items with
  `"liveWhen": "<key>"`, `hiddenHref(href)` for links).
- The build fails if any page still links to a hidden page or shows "In build", "Planned", "in development", "coming
  soon", "Review preview" or a DRAFT marker (`site/scripts/check-public-build.mjs`, run by `npm run build` and
  `npm run build:app`). Review-preview builds are exempt (`PUBLIC_OBS_REVIEW_PREVIEW=1`,
  `PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW=1`, or `PUBLIC_FEATURES_ALL=1`, which shows every feature — never for production).
- **What the server has:** `GET /v1/features` (`api/src/routes/features.ts`) answers, for each feature, whether its
  prerequisites exist on that server (`ready`). AI, payments and e-mail are read from the configuration; what only a
  person can declare is set with a `FEATURE_*` environment variable (`=1`) on the API server.
- **To switch on:** (1) create the prerequisite; (2) check `GET /v1/features` says `ready: true`; (3) set `"on": true`
  in `site/src/content/features.json`; (4) rebuild the website and the app (`npm run build` in `site/`); (5) run the
  tests below; (6) add a dated Changelog entry (CLAUDE.md rule 7) and approve any DRAFT wording on the newly visible
  pages. The admin panel needs no change: it always shows everything.

## The hidden features

| # | Feature (`features.json` key) | Prerequisite (to switch on, provide…) | Server flag (`GET /v1/features`) | Hidden while off |
|---|---|---|---|---|
| 1 | **Ask aipolicy** — research assistant chat (`ask`) | AI switched on in the admin panel (AI control → not paused) with a provider key (`ANTHROPIC_API_KEY` or `OPENAI_API_KEY`), **and** subscriptions open (row 4): Ask is for paying subscribers only (CLAUDE.md rule 4) | `ai` and `payments` | `/ask/`, `/research-assistant/`, `/intelligence-hub/ask/`; header button "Ask aipolicy"; Ask cards on Databases, Observatories, Research & Analysis; Hub menu item; "Ask aipolicy" in the architecture diagram, About and the app's More tab |
| 2 | **Bias Registry intake** — Report AI bias (`biasReporting`) | A named registry operator who triages reports (a responsible person), the report-encryption keys on the production server and production hosting with backups | `registryOperator` (`FEATURE_REGISTRY_OPERATOR=1`), `hosting` (`FEATURE_HOSTING=1`) | `/report-bias/`, `/report-bias/status/`, `/registry/delete/`, the Bias Registry page `/registry/`; header and phone-menu "Report AI bias" buttons; Report buttons on Databases, Home sectors, Contact; the Bias Registry database card; Methodology sections 02–03 (report → finding, verification levels); the app shortcut |
| 3 | **AI-written content** — AIPolicy News articles, the Daily Briefing, observatory monthly briefings (`aiWriting`) | AI switched on (as row 1) and a person who approves every AI draft in the admin panel before publication | `ai` | `/news/briefing/`, `/news/search/`, `/news/bookmarks/`, `/news/article/`, `/news/section/*`, `/news/region/*`, built article pages; the news masthead's search and section menu; article lists on country profiles, search and Publications (the site answers "no articles" for every article request, `site/src/lib/news.js`); the observatory "Monthly briefing" section; "Monthly research reports" and "Reports and briefs" in the architecture |
| 4 | **Subscriptions** — pricing, subscribe, checkout (`subscriptions`) | A Stripe account with a live key (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_ALLOW_LIVE=1`) and published plans in the admin panel (Commerce) | `payments` | `/pricing/`; the Pricing item of the "aipolicy" menu also needs `five-arms.json pricing.listed` |
| 5 | **aipolicy monthly sign-up** (`monthlySignup`) | An e-mail sending account (`SMTP_URL`, `MAIL_FROM` on a verified domain) and the first edition approved in the admin panel | `email` | `/newsletter/` and its confirm, preferences, unsubscribe and edition pages; the footer sign-up; "Subscribe to aipolicy" on Home; sign-up blocks on news pages; "aipolicy monthly" in the architecture |
| 6 | **Reader accounts** — sign-in, saved items, Follow (`accounts`) | E-mail sending (as row 5): sign-in is by e-mailed link (WhatsApp sign-in also needs the Meta keys) | `email` | `/auth/`, `/account/`; the header account icon; Save buttons; Follow on country profiles. **Data downloads need no account** (owner, 1 Dec 2026) |
| 7 | **Real-time alerts** (`alerts`) | E-mail sending (row 5) and a person responsible for the alerts. Never sold as part of a subscription until they operate (CLAUDE.md rule 4) | `email`, `alertsOperator` (`FEATURE_ALERTS_OPERATOR=1`) | "Alerts" in the architecture diagram and About; the Hub's alert wording |
| 8 | **Advisory: reviews of deployed AI** (`advisoryReviews`) | A written review method and a responsible person (the on-request advisory services stay shown: they operate) | `reviewMethod`, `responsiblePerson` (`FEATURE_REVIEW_METHOD=1`, `FEATURE_RESPONSIBLE_PERSON=1`) | The two review services on `/advisory/`; "Reviews of deployed AI systems" in the architecture and About |
| 9 | **Research Lab participation** (`researchLab`) | An approved study (ethics approval recorded in the admin panel, Research Lab → gates) launched from the admin panel | `ethicsApproval`, `launchedStudy` (`FEATURE_ETHICS_APPROVAL=1`, `FEATURE_LAUNCHED_STUDY=1`) | `/experiments/` and its preview, protocol and results pages, `/app/experiments/`; the Research Lab block on Research & Analysis; "Research Lab" in About |
| 10 | **Monthly research reports** (`researchReports`) | The first issue of the monthly report written, checked and approved | `firstReport` (`FEATURE_FIRST_REPORT=1`) | The "Monthly reports" specimens and the library placeholder on Research & Analysis |

Not hidden (they operate and are shown as Live): the ten databases (nine shown while the Bias Registry is hidden, plus
the AI Law Provision Matrix), the six observatories (empty states say honestly when nothing is published yet), the
four data tools, the daily top AI-policy stories (rules, no AI), search, data downloads without an account, the open
API, citations, corrections, the on-request Advisory services, the downloadable app.

## What to test when switching a feature on

1. `GET /v1/features` → the feature `ready: true`.
2. `npm run build` in `site/` passes (`check-public-build.mjs` checks the newly visible pages for "In build" and DRAFT
   markers — approve or rewrite their wording first).
3. The feature's routes are in the build (`dist/<route>/index.html`) and no longer in `dist/_redirects`.
4. In a browser at 1440 px and 390 px: the header/menus show the feature's buttons, the pages load without console
   errors and without horizontal overflow.
5. Feature-specific:
   - **ask** — a subscriber asks a question and gets an answer with sources; a non-subscriber is led to Subscribe; the
     AI cost cap refuses a request over the cap (`api/test/research-assistant.test.ts`).
   - **biasReporting** — submit a test report (`/report-bias/`), read its status with the claim code
     (`/report-bias/status/`), delete it (`/registry/delete/`); the report is encrypted at rest; triage appears in the
     admin panel (`api/test/report-form.test.ts`, registry tests).
   - **aiWriting** — an AI draft appears in the admin review queue and is not public until a person approves it; the
     approved article shows on `/news/`, its section page and in search; the observatory briefing shows only approved text.
   - **subscriptions** — a Stripe test checkout completes, the webhook updates the subscription, the customer portal
     opens (`api/test/commerce*.test.ts`).
   - **monthlySignup** — sign up, receive the confirmation e-mail, confirm, change preferences, unsubscribe.
   - **accounts** — sign in by e-mailed link, save an item, follow a country, delete the account (its download records
     go with it).
   - **alerts** — a change to a followed country produces one alert e-mail at the chosen frequency.
   - **advisoryReviews** — the two review services appear on `/advisory/` and in the architecture; the firewall text is
     unchanged (CLAUDE.md rule 8).
   - **researchLab** — the launched study appears under Research Lab and on `/experiments/`; a participant completes it;
     results stay hidden until published.
   - **researchReports** — the first issue is linked from Research & Analysis; specimens stay labelled "Specimen —
     section N" (CLAUDE.md rule 5).
