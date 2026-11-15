# aipolicy: architecture

This document explains how the parts fit together: the website and app, the API, the admin panel, the automation worker, and the AI layer behind AI Policy News, the country database and the Weekly Briefing.

A plain-language guide to the admin panel and the schedule is published alongside this document (platform guide). Full source lists: `NEWS-SOURCES.md` and `POLICY-SOURCES.md`.

**The ground rule:** AI drafts and people decide. Nothing the crawler finds or the AI writes reaches the website, the app or a subscriber's inbox until a person on the team approves it.

## 1. The parts

```mermaid
flowchart LR
  subgraph Public
    S[Website<br/>site/ · Astro + Preact]
    A[App<br/>app/ · Capacitor wrapper of the same pages]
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
| App | `app/` + `site/` (`PUBLIC_APP=1`) | The same pages, built for the app shell, with a tab bar (Home, AI Bias, AI News, AI Hub, More). |
| API | `api/` | Public endpoints (`/v1/...`) and the admin API (`/admin/api/...`). Also serves the built admin panel at `/admin`. |
| Admin panel | `admin/` | The team's workspace, organised by the four arms. Roles: admin, analyst, editor, advisor. |
| Worker | `api/src/worker.ts` | Runs the schedule: collection, AI drafting, the daily country pass, re-checks, the Monday briefing draft, sending approved briefings, and retention. |
| Database | PostgreSQL (PGlite for local development and tests) | One schema, migrations in `api/migrations/`. |

## 2. The four arms in the system

```mermaid
flowchart TB
  R[Registry<br/>bias reports, inbox] --> REP[(reports)]
  RS[Research<br/>experiments, survey, data export] --> EXP[(experiments)]
  IH[Intelligence Hub<br/>news, country database, briefing] --> HUB[(news_stories · hub_documents · briefings)]
  ADV[Advisory<br/>engagements] --> ENG[(engagements)]
  FW{{Firewall register}} -. blocks .-> ADV
  REP --> BR[Weekly Briefing data pack]
  EXP --> BR
  HUB --> BR
```

The firewall register sits between Research and Advisory: an organisation whose systems Research examines cannot become an Advisory client without a director's documented decision. Advisors never see why an engagement is held.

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

## 5. The country database

```mermaid
flowchart LR
  subgraph Daily 02:15 UTC
    G1[Collect official + press + 196 country searches] --> G2[Group items by country]
    G2 --> G3[Read text]
    G3 --> G4[AI extraction<br/>policy-extractor prompt]
    G4 --> V{Verify each field}
    V -->|quote not found| F1[field removed]
    V -->|date year not in quote| F2[field removed]
    V -->|only non-official sources| F3[needs an official source]
    V --> PD[Policy desk]
  end
  PD -->|approve, with official link if needed| DB[(hub_documents)]
  DB --> PUBH[Intelligence Hub<br/>website and app]
  subgraph Weekly, Sundays
    RV[Re-read each official page] -->|text changed| G4
    RV -->|unchanged| ST[stamp: source last checked]
  end
```

- **Coverage.** All 193 UN member states, plus Taiwan, Palestine and the Holy See, the EU and an *International* entry for multilateral instruments: 198 in total. Names come from ISO 3166 data, not typed by hand.
- **What an entry holds.** Title (English and original), type (regulation, bill, draft, executive order, strategy, guidance, code of practice, standard, consultation, enforcement action, court decision, institution, policy statement), stage (proposed, in negotiation, published, enacted, in force, amended, repealed, withdrawn), binding or not, authority, introduced/adopted/in-effect dates, next milestone, summary, topics, all sources (official ones marked), a history of stage changes, and when its official page was last checked.
- **Field by field.** The model must give a verbatim quote for every field it fills. A field whose quote cannot be found is emptied before anyone sees it. A date survives only if its year is inside a verified quote.
- **Official sources.** A proposal backed only by press coverage cannot be approved until the reviewer adds the official page.
- **Honest gaps.** A country without entries is shown as *not yet covered*, never as having no AI rules.
- **Public API.** `GET /v1/hub/countries` (every country with counts) and `GET /v1/hub/countries/:code` (entries, sources, history). The website and the app's AI Hub show them as an interactive map of tiles, coloured by number of entries, with search, region and status filters and a details panel.

## 6. The Weekly Briefing

```mermaid
sequenceDiagram
  participant W as Worker
  participant AI as AI model
  participant E as Editor
  participant A as Admin
  participant S as Subscribers
  W->>W: Monday 05:00 UTC: build the data pack for last week
  W->>AI: briefing-writer prompt + data pack
  AI-->>W: title, summary, sections, coming-up, citations
  W->>W: checks: every citation exists, every paragraph cited, every number in the pack, length
  W->>A: e-mail: "awaits your approval"
  E->>W: edits text (draft only)
  A->>W: approves (default send time Monday 08:00 UTC, or at once if later)
  W->>S: sends, one at a time, with one-click unsubscribe (RFC 8058)
```

- **Data pack.** Only what the institute already published that week: accepted news stories (N), approved country-database changes and milestones due in the next 30 days (P), studies open to the public with response counts (R), published Registry statistics by sector (G), week-on-week trends in what we published and collected (T), and Intelligence Hub coverage (H). Nothing else.
- **Length.** Two to three pages: 900 to 1,500 words. The checks flag anything under 800 or over 1,700 words.
- **Approval.** Only an admin can approve, send a test to themselves, send, reopen or cancel. Approved issues are locked against edits.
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

| Job | When | What |
|---|---|---|
| `news` | every 30 min | collect news sources, group, rank, draft, check |
| `policy` | daily 02:15 UTC | collect policy sources and country searches, extract, verify |
| `reverify` | Sundays 04:15 UTC | re-read official pages of published entries |
| `briefing` | Mondays 05:00 UTC | draft last week's newsletter, e-mail admins to approve |
| `send` | every minute | send approved briefings whose time has come |
| `retention` | daily 03:30 UTC | retention schedule; delete article text after 30 days, AI logs after 13 months |

Each job takes a lock in the database, so two workers never run the same job, and records its run in `job_runs`. Admins can pause, resume or run any job from AI & automation. Run one job by hand: `npm run job -- news`.

## 9. Audience figures

`POST /v1/collect` counts one page view per page opened on the website or in the app (a few lines in `site/src/components/Beacon.astro`). No cookies and nothing stored on the device. Weekly and daily unique visitors are counted with a hash of connection + browser + a random salt for that week or day; salts are deleted after the period, addresses are never stored, bots are ignored. The admin Audience page shows visitors and views per week, top pages and stories, referrers, devices, web versus app, and the platform's own totals. There are no user accounts or payments yet, so paid versus unpaid is not available.

## 10. Security and privacy

- Admin sign-in: Argon2id passwords, two-step codes (TOTP), session cookie (HttpOnly, SameSite=Strict, path `/admin`), lockout after five failures, a custom header on every write, and an audit log of every action.
- Admin panel served with a strict Content-Security-Policy (no inline scripts or styles).
- Bias reports are encrypted at rest; narratives are destroyed at the end of their retention period.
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
