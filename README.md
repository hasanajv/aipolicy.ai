# aipolicy.ai

The code of **aipolicy** — a Swiss-based research project on AI accountability (Bern, Switzerland; pre-launch). The
platform has four arms, each with its own pages and data:

- **AI Bias** — the Bias Registry (a confidential report form with a reference ID, public aggregate figures only) and the
  AI Incident Map.
- **Research** — the Research Lab (surveys and experiments with pre-registration and a second approver), the Research
  Library and the research assistant.
- **Intelligence Hub** — the Global AI Law & Standards Database, the Global Algorithm Register and the observatories
  (Enforcement & Litigation, Impact Assessments, Evaluations, Standards Implementation, Accountability & Remedy,
  Governance Implementation), with coverage, comparison and country profiles.
- **Advisory** — enquiries and engagements, kept apart from Research and the Registry by a firewall.

Around them: **AI Policy News**, the monthly newsletter **aipolicy Monthly**, free reader accounts, a read-only public
API with bulk downloads, public corrections, and a staff admin panel.

**The ground rule:** software collects and drafts; people decide. Nothing a collector finds or an AI model writes
becomes public, and no e-mail goes to subscribers, until a person on the team has approved it.

## What is in this repository

| Folder | What it is | Stack |
| --- | --- | --- |
| [`site/`](site/README.md) | The public website. The same pages are built a second time in "app mode" (`PUBLIC_APP=1` → `site/app-dist/`): an installable web app offered from `/get-app/`. There is no App Store or Google Play version. | Astro 7, Preact islands, static output |
| [`api/`](api/README.md) | The server: public API (`/v1`, `/v2/reports`), admin API (`/admin/api`), the automation worker (collectors, monthly runs, newsletter draft, retention), database migrations and the seed data. | TypeScript, Hono on Node 22, PostgreSQL 17 |
| [`admin/`](admin/README.md) | The staff panel, served by the API at `/admin`. `npm run build:demo` builds the same panel on invented sample data for previews. | Preact, Vite |
| [`deploy/`](deploy/README.md) | Production setup: Docker Compose (API, worker, Caddy for HTTPS, nightly backup) for one server with a hosted PostgreSQL, and the scripts `setup.sh`, `update.sh`, `first-data.sh`. | Bash, Docker, Caddy |
| [`docs/`](docs/) | Documentation of every part; `docs/architecture/` holds the architecture record and the decision log (`DECISIONS.md`). | Markdown |
| `.github/workflows/ci.yml` | Continuous integration (see "Tests and checks"). | GitHub Actions |
| `netlify.toml` | Build settings and host redirects of the website. | Netlify |
| `CLAUDE.md` | The content rules of the website and the working rule on copy. Read it before changing any text. | — |

The three packages (`site`, `api`, `admin`) each have their own `package.json` and lockfile; there is no workspace at
the root.

Things that look like duplicates but are generated or synchronised on purpose:

- `api/instrument/report-instrument.json` is the copy of `site/src/content/survey/report-instrument.json`
  (`npm run sync-instrument` in `api/`; a test compares them).
- `api/src/experiments/studies/*.ts` are generated from `api/data/studies/*.json` (`npm run lab:sync-study`);
  `docs/STUDY-MODULE-*-TRANSLATIONS.md` from the same data (`npm run lab:translations-doc`).
- `admin/src/demo-roles.js` follows the roles of the API (`npm run roles:sync-demo`).
- `api/data/` holds the seed data a new server is loaded with (snapshots of November 2026 with their source checks).

## Run it locally

Node 22 is required. No database server is needed for development: the API can run on an embedded PostgreSQL (PGlite).

```bash
# 1. the API (http://localhost:8787)
cd api
npm install
cp .env.example .env                 # fill in HASH_SECRET and REPORT_ENCRYPTION_KEYS (the file explains how) and set
                                     # DATABASE_URL=pglite://./.pgdata
npx tsx --env-file=.env watch src/server.ts             # the API reads its settings from the environment; plain
                                                        # `npm run dev` does not read .env by itself
npx tsx --env-file=.env src/admin/create-admin.ts you@example.org "Your Name"
                                     # first admin account; run it while the API is stopped (PGlite allows one process)

# 2. the admin panel
cd ../admin
npm install
npm run dev                          # http://localhost:5180, proxies /admin/api to the API on :8787

# 3. the website (http://localhost:4321)
cd ../site
npm install
PUBLIC_API_BASE=http://localhost:8787 npm run dev
```

A new database is empty apart from the country list and the settings. `api/README.md` and `deploy/README.md` ("First
data load") list the commands that load the seed data. `docker compose up` in `api/` starts PostgreSQL, the API, the
worker and the admin panel together.

## Build

```bash
# The website build needs its feature profile named: PUBLIC_FEATURE_PROFILE=prelaunch (before the launch day) or
# launch. Without it the build stops (docs/ACTIVATION-CHECKLIST.md, "Feature profiles").
cd site  && PUBLIC_FEATURE_PROFILE=prelaunch npm run build        # website → site/dist (pages, sitemaps, redirects, sharing images, security headers,
                                 # checks), then the app build → site/app-dist
cd site  && PUBLIC_FEATURE_PROFILE=prelaunch npm run build:app    # the app build alone
cd admin && npm run build        # → admin/dist (served by the API when ADMIN_UI_DIR points to it)
cd admin && npm run build:demo   # → admin/demo-dist (sample data only; never deploy it as the real panel)
cd api   && npm run build        # → api/dist (the server image is built by api/Dockerfile from the repository root)
```

Production builds of the site call `https://api.aipolicy.ai` (`site/.env.production`); `PUBLIC_API_BASE` on the command
line points a build at another address. The site build fails if internal material, a broken internal link, a redirect
chain or a page that breaks the indexing rules reaches the output (`site/scripts/check-no-internal.mjs`,
`seo-check.mjs`).

## Tests and checks

```bash
cd api
npm run typecheck            # the server code
npm run typecheck:tests      # the server code, the tests and the scripts, with unused-symbol checks
npm run check:boundaries     # module-boundary rules
npm run check:secrets        # no credential in the repository
npm test                     # the whole suite on the embedded PostgreSQL (PGlite)
npm run test:pg              # the same suite on a throw-away real PostgreSQL server (needs local PostgreSQL binaries)
```

`docs/TESTING.md` describes the two database engines. The website and the admin panel have no unit tests; they are
covered by their build checks and by `api/scripts/admin-click-through.mts` (opens every admin page against the demo
build). CI (`.github/workflows/ci.yml`) runs on pushes to `main` and `transformation` and on pull requests: the secret
scan, the API type checks, boundary check, tests and dependency audit, both admin builds, and the website and app builds.

## Deploy

- **Website:** Netlify builds `site/` (`netlify.toml`: `npm run build`, publish `dist`). The build stops unless
  `PUBLIC_FEATURE_PROFILE` (`prelaunch` or `launch`) is set in Netlify's environment variables: no deployment can show
  the launch features by default (docs/ACTIVATION-CHECKLIST.md).
- **Server:** one Linux server with Docker runs the API, the worker, Caddy (HTTPS) and the nightly backup; the database
  is a hosted PostgreSQL. `bash deploy/setup.sh` installs and starts everything and prints a temporary admin password;
  `bash deploy/first-data.sh` loads the seed data once; `bash deploy/update.sh` installs a new version. Migrations are
  applied automatically at start.
- **Step by step, for the owner:** [`docs/LAUNCH-CHECKLIST.md`](docs/LAUNCH-CHECKLIST.md). **Engineer's reference:**
  [`deploy/README.md`](deploy/README.md). **Running it afterwards:** [`docs/OPERATIONS.md`](docs/OPERATIONS.md).

Nothing in this repository has run on a production server yet; the first-day checks are listed in `deploy/README.md`.

## Where to read more

| Topic | Document |
| --- | --- |
| How the parts fit together | `docs/ARCHITECTURE.md`, then `docs/architecture/` (current state, target, data model, automation, security, decisions) |
| Public API, keys, versioning, dictionaries, snapshots | `docs/API.md` (machine-readable: `GET /v1/openapi.json`) |
| Datasets and their rules | `docs/DATASETS.md`, `docs/INTELLIGENCE-HUB.md`, `docs/ALGORITHM-REGISTER.md`, `docs/INCIDENT-MAP.md`, `docs/REGISTRY.md` and one file per observatory |
| Monthly update of the databases; the newsletter | `docs/MONTHLY-UPDATE.md`, `docs/HUB-MONTHLY.md`, `docs/AIPOLICY-MONTHLY.md` |
| News | `docs/AIPOLICY-NEWS.md`, `docs/NEWS-SOURCES.md` |
| Research Lab and the two prepared studies | `docs/RESEARCH-LAB.md`, `docs/STUDY-MODULE-2.md`, `docs/STUDY-MODULE-3.md` |
| Admin panel, roles, configuration | `docs/ADMIN-CONTROL-CENTRE.md`, `docs/ROLES-AND-CONFIG.md` |
| Search engines and indexing rules | `docs/SEO-ARCHITECTURE.md` |
| Design tokens and components | `docs/DESIGN-SYSTEM.md` |
| Corrections | `docs/CORRECTIONS.md` |

## Known leftovers

- The newsletter was renamed from "Weekly" to "aipolicy Monthly" in everything a reader or an administrator sees. Inside
  the code the old name remains for now: the folder `api/src/weekly/`, the worker job `weekly`, the dataset id `weekly`
  and some file names in `admin/` and `site/`. The rename is planned for after publication.
- The install flow of the app on `/get-app/` and the admin page "App versions" are being finished.

## Content rules

Every public claim must stay inside what aipolicy can show today (pre-launch tense, "jurisdictions in scope" not
"countries tracked", sample data labelled, in-build features marked "in build", public corrections with a Changelog
entry). The rules are in [`CLAUDE.md`](CLAUDE.md). Website copy is never changed without the owner's approval.
