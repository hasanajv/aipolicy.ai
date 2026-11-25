# SEO architecture: Stage 1 audit and Stage 2 plan (24 November 2026)

Owner's brief: `docs/architecture/SEO-BRIEF-2026-11-24.md`. Lead's boundaries: `docs/architecture/DECISIONS.md`
("SEO programme", 24 Nov). The content rules in `CLAUDE.md` stay binding.

Parts 1 and 2 were written read-only on code. Implementation status per work package: **Part 4** (WP-1, WP-2 and WP-3
built on 24 Nov 2026; WP-4 to WP-8 built on 24 Nov 2026 without any visible text change: the wording items are in
`SEO-APPROVAL-PACK-2026-11-24.md` (owner\'s report archive, outside this repository)). Validation: **Part 5**.
Every title, description and H1 below is a **proposal**. Changing site copy needs the owner's approval
("Never change site copy without asking me first"), so Stage 4 turns the keyword map into an approval pack before
any visible text changes. Every factual claim on a page keeps its source, and pre-launch tense ("in development",
"in build") stays in every proposed text.

---

## Part 1. Stage 1 audit

### 1.1 How the audit was done
- I read `site/astro.config.mjs`, `BaseLayout.astro`, `NewsLayout.astro`, the section shells (`HubShell`,
  `IncidentShell`, the observatory shells), all 129 page files, `public/robots.txt`, `scripts/security-headers.mjs`,
  `scripts/og-images.mjs`, `netlify.toml`, the API's public routes (`api/src/routes/*.ts`, `app.ts`), its publication
  filters and the Caddyfile that `deploy/setup.sh` writes.
- I built the site to a scratch folder with `astro build --outDir …` and no API reachable. That matches a build where
  the API is down, and the static HTML of dataset pages is the same either way, because only the news pages fetch data
  at build time. A Python script then crawled the 329 built pages: titles, descriptions, H1s, canonicals, OG, JSON-LD,
  image alt and sizes, noindex, sitemap contents, internal links and word counts.
- I ran Lighthouse 12.8.2 (headless Chromium, mobile emulation, simulated throttling, gzip on) on six pages.
- The build folder was deleted afterwards.

### 1.2 What exists today

| Area | Finding |
|---|---|
| Framework | Astro 7 (static output, `trailingSlash: 'always'`), Preact islands (77 `client:load`, 22 `client:idle`, 2 `client:visible`). A second build with `PUBLIC_APP=1` makes the app build (`site/app-dist`, the installable web app; the Capacitor shell was removed on 26 Nov 2026). |
| Hosting | The website is on Netlify (`netlify.toml`, `_headers` written by `scripts/security-headers.mjs`, no `_redirects`). The API and admin panel run on Hetzner behind Caddy (`api.aipolicy.ai`, optional `admin.aipolicy.ai`). The database is Supabase. |
| Rendering | Every page is SSG HTML. **Data, though, is CSR**: Intelligence Hub, Incident Map, observatory, Register and country pages ship a shell that says "Loading…", and the island fetches `/v1/...` in the browser. The exceptions are the news pages (`/news/`, sections, regions, `/news/<slug>/`), which use `buildFetch` to pull from the API at build time. |
| Record pages | 14 templates take the record in the query string (`record/?id=`, `case/?id=`, `system/?id=`, `institution/?id=`, `sector/?code=`, `country/?code=`, `organisation/?id=`, `indicator/?id=`, `jurisdiction/?code=`, `output/?slug=`). All are `noindex`, and their canonical is the bare template path. **No dataset record can be indexed today.** |
| Sitemap | `@astrojs/sitemap` with a long regex exclusion filter. 287 URLs, one chunk (`sitemap-0.xml`), no `lastmod`. The Google News sitemap (`/v1/news/sitemap.xml`, last 48 hours) lives on `api.aipolicy.ai` and is not referenced from `aipolicy.ai/robots.txt`. |
| robots.txt | `Allow: /`, `Disallow: /auth/`, sitemap index line. |
| Metadata | `BaseLayout` writes title, description, robots noindex, OG (title, description, type, url, image, size), `twitter:card`/`twitter:image`, canonical (pathname only, so query strings are always dropped) and a per-page OG card made by `og-images.mjs` (250 PNGs). It does not write `og:site_name`, `og:locale`, `twitter:title` or `twitter:description`. |
| Structured data | **Only `/news/<slug>/` has JSON-LD** (NewsArticle). There is no Organization, WebSite, BreadcrumbList or Dataset markup anywhere. |
| Canonicals | Consistent with the trailing slash on all 287 indexable pages (0 mismatches). http goes to https (Netlify and HSTS preload). www: no rule in the repo, so it depends on Netlify's domain settings. `*.netlify.app` serves a full duplicate of the site. |
| Images | Few content images, and all have `alt`. Two images on `/about/` have no `width`/`height`. |
| Fonts | Self-hosted with fontsource: Sora 400–800 (5 weights) and Space Grotesk 500/700. Sora 400 and 700 are preloaded. |
| Public vs private | `account`, `auth`, newsletter tokens, report status, search, experiments and `app/*` are mostly noindex. Accounts, drafts and unpublished records are never in the HTML. The API serves only `state = 'published'` rows. |
| Publishing | Each dataset is published by a person in the admin (`state = 'published'`, plus verification fields). News already asks for a site rebuild through `SITE_REBUILD_HOOK`, throttled to once per 10 minutes, but `LAUNCH-CHECKLIST.md` §5.4 currently says *not* to set the hook (Netlify build minutes). |

### 1.3 Crawl numbers (built HTML)
- 329 pages: 287 indexable, 42 noindex. The sitemap lists 287 URLs. No broken internal links.
- 200 country pages (`/intelligence-hub/countries/<slug>/`) are all in the sitemap. Each is an identical shell (H1 =
  country name, then "Loading…"), and the profile loads only in the browser. The research snapshot has about
  401 instruments over about 120 jurisdictions, and 47 of those jurisdictions have one instrument or fewer. **About 80
  country pages would have no records at all**, and the description of `/intelligence-hub/countries/` says so ("a
  profile with few or no records means…").
- 44 indexable pages show "Loading…" without JavaScript, including `/intelligence-hub/`, `/regulations/`,
  `/policies/`, `/registry/`, `/registry/incident-map/` and the Register pages.
- Two noindex pages are in the sitemap: `/intelligence-hub/algorithm-register/country/` and `/system/`. The regex
  filter misses them.
- Two pages are indexable but not in the sitemap: `/auth/` (also blocked in robots.txt, so Google can index the bare
  URL without seeing any noindex) and `/newsletter/edition/` (0 H1s, same title and description as `/newsletter/`).
- `/alignment/` has no meta description and no `og:description`. Its title is a placeholder (a TODO in the file).
- 15 titles are over 60 characters (long country names, `/governance-implementation/codebook/`,
  `/intelligence-hub/countries/international/` at 81). 84 descriptions are outside 70–165 characters: the region pages
  are about 45, and `/intelligence-hub/` is 340.
- 24 indexable pages have fewer than 250 words of server HTML: the news sections and regions (no API at build here),
  `/imprint/`, `/in-the-news/`, `/research/library/`, `/research-assistant/` and the Register sources and changes
  pages.
- Brand casing is inconsistent: "aipolicy" in titles, "AIPolicy News", and "AIPolicy" in the owner's brief.
- The home page's H1 is "FairAI, for all." and its title is "aipolicy — AI accountability & policy intelligence".
  Neither carries a core keyword. The home description and `/about/` still say "A Swiss-based research project",
  which the owner's 24 Nov home introduction supersedes.

### 1.4 Lighthouse (mobile, simulated throttling, gzip; no API data)

| Page | Perf | A11y | BP | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 90 | 100 | 96 | 92 | 2.0 s | 0 | **360 ms** |
| `/registry/` | 98 | 100 | 96 | 92 | 2.0 s | 0 | 0 ms |
| `/intelligence-hub/` | 99 | 96 | 96 | 92 | 1.7 s | 0.033 | 50 ms |
| `/intelligence-hub/countries/switzerland/` | 99 | 100 | 96 | 92 | 1.7 s | 0.01 | 0 ms |
| `/registry/incident-map/` | 99 | 100 | 96 | 92 | 1.8 s | 0.002 | 70 ms |
| `/news/` | 99 | 100 | 96 | 92 | 1.8 s | 0.004 | 0 ms |

- SEO 92 everywhere comes from one failure, "Links do not have descriptive text": the cookie notice's "Learn more"
  link, which is on every page.
- Best practices 96 is console errors (the API was unreachable in this run).
- On `/` and `/news/` the **LCP element is the cookie-notice text**, not page content.
- These scores are a floor for layout and a ceiling for data pages. With live data, every CSR island loads content
  after first paint, so LCP moves to the data and CLS risk rises (`/intelligence-hub/` already shows 0.033 with empty
  data).
- Home TBT: the document's main-thread time is dominated by the inline "justify" script in `BaseLayout`. It calls
  `getComputedStyle` on every paragraph and descendant, and re-runs on every DOM mutation through a
  `MutationObserver`. That forces layout repeatedly and is the most likely INP risk on data-heavy pages. The home
  island (`HomePage`, 27 KB) is the second cost.
- Largest JS chunks (gzip): ExperimentRunner 20 KB, three shared `lib` chunks of 14–18 KB, IncidentDashboard 11 KB,
  ReportForm 12 KB, CountryProfile 9 KB, RecordPage 8 KB. These are acceptable. The bigger performance win is to stop
  fetching data in the browser, not to split code further.

### 1.5 Top 15 issues (ranked by impact)
1. **No dataset record can be indexed.** Every record lives at `…/record/?id=` with noindex and a shared canonical. The
   core asset (incidents, laws, observatory records, Register systems) is invisible to search and to AI answer
   engines.
2. **Key content is client-rendered.** 44 indexable pages, including the main Hub, Bias Registry and Incident Map pages
   and every list, ship "Loading…" without JS. Crawlers that do not run JS (most AI crawlers, Bing in part) see no
   data, and lists give crawlers no path to records.
3. **About 80 empty country pages, and 200 template-identical ones, are in the sitemap.** This is thin and
   near-duplicate content at scale, against brief §5 and §10.
4. **No structured data** apart from NewsArticle: no Organization, WebSite, BreadcrumbList or Dataset, even though every
   dataset already has a licence and citation in `/v1/datasets`.
5. **The sitemap is built by a regex blacklist** and already leaks two noindex pages. It has no `lastmod` and no split
   by type, and it does not update when a record is published, because records are not in it at all.
6. **The Google News sitemap is on another host** (`api.aipolicy.ai`) and is not referenced from `aipolicy.ai`.
   Fresh articles are discoverable only through the page sitemap after a rebuild, and the rebuild hook is switched off.
7. **No rebuild on publication.** News works around this with a JS forward from the 404 page to `/news/article/?slug=`,
   which returns HTTP 404 first. Any static record page would have the same freshness gap.
8. **Titles, H1s and descriptions miss the core terms** ("AI policy", "AI governance", "AI regulation", "AI bias"):
   the home H1 is "FairAI, for all.", 84 descriptions are outside the useful length, and `/alignment/` has none. Brand
   casing is inconsistent.
9. **No breadcrumbs, and internal links go to query URLs**: country to record, record to record, and lists. Link
   equity flows to noindex templates.
10. **Duplicate hosts are not controlled.** `aipolicy.netlify.app` mirrors the site, www handling is not in the repo,
    and `api.aipolicy.ai` and the admin domain send no `X-Robots-Tag`, so JSON and the admin login can be indexed.
11. **Wrong indexing controls in places.** `/auth/` is blocked by robots.txt (so it is indexable URL-only) instead of
    being noindex and crawlable. `/newsletter/edition/` is indexable with 0 H1s and duplicate metadata.
    `/intelligence-hub/profiles/country/?code=` duplicates the country pages.
12. **Main-thread cost and INP risk** from the justify `MutationObserver` script on every page (home TBT 360 ms). The
    cookie notice is the LCP element on first visit.
13. **Social metadata is incomplete**: no `og:site_name`, `og:locale`, `twitter:title` or `twitter:description`. The
    NewsArticle publisher logo is a 180 px touch icon with no size.
14. **Trust signals exist but are not linked or marked up.** Methodology, corrections, imprint, privacy and per-dataset
    methodology pages exist. There is no "editorial standards" page, no author or Person data (correctly, because
    names are not public), and no `dateModified` on dataset pages. The verified, partially verified and unverified
    distinction exists in the API but is not exposed in metadata.
15. **Measurement is not set up.** There is no Search Console or Bing verification. Analytics must stay cookie-free
    (lead's boundary b), so Search Console and Bing are the only external tools.

---

## Part 2. Stage 2 architecture

### 2.1 Information architecture: brief URLs mapped onto existing ones
Principle: **keep the existing URLs.** They are linked from the app, the newsletter and the API (`page_url`,
`recordUrl`). The brief's suggested URLs become either the existing page or an optional 301 alias. No URL is renamed,
so no migration chain is needed.

| Brief's URL | Serves the intent | Decision |
|---|---|---|
| `/` | brand, "AI policy", "global AI governance" | Keep `/`. |
| `/ai-governance/` | "AI governance", "global AI governance" | **New DRAFT pillar** `/ai-governance/`, unlisted and noindex until the owner approves its wording. It is the only new topic hub that adds value: "governance" spans the Hub, the Governance Implementation Observatory, International governance and Standards, and no single existing page covers that range. It contains no new claims, only sourced counts and links into the databases. |
| `/ai-regulation/` | "AI regulation around the world" | Existing `/intelligence-hub/law-and-standards/`. Optional 301 alias `/ai-regulation/` → there. |
| `/ai-bias/` | "AI bias", "algorithmic discrimination", "report AI bias" | Existing `/registry/` (the owner's "AI Bias page"). Optional 301 alias. |
| `/ai-incidents/` + incident pages | "AI incidents", "AI incident database" | Existing `/registry/incident-map/`. Cases at **`/registry/incident-map/case/<id>/`** (new static pages, see 2.4). Optional 301 alias `/ai-incidents/`. |
| `/countries/<country>/` | "AI regulation in <country>" | Existing `/intelligence-hub/countries/<slug>/`. Optional 301 `/countries/*` → `/intelligence-hub/countries/:splat`. `/intelligence-hub/profiles/country/?code=` stays noindex and its canonical points to the country page. |
| `/news/` | news | Keep `/news/<slug>/` (already permanent). |
| `/research/` | research | Keep `/research/`. Library outputs at **`/research/output/<slug>/`** (static). |

**Record URL rule (all datasets).** The path URL is the existing template path plus a stable key:
`/intelligence-hub/record/<key>/`, `/registry/incident-map/case/<id>/`, `/enforcement/record/<id>/` (and the same for
impact-assessments, evaluations, standards-implementation and accountability),
`/governance-implementation/indicator/<id>/`, `/governance-implementation/jurisdiction/<code>/`,
`/intelligence-hub/institution/<id>/`, `/intelligence-hub/sector/<code>/`, `/research/output/<slug>/`.

Keys are lowercased and never reused. Incident and observatory ids (`IM-84F9D6`) are already short and stable. Hub
records have UUIDs, so WP-B adds an immutable `public_key` (a slug of title and country, fixed at first publication,
with a redirect row written if it is ever changed by hand).

The query templates stay, as live fallbacks for the app and for records published after the last build. For every
built record, Netlify `_redirects` sends `?id=` to the path URL (`/enforcement/record/ id=:id /enforcement/record/:id/
301`, generated per id, never as a wildcard, so unbuilt ids still reach the live template).

The 301 aliases are optional and need the owner's yes. Each one is a single hop, and nothing links to them internally.

### 2.2 Indexing-eligibility rules
One function per dataset in the API (`api/src/modules/seo/eligibility.ts`) decides **eligible**: a static page, in the
sitemap, `index,follow`. **Built but not eligible** means a static page with `noindex,follow` that is not in the
sitemap: users can open it and links are followed. **Excluded** means no public page. The build reads the decision; it
never decides by itself. Every rule below also requires `state = 'published'`, not deleted, and passing the 24 Nov
source audit (records that fail it leave publication anyway).

| Dataset | Eligible when | Otherwise |
|---|---|---|
| Incident Map (`im_cases`) | published; all `REQUIRED_FIELDS` present; `summary` and `what_the_system_did` together ≥ 300 characters; ≥ 1 source with a URL; evidence grade A, B or C (all are person-checked); when the legal status is pending or alleged, `subject_position` is present and the page shows "unproven" (content rule 6); `deployer_type` is not a private individual; not merged (merged → 301 to the surviving case) | built noindex if published but short; excluded if unpublished (a noindex tombstone only if a public correction exists) |
| Law & Standards (`intel_records`) | published, not merged; `verification` in the *verified* group (`verified_primary`, `verified_multiple`); title, country, kind, status and ≥ 1 source URL; summary ≥ 120 characters | `partially_verified` / `not_verified`: built noindex with the verification label shown; it becomes eligible automatically once the verification engine records a verified outcome |
| Observatories ×6 (`obs_records`) | published (PUB); title, country, date, summary ≥ 120 characters; `official_source_url` or `sources_count` ≥ 1; the record's public fields pass the 50% rule set for the finishing package (no record page made only of empty fields) | built noindex |
| Governance Implementation | indicator: approved, with ≥ 1 confirmed observation. Jurisdiction: ≥ 3 confirmed observations. Never a score. | built noindex |
| Hub institutions / sectors | institution: published with ≥ 1 linked published record and a description. Sector: ≥ 3 published records. | built noindex |
| Algorithm Register (`algo_systems`, 9,821) | **Phase 1: register-country pages only** (`/intelligence-hub/algorithm-register/country/<code>/`, 48 countries, aggregate and sourced). Individual systems mostly copy official registers' text, which would be duplicate content and is subject to third-party licences. **Phase 2 (owner decision):** a system is eligible only if its source licence allows reuse, aipolicy's own coding (policy area or function with its basis) is present, the English description is ≥ 150 characters, and it is not flagged as a possible duplicate. | systems stay on the live `?id=` template |
| Country profiles (200) | ≥ 1 *eligible* Law & Standards record, **or** ≥ 3 eligible items across datasets (incidents, observatory records, register systems, developments, commitments) | **built noindex,follow, not in the sitemap**: about 80 pages today. They become indexable automatically when data arrives. |
| News | `status = 'published'`, has a slug (already the rule) | — |
| Research outputs | the library rule (admin-published, classified Public, status published or completed) and an abstract or summary ≥ 150 characters | built noindex |
| Bias Registry reports | **never.** Only the aggregate pages, after `REGISTRY_PUBLIC_MIN` is reached | — |
| Corrections records, experiments, accounts, search, newsletter tokens, app pages | never indexed (noindex; corrections stay public and crawlable) | — |
| News sections and regions | always indexable (category landing pages); `noindex` while a section has fewer than 3 articles | — |

**Duplicate handling.** A merged record gets a 301 to the record that survives (generated into `_redirects` from
`merged_into`). Two eligible records with the same normalised title and country are a dedup review item, and the
second one is held back as noindex until a person decides. **Thin-page guard:** the build fails if an eligible page
renders fewer than 120 words of record content.

### 2.3 Keyword-to-page map (proposals, owner approval needed for visible text)
"AIPolicy" is written as in the brief. The brand casing (aipolicy or AIPolicy) is owner decision D1. Titles are kept
to 60 characters or fewer where possible, and descriptions to 140–160. Every text keeps the pre-launch tense.

| Page | Primary / secondaries | Intent | Title | Description (draft) | H1 |
|---|---|---|---|---|---|
| `/` | AI policy / global AI governance, AI policy research, AI governance platform | navigational / informational | AIPolicy \| Global AI Governance, Policy and Research Intelligence | Built from the owner's 24 Nov home introduction: a global platform for AI governance, alignment and research, with open, sourced databases on AI law, incidents and public-sector AI, in development. | Keep the owner's hero line and add a visually quiet keyword H1? **No: one H1.** Proposal: H1 "AI governance, alignment and research" with "FairAI, for all." as the visual motto (owner decision) |
| `/ai-governance/` (DRAFT) | AI governance / global AI governance frameworks, AI governance research | informational | Global AI Governance: Laws, Institutions and Implementation \| AIPolicy | Sourced counts and links only, wording for approval. | Global AI governance |
| `/intelligence-hub/` | AI policy intelligence / AI governance database, AI policy database | informational | AI Policy Intelligence Hub: Open AI Governance Databases \| AIPolicy | shortened from the current 340 characters | AIPolicy Intelligence Hub |
| `/intelligence-hub/law-and-standards/` | AI regulation around the world / AI law database, AI legislation, AI standards | informational | AI Regulation Around the World \| AIPolicy | A source-based database, in development, of AI laws, regulations, strategies and standards across 100+ jurisdictions in scope. | AI regulation around the world: law and standards database |
| `/intelligence-hub/regulations/` | AI laws and regulations / AI legislation by country, AI bills | informational | AI Laws and Regulations by Country \| AIPolicy | existing text, shortened | AI laws and regulations |
| `/intelligence-hub/policies/` | national AI strategies / AI policy frameworks | informational | National AI Strategies and Policies \| AIPolicy | existing text | National AI strategies and policies |
| `/intelligence-hub/atlas/` | AI regulation map / AI law world map | informational | World Map of AI Regulation and Strategies \| AIPolicy | existing text | World map of AI governance |
| `/intelligence-hub/international/` | international AI governance / AI treaties, Council of Europe AI convention | informational | International AI Governance and Agreements \| AIPolicy | existing text | International AI governance |
| `/intelligence-hub/developments/` | AI regulation news / AI governance developments | news-informational | AI Governance Developments, Dated and Sourced \| AIPolicy | shortened | Global AI governance developments |
| `/intelligence-hub/countries/` | AI regulation by country | navigational | AI Regulation by Country: 200 Profiles \| AIPolicy | existing; drop the "few or no records" sentence once empty pages are noindex | AI regulation by country |
| `/intelligence-hub/countries/<slug>/` (template) | AI regulation in <country> / <country> AI policy, <country> AI law, <country> AI strategy | informational | AI Regulation in <Country> \| Policies, Laws and Developments \| AIPolicy (fallback "AI Regulation in <Country> \| AIPolicy" when > 65 characters) | **Data-driven:** "<Country>: <n> AI laws and regulations, <n> strategies, <n> documented incidents and <n> declared public-sector AI systems in the AIPolicy databases, each with its source." Only non-zero counts are named. | AI regulation in <Country> |
| `/intelligence-hub/record/<key>/` (template) | <instrument title> / <title> <country>, <short name> | informational | <Title> (<Country>, <year>) \| AIPolicy | first sentence of the published summary + status + verification label | <Title> |
| `/intelligence-hub/algorithm-register/` | algorithm register / public-sector AI register, government AI use | informational | Global Algorithm Register: Public-Sector AI Systems \| AIPolicy | shortened | Global Algorithm Register |
| `/intelligence-hub/algorithm-register/country/<code>/` | <country> algorithm register / government AI use in <country> | informational | Public-Sector AI Systems in <Country> \| AIPolicy | data-driven counts by source register | Public-sector AI in <Country> |
| `/registry/` | AI bias / algorithmic bias, algorithmic discrimination, report AI bias | informational / transactional | AI Bias and Algorithmic Discrimination \| AIPolicy | what the registry is + "report anonymously in about three minutes" (the registry is in development) | AI bias and algorithmic discrimination: the Bias Registry |
| `/report-bias/` | report AI bias / report algorithmic discrimination | transactional | Report AI Bias Anonymously \| AIPolicy | existing | Report AI bias or unfair treatment |
| `/registry/incident-map/` | AI incident database / AI incidents, AI harms, AI discrimination cases | informational | AI Incident Map: Documented AI Harm Cases \| AIPolicy | shortened from 287 characters | AI Incident Map |
| `/registry/incident-map/cases/` | AI incident cases list | navigational | All Documented AI Incident Cases \| AIPolicy | existing | AI incident cases |
| `/registry/incident-map/case/<id>/` (template) | <case title> / <system> <country>, <deployer> AI | informational | <Case title> (<Country>, <year>) \| AIPolicy | summary + legal status + evidence grade | <Case title> |
| `/enforcement/` | AI enforcement / AI litigation, AI court cases, AI fines | informational | AI Enforcement and Litigation Tracker \| AIPolicy | existing | AI enforcement and litigation |
| `/accountability/` | AI accountability / AI remedies, right to explanation, contest automated decisions | informational | AI Accountability and Remedies Observatory \| AIPolicy | shortened from 273 characters | AI accountability and remedies |
| `/evaluations/` | AI audits and evaluations / AI audit database | informational | AI Audits and Evaluations Observatory \| AIPolicy | existing | AI audits and evaluations |
| `/procurement/` | — | — | removed (the database was removed; `/procurement/*` redirects to `/intelligence-hub/`) | — | — |
| `/impact-assessments/` | AI impact assessments / algorithmic impact assessment | informational | AI Impact Assessment Registry \| AIPolicy | existing | AI impact assessments |
| `/standards-implementation/` | AI standards implementation / ISO 42001, AI standards in law | informational | AI Standards Implementation Tracker \| AIPolicy | existing | AI standards implementation |
| `/governance-implementation/` | AI governance implementation / AI governance indicators | informational | AI Governance Implementation Observatory \| AIPolicy | shortened from 288 characters | AI governance implementation |
| `/research/` | AI policy research / algorithmic bias research, AI governance research | informational | AI Bias and AI Policy Research Programme \| AIPolicy | existing ("built for peer review") | AIPolicy Research |
| `/research/library/` | AI governance research papers | informational | Research Library: AI Policy Publications \| AIPolicy | existing | Research library |
| `/research/output/<slug>/` | <output title> | informational | <Title> \| AIPolicy Research | abstract | <Title> |
| `/news/` | AI policy news / AI regulation news, AI governance news | news | AI Policy News: Global AI Governance and Regulation \| AIPolicy | existing | AIPolicy News |
| `/news/section/<c>/`, `/news/region/<r>/` | AI <section> news / AI news <region> | news | <Section> \| AIPolicy News | must be ≥ 70 characters (region pages are 45 today) | <Section> |
| `/news/<slug>/` | headline | news | <Headline> \| AIPolicy News | dek | <Headline> |
| `/methodology/` | AI policy research methodology | trust | Methodology and Independence \| AIPolicy | existing | existing |
| `/about/` | about AIPolicy | navigational | About AIPolicy | aligned with the 24 Nov self-description | existing |
| `/advisory/` | AI bias audit / AI conformity assessment | commercial | AI Bias Audits and Conformity Assessments \| AIPolicy | existing (firewall rule 8 respected) | AIPolicy Advisory |
| `/alignment/` | AI alignment in practice | informational | owner to approve (the current title is a placeholder) | **missing, needs writing** | existing |

No-cannibalisation check: every primary keyword above appears on one page only. "AI governance" belongs to
`/ai-governance/` (or to `/intelligence-hub/` until that draft is approved), "AI policy" to `/`, "AI regulation around
the world" to `law-and-standards`, "AI laws by country" to `regulations`, "AI regulation in X" to the country page,
"AI bias" to `/registry/` and "AI incidents" to the Incident Map.

### 2.4 Rendering plan for record pages
**Chosen approach: static generation at build time from the live API, using the pattern the news pages already use
(`buildFetch`).** The live query templates stay as fallbacks. Pages are rebuilt by a debounced hook when the
publication set changes.

How it works:
1. The API gets `GET /v1/seo/manifest`: per dataset, the eligible and built-noindex ids, `public_key`, `lastmod`,
   `merged_into` pairs and a version hash. It also gets `GET /v1/seo/records/:dataset?page=`, which returns full
   public payloads produced by the **same serialisers as the public detail endpoints**, so a static page can never
   show more than the live API.
2. New Astro pages `…/<key>/[key].astro` use `getStaticPaths` from those endpoints and render the island with an
   `initial` prop, as `NewsArticle initial={a}` does. The HTML holds the full record (title, summary, status,
   sources, dates, verification label, related records as links), and the island hydrates without fetching again.
3. Country pages, list pages (cases, regulations, policies, Register countries) and dataset landing pages render their
   first view from the same build data, as plain `<a href>` links to path URLs. Filters stay client-side.
4. `scripts/seo-redirects.mjs` writes `_redirects`: per-id `?id=` → path 301s, `merged_into` 301s, the optional
   aliases and the `*.netlify.app` → apex rule. `404.astro` forwards unknown `…/case/<id>/` paths to the live
   template, as it does for news.
5. Freshness: the API's `rebuildSite` moves from `news/publish.ts` to `modules/publishing/rebuild.ts` and is called on
   any publish, unpublish or merge in any dataset. It is **debounced to once per N hours** (default 6) and skipped
   when the manifest hash has not changed. Records published in between are reachable at once through the live
   template (noindex) and get their static page with the next build. **Owner decision D3:** turn on
   `SITE_REBUILD_HOOK` (this reverses LAUNCH-CHECKLIST §5.4) or run one scheduled daily Netlify build.
6. When the API is unreachable at build, `buildFetch` returns null. **Risk:** a failed fetch would silently drop
   every record page and empty the sitemap. **Guard:** in production (`CONTEXT=production` on Netlify), the build fails
   when the manifest cannot be read, so the last good deploy stays live. The app build (`PUBLIC_APP=1`) keeps
   `buildFetch → null` and its live templates, so app versions do not change on every rebuild.

Why not server-rendered HTML through Caddy:
- The site is on Netlify and the API on Hetzner. SSR would need Netlify proxy rewrites, a second copy of the layout in
  Hono, and per-response CSP hashes.
- It would make indexed pages depend on API uptime.
- It would send every crawler and visitor request to the API server.

Static pages are faster (no client fetch, so LCP is the record's own text and there is no data CLS). They are more
private (no browser call to the API is needed to read a record). They are also cheaper (CDN cache).

Expected size: about 185 incidents, about 515 Hub records, the observatory records, about 120 eligible country pages
and 48 Register countries. That is well under 2,000 extra pages, a few seconds of Astro build time. Register systems
(9,821) are only built in Phase 2.

### 2.5 Sitemap index design
`@astrojs/sitemap` and its regex filter are replaced by `scripts/seo-sitemaps.mjs` (post-build). The script **walks
the built HTML** and includes a page only if it has no `noindex` and its canonical equals its own URL. A noindex page
therefore cannot leak into a sitemap again. Each page states its group and `lastmod` in two `<meta>` tags written by
`BaseLayout` from data.

```
/sitemap-index.xml
  /sitemaps/pages.xml          static pages (home, sections, methodology, trust pages)
  /sitemaps/countries.xml      eligible country profiles      (lastmod = newest item in the profile)
  /sitemaps/laws.xml           eligible Law & Standards records
  /sitemaps/incidents.xml      eligible Incident Map cases
  /sitemaps/observatories.xml  eligible observatory records, Governance indicators and jurisdictions
  /sitemaps/register.xml       Register countries (Phase 2: systems, split every 10,000)
  /sitemaps/research.xml       eligible research outputs
  /sitemaps/news.xml           every published article (lastmod = public_updated_at)
/news-sitemap.xml              Netlify 200 proxy → api.aipolicy.ai/v1/news/sitemap.xml (Google News, 48 h)
```

robots.txt (proposal): `User-agent: *`, `Allow: /`, no `Disallow` (private pages use `noindex`, which crawlers must be
able to read), plus `Sitemap: https://aipolicy.ai/sitemap-index.xml` and `Sitemap: https://aipolicy.ai/news-sitemap.xml`.
Whether to allow AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended and others) is **owner decision D4**.
The brief's §15 aims for AI-search readiness, so the default is to allow them, with the choice recorded in
DECISIONS.md.

On `api.aipolicy.ai` and the admin domain, Caddy sends `X-Robots-Tag: noindex, nofollow` on everything, and
`/robots.txt` there disallows everything except `/v1/news/feed.xml`. Feeds are fine to fetch, and the News sitemap is
served through the `aipolicy.ai` proxy, so it is not affected.

### 2.6 Structured-data plan (JSON-LD; verifiable fields only)

| Type | Where | Fields (source) |
|---|---|---|
| Organization | `/` and `/about/` | name, url, logo (`/apple-touch-icon.png`, plus a 512 px logo to be added), email `info@aipolicy.ai`, address as on `/imprint/`. **No `sameAs`** until the owner lists real profiles. No affiliations. |
| WebSite | `/` | name, url, publisher → Organization. No SearchAction (Google retired the sitelinks search box). |
| WebPage / CollectionPage | every indexable page / list pages | name, description, url, `dateModified` (data), `isPartOf` WebSite, breadcrumb |
| BreadcrumbList | every page below the top level | from the section shells' known hierarchy |
| Dataset | the 9 public dataset landing pages | from `/v1/datasets`: name, description, license (CC BY 4.0 URL), creator → Organization, `dateModified` (`data_as_of`), `version`, `spatialCoverage` (country count stated as scope), `citation`, `isAccessibleForFree`, `distribution` only for openly downloadable files (registered-only downloads are not listed as a public DataDownload) |
| NewsArticle | `/news/<slug>/` | already present. Fix: `publisher.logo` sized ImageObject, `author` stays the Organization (no invented people), `isBasedOn` sources kept |
| Legislation | eligible Law & Standards records | `name`, `legislationJurisdiction`, `legislationDate` / `legislationLegalForce` only when verified; `isBasedOn` the primary source URL. Marked up only when the verification group is *verified*. |
| WebPage + `about` + `isBasedOn` | incident and observatory records | no "Event" or "Claim" types; legal status stays in the visible text |
| ScholarlyArticle / Report | research outputs | ScholarlyArticle only for papers and working papers with public authors; Report otherwise. `author` only when the output lists public contributors. |
| Person / ProfilePage | — | **not used** until the owner publishes named author profiles with consent (staff names never leave the server today) |

Validation: `scripts/seo-check.mjs` parses every JSON-LD block, checks the required properties per type and fails the
build on errors. Stage 8 adds manual checks with the Rich Results Test and validator.schema.org.

### 2.7 Internal-linking plan
- **Breadcrumbs** (visible and in JSON-LD), for example: Home › Intelligence Hub › Countries › Switzerland ›
  <record>; Home › Bias Registry › Incident Map › Cases › <case>; Home › <Observatory> › <record>.
- **Record pages** link to the country page, the dataset landing page and its methodology, related records
  (the existing `RelatedFromQuery` data, rendered statically), the corrections route, and the primary source
  (external, `rel="noopener"`).
- **Country pages** link to every eligible record of that country, grouped by dataset, to its Register country page,
  to its news articles (the API already returns the last 5), and to its neighbours in the subregion.
- **List pages** render all eligible items as plain links in the first HTML (185 cases on one page; the Hub lists by
  country groups with A–Z anchors), so crawlers find records without the sitemap.
- **Topic hubs** (`/registry/`, `law-and-standards`, the observatories and the DRAFT `/ai-governance/`) link down to
  their lists and datasets and across to sister datasets. News articles already carry countries, which link to the
  country pages.
- **Anchor text** is the record title or a descriptive phrase. "Open →" and "Learn more" get descriptive text or an
  `aria-label` (a copy change, so it goes in the approval pack).
- **Trust links**: every dataset page and record links to its methodology, licence and citation, and the corrections
  route. The footer keeps About, Methodology, Corrections, Imprint, Privacy and Contact. An "Editorial standards" page
  is proposed as a DRAFT that collects existing approved texts (`methodology`, `NEWS-WORDING`, the corrections policy)
  with the owner's approval.

### 2.8 Analytics and monitoring plan (no tracking cookies)
- **Google Search Console**: Domain property, verified by **DNS TXT record**. This needs no code and covers www and
  apex. Owner action: add the TXT record at the registrar. A fallback meta tag is supported by `BaseLayout` through
  `PUBLIC_GSC_VERIFICATION` (empty = nothing written).
- **Bing Webmaster Tools**: import from Search Console, or `PUBLIC_BING_VERIFICATION` (`msvalidate.01`).
- Submit `sitemap-index.xml` and `news-sitemap.xml` in both tools. IndexNow (Bing, Yandex) is optional: the API could
  ping on publication, the key file is public by design, and it needs owner decision D6.
- **Metrics**: impressions, clicks, CTR, position, indexed pages and crawl errors come from Search Console and Bing.
  Core Web Vitals come from the Search Console CrUX report and a Lighthouse script in the repo (`site/scripts/lh.mjs`).
  Conversions (reports filed, sign-ups, downloads) already come from aipolicy's own server-side counts and the
  anonymous Beacon.
- **GA4 and Tag Manager: not added** (lead's boundary b). If the owner ever wants them, they go behind
  `lib/consent.js`, consent first, with a privacy-page update and a Changelog entry. This is owner decision D5.
- No key is ever committed. Verification codes are public tokens, not secrets.

### 2.9 Owner decisions and external dependencies
- **D1** Brand casing in titles ("AIPolicy" as in the brief, or "aipolicy").
- **D2** Approval pack of titles, descriptions and H1s (Stage 4), the home H1, `/alignment/` metadata, "Learn more"
  wording, and the DRAFT `/ai-governance/` and "Editorial standards" pages.
- **D3** Rebuild trigger: `SITE_REBUILD_HOOK` debounced, or one daily scheduled build (Netlify build minutes).
- **D4** AI crawler policy in robots.txt.
- **D5** GA4 and GTM (default no).
- **D6** IndexNow.
- **D7** Optional 301 aliases (`/ai-bias/`, `/ai-regulation/`, `/ai-incidents/`, `/countries/*`).
- **D8** Phase 2 indexing of Register systems.
- **External, owner actions**: DNS TXT for Search Console; Bing account; Netlify primary domain `aipolicy.ai` with www
  as an alias (a single 301 hop); a Netlify deploy hook URL if D3 = hook.

---

## Part 3. Stage 3–8 implementation plan (non-conflicting work packages)
Other engineers are working on navigation (Header, Footer, `navigation.json`), arms content, the admin panel and
dataset fields (finishing package item 3). The packages below avoid those files, or are scheduled after that work
lands, as noted. Each package ends with the build, `check-no-internal`, the API tests and a Changelog entry where
visible text changes.

**WP-1 Technical foundation (Stage 3), site build only. Can start now.**
- `site/astro.config.mjs`: remove the `@astrojs/sitemap` integration.
- new `site/scripts/seo-sitemaps.mjs`: the sitemap index of 2.5.
- new `site/scripts/seo-redirects.mjs`: `_redirects`.
- `site/package.json`: build chain.
- `site/public/robots.txt`.
- `netlify.toml`: the `*.netlify.app` redirect and the `/news-sitemap.xml` proxy.
- `site/src/pages/auth.astro` and `site/src/pages/newsletter/edition.astro`: `noindex` (no copy change).
- new `site/scripts/seo-check.mjs`: the build gate. It fails on a missing or duplicate title or description, H1 ≠ 1,
  a canonical mismatch, a noindex page in a sitemap, invalid JSON-LD, a broken internal link, or an eligible page with
  fewer than 120 words.

**WP-2 API eligibility and SEO feed (Stages 3 and 5). Can start now, API only.**
- new `api/src/modules/seo/eligibility.ts` (the rules of 2.2) and `api/src/routes/seo.ts` (`/v1/seo/manifest`,
  `/v1/seo/records/:dataset`).
- one mount line in `api/src/app.ts`.
- migration `2xx_public_keys.sql`: `public_key` on `intel_records`, plus a `seo_redirects` table.
- `api/test/seo-eligibility.test.ts` (each rule, including the merged → 301 rule and "never Bias Registry reports").
- `docs/API.md` section.

**WP-3 Edge and hosts (Stage 3). Deploy only.**
- `deploy/setup.sh`, the Caddyfile generator: `X-Robots-Tag` for the API and admin domains, a robots.txt route,
  `encode zstd gzip`.
- `docs/LAUNCH-CHECKLIST.md`: the owner's steps for DNS TXT, Bing, the Netlify primary domain, and the D3 hook.

**WP-4 SEO utilities, metadata and structured data (Stage 4).**
- new `site/src/lib/seo/{meta.js,schema.js,breadcrumbs.js}` and `site/src/components/seo/{JsonLd.astro,Breadcrumbs.astro}`.
- `site/src/layouts/BaseLayout.astro`: props for robots variants, canonical override, `og:site_name`, `og:locale`,
  `twitter:title`/`description`, sitemap group and lastmod metas, the verification metas from env, and an
  Organization/WebSite slot.
- `site/src/layouts/NewsLayout.astro`, `site/src/pages/news/[slug].astro` (publisher logo).
- Dataset JSON-LD on the dataset landing pages through their shells, using `buildFetch('/v1/datasets')`.
- Visible titles, descriptions and H1s change **only after D2**. The approval pack goes in
  `SEO-COPY-APPROVALS-<date>.md` (owner\'s report archive, outside this repository), and the approved texts are applied in the content JSON files with a Changelog
  entry.
- Conflicts: `BaseLayout` is shared with WP-6, so one engineer does both or they run one after the other.

**WP-5 Programmatic record and country pages (Stage 5). Starts after WP-2 and after finishing-package item 3 (dataset
fields) lands.**
- new static routes: `site/src/pages/registry/incident-map/case/[id].astro`, `intelligence-hub/record/[key].astro`,
  `{enforcement,impact-assessments,evaluations,standards-implementation,accountability}/record/[id].astro`
  (through one shared `components/observatory/StaticRecord.astro`), `governance-implementation/{indicator,jurisdiction}/[id].astro`,
  `intelligence-hub/{institution,sector}/[id].astro`, `intelligence-hub/algorithm-register/country/[code].astro`,
  `research/output/[slug].astro`.
- an `initial` prop added to the record islands (`hub/RecordPage.jsx`, the incident case component, the observatory
  record components, `hub/CountryProfile.jsx`), without changing their visible output.
- `intelligence-hub/countries/[slug].astro`: prerender, plus noindex per eligibility.
- `404.astro`: forwards for new records.
- new `site/src/lib/seo/build-data.js`: one cached manifest fetch, and failure in production.

**WP-6 Internal linking (Stage 6). Starts after the navigation work lands, because it touches the section shells.**
- Breadcrumbs in `components/hub/HubShell.astro`, `components/incident/IncidentShell.astro`,
  `components/observatory/*Shell.astro` and `components/research/LibraryShell.astro`.
- Static first views with path links on `registry/incident-map/cases.astro`, `intelligence-hub/{regulations,policies,countries/index}.astro`
  and the Register list pages.
- Links from records to country pages and back.

**WP-7 Performance (Stage 7).**
- `BaseLayout.astro`: rewrite the justify script so it marks paragraphs once per island mount, batches style reads,
  and avoids a global `MutationObserver` re-scan. The visual result is unchanged.
- Trim font weights to those actually used.
- `about.astro`: image `width`/`height`.
- Move below-the-fold islands from `client:load` to `client:visible`.
- Cookie notice: reserve its space so it stops being the LCP element.
- Re-measure with Lighthouse on live data (WP-5 removes the data CLS).

**WP-8 Validation and report (Stage 8).**
- `seo-check.mjs` run on a production build.
- Lighthouse on 8 pages.
- Rich Results and schema validation samples.
- Manual Search Console checks after launch.
- `docs/SEO-VALIDATION-REPORT.md`, including the next 20 content opportunities, drawn only from data the platform holds
  (for example the most-searched countries and instruments without an eligible page).

Order: WP-1, WP-2 and WP-3 run in parallel now. WP-4 follows (the code part now, copy after D2). WP-5 follows WP-2 and
the dataset-fields work. WP-6 follows the navigation work. WP-7 runs alongside WP-5 and WP-6. WP-8 comes last.

---

## Part 4. Implementation status (24 November 2026)

Owner decisions applied (DECISIONS.md "SEO decisions", 24 Nov): **D1** "aipolicy" lower case (no visible title changes in
WP-1..3); **D3** rebuild after publication at most every 6 hours, only if something changed; **D4** search and AI search
crawlers on public pages only; **D6** IndexNow; **D7** short 301 addresses. D2 (visible titles, descriptions, H1s) waits
for the approval pack; D5 (GA4/GTM) not added; D8 (Register systems) later.

| WP | Status | What exists |
|---|---|---|
| WP-1 Technical foundation | **Built** | see 4.1 |
| WP-2 API eligibility and SEO feed | **Built** | see 4.2 (`docs/API.md` §10) |
| WP-3 Edge and hosts | **Built** (Caddyfile not run through `caddy validate` here: no Caddy binary on this machine; check 9.4c of the launch checklist on the server) | see 4.3 |
| WP-4 Metadata and structured data | **Built** (code); visible titles/descriptions/H1s wait for the approval pack (D2) | see 4.4 |
| WP-5 Record and country pages | **Built** (all record routes except Hub institutions and sectors, see 4.5) | see 4.5 |
| WP-6 Internal links | **Built in part** (breadcrumb JSON-LD, record → country/dataset links in the HTML, per-id 301s); island links still point to the query templates | see 4.6 |
| WP-7 Performance | **Built in part** (justify script, image sizes, data in the HTML) | see 4.7 |
| WP-8 Validation | **Built** (seo-check rules, thin-page guard) | see 4.8 and Part 5 |

### 4.1 WP-1 (site build only; the app build `build:app` is unchanged)
- `site/astro.config.mjs`: `@astrojs/sitemap` integration and its regex list removed (the package stays in
  `package.json` for now; removing it changes the lock file, left for a quiet moment).
- `site/scripts/seo-lib.mjs` (shared readers), `seo-sitemaps.mjs`, `seo-redirects.mjs`, `seo-check.mjs`,
  `seo-known-issues.json`; `site/package.json` `build`: `astro build → drop-app-pages → seo-sitemaps → seo-redirects →
  og-images → security-headers → check-no-internal → seo-check → build:app`; `npm run seo:check`.
- **Sitemaps** (`seo-sitemaps.mjs`): from the built HTML. A page is listed only with no noindex, a canonical equal to its
  own address and not closed by robots.txt. `/sitemap-index.xml` → `/sitemaps/<group>.xml` (pages, countries, laws,
  incidents, observatories, register, research, news; split into `<group>-N.xml` above 10,000 URLs; empty groups have no
  file). Group: `<meta name="aip:sitemap">` (WP-4/5, from data) or the path. **lastmod**: `<meta name="aip:lastmod">`, else
  JSON-LD `dateModified`/`datePublished`, else the build in which the page's visible text last changed
  (`/sitemaps/fingerprints.json` of the live deploy, read on Netlify production builds; if it cannot be read, no lastmod
  rather than a guessed one; on the first deploy, the build time).
- **Redirects** (`seo-redirects.mjs` → `dist/_redirects`): D7 `/ai-bias/` → `/registry/`, `/ai-regulation/` →
  `/intelligence-hub/law-and-standards/` (the real path), `/ai-incidents/` → `/registry/incident-map/`, `/countries` and
  `/countries/*` → `/intelligence-hub/countries/:splat`; `/sitemap-0.xml` → `/sitemap-index.xml`. `/ai-governance/` is
  not redirected: it becomes its own page once the DRAFT is approved. From `/v1/seo/manifest` when the API answers:
  merged → surviving record, public-key changes, and per built record its `?id=` address → static page (WP-5; one rule
  per id, never a wildcard). Every rule is checked against the build (target exists, no chain).
- `netlify.toml`: `https://aipolicy.netlify.app/*` and `https://www.aipolicy.ai/*` → `https://aipolicy.ai/:splat` 301
  (the Netlify site name must be confirmed at launch, checklist 5.2), `/news-sitemap.xml` → 200 proxy of
  `https://api.aipolicy.ai/v1/news/sitemap.xml`.
- `site/public/robots.txt` (D4): `User-agent: *`, `Allow: /`, `Disallow` for the private areas (`/auth/`, `/account/`,
  newsletter confirm/unsubscribe/preferences, `/report-bias/status/`, `/registry/delete/`, `/news/bookmarks/`, `/app/`,
  `/app-update/` until 26 Nov 2026, when the app-update files were removed), both sitemaps. AI search crawlers fall under `*` (public pages allowed); no crawler gets a group of its
  own. **Trade-off to note:** the WP-1 plan was "noindex, not robots-block" for `/auth/`; D4 ("private/auth disallowed for
  all") is applied, so `/auth/` is both noindex and closed. A closed page's noindex cannot be read, so Google may still
  list the bare address if it is linked (the header links it). If that ever shows in Search Console, delete the
  `Disallow: /auth/` line.
- `noindex` (no visible change): `site/src/pages/auth.astro`, `site/src/pages/newsletter/edition.astro`.
- IndexNow key file: `site/public/1ddb49e274619b4f24c1dd7a4f2979e2.txt` (public by design).
- **`seo-check.mjs`** fails the build on: missing/duplicate titles and descriptions (indexable pages), H1 ≠ 1, missing,
  multiple or mismatched canonical, thin data pages (< 120 words, pages that state their data group), a missing sharing
  card, `<img>` without alt, invalid JSON-LD (parse, `@context`, `@type`, required properties per type), broken
  internal links, links to a redirect, noindex/missing/canonical-elsewhere/robots-closed pages in a sitemap, a missing
  sitemap file, robots.txt without the index, redirect chains and missing targets. Warnings: indexable pages in no
  sitemap, indexable pages closed by robots.txt, resolved known items.
- **Known items for the approval pack** (`seo-known-issues.json`, reported as warnings, everything else is an error):
  1. `description-missing /alignment/` — no meta description (and a placeholder title). Needs the owner's wording.
  The other existing duplicates were removed by WP-1 itself: `/newsletter/edition/` (0 H1s, the same title and
  description as `/newsletter/`) is now noindex, so it no longer competes. The approval pack (D2) still covers the
  §2.3 proposals (home H1, 84 descriptions outside 70–165 characters, 15 long titles, brand casing).
- **Result on 24 Nov 2026** (build to a scratch folder, no API reachable): 326 pages, 285 indexable, 40 noindex;
  285 sitemap URLs (pages 70, countries 199, news 16); 6 redirects; **0 errors, 1 warning** (the known item). The two
  noindex pages the old filter leaked (`/intelligence-hub/algorithm-register/country/`, `/system/`) are out. Each error
  rule was also checked on a deliberately broken copy. The `PUBLIC_APP=1` app build (not gated, unchanged)
  builds as before (329 pages, internal-material check passed); it has no sitemaps by design.

### 4.2 WP-2 (API; `docs/API.md` §10)
- `api/src/modules/seo/eligibility.ts`: the rules of §2.2 per dataset (published + source audit + minimums; merged →
  redirect pairs; duplicates held as noindex; Bias Registry never), `buildManifest`, hash. Dataset constants come from
  `api/src/seo-context.ts` (module-boundary rule R4).
- `api/src/routes/seo.ts`: `GET /v1/seo/manifest`, `GET /v1/seo/records/{dataset}` (payload = the public detail
  endpoint's own answer, in-process). One mount line in `app.ts`. OpenAPI 1.6.0.
- Migration **240** (`intel_records.public_key`, trigger, backfill, `seo_redirects`) and **241** (`seo_site_state`).
  242–244 unused.
- D3: `api/src/modules/publishing/rebuild.ts` + worker job `seo-rebuild`; News calls `requestSiteRebuild` instead of the
  hook (the old 10-minute throttle is gone). D6: `api/src/modules/seo/indexnow.ts` + worker job `indexnow`.
- `api/test/seo-eligibility.test.ts` (12 tests).
- Deviation from §2.4 item 1: `merged_into` pairs are published only where the surviving record is public; Hub
  institutions use their UUID as key (no slug yet).

### 4.3 WP-3 (deploy only)
- `deploy/setup.sh` writes the Caddyfile with `encode zstd gzip` on the API and admin hosts, `X-Robots-Tag: noindex,
  nofollow` on every answer except `/v1/news/images/*` (photos of indexed articles must stay indexable), and a
  `/robots.txt` route on each host. **Change from §2.5:** the API host's robots.txt does *not* close `/v1/`: the website's
  client-rendered pages load their data from it, and a search engine that renders a page must be allowed to fetch that
  data (a closed API would make every data page look empty to Google until WP-5). It closes `/admin/`, `/v1/account/`,
  `/v1/seo/`, `/v1/reports`, `/v2/`; the noindex header keeps the JSON out of the index. The admin host is closed to
  all crawlers (D4). `/v1/seo/*` needs no exception: the build is not a crawler. setup.sh also adds `INDEXNOW_KEY` to
  `deploy/.env` when missing.
- `docs/LAUNCH-CHECKLIST.md`: 5.2 primary domain + www alias + Netlify name, 5.3 checks, **5.4 reversed (D3: add the
  build hook)**, 9.4 Search Console by DNS TXT + both sitemaps, 9.4a Bing (import from Search Console), 9.4b IndexNow,
  9.4c header/robots/compression checks.

### 4.4 WP-4 (site; no visible text changed)
- New `site/src/lib/seo/schema.js` (JSON-LD builders: Organization, WebSite + SearchAction to `/search/?q=`,
  BreadcrumbList, WebPage, Dataset, Legislation, the NewsArticle publisher; `clean`, `graph`, `ldJson`),
  `site/src/lib/seo/pages.js` (record-page paths, robots, sitemap group, JSON-LD; `datasetNode`).
- `BaseLayout.astro`: props `robots` (e.g. "noindex, follow"), `jsonLd`, `breadcrumbs` (written as one `@graph` with the
  BreadcrumbList), `sitemapGroup` / `lastmod` (`aip:sitemap`, `aip:lastmod`; the group is never written on a noindex page),
  `twitterTitle`; always `og:site_name` ("aipolicy"), `og:locale` (en_GB), `twitter:title`, `twitter:description` (the
  page's existing title and description); Search Console / Bing verification metas on `/` only, from
  `PUBLIC_GSC_VERIFICATION` / `PUBLIC_BING_VERIFICATION` (nothing written while empty; DNS TXT stays the preferred route).
  No hreflang: every page is English only (brief §7). Canonical unchanged (own path, query dropped).
- `NewsLayout.astro` passes the new props through. `news/[slug].astro`: publisher logo as a sized ImageObject (180×180),
  author stays the publication, breadcrumb (AI Policy News › section › headline), `twitter:*` moved into BaseLayout.
- Section shells (`HubShell`, `IncidentShell`, the seven observatory shells, `LibraryShell`) pass `robots`, `jsonLd`,
  `sitemapGroup`, `lastmod`, and write the breadcrumb they **show** (existing labels, ending with the page's h1) as JSON-LD.
- Home: Organization (name, logo, Bern / CH as on `/imprint/`; no email while the mailbox is not open, no `sameAs`) and
  WebSite. `/about/`: Organization. Dataset JSON-LD on the 10 dataset landing pages (Incident Map, Law & Standards,
  Algorithm Register, Governance Implementation and the six observatories) from `/v1/datasets` at build time: name, the
  page's own lede as description, licence URL (CC BY 4.0), creator/publisher, `dateModified` = data as of, citation,
  methodology link; no `distribution` (downloads need a free reader account); none for the Bias Registry.
- Record pages: WebPage (name, the record's own summary — for incidents the status-first description the live page
  already sets —, `about` = the country, `isBasedOn` = the sources shown) on eligible pages only; **Legislation** only for
  `kind = legal` records whose verification outcome is in the verified group (`verified_primary`, `verified_multiple`).
  Incidents and observatory records get no Event/Claim type.
- §2.6 said "No SearchAction"; the brief asks for one and `/search/?q=` is a real, deep-linkable page, so it is written
  (harmless if Google ignores it).

### 4.5 WP-5 (site, plus one API rule)
- New `site/src/lib/seo/build-data.js`: one cached read per build of `GET /v1/seo/manifest` and `GET
  /v1/seo/records/:dataset` (pages of 50), and of `/v1/datasets` and the dataset `meta` endpoints. Only items whose public
  detail endpoint answered 200 get a page (hidden sparse fields are already left out of every payload). App build
  (`PUBLIC_APP=1`) and builds without an API address fetch nothing. **On a Netlify production build (`CONTEXT=production`)
  an unreadable manifest or feed fails the build**, so the last good deploy stays live.
- New static routes, each with the **same shell and island** as its live query template and the record given as
  `initial` (the island renders it into the HTML, then refreshes quietly; a failed refresh keeps what is shown):
  `registry/incident-map/case/[key].astro`, `intelligence-hub/record/[key].astro` (public key), `{enforcement,
  impact-assessments, evaluations, standards-implementation, accountability}/record/[key].astro`,
  `governance-implementation/{indicator,jurisdiction}/[key].astro`, `intelligence-hub/algorithm-register/country/[key].astro`,
  `research/output/[key].astro`. Titles and h1s are the ones the live templates already set in the browser; descriptions
  stay the templates' (none, or a shared line: approval pack items S27–S31). Correction route with the record id.
- Islands given `initial` (and `initialMeta` for labels) without changing their output: `hub/RecordPage.jsx`,
  `hub/CountryProfile.jsx`, `incident/CasePage.jsx`, the six observatory record components, `GovernanceIndicator.jsx`,
  `GovernanceJurisdiction.jsx`, `hub/register/RegisterPages.jsx` (country view), `research/OutputPage.jsx`; the hooks
  `useApi`/`useMeta` (hub, observatory, research), `useIm`/`useImMeta`, `useAr`/`useArMeta` take the initial value.
- `intelligence-hub/countries/[slug].astro`: the profile is rendered into the HTML from the feed; **the page is indexable
  only when the manifest says eligible**; otherwise — and in any build without the manifest — "noindex, follow", no
  sitemap group, so empty profiles are out of the index and the sitemap and come back by themselves when data arrives.
- `404.astro`: a record address that has no static page yet (published after the last build) is forwarded to its live
  template (incidents, observatories, governance, register countries, research). Law & Standards public keys cannot be
  mapped to an id in the browser, so those stay on the 404 page (their `?id=` links keep working).
- New `site/scripts/seo-thin-guard.mjs` (after `astro build`): an eligible data page with fewer than 120 words of record
  content is turned into "noindex, follow" before the sitemaps are written and printed for the editors. **Deviation from
  §2.2** ("the build fails"): one short record would otherwise hold back every other change; `seo-check.mjs` still fails
  the build if an indexable data page is thin.
- API: `EligibilityContext.hubSectorsShown` (`api/src/seo-context.ts`, = `routes/intel.ts` `sectorsShown()`): while the
  completeness rule hides sectors for records and developments, the manifest lists **no** sector (their public page
  answers 404). Test added (`seo-eligibility.test.ts`, 13 tests). No migration (242–244 still unused).
- Not built: Hub institution and sector pages (`intelligence-hub/{institution,sector}/[key].astro`). Sectors are hidden
  (above); institutions are all built-noindex today (no published mandate); the `Directory.jsx` island needs the same
  `initial` work first. Their query templates are unchanged.

### 4.6 WP-6 (internal links; no visible text changed)
- Breadcrumbs: BreadcrumbList JSON-LD on every section page from the trail each shell shows (4.4). The visible trail is
  unchanged; a fuller trail on record pages is approval-pack item S35.
- Record pages now carry their links **in the HTML** (country page, dataset list filters, methodology, sources, related
  records of the island's own data); country profiles carry their record links in the HTML.
- `_redirects`: per built record its `?id=` address → static page (546 rules in the test build, one hop, no wildcard),
  so links that still use the query templates pass to the static page.
- **Open:** the islands' own record links (`caseHref`, `recordHref`, observatory related links) still point to the query
  templates. Pointing them at path URLs needs every preview and local build to have the manifest (otherwise every link
  would hit the 404 forward); left for after launch. Cross-database related records (`RelatedRecords`) still load in the
  browser.

### 4.7 WP-7 (performance; design unchanged)
- `BaseLayout.astro` justify script: each element is examined once, a DOM change only looks at the nodes it added (no
  whole-document re-scan per mutation), and style reads are batched before class writes. Same paragraphs are justified.
- `ImageSlot.astro` takes `width`/`height`; `/about/` gives both photos 448×448 (their files' size), so the space is
  reserved before the image loads; the frame's own style is unchanged.
- Record and country pages now render their data in the HTML, so the data no longer arrives after first paint (no data
  layout shift; LCP is the record's own heading or text).
- Font weights: all seven loaded weights are used (Sora 400–800, Space Grotesk 500/700): nothing trimmed.
- Not changed: the cookie notice (still the LCP element on some first visits; reserving its space would change the
  design), `client:load` → `client:visible` (the data islands are above the fold).

### 4.8 WP-8 (validation)
- `seo-check.mjs` new rules (all errors unless noted): `meta-social`, `robots-invalid`, `sitemap-group-noindex`,
  `lastmod-invalid`, `hreflang-invalid`, `jsonld-link`, `jsonld-page`, `jsonld-forbidden`, `jsonld-legislation`,
  `jsonld-dataset`, `bias-registry-record`, `eligibility` (against the API's manifest, or `--manifest <file>`; without
  one, an indexable country profile or a static record page is an error); warnings `img-size-missing`,
  `eligible-not-built`, `eligible-held-thin`, `eligibility-unchecked`, `known-pattern-unused`. `--app` checks the app
  build (page and JSON-LD rules only). Known **patterns** in `seo-known-issues.json` (record templates whose description
  waits for the approval pack). `seo-lib.mjs`: `data-seo-content` is read with balanced nesting; pages expose metas,
  hreflang, image sizes, `lang` and their text.
- `package.json`: `seo-thin-guard.mjs` added to `build` after `drop-app-pages.mjs`; `npm run seo:check:app`.

---

## Part 5. Validation (24 November 2026)

### 5.1 How it was run
- API on a scratch PGlite database (migrations to 245, the Hub research snapshot published as in `seed-demo.mts`, the
  Incident Map snapshot with `--publish-preview`, the Algorithm Register snapshot, three sample enforcement records, and
  40 Law & Standards records marked verified **in the scratch database only** to exercise the eligible path). Never the
  preview server or its database.
- Three site builds to scratch folders: (A) with that API (`PUBLIC_API_BASE=http://localhost:8871`), (B) the normal build
  (`.env.production`; the live API is not reachable from this machine), (C) `PUBLIC_APP=1`. Then `seo-thin-guard`,
  `seo-sitemaps`, `seo-redirects`, `check-no-internal` and `seo-check` on each (`--app` for C). `og-images` and
  `security-headers` write only into `site/dist`, so they were not run on the scratch builds.
- Hydration: Chromium (Playwright) opened six static pages with and without JavaScript: the text without JavaScript is the
  record (e.g. a case page 5,681 characters without JS, 5,725 with), no page errors.
- A deliberately broken copy of build A (nofollow, unknown robots token, a Person node and "peer-reviewed" in the
  Organization, Legislation on an unverified record, an invented breadcrumb name, a wrong `og:url`, an eligible country
  set to noindex, a Bias Registry report page, an hreflang to a missing page, a JSON-LD link to a missing page): every
  rule fired.

### 5.2 Results
Final run after the Procurement database was removed by another engineer during this work (migration 256,
Changelog v1.14.24: its pages, including the new `procurement/record/[key].astro`, are gone; the API lists no procurement
record, so the shared rules need no change).


| Build | Pages | Indexable | Noindex | Sitemap URLs | Redirects | seo-check |
|---|---|---|---|---|---|---|
| A (API) | 869 | 431 | 437 | 431: pages 68, countries 78, laws 34, incidents 183, observatories 2, register 48, research 2, news 16 | 552 (546 from the manifest) | **0 errors**, 43 warnings: 39 known (`/alignment/` S1; 34 Law & Standards and 2 research pages without description, S27/S31; 2 shared descriptions — enforcement records and register countries, S28/S29), 3 thin pages held back (Belgium profile, two research outputs), 1 unused pattern (governance: no data) |
| B (normal, no API) | 323 | 84 | 238 | 84 (pages 68, news 16) | 6 | **0 errors**; 1 known (`/alignment/` description, S1), 1 "manifest not readable" |
| C (app) | 326 | — | — | — (by design) | — | **0 errors** (`--app`) |

- Build A: 120 of 199 country profiles are noindex (too few published records); 1 eligible profile held back as thin.
  271 Law & Standards records are noindex (not verified), 34 eligible. No sector page (hidden). No Bias Registry page
  other than its aggregate pages. No hreflang anywhere.
- Build B is what a local build without API gives: no static record pages, every country profile noindex (unknown =
  not indexed). A production build without the API stops instead (4.5).
- Indicative vitals (Chromium, 390 px, CPU ×4, local server, no network throttling; not Lighthouse): home LCP 0.43 s, CLS
  0.015; country profile LCP 0.46 s, CLS 0.017; case page LCP 0.37 s, CLS 0; law record LCP 0.25 s (its h1), CLS 0;
  register country LCP 0.26 s, CLS 0. Lighthouse on live data after launch stays a Stage 8 item.

- API tests: `seo-eligibility` 13/13 on PGlite and PostgreSQL. Full PGlite run 839 passed, 1 skipped, 1 failed
  (`intelligence.test.ts`: a wording file edited by another engineer during the run; passes on rerun). Full PostgreSQL run
  831 passed, 1 skipped, 9 failed, all in files touched by the concurrent migrations 255/256 (`intelligence`, `openapi`,
  `procurement`, two hook time-outs); none in SEO code.

### 5.3 Checklist (brief §18)

| Item | How it is checked | Status |
|---|---|---|
| Titles | unique, present (seo-check) | pass; wording proposals S2–S33 |
| Descriptions | present, unique (seo-check; record templates as known patterns) | pass with known items S1, S27–S31 |
| H1 | exactly one (seo-check) | pass |
| Canonicals | one, self, https://aipolicy.ai (seo-check) | pass |
| Sitemaps | from built HTML; no noindex, canonical-elsewhere or robots-closed URL; eligible records listed (seo-check `eligibility`) | pass |
| robots.txt / meta robots | index named; valid tokens; no nofollow | pass |
| Structured data | parse, required properties, links into the build, page address, breadcrumb names shown, forbidden wording/types, Legislation only when verified, Dataset licence | pass |
| Broken links / redirects | internal links resolve; no chains; targets exist | pass |
| noindex | empty country profiles and non-eligible records noindex,follow and out of the sitemaps | pass |
| Performance | image sizes (warning rule), data in the HTML, justify script | pass (Lighthouse on live data after launch) |
| Mobile | unchanged design; viewport meta on every page | unchanged |
| Manual (after launch) | Rich Results Test and validator.schema.org on one page per type; Search Console coverage and sitemaps; Bing | owner / launch checklist 9.4 |

### 5.4 Open items
1. Approval pack `SEO-APPROVAL-PACK-2026-11-24.md` (owner\'s report archive, outside this repository) (S1–S36): apply approved texts with a Changelog entry, then
   remove the matching known items/patterns from `seo-known-issues.json`.
2. Hub institution and sector static pages (4.5).
3. Island record links to path URLs (4.6).
4. `SEO_BUILD_API` / `PUBLIC_API_BASE` must reach the API from Netlify's build machines, or every production build stops
   by design (4.5). Check on the first production deploy.
5. Lighthouse and Rich Results checks on the live site; the cookie notice as LCP element.
6. The next 20 content opportunities (brief §19) belong in the validation report once live search data exists (Search
   Console queries); with no traffic data yet they are not listed here.

