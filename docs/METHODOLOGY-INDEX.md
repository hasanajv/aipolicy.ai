# Methodology content blocks — index

**Status: DRAFT, awaiting the owner's approval.** Written 1 Dec 2026 (owner decision "Detailed methodology everywhere", `docs/architecture/DECISIONS.md`). Content only: no page or code was changed; design engineers wire the blocks later.

Every database, observatory and tool that shows figures or classifications has one file in `site/src/content/methodology/`. Each file has the same ten sections, plain language first (`plain`), technical detail in expandable parts (`details`), and a list of shared blocks (`shared`) that are written once in `_shared.json`.

The AI Law Provision Matrix is **not** here: its methodology is written separately (`site/src/content/law-provisions-method.json`). That file did not exist when these blocks were written, so they follow the ten-part outline of the task; align the two shapes when it lands.

## The ten sections (same order in every file)

| # | id | Section |
|---|---|---|
| 1 | `what` | What it is, and what it is not |
| 2 | `scope` | Scope and inclusion rule (verbatim from code) |
| 3 | `sources` | Sources and how they are collected |
| 4 | `fields` | Fields and classifications (link to the codebook) |
| 5 | `evidence` | Evidence for each record (source, quote, date + precision + basis) |
| 6 | `checks` | How records are checked and approved |
| 7 | `figures` | How every figure and chart is calculated |
| 8 | `updates` | Update cycle, last updated and staleness |
| 9 | `limits` | Limits and coverage |
| 10 | `versions` | Versions, downloads and citation |

## Files

| Key | Kind | Name | File | Public page it belongs to | Codebook | Existing text it builds on |
|---|---|---|---|---|---|---|
| `law-and-standards` | database | Global AI Law & Standards Database | `site/src/content/methodology/law-and-standards.json` | `/intelligence-hub/law-and-standards/` | `docs/codebooks/law-and-standards.md` | site/src/content/hub/ui.json › methodology |
| `enforcement` | database | AI Enforcement & Litigation Tracker | `site/src/content/methodology/enforcement.json` | `/enforcement/` | `docs/codebooks/enforcement.md` | site/src/content/enforcement.json › methodology (APPROVED, 18 Nov 2026) |
| `incident-map` | database | AI Incident Map | `site/src/content/methodology/incident-map.json` | `/registry/incident-map/` | `docs/codebooks/incident-map.md` | site/src/content/incident-map.json › methodology |
| `algorithm-register` | database | Global Algorithm Register | `site/src/content/methodology/algorithm-register.json` | `/intelligence-hub/algorithm-register/` | `docs/codebooks/algorithm-register.md` | site/src/content/hub/ui-register.json › methodology |
| `impact-assessments` | database | AI Impact Assessment Registry | `site/src/content/methodology/impact-assessments.json` | `/impact-assessments/` | `docs/codebooks/impact-assessments.md` | site/src/content/impact-assessments.json › methodology (APPROVED, 18 Nov 2026) |
| `evaluations` | database | AI System Evaluation & Audit Database | `site/src/content/methodology/evaluations.json` | `/evaluations/` | `docs/codebooks/evaluations.md` | site/src/content/evaluations.json › methodology (DRAFT, WP3.4) |
| `accountability` | database | AI Accountability & Remedy Database | `site/src/content/methodology/accountability.json` | `/accountability/` | `docs/codebooks/accountability.md` | site/src/content/accountability.json › methodology (DRAFT, WP3.4) |
| `standards-implementation` | database | Standards Implementation Tracker | `site/src/content/methodology/standards-implementation.json` | `/standards-implementation/` | `docs/codebooks/standards-implementation.md` | site/src/content/standards-implementation.json › methodology (APPROVED, 18 Nov 2026) |
| `governance-implementation` | database | AI Governance Implementation Database | `site/src/content/methodology/governance-implementation.json` | `/governance-implementation/` | `docs/codebooks/governance-implementation.md` | site/src/content/governance-implementation.json |
| `research-publications` | database | Research Publications | `site/src/content/methodology/research-publications.json` | `/research-publications/` | `docs/codebooks/research-publications.md` | site/src/content/research-publications.json › methodology (DRAFT) |
| `frontier-ai` | observatory | Frontier AI & Model Intelligence Observatory | `site/src/content/methodology/frontier-ai.json` | `/observatories/frontier-ai/` | `docs/codebooks/observatory-frontier-ai.md` | GET /v1/observatories/frontier-ai/method (served by the API); docs/WORDING-PACK-OBSERVATORIES.md |
| `ai-research` | observatory | AI Research Intelligence Observatory | `site/src/content/methodology/ai-research.json` | `/observatories/ai-research/` | `docs/codebooks/observatory-ai-research.md` | GET /v1/observatories/ai-research/method (served by the API); docs/WORDING-PACK-OBSERVATORIES.md |
| `ai-safety` | observatory | AI Safety & Alignment Observatory | `site/src/content/methodology/ai-safety.json` | `/observatories/ai-safety/` | `docs/codebooks/observatory-ai-safety.md` | GET /v1/observatories/ai-safety/method (served by the API); docs/WORDING-PACK-OBSERVATORIES.md |
| `ai-geopolitics` | observatory | AI Geopolitics & Strategic Intelligence Observatory | `site/src/content/methodology/ai-geopolitics.json` | `/observatories/ai-geopolitics/` | `docs/codebooks/observatory-ai-geopolitics.md` | GET /v1/observatories/ai-geopolitics/method (served by the API); docs/WORDING-PACK-OBSERVATORIES.md |
| `ai-risk` | observatory | AI Risk Intelligence Observatory | `site/src/content/methodology/ai-risk.json` | `/observatories/ai-risk/` | `docs/codebooks/observatory-ai-risk.md` | GET /v1/observatories/ai-risk/method (served by the API); docs/WORDING-PACK-OBSERVATORIES.md |
| `ai-socioeconomic` | observatory | AI Socioeconomic Impact Observatory | `site/src/content/methodology/ai-socioeconomic.json` | `/observatories/ai-socioeconomic/` | `docs/codebooks/observatory-ai-socioeconomic.md` | GET /v1/observatories/ai-socioeconomic/method (served by the API); docs/WORDING-PACK-OBSERVATORIES.md |
| `compare` | tool | Compare jurisdictions | `site/src/content/methodology/compare.json` | `/research/compare/` | — | site/src/content/arms/analysis.json › method (DRAFT); docs/ANALYSIS-METHODOLOGY.md (generated from api/src/modules/analysis/definitions.ts; DRAFT) |
| `trends` | tool | Trends | `site/src/content/methodology/trends.json` | `/research/trends/` | — | site/src/content/arms/analysis.json › method (DRAFT); docs/ANALYSIS-METHODOLOGY.md (generated from api/src/modules/analysis/definitions.ts; DRAFT) |
| `timeline` | tool | Timeline | `site/src/content/methodology/timeline.json` | `/research/timeline/` | — | site/src/content/arms/analysis.json › method (DRAFT); docs/ANALYSIS-METHODOLOGY.md (generated from api/src/modules/analysis/definitions.ts; DRAFT) |
| `signals` | tool | Signals | `site/src/content/methodology/signals.json` | `/research/signals/` | — | site/src/content/arms/analysis.json › method (DRAFT); docs/ANALYSIS-METHODOLOGY.md (generated from api/src/modules/analysis/definitions.ts; DRAFT) |
| `news-top5` | tool | AI Policy News: the daily top five | `site/src/content/methodology/news-top5.json` | `/news/` | — | docs/NEWS-DIGEST.md; docs/WORDING-PACK-NEWS-PUBLICATIONS.md |
| `search` | tool | Search | `site/src/content/methodology/search.json` | `/search/` | — | docs/SEARCH.md |

Shared blocks: `site/src/content/methodology/_shared.json` — `collection`, `evidence`, `programChecks`, `approval`, `firstRelease`, `verificationDimensions`, `updateCycle`, `glance`, `dbCharts`, `trackerFigures`, `downloads`, `citation`.

## File shape

```json
{
  "_status": "DRAFT …",
  "key": "enforcement", "kind": "database | observatory | tool", "name": "…", "title": "…", "lede": "…",
  "page": "/enforcement/", "codebook": { "page": "docs/codebooks/enforcement.md", "data": "docs/codebooks/json/enforcement.json", "common": "docs/codebooks/COMMON.md" },
  "existingText": "the approved or draft text this block builds on",
  "sections": [
    { "id": "what", "h": "1. What it is, and what it is not",
      "plain": ["short sentences, reading grade 9 or below"],
      "shared": ["ids of blocks in _shared.json, shown after the plain text"],
      "details": [ { "h": "…", "text": "…", "list": ["…"], "table": { "head": ["…"], "rows": [["…"]] }, "code": "verbatim code", "source": "file the statement was read from" } ] }
  ]
}
```

- `plain` is the public plain-language text. `details` are the expandable technical parts; each names its `source` in the code or the codebooks.
- Text marked "(verbatim)" is quoted from the code, a codebook or a generated method. Where the code marks it DRAFT, the leading "DRAFT — " was removed and the whole file is DRAFT.
- **No figure is typed in these files.** Counts, dates and "last updated" are read live from the API. The only numbers are rule constants (thresholds, windows, limits) and dated historical facts with their source (for example the initial collections of 24 Nov 2026).
- Hidden features (`site/src/content/features.json`) are not described as operating: Ask aipolicy, AI-written articles and briefings, subscriptions, accounts, alerts, Bias Registry intake, advisory reviews, Research Lab participation, research reports.

## How the blocks were made

| Kind | Read from |
|---|---|
| Databases on the shared scaffold (Enforcement, Evaluations, Impact Assessments, Standards Implementation, Accountability, Research Publications) | `docs/codebooks/json/<db>.json` (written from `api/src/modules/datasets/*/definition.ts` on 1 Dec 2026), `api/src/modules/observatory/public.ts` (`/stats`, lists, filters), `site/src/components/observatory/*Explorer.jsx` (which charts the page draws), `api/src/modules/targets/registry.ts` |
| Law & Standards, Incident Map, Algorithm Register, Governance Implementation | their codebooks, `api/src/routes/intel.ts`, `incidents.ts`, `algorithms.ts`, `governance.ts`, `api/src/intel/classify.ts`, `api/src/modules/publishing/datasets.ts` |
| Observatories | `api/src/modules/observatories/trackers/registry.ts`, `safety-geopolitics.ts`, `risk-socioeconomic.ts` (trackers, headline figures, charts, key questions — dumped from the running registry), `query.ts`, `value-charts.ts`, `overview.ts`, `method.ts`, `dates.ts` |
| Compare, Trends, Timeline, Signals | `docs/ANALYSIS-METHODOLOGY.md` (generated from `api/src/modules/analysis/definitions.ts`), `api/src/modules/analysis/tools.ts`, `engine.ts`, `api/src/routes/analysis.ts` |
| Daily top five | `docs/NEWS-DIGEST.md`, `api/src/news/digest.ts` |
| Search | `docs/SEARCH.md` |
| Checking and approval (shared) | `api/src/modules/verification/store.ts`, `release-gate.ts`, `ai-check-account.ts`, `api/src/jobs/first-release-approve.ts`, `docs/architecture/DECISIONS.md` (24 Nov and 1 Dec 2026), `docs/codebooks/COMMON.md` |
| Update cycle (shared) | `api/src/modules/targets/registry.ts`, `status.ts`, migration `361_target_status.sql` |

## Reading level

The `plain` text of every file was measured with a Flesch–Kincaid estimate (syllables by hyphenation dictionary). Every file is at grade 8.0 or below as a whole. A few single sections that must name official bodies or list statuses read at grade 9 to 12 (for example "Fields and classifications" of Enforcement and Law & Standards).

## Related

- Wording for approval: `docs/WORDING-PACK-METHODOLOGY.md`
- Disagreements between code, codebooks and existing text: `docs/METHODOLOGY-CODE-GAPS.md`
- Codebooks: `docs/codebooks/README.md`
