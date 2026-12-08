# AIPolicy News — technical documentation

AIPolicy News publishes the most important AI developments worldwide, not the largest number of them. Every stage
below is a background job on the platform's persistent queue (`intel_jobs`), visible in the admin panel
(AIPolicy News → Control centre). Nothing is public until an editor approves it, or, if an admin switches on automatic
publication, until it passes every check for automatic publication.

## 1. Audit of the previous implementation (16 November 2026)

| Area | What existed | What was missing |
|---|---|---|
| Sources | 157 registered sources (`api/news-sources.json`): RSS, listing pages, GDELT press search, US Federal Register; robots.txt, conditional requests | Per-source frequency, success rate, last publication, image permission; discovery of new sources |
| Selection | Title-similarity clusters and a rule score; then one AI call per story that both decided and wrote | A cheap assessment stage, weights, separate confidence, diversity rules, duplicate handling against published stories |
| Writing | `news-editor` prompt, grounding of key facts by quotes | Editable/versioned prompt, claim types, 200–300 word checks, copying and repetition checks, cost per article |
| Images | AI illustration made automatically when no publisher image; publisher preview images reused | Licence checks — reusing a publisher's photo without a licence is not acceptable |
| Workflow | `candidate → proposed → published / rejected` | Twelve statuses, scheduling, versions, corrections, archive |
| Costs | `ai_runs` with tokens | Prices, cost per call and article, budgets enforced before calls, model per task |
| Site | One newsroom list and a story page by id | Front page, sections, regions, search, SEO article URLs, structured data, sitemap |

What was kept: the source register and collector (`news/ingest.ts`, `news/web.ts`), the `news_items` and `news_stories`
tables (extended), the AI layer (`ai/llm.ts`, extended), admin authentication, roles and the audit log, the job queue
of the Intelligence Hub (shared), the subscription system. The old desk pipeline (`news/pipeline.ts`), admin modules
(`admin/newsdesk.ts`, `admin/newsroom.ts`) and the automatic illustration were retired.

## 2. Pipeline

```
scheduler (worker job "news", every 10 min)
  └─ news_crawl   one job per due source (each at its own frequency; RSS/Atom first, listing pages, search APIs)
  └─ news_cycle   at most every 20 min, after the crawls
       1. dates       items from listing pages get their real date from the page, or are filtered as "undated"
       2. normalise   language, normalised headline, 64-bit simhash fingerprint; headline embeddings (cheap)
       3. filter      rules, no AI: old (> 72 h), thin, promotional, explainer/listicle, clickbait, recycled, opinion
       4. Hub         verified Hub developments of the highest significance become candidates (once each)
       5. cluster     same event = same URL, near-identical fingerprint, overlapping headlines (4 days), or close
                      headline embeddings across languages; repeats of selected/published stories → "duplicate"
       6. pre-score   credibility tier, independent sources, official involvement, recency, subject signals in
                      12+ languages; below the threshold the story is never sent to the AI
       7. assess      economical model, 15 stories per call, headlines and short excerpts only; seven dimension
                      scores (weights applied in code), separate factual confidence, category, tags, countries,
                      sensitivity; cached, reassessed only if the cluster grows by half
       8. select      daily target (default 5, maximum 8): best score first, never below the minimum score (60),
                      confidence at least "medium"; diversity: second story about the same organisation −12,
                      third in a category −8, third about a country −6, commercial stories capped at 40 %; breaking
                      stories (score ≥ 88, high confidence) may exceed the target up to 2 a day
  └─ news_write   one job per selected story
       9. evidence    up to five sources (official first, one per publisher); article text only where robots.txt
                      allows (cached 30 days); only relevant paragraphs, capped per source; instruction-like
                      lines removed; Hub records with their verified legal status
      10. write       economical writing model (escalation model for breaking, legal, conflicting or 5+ sources);
                      structured output; the model may decline ("hold") and ask for editorial review
      11. check       deterministic checks (below); a second AI review only for risky or uncertain articles
      12. images      the sources' images recorded as candidates; used only with a licence on record
      13. route       "awaiting verification", or "approved" only when automatic publication is on and the
                      story qualifies; then scheduled to the next publication slot
publisher (worker job "news-publish", every minute) publishes scheduled articles that are due
daily briefing (worker job "news-daily", 19:40 UTC) from that day's published articles only
source discovery (worker job "news-discover", daily) suggests domains that keep reporting assessed stories
```

Statuses: `discovered → (duplicate) → assessed → selected → awaiting_generation → generated → awaiting_verification →
approved → scheduled → published`, exits `rejected` and `archived`.

## 3. Checks before an article can be approved (`news/quality.ts`)

Blocking: length (200–300 words, with a small margin), every factual claim and official statement quoted word for
word from its source, every number and date present in a source, event date not in the future, valid references,
category active, no copying of 30+ consecutive words. Review (an editor must look; may override with a reason):
headline form, subtitle length, promotional or generic AI phrasing, attribution in the text, 18+ consecutive words
shared with a source, long quotations, repeated sentences, near-repeat of a recent headline, second AI review.
Always needs a person, whatever the settings: legal developments, sensitive (legal, political, allegation,
conflicting, health, security) stories, conflicting sources, confidence below high, allegations, breaking news, a
single unofficial source.

A published article changes only with a public correction or update note; its URL never changes. Every change is a
numbered version (`news_story_versions`), every decision is in the audit log.

## 4. Models and costs

Models are set per task in the admin panel (Settings), not in code. Defaults after a side-by-side test on 15 real
candidates (16 November 2026):

| Task | Default | Why |
|---|---|---|
| Assessment | `gpt-5-mini` | ranked significant developments clearly above routine ones; `gpt-5-nano` compressed everything into 40–57 and missed an event listing. Measured: $0.0086 per batch of 15 (nano: $0.0017) |
| Writing | `gpt-5-mini` | economical; escalation model empty by default |
| Second review | `gpt-5-mini` | only for risky or uncertain articles |
| Embeddings | `text-embedding-3-small` | headline clustering across languages |

Cost controls run in the backend before every call (`news/config.ts → budgetGate`): calls per day, dollars per day and
per month, and a refusal to call a model without a price while a money limit is set. A job stopped by the budget is
postponed (an hour, or to the next day), not failed. Every call is recorded with tokens, cached tokens, time and cost
(`ai_runs.cost_usd`, `ref` = the story). Prices are an admin's to confirm (AI costs → Prices); they were pre-filled
with OpenAI's list prices as published in August 2025. The cost simulator uses measured averages once five calls of a
task exist, and says so; otherwise it labels its assumptions. Crawling and image storage are shown separately.

## 5. Images

1. The image a source published with its article: recorded as a candidate; approved automatically only when an admin
   has recorded a licence and a credit line for that source (for example a government whose photographs are public
   domain). 2. Openverse search (openly licensed, machine-readable licences), on an editor's request. 3. An image added
   by an editor with its licence. 4. None: the site shows a typographic cover for the category. An AI illustration is
   made only when an editor requests one for a specific story and states the purpose; it is labelled as AI-generated.
Approved images are downloaded once (deduplicated by SHA-256), stored as AVIF, WebP and JPEG at 480/960/1600 px.

## 6. Public API and site

`/v1/news/front`, `/v1/news` (category, tag, region, country, q, from, to, sort, page), `/v1/news/article/:slug`,
`/v1/news/all` (site build), `/v1/news/meta`, `/v1/news/briefing(s)`, `/v1/news/sitemap.xml` (Google News, 48 h),
`/v1/news/feed.xml`, `/v1/news/images/:sha/:w.:fmt`, `/v1/news/push/*`. Only published articles are ever served.
Most read appears only with at least 30 real page views in 7 days. The site builds `/news/<slug>/` pages with
NewsArticle structured data, canonical URLs and Open Graph tags; `/news/article/?slug=` serves articles published after
the last build until `SITE_REBUILD_HOOK` triggers a rebuild (since 24 Nov 2026, owner decision D3: the worker job
`seo-rebuild` calls it at most every 6 hours and only if the published set changed; `modules/publishing/rebuild.ts`).

## 7. Security and copyright

Crawled text is untrusted: it is passed to models as data, instruction-like lines are removed, outputs are checked in
code. URLs are validated as public http(s) before fetching. No paywall or login is bypassed; robots.txt is honoured
for feeds, pages and article text. Articles are original summaries of attributed facts (copying checks above); source
links are always shown. Keys stay in environment variables. Money settings are admin-only; editors can edit,
approve and publish.

## 8. Environment variables

`OPENAI_API_KEY`, `OPENAI_MODEL` (fallback model when a task has none), `OPENAI_EMBED_MODEL`, `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (web push), `SITE_REBUILD_HOOK` (optional), `PUBLIC_SITE_URL`, `PUBLIC_API_URL`.

## 9. Tests

`api/test/news-v2.test.ts`: rules (filters, fingerprints, regions), weights and diversity selection, prices, article
checks, and the full pipeline from crawl to publication with a fake model (clustering, assessment, writing, review
routing, image licence, publication, public API, search, sitemap, corrections, versions), plus the budget stop.

## 10. Real run, 16 November 2026 (scratch database, real sources, real OpenAI models)

| Stage | Result |
|---|---|
| Crawl | 157 registered news sources queued; 126 succeeded, 1,119 items from 82 sources. Not reachable: 27 sources with no feed and no readable page (Reuters, AFP, Financial Times, Euractiv, OpenAI, …: they block automated readers; not worked around), 2 blocked by robots.txt (El País, netzpolitik.org), GDELT rate-limited (retried) |
| Dates | 60 listing-page items checked: 40 dated from the page, 20 filtered as undated |
| Filter | 770 older than 72 hours, 3 listicles, 3 thin, 1 opinion, 1 promotional; 321 kept |
| Cluster | 321 items → 314 stories; 85 above the pre-score |
| Assess | 31 stories in 3 calls to `gpt-5-mini`: $0.019; 11 judged not news (including archival Copyright Office pages) |
| Select | 4 stories (EU FRIA template consultation, UN–Barbados AI Safety Summit, a Ghanaian lab's LLM jailbreak report, a single-source Nvidia/Treasury claim) |
| Write | 4 calls, $0.0027–$0.0044 each, 221–268 words. The writer **held** the Nvidia/Treasury claim (single AI-generated monitor entry, no primary source). Every article waited for an editor; checks flagged long runs shared with a source and long quotations for review |
| Embeddings | 321 headlines, $0.0001 |

Earlier runs found and led to fixes for: malformed model fields failing a whole batch (now validated per field, and over-long values trimmed at a word boundary), unpriced usage on failed calls (now recorded), listing-page items carrying the crawl time as their date (now dated from the page or filtered), and invented dates (blocked by the date check).

## 11. Dataset updates and the article correction history (M7.6, 23 Nov 2026)

* **Dataset updates as candidates** (`api/src/news/dataset-updates.ts`, migration 186, table `news_dataset_updates`): each
  news cycle (and "Look now" in *AIPolicy News → Dataset updates*) records, by a fixed rule, every record that became public
  in a listed database after the feature was switched on (`settings news.dataset_updates.since` = the migration time):
  Incident Map cases, Law & Standards records, observatory records (each by its own public rule, from
  `modules/intelligence/datasets.ts`), approved Governance indicators; the Algorithm Register as one candidate per register
  jurisdiction and day. An editor **adds one to the stories** (a `discovered` story whose single source item is the record's
  public page, source `aipolicy-datasets`, never crawled; Law & Standards records also get a `record` story link) or **sets
  it aside with a reason**. Nothing is drafted (AI is off) and nothing is published: the story waits like every other
  candidate and needs an editor's approval as always. A candidate whose record stopped being public is marked "no longer
  public" and cannot be added. Admin API `/admin/api/news/dataset-updates` (news area). On a copy of the preview database:
  0 candidates since the migration (correct: nothing newly published); with the date moved back to 1 Nov 2026 as a dry look,
  550 records (366 Law & Standards, 184 Incident Map) and 48 Register groups (9,821 entries) — the watermark exists so that
  the bulk imports are not offered as news.
* **Public correction history per article**: every correction or update note on a published article is also a published
  entry of `corr_entries` linked to the article version (`news/publish.ts`); earlier notes copied once by migration 186.
  Public: `GET /v1/corrections/records/news/{slug}`. Page section DRAFT (`site/src/components/CorrectionsHistory.astro`,
  shown only on the unlisted `/corrections/record/`); the article page itself is unchanged. See `docs/CORRECTIONS.md`.


### 11.2 aipolicy updates (Phase 4, 7 Dec 2026)
Short articles about aipolicy's own records, category `aipolicy-update` (label "aipolicy update"; the section and the app
filter appear once there is one). Kinds: launch, Index edition, monthly round-up, promise status, bill stage, correction;
one fixed template each (`api/src/news/update-articles.ts`), written by Claude Code in the monthly session or automatically
for the round-up, never by the platform AI. Check before saving: every number is among the facts read from the records,
120-250 words, links to aipolicy pages only, no claim words ("first", "biggest", ...). Passed → published (decision P);
failed, "not kept", a named private individual or held → waits for the owner. Limits: one round-up a month, one per launch,
other kinds 3 in 7 days. Not counted in the daily target and excluded from the daily selection and briefing. Admin: AIPolicy
News → aipolicy updates (Accept, Edit with re-check, Unpublish with reason; never delete). CLI: `npm run news:update-article`.
Newsletter and push links: when those channels are switched on, they link to the article (not built yet; proposal).
Scheduling (Phase 5, 8 Dec 2026): an article may carry a publication time (`scheduledFor`; CLI `npm run news:update-article --
<kind> <subject_key> <facts.json> <publish-at>`; in a committed file `publish_at`). It then waits as "scheduled" (not public)
and the news publisher (worker job news-publish) releases it when due, so the articles of one job are spread over the
following weeks. The weekly limit counts each article on the date it appears. Committed files in `api/data/monthly/<YYYY-MM>/`
(importer `update-article`, optional `hold` reason) are written by the monthly import, so the live server gets them
without a database password.
