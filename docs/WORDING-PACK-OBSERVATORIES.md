# Wording pack — Observatories as products (DRAFT, for the owner's approval)

**Date:** 1 December 2026 · **Decision:** owner, 1 Dec 2026 — "observatories need to be different products" (`docs/OBSERVATORIES.md` §0).
**Status:** every string below is **DRAFT** and not approved. Nothing here changes approved copy elsewhere on the site;
the pages concerned (`/observatories/` and the six `/observatories/<slug>/`) are in build and the observatory pages are
noindex. CLAUDE.md content rules checked: in-build tense ("in build", "designed to follow", "will"), no "peer-reviewed"
claim (a preprint is "not peer-reviewed as such"), Ask aipolicy marked "In build" and for paying subscribers only, no
sample data on public pages (the review preview shows real collected candidates under its own label).

## 1. Site copy: `site/src/content/arms/observatories.json` (old → new)

"—" in the old column: a new string. "—" in the new column: removed.

| Key | Old | New (DRAFT) |
|---|---|---|
| `briefing.badge` | — | DRAFT |
| `briefing.placeholder` | — | Briefings start when AI is switched on. |
| `briefing.text` | — | Each month a short briefing will be drafted with AI from this observatory's published items only, citing every item it uses; a person reads and approves it before it appears here. AI is switched off for now, so no briefing has been written — nothing on this page is written by AI. |
| `briefing.title` | — | Monthly briefing |
| `card.latest` | — | Latest activity |
| `card.noActivity` | — | No published items yet |
| `card.open` | — | Open the observatory |
| `card.plannedTracks` | — | Will track |
| `card.published` | — | published items |
| `card.stage.active` | — | Trackers running |
| `card.stage.in_build` | — | Trackers in build |
| `card.tracks` | — | Tracks |
| `description` | Six aipolicy observatories, in build, on frontier AI and models, safety and alignment, AI risk, geopolitics, socioeconomic impact and AI research, from sourced and approved records. | Six aipolicy observatories, in build: each follows one field of AI as it changes — model releases, compute, research, conferences, safety, risk, geopolitics and socioeconomic impact — with its own sources and trackers, reviewed by a person. |
| `difference.databases` | — | Our databases are archives of verified records. They answer “what exists?” |
| `difference.href` | — | /databases/ |
| `difference.kDatabases` | — | Databases |
| `difference.kObservatories` | — | Observatories |
| `difference.label` | — | Observatories and databases |
| `difference.link` | — | Go to the databases |
| `difference.observatories` | — | Our observatories follow a field month by month. They answer “what is happening, and what does it mean?” |
| `empty.text` | Collection starts with the first monthly update. Records will appear here once a person has checked each one against its source and approved it. | — |
| `empty.title` | Nothing published yet | — |
| `evidenceClasses.ai_generated_interpretation` | — | AI-generated interpretation |
| `evidenceClasses.official_unverified` | — | Official source, not independently verified |
| `evidenceClasses.research_finding` | — | Research finding |
| `evidenceClasses.secondary_reporting` | — | Secondary reporting |
| `evidenceClasses.unverified_submission` | — | Unverified submission |
| `evidenceClasses.verified` | — | Verified |
| `failed` | The observatory could not be loaded. Please try again later. | This part could not be loaded. Please try again later. |
| `feed.announcedNote` | — | Announced by the actor itself; not independently verified. |
| `feed.empty` | — | No developments published yet — collection starts with the first monthly update; items are reviewed before publication. |
| `feed.emptyMonth` | — | Nothing published for this month yet. The most recent items: |
| `feed.event` | — | Takes place |
| `feed.inWords` | — | In the source's words |
| `feed.intro` | — | Developments in the field this month, each with its source and the source's own words. |
| `feed.month` | — | Month |
| `feed.showAll` | — | Show all {n} developments of the month |
| `feed.showFewer` | — | Show fewer |
| `feed.source` | — | Source |
| `feed.thisMonth` | — | This month |
| `feed.title` | — | What's new this month |
| `indicators.chart` | — | Show the chart |
| `indicators.empty` | — | No published items to count yet. The chart fills as items are approved. |
| `indicators.inBuild` | — | Indicators come with this observatory's trackers. |
| `indicators.intro` | — | Counts of what the trackers hold, computed by written rules — not measures of importance, and never a ranking. |
| `indicators.month` | — | Month |
| `indicators.outside` | — | {n} items have no date in this window and are not counted. |
| `indicators.table` | — | Show the table |
| `indicators.title` | — | Indicators & timelines |
| `indicators.total` | — | Total |
| `items[ai-geopolitics].related` | Global AI Law & Standards Database / /intelligence-hub/law-and-standards/ · Profiles and comparisons / /intelligence-hub/profiles/ | — |
| `items[ai-geopolitics].short` | National AI strategies, international cooperation, export controls and semiconductor and compute policy. | How states compete and cooperate on AI: strategies, export controls, chips and diplomacy. |
| `items[ai-research].monitors` | Academic publications and working papers · Research reports from institutes · Scientific conferences and new methods · Emerging topics and research debates | New papers, working papers and reports, with their bibliographic details · Research topics month by month · Research institutions · Major AI and AI-policy conferences |
| `items[ai-research].related` | Research library / /research/library/ | — |
| `items[ai-research].short` | Academic publications, working papers and research reports, with their original bibliographic details. | What AI research is published, where, by whom and on which topics — and when the field meets. |
| `items[ai-risk].related` | AI Incident Map / /registry/incident-map/ · AI Enforcement & Litigation Tracker / /enforcement/ · AI Accountability & Remedy Database / /accountability/ | — |
| `items[ai-risk].short` | AI incidents and failures, misuse, discrimination and systemic risks, each marked as documented or potential. | Which AI risks are documented, which are potential and which are speculative — kept apart. |
| `items[ai-safety].related` | AI System Evaluation & Audit Database / /evaluations/ · Standards Implementation Tracker / /standards-implementation/ | — |
| `items[ai-safety].short` | Safety and alignment research, evaluation methods, oversight and published safety frameworks. | How AI systems are tested, aligned and overseen, and which safety frameworks are published. |
| `items[ai-socioeconomic].related` | Global Algorithm Register / /intelligence-hub/algorithm-register/ · AI Impact Assessment Registry / /impact-assessments/ · AI Governance Implementation Database / /governance-implementation/ | — |
| `items[ai-socioeconomic].short` | Evidence on AI and work, productivity, inequality, education, public services and social protection. | What the evidence says about AI and work, productivity, inequality and public services. |
| `items[frontier-ai].monitors` | Frontier model releases and their developers · Documented capabilities and benchmark results, with their source · Open-source and multimodal systems · AI infrastructure and compute | Model releases and their developers · Capabilities and benchmark results, as the developer states them · Open-weight and multimodal models · Compute and AI infrastructure |
| `items[frontier-ai].related` | AI System Evaluation & Audit Database / /evaluations/ | — |
| `items[frontier-ai].short` | Model releases, developers, documented capabilities and benchmarks, open-source releases and compute. | Which models are released, by whom, with what they are stated to do — and the compute behind them. |
| `latestTitle` | Latest published records | — |
| `lede` | Each observatory is a view across the aipolicy databases, the daily news and two new kinds of record, AI models and research publications. Records are collected from free and official sources, and a person approves each one before it is published. Collection starts with the first monthly update. | An observatory is a monitoring service for one field of AI: it follows what is new — model releases, compute, papers, conferences, frameworks — with its own sources and trackers, and shows what is happening. Every item is found by written rules in free sources and checked by a person before it is published. |
| `loading` | Loading the observatory… | Loading… |
| `method.chartsTitle` | — | How the indicators are counted |
| `method.cite` | — | How to cite |
| `method.evidenceTitle` | — | Evidence classes |
| `method.how.collected_monthly` | — | Collected once a month |
| `method.how.not_collected_paid` | — | Not collected: paid access |
| `method.how.not_collected_robots` | — | Not collected: the site refuses automated access |
| `method.how.not_collected_scope` | — | Not collected: a compilation, used as a lead only |
| `method.how.not_collected_terms` | — | Not collected: terms not accepted |
| `method.how.other` | — | Not collected |
| `method.how.read_by_person` | — | Read by a person |
| `method.intro` | — | Where the items come from and how they are chosen and checked. |
| `method.lastCollected` | — | last collected |
| `method.licence` | — | Licence |
| `method.rulesTitle` | — | Rules |
| `method.scopeTitle` | — | What each tracker holds |
| `method.sourcesTitle` | — | Sources |
| `method.title` | — | Sources & method |
| `monitorsTitle` | What it is built to follow | — |
| `nav.briefing` | — | Briefing |
| `nav.feed` | — | What's new |
| `nav.indicators` | — | Indicators |
| `nav.label` | — | On this page |
| `nav.method` | — | Sources & method |
| `nav.related` | — | Related databases |
| `nav.summary` | — | At a glance |
| `nav.trackers` | — | Trackers |
| `offline` | The observatory is not connected yet on this version of the site. | This version of the site is not connected to the observatories yet: the trackers and charts below show their structure only. |
| `open` | Open | — |
| `pageTitle` | AI Observatories: frontier AI, safety, risk, geopolitics — aipolicy | AI Observatories: what is changing in frontier AI, safety, risk and research — aipolicy |
| `preview.banner` | — | Review preview — collected, not yet reviewed or published |
| `preview.state.candidate` | — | Collected |
| `preview.state.in_review` | — | In review |
| `preview.state.published` | — | Published |
| `preview.text` | — | This build shows what the collectors found, before anyone has checked it, so the format can be judged. Nothing here is published and some items will be rejected. The public pages show published items only. |
| `recordsLabel` | Records published | — |
| `related.note` | — | The databases are separate archives of verified records. These links lead to them; this observatory does not repeat their records. |
| `related.records` | — | published records |
| `related.title` | — | Related in our databases |
| `relatedTitle` | Related databases | — |
| `status.collection` | — | Last collection |
| `status.latest` | — | Latest activity |
| `status.notYet` | — | not yet |
| `status.published` | — | Published items |
| `status.schedule` | — | Collected once a month; every item checked by a person |
| `summary.empty` | — | Nothing published yet. The figures, the chart and the month's developments appear here once a person has checked and approved the first items; collection runs once a month. |
| `summary.emptyPreview` | — | Nothing collected yet. |
| `summary.inBuild` | — | This observatory is in build. It is designed to follow: |
| `summary.intro` | — | What this observatory's trackers hold, counted by written rules, and what is new. |
| `summary.next` | — | Next |
| `summary.of` | — | of {n} |
| `summary.seeAll` | — | What's new this month |
| `summary.title` | — | At a glance |
| `summary.whatsNew` | — | Latest developments |
| `title` | Six observatories, built on the same records. | Six observatories. Each follows one field as it changes. |
| `trackers.all` | — | All |
| `trackers.compare` | — | Compare |
| `trackers.compareClear` | — | Clear |
| `trackers.compareFull` | — | You can compare up to {max} at a time. |
| `trackers.compareHint` | — | Tick up to {max} models to compare them side by side. |
| `trackers.compareRemove` | — | Remove |
| `trackers.compareTitle` | — | Side by side, as stated |
| `trackers.copied` | — | Link copied |
| `trackers.csv` | — | Download CSV |
| `trackers.details` | — | Details |
| `trackers.empty` | — | Nothing published in this tracker yet. Collection runs once a month; a person checks every item against its source before it appears here. |
| `trackers.evidence` | — | Evidence class |
| `trackers.inBuild` | — | This observatory's trackers are in build. It will follow: |
| `trackers.inBuildNote` | — | Until they are built, this page shows the observatory's scope and its honest state. |
| `trackers.intro` | — | Structured tables of what this observatory follows. Filter, sort and search them; nothing is ranked. |
| `trackers.next` | — | Next |
| `trackers.none` | — | No items match. |
| `trackers.openSource` | — | Open the source |
| `trackers.past` | — | Past |
| `trackers.prev` | — | Previous |
| `trackers.profileItems` | — | {n} {label} in the tracker |
| `trackers.profileSpan` | — | From {first} to {latest} |
| `trackers.reset` | — | Clear filters |
| `trackers.search` | — | Search |
| `trackers.searchPlaceholder` | — | Search this tracker |
| `trackers.share` | — | Copy link to this view |
| `trackers.showing` | — | Showing {from}–{to} of {total} |
| `trackers.sort` | — | Sort |
| `trackers.source` | — | Source |
| `trackers.title` | — | Trackers |
| `trackers.upcoming` | — | Upcoming |

The Ask aipolicy box on `/observatories/` is replaced by a compact card linking to `/ask/` (owner, 1 Dec 2026); it reuses
the existing DRAFT strings `ask.kicker`, `ask.badge` and `ask.text` of `content/arms/five-arms.json` (no new wording).

## 2. Wording served by the API (DRAFT; shown on the observatory pages)

Defined in code; each answer carries `wording: "draft"`. The site removes the leading "DRAFT — " marker when it displays them.

| Where | What |
|---|---|
| `api/src/modules/observatories/trackers/registry.ts` | each observatory's `tagline`; the trackers' `label`, `description`, `scopeText`, `notes`, field labels and notes ("As stated by the developer or its official repository; not independently verified by aipolicy.", "Benchmark — setting — result, exactly as stated; … Never combined into a score or ranked."), badge "Preprint — Not peer-reviewed as such."; the comparison note; profile notes; the charts' `label` and `rule`; the headline figures' `label` and `basis`; the planned trackers of the four observatories in build |
| `api/src/modules/observatories/trackers/method.ts` | the five method rules; the briefing note ("The monthly briefing will be written with AI from the month's published items only …"); the related-databases note |
| `api/src/modules/datasets/observatory-developments/definition.ts` | the codebooks of development kinds and evidence statuses (labels, definitions), the methodology rules and limitation of Field Developments |
| `api/migrations/310_observatory_developments.sql` | the `ds_datasets` row "Field Developments": description, coverage, update policy, licence scope, citation, limitation |
| `api/src/modules/datasets/observatory-developments/collect.ts` | our neutral titles of candidates: "<Company> — compute and infrastructure announcement (<date>)"; "<Conference> — <full name>" |
| `api/src/routes/observatories.ts` | the note of `GET /v1/observatories` |

## 3. Admin wording (not public)

`admin/src/pages/observatory/Intel.jsx` (Trackers tab), `admin/src/sections.jsx` (the observatories' "about" lines and
the new menu item Developments), `api/src/admin/database-approvals.ts` (the explanation of an observatory's Approvals list).

## 4. Decisions for the owner

1. Approve (or change) the wording above.
2. Confirm that an approved tracker item is shown on its observatory page although its record type (AI Models, Research
   Publications, Field Developments) is not listed as a database.
3. The chart "Institutions with the most papers in the tracker" orders institutions by the count of papers our queries
   found (a count with its rule, not a ranking of quality). Keep it, or show the institutions alphabetically only.

## 5. Step 2 — AI Safety & Alignment and AI Geopolitics & Strategic Intelligence (DRAFT, 1 Dec 2026)

### 5.1 Site copy: `site/src/content/arms/observatories.json` (old → new)

| Key | Old | New (DRAFT) |
|---|---|---|
| `items[ai-safety].short` | How AI systems are tested, aligned and overseen, and which safety frameworks are published. | Which safety commitments AI developers made and what public evidence shows of their delivery, how their safety frameworks change, and what safety research is published. |
| `items[ai-safety].monitors` | Alignment, interpretability and robustness research · Evaluation methods and model evaluations · Human oversight and control · Safety frameworks published by developers and public bodies | Safety commitments of AI developers, with the public evidence of delivery · Developers’ frontier safety frameworks: versions, risk domains and thresholds as stated · Safety and alignment research (a view of the research tracker) · Evaluations of named models: in the AI System Evaluation & Audit Database |
| `items[ai-geopolitics].short` | How states compete and cooperate on AI: strategies, export controls, chips and diplomacy. | How states compete and cooperate on AI: the thresholds their laws set, their export controls and chip policy, and the investments they announce. |
| `items[ai-geopolitics].monitors` | National AI strategies and industrial policy · International AI diplomacy and cooperation · Export controls, semiconductor and compute policy · Strategic public investment in AI | Compute and capability thresholds written in law · Export controls, entity listings and chip policy · Public AI investments, as stated and per currency · National strategies and agreements: in the Global AI Law & Standards Database |

### 5.2 Served by the API (all strings carry "DRAFT — "; the page strips the prefix)

- **Taglines** (`trackers/safety-geopolitics.ts`): Safety — "Which safety commitments AI developers made and what public
  evidence shows of their delivery, how their safety frameworks change, and what safety research is published." · Geopolitics —
  "How states compete and cooperate on AI: the thresholds their laws set, their export controls and chip policy, and the
  investments they announce." (old: the two `short` lines above.)
- **Tracker labels** (new): Commitments vs delivery · Safety frameworks · Safety research · Compute & capability thresholds in
  law · Export controls & chip policy · Public AI investments. Their `description`, `notes`, `inclusion`, `scopeText` and
  `upkeep` texts, field labels and notes: `trackers/safety-geopolitics.ts` (each line DRAFT).
- **Key questions** (new): "Which developers' safety commitments have public evidence of delivery?" · "Which risk domains do the
  developers' current frameworks cover?" · "How often are safety frameworks revised, and by whom?" · "Where do legal compute
  thresholds sit relative to each other, and which still apply?" · "Which jurisdictions added export controls or chip measures,
  and when?" · "What have governments stated they will invest in AI?" — with their `method` lines.
- **Headlines** (new): Seoul signatories with a framework by the Paris summit · Promises tracked · Developers with a published
  framework · Framework versions · Safety research papers · Legal compute thresholds · In force or applying · Export-control &
  chip measures · Measures published this year · Jurisdictions with export-control or chip measures · Investments (currencies,
  never summed) — each with its `basis`.
- **Chart titles and rules** (new): 9 charts (`SAFETY_CHARTS`, `GEO_CHARTS`), each rule ending in "not a score / not a ranking"
  where it applies; the "Related" labels "National AI strategies and action plans (Global AI Law & Standards Database)" and
  "International agreements and declarations (Global AI Law & Standards Database)".
- **Codebooks** (new labels): evidence of delivery (Done · Done after the stated date · Partial · No public evidence found ·
  Not yet due · Not yet assessed, with definitions); instruments; risk domains (CBRN weapons · Cyber offence · Autonomy &
  replication · AI R&D · Loss of control · Persuasion & manipulation); tracks, measure types, statuses, units, standing (In
  force or applying · Guidance (not binding) · Revoked or rescinded).
- **Dataset rows** (migrations 311–313, editable in each workspace's Texts & settings): names "Safety Commitments", "Safety
  Frameworks", "Strategic Measures" and their description, coverage, update policy, limitations, citation; methodology rules
  in each `definition.ts`.
- **Chart texts in the site component** (`Step2Charts.jsx`): "Named in the document's quoted words" · "Not found in the quoted
  words" · "Own scale, 0 to {n} {currency} — not comparable with other panels." · table headers.

### 5.3 Admin (not public)
Trackers table: column "Upkeep" — "current" / "needs attention", "monthly collector" / "entered by hand" / "collector + by hand",
"Last collected", the stale reasons ("point-in-time collection of …, older than … days: check the sources by hand"; "no
successful collection yet"; "no successful collection for more than 45 days"; "the latest collection attempt failed").

### 5.4 Decisions for the owner (step 2)
1. **No evaluation tracker in AI Safety** — evaluations of named models belong to the AI System Evaluation & Audit Database
   (it already registers UK AISI and NIST CAISSI); the observatory links to it. Confirm.
2. **No strategy or agreement trackers in Geopolitics** — Law & Standards holds them; the page links with narrowed counts.
   A "strategies by year and region" chart belongs on the Law & Standards pages (not built here). Confirm.
3. **Delivery statuses**: "Not yet assessed" is added to the codebook (most promises have no dated public deliverable), and
   only the Seoul promise gets a rule-proposed status. Confirm the six labels.
4. **EU Code relevance threshold**: only signatories also named elsewhere in the tracker are queued (9 of 24). Confirm.
5. **Investments** are kept by hand (3 items; stale after 90 days). Keep, or drop until more official sources are readable.

## 6. Step 2 — Frontier AI & Models and AI Research Intelligence refinement (DRAFT, 1 Dec 2026)

### 6.1 Site copy: `site/src/content/arms/observatories.json` (new keys)
| Key | DRAFT text |
|---|---|
| `nav.questions`, `questions.title` | Key questions |
| `questions.intro` | The questions this observatory answers with what it tracks — each with a figure computed by a written rule, its chart and the method. Counts of what the trackers hold; never a score or a ranking. |
| `questions.method` / `.notYet` / `.none` | Method / Not yet comparable / None at present. |
| `questions.noChart` | Answered by the figure above; the details are in the trackers below. |
| `questions.empty` | Answered here once the first items are checked and published; the figure and the chart follow the written rule below. |
| `questions.period` | {recent} against {before} |
| `trackers.showMore` / `.showFewer` | Show {n} more / Show fewer |
| `trackers.upkeep` | How this tracker stays current |
| `trackers.upkeepPath` | Collected every month, checked by a person · Entered by a person in the admin · Collected every month and completed by a person |
| `trackers.inclusion` / `.onBreak` / `.maintainer` | What is included / If a source fails / Maintained by |
| `trackers.load` | Expected review: {items}; about {minutes} minutes a month. |
| `trackers.notFoundAsOf` | Not found (as of {date}) |
| `matrix.of` / `.note` | {n} of {total} / Each cell: the items of the row with that column, out of the row's items. Not added up across columns. |
| `matrix.other` | + {rows} more rows with fewer items, not shown here (every item is in the tracker) |
| `method.inclusionTitle` / `.upkeepTitle` | Inclusion rules / How each tracker stays current |
| `indicators.allAbove` | Every chart of this observatory is shown above, with the key questions. |

### 6.2 Served by the API (`registry.ts`; every string "DRAFT — ")
- Frontier: the **Model disclosure** tracker (description, two notes, field labels and notes, codebooks "Published" / "Not found",
  item labels in `ai-models/disclosure.ts`); chart titles and rules "Model releases over time, by developer", "Openness over time: model
  releases per month, by weights", "Model releases by developer and weights", "What developers disclose: items published, by
  developer", "Safety evaluation results: the domains developers name", "Licences of the releases with open weights"; the four key
  questions and their methods; the headline labels and bases (tiles: Model releases tracked · Developers · Releases with disclosure
  checked · Compute & infrastructure announcements · With open weights); inclusion and upkeep text of the three table trackers.
- Research: "AI-policy research in the tracker, by topic", "Topic trends … by AI-policy topic", "Which institutions publish on which
  topics", "Papers per month, by open access"; the four key questions; tiles Papers tracked · Institutions · Most frequent AI-policy
  topic; the field "AI-policy topics"; topic labels "AI governance and regulation", "Privacy, data protection and copyright"; the
  feed label "Paper"; inclusion and upkeep text.
- The rising-topics note: "Not enough history yet: the earlier period holds {n} topic assignments against {m} in the later one (the
  tracker began collecting recently). The comparison is made once the earlier period is comparable."

### 6.3 Admin (not public)
AI Models record: "Disclosure checked on", "Disclosure: materials read", "Disclosure: materials linked but not read", the six
"… (as stated)" fields with their sources, checklist warning "Disclosure items checked from the developer's materials (Model
Disclosure tracker; not blocking)"; the disclosure checklist appended to every model candidate's review note.

### 6.4 Decisions for the owner
1. **"Not found (as of …)"** — the wording for an item not found in the developer's materials we checked (the materials read are
   listed per row; a PDF above the collector's 15 MB limit is listed as "linked but not read"). Confirm the wording.
2. **"Not stated" weights**: a closed model is shown "Not stated" (its announcement does not say the weights are unpublished); the
   openness question therefore compares "open weights" with "not stated", never "closed". Keep, or add a written rule that an
   API-only announcement counts as closed?
3. **Disclosure scope**: the 17 latest flagship releases were checked in this backfill; further releases are checked by the reviewer
   while approving. Confirm the load (about 10 minutes a release) or limit the tracker to frontier developers.
4. **Research relevance v2** drops non-English papers (the rules are English) and about two thirds of the stage-1 papers. Confirm.
5. **Developer names**: "xAI" is kept although its pages now say "SpaceX Super Intelligence"; "Google" covers Google and Google
   DeepMind; "Amazon" covers AWS. Confirm.

Lead decisions (1 Dec 2026, for the owner's confirmation): 1 approved; 2 keep "Not stated" (no rule infers closed weights); 3 accepted
(about 10 minutes a release, all developers); 4 accepted, the English-only limit is stated in Sources & method (inclusion rules);
5 accepted — applied as the written mapping `DEVELOPER_NAME_MAP` (ai-models/sources.ts) on every chart, count and profile.
New DRAFT text: the compute chart's rule ends "The verified backfill covers January to November 2026; November also holds the
first monthly collection (its 45-day window), which a person still filters."

### 6.6 Databases vs observatories (owner decision of 1 Dec 2026, DRAFT wording)
Site copy (`site/src/content/arms/observatories.json`):
- new `armExplainer`: "Observatories watch how AI itself, and its effects, are changing." — shown under the hero of every observatory page with "Go to the databases →".
- `difference.databases`: "Our databases are archives of verified records. They answer “what exists?”" → "Databases are the record of how AI is governed. They answer “what exists?”"
- `difference.observatories`: "Our observatories follow a field month by month. They answer “what is happening, and what does it mean?”" → "Observatories watch how AI itself, and its effects, are changing. They answer “what is happening, and what does it mean?”"
- new `trackers.linkCount` "papers in the {db} database match this observatory's topics. The observatory counts them; the database lists them." · `trackers.linkOpen` "Open in {db}" · `trackers.linkNote` "Each topic or type opens the database with that filter. Every count and chart on this page links to the same records." · `trackers.openData` "Open data" · `trackers.openDataNote` "every row with its source, under the licence and method on this page".
Served by the API: the papers tracker is now "Research Publications (database)", a linked view (counts and facets only); every research chart carries "Open in Research Publications"; the headline "Papers counted (Research Publications)". The Research Publications inclusion rule (AI-policy relevance v2, English only) is stated in that database's own method.
New DRAFT page `/research-publications/` — all copy in `site/src/content/research-publications.json` (title, lede, filters, empty state, methodology sections). New keys: `trackers.dataPackage` "Data package (licence, method, columns)"; `empty.related` "See the related databases"; search type labels for the twelve observatory record types (`site/src/content/search/ui.json`).
Admin: model candidates can carry "Needs a person: …" (internal, the verifier's note; a warning, never decided by a collector).

## 6. Step 2 — AI Risk Intelligence and AI Socioeconomic Impact (DRAFT, 1 Dec 2026)

CLAUDE.md content rules checked: in-build tense; no "peer-reviewed" claim (a preprint or working paper is "not peer-reviewed as
such"); no sample data on public pages (the review preview shows real collected candidates under its label); no ranking, score
or alarm in our own words (a database trigger refuses "catastrophic", "alarming" … in our titles; the sources' words are quoted).

### 6.1 Site copy: `site/src/content/arms/observatories.json` (old → new; all new keys)

| Key | Old | New (DRAFT) |
|---|---|---|
| `riskRegister.title` | — | The register at a glance |
| `riskRegister.rule` | — | Each card is one risk category: how an official source defines it, how many official statements support each evidence level, and the strongest statement in its own words. A category's level is the strongest level among its statements — documented events, then potential risk, then speculative scenario. Not a measure of likelihood or severity. |
| `riskRegister.filter` | — | Show categories by evidence level |
| `riskRegister.all` | — | All categories |
| `riskRegister.definition` | — | Definition |
| `riskRegister.noDefinition` | — | no official definition quoted yet |
| `riskRegister.noStatement` | — | No statement yet |
| `riskRegister.strongest` | — | Strongest statement ({level}) |
| `riskRegister.statements` | — | Statements: {n} · sources: {sources} |
| `riskRegister.incidentMap` | — | {n} cases in the AI Incident Map |
| `riskRegister.noIncidentMap` | — | No Incident Map harm type is mapped to this category |
| `riskRegister.reports` | — | {n} security incident reports |
| `riskRegister.foot` | — | Incidents stay in the AI Incident Map: the register counts and links them, it does not copy them. Every statement is checked word for word against its source each month. |
| `valueCharts.category` / `.total` / `.country` / `.indicator` / `.question` | — | Risk category / Total / Country / Indicator / Question |
| `valueCharts.statements` / `.statement` / `.noStatement` | — | {n} statements / 1 statement / no assessment statement yet |
| `valueCharts.matrixHint` | — | Hover or focus a cell for its count; open a category to read its statements. |
| `valueCharts.follow` / `.others` | — | Follow a country / {n} other countries |
| `valueCharts.linesHint` | — | Values exactly as Eurostat publishes them; a missing value is left as a gap. Hover a grey line to see a country, click it to follow it. |
| `valueCharts.pointsHint` | — | Results exactly as the survey published them. Hover or focus a dot for its value. |

Unchanged: `items[ai-risk].short` and `items[ai-socioeconomic].short` (the DRAFT lines of §1).

### 6.2 Served by the API (each string carries "DRAFT — "; the page strips the prefix)

- **Taglines** (`trackers/risk-socioeconomic.ts`): Risk — old "Which AI risks are documented, which are potential and which are
  speculative — kept apart." → new "Which AI risks are documented, which are potential and which are speculative — kept apart,
  each in an official source's own words." · Socioeconomic — old "What the evidence says about AI and work, productivity,
  inequality and public services." → new "What the evidence says about AI and work, learning and public services, how fast AI is
  adopted, and what people think of it."
- **Planned trackers removed** (old): "Risk signal tracker (documented / potential / speculative)", "Incident developments",
  "Risk indicators"; "Labour-market evidence tracker", "Official statistics on AI adoption", "Public-sector AI developments".
- **Tracker labels** (new): Risk register · Security incidents & attacks · Official risk assessments · Evidence tracker ·
  Official indicators · Public opinion; their `description`, `notes`, `inclusion`, `scopeText`, `upkeep` texts and field labels
  and notes (`risk-socioeconomic.ts`).
- **Key questions** (new): "Which AI risk categories rest on documented events, and which on potential risks or speculative
  scenarios?" · "What misuse of AI systems and attacks on them are documented, by whom, and with which techniques?" · "Which
  risks do official assessments cover, and how has that changed over time?" · "What does rigorous evidence (RCTs or
  quasi-experiments) say about AI and work, learning and public services — and where is it missing?" · "How fast are firms and
  people adopting AI, country by country?" · "How do public attitudes to AI differ across countries?" — with their `method` lines.
- **Headlines** (new): Categories with documented events · Statements describing speculative scenarios · Security incident
  reports · Reports naming state-linked actors · Official assessments · Empirical studies · RCTs or quasi-experiments · Countries
  with official AI-adoption statistics · Countries with survey results — each with its `basis`.
- **Chart titles and rules** (new, 9): "Risk register: what official assessments document, by category and evidence level" ·
  "Security incident reports over time, by risk category" · "Techniques of documented misuse, by kind of actor" · "Official risk
  assessments over time" · "Which risks official assessments cover" · "Evidence by outcome and method" · "Where the evidence
  comes from" · "AI adoption, country by country (Eurostat)" · "Public attitudes to AI, by country".
- **Codebooks** (new labels and definitions; `ai-risk/definition.ts`, `socioeconomic/definition.ts`): 12 register categories
  (5 labels reused from the taxonomy; new: Autonomous systems and loss of control · Fraud and harmful synthetic content ·
  Privacy and data protection · Labour-market disruption · Malfunctions and failures); evidence levels (Documented events ·
  Potential risk · Speculative scenario); statement roles; kinds of source, kinds of actor ("… (as stated)"), 15 techniques,
  statuses (Reported as having happened · Alleged · Pending); kinds of issuer and of document; methods, outcomes, finding basis
  (Quoted from the abstract · Outcome measured (our description)); design (RCT or quasi-experiment · Survey, administrative data
  or modelling); national/international; survey questions; country names.
- **Dataset rows** (migrations 315–319, editable in Texts & settings): "AI Risk Register", "AI Security Incidents & Attacks",
  "AI Risk Assessments by Governments", "AI Socioeconomic Evidence", "AI Socioeconomic Indicators", "Public Opinion on AI" —
  description, coverage, update policy, limitation, citation; methodology rules in each `definition.ts`.
- **Our neutral item titles** (collectors): "Definition — <category> — <source title>" or "Assessment — <category> — <source title>" (register), "OpenAI — report on misuse of AI (<date>)",
  "MITRE ATLAS <id> — <case study name>", "<Issuer> — public service announcement (<date>)", "<indicator> — <country>",
  "<organisation> <year> — <country> — <answer>".
- **Source rows** (code-sources via `ai-risk/sources.ts`, `socioeconomic/sources.ts`): names and access notes of
  `int-ai-risk-curated-sources`, `int-mitre-atlas-data`, `google-gtig-blog`, `int-socio-key-studies`,
  `int-socio-survey-toplines`; `eu-eurostat-isoc-eb-ai` renamed (old "Eurostat: use of artificial intelligence in enterprises
  (dataset isoc_eb_ai, JSON-stat API)" → new "Eurostat dissemination API: use of artificial intelligence by enterprises
  (isoc_eb_ai) and individuals (isoc_ai_iaiu), JSON-stat") and its access note (old "Read by a person until an indicator is
  approved by a researcher …" → new "Collected once a month inside the monthly update … each new release is a candidate a person
  approves. Not a ranking.").

### 6.3 Admin (not public)
Menu group Observatories: six new items (AI Risk Register, AI Security Incidents, AI Risk Assessments, Socioeconomic Evidence,
Socioeconomic Indicators, Public Opinion on AI) with their "about" lines (`admin/src/sections.jsx`); checklist texts and help
lines in the two `definition.ts` files; review notes written by the collectors.

### 6.4 Decisions for the owner
1. Approve (or change) the wording above.
2. **Evidence-level rule and categories**: the three levels and their written rule; the 12 register categories (3 added to the
   taxonomy's: fraud and harmful synthetic content, privacy, labour-market disruption); a category's level = its strongest
   statement. Confirm.
3. **Incident Map counts on the register**: by the existing harm mapping (every case counts as "malfunctions and failures";
   discrimination) plus privacy ← privacy or data-protection violation. Confirm, or limit to explicit harm types only.
4. **Developers' own threat reports** count as sources of the security tracker (shown "announced by the actor"), next to
   government advisories and MITRE ATLAS (a third-party knowledge base). The first collection backfills newsrooms to 1 Jan 2024.
5. **ATLAS quotes** drop Markdown link markup (the link text is kept). Confirm this mechanical rendering.
6. **Key studies not admitted by Research Publications' topic rules** are held there under the curated list's basis
   (`topics_basis = person`). Confirm, or require RP's topic rules for every study.
7. **Indicators**: Eurostat only in this step (OECD, ILO, World Bank later); about 106 series arrive each June as one batch to
   approve. **Opinion**: Pew only in this step; Eurobarometer needs a person (no readable table).
8. Two existing tests outside these observatories fail on the shared copy (Research Publications relevance rule v2 and AI Models
   disclosures, both parallel work in progress); not caused by this step.

### 5.5 After the lead review (DRAFT)
| Where | Old | New (DRAFT) |
|---|---|---|
| Geopolitics tagline (API) | … the thresholds their laws set, their export controls and chip policy, and the investments they announce. | How states compete and cooperate on AI: the thresholds their laws set and their export controls and chip policy. |
| Geopolitics Q3 | What have governments stated they will invest in AI? | Which export-control and chip measures were added in the last 12 months, and of what kind? |
| Headline (new) | — | Measures of the last 12 months — "Export-control and chip measures dated in the last 12 months." |
| Chart (new) | — | Export-control and chip measures of the last 12 months, by type — "Number of measures per month of their publication or announcement date over the last 12 months, by type. A count of what the official sources hold, not of every measure." |
| Threshold scale note (new) | — | The European Union and the United States only, so far. California (SB 53), New York (RAISE Act) and South Korea (AI Basic Act) are to be added by a person: their official texts block automated reading. |
| Investments field labels | Amount (as stated) | Amount · Amount in the source's words |
| `items[ai-geopolitics].short` (site JSON) | … the thresholds their laws set, their export controls and chip policy, and the investments they announce. | How states compete and cooperate on AI: the thresholds their laws set and their export controls and chip policy. |
| `items[ai-geopolitics].monitors[2]` | Public AI investments, as stated and per currency | Public AI investments, as stated and per currency (shown once enough official sources are read) |
Decisions 1–4 of §5.4: approved by the owner (blanket approval via the lead, 1 Dec 2026). Decision 5 resolved by the lead rule above.

### 6.5 Follow-up after the lead's review (1 Dec 2026; DRAFT)

| Where | Old | New (DRAFT) |
|---|---|---|
| `feed.emptyMonth` (all observatories) | Nothing published for this month yet. The most recent items: | Nothing new this month yet. From the last three months: |
| `feed.nothingNew` (new) | — | Nothing new this month. |
| `feed.seeTrackers` (new) | — | See the full trackers |
| Evidence tracker, field `date` | Published | First public — note: "The first public release (a working paper or preprint) where one is known; otherwise the publication date." |
| Evidence tracker, new fields | — | How the first-release date is known · First public release · Published (journal or final version) |
| Evidence tracker, sort | Published (newest first) | First public (newest first) |
| Countries codebook (new value) | — | Not stated |
| Chart rule `evidence_by_country` | … Studies whose abstract names no country are not counted here until a person adds the countries from the paper. | … Studies whose abstract names no country are shown as "Not stated" — never inferred — until a person adds the countries from the paper. |
| Chart rule `incidents_by_year` | … one column per year the report was published: … | … one column per year the report was published (every year in the range, empty years shown): … |

"What's new" (shared component, every observatory) now shows at most the last three months; with nothing in them, the line
"Nothing new this month." and a link to the trackers. The glance panel follows the same rule.

#### 5.6 After the second lead review (DRAFT)
| Where | Old | New (DRAFT) |
|---|---|---|
| `indicators.outside` (site JSON) | {n} items have no date in this window and are not counted. | {n} items dated outside the last {months} months are not shown. |
| `indicators.undated` (site JSON, new) | — | {n} items have no date and are not counted. |
| Geopolitics headline `jurisdictions` | Jurisdictions with export-control or chip measures | Jurisdictions with export-control or chip measures, over all dates — "Distinct jurisdictions among all the measures in the tracker, whatever their date …" (now the figure of Q2, not a tile) |

### 6.6 After the independent fact-check (1 Dec 2026; DRAFT)

| Where | Old | New (DRAFT) |
|---|---|---|
| Techniques codebook (new codes) | — | Impersonation ("ATLAS 'Impersonation': posing as a trusted person or organisation (not necessarily with synthetic media).") · Financial harm ("ATLAS 'Financial Harm': an impact on the victim, not a technique of fraud.") |
| Incidents, new field | — | How the dates are known — note "Dates are kept at the precision the source gives (a year, a month or a day)." |
| Incidents, actor | (a country word gave "State-linked") | "not stated (origin: <as the title gives it>)" |
| Assessments, field `risks` | Risks covered | Risks assessed |
| Assessments, new fields | — | Risks defined · How the date is known |
| Register, new fields | — | The document (Defines · Assesses) · How the source date is known |
| Chart `assessments_coverage` | Which risks official assessments cover (bars) | Which risks official documents define and assess (matrix) — rule: "One row per risk category: the statements of official documents in the register that define it, and those that assess it … A framework such as NIST AI 600-1 defines categories without assessing them. A count of quoted statements, not of importance." |
| Key question 3 method | The risks an assessment covers are the categories of its quoted statements … | What a document covers is read from its quoted statements in the register: the categories it defines and those it assesses; … |

#### 5.7 After the fact-check (DRAFT, API-served labels)
| Where | Old | New (DRAFT) |
|---|---|---|
| Commitments field `made_on` | Date | Date of the instrument — note "The date the instrument was published or the list updated — not a signature date." |
| Commitments fields (new) | — | What this date is · Signature date ("Signature date: not stated by the Commission") · How the evidence's date is known |
| Frameworks fields (new) | — | How the date is known (Stated in the document · Stated on the developer's page · From the document's metadata · From the file name) · Date evidence |
| Frameworks `current` filter | Current or earlier | Latest in the tracker or earlier |
| Chart `domains_matrix` | Risk domains covered by each developer's latest framework | Risk domains named by each developer's latest framework version in the tracker |
| Safety Q2 | Which risk domains do the developers' current frameworks cover? | Which risk domains do the developers' latest framework versions in the tracker name? |
| Frameworks note (new) | — | Coverage, checked 1 December 2026: the developers that agreed to the Frontier AI Safety Commitments and those in METR's public list of frontier safety policies, each version whose document or the developer's own page states a date (Anthropic: every version on its policy page). "Latest" and "first" mean latest and first in the tracker. |

### 6.5 Added after the independent check (DRAFT)
- `trackers.repositoryCreated`: "repository created"; `trackers.repositoryCreatedNote`: "No dated announcement by the developer was found: the date is when its official repository was created."
- Codebook "Partly stated": "The developer states the hardware used (e.g. a number of GPUs) but not the training compute (FLOP or GPU-hours)."
- Model tracker inclusion text (four DRAFT lines: significant release; not separate releases; previews and variants; the date rule) and the date note "The developer's first public announcement; where none could be found, the creation date of its official repository, marked \"repository created\"."
- Admin: "Basis of the date" (Announcement / Repository created (no dated announcement found)); "Training compute: what is stated" (The compute (FLOP, GPU-hours) / Hardware only (partly stated)).

#### 5.8 After the dividing rule (DRAFT, API-served)
| Where | Old | New (DRAFT) |
|---|---|---|
| Thresholds tracker description | Thresholds written in law … with the value and unit as written, what it triggers, the article, and its status with the status's own source. | … with the value as written, what it triggers, the article and the status. A view of the Global AI Law & Standards Database (the threshold provision of the AI Law Provision Matrix): each row links to the instrument's record. |
| Export controls tracker description | … each from the government's own official source and in its words. | … A view of the Global AI Law & Standards Database (record types "export-control rule or listing" and "chip subsidy or industrial-policy act"): each row links to its record. |
| Field `ls_url` | In our Law & Standards Database | Record in the Law & Standards Database — "Where this threshold/measure is kept and reviewed; the observatory stores nothing of its own." |
| Notes (new first line, both trackers) | — | A view of the Global AI Law & Standards Database … reviewed there. |
| Law & Standards subtypes (taxonomy, admin and public filters) | — | Export-control rule or listing (AI chips, chip-making equipment, model weights) · Chip subsidy or industrial-policy act |
| Admin: Provision Matrix | — | Threshold values · "A value attached to a Law & Standards candidate is approved once the candidate has become a record (verification queue)." |

## 1 Dec 2026 — Live-only pass (DRAFT)

| Key (`site/src/content/arms/observatories.json`) | Was | Now (DRAFT) |
|---|---|---|
| description | Six aipolicy observatories, in build: each follows … | Six aipolicy observatories: each follows … |
| badge | In build | (none) |
| card.stage | Trackers running / Trackers in build | Live / (no chip) |
| card.plannedTracks | Will track | Follows |
| trackers.inBuild / summary.inBuild | This observatory's trackers are in build. It will follow: / This observatory is in build. It is designed to follow: | This observatory follows: |
| trackers.inBuildNote | Until they are built, this page shows the observatory's scope and its honest state. | Its trackers appear here once the first items have been checked against their sources. |
| briefing (section) | badge DRAFT, "Briefings start when AI is switched on." | Section hidden until AI-written content operates (content/features.json aiWriting) |
| trackers.lsCandidate (new) | — | Candidate — awaiting review in Law & Standards (drawer, "Record in the Law & Standards Database" of a view item whose record is not yet published) |
| method.editionWord (new) | edition in build (citation) | monthly edition |
