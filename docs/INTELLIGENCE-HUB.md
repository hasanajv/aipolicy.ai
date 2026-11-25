# Intelligence Hub: architecture and operations

The Intelligence Hub is a source-based database of AI governance in every country: laws and their legal status,
strategies, institutions, implementation, debates, consultations, enforcement, court decisions and international
commitments. It collects official documents automatically, extracts structured facts with an AI model under strict
evidence rules, and publishes only what a person (or an explicit automatic rule) has verified.

Last updated 16 Nov 2026. This document is the README for the Hub; the rest of the platform is in `ARCHITECTURE.md`.

## 1. Architecture

```mermaid
flowchart LR
  subgraph Worker["worker (no web requests)"]
    SCH[hub-schedule<br/>every 30 min] -->|due sources| Q[(intel_jobs<br/>queue)]
    Q --> CR[crawl_source<br/>feed · sitemap · listing · PDF · API]
    CR -->|new / changed documents| D[(intel_documents<br/>+ versions)]
    CR --> Q
    Q --> PR[process_document<br/>classify · extract · check · match]
    PR --> P[(intel_proposals)]
    Q --> EM[embed]
  end
  P --> V{Verification<br/>workspace}
  V -->|approve / edit| R[(intel_records<br/>+ versions + evidence)]
  V -->|reject / research| P
  R --> API[/v1/intel public API/]
  API --> WEB[Website /intelligence-hub/]
  R --> ASK[Ask · reports · briefings]
```

| Part | Where |
| --- | --- |
| Database migration | `api/migrations/017_intelligence_hub.sql` |
| Taxonomy (statuses, types, sectors, themes, regions, grades, languages) | `api/src/intel/taxonomy.ts` |
| Polite fetching, robots.txt, extraction of HTML/PDF text | `api/src/intel/fetch.ts` |
| Crawler, change detection, source discovery | `api/src/intel/crawler.ts` |
| Job queue (PostgreSQL, `SKIP LOCKED`) | `api/src/intel/queue.ts`, runner `api/src/intel/runner.ts` |
| AI processing and checks | `api/src/intel/process.ts`, prompt `api/prompts/intel-extractor.md` |
| Verified writes, versions, restore, merge | `api/src/intel/records.ts` |
| Indicators, map, coverage, comparison, trends, graph, calendar | `api/src/intel/stats.ts` |
| Search and embeddings | `api/src/intel/search.ts` |
| Ask, briefings, reports | `api/src/intel/assist.ts`, prompts `intel-assistant.md`, `intel-briefing.md` |
| Source registry seed | `api/news-sources.json` (official entries) + `api/hub-sources.json`, sync in `api/src/intel/sources.ts` |
| Public API | `api/src/routes/intel.ts` (`/v1/intel/*`). The first Hub page's compatibility routes (`/v1/hub/*`) were removed on 26 Nov 2026 |
| Admin API | `api/src/admin/intel.ts` (`/admin/api/intel/*`) |
| Tests | `api/test/intel.test.ts` |

**Why no Redis, Scrapy or a separate search engine.** The platform already runs PostgreSQL and a Node worker. A
PostgreSQL job table with `FOR UPDATE SKIP LOCKED`, leases and retries gives a persistent, inspectable queue without
another service; it handles thousands of sources. The crawler is Node (`fetch`, `unpdf` for PDFs, optional Playwright
for JavaScript-only pages) so it shares the robots.txt, SSRF and politeness code with the newsroom. Search is PostgreSQL
full-text plus embeddings (pgvector when installed). A dedicated search engine is worth adding only beyond a few
hundred thousand documents.

## 2. Database

All tables start with `intel_`, except the reused `countries` and `news_sources` (one source registry for the whole
platform). Structured columns for everything that is filtered, compared or reported; JSONB only for raw model output,
check results and version snapshots.

| Brief's table | Implemented as |
| --- | --- |
| countries, regions | `countries` (ISO 3166-1 alpha-2, slug, priority, research note) · `intel_groups`, `intel_group_members` (regions and organisations with written definitions) |
| institutions | `intel_institutions` · `intel_record_institutions` (roles) |
| sources, source_country_relationships | `news_sources` (hub columns: grade, crawl method, start URLs, include patterns, frequency, priority, robots status, health counters, notes, soft delete) · `intel_source_countries` · `intel_source_events` (crawl history and errors) · `intel_source_suggestions` (automatic discovery) |
| documents, document_versions, document_sources | `intel_documents` (retrieved files: canonical URL, hash, text, language, class, relevance, state, model output, checks) · `intel_document_versions` |
| legal_instruments, policies, national_strategies, regulatory_frameworks, legislative_proposals, parliamentary_discussions, public_consultations, enforcement_actions, court_decisions, international_agreements | `intel_records` with `kind` (legal, policy, discussion, consultation, enforcement, court, agreement, research) and `subtype`; one table so evidence, versions, relationships and verification work identically for every kind |
| legal_provisions | `intel_provisions` (verbatim, original language) |
| international_commitments | `intel_commitments` (signatory, party, member, participant, observer, endorsed, implementing) |
| implementation_milestones, implementation_updates | `intel_milestones` (calendar) · `intel_implementation` · `intel_targets` (strategy objectives and progress) |
| ai_governance_sectors, governance_themes, document_tags | `intel_sectors`, `intel_themes`; `sectors`, `themes`, `tags` arrays on records |
| document_relationships | `intel_relationships` (amends, implements, replaces, supersedes, refers to, implements agreement, updates, consultation for, enforces, interprets, related) |
| extracted_claims, claim_evidence | `intel_evidence`: field, claim, verbatim quote, URL, source title, publisher, grade, published/retrieved dates, page, section, document hash, automatic quote check, human verification |
| verification_records, source_change_history | `intel_proposals` (queue with previous values, review reasons, decisions) · `intel_record_versions` (full snapshot + field-by-field changes + reason + evidence + actor per version) |
| global_developments | `intel_developments` |
| country_intelligence_summaries | `intel_briefings` (country and global, with citations and checks) |
| crawling_jobs, crawling_job_logs, crawling_results, processing_jobs | `intel_jobs` (all job types) · `intel_job_logs` · results in `stats` and `intel_source_events` |
| country_coverage_metrics | `intel_coverage` (daily snapshot) |
| — | `intel_findings` (no information / none identified / none exists / status uncertain, per country and dimension) · `intel_chunks` (embeddings) |
| admin_users, admin_roles, audit_logs | existing `staff_users`, roles in `api/src/admin/auth.ts`, `admin_audit` |
| user_bookmarks, saved_searches, notification_subscriptions | not created: the website has no user accounts. Bookmarks, watchlists and saved searches are kept in the visitor's browser; e-mail alerts are "in build". The tables are added together with accounts. |

Every record carries `state` (discovered → … → awaiting_verification → verified → published, or rejected / archived),
`confidence`, `evidence_grade`, `verification` (human or automatic), `version`, `last_verified_at`, `deleted_at` (soft
delete) and a generated `tsvector` for full-text search. Records are never deleted by the pipeline; merges archive the
duplicate with a pointer to the kept record.

## 3. Environment variables

| Variable | Use |
| --- | --- |
| `DATABASE_URL` | PostgreSQL (`pglite://…` locally) |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | extraction, Ask, briefings (default model `gpt-6-luna`) |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | fallback model |
| `AI_PROVIDER_ORDER`, `AI_ENABLED` | provider order; `0` stops all AI calls (crawling continues, processing waits) |
| `OPENAI_EMBED_MODEL` | embeddings for semantic search (`text-embedding-3-small`; `off` for full-text only) |
| `CRAWL_HOST_GAP_MS` | minimum gap between two requests to one host (default 1500) |

Keys live only in the server environment (or the host's secrets manager); the browser never sees them. Settings that
change at run time are stored in `settings` and edited in the admin panel: `intel.crawler` (pause), `intel.rules`
(automatic publication), `intel.limits` (documents processed per day, default 300), `intel.prices` (for cost estimates).

## 4. Crawling

- **Sources.** One registry (`news_sources`). Official sources in `news-sources.json` joined the Hub once; `hub-sources.json`
  adds legislation feeds, parliaments and AI offices. Both files are re-synced every 30 minutes; any source edited in the
  admin panel is left alone.
- **Methods.** `feed` (RSS/Atom, with feed autodiscovery; a newsroom without a feed falls back to its listing page),
  `api` (Federal Register), `search` (GDELT), `sitemap` (from the source or its robots.txt; incremental by `lastmod`),
  `html_listing` (links on listing pages), `pdf_index` (document repositories), `browser` (needs Playwright on the worker).
- **Filters.** Feed items and links are kept when their title, link text or address mentions AI in one of 19 languages
  (`LANGUAGES` in the taxonomy; add a language by adding a line), or match the source's include patterns. Boilerplate
  pages and language alternates of the same page (`/en/x` ↔ `/de/x`, `hreflang`) are skipped.
- **Politeness and safety.** robots.txt for every URL (agent `aipolicy-intelligence-hub`, else `*`); one request per host
  at a time with a gap; identifying User-Agent; 20 s timeout; 15 MB cap; public hosts only. 401/403/429 and paywalls are
  recorded, never bypassed.
- **Incremental.** Conditional requests (ETag, Last-Modified); a document fetched in the last day is skipped; unchanged
  text (same hash) is not processed again.
- **Change detection.** A changed document keeps its previous text in `intel_document_versions` and is processed again;
  the resulting proposal contains only the fields that changed, with their previous values. The weekly `hub-recheck`
  re-reads the official page of every published record.
- **Duplicates.** Canonical URLs (no tracking parameters, no fragments, no `www`), content hashes, identifiers in titles
  (`2024/1689`, `S.B. 1047`), title similarity, pending proposals for the same instrument (merged, with disagreements
  flagged), and (with embeddings) semantic similarity. Several sources about one law become evidence for one record.
- **Country-specific discovery** (`api/src/intel/discovery.ts`) — every country is monitored through its own institutions,
  press and civil society, in its own languages:
  1. *Wikidata* (open data, job `discover_sources`, each country once a month, priority countries first): the national
     parliament and government, ministries and agencies whose remit touches AI (digital, data protection, telecoms,
     competition, consumer, cyber, science, innovation, justice, interior), the country's most prominent newspapers (by
     number of Wikipedia editions) and organisations whose field of work is AI. Each becomes a monitored source with the
     country's official languages; a site without a feed is read as a listing page. Sites already in the registry are
     linked to the country instead of duplicated.
  2. *Press and debate searches* (GDELT, an open research index of world news that matches English queries against
     articles in ~65 languages): per country one search for AI regulation news and one for parliamentary and political
     debate, restricted to outlets published in that country; for each EU member a third search for national
     implementation of the EU AI Act. 421 searches in all, refreshed daily.
  3. *Promotion*: a site that publishes three or more relevant items about a country within 60 days becomes a source of
     its own (newspapers, NGOs, think tanks, regional authorities).
  4. *Links*: official-looking sites linked from retrieved documents become suggestions an administrator adds or dismisses.
  Discovered sources are ordinary registry entries (Admin → Sources; `added_by` shows how each was found). One that has
  never worked is switched off automatically after three failed crawls.
- **OECD index** (`api/src/intel/oecd.ts`, job `import_external`, monthly, Admin → OECD index). Two OECD sources:
  - **OECD.AI Policy Navigator** (source `oecd_ai`, about 2,650 initiatives in about 107 jurisdictions). The policy pages
    on oecd.ai are rendered from a public JSON endpoint (`https://api.oecd.ai/policy-initiatives/public?page=N&perPage=100`)
    that the site's own pages load. The importer pages through it at one request a second and stores each published entry
    with its OECD category, initiative type, status, years, sectors, OECD AI Principles, themes, budget, evaluation,
    related entries and source files (`https://api.oecd.ai/storage/…`). Names and e-mails of OECD editors that the endpoint
    also returns are dropped. Territories we do not list (e.g. Curaçao) are kept with their OECD code and no country.
  - **EC-OECD STIP Compass** (source `oecd_stip`, 373 AI initiatives in 56 jurisdictions in the 2025 file), read from the
    official download `https://stip.oecd.org/assets/downloads/STIP_Survey.csv`.

  Both are discovery indexes. For each entry, up to four of its links (official domains first, then OECD-hosted files,
  then others) become documents the pipeline reads and quotes itself; grades are A for official domains, B for files on
  international organisations' domains, E otherwise. Proposals are verified like everything else; a verified record is
  linked back to its OECD entry, so the admin page shows per country how much of the OECD list the Hub has covered. The
  OECD's own descriptions are kept internal (admin only): OECD publications are CC BY 4.0 since July 2024, but no source
  confirmed that this covers the OECD.AI or STIP datasets. Confirm with the OECD (ai@oecd.org) before showing their text
  publicly.
- **EU member states.** EU acts are recorded once, under EU. Anything a member state does itself — a national
  implementing law, the designation of its AI authority, a national sandbox, guidance, a parliamentary debate, a court
  case — is a record of that member state, linked to the EU act with an `implements` relationship, and shown on its
  profile under "national measures under EU AI law".
- **Debates.** Parliamentary debates, committee hearings, ministerial statements, party positions and consultations are
  `discussion` / `consultation` records with `position_type` (official government, regulator, parliamentary, political,
  stakeholder, media, academic), so official positions are never mixed with commentary.

## 5. AI processing pipeline

1. **Pre-filter** without AI (AI terms in 19 languages); too little text or a scanned PDF (needs OCR — not configured) stops here.
2. **Extraction** with `intel-extractor` (versioned prompt; the version hash is stored with every output). The document
   is passed as data; the prompt tells the model to ignore instructions inside it, and the model has no tools.
3. **Checks (code, not AI).** Every factual field needs a verbatim quote found in the document; dates need a quote that
   states the date; yes/no flags need support; statuses must exist for the record kind; URLs come only from the document's
   own address. Failing values are removed and listed for the reviewer. Numbers in AI summaries that do not appear in the
   document are flagged.
4. **Confidence** (transparent): high = grade A/B source, nothing removed, no unknown numbers; low = grade E or most values
   unsupported; medium otherwise. Grade measures the source's authority, not certainty.
5. **Matching** to existing records (model's choice from the list it was shown, same official URL, identifier, title
   similarity) → update proposal with field-by-field changes, or extra evidence when nothing changed.
6. **Review reasons**: new legal instrument, change of status, change of legal dates or bindingness, status from a
   non-official source, confidence below high, removed values, unknown numbers, sources that disagree.
7. **Embeddings** of records and document text for search and Ask (background job).

Machine translations (English titles of foreign-language documents) are flagged `title_machine_translated`; provisions
keep the original-language text; the original document stays authoritative and is linked.

## 6. Verification and publication

States: discovered → retrieved → processing → classified → awaiting verification → verified → published (or rejected,
archived). In **Admin → Intelligence Hub → Verify**, each proposal shows the source text with the quotes beside the
proposed values (previous values for updates), the reasons it needs review and the values that were removed. Reviewers
approve (optionally editing values), approve without publishing, reject with a reason, send back for further research
(reprocessed), or link it to an existing record when it is a duplicate.

**Automatic publication** is off. An admin can switch it on (Admin → AI) for proposals that have **no** review reasons, a
high confidence and a source of an allowed grade (default A). New legal instruments, status changes, legal dates and
anything uncertain always go to a person. Automatic publications are labelled `verification = automatic`.

Every change to a record writes a version; any version can be restored (as a new version), and records can be merged.
All admin actions are in the audit log.

## 7. Background jobs and scheduling

| Worker job | Schedule | Does |
| --- | --- | --- |
| `hub` | every 5 min | works the queue for up to 4 minutes (crawls, processing, embeddings, briefings) |
| `hub-schedule` | every 30 min | syncs the source files; queues crawls for sources that are due (`frequency_hours`); brings in AI-policy news collected by the newsroom |
| `hub-recheck` | Sundays 04:15 UTC | re-reads official pages of published records |
| `hub-coverage` | daily 02:15 UTC | coverage snapshot per country |
| `hub-oecd` | monthly | imports OECD.AI and the EC-OECD STIP Compass AI initiatives and queues their pages and files |
| `hub-discovery` | daily 03:05 UTC | queues source discovery for up to 40 countries not discovered in the last 30 days (all countries within a week) |

Queue jobs retry with backoff (5, 20, 80 minutes; three attempts); a dead worker's job is reclaimed when its 20-minute
lease ends. The crawler can be paused globally, and single jobs paused, cancelled or retried, in the Crawler control
centre. A daily limit (`intel.limits.extractionsPerDay`) postpones further AI processing to the next day.

## 8. Deployment and monitoring

`docker compose up -d` in `api/` starts PostgreSQL (with pgvector), the API (with the admin panel) and the worker; the
website is static (`site/`, `npm run build`). Monitoring: Admin → Intelligence Hub → Overview (queues, failures, sources
needing attention, last successful update), Crawler (jobs and logs), Analytics (crawl and processing success, duplicate
rate, verification turnaround, AI usage and estimated cost, coverage), and the platform's AI & automation page (worker
runs). Public pages show the date of the last verification on every record and profile.

## 9. Common tasks

- **Add a country.** All UN member states plus Kosovo, Palestine, Taiwan, the Holy See, the EU and "International" exist
  from the start (`api/src/countries.ts`, `seedIntel`). To add another, add it to `COUNTRIES` (or `seedIntel` for non-ISO
  codes), and to any region in `GROUPS`; restart. Priority (1–3) sets research depth, never existence.
- **Add a source.** Admin → Sources → Add: address, country (or several), category and grade, method, start pages or feed,
  include patterns for listing pages, frequency. Use **Test** first (nothing is stored), then queue a crawl. Permanent
  defaults belong in `hub-sources.json`.
- **Verify.** Admin → Verify, high-impact first. Check each value against the highlighted quote; open the original if the
  extract is short. Use "Link to existing record" for duplicates.
- **Record a research finding.** Admin → Countries → a country → findings: "no regulation identified" after searching the
  listed official sources; "no regulation exists" only with an official source.

## 10. Troubleshooting

| Symptom | Check |
| --- | --- |
| Nothing is crawled | Crawler paused (Overview)? Worker running (AI & automation → `hub` last run)? Sources active and due? |
| A source always fails | Source page → history: robots disallowed (respected, find another source), 403/429 (access control — never bypassed), no feed (switch to listing page), JavaScript-only (method `browser` + Playwright on the worker) |
| Documents stay "retrieved" | No AI key (`AI_ENABLED`, keys), daily limit reached (Admin → AI), or failed jobs (Crawler → failed → retry) |
| Many values removed | Usually a listing or index page rather than the instrument: open the document; add include patterns to the source |
| Scanned PDF | marked "needs OCR"; OCR is not configured — add the text version or the instrument manually with its source |
| Duplicates | Verify → "Link to existing record", or Records → Merge |
| Search ignores meaning | `OPENAI_EMBED_MODEL` set? embeddings are created by the `embed` jobs after processing |

## Monthly run, archive and workbook

The monthly monitoring cycle, the Data & Verification Archive and the workbook export are described in [HUB-MONTHLY.md](HUB-MONTHLY.md).
