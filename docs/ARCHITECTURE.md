# aipolicy: architecture

This document explains how the parts fit together: the website and app, the API, the admin panel, the automation worker, and the AI layer behind AI Policy News, the Intelligence Hub and the monthly newsletter, aipolicy Monthly.

This page is the overview. The current, detailed description of the platform is `docs/architecture/` (start with
`current-state.md` and `DECISIONS.md`) and the document of each part (`docs/INTELLIGENCE-HUB.md`, `docs/DATASETS.md`,
`docs/AIPOLICY-NEWS.md`, `docs/AIPOLICY-MONTHLY.md`, `docs/MONTHLY-UPDATE.md`, …).

A plain-language guide to the admin panel and the schedule is published alongside this document (platform guide). Full source lists: `NEWS-SOURCES.md` and `POLICY-SOURCES.md`.

**The ground rule:** AI drafts and people decide. Nothing the crawler finds or the AI writes reaches the website, the app or a subscriber's inbox until a person on the team approves it.

## 1. The parts

```mermaid
flowchart LR
  subgraph Public
    S[Website<br/>site/ · Astro + Preact]
    A[App<br/>site/ built in app mode · installable web app]
  end
  subgraph Team
    ADM[Admin panel<br/>admin/ · Preact SPA at /admin]
  end
  subgraph Server
    API[API<br/>api/ · Hono · Node 22]
    W[Worker<br/>api/src/worker.ts]
    DB[(PostgreSQL)]
  end
  subgraph Outside
    WEB[Sources on the web<br/>157 curated + 196 country searches]
    AI1[OpenAI<br/>primary model]
    AI2[Anthropic Claude<br/>fallback model]
    SMTP[Mail provider]
  end
  S -- /v1/* --> API
  A -- /v1/* --> API
  ADM -- /admin/api/* cookie + 2FA --> API
  API --- DB
  W --- DB
  W -- polite crawling, robots.txt --> WEB
  W -- structured JSON only --> AI1
  W -. if the primary fails .-> AI2
  API --> SMTP
  W --> SMTP
```

| Part | Folder | What it does |
|---|---|---|
| Website | `site/` | Static Astro build. Interactive parts (report form, newsroom, country database, experiments) are Preact islands that call the API only when `PUBLIC_API_BASE` is set. Without it, they show labelled specimens or nothing, never invented data. |
| App | `site/` (`PUBLIC_APP=1`, output `site/app-dist/`) | The same pages built a second time in app mode, with a tab bar (Home, AI Bias, AI News, AI Hub, More), icons and a web app manifest: an installable web app offered from `/get-app/`. There is no App Store or Google Play version (owner decision of 25 Nov 2026). |
| API | `api/` | Public endpoints (`/v1/...`) and the admin API (`/admin/api/...`). Also serves the built admin panel at `/admin`. |
| Admin panel | `admin/` | The team's workspace, organised by the four arms. Roles: admin, analyst, editor, advisor. |
| Worker | `api/src/worker.ts` | Runs the schedule: collection, AI drafting, the Hub's and the datasets' monthly runs, re-checks, the draft of aipolicy Monthly after each monthly update, sending editions a person approved, and retention. |
| Database | PostgreSQL (PGlite for local development and tests) | One schema, migrations in `api/migrations/`. |

## 2. The four arms in the system

```mermaid
flowchart TB
  R[Registry<br/>bias reports, inbox] --> REP[(reports)]
  RS[Research<br/>experiments, survey, data export] --> EXP[(experiments)]
  IH[Intelligence Hub<br/>news, intelligence database, briefing] --> HUB[(news_stories · intel_records · briefings)]
  ADV[Advisory<br/>engagements] --> ENG[(engagements)]
  FW{{Firewall register}} -. blocks .-> ADV
  REP --> BR[aipolicy Monthly draft]
  EXP --> BR
  HUB --> BR
```

The firewall register sits between Research and Advisory: an organisation whose systems Research examines cannot become an Advisory client without a director's documented decision. Advisors never see why an engagement is held. Engagement lifecycle, conflict check and approvals: `docs/ADVISORY.md`.

## 3. Collecting: the source register

`api/news-sources.json` lists 157 sources by their homepage or newsroom page, on every continent:

| Kind | Count | Examples |
|---|---|---|
| Governments and regulators | 55 | ministries, data protection and competition authorities, AI offices |
| Parliaments, multilateral and standards bodies | 13 | UN, OECD, Council of Europe, ISO/IEC, CEN-CENELEC |
| Wires and established media | 40 | international wires and national newsrooms in every region |
| AI companies | 18 | OpenAI, Anthropic, Google DeepMind, Meta, Microsoft, NVIDIA, Mistral, Aleph Alpha, Qwen, DeepSeek… |
| Research, civil society, specialist outlets | 30 | institutes and watchdogs |
| Searches | 1 + 196 | GDELT world press, plus one GDELT discovery search per country (the US Federal Register search is counted with governments) |

Each source has a **tier** (1 primary or wire, 2 established newsroom, 3 specialist or discovery), a **purpose** (news, policy or both), a region and a country.

How a source is read (`api/src/news/ingest.ts`, `web.ts`):

1. **Discovery.** For a homepage or newsroom, the crawler looks for the RSS or Atom feed linked on the page. If there is none, it reads the page's list of articles.
2. **Politeness.** robots.txt is honoured for every request; at least 1.5 seconds between requests to one host (5.5 s for GDELT); conditional requests (ETag, Last-Modified); 15-second timeout; 5 MB cap.
3. **Safety.** Only public `http(s)` addresses; private and local network addresses are refused (SSRF guard).
4. **Health.** Every source starts as *not yet checked*. AI & automation in the admin panel shows which ones work, which fail and why, and lets an admin switch any of them off.

## 4. AI Policy News

```mermaid
flowchart LR
  C[Collect<br/>every 30 min] --> K[Group<br/>same event, 4 days]
  K --> SC[Rank<br/>tier, number of publishers,<br/>official source, freshness]
  SC --> RD[Read text<br/>robots.txt allowing]
  RD --> D[AI draft<br/>news-editor prompt]
  D --> G{Checks}
  G -->|quote not found word for word| X1[removed]
  G -->|number not in any source| X2[flagged]
  G --> DESK[News desk<br/>editor accepts, edits or rejects]
  DESK -->|accept| PUB[Website and app<br/>/v1/news]
```

- **Grouping.** Headlines about the same event from different publishers become one story (word-overlap ≥ 0.6 within 4 days), so readers get one item with several sources, not five near-duplicates.
- **Ranking.** Primary sources and wires score higher; so do stories reported by several independent publishers and stories with an official source. Low scores are not drafted.
- **Drafting.** The model gets the story's items and their text, plus our headlines from the last 14 days so it does not repeat itself. It can reject (not about AI, not news, promotional, duplicate, insufficient sourcing, no text) or write a headline, a two-sentence summary, one sentence on why it matters, classification, and the facts it relied on, each with a verbatim quote.
- **Checks** (`api/src/ai/grounding.ts`). Each quote must appear word for word in the source text, or it is removed. Each number in the headline and summary must appear in a source, or the story is flagged.
- **Five a day, no repeats.** The worker drafts from the highest-ranked story down and stops when 5 are ready (`news.edition` setting). A candidate overlapping a story drafted or published in the last 7 days is skipped before any AI call; the model also sees two weeks of headlines.
- **Articles and pictures.** Each story has a ~200-word body. Its picture is the photo the source published with the article (og:image, credited "Photo: publisher"); only when no source has one is an illustration generated (`gpt-image-2`, labelled "Illustration: AI-generated"). Editors can switch either way.
- **Decision.** Editors see the draft, the checks, the quotes and every source on the News desk, and accept, edit, redraft or reject. Only accepted stories are served by `/v1/news` and `/v1/news/:id` (the full story page on the website and in the app).

## 5. The Intelligence Hub (country database)

Replaced on 16 Nov 2026 by Intelligence Hub v2, documented in full in [INTELLIGENCE-HUB.md](INTELLIGENCE-HUB.md): a
PostgreSQL job queue, a multi-method crawler with change detection, an evidence-checked AI extraction stage, a
verification workspace, versioned records with restore and merge, and the public `/v1/intel` API behind the website's
`/intelligence-hub/` pages. The earlier policy desk and document library were migrated into it (migration 017); the
first Hub page's `/v1/hub/*` endpoints were removed on 26 Nov 2026 (the website had stopped calling them).

## 6. aipolicy Monthly (the newsletter)

Formerly the Weekly Briefing; monthly since the owner decision of 24 Nov 2026. Full description:
[AIPOLICY-MONTHLY.md](AIPOLICY-MONTHLY.md). The code keeps its old names (folder `api/src/weekly/`, worker job `weekly`).

```mermaid
sequenceDiagram
  participant W as Worker
  participant O as Owner / administrator
  participant S as Subscribers
  W->>W: a monthly update of all databases has finished and the owner has decided each database
  W->>W: draft the edition from what was published in the period (records, figures, the month's news)
  W->>W: checks: every item is public, every link and number comes from the published data
  W->>O: Today: "aipolicy Monthly draft ready — read, edit and publish" (e-mail notice only if e-mail is configured)
  O->>W: reads, edits (each save is a new version, checked again)
  O->>W: publishes: approves exactly that version and starts the send (or schedules it)
  W->>S: sends, one at a time, with one-click unsubscribe (RFC 8058)
```

- **Content.** Only what aipolicy already published in the period: per database its figures and its new and updated published records, published corrections, research outputs, the AI Policy News articles of the month and the Hub milestones due next. With AI paused (the default) the draft is made from fixed sentences and the records' own published fields; no prose is generated.
- **Nothing is sent by itself.** The worker drafts; it sends only an edition that a person approved and published or scheduled. There is no automatic sending, no countdown and no "send automatically" setting (owner decision of 25 Nov 2026; migration 265).
- **Approval.** Only an administrator can approve, send a test to themselves, publish, reopen or cancel. An edit removes an earlier approval.
- **Sending.** Confirmed subscribers only. Every copy carries a `List-Unsubscribe` header and a link to `/newsletter/unsubscribe/`. Sending is resumable: if it stops, pressing *Resume* sends only to those who have not received it.

## 7. The AI layer

`api/src/ai/llm.ts`

- **Order.** `AI_PROVIDER_ORDER` (default `openai,anthropic`). The first configured provider is tried; on an error, a timeout, a refusal or an answer that does not match the schema, the next one is tried.
- **OpenAI.** Responses API with a strict JSON schema. The model is whatever `OPENAI_MODEL` names.
- **Anthropic.** Messages API with structured output (`output_config.format`), effort `high`, and server-side fallback enabled. Default model `claude-opus-5-5` (`ANTHROPIC_MODEL` to change).
- **Structured output only.** Every call returns JSON matching a fixed schema, then re-validated with zod. Free text is never accepted.
- **Prompts** live in `api/prompts/*.md`, reviewed like code. Each prompt's version (a hash) is stored on every draft.
- **Usage log.** Every call is recorded in `ai_runs` (task, provider, model, tokens, time, error) and shown in AI & automation.
- **Off switch.** `AI_ENABLED=0`, or no keys: collection continues; drafting waits; nothing is published automatically either way.

## 8. The worker and the schedule

The jobs below are the list in `api/src/worker.ts` (`JOBS`); the admin panel's AI & automation page shows the same list.

| Job | When (UTC) | What |
|---|---|---|
| `news` | every 10 min | AIPolicy News: queue due source crawls (each source at its own frequency) and a cycle (at most every 20 min); crawl, assess, select, write, check |
| `news-publish` | every minute | publish scheduled articles that are due |
| `news-daily` | daily 19:40 | the Daily Briefing from the day's published articles |
| `news-discover` | daily 04:20 | suggest new sources from domains that keep reporting assessed stories |
| `hub` | every 5 min | Intelligence Hub job queue: crawl, process, embed (see INTELLIGENCE-HUB.md) |
| `hub-schedule` | every 30 min | queue due source crawls; bring in AI-policy news |
| `hub-recheck` | Sundays 04:15 | re-read official pages of published records |
| `hub-verify` | every 5 min | verification rechecks started in the admin panel that are too large for the web request |
| `hub-oecd` | monthly (first run after 04:45, 28 days apart) | import OECD.AI and the EC-OECD STIP Compass AI policies |
| `hub-discovery` | daily 03:05 | discover each country's sources (each country once a month) |
| `hub-coverage` | daily 02:15 | country coverage snapshot |
| `hub-monthly` | every minute | the Hub's monthly monitoring run: started once on the configured day and hour (settings `intel.monthly`, default day 1 00:00), then advanced step by step |
| `register-monthly` | every minute | Global Algorithm Register: queues the refresh on the Hub's monthly day and hour and carries out refreshes asked for in the admin panel; no AI |
| `incidents-monthly` | every minute | AI Incident Map: queues the monthly check on the Hub's monthly day and hour and carries out checks asked for in the admin panel; no AI, never publishes |
| `weekly` | every minute | aipolicy Monthly (the job keeps its old name): the draft after each finished monthly update run (and, if set, on a day of the month), requests from the admin panel, and sending editions a person approved (never without approval) |
| `invite` | every minute | e-mail invitations for studies launched with that option |
| `reader-alerts` | every hour | reader accounts: daily or weekly e-mail updates for followed countries and topics (published items only) |
| `pulse` | every other Monday 06:00 | Registry pulse: headline figures (aggregates only) |
| `sources-sync` | every hour | central source registry: keep the list of sources in step (no network, no AI) |
| `retention` | daily 03:30 | retention schedule; delete article text after 30 days, AI logs after 13 months |

A network outage never turns into "broken" links: the link checks of `incidents-monthly`, `register-monthly` and the
Hub's verification treat a host that cannot be reached at all (DNS, connection, time-out) as "could not be judged", and
a run that cannot reach more than 30% of the hosts it tried writes nothing and is recorded as failed with an error that
starts with `network:` (api/src/net-health.ts).

Each job takes a lock in the database, so two workers never run the same job, and records its run in `job_runs`. Admins can pause, resume or run any job from AI & automation. Run one job by hand: `npm run job -- news`.

## 9. Audience figures

`POST /v1/collect` counts one page view per page opened on the website or in the app (a few lines in `site/src/components/Beacon.astro`). No cookies and nothing stored on the device. Weekly and daily unique visitors are counted with a hash of connection + browser + a random salt for that week or day; salts are deleted after the period, addresses are never stored, bots are ignored. The admin Audience page shows visitors and views per week, top pages and stories, referrers, devices, web versus app, and the platform's own totals. There are no user accounts or payments yet, so paid versus unpaid is not available.

## 10. Security and privacy

- Admin sign-in: Argon2id passwords, two-step codes (TOTP), session cookie (HttpOnly, SameSite=Strict, path `/admin`), lockout after five failures, a custom header on every write, and an audit log of every action.
- Admin panel served with a strict Content-Security-Policy (no inline scripts or styles).
- Bias reports are encrypted at rest; narratives are destroyed at the end of their retention period. The Registry (form, triage, case handling, public statistics) is described in `REGISTRY.md`; the Experiments Lab (Research) in `RESEARCH-LAB.md`.
- The crawler stores article text for 30 days only, for drafting; headlines are kept 18 months.
- `internal/` is never copied into the site build, and the build checks that it was not.

## 11. Configuration

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | primary model (`gpt-6-luna`) |
| `OPENAI_IMAGE_MODEL` | illustrations when a story's sources have no photo (`gpt-image-2`) |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | fallback model (default `claude-opus-5-5`) |
| `AI_PROVIDER_ORDER` | `openai,anthropic` by default |
| `AI_ENABLED` | `0` to stop all AI calls |
| `PUBLIC_API_URL` | public address of the API, used in unsubscribe links |
| `PUBLIC_SITE_URL` | public address of the website |
| `CRAWL_HOST_GAP_MS` | minimum gap between requests to one host (default 1500) |
| `PUBLIC_API_BASE` (site build) | connects the website and app to the API |

Run locally: `docker compose up` in `api/` starts the database, the API (with the admin panel) and the worker.
