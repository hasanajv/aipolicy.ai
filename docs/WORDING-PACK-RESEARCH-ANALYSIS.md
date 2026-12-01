# Wording pack — Research & Analysis (DRAFT for the owner)

**Date:** 1 December 2026 · **Owner decisions of 1 Dec 2026:** the Analysis and Research arms become one arm, "Research & Analysis"; the analysis tools must be correct, useful and tested; "Planned" analyses without material are removed from the site; the observatories feed the analysis; Ask aipolicy opens only as its own page (/ask/).

Every string below is **DRAFT** and is not to be published before the owner approves it. Content rules applied: pre-launch tense; Ask aipolicy carries "in build" and "paying subscribers only" (CLAUDE.md rule 4); no score, no ranking; "absence of records is not absence of activity"; "a change in coverage is not a change in prevalence". No figure is written in the wording: every number on these pages is computed from published records by the API.

Files: `site/src/content/arms/analysis.json` (page, tools, method), `site/src/content/navigation.json`, `site/src/content/arms/five-arms.json`, `site/src/content/app.json`.

## 1. Structure changes (old → new)

| Where | Old | New |
|---|---|---|
| Main menu | Databases · Observatories · Analysis · Research · News & Publications | Databases · Observatories · **Research & Analysis** · News & Publications |
| Menu item (navigation.json main) | "Analysis" (/analysis/) and "Research" (/research/) | "Research & Analysis" (/research/) |
| Footer, Initiative column | "Analysis" (/analysis/), "Research" (/research/) | "Research & Analysis" (/research/) |
| Header button (cta.href) | Ask aipolicy → /research/#ask | Ask aipolicy → /ask/ (label unchanged) |
| Arm card (five-arms.json arms) | 3 Analysis — "Comparisons and trends" — "Comparisons, trends, country profiles and governance indicators, counted from published records." / 4 Research — "Ask aipolicy and studies" — "Ask aipolicy (in build, for paying subscribers), the Research Lab and studies built for peer review." | 3 **Research & Analysis** — "Research and data analysis" — "Our research — the Research Lab, reports and the research programme — and tools that compare jurisdictions, follow events and trends, counted from published records." (colour #7A5C3E) |
| Arm card numbering | 5 News & Publications | 4 News & Publications |
| App, More group title | The five arms | The four arms |
| App, More links | Analysis (/analysis/), Research (/research/) | Research & Analysis (/research/); new link "Ask aipolicy" (/ask/) |
| App, five-arms.json app.moreGroupTitle | The five arms | The four arms |
| /analysis/ | the Analysis landing page | 301 → /research/ (and /analysis/* → /research/) |
| /intelligence-hub/compare/ | Hub comparison page | 301 → /research/compare/ (?countries= carried over as ?j=); the Hub menu item "Compare" now opens /research/compare/ |
| /intelligence-hub/profiles/compare/?j=… | jurisdiction mode of the profiles comparison | 301 → /research/compare/?j=… (the sector mode ?s= stays) |
| /intelligence-hub/profiles/trends/ (no sector) | trends of the profiles | forwards to /research/trends/ (the sector view ?s= stays) |
| /research/#ask, /research/?ask=… | the embedded chat | → /ask/ (with the question) |

## 2. Removed from the public site (owner: "if you do not have concrete materials … delete from the website")

The /analysis/ page's block **"Planned"** is removed with its note and four cards:

- "Planned" / "These analyses are planned. Each method will be published before any result, and no result is shown here until then."
- Signals — "Significant developments across the databases and observatories, each traceable to its evidence." → **shipped** as the working tool "Signals" (below).
- Early warning — "Developments that may become important, marked as possibilities and never as established facts." → **removed** (not defensible with today's data; switch off).
- Global AI Governance Benchmark — "A comparative framework across jurisdictions, with its indicators and method published first." → **removed** (too little data; switch off).
- Policy–technology gap — "Where technical developments and regulatory or institutional responses diverge." → **removed** (not defensible with today's data; switch off).

Also removed: the /analysis/ page title, description, kicker "Analysis", headline "What the records show, side by side.", its lede and the section titles "Comparisons", "Trends and timelines", "Country profiles", "Governance indicators" (the Hub pages they listed are now under "More analysis in the Intelligence Hub", with their approved titles and ledes verbatim).

## 3. New wording (all DRAFT)

| Key (content/arms/analysis.json) | Text |
|---|---|
| `page.pageTitle` | Research & Analysis: AI policy research and data analysis — aipolicy |
| `page.description` | aipolicy Research & Analysis: Ask aipolicy (in build, for paying subscribers), the Research Lab and research programme, and data analysis tools that compare jurisdictions, chart records over time and list significant developments, counted from published records. |
| `page.kicker` | Research & Analysis |
| `page.title` | Research and data analysis, from the published records. |
| `page.lede` | Our own research — the Research Lab, reports and the research programme, built for peer review — and tools that analyse the published records of the aipolicy databases and observatories: compare jurisdictions side by side, follow events on a timeline, read trends and significant developments. Every number links to the records behind it; none is a score or a ranking. |
| `page.jump.label` | On this page |
| `page.jump.ask` | Ask aipolicy |
| `page.jump.research` | Our research |
| `page.jump.analysis` | Data analysis |
| `page.research.title` | Our research |
| `page.research.note` | Studies, reports and the research programme of aipolicy Research, in development and built for peer review. |
| `page.research.lab` | Research Lab |
| `page.research.programme` | Research programme |
| `page.analysis.title` | Data analysis |
| `page.analysis.note` | Tools that analyse the published records of the aipolicy databases and observatories by written rules, without AI. Each shows the rule it follows and links every number to the records behind it. |
| `page.analysis.open` | Open |
| `page.analysis.method` | How the analysis works |
| `page.analysis.moreTitle` | More analysis in the Intelligence Hub |
| `page.analysis.moreNote` | Country profiles, the world map, the calendar of dates, coverage and governance indicators keep their pages in the Intelligence Hub. |
| `page.ask.text` | Ask a research question of the published records, with a source for every statement. In build; for paying subscribers only. |
| `page.ask.open` | Ask aipolicy |
| `tools[0].name` | Compare jurisdictions |
| `tools[0].text` | Two to four jurisdictions side by side: laws that apply and in the pipeline, institutions, enforcement decisions, incidents with outcomes, public-sector algorithms, assessments, evaluations, standards, governance indicators and observatory facts — each count linked to its records. |
| `tools[1].name` | Timeline |
| `tools[1].text` | The dated events of every database and the observatories for a jurisdiction or a topic: laws introduced, adopted and in force, decisions, incidents, assessments and developments, by year. |
| `tools[2].name` | Trends |
| `tools[2].text` | Published records per year — laws adopted, strategies, enforcement, incidents, assessments — for all jurisdictions, a selection or a group, with the coverage caveat beside every chart. |
| `tools[3].name` | Signals |
| `tools[3].text` | Significant developments month by month, flagged by written rules: binding instruments adopted or in force, major enforcement decisions, incidents with a court or regulator outcome, new evaluations and policy developments. |
| `common.crumb` | Research & Analysis |
| `common.loading` | Loading the published records… |
| `common.error` | The analysis could not be loaded just now. Please try again later. |
| `common.offline` | This analysis needs a connection to the aipolicy API. |
| `common.notPublished` | This analysis is not published at present. |
| `common.noRecord` | No published record (absence of records is not absence of activity) |
| `common.computed` | Computed {date} from published records · {version} · method DRAFT |
| `common.method` | Method |
| `common.methodLink` | How this is counted |
| `common.source` | Source |
| `common.record` | Record |
| `common.viaEu` | EU |
| `common.jurisdictions` | Jurisdictions |
| `common.addLabel` | Add a jurisdiction |
| `common.addPlaceholder` | Type a country name… |
| `common.noMatch` | No jurisdiction with that name. |
| `common.remove` | Remove {name} |
| `common.presets` | Quick sets |
| `common.browseRegion` | Or choose from a region |
| `common.anyRegion` | Choose a region… |
| `common.noRecordsHint` | no published records yet |
| `common.table` | Show as a table |
| `common.year` | Year |
| `common.records` | Records |
| `common.partial` | partial year |
| `common.all` | All jurisdictions |
| `common.group` | Group of countries |
| `common.anyGroup` | No group |
| `common.reset` | Clear |
| `compare.pageTitle` | Compare jurisdictions on AI governance — aipolicy Research & Analysis |
| `compare.title` | Compare jurisdictions |
| `compare.lede` | Two to four jurisdictions side by side, from the published records of every aipolicy database and observatory. Each count is the number the database's own list shows for the same filter, and links to it; the records behind it are listed with their sources. No score and no ranking. |
| `compare.pick` | Jurisdictions to compare |
| `compare.pickHint` | Choose two to four. Type a name and pick it from the list, start from a quick set, or choose from a region. |
| `compare.needTwo` | Choose at least two jurisdictions to compare, or start from a quick set. |
| `compare.needOneMore` | Add at least one more jurisdiction to compare. |
| `compare.full` | Four jurisdictions are selected. Remove one to add another. |
| `compare.presetList[0][0]` | EU · US · UK · China |
| `compare.presetList[0][1][0]` | EU |
| `compare.presetList[0][1][1]` | US |
| `compare.presetList[0][1][2]` | GB |
| `compare.presetList[0][1][3]` | CN |
| `compare.presetList[1][0]` | EU · US |
| `compare.presetList[1][1][0]` | EU |
| `compare.presetList[1][1][1]` | US |
| `compare.presetList[2][0]` | US · China |
| `compare.presetList[2][1][0]` | US |
| `compare.presetList[2][1][1]` | CN |
| `compare.presetList[3][0]` | Germany · France · Italy · Spain |
| `compare.presetList[3][1][0]` | DE |
| `compare.presetList[3][1][1]` | FR |
| `compare.presetList[3][1][2]` | IT |
| `compare.presetList[3][1][3]` | ES |
| `compare.presetList[4][0]` | Japan · South Korea · Singapore |
| `compare.presetList[4][1][0]` | JP |
| `compare.presetList[4][1][1]` | KR |
| `compare.presetList[4][1][2]` | SG |
| `compare.presetList[5][0]` | Canada · Australia · New Zealand |
| `compare.presetList[5][1][0]` | CA |
| `compare.presetList[5][1][1]` | AU |
| `compare.presetList[5][1][2]` | NZ |
| `compare.presetList[6][0]` | Brazil · India · South Africa |
| `compare.presetList[6][1][0]` | BR |
| `compare.presetList[6][1][1]` | IN |
| `compare.presetList[6][1][2]` | ZA |
| `compare.topic` | Topic |
| `compare.onlyDiffer` | Only rows where they differ |
| `compare.share` | Copy link |
| `compare.copied` | Link copied |
| `compare.csv` | Download CSV |
| `compare.viaEuNote` | Applies via the EU: not added to the member state's own count. |
| `compare.notApplicable` | Not applicable |
| `compare.more` | and {n} more in the list |
| `compare.openList` | Open the list |
| `compare.rule` | Rule |
| `compare.noRanking` | Columns are in the order you chose. Every count is a count of published records; a larger number means more has been recorded so far, not better or stricter governance. |
| `compare.observatoryNote` | Observatory facts appear once a person has published them on the observatory pages; each shows the source that reports it. |
| `timeline.pageTitle` | AI governance timeline by jurisdiction — aipolicy Research & Analysis |
| `timeline.title` | Timeline |
| `timeline.lede` | The dated events of every aipolicy database and the observatories, newest first: laws introduced, adopted and in force, institutions established, enforcement decisions, incidents, assessments, evaluations, standards and observatory developments. Each event links to its record and its source. |
| `timeline.filters` | Filter the timeline |
| `timeline.kinds` | Kinds of event |
| `timeline.allKinds` | All kinds |
| `timeline.words` | Words in the title |
| `timeline.wordsPlaceholder` | e.g. biometric, chatbot, welfare |
| `timeline.to` | To |
| `timeline.viaEu` | Include EU instruments that apply in a member state |
| `timeline.histogram` | Events per year — choose a year to zoom in |
| `timeline.allYears` | All years |
| `timeline.count` | {n} events |
| `timeline.count1` | 1 event |
| `timeline.undated` | {n} records without a recorded date are not placed on the timeline: |
| `timeline.none` | No dated event matches this selection. |
| `timeline.moreBtn` | Show more |
| `timeline.yearOnly` | date known to the year only |
| `trends.pageTitle` | AI governance trends over time — aipolicy Research & Analysis |
| `trends.title` | Trends |
| `trends.lede` | Published records per year, one chart per kind of record, for all jurisdictions, up to four or a group of countries. The year is the one each database uses for its own year filter, so every bar equals that database's list for the year. |
| `trends.caveatTitle` | Read this first |
| `trends.caveat` | A change in coverage is not a change in prevalence. These are the records aipolicy has published so far, by the year of the event. The databases were built in 2025–2026 and reach back unevenly, so earlier years hold fewer records because less has been collected, not necessarily because less happened. The current year is incomplete. |
| `trends.selection` | Show |
| `trends.series` | Kinds of record |
| `trends.withoutYear` | {n} records without a year are not in the chart. |
| `trends.afterRef` | {n} records dated after this year are not shown. |
| `trends.empty` | No published record of this kind for the selection. |
| `trends.openList` | Open the list for {year} |
| `trends.yearRule` | Year used: {rule}. |
| `signals.pageTitle` | AI policy signals by month — aipolicy Research & Analysis |
| `signals.title` | Signals |
| `signals.lede` | Significant developments, month by month, flagged by written rules rather than by judgement or AI: binding AI instruments adopted or entering into force, major enforcement decisions, incidents with a court or regulator outcome, new evaluations and policy developments reported by the observatories. Each names its rule and links to its record and source. |
| `signals.month` | Month |
| `signals.allMonths` | All months |
| `signals.rules` | Rules |
| `signals.allRules` | All rules |
| `signals.jurisdiction` | Jurisdiction |
| `signals.rulesTitle` | The rules |
| `signals.notJudgement` | A signal says that a record of this kind exists; it does not say that the development is good, bad or more important than others. A decision under appeal is not final. |
| `signals.none` | No signal for this selection. |
| `signals.notAssessed` | {n} enforcement decisions in a currency without a threshold are not assessed. |
| `signals.by` | Rule |
| `signals.count` | {n} signals |
| `signals.count1` | 1 signal |
| `method.pageTitle` | How Research & Analysis counts — method (draft) — aipolicy |
| `method.title` | How the analysis works |
| `method.lede` | The rules behind Compare jurisdictions, the Timeline, Trends and Signals, in plain language. This method is a draft awaiting the owner's approval; the full technical text is published by the API. |
| `method.sections[0].title` | Published records only |
| `method.sections[0].text` | Every tool reads only records that a person has checked against their sources and published in an aipolicy database or observatory. Drafts, candidates and hidden entries are never counted. The Bias Registry's confidential reports are never read. |
| `method.sections[1].title` | The same number as the database |
| `method.sections[1].text` | Each count in Compare jurisdictions is defined by the database's own filter and links to that filtered list, so the number you see is the number the database shows. We check this automatically against every database list. |
| `method.sections[2].title` | Which jurisdiction a record belongs to |
| `method.sections[2].text` | Law & Standards records and institutions count for the jurisdiction recorded on them. An EU instrument is the EU's: for a member state it is shown apart, as applying via the EU, and never added to the member state's own count. Algorithm Register entries count for the jurisdiction of their register. Incidents, enforcement actions, assessments, evaluations, standards and observatory developments count for their country and for each other country they name. |
| `method.sections[3].title` | Dates and years |
| `method.sections[3].text` | The timeline places an event at the date its record states. A date known only to the year is shown as the year. Records without a usable date are not placed; they are counted by kind under the timeline. When a law is adopted and enters into force on the same day, it is one event, not two. Trends count by the year each database itself uses, so a bar equals the database's list for that year. |
| `method.sections[4].title` | Coverage is not prevalence |
| `method.sections[4].text` | A rising line usually means that more has been collected, not that more has happened. The current year is incomplete. Absence of records is not absence of activity. |
| `method.sections[5].title` | Signals are written rules |
| `method.sections[5].text` | A signal is produced by a written rule — for example, a binding instrument entered into force, or a sanction above a stated amount in its own currency — and always names the rule, the record and its source. It is not a judgement of importance. |
| `method.sections[6].title` | Observatories |
| `method.sections[6].text` | Developments the observatories publish (strategies, frameworks, investments, compute announcements, evaluations) appear in the comparison, on the timeline and among the signals, with the source that reports them. The export-control and chip-policy row applies the AI Geopolitics observatory's written keyword rules to Law & Standards records. |
| `method.sections[7].title` | What is not published |
| `method.sections[7].text` | Early-warning indicators, a policy–technology gap and a governance benchmark are not published: with the records held today they would mostly show how far collection has got. Their methods remain under review. |
| `method.sections[8].title` | No AI, no ranking |
| `method.sections[8].text` | Every number is computed by written rules from published records, without AI. Nothing is a score or a ranking; columns follow your choice. |
| `method.apiTitle` | Technical method |
| `method.apiText` | The full method, generated from the rules the code applies, with each part's version and approval status: |
| `method.apiLink` | Read the method (JSON, Markdown inside) |

Plus the API's own DRAFT wording shown on the pages (rules, labels, notes): `api/src/modules/analysis/definitions.ts` — `COMPARE_SECTIONS`, `COMPARE_ROWS` (label, rule), `NO_RECORD`, `TIMELINE_TYPES` (label, rule), `TREND_SERIES` (label, year rule), `COVERAGE_NOTE`, `SIGNAL_RULES` (incl. the new SIG-OBS-DEV), `DEV_KIND_LABELS`, `DEV_EVIDENCE_LABELS`, `OBSERVATORY_NAMES`, `FEATURES` labels; the generated method is docs/ANALYSIS-METHODOLOGY.md (DRAFT parts to approve in the admin page).

## 4. Changelog

A DRAFT changelog entry (v1.16.0) describes the merge and the removals; publish it with the change, after approval (CLAUDE.md rule 7).

## 5. Decisions for the owner

1. Approve the arm name "Research & Analysis" and the wording above.
2. Approve the methodology parts in the admin page (Analysis engine) — the public pages say "method DRAFT" until then.
3. Keep Early warning, the Policy–technology gap, the Benchmark and the Effectiveness tables switched off (recommended), or switch any on in the admin page after reading its method.
4. The Hub's former Compare page had "Regions and groups" share tables and an AI-labelled "Convergence and divergence" panel; they are not carried over to the canonical comparison (the canonical tool compares 2–4 jurisdictions with every database). Say if either should return.
