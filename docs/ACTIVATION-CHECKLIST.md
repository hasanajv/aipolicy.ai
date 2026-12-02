# Activation checklist — features that are built but not shown yet

Owner decision of 1 Dec 2026, "Everything visible is Live" (docs/architecture/DECISIONS.md; CLAUDE.md content rules 1
and 4). A public page shows a feature only when it operates, and then labels it Live. The features below are complete in
code and in the admin panel, but cannot operate yet, so they are **hidden from the public website and the app** until
their prerequisite exists. This list says, for each one, what has to exist, which switch turns it on and what to test.

## How the switch works

- **One file decides:** `site/src/content/features.json`. Each feature has its own `"on"` value (what operates before
  the launch day), the routes of its pages, and the page its old addresses forward to (`fallback`). The file also holds
  the two **feature profiles** (next section): one build-time setting sets every switch.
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
- **To switch on a single feature for good** (before or after the launch day): (1) create the prerequisite; (2) check `GET /v1/features` says `ready: true`; (3) set `"on": true`
  in `site/src/content/features.json`; (4) rebuild the website and the app (`npm run build` in `site/`); (5) run the
  tests below; (6) add a dated Changelog entry (CLAUDE.md rule 7) and approve any DRAFT wording on the newly visible
  pages. The admin panel needs no change: it always shows everything.

## Feature profiles: launch and pre-launch

Owner decision of 1 Dec 2026, "Launch configuration" (docs/architecture/DECISIONS.md): the public launch happens together
with switching on AI, the Bias Registry intake, payments and e-mail sending. The site is therefore built in one of two
profiles, chosen by **one build-time setting**:

| `PUBLIC_FEATURE_PROFILE` | What the build shows | Use it for |
|---|---|---|
| `launch` (also what `astro dev` shows when the setting is absent: `features.json` → `defaultProfile`; a **build** never uses the default, see "Deploy safety" below) | Everything in the pre-launch profile **plus** Ask aipolicy (`ask`), the Bias Registry intake (`biasReporting`), AI-written content (`aiWriting`), subscriptions and pricing (`subscriptions`), aipolicy monthly sign-up (`monthlySignup`), reader accounts (`accounts`), e-mail alerts, daily or weekly (`alerts`), Advisory reviews of deployed AI (`advisoryReviews`) and the Research Lab (`researchLab`), all in present tense. `/pricing/` is listed (menu, app, sitemap). | The preview and the release build of the launch day |
| `prelaunch` | Only what operates without AI, payments, e-mail sending and a registry operator: each feature's own `"on"` value (today: all eleven off). Nothing claims that a hidden feature operates (CLAUDE.md rules 1 and 4). | Any deployment before the launch day |

- **Deploy safety: every build names its profile.** `npm run build` and `npm run build:app` stop at their first step
  (`site/scripts/require-feature-profile.mjs`) unless `PUBLIC_FEATURE_PROFILE` is set explicitly to `launch` or
  `prelaunch`, in the build environment or in an `.env` file Astro reads for a production build. A deployment can
  therefore never fall back to the default profile and show launch features before the launch day. `netlify.toml`
  deliberately sets no value: a person sets it in Netlify (Site configuration → Environment variables; `prelaunch`
  before the launch day, `launch` on it — docs/LAUNCH-CHECKLIST.md step 5.1). CI builds both profiles, each named
  (`.github/workflows/ci.yml`). The same step refuses `PUBLIC_FEATURES_ALL=1` on a deploy host (Netlify, CI). Only
  `astro dev` and a direct `npx astro build` (review previews) can still use the default.
- **Not part of either profile** (they keep their own condition): monthly research reports (`researchReports`: the
  first report must exist) and In the news (`pressCoverage`: data-driven).
- **Single overrides for one build:** `PUBLIC_FEATURES_ON=key,key` and `PUBLIC_FEATURES_OFF=key,key` (OFF wins), e.g.
  `PUBLIC_FEATURE_PROFILE=launch PUBLIC_FEATURES_OFF=alerts npm run build`. An unknown or missing profile, or an unknown
  key, stops the build.
- **Where to set it:** in the build environment (Netlify → Site configuration → Environment variables, or on the command
  line). The Astro build and the post-build scripts read the same value (`site/src/lib/feature-profile.mjs`; the scripts
  also read `site/.env.production`). `PUBLIC_FEATURES_ALL=1` remains the review preview that shows everything and skips
  the public-build check — never for production.
- **Both profiles must pass the same checks**: `drop-hidden-pages`, `check-no-internal`, `check-public-build`,
  `seo-check`, for the website and for the app. Commands:
  `PUBLIC_FEATURE_PROFILE=launch npm run build` and `PUBLIC_FEATURE_PROFILE=prelaunch npm run build` in `site/`.
- **Two wordings where a text is seen in both profiles** (for example what About says about AI): a content value of the
  form `{ "when": "<feature>", "on": "…", "off": "…" }` read with `pick()` (`site/src/lib/features.js`), or two list
  items with `"liveWhen"` / `"hideWhen"`. Whole files are never duplicated. Launch wording: docs/WORDING-PACK-LAUNCH.md
  (DRAFT until the owner approves it).

### The build shows; the server decides

The profile only decides what the website and the app **show**. Whether a feature can actually work is decided at run
time by the server: `GET /v1/features` reports, for each feature, whether its prerequisites exist on that server. A
launch build in front of a server that lacks a prerequisite never says "in build": the page shows the feature's own
operational message.

| Prerequisite missing on the server | What the launch build shows |
|---|---|
| AI is off or paused | Ask aipolicy answers subscribers with the matching published records only ("AI answers are switched off at present…"), which is its real evidence-only mode; everyone else sees "Answers start when the service opens" and keeps the free question; no new AI article, briefing or observatory briefing appears ("No article is published at the moment.", "No briefing is published for this observatory at the moment.") |
| No payment account, or no published plan | `/pricing/`: "No plan is on sale at the moment…" or "Online payment is not available at the moment…"; Ask leads to Subscribe as usual |
| No e-mail sending | Sign-up and sign-in forms answer with their normal confirmation or error message; no e-mail arrives — **never launch in this state** |
| No registry operator / keys | The report form's own error message; `/report-bias/status/`: "Reports cannot be checked online at the moment…" |
| No launched study | `/experiments/` and Research Lab: "No study is open at the moment." |

### Launch day: flip the prerequisites on the server the same day

Launch = publish the `launch` build **and** switch its prerequisites on, on the production server, the same day, in
this order:

1. **Server first.** Set the payment keys (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_ALLOW_LIVE=1`) and
   publish the plans (admin → Commerce); set e-mail sending (`SMTP_URL`, `MAIL_FROM`); set the report-encryption keys
   and declare what only a person can declare: `FEATURE_REGISTRY_OPERATOR=1`, `FEATURE_HOSTING=1`,
   `FEATURE_ALERTS_OPERATOR=1`, `FEATURE_REVIEW_METHOD=1`, `FEATURE_RESPONSIBLE_PERSON=1`,
   `FEATURE_ETHICS_APPROVAL=1`, `FEATURE_LAUNCHED_STUDY=1` — each only when it is true.
   **A plan before Ask aipolicy (persona review 2, 1 Dec 2026).** At least one subscription plan must be published
   (admin → Commerce; `/pricing/` then lists it) **before** Ask aipolicy is switched on or the `launch` build is
   published. Otherwise the most prominent button on every page, "Ask aipolicy", answers a visitor with "Subscribe to
   ask", and that leads to `/pricing/`: "No plan is on sale at the moment". If no plan can be published that day,
   publish the build with `PUBLIC_FEATURES_OFF=ask` (and `subscriptions`) instead.
2. **AI last, by the owner only.** Configure the provider key, then switch AI on in the admin panel (AI control → not
   paused). AI stays off in every development and preview environment until the owner says "switch AI on".
3. **Check.** `GET /v1/features` on the production server: `ask`, `biasReporting`, `aiWriting`, `subscriptions`,
   `monthlySignup`, `accounts`, `alerts`, `advisoryReviews` and `researchLab` all `ready: true`. If one is not, either
   fix it or publish the build with that feature off (`PUBLIC_FEATURES_OFF=<key>`): a feature must not be shown as
   operating on a day it cannot operate.
4. **Publish** the `launch` build of the website and the app (Netlify → Site configuration → Environment variables:
   set `PUBLIC_FEATURE_PROFILE` to `launch`, then Deploys → Trigger deploy), then run "What to test when switching a feature on" below
   for every feature of the profile.
5. **Wording and records.** The owner approves docs/WORDING-PACK-LAUNCH.md before publication; a dated Changelog entry
   records the launch and the newly operating features (CLAUDE.md rule 7). The truth fixes listed in that pack
   ("Truth fixes": registry methodology as built, "E-mail alerts (daily or weekly)", the app page and others) are
   DRAFT replacements already applied to the build; the owner approves or rewords them before publication.
6. **The app.** Make a version of the installable web app current (admin → aipolicy App → App versions; the app build
   `site/app-dist` must be hosted at its own address first). Until then `/get-app/` says "No version of the aipolicy
   app is available at the moment" and shows no install steps.
7. **Afterwards.** Set each launched feature's own `"on": true` in `features.json` so that the two profiles converge,
   and keep `prelaunch` for any deployment that must not show them.

### Download limits to know before launch

The open data downloads need no account, and they are rate-limited per address (the address is only ever used inside an
HMAC). The limits in the code on 1 Dec 2026, each answered with `429 {"error":"rate_limited"}`:

| Limit | Value in the code | Where |
|---|---|---|
| Bulk downloads without an account, all databases together | 30 per address per **60-minute** window: `hit(…, 'open-download', …, ANON_DOWNLOADS_PER_MINUTE, 60)`. The last argument of `hit` is the window in minutes, so the constant's name ("per minute") and `docs/DATASETS.md` ("30 a minute") do not match what the code does | `api/src/account/downloads.ts` |
| Bulk downloads of a signed-in reader | 60 per reader per 60 minutes | `api/src/account/downloads.ts` |
| Each database's own export route (`/export.csv` and the like) | 30 per address per 10 minutes, counted per database | `api/src/routes/observatory.ts`, `intel.ts`, `algorithms.ts`, `incidents.ts`, `governance.ts` |
| A request with an API key | the limits above multiplied by the key's factor | `api/src/ratelimit.ts` |
| All requests together (flood protection, per process) | 200 a second on average, bursts of 400 | `api/src/core/global-limit.ts` |

The persona review of 1 Dec 2026 met a 429 "after about 30 downloads from one address within a few minutes"
(`docs/USABILITY-REVIEW-2-2026-12-01.md` §6.3); that agrees with the first row. A figure of "about 100 downloads per
burst" was also reported for this limiter; it could **not** be confirmed from the code (no export limit of 100 exists),
so it is not stated here as the threshold. Measure it on the launch server before relying on either figure. Before
launch, decide: (1) whether 30 per address per hour is intended (a class or a newsroom behind one address meets it at
once) or the window should be one minute as the constant's name says; (2) a higher ceiling for the open exports if
shared addresses are expected. These are constants in the files above; no setting exists for them.

## The hidden features

The table lists every feature with its prerequisite. "Hidden while off" describes the `prelaunch` profile (and any
build in which the feature is off).

| # | Feature (`features.json` key) | Prerequisite (to switch on, provide…) | Server flag (`GET /v1/features`) | Hidden while off |
|---|---|---|---|---|
| 1 | **Ask aipolicy** — research assistant chat (`ask`) | AI switched on in the admin panel (AI control → not paused) with a provider key (`ANTHROPIC_API_KEY` or `OPENAI_API_KEY`), **and** subscriptions open (row 4): Ask is for paying subscribers, plus ONE free question per free account (owner, 2 Dec 2026; daily overall cap, docs/COST-CONTROLS.md §4a); CLAUDE.md rule 4's new wording awaits the owner | `ai` and `payments` | `/ask/`, `/research-assistant/`, `/intelligence-hub/ask/`; header button "Ask aipolicy"; Ask cards on Databases, Observatories, Research & Analysis; Hub menu item; "Ask aipolicy" in the architecture diagram, About and the app's More tab |
| 2 | **Bias Registry intake** — Report AI bias (`biasReporting`) | A named registry operator who triages reports (a responsible person), the report-encryption keys on the production server and production hosting with backups | `registryOperator` (`FEATURE_REGISTRY_OPERATOR=1`), `hosting` (`FEATURE_HOSTING=1`) | `/report-bias/`, `/report-bias/status/`, `/registry/delete/`, the Bias Registry page `/registry/`; header and phone-menu "Report AI bias" buttons; Report buttons on Databases, Home sectors, Contact; the Bias Registry database card; Methodology sections 02–03 (report → finding, verification levels); the app shortcut |
| 3 | **AI-written content** — AIPolicy News articles, the Daily Briefing, observatory monthly briefings (`aiWriting`) | AI switched on (as row 1) and a person who approves every AI draft in the admin panel before publication | `ai` | `/news/briefing/`, `/news/search/`, `/news/bookmarks/`, `/news/article/`, `/news/section/*`, `/news/region/*`, built article pages; the news masthead's search and section menu; article lists on country profiles, search and Publications (the site answers "no articles" for every article request, `site/src/lib/news.js`); the observatory "Monthly briefing" section; "Reports and briefs" in the architecture; what About and the architecture say about AI ("AI off" ↔ "AI", two wordings) |
| 4 | **Subscriptions** — pricing, subscribe, checkout (`subscriptions`) | A Stripe account with a live key (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_ALLOW_LIVE=1`) and published plans in the admin panel (Commerce) | `payments` | `/pricing/`; the Pricing item of the "aipolicy" menu, the app's More page and the sitemap list it in the `launch` profile, and in any other build once `five-arms.json pricing.listed` is true (`pricingListed()` in `site/src/lib/features.js`) |
| 5 | **aipolicy monthly sign-up** (`monthlySignup`) | An e-mail sending account (`SMTP_URL`, `MAIL_FROM` on a verified domain) and the first edition approved in the admin panel | `email` | `/newsletter/` and its confirm, preferences, unsubscribe and edition pages; the footer sign-up; "Subscribe to aipolicy" on Home; sign-up blocks on news pages; "aipolicy monthly" in the architecture |
| 6 | **Reader accounts** — sign-in, saved items, Follow (`accounts`) | E-mail sending (as row 5): sign-in is by e-mailed link (WhatsApp sign-in also needs the Meta keys) | `email` | `/auth/`, `/account/`; the header account icon; Save buttons; Follow on country profiles. **Data downloads need no account** (owner, 1 Dec 2026) |
| 7 | **E-mail alerts, daily or weekly** (`alerts`; formerly called "real-time alerts": what operates is one e-mail update a day or a week for what a reader follows, `api/src/account/alerts.ts`) | E-mail sending (row 5) and a person responsible for the alerts. Never sold as part of a subscription until they operate (CLAUDE.md rule 4) | `email`, `alertsOperator` (`FEATURE_ALERTS_OPERATOR=1`) | "Alerts" in the architecture diagram and About; the Hub's alert wording |
| 8 | **Advisory: reviews of deployed AI** (`advisoryReviews`) | A written review method and a responsible person (the on-request advisory services stay shown: they operate) | `reviewMethod`, `responsiblePerson` (`FEATURE_REVIEW_METHOD=1`, `FEATURE_RESPONSIBLE_PERSON=1`) | The two review services on `/advisory/`; "Reviews of deployed AI systems" in the architecture and About |
| 9 | **Research Lab participation** (`researchLab`) | An approved study (ethics approval recorded in the admin panel, Research Lab → gates) launched from the admin panel | `ethicsApproval`, `launchedStudy` (`FEATURE_ETHICS_APPROVAL=1`, `FEATURE_LAUNCHED_STUDY=1`) | `/experiments/` and its preview, protocol and results pages, `/app/experiments/`; the Research Lab block on Research & Analysis; "Research Lab" in About |
| 10 | **Monthly research reports** (`researchReports`) | The first issue of the monthly report written, checked and approved | `firstReport` (`FEATURE_FIRST_REPORT=1`) | The "Monthly reports" specimens and the library placeholder on Research & Analysis; "Monthly research reports" in the architecture and About. Not part of the launch profile |
| 11 | **In the news** (`pressCoverage`) | A first piece of press coverage or citation with a public address | Data-driven, no switch: add the entry to `site/src/content/press-coverage.json` (`items`: title, outlet, date, url) and rebuild. API view: `firstCoverage` (`FEATURE_FIRST_COVERAGE=1`) | The page `/in-the-news/` and its footer link; until then the address forwards to `/press/` |

Not hidden (they operate and are shown as Live): the ten databases (nine shown while the Bias Registry is hidden, plus
the AI Law Provision Matrix), the six observatories (empty states say honestly when nothing is published yet), the
four data tools, the daily top AI-policy stories (rules, no AI), search, data downloads without an account, the open
API, citations, corrections, the on-request Advisory services. The app page `/get-app/` is shown too: the app is an installable web
app (no store apps), and the page offers it only once a version is made current in the admin panel; until then it says
that no version is available.

## What to test when switching a feature on

1. `GET /v1/features` → the feature `ready: true`.
2. `npm run build` in `site/` passes (`check-public-build.mjs` checks the newly visible pages for "In build" and DRAFT
   markers — approve or rewrite their wording first).
3. The feature's routes are in the build (`dist/<route>/index.html`) and no longer in `dist/_redirects`.
4. In a browser at 1440 px and 390 px: the header/menus show the feature's buttons, the pages load without console
   errors and without horizontal overflow.
5. Feature-specific:
   - **ask** — a subscriber asks a question and gets an answer with sources; a free account gets ONE full answer, its
     second question shows the paywall card (plan and price, Subscribe); a signed-out visitor gets "Sign in to ask your
     free question"; the AI cost cap refuses a request over the cap (`api/test/research-assistant.test.ts`,
     `api/test/ask-free-question.test.ts`). Before switching AI on: confirm the Haiku price in the model catalogue and
     check the free-question cap and its "derived" figure (admin → Ask aipolicy usage → Free questions). While AI is off,
     non-subscribers see "Answers start when the service opens" and their free question stays unused.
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
