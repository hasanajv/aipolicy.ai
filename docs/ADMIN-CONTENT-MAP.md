# Admin content map: where each public page and section is managed

Written 1 Dec 2026 (owner request: "make sure whatever you do in the landing page and app, is well organized in admin panel
for management"). For each public page or section of the website and the app: where its **content** comes from and where
it is **managed**. "Developer" means the wording lives in a content file of the website (`site/src/content/…`) and is
changed by a developer after the owner approves it (CLAUDE.md working rule); the admin panel's **Configuration → Where
every other setting lives** lists these files too (`api/src/modules/config/registry.ts`, ELSEWHERE).

Admin panel addresses are the section names in the panel's menu (`admin/src/sections.jsx`).

## Home (`/`, app Home tab)

| Section | Content | Managed in |
|---|---|---|
| Hero: eyebrow, the aipolicy name, tagline words (Fair / Accountable / Explainable), platform sentence | `home.json` page.hero, kineticWords | Developer |
| Hero: the four arms, **their order**, one-liners and links | `home.json` page.hero.arms (order = order in the file) | Developer |
| Hero buttons "Explore Databases", "Explore Observatories" | `home.json` page.hero.primary / secondary | Developer |
| Hero phone: live scanner preview | `home.json` scanTicker, regTicker, page.engine (illustrative, labelled) | Developer |
| Hero phone buttons "Subscribe to aipolicy" / "Download aipolicy app" | `app-promo.json` newsletter, newsletterAria, download | Developer; the download itself: **aipolicy App → App versions** (upload, preview, make current, retire; downloads counted) |
| Ask aipolicy box under the hero | `arms/five-arms.json` ask | Developer; usage and allowances: **Cost Control Centre → Ask aipolicy usage**; behaviour: **Research Assistant** |
| "How aipolicy Works" (four arms) | `home.json` page.arms, workCycle | Developer |
| The Problem (named cases) | `home.json` cases (every card cites a public source, rule 6) | Developer; the full case list: **AI Incident Map** |
| Alignment section | `home.json` page.alignment | Developer |
| Priority sectors | `home.json` sectors, sectorCaseCounts | Developer |
| App Home figures strip | `home.json` page.hero.stats | Developer |

## Databases (`/databases/`, app Databases tab)

| Section | Content | Managed in |
|---|---|---|
| Page title and lede, "Report AI bias" button | `arms/five-arms.json` databases; `arms/databases.json` biasRegistry.report | Developer |
| **Which databases are listed** | `ds_datasets.public` (API); grouping in `arms/databases.json` cards.groups | **Sources & data quality → Datasets and snapshots** (read-only view); a change is a migration (developer, owner decides). A listed database missing from the groups appears under "Other databases" automatically |
| Counts, places, date of the data, next update, licence, addresses | Live: `GET /v1/datasets` and each database's public summary | **Each database's workspace** (records published through Approvals); **Monthly update schedule** (dates); licence: `ds_datasets` (migration) |
| Card wording (one-liners, count labels), "At a glance" wording | `arms/databases.json` cards | Developer |

## Advisory (`/advisory/`)

| Section | Content | Managed in |
|---|---|---|
| Page wording, services and their status (On request / In development), steps, firewall text | `arms/advisory.json` | Developer |
| Enquiries from "Send an enquiry" (contact form, "Advisory" preselected) | `contact_enquiries` | **Enquiries** (advisory filter: interest contains "Advisory"; "Open an engagement") |
| Engagements, conflict checks, approvals | `engagements`, firewall register | **Engagements → Engagements / Independence register** |

## About, Services, Alignment, Methodology, Contact

| Page | Content | Managed in |
|---|---|---|
| About | `about.json` (photos in `public/images/about/`) | Developer |
| Home: the architecture diagrams (mini in the hero, expanded under it) and About: "How aipolicy is built" | `architecture.json` (`diagram`, `about`, statuses, `databaseStatus`); figures live from the API | Developer |
| Services (`/services/`, "aipolicy" menu) | `services.json`, flow sentence from `home.json` page.arms.flow | Developer |
| Alignment | Retired 1 Dec 2026: one paragraph on About (`about.json` → `alignment`); `/alignment/` forwards to `/about/#alignment`. The old page and its wording are kept in `docs/retired/` | Developer |
| Methodology | `methodology.json` + `methodology.astro` | Developer |
| Contact | `ContactPage.jsx` (hardcoded wording), messages to **Enquiries** | Developer (wording); **Enquiries** (messages) |

## aipolicy monthly (newsletter)

| Item | Content | Managed in |
|---|---|---|
| Sign-up wording (footer, News & Publications, AI Policy News, /newsletter/, app AI News tab) | `monthly.json` (one text for every form) | Developer |
| Sign-up endpoint (double opt-in) | `POST /v1/subscriptions` via `site/src/lib/monthly.js` | — |
| Subscribers, where they signed up, unsubscribes | `subscriptions` (source `footer:<page>`, `monthly:<page>`, `monthly-c:<page>`) | **aipolicy Monthly → Subscribers** ("Where people signed up") |
| Editions (drafted, approved, sent; the public archive) | `GET /v1/newsletter/editions` | **aipolicy Monthly → Editions and sending**; settings and prompts: **aipolicy Monthly → Settings**; delivery: **E-mail delivery** |

## News & Publications (`/news/`, `/publications/`, app AI News tab)

Owner request of 1 Dec 2026: one arm, two front pages, one switch. The menu item opens `/news/`.

| Section | Content | Managed in |
|---|---|---|
| Shared masthead "aipolicy News & Publications" with the News \| Publications switch (news pages, `/publications/`, app AI News tab) | `news/news-publications.json` masthead (DRAFT); component `components/news/NpSwitch.jsx` | Developer |
| News page: articles, sections, regions, search, Daily Briefing | Published articles (`GET /v1/news/*`) | **AI Policy News** (newsroom: stories, sources, settings) |
| News page: the day's top AI stories (no AI) while no article is published; archive `/news/digest/` | `news_digests`, `news_digest_items` (approved days only); wording `news/news-publications.json` digest (DRAFT) | **AI Policy News → Daily runs** ("Approve today's five", per-item reject with a reason; auto-publish: Super Administrator only, off) |
| News page: "From our publications" rail (latest issue, latest report or brief) | `GET /v1/newsletter/editions`, `GET /v1/research/outputs`; wording `news/news-publications.json` rail (DRAFT) | Issues: **aipolicy Monthly → Editions and sending**; reports: **Drafts & library** |
| Publications page: latest-news strip, latest issue cover, earlier issues, reports and briefs | `arms/publications.json` (DRAFT); live data as above | Developer (wording); issues: **aipolicy Monthly**; reports: **Drafts & library** |
| Empty states ("Meanwhile: the day's top AI stories · global AI developments in the Intelligence Hub") on the news page, Daily Briefing, aipolicy monthly archive and cover | `news/news-publications.json` next (DRAFT) | Developer |
| "What changed this month" on the Publications page | Shown only once a `/what-changed/` page exists (`arms/publications.json` whatChanged) | Developer |

## Header, footer, app tabs

| Item | Content | Managed in |
|---|---|---|
| Main menu, "aipolicy" menu, footer columns and blurb, legal links | `navigation.json` | Developer |
| Pricing link (shown only when listed) | `arms/five-arms.json` pricing.listed | Developer (owner decides); plans and prices: **Commerce** |
| App tab bar, app More page | `app.json`, `AppTabBar.astro` | Developer |
| Public API link in the footer | `api-docs.json` listing.listed | Developer; keys and usage: **Public API** |

## Other public content with its own admin area

| Public content | Managed in |
|---|---|
| AI Policy News (`/news/`, app AI News) | **AI Policy News** (stories, sources, settings; the daily top stories: **Daily runs**) |
| Observatories | **Sources & data quality → All observatories**; observatory items through their workspaces |
| Database records and their pages | Each database's workspace; **Everything to review**; **Update approvals** |
| Research Lab studies | **Research Lab studies** |
| Research library, drafts | **Drafts & library** |
| Corrections and responses | **Everything to review → Corrections and responses** |
| Reader accounts | **Reader accounts** |
| Visitor counts | **Audience** |

## Not manageable in the panel (by design)

The wording of every page stays in the content files so that each change is reviewed and approved before publication
(CLAUDE.md). The panel shows where each file is (Configuration → Where every other setting lives). Moving page wording
into the database would bypass that approval step; it is not proposed.
