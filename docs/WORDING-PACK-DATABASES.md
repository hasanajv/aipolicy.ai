# Wording pack — database pages (visual summaries, charts, explorer, record frame)

**Status: DRAFT, awaiting the owner’s approval** (Dec 2026). Every string below is in `site/src/content/dbviz.json` (marked
`_status: DRAFT`). Per CLAUDE.md (“never change site copy without asking me first”) nothing approved was rewritten; the
list is old → new. Content rules checked: sample data stays labelled (no sample data is used on these pages — every figure is
live); pending matters are shown as allegations, not findings; “jurisdictions”, never “countries tracked”; absence of records is
not absence of activity; a change in coverage is not a change in prevalence.

## A. Changed wording (old → new)

| Where | Old | New |
|---|---|---|
| Observatory record pages (Enforcement, Evaluations, Impact Assessments, Standards, Accountability) | (no heading above the record’s own fields) | “Key facts” (`record.keyFacts`) |
| Observatory explorers | Filters were drop-down lists “All” | Check-box facets with counts; the filter names are the approved `explorer.filters.*` labels |
| Observatory explorers | Pagination “← 1 / 3 →” | “Page {p} of {n}” with previous/next buttons and “Per page” (`explorer.page`, `explorer.perPage`) |
| Explorer section heading | (none: the search label stood alone) | The approved search label (e.g. “Search the tracker”) used as the heading of the list |

Nothing else changed: page titles, ledes, standing notes, the “not a finding of wrongdoing” notes, column names, the counts
(“{n} published actions” etc.), the sources heading and the correction text are the approved strings, reused as they were.

## B. Evidence-class labels (Knowledge Engine)

The evidence classes come from `/v1/records/meta`, which marks its labels `wording: draft` (“the website shows none of them
before the owner approves”). The database pages now show the class mix and each record’s class. **Owner decision needed:
approve these labels, or the pages hide the evidence bar until approved** (one switch: remove the evidence block in
`dbviz/Summary.jsx` / the evidence card in `dbviz/RecordFrame.jsx`).

## C. New wording (old: none → new)

| Key | New text |
|---|---|
| `summary.label` | This database at a glance |
| `summary.records` | Published records |
| `summary.jurisdictions` | Jurisdictions with published records |
| `summary.jurisdictionsNote` | of {n} jurisdictions in scope |
| `summary.span` | Dates of the records |
| `summary.spanUndated` | {n} without a public date |
| `summary.spanNone` | No public date |
| `summary.spanNoneNote` | This database records no date of its own for its entries |
| `summary.asOf` | Data as of |
| `summary.next` | Next monthly update: {date} |
| `summary.evidence` | Evidence class of the published records |
| `summary.evidenceNote` | Counted by the Knowledge Engine from each record's source and review. A class describes the evidence behind a record, not its importance. |
| `summary.offline` | The live figures could not be loaded. |
| `summary.spanEarlier` | {n} dated earlier |
| `evidenceClasses.verified` | Verified |
| `evidenceClasses.official_unverified` | Official, not independently verified |
| `evidenceClasses.secondary_reporting` | Secondary reporting |
| `evidenceClasses.research_finding` | Research finding |
| `evidenceClasses.ai_generated_interpretation` | AI-generated interpretation |
| `evidenceClasses.unverified_submission` | Unverified submission |
| `evidenceClasses.not_classified` | Not classified |
| `chart.table` | Show as a table |
| `chart.method` | How this is counted |
| `chart.filtered` | Charts and list show the current filters. |
| `chart.share` | share |
| `chart.records` | records |
| `chart.record` | record |
| `chart.total` | Total |
| `chart.other` | Other |
| `chart.none` | None recorded |
| `chart.count` | Records |
| `chart.year` | Year |
| `chart.country` | Jurisdiction |
| `chart.undatedNote` | {n} of {total} records have no public date and are not shown on this timeline. |
| `chart.fewDated` | Only {n} of {total} records have a public date — too few to draw a timeline. The dated records are in the table. |
| `chart.coverageNote` | More records in a year or a place reflect what has been published and collected, not how often it happens. A change in coverage is not a change in prevalence. |
| `chart.absenceNote` | A jurisdiction without records has nothing collected yet. Absence of records is not absence of activity. |
| `chart.mapLabel` | Map of published records by jurisdiction |
| `chart.mapLegend` | Published records |
| `chart.mapNone` | No published record |
| `chart.mapHint` | Select a jurisdiction on the map to filter the list. |
| `chart.mapOff` | Not drawn on this map: |
| `chart.mapKeys` | Use the arrow keys to move between jurisdictions and Enter to filter. |
| `chart.segLegend` | Legend |
| `explorer.filters` | Filters |
| `explorer.clear` | Clear all filters |
| `explorer.active` | Active filters |
| `explorer.remove` | Remove filter |
| `explorer.results` | {n} published records |
| `explorer.result` | 1 published record |
| `explorer.sort` | Sort by |
| `explorer.sorts.-date` | Newest first |
| `explorer.sorts.date` | Oldest first |
| `explorer.sorts.title` | Title, A–Z |
| `explorer.sorts.country` | Jurisdiction, A–Z |
| `explorer.sorts.-published` | Recently published |
| `explorer.perPage` | Per page |
| `explorer.page` | Page {p} of {n} |
| `explorer.prev` | Previous page |
| `explorer.next` | Next page |
| `explorer.preview` | Preview |
| `explorer.copyLink` | Copy link to this view |
| `explorer.copied` | Link copied |
| `explorer.more` | Show {n} more |
| `explorer.less` | Show fewer |
| `explorer.years` | Years |
| `explorer.from` | From |
| `explorer.to` | To |
| `explorer.loading` | Loading … |
| `drawer.label` | Record preview |
| `drawer.close` | Close |
| `drawer.open` | Open the full record |
| `drawer.sources` | Sources |
| `drawer.quote` | Quoted from the source |
| `drawer.official` | Official source |
| `drawer.evidence` | Evidence class |
| `drawer.status` | Status |
| `drawer.keyFacts` | Key facts |
| `record.keyFacts` | Key facts |
| `record.sources` | Sources and quotations |
| `record.evidence` | Evidence class |
| `record.history` | Version history |
| `record.versions` | {n} stored versions |
| `record.lastChange` | Last change |
| `record.related` | Related records |
| `record.print` | Print or save as PDF |
| `record.copy` | Copy the citation |
| `record.copied` | Citation copied |
| `record.cite` | Cite this record |
| `record.citeText` | aipolicy ({year}). {title}. {name}, record {id}. {url} (accessed {date}). |
| `record.onThisPage` | On this page |
| `record.official` | Official source |
| `record.published` | Published |
| `enforcement.map` | Where the actions are |
| `enforcement.mapSub` | Published actions by the jurisdiction of the authority or court. |
| `enforcement.byType` | Decisions by kind of authority and procedural status |
| `enforcement.byTypeSub` | Each bar is one kind of authority; each part one procedural status. An investigation, a complaint or a preliminary finding is not a decision; an action under appeal or overturned is shown as such. |
| `enforcement.byTypeMethod` | Every published action is counted once, under its type of action (regulator or supervisory authority, court, other) and its procedural status as of the date shown on the record. Pending matters are allegations, not findings. |
| `enforcement.timeline` | Actions over time |
| `enforcement.timelineSub` | By the year of the main date (the decision date, else the opening date), split by type of action. |
| `enforcement.timelineMethod` | Counted in the year of the record's public main date: the decision date where there is one, else the date the action was opened. Actions without either date are counted in the totals but not on the timeline. |
| `enforcement.fines` | Sanctions with an amount, by currency |
| `enforcement.finesSub` | Amounts as the decision states them, in their own currency. Currencies are never converted or added together; a settlement is not a finding of wrongdoing. |
| `enforcement.finesMethod` | Sum of the amounts recorded per year and currency, for published actions with a decision that records an amount. Amounts later reduced or annulled on appeal are shown as the record states them; see each record for its appeal status. |
| `enforcement.finesUndated` | No public date |
| `enforcement.finesLargest` | largest {amount} |
| `enforcement.finesCount` | {n} with an amount |
| `enforcement.sanctions` | Kind of sanction or measure |
| `enforcement.sanctionsSub` | Decided actions that record a sanction or measure. |
| `enforcement.notFinal` | Not decided — an allegation, not a finding |
| `enforcement.countries` | Jurisdictions with the most published actions |
| `enforcement.countriesSub` | This reflects what courts and authorities publish and what has been collected, not how much enforcement takes place. |
| `enforcement.currency` | Currency |
| `enforcement.withAmount` | Actions with an amount |
| `enforcement.sum` | Sum of the amounts as recorded |
| `enforcement.finesUndatedLine` | from {n} with no public date (not placed in any year) |
| `evaluations.byType` | Kinds of evaluation |
| `evaluations.byTypeSub` | As the cited report describes it. |
| `evaluations.independence` | Independence of the evaluator |
| `evaluations.independenceSub` | As stated by a source. Self-reported evaluations are not independent. |
| `evaluations.countries` | Where the evaluated systems are used |
| `evaluations.countriesSub` | Published evaluations by jurisdiction. |
| `evaluations.timeline` | Evaluations over time |
| `evaluations.timelineSub` | By the year the report gives as its date. |
| `evaluations.kind` | Kind of system evaluated |
| `evaluations.method` | Each published evaluation is counted once, by the value recorded from its cited report. An evaluation applies only to the version, configuration and date tested. |
| `impactAssessments.map` | Where the assessments come from |
| `impactAssessments.mapSub` | Published assessments by jurisdiction of the organisation responsible. |
| `impactAssessments.byType` | Kind of assessment and completion |
| `impactAssessments.byTypeSub` | Each bar is one kind of assessment; each part whether the sources state it as completed. |
| `impactAssessments.availability` | Is the document itself published? |
| `impactAssessments.availabilitySub` | Whether the assessment document can be read, as the sources state it. |
| `impactAssessments.timeline` | Assessments over time |
| `impactAssessments.timelineSub` | By the year of the assessment's date, split by kind of assessment. |
| `impactAssessments.method` | Each published assessment is counted once, by the values recorded from its sources. An assessment documents what an organisation examined; it does not show that a system is lawful, safe or fair. |
| `standards.byKind` | Kinds of standard named |
| `standards.byKindSub` | As the source names the standard. |
| `standards.scope` | AI-specific or general |
| `standards.access` | Access to the standard's text |
| `standards.evidence` | Kind of evidence |
| `standards.evidenceSub` | What kind of source states the use or reference. |
| `standards.countries` | Where the evidence comes from |
| `standards.claims` | What the sources state |
| `standards.claimsSub` | No published record yet records a claim of adoption, certification or compliance: the sources name the standard only. |
| `standards.method` | Each published record is one piece of evidence about one standard version, counted once. A standard's publication is not its adoption, and no record shows that anyone complies with a standard. |
| `accountability.map` | Where the mechanisms are recorded |
| `accountability.mapSub` | Published mechanisms by jurisdiction; the European Union is listed on its own. |
| `accountability.byType` | Kinds of mechanism |
| `accountability.byTypeSub` | Explanation, review, complaint, appeal and remedy routes as their sources state them. |
| `accountability.institution` | Who handles it |
| `accountability.institutionSub` | The kind of institution the source names. |
| `accountability.legal` | Legal basis |
| `accountability.legalSub` | Whether the record quotes the official text, names it, or it has not been checked yet. |
| `accountability.practical` | Practical availability |
| `accountability.practicalSub` | A right in law is not evidence that it is available or effective in practice. |
| `accountability.method` | Each published mechanism is counted once. The database describes mechanisms as their sources state them; it is not legal advice. |
| `lawAndStandards.byRegionSub` | Published instruments per region: laws in force, drafts and bills in the pipeline, and strategies and policies. |
| `lawAndStandards.byRegionMethod` | Counted from published records by region of the jurisdiction. A region with more records has more published and collected instruments, not necessarily more regulation. Jurisdictions in scope without records have nothing collected yet. |
| `lawAndStandards.coverage` | Jurisdictions with records |
| `lawAndStandards.laws` | Laws in force |
| `lawAndStandards.drafts` | Drafts and bills |
| `lawAndStandards.policies` | Strategies and policies |
| `lawAndStandards.evidenceNote` | The count includes the institution records of the Hub. |
| `algorithmRegister.treemap` | What the declared systems are used for |
| `algorithmRegister.treemapSub` | Policy area of each system, sized by the number of entries. Only codes taken from the source's own category, or checked by a person, are shown. |
| `algorithmRegister.treemapMethod` | Each declared system is counted once under its policy area. Keyword-rule codes not yet checked by a person and entries without a code are counted apart and not drawn. A larger area means more published entries, not more use. |
| `algorithmRegister.byLevel` | Policy area by level of government |
| `algorithmRegister.byLevelSub` | Declared systems per policy area and level of government. Darker cells hold more entries. |
| `algorithmRegister.byLevelMethod` | Counted from the published entries, by the policy area and level of government recorded for each. This reflects which bodies publish registers, not which bodies use more algorithms. |
| `algorithmRegister.withheld` | Not drawn: {n} entries with a keyword-rule code not yet checked by a person, and {m} without a code. |
| `algorithmRegister.area` | Policy area |
| `algorithmRegister.level` | Level of government |
| `incidentMap.harmYears` | Type of harm over time |
| `incidentMap.harmYearsSub` | Cases per type of harm and year of the key ruling, decision or report. Darker cells hold more cases. A case with several types of harm is counted under each. |
| `incidentMap.method` | Each published case is counted once, in the year of its key dated event. Alleged or pending cases are allegations, not findings. |
| `incidentMap.harmOutcome` | Type of harm by outcome |
| `incidentMap.harmOutcomeSub` | Cases per type of harm, by how far the matter has got with a court, a regulator or an inquiry. Alleged or pending cases are allegations, not findings. |
| `incidentMap.harmLabel` | Type of harm |
| `governance.coverage` | Which indicators have observations |
| `governance.coverageSub` | For each approved indicator, the number of jurisdictions with a confirmed observation, out of the jurisdictions in scope. Each indicator stands on its own; there is no total or score. |
| `governance.coverageMethod` | A confirmed observation is a value, a 'not applicable' or a 'no evidence found' that a person has confirmed, with its source. A jurisdiction without an observation has nothing collected yet; this says nothing about the jurisdiction. |
| `governance.map` | Jurisdictions with confirmed observations |
| `governance.mapSub` | Dark: at least one confirmed observation. Light: nothing collected yet — not a finding about the jurisdiction. |
| `governance.has` | Observations published |
| `governance.hasNot` | Nothing collected yet |
| `governance.jurisdictions` | jurisdictions |
| `governance.indicator` | Indicator |
| `governance.dimension` | Dimension |
| `governance.values` | Values |
| `governance.observations` | Confirmed observations published |
| `governance.indicators` | Approved indicators |
| `governance.span` | Period observed |
| `research.label` | Across the databases (Research & Analysis) |
| `research.trends` | Trends of this database |
| `research.timeline` | This database on the timeline |
| `research.compare` | Compare jurisdictions |

## Subject groups (IA review change 1, 1 Dec 2026) — DRAFT

The Databases arm (`/databases/`, the About "How aipolicy is built" list, the architecture's database groups) lists the
databases in four subject groups, replacing "AI Bias" and "Intelligence Hub" (`site/src/content/arms/databases.json`
cards.groups). The AI Law Provision Matrix is listed under Laws and rules and is now listed and indexable (its own
wording stays DRAFT in docs/WORDING-PACK-PROVISIONS.md). The Bias Registry card is shown only once its intake operates.

| Group (DRAFT) | Note (DRAFT) | Databases |
|---|---|---|
| Laws and rules | AI laws, regulations and strategies, the major AI laws compared clause by clause, and the technical standards that laws rely on. | Global AI Law & Standards Database · AI Law Provision Matrix · Standards Implementation |
| AI in government | AI and algorithms that public bodies say they use, and published assessments of what those systems could do to people. | Global Algorithm Register · AI Impact Assessments |
| Oversight and enforcement | Published tests and audits of AI systems, and the fines, orders and court cases about them. | AI System Evaluation & Audit · AI Enforcement & Litigation |
| Harm and remedy | Documented cases where an AI system harmed people, and your rights and routes to remedy when AI decides about you. | AI Incident Map · AI Accountability & Remedy · (aipolicy Bias Registry, once its intake operates) |

Also DRAFT: the Provision Matrix card's one line "Major AI laws compared clause by clause, with the exact words of each
law." and count label "coded provisions"; the architecture fallback "Ten databases in four subject groups"; the
breadcrumb of Evaluations, Accountability and the AI Incident Map now starts at "Databases" (was "AI Bias" /
"Bias Registry"). The AI Governance Implementation Database appears under "Other databases" until its move to Research
& Analysis as indicators (IA review §2.2).

## Open downloads (1 Dec 2026, owner: "yes") — DRAFT

| Where | Was | Now (DRAFT) |
|---|---|---|
| Download line of Enforcement, Impact Assessments, Evaluations, Standards Implementation, Accountability, Research Publications, Governance Implementation | Download (CSV, Excel, JSON) — free reader account | Download (CSV, Excel, JSON) — open data, no account needed |
| Hub use note | The published records can be downloaded with a free account, and cited. … | The published records can be downloaded without an account, and cited. … |
| Register use note | The whole register can be downloaded with a free account. … | The whole register can be downloaded without an account. … |
| Bias Registry aggregates note | With a free account, the published aggregate tables can be downloaded: … | Without an account, the published aggregate tables can be downloaded: … |
| Download buttons | "Free account" lock tag and sign-in dialog | Removed: a plain download link |

Databases arm texts (DRAFT, `arms/five-arms.json` databases, `home.json` workCycle[0], `architecture.json` armTips):
title "Ten open databases, in four subject groups." (was "…, in two groups."); lede "Databases are the record of how
AI is governed. The aipolicy databases in one place, in four subject groups: laws and rules, AI in government,
oversight and enforcement, harm and remedy. Living databases, updated monthly. Every record is checked against its
source before publication."; page title "AI Policy Databases — aipolicy"; description and the one-line arm texts name
the four groups instead of "AI Bias and the Intelligence Hub".
Map note (DRAFT): "… The AI Governance Implementation Database and the AI Law Provision Matrix are not mapped here: they have no country breakdown on this page yet." (was: "The Bias Registry and the AI Governance Implementation Database are not mapped here: the first publishes no places, the second …").
