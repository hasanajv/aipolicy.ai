# Wording pack — methodology content blocks (for approval)

**Status: DRAFT. Nothing here is live.** 1 Dec 2026. Owner decision "Detailed methodology everywhere": every database, observatory and tool that shows figures or classifications gets a detailed "how this is made and how every figure is calculated" section. Files: `site/src/content/methodology/*.json` (index: `docs/METHODOLOGY-INDEX.md`). Disagreements found while writing: `docs/METHODOLOGY-CODE-GAPS.md`.

## A. What needs your decision

1. **The new plain-language text** of the 22 blocks and the 12 shared blocks (parts C and D). All of it is new wording.
2. **Eleven changes to existing method texts** (part B, old → new). No existing text was edited: these are proposals. Three of the texts are marked APPROVED today (Enforcement, Impact Assessments, Standards Implementation).
3. **The honest description of the first release** (shared block `firstRelease`): it says in plain words that the lead engineer is an AI model, that the independent check was made by a second AI model, and that no person read those items one by one.
4. **Technical details** (`details`) are quoted or restated from the code and the codebooks. They change only when the code changes. They are not listed sentence by sentence here; they are in the files.

## B. Existing method texts I would change (old → new)

Nothing below has been changed in the site. Each row names the file and key, the text as it stands, the proposed text and why.

| # | File | Key | Old | New | Why |
|---|---|---|---|---|---|
| 1 | `site/src/content/arms/analysis.json` | `method.sections[0].text ("Published records only")` | Every tool reads only records that a person has checked against their sources and published in an aipolicy database or observatory. Drafts, candidates and hidden entries are never counted. The Bias Registry's confidential reports are never read. | Every tool reads only published records of an aipolicy database or observatory. Each record was checked against its sources before publication. Not every record was reviewed one by one by a person: each record's evidence class says how it was checked. Drafts, candidates and hidden entries are never counted. The Bias Registry's confidential reports are never read. | The initial collections were published by the owner's decision after an independent source check, and first-release tracker items after an independent AI check (gaps 1 and 2). |
| 2 | `site/src/content/arms/observatories.json` | `description` | … with its own sources and trackers, reviewed by a person. | … with its own sources and trackers. Every item is checked against its source before it is published. | First-release items are approved after an independent AI check, not by a person (gap 2). |
| 3 | `site/src/content/arms/observatories.json` | `lede` | Every item is found by written rules in free sources and checked by a person before it is published. | Every item is found by written rules in free sources and checked against its source before it is published. Items of the first release were checked by an independent AI check; every monthly update is approved by a person. | Gap 2. |
| 4 | `site/src/content/arms/observatories.json` | `status.schedule` | Collected once a month; every item checked by a person | Collected once a month; every item checked against its source before it is published | Gap 2. |
| 5 | `site/src/content/arms/observatories.json` | `trackers.empty` | Nothing published in this tracker yet. Collection runs once a month; a person checks every item against its source before it appears here. | Nothing published in this tracker yet. Collection runs once a month; every item is checked against its source before it appears here. | Gap 2. |
| 6 | `site/src/content/arms/observatories.json` | `trackers.upkeepPath.monthly_collector` | Collected every month, checked by a person | Collected every month; monthly updates approved by a person | Gap 2. True for monthly updates; the first release may be AI-checked. |
| 7 | `site/src/content/arms/observatories.json` | `summary.empty` | … appear here once a person has checked and approved the first items; collection runs once a month. | … appear here once the first items have been checked and approved; collection runs once a month. | Gap 2. |
| 8 | `site/src/content/enforcement.json (APPROVED text)` | `methodology.sections[3].p ("How a record is checked")` | Every record is checked against its official sources before it is published. Nothing is published automatically. While a matter is not final, the record gives the respondent's position, or says that no public statement was found. | Every record is checked against its official sources before it is published. Nothing is published automatically. The first collection was published on 24 November 2026 by the owner's decision, after an independent check of each record against its sources; those records are labelled "bulk-published, not individually reviewed". Records added by monthly updates are approved one by one by a person. While a matter is not final, the record gives the respondent's position, or says that no public statement was found. | Adds who approved (gap 1). The first two sentences are unchanged. |
| 9 | `site/src/content/evaluations.json; impact-assessments.json; standards-implementation.json; accountability.json` | `methodology.sections "How a record is checked" (first two sentences)` | Every candidate is checked against its sources, completed and published. Nothing is published automatically. | Every candidate is checked against its sources and completed before it is published. Nothing is published automatically. The first collection was published on 24 November 2026 by the owner's decision, after an independent check of each record against its sources; those records are labelled "bulk-published, not individually reviewed". Records added by monthly updates are approved one by one by a person. | Adds who approved (gap 1). The rest of each paragraph (links proposed by rules, confirmed by a person) is unchanged. Impact Assessments and Standards Implementation are APPROVED texts: the owner must approve the change. |
| 10 | `site/src/content/governance-implementation.json` | `use.observationsNote` | Only values a person has confirmed, for indicators a researcher has approved: one row per indicator, jurisdiction and period, with its source. There is no total, score or index. | Only confirmed values, for approved indicators: one row per indicator, jurisdiction and period, with its source. The first collection was confirmed on 24 November 2026 by the owner's decision after an independent source check; later values are confirmed one by one by a person. There is no total, score or index. | Gap 3. |
| 11 | `site/src/content/dbviz.json` | `governance.coverageMethod` | A confirmed observation is a value, a 'not applicable' or a 'no evidence found' that a person has confirmed, with its source. … | A confirmed observation is a value, a 'not applicable' or a 'no evidence found' that has been confirmed, with its source. … | Gap 3. The second sentence is unchanged. |

**Applied on 1 Dec 2026 as DRAFT (fix pass after the methodology audit; DECISIONS 1 Dec 2026, "Truthful verification wording").**

| Row | How it was applied |
|---|---|
| 1 | Edited in place (`arms/analysis.json` is a DRAFT file). Also `timeline.observatoryNote`: "once a person has published them" → "once they are published". |
| 2–7 | Edited in place (`arms/observatories.json` is a DRAFT file). |
| 8 | **APPROVED text not edited.** The new paragraph is stored beside it as `methodology.sections[3]._draftReplacement` (not shown on the page). Needs the owner's approval. |
| 9 | Evaluations and Accountability (DRAFT files): edited in place. Impact Assessments and Standards Implementation (**APPROVED**): not edited; `_draftReplacement` entries added to the section "How a record is checked". Need the owner's approval. |
| 10–11 | Edited in place (DRAFT files). |

Further DRAFT wording changes of the same pass, not in the table above:

- The platform-wide sentence "Every record is checked against its source before publication." → "Every record links to its official source." with "Each database's method says how its records are checked." (`about.json` values[1].desc; `architecture.json` intro, layer "checking" text and item label, diagram tip, expanded lede; `arms/five-arms.json` databases.lede; `glossary.json` term "Checked against its source": plain and basis). The changelog entry that quotes the old sentence is history and stays.
- New strings: `dbviz.json › summary.jurisdictionsRule`, `dbviz.json › enforcement.sanctionsMethod`, `arms/observatories.json › indicators.yearOnly`.
- In the code (served by the API, all DRAFT): the dataset rule `review_basis` of the five scaffold databases (beside their approved rules), the rule `review` of AI Models and Research Publications, the rules of Field Developments, Safety Commitments and Safety Frameworks, the observatories' served rule 3, the analysis rules for governance values and observatory developments, and the naming fix "The observatory …" → "The database …" in Evaluations (two texts) and Accountability (two texts).

Existing texts kept without change (the new blocks build on them): `site/src/content/hub/ui.json › methodology` (Law & Standards), `site/src/content/hub/ui-register.json › methodology` (Algorithm Register), `site/src/content/incident-map.json › methodology`, `site/src/content/research-publications.json › methodology`, the "What it is" / "What it is not" / rule sections of the five scaffold databases, `site/src/content/methodology.json` (the Bias Registry's report stages), `docs/ANALYSIS-METHODOLOGY.md` (generated; not edited).

Texts in the **code** that make the same claim cannot be changed in a wording pack; they are listed in `docs/METHODOLOGY-CODE-GAPS.md` (the dataset rule `review`, the observatories' served rule 3, two generated analysis rules).

### Changed after the public-build check (design pass part 2, 1 Dec 2026; lead rule: reword, never drop)

| File | Key | Old | New | Why |
|---|---|---|---|---|
| `site/src/content/methodology/incident-map.json` | `sections[updates].plain[0]` | The map is planned to be updated once a month. Each update lists what was added, updated, corrected or withdrawn. | The map is updated once a month: that is the frequency set for it in the Target Registry. Each update lists what was added, updated, corrected or withdrawn. | "planned" read as a feature status (check-public-build); the frequency is the one registered for the target (monthly). |

## C. Shared blocks (written once, used by many files) — all new

### `collection` — How sources are read

- We read free public sources only. We do not use paid databases, and we do not log in to closed sites.
- Before a page is fetched, the collector reads the site's robots.txt file and follows it. If a site refuses automated reading, the source is marked "not collected" and is not fetched.
- Collectors only find candidates. A collector cannot publish anything.

Expandable parts: Access classes of a registered source; The fetch rules; How often.

### `evidence` — What every record carries as evidence

- Every record lists its sources, strongest first. Each source has its web address, its title and publisher where known, and its type.
- Where a source states a fact, the record can hold the exact quotation in the original language, and a short note in our own words on what the source supports.
- A date is stored exactly as precisely as the source gives it: a year, a month or a day. We never turn "2024" into "1 January 2024".

Expandable parts: Date precision; Date basis (how the date is known); Source roles; What cannot be re-proved from the database alone.

### `programChecks` — Checks made by the program before publication

- Before a record can be approved, the server runs a fixed checklist. A "blocking" item stops publication. A "warning" is shown to the reviewer but does not stop it.
- The checklist as it stood at approval is stored with the record.

Expandable parts: The shared checklist.

### `approval` — Who approves, and on what basis

- Nothing is public unless it was approved and published, and the database stores on what basis. The database itself refuses a published record without that.
- There are four bases. "Person": a staff member checked and approved the record. "Owner decision": a whole batch was published by a recorded decision of the owner after a source check; these records are labelled "bulk-published, not individually reviewed". "First release, AI-checked": see below. "Carried over": moved by a database migration from an earlier store with its earlier decision.
- From the first monthly update on, every new or changed item goes to the review queue and is approved by a person in the admin. There is no automatic approval.

Expandable parts: The four approval bases; Monthly updates and the owner's gate.

### `firstRelease` — The first release: what "AI-checked" means

- For the first release of the observatory trackers, the owner delegated approval to the project's lead engineer, which is an AI model. The rule is narrow.
- A second, independent AI model (recorded as "ai:claude-fable-5.2") checked each item against its official source: it fetched the source, looked for the quotation word for word, and confirmed the date and the facts. Its verdicts are stored.
- An item is released only when every field that was checked was confirmed, the item has not changed since the check, the quotation was found, the server checklist has no open blocking item, and the item is still the same one that was checked. Everything else stays in the review queue for a person.
- These approvals are recorded under a separate, clearly named account, "aipolicy first release — AI-checked". That account cannot sign in and can approve nothing else. No person read these items one by one. They are not labelled as reviewed by a person.

Expandable parts: The five conditions for one item; The release gate for a whole tracker; First-pass precision is a different number; Guards enforced by the database; How verdicts are stored; Who decided this.

### `verificationDimensions` — Eight separate answers about each record, and one evidence class

- Every published record carries eight separate answers, for example: could we reach the source, how authoritative is it, does it support the record, did a person review the record individually. Each answer comes from a fixed rule. They are never added up into one score.
- From these answers one rule gives each record an evidence class, such as "Verified" or "Official, not independently verified". "Verified" is used only when a person reviewed the record individually and the source supports it. No AI is used for this.
- When no rule gives an answer, the answer is "not recorded". It is never guessed.

Expandable parts: The eight dimensions; The evidence classes (labels are DRAFT wording); Order in which the rules are tried.

### `updateCycle` — How "updated", "last updated" and "stale" are worked out

- Each database and tracker is a registered target of the update cycle, with its own frequency. The default is once a month.
- "Last updated" is the later of two dates: the newest publication (or public change) of one of its items, and the owner's last approval of a run for it.
- A target counts as stale when its expected run is overdue by more than its grace period. A target that has never run is shown as "not started", not as stale.

Expandable parts: The staleness rule; Where the public frequency label comes from; Alerts.

### `glance` — The figures in "This database at a glance"

- These figures are read live from the public API each time the page opens. No number is typed by hand.
- "Published records" counts published records only. Candidates, records in review, rejected and unpublished records are never counted.
- "Jurisdictions with published records" counts the different main jurisdictions among those records.
- "Dates of the records" shows the earliest and the latest public main date. Records without a public date are counted and shown beside it.
- "Data as of" is the date of the newest publication or public change. "Next monthly update" comes from the schedule.
- The coloured bar counts the published records in each evidence class.

Expandable parts: Exact sources of each figure; Rounding.

### `dbCharts` — Rules shared by every chart on a database page

- Charts count published records only, with the same filters as the list beside them. So a chart and the list always agree.
- A record is counted once per chart, under the value recorded for it. A record with no value for a field is counted as "not recorded".
- Timelines place a record in the year of its public main date. A record without a public date is not placed on the timeline; the chart says how many there are.
- Charts count. They never score or rank. More records in a place or a year show what has been published and collected, not how often something happens.

Expandable parts: What GET /v1/{dataset}/stats returns; Filters; Fields too sparse to show.

### `trackerFigures` — How the observatory figure and chart types are computed

- Every headline figure and chart on an observatory page is defined in one registry and computed by the same small set of rules. The page shows the written rule beside each one.
- Only published items are counted on the public pages.
- Charts over time use a window of whole months that ends with the current month. An item dated before the window is counted apart as "earlier". An item with no usable month is counted apart as "undated". These two are never mixed.
- Orders are by date or by name. Nothing is ranked, scored or combined into an index. No AI is used.

Expandable parts: Headline figure types; Chart types; Undated and out-of-window items; The month window; Rounding; "What's new this month"; Items published and latest activity.

### `downloads` — Downloads

- All open-data downloads work without an account. Limits on the number of requests per minute stay in place to protect the service.
- aipolicy's own work (summaries, classifications, structure, codebooks) is under CC BY 4.0: you may reuse it with credit. Text from other sources, such as official documents, quotations, titles and abstracts, keeps its own terms.
- Personal data never appears in exports.

Expandable parts: Rate limit; Short quotations; Spreadsheet safety.

### `citation` — Versions and how to cite

- The data change between updates: records are added, corrected or withdrawn. When you cite, give the date of the data.
- Each dataset has a citation line that the API fills in live with the year, the date of the data and the day you accessed it.
- No DOI is given yet. Monthly versioned releases with DOIs are planned and are not yet published.

Expandable parts: How the citation is filled; Codebook versions; Record history.

## D. Plain-language text of each block — all new

For each file: title, lede, then the plain text of each section. "Shared" names the blocks of part C shown after the section's own text. "Expandable" names the technical parts.

### Global AI Law & Standards Database (`law-and-standards`, database)

**Title:** How the Global AI Law & Standards Database is made, and how every figure is calculated

**Lede:** What one record is, what is included, how records are verified, and the exact rule behind every figure on the database pages.

**1. What it is, and what it is not**
- The Global AI Law & Standards Database records AI laws, regulations, strategies, guidance, standards, agreements and the institutions that govern AI, around the world.
- One record is one instrument, document or event in one jurisdiction. Institutions are kept in a separate list.
- It is the one place where a legal or official governance instrument is stored. Observatories only link to it.
- It is not a complete list of AI regulation, and it is not legal advice. A summary is not the legal text.
- Coverage measures how well we have researched a country. It never measures how much regulation the country has.
- _Expandable:_ Existing text this block builds on; Catalogue description

**2. Scope and inclusion rule**
- A document is considered only if it contains AI terms in one of the languages the rules cover. Short tokens such as AI, KI or IA count only as whole words.
- A document is then classified: is it about AI governance, and how does it relate to AI.
- Every factual field needs a word-for-word quote found in the document. A value that fails this check is removed and listed for the reviewer.
- A proposal becomes a record only when a person approves it in the verification queue. Automatic publication is off.
- Weak secondary sources (grade E) are used only to find developments, never to establish a legal status.
- _Expandable:_ Inclusion steps (from the code); The eight classes of record (kind); Undefined codes

**3. Sources and how they are collected**
- Sources are official gazettes, parliaments, governments, regulators, courts and international organisations, and, to find developments, research bodies and specialist media.
- Discovery and verification are kept apart. Discovery finds that something may exist. Verification confirms it in a retrieved source.
- The monitoring step runs once a month by default. It publishes nothing by itself: what it finds goes to the review queue.
- _Shared:_ `collection`
- _Expandable:_ How items arrive (Target Registry); Why this target does not "fail closed"; Source grades

**4. Fields and classifications**
- A record has a class, a type, a jurisdiction, a legal or policy status, dates of its milestones (announced, introduced, adopted, published, in force, applicable), themes and sectors, and text fields such as scope and main obligations.
- Nine yes / no / unknown flags record whether the instrument has, for example, a risk-based approach, penalties or a sandbox.
- Each summary carries its origin: written by AI, by an editor, or mixed.
- _Expandable:_ Codebook; Lists of values; What the code does not define

**5. Evidence for each record**
- Each value can carry its own evidence: the field, the claim, a word-for-word quote, the address, the source grade, whether the quote was found automatically, and whether a person verified it.
- Each record shows a verification outcome. "Verified against a primary source" is used only when an official primary source was retrieved and supports the record.
- A record with no decision yet is labelled "Not yet verified against the primary source".
- _Shared:_ `evidence`
- _Expandable:_ Evidence table; Dates

**6. How records are checked and approved**
- The records of the November 2026 research snapshot were published in bulk. They show "bulk-published, not individually reviewed" until an editor reviews them against the primary source.
- Institution records are partly AI-researched and not individually reviewed.
- New proposals are decided one by one by a person: approve, approve without publishing, reject with a reason, send back, or link to an existing record. New legal instruments, status changes, legal dates and anything uncertain always go to a person.
- Every change writes a version of the record.
- The pipeline is built to use an AI model to read documents and propose values, with a quote for every value. AI tasks on the platform are switched off at present, so this step does not run until the owner switches AI on.
- _Shared:_ `approval`, `verificationDimensions`
- _Expandable:_ The verification queue; Bulk publication; AI status

**7. How every figure and chart is calculated**
- Every figure counts published records only: not deleted, not merged into another record.
- Each headline figure is shown with what it is counted out of, for example "laws in force, of published legal records".
- _Shared:_ `glance`
- _Expandable:_ Headline figures (GET /v1/intel/stats; definitions verbatim from the code); The three counting rules behind "laws in force", "drafts" and "policies"; Records by year; Legal pipeline; Status by region; Instrument types and themes; Most documented jurisdictions; Binding and non-binding; Governance statistics per jurisdiction; Verification outcomes

**8. Update cycle, last updated and staleness**
- The database is built to be updated every month.
- Two dates are shown and must not be confused: when the monitoring cycle last ran, and when a record was last individually verified.
- "Data as of" is the date of the latest public workbook of a finished monthly run. Where there is none yet, it is the date of the last change to a published record.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target; Data as of and version; Has the schedule run live?

**9. Limits and coverage**
- Coverage measures how well we research a country, never how much regulation it has. A low score means "we know less", not "it does less".
- Counts of published records. The denominator is every published record in the dataset; "not yet verified" means no check has been made, not a negative result.
- Verification is only as good as access to the source. Sources that block automated access, sit behind logins or have moved give the outcomes "source could not be accessed" or "source link broken", not a verified record.
- English titles of foreign-language documents may be machine translations and are marked. The original-language text is authoritative.
- The method has not been externally reviewed.
- _Expandable:_ Source of these limits

**10. Versions, downloads and citation**
- Downloads: CSV, JSON, an Excel workbook and a package for R. The workbook of each finished monthly run has a version label.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; API

### AI Enforcement & Litigation Tracker (`enforcement`, database)

**Title:** How the AI Enforcement & Litigation Tracker is made, and how every figure is calculated

**Lede:** What one record is, which actions are included, where they come from, how they are checked, and the exact rule behind every number and chart on the page.

**1. What it is, and what it is not**
- The tracker records formal legal actions about AI systems: investigations, complaints and lawsuits, preliminary findings, decisions and judgments, appeals, settlements and closures.
- One record is one action by one authority or court.
- It is not a list of all enforcement. It holds the actions we could trace to official sources that we opened and read.
- It is not a judgment of our own. An investigation is never a finding of wrongdoing. The record shows how far the matter has got and, separately, what a deciding body found.
- _Expandable:_ Existing approved or draft text this block builds on; Catalogue description; Database or observatory?

**2. Scope and inclusion rule**
- An action is collected as a candidate when a registered official source publishes it and its text matches the written keyword rule below. A candidate is not yet a record: inclusion is decided at review.
- Every record must cite at least one official source: the decision, the judgment, the filing or the authority's own publication.
- _Expandable:_ Methodology rules served with the dataset (verbatim from the code); Keyword rule for collected items (verbatim); Unit of observation

**3. Sources and how they are collected**
- Records come from the official publications of authorities and courts: decisions, judgments, filings, registers and press releases, read through their free public pages and feeds.
- Some records start from AI Incident Map cases that are legal actions. The two records are linked, not merged.
- The collection runs once a month by default.
- _Shared:_ `collection`
- _Expandable:_ How items arrive (Target Registry); Source types of a record

**4. Fields and classifications**
- Every field has a fixed name, a plain label and, where it is a classification, a closed list of values. The full list with every definition is in the codebook.
- Procedural status says how far the matter has got: investigation, complaint, preliminary finding, final decision, under appeal, overturned, settled, closed without finding.
- Finding says what a deciding body found: none, preliminary violation, violation, no violation, not stated.
- The database refuses a finding where nothing was decided, and refuses a sanction amount unless the status is final decision, under appeal or settled.
- _Expandable:_ Codebook; Classifications, dates and amounts (of 31 public fields; every field and every value of every list is defined in the codebook); Event types of a record's timeline; Values set by rule (verbatim code)

**5. Evidence for each record**
- Each record lists its sources. At least one must be of an official type for this database.
- The main date is the decision date. Where there is none, it is the date the action was opened.
- 42 published records had no quoted source in the record-contract report of 1 Dec 2026. Those records cite their sources but hold no word-for-word quotation.
- _Shared:_ `evidence`
- _Expandable:_ The main-date rule (verbatim code); Open findings of the record-contract report

**6. How records are checked and approved**
- The first collection was published on 24 November 2026 by a recorded decision of the owner, after an independent check of every waiting record against its sources: 76 records were published and 57 were held back for a person. 34 of the held records had no official source and were refused by the platform's own publication checklist.
- Those records are labelled "bulk-published, not individually reviewed". They are not labelled as reviewed one by one by a person.
- Records added by monthly updates are different: each one is checked and approved by a person in the admin, and the run also waits for the owner's approval.
- The first release of this database is closed, so the "first release, AI-checked" route cannot be used for it.
- _Shared:_ `programChecks`, `approval`, `verificationDimensions`
- _Expandable:_ Checklist items of this database; Rules the database itself enforces; The initial collection; Minimum precision of a verification campaign

**7. How every figure and chart is calculated**
- Every figure on the page is read live from the public API. The charts below are the ones the page draws.
- _Shared:_ `glance`, `dbCharts`
- _Expandable:_ The charts of this page; Filter counts beside the list; Date span

**8. Update cycle, last updated and staleness**
- The database is updated once a month by default.
- A published record is marked as possibly outdated when its last check is older than 183 days.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target

**9. Limits and coverage**
- It is not a complete list. It contains the actions we could trace to official sources we opened and read.
- A country with more records is not necessarily a country with more enforcement: it may publish more of its decisions.
- A jurisdiction without records has nothing collected yet. Absence of records is not absence of activity.
- _Expandable:_ Limits of the method itself

**10. Versions, downloads and citation**
- Downloads: CSV, Excel and JSON, and a package for R. Each row carries two licence columns: aipolicy's own work, and the licence of the source content.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; Licence; API

### AI Incident Map (`incident-map`, database)

**Title:** How the AI Incident Map is made, and how every figure is calculated

**Lede:** Which cases are included, what the evidence grades and legal statuses mean, how cases are checked, and the exact rule behind every figure.

**1. What it is, and what it is not**
- The AI Incident Map is a sourced record of documented cases in which an automated or AI system harmed people, or is alleged in legal proceedings to have done so.
- One entry is one case: one system, one organisation, one course of events.
- It is not a complete list. It holds the cases we could trace to sources that we opened and read.
- It is not a judgment of our own. Each case shows how far the matter has got with a court, a regulator or an inquiry, and nothing beyond that.
- It is separate from the confidential reports people send to the Bias Registry. Those are never shown here.
- _Expandable:_ Existing text this block builds on; What it is not (verbatim from the code)

**2. Scope and inclusion rule**
- A case is included when four things hold: the system is automated or AI; the harm concerns people; the case rests on sources we retrieved and read; and every statement in the entry is supported by a listed source.
- Left out: pure data breaches, ordinary software outages, purely hypothetical risks, and cases we could not trace to enough independent sources.
- We never copy records from other incident databases. We use them only to find the underlying court, regulator or press sources, which we then open.
- Cases below evidence grade C are not included.
- _Expandable:_ Inclusion rule (verbatim from the code); Wording rules (verbatim); Monthly intake keyword rule

**3. Sources and how they are collected**
- Cases rest on court rulings, regulator decisions, official inquiries and audits, the organisation's own statements, peer-reviewed studies, and press or civil-society reporting.
- A monthly check looks for new decisions on official feeds, tests that every source link still works, and flags cases whose status needs a new look. It only prepares work for a person. It publishes nothing.
- No AI is used to select, write or publish cases.
- _Shared:_ `collection`
- _Expandable:_ How items arrive (Target Registry); Source types

**4. Fields and classifications**
- Each case is classified by sector, type of system, types of harm, protected grounds, kind of deployer, whether AI was involved, legal status and evidence grade.
- The legal status falls into one of four groups: established, alleged or pending, reported, not upheld. Alleged or pending cases are allegations, not findings.
- The evidence grade says what kind of source the case rests on: A an official document, B an official act known through secondary sources or a study, C press or civil-society reporting.
- _Expandable:_ Codebook; Evidence grades; Status groups; Record states; Undefined value

**5. Evidence for each record**
- Each case has an ordered list of sources; the first is the strongest. It also has a dated timeline.
- Each case shows its legal status and the date at which our sources establish it.
- Numbers are given as the source gives them. Amounts stay in the currency of the decision and are not converted.
- For a case that is alleged, pending or reported, the entry records what the organisation has said, with its source. Where none was found it says "No public statement found in the sources consulted".
- _Shared:_ `evidence`
- _Expandable:_ Position of the organisation (verbatim); Dates

**6. How records are checked and approved**
- Nothing is published automatically. Every case is checked against its sources before it appears.
- Every publication, edit and withdrawal is recorded with the name of the person and the time.
- Cases are looked at again at fixed intervals, because appeals are decided and investigations are closed: alleged or pending cases every 6 months, established and reported cases every 12, cases not upheld every 24.
- Any organisation named in a case can ask for a correction or add its position, by writing to info@aipolicy.ai with the case id.
- _Shared:_ `approval`, `verificationDimensions`
- _Expandable:_ Publication rule (verbatim); Corrections and right of reply (verbatim); Review intervals (default settings, months); Approval route

**7. How every figure and chart is calculated**
- Every figure counts published cases only.
- _Shared:_ `glance`
- _Expandable:_ Totals (GET /v1/incidents/dashboard); Cases by year; Breakdowns; Type of harm over time; type of harm by outcome; Sanctions; Map; Latest cases

**8. Update cycle, last updated and staleness**
- The map is updated once a month: that is the frequency set for it in the Target Registry. Each update lists what was added, updated, corrected or withdrawn.
- "Data as of" is the later of two dates: the newest publication or public change of a case, and the end of the last finished monthly check.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target; Data as of

**9. Limits and coverage**
- It is not a complete list. It contains the cases we could trace to sources we opened and read. A country with more cases is not necessarily a country with more harm: it may simply publish more court and regulator decisions.
- It is not a judgment of our own. Each case shows how far the matter has got with a court, a regulator or an inquiry, and nothing beyond that.
- It is separate from the reports that people send to the Bias Registry. Those reports are confidential and are not shown here.
- A country with more cases is not necessarily a country with more harm. It may simply publish more court and regulator decisions.
- The Incident Map has not been externally reviewed.
- _Expandable:_ Limits of the method itself

**10. Versions, downloads and citation**
- Downloads: CSV, JSON, an Excel workbook and a package for R.
- Each case has a permanent id (IM- and six characters). It does not change when the case is edited.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; API

### Global Algorithm Register (`algorithm-register`, database)

**Title:** How the Global Algorithm Register is made, and how every figure is calculated

**Lede:** What one row is, where rows come from, how the classifications are made, and the exact rule behind every figure.

**1. What it is, and what it is not**
- The Global Algorithm Register is a database of algorithmic and AI systems that public bodies themselves have declared in official registers and inventories.
- One row is one system as described in one source entry.
- It shows what public bodies declare, not everything they use. A country with many rows publishes more. It does not necessarily use more.
- Bodies that are exempt from declaring, such as defence and intelligence, are absent.
- _Expandable:_ Existing text this block builds on; Catalogue description

**2. Scope and inclusion rule**
- There is no test for single entries. An entry is included because a registered source lists it.
- What a source contributes is decided per source, never per row. Each source has a "kind of record", such as "official register entry" or "research compilation".
- Source text stays in its original language. Nothing is translated or invented. An empty field means the source does not state it.
- A system that disappears from its source is kept and marked withdrawn, with the date.
- _Expandable:_ Kinds of record (verbatim from the code); Description rule (verbatim); Duplicates

**3. Sources and how they are collected**
- Sources are official registers and inventories of governments and public bodies, plus a small number of compilations by oversight bodies, research bodies and openly licensed repositories. Each source is labelled with its kind.
- A monthly refresh downloads again each source that has an automatic download and compares it with what is held.
- A source that fails, or that returns fewer than half the rows held for it, keeps its rows untouched. Sources without an automatic download are carried forward as last retrieved, and each source shows its retrieval date.
- The monthly refresh uses no AI.
- _Shared:_ `collection`
- _Expandable:_ How items arrive (Target Registry); What a refresh does

**4. Fields and classifications**
- "As published" fields hold the source's own words in the original language: name, description, public body, legal basis, risk label.
- "Derived" fields are our classifications: policy area, what the system does, technology, and role in decisions. They were assigned by written keyword and mapping rules, not by a person and not by AI.
- Each derived value states its basis: taken from the source's own category, assigned by a keyword rule, confirmed by a person, or not coded.
- For policy area, what the system does and role in decisions, a code from a keyword rule alone is not published. The field stays empty and reads "not yet checked" until a person has checked it.
- _Expandable:_ Codebook; Withheld rule (verbatim); Risk labels

**5. Evidence for each record**
- Every row points to its source and to the entry in that source, with the date the source was retrieved.
- The source entry itself is never edited. Every value shows its origin: the source's own field, a rule, or a person.
- _Shared:_ `evidence`
- _Expandable:_ Identifiers

**6. How records are checked and approved**
- Entries are not approved one by one. The register reproduces what official sources publish.
- A person can hide or unhide an entry, with a reason, and this is logged. A person can confirm or correct one classified field of one entry; its basis then reads "confirmed by a person".
- The classifications have not been checked row by row by a person. Treat them as an aid for finding entries, not as findings about the systems.
- No AI is used.
- _Shared:_ `verificationDimensions`
- _Expandable:_ Approval route

**7. How every figure and chart is calculated**
- Every figure counts entries that are not hidden and not withdrawn. Where the page is filtered to one or more kinds of record, the figures count those kinds only.
- _Shared:_ `glance`
- _Expandable:_ Totals (GET /v1/algorithms/dashboard); What the declared systems are used for (treemap); Policy area by level of government; Transparency shares; Top sources and bodies

**8. Update cycle, last updated and staleness**
- The register is refreshed once a month by default. "Data as of" is the date of the latest snapshot.
- "Last updated" is the newest change among entries that are not hidden or withdrawn.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target; Version

**9. Limits and coverage**
- It is not a list of all algorithms governments use. It contains only what public bodies have chosen, or been required, to declare. A country with many rows is a country that publishes more, not necessarily one that uses more. Bodies exempt from declaring (for example defence and intelligence) are absent.
- Names and descriptions in the "as published" fields are taken from the official source's own fields, in their original language; nothing is translated. Where a source describes a system in several fields, they are joined into one description, usually each under a label naming the field; formatting such as HTML tags is removed; descriptions longer than about 4,000 characters are cut, and the cut is marked in the text or in the notes. An empty field means the source does not state it; nothing was guessed.
- Fields marked "derived" (policy area, what it does, technology, role in decisions) are our classifications. They were assigned only by written keyword and mapping rules, and each has a "basis": source_field (mapped from the source's own category), rule (keyword rule on the source text) or not_coded. They have not been checked row by row by a person. Policy area, what it does and role in decisions are published only where the source states them (source_field) or a person has confirmed them (human_confirmed); a code from a keyword rule alone is not published until a person has checked it (the field is empty and its basis is not_checked).
- The same system can appear twice when two sources list it (for example a city register and a national one). Such rows are flagged as possibly the same system, not removed.
- Risk and impact labels are each source's own wording. Labels from different sources are not comparable.
- Sources without an automatic monthly download are carried forward as they were last retrieved; each source shows its retrieval date.
- _Expandable:_ Source

**10. Versions, downloads and citation**
- Downloads: CSV, JSON, an Excel workbook and a package for R. Each monthly snapshot has an id.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; API

### AI Impact Assessment Registry (`impact-assessments`, database)

**Title:** How the AI Impact Assessment Registry is made, and how every figure is calculated

**Lede:** What one record is, which assessments are included, where they come from, how they are checked, and the exact rule behind every number and chart on the page.

**1. What it is, and what it is not**
- The registry records impact assessments of AI and algorithmic systems: algorithmic, fundamental-rights, data protection, equality and human-rights assessments, and public-sector AI risk assessments.
- One record is one assessment, as its sources describe it.
- It is not proof. An assessment shows what an organisation examined. It does not show that a system is lawful, safe or fair, and the registry never says so.
- It is not a complete list. Most assessments are not published, and many registers only say that one exists.
- _Expandable:_ Existing approved or draft text this block builds on; Catalogue description; Database or observatory?

**2. Scope and inclusion rule**
- The code holds no keyword rule for this registry: candidates are the assessments that the registered registers and portals state. Inclusion is decided at review.
- A planned or required assessment is not a completed one. A record shows "completed" only where a cited source states it.
- A risk or impact level is shown only as the document states it. It is never computed from questionnaire answers. Levels from different frameworks are not comparable.
- _Expandable:_ Methodology rules served with the dataset (verbatim from the code); Keyword rule for collected items (verbatim); Unit of observation

**3. Sources and how they are collected**
- Records come from free public sources.
- One kind is algorithm registers that state assessments.
- Another is Canada's Open Government Portal, where federal institutions publish their Algorithmic Impact Assessments.
- The collection runs once a month by default.
- _Shared:_ `collection`
- _Expandable:_ How items arrive (Target Registry); Source types of a record

**4. Fields and classifications**
- Every field has a fixed name, a plain label and, where it is a classification, a closed list of values. The full list with every definition is in the codebook.
- Completion status and document availability are set to "not stated" when no source states them.
- For risks assessed, affected groups, consultation, mitigation, human oversight and monitoring, the record either quotes the document or says the documents consulted do not address it. "Not stated" describes the document, not what the organisation did.
- _Expandable:_ Codebook; Classifications, dates and amounts (of 54 public fields; every field and every value of every list is defined in the codebook); Event types of a record's timeline; Values set by rule (verbatim code)

**5. Evidence for each record**
- Each record lists its sources. At least one must be of an official type for this database.
- The main date is the assessment date. Where there is none, it is the publication date.
- 192 published records had no quoted source in the record-contract report of 1 Dec 2026. Those records cite their sources but hold no word-for-word quotation.
- _Shared:_ `evidence`
- _Expandable:_ The main-date rule (verbatim code); Open findings of the record-contract report

**6. How records are checked and approved**
- The first collection was published on 24 November 2026 by a recorded decision of the owner, after an independent check of every waiting record against its sources: 192 records were published and 81 were held back for a person.
- Those records are labelled "bulk-published, not individually reviewed". They are not labelled as reviewed one by one by a person.
- Records added by monthly updates are different: each one is checked and approved by a person in the admin, and the run also waits for the owner's approval.
- The first release of this database is closed, so the "first release, AI-checked" route cannot be used for it.
- _Shared:_ `programChecks`, `approval`, `verificationDimensions`
- _Expandable:_ Checklist items of this database; Rules the database itself enforces; The initial collection; Minimum precision of a verification campaign

**7. How every figure and chart is calculated**
- Every figure on the page is read live from the public API. The charts below are the ones the page draws.
- _Shared:_ `glance`, `dbCharts`
- _Expandable:_ The charts of this page; Filter counts beside the list; Date span

**8. Update cycle, last updated and staleness**
- The database is updated once a month by default.
- A published record is marked as possibly outdated when its last check is older than 365 days.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target

**9. Limits and coverage**
- It is not a complete list of AI impact assessments. Most assessments are not published; many registers only say that one exists.
- A country or organisation with more records is not necessarily one that assesses more: it may publish more of its assessments, or publish them in the places we read.
- The registry describes documents. It does not evaluate their quality, and it does not verify that the measures they describe were taken.
- A jurisdiction without records has nothing collected yet. Absence of records is not absence of activity.
- _Expandable:_ Limits of the method itself

**10. Versions, downloads and citation**
- Downloads: CSV, Excel and JSON, and a package for R. Each row carries two licence columns: aipolicy's own work, and the licence of the source content.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; Licence; API

### AI System Evaluation & Audit Database (`evaluations`, database)

**Title:** How the AI System Evaluation & Audit Database is made, and how every figure is calculated

**Lede:** What one record is, which evaluations are included, where they come from, how they are checked, and the exact rule behind every number and chart on the page.

**1. What it is, and what it is not**
- The database records published evaluations and audits of AI systems and models: tests before and after deployment, audits, peer reviews, red-teaming, benchmark studies and conformity tests.
- One record is one evaluation, as its report describes it.
- It is not a certificate. The database never says that a system is safe, secure, fair, lawful or compliant.
- It is not a complete list. Most evaluations are not published, and many are published by developers about their own systems. We do not repeat the tests or verify the results.
- _Expandable:_ Existing approved or draft text this block builds on; Catalogue description; Database or observatory?

**2. Scope and inclusion rule**
- An item is collected as a candidate when a registered source publishes it and its text matches the written keyword rule below. Inclusion is decided at review.
- A result applies only to the version, configuration and date that were tested. Each record states them as the report does, or says that the report does not state them.
- A pass or fail, a score or a rating is shown only as the report states it. It is never computed or inferred.
- _Expandable:_ Methodology rules served with the dataset (verbatim from the code); Keyword rule for collected items (verbatim); Unit of observation

**3. Sources and how they are collected**
- Records come from free public sources.
- Some are evaluations published by AI safety and security institutes.
- Some come from algorithm registers that link to evaluation, audit and peer-review reports.
- Others are public reports read by a person.
- The collection runs once a month by default.
- _Shared:_ `collection`
- _Expandable:_ How items arrive (Target Registry); Source types of a record

**4. Fields and classifications**
- Every field has a fixed name, a plain label and, where it is a classification, a closed list of values. The full list with every definition is in the codebook.
- Independence of the evaluator is shown only as a source states it. Where no source says so, the value is "not stated".
- An evaluation by the developer of the system is set to "self-reported by developer" by rule, with the evaluator's own source as the source.
- For each content item (method, sample, population, task, groups, results, findings, limitations, uncertainty, replication) the record either quotes the report or says the report does not state it.
- _Expandable:_ Codebook; Classifications, dates and amounts (of 83 public fields; every field and every value of every list is defined in the codebook); Event types of a record's timeline; Values set by rule (verbatim code)

**5. Evidence for each record**
- Each record lists its sources. At least one must be of an official type for this database.
- The main date is the end of the test period. Where the report gives none, it is the start of the test period, and failing that the publication date.
- 14 published records had no quoted source in the record-contract report of 1 Dec 2026. Those records cite their sources but hold no word-for-word quotation.
- _Shared:_ `evidence`
- _Expandable:_ The main-date rule (verbatim code); Open findings of the record-contract report

**6. How records are checked and approved**
- The first collection was published on 24 November 2026 by a recorded decision of the owner, after an independent check of every waiting record against its sources: 14 records were published and 2 were held back for a person.
- Those records are labelled "bulk-published, not individually reviewed". They are not labelled as reviewed one by one by a person.
- Records added by monthly updates are different: each one is checked and approved by a person in the admin, and the run also waits for the owner's approval.
- The first release of this database is closed, so the "first release, AI-checked" route cannot be used for it.
- _Shared:_ `programChecks`, `approval`, `verificationDimensions`
- _Expandable:_ Checklist items of this database; Rules the database itself enforces; The initial collection; Minimum precision of a verification campaign

**7. How every figure and chart is calculated**
- Every figure on the page is read live from the public API. The charts below are the ones the page draws.
- _Shared:_ `glance`, `dbCharts`
- _Expandable:_ The charts of this page; Filter counts beside the list; Date span

**8. Update cycle, last updated and staleness**
- The database is updated once a month by default.
- A published record is marked as possibly outdated when its last check is older than 365 days.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target

**9. Limits and coverage**
- It is not a complete list of AI evaluations. Most evaluations are not published, and many are published by developers about their own systems.
- A system or country with more records is not necessarily one that is tested more: it may publish more of its evaluations, or publish them in the places we read.
- The observatory describes reports. It does not repeat the tests, assess the quality of the methods, or verify the results.
- A jurisdiction without records has nothing collected yet. Absence of records is not absence of activity.
- _Expandable:_ Limits of the method itself

**10. Versions, downloads and citation**
- Downloads: CSV, Excel and JSON, and a package for R. Each row carries two licence columns: aipolicy's own work, and the licence of the source content.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; Licence; API

### AI Accountability & Remedy Database (`accountability`, database)

**Title:** How the AI Accountability & Remedy Database is made, and how every figure is calculated

**Lede:** What one record is, which mechanisms are included, where they come from, how they are checked, and the exact rule behind every number and chart on the page.

**1. What it is, and what it is not**
- The database records the ways people affected by AI or automated decisions can get an explanation or a human review, object, complain, appeal or seek a remedy.
- One record is one mechanism, as its sources state it.
- It is not legal advice. It never says what a person is entitled to or should do.
- It does not test whether a mechanism works. A right in law is not evidence that it is available or effective in practice; the two are shown apart.
- _Expandable:_ Existing approved or draft text this block builds on; Catalogue description; Database or observatory?

**2. Scope and inclusion rule**
- An item is collected as a candidate when a registered source publishes it and its text matches the written keyword rule below. Inclusion is decided at review.
- The legal basis (the provision quoted from the official text) and the practical availability (a procedure the institution itself documents, or evidence of use) are recorded separately, each with its own source.
- Numbers of complaints, requests or decisions are shown only with their source and the period they cover.
- _Expandable:_ Methodology rules served with the dataset (verbatim from the code); Keyword rule for collected items (verbatim); Unit of observation

**3. Sources and how they are collected**
- Records come from free public sources.
- These are the official texts of laws. For EU law we use the texts of the Publications Office of the European Union.
- We also read the complaint and help pages of data protection authorities, ombuds institutions and equality bodies.
- Some records start from laws already described in the Global AI Law & Standards Database.
- The collection runs once a month by default.
- _Shared:_ `collection`
- _Expandable:_ How items arrive (Target Registry); Source types of a record

**4. Fields and classifications**
- Every field has a fixed name, a plain label and, where it is a classification, a closed list of values. The full list with every definition is in the codebook.
- Legal basis status says whether the record quotes the official text, names it, or it has not been checked yet (default "not checked").
- Practical availability defaults to "not assessed". Institution, formal status, sector and use default to "not stated".
- Who may use a mechanism, procedure, time limits, costs, human review, appeal rights, outcomes, languages and accessibility are shown only as a source states them, or marked not stated.
- _Expandable:_ Codebook; Classifications, dates and amounts (of 66 public fields; every field and every value of every list is defined in the codebook); Event types of a record's timeline; Values set by rule (verbatim code)

**5. Evidence for each record**
- Each record lists its sources. At least one must be of an official type for this database.
- This database shows no date of its own for its entries. The stored main date is the date of the instrument or mechanism when a source gives it; it is internal and is never the day the entry was checked. So there is no year filter, no timeline and no date span.
- 17 published records had no quoted source in the record-contract report of 1 Dec 2026. Those records cite their sources but hold no word-for-word quotation.
- _Shared:_ `evidence`
- _Expandable:_ The main-date rule (verbatim code); Open findings of the record-contract report

**6. How records are checked and approved**
- The first collection was published on 24 November 2026 by a recorded decision of the owner, after an independent check of every waiting record against its sources: 30 records were published and 3 were held back for a person.
- Those records are labelled "bulk-published, not individually reviewed". They are not labelled as reviewed one by one by a person.
- Records added by monthly updates are different: each one is checked and approved by a person in the admin, and the run also waits for the owner's approval.
- The first release of this database is closed, so the "first release, AI-checked" route cannot be used for it.
- _Shared:_ `programChecks`, `approval`, `verificationDimensions`
- _Expandable:_ Checklist items of this database; Rules the database itself enforces; The initial collection; Minimum precision of a verification campaign

**7. How every figure and chart is calculated**
- Every figure on the page is read live from the public API. The charts below are the ones the page draws.
- _Shared:_ `glance`, `dbCharts`
- _Expandable:_ The charts of this page; Filter counts beside the list; Date span

**8. Update cycle, last updated and staleness**
- The database is updated once a month by default.
- A published record is marked as possibly outdated when its last check is older than 365 days.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target

**9. Limits and coverage**
- It is not a complete list of accountability mechanisms. It starts with a small number of jurisdictions and institutions.
- A country with more records does not necessarily offer more or better remedies: it may publish more, or publish in the places and languages we read.
- The observatory does not test whether a mechanism works, how long it takes or whether it succeeds. It shows what the sources state, with their dates.
- A jurisdiction without records has nothing collected yet. Absence of records is not absence of activity.
- _Expandable:_ Limits of the method itself

**10. Versions, downloads and citation**
- Downloads: CSV, Excel and JSON, and a package for R. Each row carries two licence columns: aipolicy's own work, and the licence of the source content.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; Licence; API

### Standards Implementation Tracker (`standards-implementation`, database)

**Title:** How the Standards Implementation Tracker is made, and how every figure is calculated

**Lede:** What one record is, which evidence is included, where it comes from, how it is checked, and the exact rule behind every number and chart on the page.

**1. What it is, and what it is not**
- The tracker records evidence of what happens to AI-related standards after they are published: a reference in the EU Official Journal or in a law, an adoption by another standards body, official guidance, or a public body stating that it uses a standard.
- One record is one piece of evidence about one version of one standard.
- It is not evidence of compliance. No record shows that anyone complies with a standard. Publishing a standard is not adopting it.
- It is not a complete list. Most uses of standards are not published, and certificates are often not public. The text of a standard is never reproduced.
- _Expandable:_ Existing approved or draft text this block builds on; Catalogue description; Database or observatory?

**2. Scope and inclusion rule**
- An item is collected as a candidate when a registered source publishes it and its text matches the written keyword rule below. Inclusion is decided at review.
- An adoption, use, certification or declaration of conformity is shown only with a source that names the body concerned, and with that source's own words quoted.
- A harmonised or referenced status in law is shown only with the official reference.
- _Expandable:_ Methodology rules served with the dataset (verbatim from the code); Keyword rule for collected items (verbatim); Unit of observation

**3. Sources and how they are collected**
- Records come from free public sources.
- These include official acts in the EU Official Journal and the European Commission's page on AI Act standardisation.
- They also include algorithm registers whose entries name a standard, and free public pages read by a person.
- The collection runs once a month by default.
- _Shared:_ `collection`
- _Expandable:_ How items arrive (Target Registry); Source types of a record

**4. Fields and classifications**
- Every field has a fixed name, a plain label and, where it is a classification, a closed list of values. The full list with every definition is in the codebook.
- Adoption status is set to "not determined" when no source states a claim of adoption, certification or compliance.
- Access to the standard's text is set to "not stated" when no source states it.
- Each edition of a standard is a separate version. Where the source names no version, the record says so.
- _Expandable:_ Codebook; Classifications, dates and amounts (of 42 public fields; every field and every value of every list is defined in the codebook); Event types of a record's timeline; Values set by rule (verbatim code)

**5. Evidence for each record**
- Each record lists its sources. At least one must be of an official type for this database.
- The main date is the date the source gives for the reference, adoption or use (the effective date). Where there is none and no main date was set, the publication date of the standard is used.
- _Shared:_ `evidence`
- _Expandable:_ The main-date rule (verbatim code); Open findings of the record-contract report

**6. How records are checked and approved**
- The first collection was published on 24 November 2026 by a recorded decision of the owner, after an independent check of every waiting record against its sources: 40 records were published and 1 were held back for a person.
- Those records are labelled "bulk-published, not individually reviewed". They are not labelled as reviewed one by one by a person.
- Records added by monthly updates are different: each one is checked and approved by a person in the admin, and the run also waits for the owner's approval.
- The first release of this database is closed, so the "first release, AI-checked" route cannot be used for it.
- _Shared:_ `programChecks`, `approval`, `verificationDimensions`
- _Expandable:_ Checklist items of this database; Rules the database itself enforces; The initial collection; Minimum precision of a verification campaign

**7. How every figure and chart is calculated**
- Every figure on the page is read live from the public API. The charts below are the ones the page draws.
- _Shared:_ `glance`, `dbCharts`
- _Expandable:_ The charts of this page; Filter counts beside the list; Date span

**8. Update cycle, last updated and staleness**
- The database is updated once a month by default.
- A published record is marked as possibly outdated when its last check is older than 365 days.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target

**9. Limits and coverage**
- It is not a complete list of standards adoptions. Most uses of standards are not published, and certificates are often not public.
- A country or body with more records is not necessarily one that uses standards more: it may publish more, or publish in the places we read.
- The tracker describes statements and official acts. It does not check certificates, audit implementations or assess whether anything meets a standard.
- A jurisdiction without records has nothing collected yet. Absence of records is not absence of activity.
- _Expandable:_ Limits of the method itself

**10. Versions, downloads and citation**
- Downloads: CSV, Excel and JSON, and a package for R. Each row carries two licence columns: aipolicy's own work, and the licence of the source content.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; Licence; API

### AI Governance Implementation Database (`governance-implementation`, database)

**Title:** How the AI Governance Implementation Database is made, and how every figure is calculated

**Lede:** What an indicator and an observation are, when a value is recorded, how values are confirmed, and the exact rule behind every figure.

**1. What it is, and what it is not**
- The AI Governance Implementation Database holds indicators of how AI governance is put into practice in each jurisdiction. Each observation has its source.
- One observation is one indicator, for one jurisdiction, for one year.
- It is not a ranking, a score or an index. Each indicator stands on its own. The database refuses an indicator whose name or unit contains such words.
- Jurisdictions in scope are not all covered. A jurisdiction without an observation has nothing collected yet.
- _Expandable:_ Existing text this block builds on; Catalogue description

**2. Scope and inclusion rule**
- An indicator is observed only after a researcher has approved its definition. No value of a draft indicator is ever public.
- A value is recorded only with its source and the evidence its coding rules require.
- A "no" is a value like any other: it needs an official source that states it. If a person searched and found nothing, the state is "no evidence found", never "no". If nothing was collected yet, the state is "not collected".
- _Expandable:_ Rules of the codebook file (verbatim code comment); States of an observation; Layers

**3. Sources and how they are collected**
- Values come from official sources named in each indicator's coding rules, and from the platform's own published records.
- A written rule can propose a value from our own published data, for example from a law recorded in Law & Standards. It only proposes. A person confirms each proposal.
- A rule never proposes "no" and never proposes a missing-data state.
- _Shared:_ `collection`
- _Expandable:_ How items arrive (Target Registry)

**4. Fields and classifications**
- Each indicator has a concept, an operational definition, a unit, allowed values with definitions, coding rules, evidence requirements and its own limitations.
- The code seeds 41 indicators. Researchers may change an indicator; every change makes a new version. So the live definitions can differ from the seed.
- An observation has a period (the calendar year it describes) and an "as of" date (when the status was last confirmed in a source).
- _Expandable:_ Codebook; Seed versus live definitions

**5. Evidence for each record**
- Each observation shows its source. The database refuses a value without a source and without the evidence its coding rules require.
- "No evidence found" records what was searched and when.
- _Shared:_ `evidence`
- _Expandable:_ Constraint

**6. How records are checked and approved**
- An observation is public only when it is confirmed. It can be confirmed by a person, or by a recorded decision of the owner.
- The first collection (41 indicators and 79 observations) was published on 24 November 2026 by the owner's decision, after an independent check against the sources. 53 items were held back for a person. Those observations were not confirmed one by one by a person.
- Values proposed in monthly updates are confirmed one by one by a person, and the run waits for the owner's approval.
- An approved indicator is frozen: it can only change by a new version.
- _Shared:_ `verificationDimensions`
- _Expandable:_ Confirmation rule (database constraint); Initial collection

**7. How every figure and chart is calculated**
- Figures count public observations only: confirmed, and for an approved indicator.
- There is no total, score or index across indicators.
- _Shared:_ `glance`
- _Expandable:_ At a glance; Which indicators have observations (GET /v1/governance-implementation/coverage); Map; Values per jurisdiction

**8. Update cycle, last updated and staleness**
- Values are confirmed one by one as they are found. The public update label for this database is "irregular", not "monthly".
- A monthly step proposes values from the platform's published data; a person confirms them.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target

**9. Limits and coverage**
- No composite index exists, and none will be made without a methodology approved by the researchers.
- Each indicator states its own limitations in the codebook.
- The Law & Standards Database is not complete. A missing instrument leaves an observation "not collected".
- Few jurisdictions have observations so far.
- _Expandable:_ Source

**10. Versions, downloads and citation**
- Downloads: the codebook and the confirmed observations, each as CSV, Excel and JSON, and a package for R. Each row carries two licence columns.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; API

### Research Publications (`research-publications`, database)

**Title:** How the Research Publications database is made, and how every figure is calculated

**Lede:** Which publications are included, where they are found, how they are checked, and the exact rule behind every number and chart.

**1. What it is, and what it is not**
- The Research Publications database lists research on AI policy: papers, reports, book chapters and preprints, with their bibliographic data as published.
- One record is one publication.
- The AI Research and AI Safety observatories count these records by topic, institution and month. Every count there opens this database with the same filter.
- It is not a complete bibliography, not a citation index and not a ranking. Being included says nothing about a publication's quality or importance. No citation counts are shown.
- _Expandable:_ Existing text this block builds on; Catalogue status

**2. Scope and inclusion rule**
- A publication is admitted by a written relevance rule, version 2: it is in English, it names AI in its title or abstract, and it is about AI policy.
- "About AI policy" means a policy term in the title, or at least two different policy terms in the abstract of a paper whose title names AI.
- Words with technical meanings, such as risk, bias, policy, safety, transparent and explainable, do not count on their own.
- Papers in other languages are not admitted by rule. They wait for a person.
- _Expandable:_ Inclusion criteria (verbatim from the tracker registry; DRAFT wording in the code); Methodology rules served with the dataset (verbatim; DRAFT in the code); First keyword filter of the collector

**3. Sources and how they are collected**
- Publications are found in two free bibliographic sources: OpenAlex, by written topic queries, and the arXiv listings of four categories (cs.AI, cs.CL, cs.CY, cs.LG).
- The collection runs once a month by default. About 60 to 120 candidates a month are expected after the relevance rule.
- _Shared:_ `collection`
- _Expandable:_ Upkeep (tracker registry)

**4. Fields and classifications**
- A record holds the title, authors, venue, date, type, open-access status, DOI or arXiv identifier, affiliations and, where its licence allows, the abstract.
- Topics are assigned by written keyword rules or by a person. The field "topics basis" says which.
- Institutions are matched by their ROR identifier only. An affiliation without a ROR match is kept as text and is not counted as an institution.
- A preprint is marked as a preprint. A preprint is not peer-reviewed as such.
- _Expandable:_ Codebook; Classifications and dates (every field and value is defined in the codebook); Language field

**5. Evidence for each record**
- Each record points to the repository or publisher record it was read from.
- The main date is the publication date. OpenAlex sets 1 January when it knows only the year. So a 1 January date of a record that OpenAlex indexed and arXiv did not date is read as the year only.
- _Shared:_ `evidence`
- _Expandable:_ The date rule (verbatim code); Abstracts

**6. How records are checked and approved**
- A collector proposes candidates. A candidate is never public.
- The server checks that the publication is identified (a DOI, an arXiv identifier or a source record), that its topics are known, and that the abstract's licence allows it to be shown.
- The first release of this dataset is open in the Target Registry. But the first-release route needs a stored verification campaign for the dataset, and the files of the independent check of 1 Dec 2026 hold none for Research Publications. Without a campaign the first-release job refuses, and each item is approved by a person.
- Monthly updates are approved by a person, and the run waits for the owner's approval.
- _Shared:_ `programChecks`, `approval`, `firstRelease`, `verificationDimensions`
- _Expandable:_ Checklist items of this dataset; Why no first-release campaign exists

**7. How every figure and chart is calculated**
- The database page shows the at-a-glance figures and two charts. The observatories show further counts of the same records; those are described in the observatories' own methodology.
- _Shared:_ `glance`, `dbCharts`
- _Expandable:_ The charts of this page; Extra filters used by the observatories' links

**8. Update cycle, last updated and staleness**
- The database is collected once a month by default.
- A published record is marked as possibly outdated only after 3,650 days without a check: a publication's bibliographic data rarely change.
- _Shared:_ `updateCycle`
- _Expandable:_ Settings of this target

**9. Limits and coverage**
- Not a complete bibliography: it holds publications found through the registered free sources by written topic queries.
- The keyword rules are written in English; papers in other languages are not admitted by rule.
- Counts show what the written queries found. They are not counts of all research.
- A paper whose affiliations have no ROR identifier is not counted for any institution.
- _Expandable:_ Limits of the method itself

**10. Versions, downloads and citation**
- Downloads are open without an account. The observatory tracker data are also offered as JSON, CSV and a data package.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Citation line; API

### Frontier AI & Model Intelligence Observatory (`frontier-ai`, observatory)

**Title:** How the Frontier AI & Model Intelligence Observatory is made, and how every figure is calculated

**Lede:** What the observatory follows, the written rules of each tracker, how items are checked, and the exact rule behind every headline figure, chart and key question.

**1. What it is, and what it is not**
- Which models are released, by whom, with what they are stated to do — and the compute behind them.
- It has 4 trackers: Model tracker; Model disclosure; Compute & infrastructure; Developer profiles.
- An observatory watches what is changing in its field. It is not a database, and it never repeats database records: where a tracker shows records of a database, it shows counts and links only.
- Nothing here is ranked, scored or combined into an index. Orders are by date or by name.
- What a developer or an organisation states is shown as stated, with its source. aipolicy does not test models or verify such statements independently.
- _Expandable:_ What each tracker follows (verbatim from the registry; DRAFT wording in the code); Related databases; Existing text this block builds on

**2. Scope and inclusion rule**
- Each tracker has a written scope and written inclusion rules. They are quoted below, word for word, from the registry.
- A collector that finds an item which meets the rules creates a candidate only. A candidate is not public.
- _Expandable:_ Model tracker: scope and inclusion (verbatim); Model disclosure: scope and inclusion (verbatim); Compute & infrastructure: scope and inclusion (verbatim)

**3. Sources and how they are collected**
- Each tracker names the sources it is kept from. The list on the page is read live from the source registry and shows, for each source, whether it is collected every month, read by a person, or not collected.
- Collection runs in the monthly cycle by default.
- When a source fails, the page states the date of the last successful collection. Nothing is guessed in the meantime.
- _Shared:_ `collection`
- _Expandable:_ Sources and upkeep per tracker (verbatim from the registry); How a source is labelled on the page; Last successful collection

**4. Fields and classifications**
- Each tracker shows a fixed set of fields. A field that carries a note, such as "as stated by the developer", shows that note wherever the value appears.
- Classification fields take their values from closed lists in the codebooks. Topics follow the written keyword rules of the observatories' topic taxonomy, or a person's decision.
- _Expandable:_ Codebooks; Model tracker: fields; Model disclosure: fields; Compute & infrastructure: fields

**5. Evidence for each record**
- Every item carries its source. Where the source states something, the item holds the source's own words.
- A date is shown at the precision its source gives: a year, a month or a day. A day is never made up.
- Every item shows its evidence class.
- _Shared:_ `evidence`
- _Expandable:_ Model tracker: the item's date and what to read beside it; Model disclosure: the item's date and what to read beside it; Compute & infrastructure: the item's date and what to read beside it; Date rules shared by the trackers

**6. How records are checked and approved**
- Collectors only propose candidates. Nothing is published automatically.
- For the first release, items of a tracker could be released without a person only under the narrow "AI-checked" rule described below. Items that did not pass, or that no check covered, wait for a person.
- Every monthly update after the first release is approved by a person in the admin, and the run also waits for the owner's approval.
- _Shared:_ `programChecks`, `approval`, `firstRelease`, `verificationDimensions`
- _Expandable:_ First release per record type; What the public API serves; The written rules served with "Sources & method" (verbatim; DRAFT in the code)

**7. How every figure and chart is calculated**
- The page shows 5 headline tiles, 7 charts and 4 key questions. Each one is listed below with its exact rule.
- All of them count published items of the trackers. None is typed by hand.
- _Shared:_ `trackerFigures`
- _Expandable:_ Headline figures; Charts; Key questions; Tracker counts and filter counts

**8. Update cycle, last updated and staleness**
- The trackers are collected in the monthly cycle by default. Each tracker's record type is its own registered target, with its own "last updated" and stale flag.
- The observatory as a whole counts as stale when one of the record types registered for it is stale.
- "Latest activity" on the page is the newest item date that is not in the future.
- _Shared:_ `updateCycle`
- _Expandable:_ Targets behind this observatory; Point-in-time collections

**9. Limits and coverage**
- The trackers count what the registered sources published and what the written rules found. They do not count everything that happened.
- A new tracker has little history. Comparisons over time are made only once the earlier period holds enough items.
- The current month is always incomplete.
- Capabilities and benchmark results are shown as the developer states them, with the source; aipolicy does not test models.
- Never ranked: the order is by date, developer or name. Results measured under different settings are not comparable.
- Facts, each with its source and the developer's own words. No score, no ranking and no total: publishing an item says nothing about its quality.
- "Not found" means not found in the developer's published materials we checked, as of the date shown; the materials read are listed in each row's details.
- An announcement by the company itself: what it says it builds or buys, not independently verified.
- Developers in alphabetical order; never ranked by the number of models.
- _Expandable:_ Notes shown beside the trackers and charts (verbatim); Limits of the method itself

**10. Versions, downloads and citation**
- Every table tracker is offered as open data: JSON, CSV, and a data package that describes the columns, the licence, the method and the citation. No account is needed.
- The CSV holds the item id, title, date, date basis and evidence class, then the tracker's own fields.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Open-data addresses; Citation and licence; Taxonomy version

### AI Research Intelligence Observatory (`ai-research`, observatory)

**Title:** How the AI Research Intelligence Observatory is made, and how every figure is calculated

**Lede:** What the observatory follows, the written rules of each tracker, how items are checked, and the exact rule behind every headline figure, chart and key question.

**1. What it is, and what it is not**
- What AI research is being published, where, by whom and on which topics — and when the field meets.
- It has 2 trackers: Research Publications (database); Conference calendar.
- An observatory watches what is changing in its field. It is not a database, and it never repeats database records: where a tracker shows records of a database, it shows counts and links only.
- Nothing here is ranked, scored or combined into an index. Orders are by date or by name.
- What a developer or an organisation states is shown as stated, with its source. aipolicy does not test models or verify such statements independently.
- _Expandable:_ What each tracker follows (verbatim from the registry; DRAFT wording in the code); Related databases; Existing text this block builds on

**2. Scope and inclusion rule**
- Each tracker has a written scope and written inclusion rules. They are quoted below, word for word, from the registry.
- A collector that finds an item which meets the rules creates a candidate only. A candidate is not public.
- _Expandable:_ Research Publications (database): scope and inclusion (verbatim); Conference calendar: scope and inclusion (verbatim)

**3. Sources and how they are collected**
- Each tracker names the sources it is kept from. The list on the page is read live from the source registry and shows, for each source, whether it is collected every month, read by a person, or not collected.
- Collection runs in the monthly cycle by default.
- When a source fails, the page states the date of the last successful collection. Nothing is guessed in the meantime.
- _Shared:_ `collection`
- _Expandable:_ Sources and upkeep per tracker (verbatim from the registry); How a source is labelled on the page; Last successful collection

**4. Fields and classifications**
- Each tracker shows a fixed set of fields. A field that carries a note, such as "as stated by the developer", shows that note wherever the value appears.
- Classification fields take their values from closed lists in the codebooks. Topics follow the written keyword rules of the observatories' topic taxonomy, or a person's decision.
- _Expandable:_ Codebooks; Research Publications (database): fields; Conference calendar: fields

**5. Evidence for each record**
- Every item carries its source. Where the source states something, the item holds the source's own words.
- A date is shown at the precision its source gives: a year, a month or a day. A day is never made up.
- Every item shows its evidence class.
- _Shared:_ `evidence`
- _Expandable:_ Research Publications (database): the item's date and what to read beside it; Conference calendar: the item's date and what to read beside it; Date rules shared by the trackers

**6. How records are checked and approved**
- Collectors only propose candidates. Nothing is published automatically.
- For the first release, items of a tracker could be released without a person only under the narrow "AI-checked" rule described below. Items that did not pass, or that no check covered, wait for a person.
- Every monthly update after the first release is approved by a person in the admin, and the run also waits for the owner's approval.
- _Shared:_ `programChecks`, `approval`, `firstRelease`, `verificationDimensions`
- _Expandable:_ First release per record type; What the public API serves; The written rules served with "Sources & method" (verbatim; DRAFT in the code)

**7. How every figure and chart is calculated**
- The page shows 3 headline tiles, 5 charts and 4 key questions. Each one is listed below with its exact rule.
- All of them count published items of the trackers. None is typed by hand.
- _Shared:_ `trackerFigures`
- _Expandable:_ Headline figures; Charts; Key questions; Tracker counts and filter counts

**8. Update cycle, last updated and staleness**
- The trackers are collected in the monthly cycle by default. Each tracker's record type is its own registered target, with its own "last updated" and stale flag.
- The observatory as a whole counts as stale when one of the record types registered for it is stale.
- "Latest activity" on the page is the newest item date that is not in the future.
- _Shared:_ `updateCycle`
- _Expandable:_ Targets behind this observatory; Point-in-time collections

**9. Limits and coverage**
- The trackers count what the registered sources published and what the written rules found. They do not count everything that happened.
- A new tracker has little history. Comparisons over time are made only once the earlier period holds enough items.
- The current month is always incomplete.
- Inclusion follows written topic queries; it says nothing about a paper's quality or importance. No citation counts.
- A preprint is not peer-reviewed as such.
- Dates and place as the organiser's official page states them; dates can change. A small curated list, not every conference.
- _Expandable:_ Notes shown beside the trackers and charts (verbatim); Limits of the method itself

**10. Versions, downloads and citation**
- Every table tracker is offered as open data: JSON, CSV, and a data package that describes the columns, the licence, the method and the citation. No account is needed.
- The CSV holds the item id, title, date, date basis and evidence class, then the tracker's own fields.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Open-data addresses; Citation and licence; Taxonomy version

### AI Safety & Alignment Observatory (`ai-safety`, observatory)

**Title:** How the AI Safety & Alignment Observatory is made, and how every figure is calculated

**Lede:** What the observatory follows, the written rules of each tracker, how items are checked, and the exact rule behind every headline figure, chart and key question.

**1. What it is, and what it is not**
- Which safety commitments AI developers made and what public evidence shows of their delivery, how their safety frameworks change, and what safety research is published.
- It has 3 trackers: Commitments vs delivery; Safety frameworks; Safety research.
- An observatory watches what is changing in its field. It is not a database, and it never repeats database records: where a tracker shows records of a database, it shows counts and links only.
- Nothing here is ranked, scored or combined into an index. Orders are by date or by name.
- What a developer or an organisation states is shown as stated, with its source. aipolicy does not test models or verify such statements independently.
- _Expandable:_ What each tracker follows (verbatim from the registry; DRAFT wording in the code); Related databases; Existing text this block builds on

**2. Scope and inclusion rule**
- Each tracker has a written scope and written inclusion rules. They are quoted below, word for word, from the registry.
- A collector that finds an item which meets the rules creates a candidate only. A candidate is not public.
- _Expandable:_ Commitments vs delivery: scope and inclusion (verbatim); Safety frameworks: scope and inclusion (verbatim); Safety research: scope and inclusion (verbatim)

**3. Sources and how they are collected**
- Each tracker names the sources it is kept from. The list on the page is read live from the source registry and shows, for each source, whether it is collected every month, read by a person, or not collected.
- Collection runs in the monthly cycle by default.
- When a source fails, the page states the date of the last successful collection. Nothing is guessed in the meantime.
- _Shared:_ `collection`
- _Expandable:_ Sources and upkeep per tracker (verbatim from the registry); How a source is labelled on the page; Last successful collection

**4. Fields and classifications**
- Each tracker shows a fixed set of fields. A field that carries a note, such as "as stated by the developer", shows that note wherever the value appears.
- Classification fields take their values from closed lists in the codebooks. Topics follow the written keyword rules of the observatories' topic taxonomy, or a person's decision.
- _Expandable:_ Codebooks; Commitments vs delivery: fields; Safety frameworks: fields; Safety research: fields

**5. Evidence for each record**
- Every item carries its source. Where the source states something, the item holds the source's own words.
- A date is shown at the precision its source gives: a year, a month or a day. A day is never made up.
- Every item shows its evidence class.
- _Shared:_ `evidence`
- _Expandable:_ Commitments vs delivery: the item's date and what to read beside it; Safety frameworks: the item's date and what to read beside it; Safety research: the item's date and what to read beside it; Date rules shared by the trackers

**6. How records are checked and approved**
- Collectors only propose candidates. Nothing is published automatically.
- For the first release, items of a tracker could be released without a person only under the narrow "AI-checked" rule described below. Items that did not pass, or that no check covered, wait for a person.
- Every monthly update after the first release is approved by a person in the admin, and the run also waits for the owner's approval.
- _Shared:_ `programChecks`, `approval`, `firstRelease`, `verificationDimensions`
- _Expandable:_ First release per record type; What the public API serves; The written rules served with "Sources & method" (verbatim; DRAFT in the code)

**7. How every figure and chart is calculated**
- The page shows 4 headline tiles, 5 charts and 3 key questions. Each one is listed below with its exact rule.
- All of them count published items of the trackers. None is typed by hand.
- _Shared:_ `trackerFigures`
- _Expandable:_ Headline figures; Charts; Key questions; Tracker counts and filter counts

**8. Update cycle, last updated and staleness**
- The trackers are collected in the monthly cycle by default. Each tracker's record type is its own registered target, with its own "last updated" and stale flag.
- The observatory as a whole counts as stale when one of the record types registered for it is stale.
- "Latest activity" on the page is the newest item date that is not in the future.
- _Shared:_ `updateCycle`
- _Expandable:_ Targets behind this observatory; Point-in-time collections

**9. Limits and coverage**
- The trackers count what the registered sources published and what the written rules found. They do not count everything that happened.
- A new tracker has little history. Comparisons over time are made only once the earlier period holds enough items.
- The current month is always incomplete.
- Each promise is quoted from its instrument; the evidence of delivery is quoted from its own public source. Nothing here is a verdict on a developer, and nothing is ranked.
- For the Seoul commitments a written rule proposes the evidence from the Safety frameworks tracker (the version in force at the Paris summit, 10 February 2025); a person decides every status.
- Coverage, checked 1 December 2026: the developers that agreed to the Frontier AI Safety Commitments and those in METR's public list of frontier safety policies, each version whose document or the developer's own page states a date (Anthropic: every version on its policy page). "Latest" and "first" mean latest and first in the tracker.
- A framework is shown as its developer writes it. aipolicy does not assess whether it is adequate or followed, and never ranks frameworks.
- Risk domains are read from the document's own words by written keyword rules; a domain not coded is not necessarily absent from the document.
- A view of the Research Publications record type: the same papers appear in the AI Research observatory. Inclusion follows written keyword rules; it says nothing about a paper's quality.
- _Expandable:_ Notes shown beside the trackers and charts (verbatim); Limits of the method itself

**10. Versions, downloads and citation**
- Every table tracker is offered as open data: JSON, CSV, and a data package that describes the columns, the licence, the method and the citation. No account is needed.
- The CSV holds the item id, title, date, date basis and evidence class, then the tracker's own fields.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Open-data addresses; Citation and licence; Taxonomy version

### AI Geopolitics & Strategic Intelligence Observatory (`ai-geopolitics`, observatory)

**Title:** How the AI Geopolitics & Strategic Intelligence Observatory is made, and how every figure is calculated

**Lede:** What the observatory follows, the written rules of each tracker, how items are checked, and the exact rule behind every headline figure, chart and key question.

**1. What it is, and what it is not**
- How states compete and cooperate on AI: the thresholds their laws set and their export controls and chip policy.
- It has 2 trackers: Compute & capability thresholds in law; Export controls & chip policy.
- An observatory watches what is changing in its field. It is not a database, and it never repeats database records: where a tracker shows records of a database, it shows counts and links only.
- Nothing here is ranked, scored or combined into an index. Orders are by date or by name.
- What a developer or an organisation states is shown as stated, with its source. aipolicy does not test models or verify such statements independently.
- _Expandable:_ What each tracker follows (verbatim from the registry; DRAFT wording in the code); Related databases; Existing text this block builds on

**2. Scope and inclusion rule**
- Each tracker has a written scope and written inclusion rules. They are quoted below, word for word, from the registry.
- A collector that finds an item which meets the rules creates a candidate only. A candidate is not public.
- _Expandable:_ Compute & capability thresholds in law: scope and inclusion (verbatim); Export controls & chip policy: scope and inclusion (verbatim)

**3. Sources and how they are collected**
- Each tracker names the sources it is kept from. The list on the page is read live from the source registry and shows, for each source, whether it is collected every month, read by a person, or not collected.
- Collection runs in the monthly cycle by default.
- When a source fails, the page states the date of the last successful collection. Nothing is guessed in the meantime.
- _Shared:_ `collection`
- _Expandable:_ Sources and upkeep per tracker (verbatim from the registry); How a source is labelled on the page; Last successful collection

**4. Fields and classifications**
- Each tracker shows a fixed set of fields. A field that carries a note, such as "as stated by the developer", shows that note wherever the value appears.
- Classification fields take their values from closed lists in the codebooks. Topics follow the written keyword rules of the observatories' topic taxonomy, or a person's decision.
- _Expandable:_ Codebooks; Compute & capability thresholds in law: fields; Export controls & chip policy: fields

**5. Evidence for each record**
- Every item carries its source. Where the source states something, the item holds the source's own words.
- A date is shown at the precision its source gives: a year, a month or a day. A day is never made up.
- Every item shows its evidence class.
- _Shared:_ `evidence`
- _Expandable:_ Compute & capability thresholds in law: the item's date and what to read beside it; Export controls & chip policy: the item's date and what to read beside it; Date rules shared by the trackers

**6. How records are checked and approved**
- Both trackers of this observatory are views over the Law & Standards Database and the AI Law Provision Matrix. Nothing is stored or approved in the observatory itself.
- An export-control record is public once a person published the Law & Standards record. A threshold value is public once its value and its record are published; the Provision Matrix has its own first-release rule and methodology.
- Every monthly update is approved by a person in the admin.
- _Shared:_ `programChecks`, `approval`, `firstRelease`, `verificationDimensions`
- _Expandable:_ First release per record type; What the public API serves; The written rules served with "Sources & method" (verbatim; DRAFT in the code)

**7. How every figure and chart is calculated**
- The page shows 2 headline tiles, 5 charts and 3 key questions. Each one is listed below with its exact rule.
- All of them count published items of the trackers. None is typed by hand.
- _Shared:_ `trackerFigures`
- _Expandable:_ Headline figures; Charts; Key questions; Tracker counts and filter counts

**8. Update cycle, last updated and staleness**
- The trackers are collected in the monthly cycle by default. Each tracker's record type is its own registered target, with its own "last updated" and stale flag.
- The observatory as a whole counts as stale when one of the record types registered for it is stale.
- "Latest activity" on the page is the newest item date that is not in the future.
- _Shared:_ `updateCycle`
- _Expandable:_ Targets behind this observatory; Registry list and trackers differ; Point-in-time collections

**9. Limits and coverage**
- The trackers count what the registered sources published and what the written rules found. They do not count everything that happened.
- A new tracker has little history. Comparisons over time are made only once the earlier period holds enough items.
- The current month is always incomplete.
- A view of the Global AI Law & Standards Database: each threshold is a value of the AI Law Provision Matrix's threshold provision, attached to its instrument's record, and reviewed there.
- Values and articles as the instrument or its authority writes them; a revoked or rescinded threshold stays with the source that says so. Thresholds in different units are not comparable.
- A view of the Global AI Law & Standards Database. US rules come from the Federal Register's own data by a written rule; their words are the Federal Register's abstract. Japan's and China's official notices could not be read automatically (see Sources & method).
- A list of measures, not an assessment of their effect.
- _Expandable:_ Notes shown beside the trackers and charts (verbatim); Limits of the method itself

**10. Versions, downloads and citation**
- Every table tracker is offered as open data: JSON, CSV, and a data package that describes the columns, the licence, the method and the citation. No account is needed.
- The CSV holds the item id, title, date, date basis and evidence class, then the tracker's own fields.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Open-data addresses; Citation and licence; Taxonomy version

### AI Risk Intelligence Observatory (`ai-risk`, observatory)

**Title:** How the AI Risk Intelligence Observatory is made, and how every figure is calculated

**Lede:** What the observatory follows, the written rules of each tracker, how items are checked, and the exact rule behind every headline figure, chart and key question.

**1. What it is, and what it is not**
- Which AI risks are documented, which are potential and which are speculative — kept apart, each in an official source's own words.
- It has 3 trackers: Risk register; Security incidents & attacks; Official risk assessments.
- An observatory watches what is changing in its field. It is not a database, and it never repeats database records: where a tracker shows records of a database, it shows counts and links only.
- Nothing here is ranked, scored or combined into an index. Orders are by date or by name.
- What a developer or an organisation states is shown as stated, with its source. aipolicy does not test models or verify such statements independently.
- _Expandable:_ What each tracker follows (verbatim from the registry; DRAFT wording in the code); Related databases; Existing text this block builds on

**2. Scope and inclusion rule**
- Each tracker has a written scope and written inclusion rules. They are quoted below, word for word, from the registry.
- A collector that finds an item which meets the rules creates a candidate only. A candidate is not public.
- _Expandable:_ Risk register: scope and inclusion (verbatim); Security incidents & attacks: scope and inclusion (verbatim); Official risk assessments: scope and inclusion (verbatim)

**3. Sources and how they are collected**
- Each tracker names the sources it is kept from. The list on the page is read live from the source registry and shows, for each source, whether it is collected every month, read by a person, or not collected.
- Collection runs in the monthly cycle by default.
- When a source fails, the page states the date of the last successful collection. Nothing is guessed in the meantime.
- _Shared:_ `collection`
- _Expandable:_ Sources and upkeep per tracker (verbatim from the registry); How a source is labelled on the page; Last successful collection

**4. Fields and classifications**
- Each tracker shows a fixed set of fields. A field that carries a note, such as "as stated by the developer", shows that note wherever the value appears.
- Classification fields take their values from closed lists in the codebooks. Topics follow the written keyword rules of the observatories' topic taxonomy, or a person's decision.
- _Expandable:_ Codebooks; Risk register: fields; Security incidents & attacks: fields; Official risk assessments: fields

**5. Evidence for each record**
- Every item carries its source. Where the source states something, the item holds the source's own words.
- A date is shown at the precision its source gives: a year, a month or a day. A day is never made up.
- Every item shows its evidence class.
- _Shared:_ `evidence`
- _Expandable:_ Risk register: the item's date and what to read beside it; Security incidents & attacks: the item's date and what to read beside it; Official risk assessments: the item's date and what to read beside it; Date rules shared by the trackers

**6. How records are checked and approved**
- Collectors only propose candidates. Nothing is published automatically.
- For the first release, items of a tracker could be released without a person only under the narrow "AI-checked" rule described below. Items that did not pass, or that no check covered, wait for a person.
- Every monthly update after the first release is approved by a person in the admin, and the run also waits for the owner's approval.
- _Shared:_ `programChecks`, `approval`, `firstRelease`, `verificationDimensions`
- _Expandable:_ First release per record type; What the public API serves; The written rules served with "Sources & method" (verbatim; DRAFT in the code)

**7. How every figure and chart is calculated**
- The page shows 5 headline tiles, 5 charts and 3 key questions. Each one is listed below with its exact rule.
- All of them count published items of the trackers. None is typed by hand.
- _Shared:_ `trackerFigures`
- _Expandable:_ Headline figures; Charts; Key questions; Tracker counts and filter counts

**8. Update cycle, last updated and staleness**
- The trackers are collected in the monthly cycle by default. Each tracker's record type is its own registered target, with its own "last updated" and stale flag.
- The observatory as a whole counts as stale when one of the record types registered for it is stale.
- "Latest activity" on the page is the newest item date that is not in the future.
- _Shared:_ `updateCycle`
- _Expandable:_ Targets behind this observatory; Registry list and trackers differ; Point-in-time collections

**9. Limits and coverage**
- The trackers count what the registered sources published and what the written rules found. They do not count everything that happened.
- A new tracker has little history. Comparisons over time are made only once the earlier period holds enough items.
- The current month is always incomplete.
- Documented events: the source says the harm or misuse has occurred. Potential risk: it can or could occur, without real-world occurrence reported. Speculative scenario: a hypothesised scenario, or experts disagree whether it is possible. A speculative scenario is never shown as a fact.
- A category's level on the cards is the strongest level among its approved statements (documented events, then potential risk, then speculative scenario) — a written rule over what is shown, never a score.
- What the source reports, with its words. "Reported as having happened" means the source says so (e.g. it disrupted the operation); aipolicy does not verify it independently.
- Counts are counts of public reports, not of attacks. Harms to identified people are cases of the AI Incident Map and are not repeated here.
- Official documents only. aipolicy lists what they cover; it does not grade assessments or their conclusions.
- _Expandable:_ Notes shown beside the trackers and charts (verbatim); Limits of the method itself

**10. Versions, downloads and citation**
- Every table tracker is offered as open data: JSON, CSV, and a data package that describes the columns, the licence, the method and the citation. No account is needed.
- The CSV holds the item id, title, date, date basis and evidence class, then the tracker's own fields.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Open-data addresses; Citation and licence; Taxonomy version

### AI Socioeconomic Impact Observatory (`ai-socioeconomic`, observatory)

**Title:** How the AI Socioeconomic Impact Observatory is made, and how every figure is calculated

**Lede:** What the observatory follows, the written rules of each tracker, how items are checked, and the exact rule behind every headline figure, chart and key question.

**1. What it is, and what it is not**
- What the evidence says about AI and work, learning and public services, how fast AI is adopted, and what people think of it.
- It has 3 trackers: Evidence tracker; Official indicators; Public opinion.
- An observatory watches what is changing in its field. It is not a database, and it never repeats database records: where a tracker shows records of a database, it shows counts and links only.
- Nothing here is ranked, scored or combined into an index. Orders are by date or by name.
- What a developer or an organisation states is shown as stated, with its source. aipolicy does not test models or verify such statements independently.
- _Expandable:_ What each tracker follows (verbatim from the registry; DRAFT wording in the code); Related databases; Existing text this block builds on

**2. Scope and inclusion rule**
- Each tracker has a written scope and written inclusion rules. They are quoted below, word for word, from the registry.
- A collector that finds an item which meets the rules creates a candidate only. A candidate is not public.
- _Expandable:_ Evidence tracker: scope and inclusion (verbatim); Official indicators: scope and inclusion (verbatim); Public opinion: scope and inclusion (verbatim)

**3. Sources and how they are collected**
- Each tracker names the sources it is kept from. The list on the page is read live from the source registry and shows, for each source, whether it is collected every month, read by a person, or not collected.
- Collection runs in the monthly cycle by default.
- When a source fails, the page states the date of the last successful collection. Nothing is guessed in the meantime.
- _Shared:_ `collection`
- _Expandable:_ Sources and upkeep per tracker (verbatim from the registry); How a source is labelled on the page; Last successful collection

**4. Fields and classifications**
- Each tracker shows a fixed set of fields. A field that carries a note, such as "as stated by the developer", shows that note wherever the value appears.
- Classification fields take their values from closed lists in the codebooks. Topics follow the written keyword rules of the observatories' topic taxonomy, or a person's decision.
- _Expandable:_ Codebooks; Evidence tracker: fields; Official indicators: fields; Public opinion: fields

**5. Evidence for each record**
- Every item carries its source. Where the source states something, the item holds the source's own words.
- A date is shown at the precision its source gives: a year, a month or a day. A day is never made up.
- Every item shows its evidence class.
- _Shared:_ `evidence`
- _Expandable:_ Evidence tracker: the item's date and what to read beside it; Official indicators: the item's date and what to read beside it; Public opinion: the item's date and what to read beside it; Date rules shared by the trackers

**6. How records are checked and approved**
- Collectors only propose candidates. Nothing is published automatically.
- For the first release, items of a tracker could be released without a person only under the narrow "AI-checked" rule described below. Items that did not pass, or that no check covered, wait for a person.
- Every monthly update after the first release is approved by a person in the admin, and the run also waits for the owner's approval.
- _Shared:_ `programChecks`, `approval`, `firstRelease`, `verificationDimensions`
- _Expandable:_ First release per record type; What the public API serves; The written rules served with "Sources & method" (verbatim; DRAFT in the code)

**7. How every figure and chart is calculated**
- The page shows 4 headline tiles, 4 charts and 3 key questions. Each one is listed below with its exact rule.
- All of them count published items of the trackers. None is typed by hand.
- _Shared:_ `trackerFigures`
- _Expandable:_ Headline figures; Charts; Key questions; Tracker counts and filter counts

**8. Update cycle, last updated and staleness**
- The trackers are collected in the monthly cycle by default. Each tracker's record type is its own registered target, with its own "last updated" and stale flag.
- The observatory as a whole counts as stale when one of the record types registered for it is stale.
- "Latest activity" on the page is the newest item date that is not in the future.
- _Shared:_ `updateCycle`
- _Expandable:_ Targets behind this observatory; Registry list and trackers differ; Point-in-time collections

**9. Limits and coverage**
- The trackers count what the registered sources published and what the written rules found. They do not count everything that happened.
- A new tracker has little history. Comparisons over time are made only once the earlier period holds enough items.
- The current month is always incomplete.
- A finding is the abstract's own words only where its licence allows reuse; otherwise we describe what the study measures, never its result. Studies are never scored, combined or ranked.
- A preprint or working paper is not peer-reviewed as such.
- Values, units, flags and labels are Eurostat's own, unchanged; nothing is estimated, filled or combined, and countries are in alphabetical order, never ranked.
- Eurostat data, CC BY 4.0. Definitions and breaks in series: the producer's metadata through the table link.
- Results exactly as the survey organisation published them. Countries are compared only within the same question of the same survey; results of different surveys are never set against each other.
- _Expandable:_ Notes shown beside the trackers and charts (verbatim); Limits of the method itself

**10. Versions, downloads and citation**
- Every table tracker is offered as open data: JSON, CSV, and a data package that describes the columns, the licence, the method and the citation. No account is needed.
- The CSV holds the item id, title, date, date basis and evidence class, then the tracker's own fields.
- _Shared:_ `downloads`, `citation`
- _Expandable:_ Open-data addresses; Citation and licence; Taxonomy version

### Compare jurisdictions (`compare`, tool)

**Title:** How Compare jurisdictions works, and how every number is calculated

**Lede:** What the tool reads, which jurisdiction a record counts for, and the written rule of every row.

**1. What it is, and what it is not**
- Compare jurisdictions puts one to four jurisdictions side by side. For each, it shows how many published records each database holds on a list of topics, with links to those records.
- It is not a ranking and not a judgement of which jurisdiction governs AI better. Columns are in the order you chose.
- It uses no AI. Every number is computed by written rules from published records.
- Nothing is a score or a ranking.
- _Expandable:_ Existing text this block builds on; On/off switch

**2. Scope and inclusion rule**
- Every number in a cell is the number the database's own list shows for the same filter. Each row is defined by that filter and links to the filtered list.
- This equality is checked automatically against every database list.
- _Expandable:_ Which jurisdiction a record belongs to

**3. Sources and how they are collected**
- The tool reads published records only. Drafts, candidates and hidden entries are never counted. The Bias Registry's confidential reports are never read.
- "Published" includes records published in bulk by a recorded owner decision and items of a first release approved after an independent AI check. Not every published record was reviewed one by one by a person; each record's evidence class says which.
- Nothing is collected for this tool. It reads the databases and the observatories' published developments.
- _Expandable:_ Inputs

**4. Fields and classifications**
- Rows are grouped by topic: laws, strategies and policies; institutions; enforcement and cases; public-sector algorithms; assessments, evaluations and standards; governance indicators; and items from the observatories.
- The classifications used (for example "in force" or "decision or settlement") are the databases' own. Their definitions are in each database's codebook.
- _Expandable:_ Codebooks

**5. Evidence for each record**
- Each cell gives the count, a link to the database's list with the same filter, and up to five of the records behind it, newest first. Each record links to its page and its source.
- A cell with no record reads: "No published record (absence of records is not absence of activity)".
- _Expandable:_ Reproducibility

**6. How records are checked and approved**
- The tool adds no check of its own to the records. It relies on each database's publication rule.
- What is checked here is the arithmetic: each count must equal the database's own list for the same filter.
- The method of the tool is DRAFT and is approved by the owner part by part.
- _Shared:_ `verificationDimensions`
- _Expandable:_ Approval of the method

**7. How every figure and chart is calculated**
- Each row has one written rule. The rules are listed below, word for word from the generated method.
- Counts are whole numbers. Nothing is rounded, weighted or added across rows.
- _Expandable:_ The rows and their rules (comparison@4; every row is version 1); "By a person" in two of these rules; EU instruments; Subnational law; Download

**8. Update cycle, last updated and staleness**
- The analysis outputs are refreshed in the monthly cycle. A refresh recomputes only what changed.
- The reference month of a refresh is the current month (UTC).
- _Shared:_ `updateCycle`
- _Expandable:_ Refresh

**9. Limits and coverage**
- These are counts of records aipolicy holds. They are not measures of how often something happens.
- A change can be a change in coverage, not in reality. Collection of the databases started in 2025–2026 and reaches back unevenly.
- Absence of records is not absence of activity.
- A jurisdiction with more records has more published and collected records. It does not necessarily do more.
- Record counts of different rows are not comparable with each other.
- _Expandable:_ Source

**10. Versions, downloads and citation**
- The rules of this tool carry a version: comparison@4. A change of a rule is a new version.
- The full technical method is published by the API and is generated from the code, so it cannot drift from what the tool does.
- It is DRAFT and awaits the owner's approval part by part.
- _Shared:_ `citation`
- _Expandable:_ Where the technical method lives; Citing a figure

### Trends (`trends`, tool)

**Title:** How Trends works, and how every bar is calculated

**Lede:** Which records each series counts, which year is used, and how the current year and undated records are handled.

**1. What it is, and what it is not**
- Trends shows records per year, one line or set of bars per kind of record, for all jurisdictions, for up to four jurisdictions, or for a group of countries.
- It is not a measure of how often things happen. A change in coverage is not a change in prevalence.
- It uses no AI. Every number is computed by written rules from published records.
- Nothing is a score or a ranking.
- _Expandable:_ Existing text this block builds on; On/off switch

**2. Scope and inclusion rule**
- Each series counts one kind of published record by year.
- The year is the one the database itself uses for its year filter. So each bar equals the database's own list for that year.
- _Expandable:_ Which jurisdiction a record belongs to

**3. Sources and how they are collected**
- The tool reads published records only. Drafts, candidates and hidden entries are never counted. The Bias Registry's confidential reports are never read.
- "Published" includes records published in bulk by a recorded owner decision and items of a first release approved after an independent AI check. Not every published record was reviewed one by one by a person; each record's evidence class says which.
- Nothing is collected for this tool.
- _Expandable:_ Inputs

**4. Fields and classifications**
- There are ten series. Accountability & Remedy has no series, because that database shows no date of its own.
- _Expandable:_ Codebooks

**5. Evidence for each record**
- Every bar links to the database list for that year, where one exists, so the records behind the number can be read.
- _Expandable:_ Reproducibility

**6. How records are checked and approved**
- The tool adds no check of its own to the records. It relies on each database's publication rule.
- The method of the tool is DRAFT and is approved by the owner part by part.
- _Shared:_ `verificationDimensions`

**7. How every figure and chart is calculated**
- A record that names several of the selected jurisdictions counts once.
- The current year is marked as partial, because it is not over.
- Records without a year are counted apart and shown beside the chart. Records dated after the reference year are also counted apart.
- Only years that hold at least one record are points of a series.
- _Expandable:_ The series (trends@3); Exact selection rule; Reference year

**8. Update cycle, last updated and staleness**
- The analysis outputs are refreshed in the monthly cycle. A refresh recomputes only what changed.
- The reference month of a refresh is the current month (UTC).
- _Shared:_ `updateCycle`
- _Expandable:_ Refresh

**9. Limits and coverage**
- A change in coverage is not a change in prevalence: these are records aipolicy has published so far, by the year of the event.
- Collection of the databases started in 2025–2026 and reaches back unevenly; the current year is incomplete.
- A rising line usually means that more has been collected, not that more has happened.
- _Expandable:_ Source

**10. Versions, downloads and citation**
- The rules of this tool carry a version: trends@3. A change of a rule is a new version.
- The full technical method is published by the API and is generated from the code, so it cannot drift from what the tool does.
- It is DRAFT and awaits the owner's approval part by part.
- _Shared:_ `citation`
- _Expandable:_ Where the technical method lives; Citing a figure

### Timeline (`timeline`, tool)

**Title:** How the Timeline works, and how every event is placed

**Lede:** Which events are shown, which date each one uses, and what happens to records without a date.

**1. What it is, and what it is not**
- The Timeline lists dated events from every database and from the observatories, newest first. Each event links to its record and its source.
- It is not a complete history. It shows the events of records aipolicy has published so far.
- It uses no AI. Every number is computed by written rules from published records.
- Nothing is a score or a ranking.
- _Expandable:_ Existing text this block builds on; On/off switch

**2. Scope and inclusion rule**
- An event is placed only when its record states a usable date. Each kind of event has one written rule that says which date is used.
- The same record, event and date appear once.
- _Expandable:_ Which jurisdiction a record belongs to; Filters

**3. Sources and how they are collected**
- The tool reads published records only. Drafts, candidates and hidden entries are never counted. The Bias Registry's confidential reports are never read.
- "Published" includes records published in bulk by a recorded owner decision and items of a first release approved after an independent AI check. Not every published record was reviewed one by one by a person; each record's evidence class says which.
- Nothing is collected for this tool.
- _Expandable:_ Inputs

**4. Fields and classifications**
- There are fourteen kinds of event. The kinds follow the databases' own date fields and statuses.
- _Expandable:_ Codebooks

**5. Evidence for each record**
- Each event shows its date at the precision the record gives, the record's title, its jurisdictions, a link to the record page and the source address.
- A date known only to the year is shown as the year. It is placed after the dated events of that year.
- _Expandable:_ Reproducibility

**6. How records are checked and approved**
- The tool adds no check of its own to the records. It relies on each database's publication rule.
- The method of the tool is DRAFT and is approved by the owner part by part.
- _Shared:_ `verificationDimensions`

**7. How every figure and chart is calculated**
- Records without a usable date are not placed on the timeline. They are counted by kind, and that count is shown under the timeline.
- When a law is adopted and enters into force on the same day, it is one event, not two.
- The small bar chart above the list counts the placed events per year.
- _Expandable:_ The event rules (timelines@2); Date precision

**8. Update cycle, last updated and staleness**
- The analysis outputs are refreshed in the monthly cycle. A refresh recomputes only what changed.
- The reference month of a refresh is the current month (UTC).
- _Shared:_ `updateCycle`
- _Expandable:_ Refresh

**9. Limits and coverage**
- These are counts of records aipolicy holds. They are not measures of how often something happens.
- A change can be a change in coverage, not in reality. Collection of the databases started in 2025–2026 and reaches back unevenly.
- Absence of records is not absence of activity.
- Recent months are often under-recorded, because sources publish late.
- An enforcement event keeps its record's procedural status: a decision under appeal is not final.
- _Expandable:_ Source

**10. Versions, downloads and citation**
- The rules of this tool carry a version: timelines@2. A change of a rule is a new version.
- The full technical method is published by the API and is generated from the code, so it cannot drift from what the tool does.
- It is DRAFT and awaits the owner's approval part by part.
- _Shared:_ `citation`
- _Expandable:_ Where the technical method lives; Citing a figure

### Signals (`signals`, tool)

**Title:** How Signals work, and the written rule behind each one

**Lede:** The seven rules, the dates and thresholds they use, and what a signal does and does not say.

**1. What it is, and what it is not**
- A signal marks a significant development that a published record states, for example a binding law that entered into force.
- A signal is made by a written rule. It always names the record that triggered it, the rule and its version, the date of the event and the record's source.
- A signal is not a judgement. It says that a record of this kind exists. It does not say that the development is good, bad or more important than others.
- It is not a prediction, and it uses no AI and no score.
- _Expandable:_ Existing text this block builds on; On/off switch

**2. Scope and inclusion rule**
- There are seven rules. A record gives a signal when it meets one of them and has a usable date.
- Records without a usable date give no signal.
- _Expandable:_ The rules (signals@2; every rule is version 1)

**3. Sources and how they are collected**
- The tool reads published records only. Drafts, candidates and hidden entries are never counted. The Bias Registry's confidential reports are never read.
- "Published" includes records published in bulk by a recorded owner decision and items of a first release approved after an independent AI check. Not every published record was reviewed one by one by a person; each record's evidence class says which.
- Nothing is collected for this tool.
- _Expandable:_ Inputs

**4. Fields and classifications**
- Each signal has an area: regulation, enforcement, incidents, technology, safety or observatories.
- A signal is marked "recent" when its event falls in the last 12 complete months.
- _Expandable:_ Codebooks

**5. Evidence for each record**
- Each signal shows the record, the rule and its version, the event date with its precision, and the source address of the record.
- An enforcement signal keeps the record's procedural status: a decision under appeal is not final.
- _Expandable:_ Reproducibility

**6. How records are checked and approved**
- The tool adds no check of its own to the records. It relies on each database's publication rule.
- The rules and the thresholds are DRAFT and are approved by the owner part by part.
- _Shared:_ `verificationDimensions`

**7. How every figure and chart is calculated**
- A signal is listed when its event date is before the reference month.
- A date known only to the year is kept, with its precision.
- A sanction counts as "major" when it is at or above a fixed amount in its own currency. Currencies are never converted. A sanction in a currency without a threshold is listed as "not assessed".
- _Expandable:_ Period; Major enforcement thresholds (setting enforcement_thresholds; defaults); Counts on the page

**8. Update cycle, last updated and staleness**
- The analysis outputs are refreshed in the monthly cycle. A refresh recomputes only what changed.
- The reference month of a refresh is the current month (UTC).
- _Shared:_ `updateCycle`
- _Expandable:_ Refresh

**9. Limits and coverage**
- These are counts of records aipolicy holds. They are not measures of how often something happens.
- A change can be a change in coverage, not in reality. Collection of the databases started in 2025–2026 and reaches back unevenly.
- Absence of records is not absence of activity.
- The thresholds for "major" are settings chosen by aipolicy. They are not legal categories.
- The rule for new AI models finds nothing while the AI Models dataset is not publicly listed.
- _Expandable:_ Source

**10. Versions, downloads and citation**
- The rules of this tool carry a version: signals@2. A change of a rule is a new version.
- The full technical method is published by the API and is generated from the code, so it cannot drift from what the tool does.
- It is DRAFT and awaits the owner's approval part by part.
- _Shared:_ `citation`
- _Expandable:_ Where the technical method lives; Citing a figure

### AI Policy News: the daily top five (`news-top5`, tool)

**Title:** How the daily top five AI stories are chosen

**Lede:** The written rule that picks up to five stories a day, without AI, and who approves the list.

**1. What it is, and what it is not**
- Each day, AI Policy News lists up to five AI stories, chosen by a written rule. Five is a ceiling: on a day when fewer stories qualify, fewer are shown.
- Each story shows the publisher's own headline, the publisher's own short description where its feed gives one, the source, the date, the link to the original, and the other sources that reported it.
- aipolicy writes none of these texts, and no AI writes or chooses them.
- It is not a ranking of importance in any deeper sense. The points only decide which stories of the day are listed, and in what order.
- _Expandable:_ Existing text this block builds on; What is not operating

**2. Scope and inclusion rule**
- A candidate is a story that is still open in the newsroom, passed the existing rule filters and the pre-score, and has at least one report in the last 36 hours.
- aipolicy's own database entries are never candidates.
- Stories about AI policy or governance fill the five places first. A general AI story is used only when fewer than five policy stories qualify, and it is marked as a filler for the editors.
- A story needs at least 12 points to be listed.
- _Expandable:_ The AI-policy gate (rule version top5-v2, 1 Dec 2026); Set aside, with the reason counted

**3. Sources and how they are collected**
- A crawler reads the registered news sources through the day and groups reports of the same event. It follows each site's robots.txt.
- The selection is made once a day, in the daily window.
- _Shared:_ `collection`
- _Expandable:_ Frequency (Target Registry); A measured run (1 Dec 2026, on a scratch copy of the database)

**4. Fields and classifications**
- A story has sources, each with a tier from the source register. A story can carry a governance signal, policy topics and other subject signals. These come from written word lists, not from AI.
- _Expandable:_ Where the lists are

**5. Evidence for each record**
- Each listed story links to the original report and to the other sources that reported the same event ("Also reported by N sources").
- The description shown is the publisher's own, and only when its feed gives one.
- _Expandable:_ Same event, without AI; Measured merge quality (1 Dec 2026)

**6. How records are checked and approved**
- Nothing is public until an editor approves the day. The editor can approve the five together or reject single items with a reason.
- Automatic publication exists in the code but is switched off. Only a Super Administrator can switch it on.
- The public API never serves a day that was not approved.
- _Expandable:_ Approval

**7. How every figure and chart is calculated**
- Each story gets points from the table below. Policy stories come first. Within each group the order is: points, then number of independent sources, then the newest report, then the story id.
- At most five are listed.
- "Also reported by N sources" counts the other sources in the merged story.
- _Expandable:_ Points (rule version top5-v2); Rule versions

**8. Update cycle, last updated and staleness**
- A selection is made every day. It becomes public when an editor approves it.
- The target counts as stale when the expected daily run is overdue by more than 3 days.
- _Shared:_ `updateCycle`

**9. Limits and coverage**
- The rule reads headlines and feed descriptions, not full articles.
- The word lists cover a fixed set of languages.
- Two stories about the same event in different words can be listed apart.
- A filler story about general AI can appear on a day with fewer than five policy stories.
- The points are a way to choose and order a short list. They are not a measure of importance.
- _Expandable:_ Source

**10. Versions, downloads and citation**
- Each day's list records the version of the rule it was built with. The current version is top5-v2 (1 Dec 2026).
- Headlines and descriptions belong to their publishers. They are shown with a link and are not relicensed.
- There is no data download for the news selection.
- _Expandable:_ API

### Search (`search`, tool)

**Title:** How search works

**Lede:** What is searched, what never is, how results are matched and ordered, and how the index is kept current.

**1. What it is, and what it is not**
- Search looks through one index of the platform's public content: database records, institutions, country profiles and more.
- It matches words and the beginnings of words. It is not a question-answering tool and it uses no AI.
- It never searches confidential content. Reports sent to the Bias Registry are never in the index.
- _Expandable:_ Existing text this block builds on

**2. Scope and inclusion rule**
- A document is in the index only if it is public under its own database's rule. An unpublished, hidden, withdrawn, rejected, merged or deleted record is not in the index.
- Internal notes are never indexed.
- _Expandable:_ Types and their public filter; Never in the index

**3. Sources and how they are collected**
- Search collects nothing from outside. Its only sources are the platform's own public records.
- _Expandable:_ The registry of search sources

**4. Fields and classifications**
- Each result shows its type, its database, the countries it concerns, its date and, for records, its evidence class.
- You can filter by type, database, country, region, evidence class and date.
- _Expandable:_ What text is indexed; Evidence class

**5. Evidence for each record**
- Each result links to the record's own page, where its sources and quotations are shown.
- The highlighted passage is cut around the first matching word of the summary or, failing that, of the body.
- _Expandable:_ Related records

**6. How records are checked and approved**
- Search adds no check to the records. It shows what each database has published.
- An automated test checks, with a unique word for each case, that confidential and unpublished content cannot be found.
- _Expandable:_ Tests

**7. How every figure and chart is calculated**
- Results are ordered by how well the words match, not by type or source.
- First come documents whose name equals your query. Then documents that contain every word whole. Then documents that match word beginnings. Ties are broken by text rank (titles weigh most), then by date or name.
- Near spellings are tried only when nothing else matches, and the page says so.
- The count beside each filter value is the number of results it would give, counted with every other filter applied but not its own.
- _Expandable:_ Matching; Ranking (verbatim); Date filter; Facets

**8. Update cycle, last updated and staleness**
- The index follows the data. When a record is published, unpublished, hidden, edited or deleted, its entry in the index is refreshed at once.
- A full check runs every day and repairs any difference between the index and the public records.
- _Expandable:_ Refresh

**9. Limits and coverage**
- Search finds words. It does not understand meaning, and it does not translate your query.
- A record in a language you did not type is found only through its names and aliases.
- Records of datasets that are not yet publicly listed cannot be found.
- The website's search page shows eight groups of results; other types are available through the API only.
- _Expandable:_ Source

**10. Versions, downloads and citation**
- Search has no data download of its own. Download the data from each database.
- The API is public.
- _Expandable:_ API

## E. Section headings (the same on every page)

- 1. What it is, and what it is not
- 2. Scope and inclusion rule
- 3. Sources and how they are collected
- 4. Fields and classifications
- 5. Evidence for each record
- 6. How records are checked and approved
- 7. How every figure and chart is calculated
- 8. Update cycle, last updated and staleness
- 9. Limits and coverage
- 10. Versions, downloads and citation

## F. Notes for the reviewer

- Dates of facts are given as the sources give them (24 November 2026: initial collections; 1 December 2026: independent check and first-release rule).
- The words "verified" and "reviewed by a person" are used only where the code records an individual review by a person.
- "Not stated", "not recorded" and "not collected" are never worded as "no".

## 1 Dec 2026 — rewording after the design pass, part 3 (DRAFT; lead decisions)

Reworded so that the observatory pages show the method text in full (the page filters no sentence) and the public-build check passes, and so that the matrix methodology matches the page.

| File / key | Old | New (DRAFT) |
|---|---|---|
| `methodology/_shared.json` → `blocks.citation.plain[2]` | No DOI is given yet. Monthly versioned releases with DOIs are planned and are not yet published. | No DOI is given yet. |
| `methodology/{frontier-ai,ai-safety,ai-risk,ai-geopolitics,ai-socioeconomic,ai-research}.json` → section 6, "What the public API serves" | The owner's review preview also counts candidates and items in review; it is never served publicly. | An admin-only preview also counts candidates and items in review; it is never served publicly. |
| same six files → section 9, "Limits of the method itself", item 3 | …every catalogue status of their record type except "planned" and "retired"… | …except "not yet started" (not shown publicly) and "retired"… |
| `law-provisions-method.json` → section 8, `plain[3]` | In Compare, a row "differs" when the laws you chose do not all have the same value for that question. | In Compare, a row "differs" when every law you chose has a published answer for that question and the values are not all the same. |
| `law-provisions-method.json` → section 8, `compare.list[1]` | A question "differs" when these values are not all the same. | A question "differs" when every chosen law has a published answer and these values are not all the same. |
| `law-provisions-method.json` → section 8, `compare.list[3]` | Where a law has no approved answer for a question, the page treats that as its own value, "Not published". It differs from any real value, and two laws that both lack the answer are the same on that question. A difference can therefore come from an answer that is still held, and not from the laws themselves. | Where a chosen law has no approved answer for a question, the page shows "No published answer" and does not compare that question: it is not counted as a difference. The page says how many questions were not compared. So a difference never comes from an answer that is still held. |
| `law-provisions-method.json` → section 10, `downloads.paragraphs[0]` | CSV columns: law, law_title, … | CSV columns: law, scope_type, law_title, … |
| `arms/observatories.json` → `status.schedule` (shown under the observatory title block) | Collected once a month; every item checked against its source before it is published | Collected every month; first items checked by an independent AI check against their sources; monthly changes approved by a person |

## 1 Dec 2026 — rewording after the design pass, part 4 (DRAFT; lead decision)

The tool methodology blocks are now shown on `/research/compare/`, `/research/trends/`, `/research/timeline/` and
`/research/signals/` (design pass, part 4). The public-build check does not allow the word "DRAFT" in visible text. The
approval status of wording is an editorial matter tracked in these wording packs, not public text, so the sentences that
stated it were reworded in the content files (nothing is dropped in the renderer). The `_status` of each file still says
DRAFT. If the owner prefers no sentence at all, the new sentence can be removed.

| File (`site/src/content/methodology/`) | Section | Old | New (DRAFT) |
|---|---|---|---|
| `compare.json` | 6. How records are checked and approved | The method of the tool is DRAFT and is approved by the owner part by part. | Every change to this method is dated in the changelog. |
| `compare.json` | 10. Versions, downloads and citation | It is DRAFT and awaits the owner's approval part by part. | Every change to it is dated in the changelog. |
| `signals.json` | 6. How records are checked and approved | The rules and the thresholds are DRAFT and are approved by the owner part by part. | Every change to a rule or a threshold is dated in the changelog. |
| `signals.json` | 10. Versions, downloads and citation | It is DRAFT and awaits the owner's approval part by part. | Every change to it is dated in the changelog. |
| `timeline.json` | 6. How records are checked and approved | The method of the tool is DRAFT and is approved by the owner part by part. | Every change to this method is dated in the changelog. |
| `timeline.json` | 10. Versions, downloads and citation | It is DRAFT and awaits the owner's approval part by part. | Every change to it is dated in the changelog. |
| `trends.json` | 6. How records are checked and approved | The method of the tool is DRAFT and is approved by the owner part by part. | Every change to this method is dated in the changelog. |
| `trends.json` | 10. Versions, downloads and citation | It is DRAFT and awaits the owner's approval part by part. | Every change to it is dated in the changelog. |
