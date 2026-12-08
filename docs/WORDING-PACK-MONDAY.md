# Wording pack — Monday prompt (7 Dec 2026)

Every public wording change of the Monday prompt (`docs/prompts/MONDAY-2026-12-07.md`), old → new, for the owner's review at the
next monthly update (rule 1). Names and one-line descriptions marked *approved* come verbatim from Phase 1 (approved by the prompt);
everything marked *NEW, for review* was published under decision P and may be changed or removed. Other phases add their own sections.

## Phase 1 — website and app (site/): regrouping into 8 databases and 4 observatories

Renaming and counts only; Changelog entries are written in Phase 5. Addresses that moved: `docs/REDIRECTS-2026-12.md`.

| Where (site/src/…) | Old | New |
|---|---|---|
| content/arms/databases.json cards.groups | Laws and rules · AI in government · Oversight and enforcement · Harm and remedy (with a note each) | The rules · The systems · The harms · The consequences (approved; group notes removed) |
| content/arms/databases.json cards.items law-and-standards | Global AI Law & Standards Database — "AI laws, regulations, strategies and institutions around the world, each record with its sources." | AI Law & Standards Database — "What the rules on AI say, law by law and article by article." (approved) |
| content/arms/databases.json cards.items rules-in-practice | (new card; made from AI Governance Implementation Database, Standards Implementation Tracker, Duties on the state) | Rules in Practice Tracker — "Whether the rules are applied: regulators named, deadlines met, guidance issued, duties on the state." (approved) |
| content/arms/databases.json cards.items algorithm-register | "Algorithmic and AI systems that public bodies themselves have declared in official registers and inventories." | "The AI systems public bodies use, each with its impact assessment where one is published." (approved) |
| content/arms/databases.json cards.items evaluations | AI System Evaluation & Audit Database — "Published evaluations and audits of AI systems and models, with the version and date tested and the evaluator's independence." | AI Evaluation & Audit Database — "Whether AI systems were tested, and what the tests found." (approved) |
| content/arms/databases.json cards.items incident-map | "Documented cases in which an automated or AI system harmed people, or is alleged in legal proceedings to have done so, each with its public sources." | "Documented cases where AI harmed people." (approved) |
| content/arms/databases.json cards.items bias-registry | "Confidential reports from people who experienced unfair treatment by an AI system. Only aggregate statistics are ever published." | "What people report to us, as anonymous counts only." (approved) |
| content/arms/databases.json cards.items enforcement | "Regulatory enforcement and court cases concerning AI systems, with official sources and procedural status." | "What regulators and courts did." (approved) |
| content/arms/databases.json cards.items accountability | AI Accountability & Remedy Database — "Rights to explanation and human review, complaint routes, appeals and other remedies for AI decisions, each with its legal basis." | AI Remedy Database — "Whether the people affected got anything back: compensation, a decision reversed, a system withdrawn." (approved) |
| content/arms/databases.json cards parts (new labels) | (none) | "Parts" · "Records" · "Compare article by article" (approved) · "Governance implementation" · "Standards implementation" · "Systems" · "Impact assessments" (NEW, for review); "Deadlines for governments" reused |
| content/arms/databases.json cards.overview.mapNote | "… The AI Governance Implementation Database and the AI Law Provision Matrix are not mapped here: …" | "… The Rules in Practice Tracker and the article-by-article comparison of the AI Law & Standards Database are not mapped here: …" |
| content/arms/observatories.json description | "Six aipolicy observatories: …" | "Four aipolicy observatories: …" |
| content/arms/observatories.json title | "Six observatories. Each follows one field as it changes." | "Four observatories. Each follows one field as it changes." |
| content/arms/observatories.json listTitle | "The six observatories" | "The four observatories" |
| content/arms/observatories.json items | Frontier AI & Models · AI Safety & Alignment · AI Risk Intelligence · AI Geopolitics & Strategy · AI Socioeconomic Impact · AI Research Intelligence Observatory (former six kept as `views`) | Frontier AI & Commitments Observatory — "What AI companies release and promise." · AI Policy Pipeline Observatory — "What governments plan and promise: bills in progress, consultations, national strategies, upcoming deadlines." · AI Safety & Risk Observatory — "How serious risks develop." · AI & Society Observatory — "What AI does to people's lives: work, wages, public services, rights." (approved) |
| content/arms/observatories.json part labels (NEW, for review) | (none) | "Parts" · "Models" · "Chips and export controls" · "National strategies" · "What changed" · "Safety" · "Risk" · "Work, public services and society"; "Deadlines for governments" reused |
| components/ds/PartNav.astro on the part pages /rules-in-practice/, /rules-in-practice/standards/ and /intelligence-hub/algorithm-register/impact-assessments/ (NEW layout, verification 7 Dec) | "Parts" | "<database name> · Parts" (approved database name shown above the part row, since these pages carry the part's own heading) |
| content/arms/observatories.json researchTool (NEW, for review) | "AI Research Intelligence Observatory" (observatory 2.6) | "AI Research Intelligence", kicker "Research & Analysis" (a tool of Research & Analysis, /research/intelligence/) |
| content/research-publications.json common.crumb | "Observatories" → /observatories/ | "Research & Analysis" → /research/ |
| content/research-publications.json common.observatoryLink | "AI Research Intelligence Observatory" | "AI Research Intelligence" |
| content/research-publications.json common.empty | "… the AI Research observatory shows what is collected." | "… AI Research Intelligence shows what is collected." |
| content/services.json | "Six observatories on frontier AI, safety, risk, geopolitics, socioeconomic impact and research." | "Four observatories: frontier AI and commitments, the policy pipeline, safety and risk, and AI and society." |
| content/arms/five-arms.json | "Six observatories on frontier AI, safety, risk, geopolitics, socioeconomic impact and research." | "Four observatories: frontier AI and commitments, the policy pipeline, safety and risk, and AI and society." |
| content/home.json | "Six observatories on frontier AI, safety, risk, geopolitics, socioeconomic impact and research." | "Four observatories: frontier AI and commitments, the policy pipeline, safety and risk, and AI and society." |
| content/about.json | "six observatories on frontier AI, safety, risk, geopolitics, socioeconomic impact and research." | "four observatories: frontier AI and commitments, the policy pipeline, safety and risk, and AI and society." |
| content/home-design.json | ""All six observatories"" | ""All four observatories"" |
| content/architecture.json | ""fallback": "Six observatories"" | ""fallback": "Four observatories"" |
| content/architecture.json | ""6 observatories"" | ""4 observatories"" |
| content/about.json | "are changing: four observatories: frontier AI" | "are changing: four observatories, on frontier AI" |
| content/home-design.json | ""label": "Frontier AI & Models"" | ""label": "Frontier AI & Commitments"" |
| content/home-design.json | ""label": "AI Safety & Alignment"" | ""label": "AI Safety & Risk"" |
| content/home-design.json | ""label": "AI Geopolitics & Strategy"" | ""label": "AI Policy Pipeline"" |
| content/methodology/frontier-ai.json name, title | "Frontier AI & Model Intelligence Observatory" · "How the Frontier AI & Model Intelligence Observatory is made, …" | "Frontier AI & Commitments Observatory: Models" · "How the models part of the Frontier AI & Commitments Observatory is made, …" |
| content/methodology/ai-safety.json name, title | "AI Safety & Alignment Observatory" · "How the AI Safety & Alignment Observatory is made, …" | "AI Safety & Risk Observatory: Safety" · "How the safety part of the AI Safety & Risk Observatory is made, …" |
| content/methodology/ai-risk.json name, title | "AI Risk Intelligence Observatory" · "How the AI Risk Intelligence Observatory is made, …" | "AI Safety & Risk Observatory: Risk" · "How the risk part of the AI Safety & Risk Observatory is made, …" |
| content/methodology/ai-geopolitics.json name, title | "AI Geopolitics & Strategic Intelligence Observatory" · "How the AI Geopolitics & Strategic Intelligence Observatory is made, …" | "AI Policy Pipeline Observatory: National strategies" · "How the national strategies part of the AI Policy Pipeline Observatory is made, …" |
| content/methodology/ai-socioeconomic.json name, title | "AI Socioeconomic Impact Observatory" | "AI & Society Observatory" |
| content/methodology/ai-research.json name, title | "AI Research Intelligence Observatory" · "How the AI Research Intelligence Observatory is made, …" | "AI Research Intelligence" · "How AI Research Intelligence is made, …" |
| content/plain-words.json obs-* names | "AI Safety & Alignment Observatory", "AI Risk Intelligence Observatory", "AI Geopolitics & Strategy Observatory", "Frontier AI & Models Observatory", "AI Socioeconomic Impact Observatory", "AI Research Intelligence Observatory" | "AI Safety & Risk Observatory: Safety", "AI Safety & Risk Observatory: Risk", "AI Policy Pipeline Observatory: National strategies", "Frontier AI & Commitments Observatory", "AI & Society Observatory", "AI Research Intelligence" |
| everywhere in site/src (renaming, 1:1, all occurrences) | "Global AI Law & Standards Database" · "AI System Evaluation & Audit Database" · "AI Accountability & Remedy Database" · "Frontier AI & Models Observatory" · "AI Socioeconomic Impact Observatory" · "AI Research Intelligence Observatory" | "AI Law & Standards Database" · "AI Evaluation & Audit Database" · "AI Remedy Database" · "Frontier AI & Commitments Observatory" · "AI & Society Observatory" · "AI Research Intelligence" — files: accountability.json, evaluations.json, dbviz.json, corrections.json, arms/advisory.json, hub/ui.json, hub/ui-register.json, search/ui.json, standards-implementation.json, methodology/{accountability,evaluations,law-and-standards}.json, plain-words.json, components hub/HubEntrance.jsx, hub/HubShell.astro, observatory/{Accountability,Evaluation}Explorer.jsx, pages intelligence-hub.astro, intelligence-hub/law-and-standards.astro |
| content/redirects-2026-12.json (NEW, for review) | (none) | Forward page: "This page has moved to {title}." · "Open {title}" |

Not changed in Phase 1 (names of parts, still shown on their own part pages): AI Law Provision Matrix, AI Impact Assessment
Registry, Standards Implementation Tracker, AI Governance Implementation Database. Counts that are computed (`{Count}`, `{groups}`,
`{groupList}` in five-arms.json via lib/database-count.js) now read eight databases in four groups: the rules, the systems, the harms, the consequences.
The Intelligence Hub's own entrance keeps its six panels ("each of its six databases", hub/ui-register.json): not a count of the Databases page.

## Approved by owner 7 Dec 2026 (Phase 1 follow-up)

Both changes below are **approved by owner 7 Dec 2026** (published as approved, not for review).

| Where | Old | New |
|---|---|---|
| content/hub/ui-register.json `entrance.living.text` (Intelligence Hub entrance, website) | "… It is updated periodically: each of its six databases is built to be updated every month. …" | "… It is updated periodically: each of its eight databases is built to be updated every month. …" |
| Intelligence Hub entrance panels and "A living database" table (components/hub/HubEntrance.jsx; website and the app's AI Hub tab) | six panels in three groups ("Laws and enforcement", "Public-sector AI", "Implementation in practice"), each with its old name and text; Impact assessments, Standards implementation and Governance implementation as panels of their own | the 8 databases in their 4 groups (The rules, The systems, The harms, The consequences), each panel with its number, its approved name and its approved one-line description (Phase 1; content/arms/databases.json `cards`); merged parts named on their database's panel only ("Parts: Compare article by article" · "Parts: Governance implementation · Standards implementation" · "Parts: Impact assessments"); the table lists the 8 databases by their approved names; the aipolicy Bias Registry stays hidden until it operates |
| content/arms/observatories.json `pageTitle` (Observatories page title) | "AI Observatories: what is changing in frontier AI, safety, risk and research — aipolicy" | "AI Observatories: what is changing in frontier AI, safety and risk — aipolicy" |

The note above ("The Intelligence Hub's own entrance keeps its six panels") is superseded by these changes.

## Phase 2 A — Where to turn (new, for review; 7 Dec 2026)

Name **"Where to turn"** and description *"Who oversees AI where you live, and how to challenge a decision made about you by an automated system."* are **approved by owner** and are the only texts added to approved files (content/arms/databases.json `cards` item and group "The consequences"; content/dbviz.json `datasetNames`). Every other text below is **new, published under decision P, for review**. The pages are hidden until the go-live threshold (20 jurisdictions with at least 2 checked routes each), so none of it is visible yet. Source: site/src/content/where-to-turn.json; also the admin texts in admin/src/pages/observatory/WhereToTurnReview.jsx and admin/src/sections.jsx (admin only).

| Key | Text | Status |
|---|---|---|
| `common.titleSuffix` | Where to turn — aipolicy | approved |
| `common.name` | Where to turn | approved |
| `common.description` | Who oversees AI where you live, and how to challenge a decision made about you by an automated system. | approved |
| `common.inDevelopment` | Living database · Checked monthly | new, for review |
| `common.devNote` | A living database: each route is read again from the authority's own pages every month. | new, for review |
| `common.methodologyLink` | How the database is built | new, for review |
| `common.standingNote` | Each route says what the authority's own pages and the law say, on the date they were retrieved. It is not legal advice. The authority itself is the place to ask. | new, for review |
| `common.notReviewed` | Not yet reviewed by a person: published after an independent check against its sources. | new, for review |
| `common.notStated` | not stated | new, for review |
| `common.notStatedNote` | "not stated" means the sources do not address it; it does not mean the answer is no. | new, for review |
| `common.offline` | The database could not be loaded. Please try again later. | new, for review |
| `common.missing` | No route was requested, or it is no longer public. Choose a route from the list. | new, for review |
| `common.toList` | All routes | new, for review |
| `common.empty` | No route has been published yet. | new, for review |
| `explorer.pageTitle` | Where to turn — aipolicy | approved |
| `explorer.title` | Where to turn | approved |
| `explorer.lede` | Who oversees AI where you live, and how to challenge a decision made about you by an automated system. | approved |
| `explorer.description` | Who oversees AI where you live, and how to challenge a decision made about you by an automated system. | approved |
| `explorer.searchLabel` | Search the routes | new, for review |
| `explorer.searchPlaceholder` | Authority, law or country | new, for review |
| `explorer.standingNote` | One route is one place to complain: one country, one kind of decision, one authority. Each route shows the law it rests on in the law's own words. | new, for review |
| `explorer.filters.type` | Kind of authority | new, for review |
| `explorer.filters.area` | Kind of decision | new, for review |
| `explorer.filters.country` | Country | new, for review |
| `explorer.filters.all` | All | new, for review |
| `explorer.columns.route` | Authority | new, for review |
| `explorer.columns.type` | Kind of authority | new, for review |
| `explorer.columns.channel` | How to complain | new, for review |
| `explorer.columns.cost` | Cost | new, for review |
| `explorer.columns.country` | Country | new, for review |
| `explorer.count` | {n} published routes | new, for review |
| `explorer.download` | Download (CSV, Excel, JSON) — open data, no account needed | new, for review |
| `explorer.useTitle` | Use the data | new, for review |
| `explorer.formats.csv` | Download as CSV | new, for review |
| `explorer.formats.xlsx` | Download as Excel | new, for review |
| `explorer.formats.json` | Download as JSON | new, for review |
| `explorer.licenceColumns` | Each row carries two licences: aipolicy's own work (CC BY 4.0) and the terms of the source it quotes. | new, for review |
| `explorer.charts.map` | Where the routes are | new, for review |
| `explorer.charts.mapSub` | Published routes by country; the European Union level is listed on its own. | new, for review |
| `explorer.charts.byType` | Kinds of authority | new, for review |
| `explorer.charts.byTypeSub` | The kind of authority each route leads to. | new, for review |
| `explorer.charts.method` | Each published route is counted once. A country with more routes has more routes recorded, not necessarily more ways to complain. | new, for review |
| `record.title` | Route | new, for review |
| `record.lede` | One place to complain about a decision made by an automated system: the authority, the law, and how to do it. | new, for review |
| `record.authorityHead` | Who to contact | new, for review |
| `record.lawHead` | The law it rests on | new, for review |
| `record.howHead` | How to complain | new, for review |
| `record.fields.authority` | Authority | new, for review |
| `record.fields.authorityOriginal` | Name in the official language | new, for review |
| `record.fields.website` | Website | new, for review |
| `record.fields.type` | Kind of authority | new, for review |
| `record.fields.covers` | What it covers | new, for review |
| `record.fields.areas` | Kinds of decision | new, for review |
| `record.fields.unit` | Region | new, for review |
| `record.fields.right` | Right relied on | new, for review |
| `record.fields.law` | Law | new, for review |
| `record.fields.article` | Article | new, for review |
| `record.fields.lawQuote` | The law's words | new, for review |
| `record.fields.channel` | How to complain | new, for review |
| `record.fields.complaintPage` | Official complaint page | new, for review |
| `record.fields.languages` | Languages accepted | new, for review |
| `record.fields.cost` | Cost | new, for review |
| `record.fields.deadline` | Deadline to complain | new, for review |
| `record.fields.lawyer` | Lawyer needed | new, for review |
| `record.fields.outcomes` | Possible outcomes | new, for review |
| `record.fields.statusAsOf` | Date retrieved | new, for review |
| `record.fields.quote` | Source | new, for review |
| `record.sources` | Sources | new, for review |
| `record.official` | Official source | new, for review |
| `record.licence` | Terms of the source content | new, for review |
| `record.steps` | Steps | new, for review |
| `record.related` | Related records | new, for review |
| `record.changes` | Changes to this route | new, for review |
| `record.correction` | Something wrong or out of date? Write to us through the contact page; corrections are dated and public. | new, for review |
| `methodology.pageTitle` | Methodology — Where to turn — aipolicy | new, for review |
| `methodology.title` | How the database is built | new, for review |
| `methodology.lede` | What one route is, where it comes from, how it is checked, and what it does not say. | new, for review |
| `methodology.sections[0].h` | One route | new, for review |
| `methodology.sections[0].p` | One record is one route: one country or region, one kind of decision, one authority. It names the authority, what it covers, the law the complaint rests on, and how to complain: the channel, the official complaint page, the languages accepted, the cost, the deadline, whether a lawyer is needed and the possible outcomes. | new, for review |
| `methodology.sections[1].h` | Sources | new, for review |
| `methodology.sections[1].p` | Every route comes from public primary sources only: the authority's own pages, the text of the law, official guidance and official registers. Each source is listed with its address and the date it was retrieved. | new, for review |
| `methodology.sections[2].h` | The sources' own words | new, for review |
| `methodology.sections[2].p` | Every field keeps a supporting quote from its source. A field the sources do not address reads "not stated"; it does not mean the answer is no, and it is never guessed. Where a quote was translated, the route says so. | new, for review |
| `methodology.sections[3].h` | Checks and review | new, for review |
| `methodology.sections[3].p` | Each route is checked independently against its sources before it is published. A published route shows that it has not yet been reviewed by a person until a person has reviewed it. A route whose check is uncertain or failed is not published. | new, for review |
| `methodology.sections[4].h` | Not legal advice | new, for review |
| `methodology.sections[4].p` | A route says what the authority's own pages and the law say on the date retrieved. It is not legal advice, and it does not say whether a complaint will succeed. The authority itself is the place to ask. | new, for review |
| `methodology.sections[5].h` | Changes and corrections | new, for review |
| `methodology.sections[5].p` | Every change to a route is kept as a dated version, and the database is archived as dated snapshots. Corrections are dated and public. | new, for review |
| content/arms/databases.json `cards.items.where-to-turn` count/places labels | "routes" · "countries" | new, for review |
| content/dbviz.json `datasetNames.where-to-turn` | "Where to turn" | approved |

Computed counts: once the database is switched on, `{Count}`/`{count}` (lib/database-count.js) read **nine** databases. The Hub entrance sentence "each of its eight databases" (content/hub/ui-register.json, approved 7 Dec 2026) is typed and will need the owner's OK to read "nine" at go-live.


## Phase 2 B — Commitments Tracker (new, for review; 7 Dec 2026)

Name **"Commitments Tracker"** and description *"Every public promise AI companies and governments made about AI safety, broken into single promises, with the evidence of whether it was kept."* are **approved by owner**. The only text added to an approved file is the part label "Commitments Tracker" in content/arms/observatories.json (Frontier AI & Commitments Observatory, shown only while the feature commitmentsTracker is on). Every other text below is **new, published under decision P, for review**. The pages are hidden until the go-live threshold (every promise of the 2023 and 2024 commitments recorded and checked), so none of it is visible yet. Source: site/src/content/commitments-tracker.json; the API methodology rules and the dataset row (api/src/modules/datasets/commitments-tracker/definition.ts, migration 378); admin texts in admin/src/pages/observatory/CommitmentsReview.jsx and admin/src/sections.jsx (admin only).

**For the owner's check (Phase 10 A):** the sentence *"Our research tools include Claude, made by Anthropic, one of the companies we track. Anthropic's records follow the same rules as every other company's, and the independent check reads every Anthropic record, not a sample. (decided 8 Dec 2026, owner decision 3; was: "…follow the same rules and checks as every other company's.")"* (methodology section "Same rules for every company" and API methodology rule `same_rules`).

| Key | Text | Status |
|---|---|---|
| `common.titleSuffix` | Commitments Tracker — aipolicy | approved |
| `common.name` | Commitments Tracker | approved |
| `common.observatory` | Frontier AI & Commitments Observatory | approved |
| `common.observatoriesLabel` | Observatories | approved |
| `common.description` | Every public promise AI companies and governments made about AI safety, broken into single promises, with the evidence of whether it was kept. | approved |
| `common.inDevelopment` | Living dataset · Checked monthly | new, for review |
| `common.devNote` | A living dataset: promises whose check-by date is near are checked first, every month. | new, for review |
| `common.methodologyLink` | How the tracker is built | new, for review |
| `common.standingNote` | Each status says what public primary sources show, on the date assessed. "Not yet assessed" means no evidence has been assessed yet; it does not mean the promise was not kept. | new, for review |
| `common.notReviewed` | Not yet reviewed by a person: published after an independent check against its sources. | new, for review |
| `common.ours` | our summary | new, for review |
| `common.noneStated` | none stated | new, for review |
| `common.notRecorded` | not recorded | new, for review |
| `common.offline` | The tracker could not be loaded. Please try again later. | new, for review |
| `common.missing` | No promise was requested, or it is no longer public. Choose a promise from the list. | new, for review |
| `common.toList` | All promises | new, for review |
| `common.empty` | No promise has been published yet. | new, for review |
| `explorer.pageTitle` | Commitments Tracker — aipolicy | approved |
| `explorer.title` | Commitments Tracker | approved |
| `explorer.lede` | Every public promise AI companies and governments made about AI safety, broken into single promises, with the evidence of whether it was kept. | approved |
| `explorer.description` | Every public promise AI companies and governments made about AI safety, broken into single promises, with the evidence of whether it was kept. | approved |
| `explorer.searchLabel` | Search the promises | new, for review |
| `explorer.searchPlaceholder` | Organisation, instrument or words of the promise | new, for review |
| `explorer.standingNote` | One record is one single promise of one organisation, quoted in its own words, with the evidence of whether it was kept. | new, for review |
| `explorer.filters.status` | Status | new, for review |
| `explorer.filters.topic` | Topic | new, for review |
| `explorer.filters.orgType` | Kind of organisation | new, for review |
| `explorer.filters.instrumentType` | Kind of instrument | new, for review |
| `explorer.filters.country` | Country | new, for review |
| `explorer.filters.all` | All | new, for review |
| `explorer.columns.promise` | Promise | new, for review |
| `explorer.columns.organisation` | Who made it | new, for review |
| `explorer.columns.status` | Status | new, for review |
| `explorer.columns.checkBy` | Check by | new, for review |
| `explorer.columns.country` | Country | new, for review |
| `explorer.count` | {n} published promises | new, for review |
| `explorer.download` | Download (CSV, Excel, JSON) — open data, no account needed | new, for review |
| `explorer.useTitle` | Use the data | new, for review |
| `explorer.formats.csv` | Download as CSV | new, for review |
| `explorer.formats.xlsx` | Download as Excel | new, for review |
| `explorer.formats.json` | Download as JSON | new, for review |
| `explorer.licenceColumns` | Each row carries two licences: aipolicy's own work (CC BY 4.0) and the terms of the source it quotes. | new, for review |
| `explorer.charts.status` | Status of the promises | new, for review |
| `explorer.charts.statusSub` | The status each published promise has today. | new, for review |
| `explorer.charts.topic` | Topics | new, for review |
| `explorer.charts.topicSub` | What the promises are about. | new, for review |
| `explorer.charts.method` | Each published promise is counted once. A status of "not kept" is counted only after a person has accepted it; until then the promise counts as "not yet assessed". | new, for review |
| `record.title` | Promise | new, for review |
| `record.lede` | One single promise: who made it, where, its own words, and the evidence of whether it was kept. | new, for review |
| `record.whoHead` | Who made it, and where | new, for review |
| `record.promiseHead` | The promise | new, for review |
| `record.statusHead` | Was it kept? | new, for review |
| `record.historyHead` | Status history | new, for review |
| `record.historyNote` | Every change of status, dated, with its evidence. | new, for review |
| `record.disputeHead` | Disputed | new, for review |
| `record.fields.organisation` | Who made it | new, for review |
| `record.fields.orgType` | Kind of organisation | new, for review |
| `record.fields.instrument` | Instrument | new, for review |
| `record.fields.instrumentType` | Kind of instrument | new, for review |
| `record.fields.item` | Item | new, for review |
| `record.fields.instrumentDate` | Date of the instrument | new, for review |
| `record.fields.instrumentLink` | Official text | new, for review |
| `record.fields.quote` | In its own words | new, for review |
| `record.fields.summary` | In one line | new, for review |
| `record.fields.topic` | Topic | new, for review |
| `record.fields.due` | Due date | new, for review |
| `record.fields.checkBy` | Check by | new, for review |
| `record.fields.checkByBasis` | What the check-by date is | new, for review |
| `record.fields.keptIf` | What would show it was kept | new, for review |
| `record.fields.status` | Status | new, for review |
| `record.fields.evidence` | Evidence | new, for review |
| `record.fields.evidenceType` | Kind of evidence | new, for review |
| `record.fields.evidenceDate` | Date of the evidence | new, for review |
| `record.fields.assessed` | Date assessed | new, for review |
| `record.fields.extendedFrom` | Original date | new, for review |
| `record.fields.extendedTo` | Later date announced | new, for review |
| `record.fields.announcement` | The announcement | new, for review |
| `record.fields.position` | The organisation's position | new, for review |
| `record.fields.statusAsOf` | Date retrieved | new, for review |
| `record.sources` | Sources | new, for review |
| `record.official` | Official source | new, for review |
| `record.licence` | Terms of the source content | new, for review |
| `record.steps` | Steps | new, for review |
| `record.related` | Related records | new, for review |
| `record.changes` | Changes to this promise | new, for review |
| `record.correction` | Something wrong or out of date? Write to us through the contact page; corrections are dated and public. | new, for review |
| `methodology.pageTitle` | Methodology — Commitments Tracker — aipolicy | new, for review |
| `methodology.title` | How the tracker is built | new, for review |
| `methodology.lede` | What one promise is, where it comes from, how its status is decided, and what a status does not say. | new, for review |
| `methodology.sections[0].h` | One promise | new, for review |
| `methodology.sections[0].p` | One record is one single promise: who made it (a company, a government or an international group), where it was made (a voluntary commitment, a safety framework or a summit declaration, with its date and official link), the promise in its own words, a plain one-line summary marked as ours, its topic and its due date, or "none stated". | new, for review |
| `methodology.sections[1].h` | Sources | new, for review |
| `methodology.sections[1].p` | Every promise links to the official text of its instrument. Its status rests on public primary sources only: the organisation's own reports, official evaluations and regulators' findings. Other trackers and news reports are leads only; they are never cited as the source. | new, for review |
| `methodology.sections[2].h` | Statuses | new, for review |
| `methodology.sections[2].p` | A promise is kept, partly kept, not kept, withdrawn, not yet due, extended, or not yet assessed. With no evidence, the status is "not yet assessed". "Not yet due" means the check-by date has not been reached and there is no evidence yet. "Extended" means the organisation itself announced a later date; both dates are shown with the announcement, and an extended promise is never counted as not kept. | new, for review |
| `methodology.sections[3].h` | "Not kept" | new, for review |
| `methodology.sections[3].p` | "Not kept" needs a primary source that shows it, never an inference. It is shown only after a person has reviewed it; until then the promise shows "not yet assessed". A disputed status is marked as disputed, with the organisation's own position. | new, for review |
| `methodology.sections[4].h` | Check-by date | new, for review |
| `methodology.sections[4].p` | Each promise has a check-by date: the due date it states; otherwise the date by which the organisation said it would report or decide; otherwise "none stated". Promises whose check-by date is near are checked first each month. | new, for review |
| `methodology.sections[5].h` | History | new, for review |
| `methodology.sections[5].p` | Every change of status is kept, dated, with the evidence for it. Every change to a record is kept as a dated version, and the tracker is archived as dated snapshots. Corrections are dated and public. | new, for review |
| `methodology.sections[6].h` | Checks and review | new, for review |
| `methodology.sections[6].p` | Each promise is checked independently against its sources before it is published. A published promise shows that it has not yet been reviewed by a person until a person has reviewed it. A promise whose check is uncertain or failed is not published. | new, for review |
| `methodology.sections[7].h` | Same rules for every company | new, for review |
| `methodology.sections[7].p` | Our research tools include Claude, made by Anthropic, one of the companies we track. Anthropic's records follow the same rules as every other company's, and the independent check reads every Anthropic record, not a sample. (decided 8 Dec 2026, owner decision 3; was: "…follow the same rules and checks as every other company's.") | new, for review |

API methodology rules (`/v1/commitments-tracker/methodology`, new, for review): one_promise, sources, status, history, disputes, review, same_rules (texts in definition.ts). Dataset row (ds_datasets, migration 378): coverage, update policy, licence scope, three limitations (new, for review).

## Phase 2 C — Public AI Procurement Database (new, for review; 7 Dec 2026)

File: `site/src/content/public-procurement.json`. Approved: the name "Public AI Procurement Database" and the description (common.name, common.description, explorer.lede/description/title). Everything else is new, published under decision P for this job, and listed here for review. Pages are hidden until the go-live threshold (docs/PROCUREMENT.md §8).

| Key | Text | Status |
|---|---|---|
| `common.titleSuffix` | Public AI Procurement Database — aipolicy | new, for review |
| `common.name` | Public AI Procurement Database | approved |
| `common.description` | What governments buy: public contracts and tenders for AI systems, linked to the official notice. | approved |
| `common.inDevelopment` | Living database · Searched monthly | new, for review |
| `common.devNote` | A living database: the official portals are searched again every month with the same written search rules. | new, for review |
| `common.methodologyLink` | How the database is built, and the search rules | new, for review |
| `common.standingNote` | Each record says what the official notice says, on the date it was retrieved. A notice is not proof that a system was delivered or used. | new, for review |
| `common.notReviewed` | Not yet reviewed by a person: published after an independent check against its notice. | new, for review |
| `common.notStated` | not stated | new, for review |
| `common.notStatedNote` | "not stated" means the notice does not say; it does not mean none. | new, for review |
| `common.summaryMark` | summary: aipolicy | new, for review |
| `common.offline` | The database could not be loaded. Please try again later. | new, for review |
| `common.missing` | No record was requested, or it is no longer public. Choose a record from the list. | new, for review |
| `common.toList` | All records | new, for review |
| `common.empty` | No record has been published yet. | new, for review |
| `panel.tag` | P | new, for review |
| `panel.kicker` | Living database · Searched monthly | new, for review |
| `panel.figures.records` | Records published | new, for review |
| `panel.figures.countries` | Countries | new, for review |
| `explorer.pageTitle` | Public AI Procurement Database — aipolicy | approved |
| `explorer.title` | Public AI Procurement Database | approved |
| `explorer.lede` | What governments buy: public contracts and tenders for AI systems, linked to the official notice. | approved |
| `explorer.description` | What governments buy: public contracts and tenders for AI systems, linked to the official notice. | approved |
| `explorer.searchLabel` | Search the contracts | new, for review |
| `explorer.searchPlaceholder` | Buyer, supplier or notice | new, for review |
| `explorer.standingNote` | One record is one contract award or tender, as one official notice states it. It counts only when the notice itself describes an AI or automated-decision system; the words that matched are quoted. | new, for review |
| `explorer.filters.kind` | Kind of notice | new, for review |
| `explorer.filters.portal` | Portal | new, for review |
| `explorer.filters.level` | Level of the buyer | new, for review |
| `explorer.filters.country` | Country | new, for review |
| `explorer.filters.all` | All | new, for review |
| `explorer.columns.buyer` | Buyer | new, for review |
| `explorer.columns.kind` | Kind | new, for review |
| `explorer.columns.suppliers` | Supplier(s) | new, for review |
| `explorer.columns.value` | Value as stated | new, for review |
| `explorer.columns.date` | Notice date | new, for review |
| `explorer.columns.country` | Country | new, for review |
| `explorer.count` | {n} published records | new, for review |
| `explorer.download` | Download (CSV, Excel, JSON) — open data, no account needed | new, for review |
| `explorer.useTitle` | Use the data | new, for review |
| `explorer.formats.csv` | Download as CSV | new, for review |
| `explorer.formats.xlsx` | Download as Excel | new, for review |
| `explorer.formats.json` | Download as JSON | new, for review |
| `explorer.licenceColumns` | Each row carries two licences: aipolicy's own work (CC BY 4.0) and the terms of the portal it quotes. | new, for review |
| `explorer.charts.map` | Where the buyers are | new, for review |
| `explorer.charts.mapSub` | Published records by the buyer's country; EU institutions are listed on their own. | new, for review |
| `explorer.charts.byKind` | Awards and tenders | new, for review |
| `explorer.charts.byKindSub` | Contract awards and open tenders among the published records. | new, for review |
| `explorer.charts.method` | Each published record is counted once. Values are not added up: notices state different kinds of value (estimated, awarded, ceiling) in different currencies. | new, for review |
| `record.title` | Contract | new, for review |
| `record.lede` | One public contract award or tender for an AI system, as the official notice states it. | new, for review |
| `record.buyerHead` | Who bought it | new, for review |
| `record.whatHead` | What was bought | new, for review |
| `record.moneyHead` | Money and process | new, for review |
| `record.idHead` | The official notice | new, for review |
| `record.registerHead` | In the Global Algorithm Register | new, for review |
| `record.fields.buyer` | Buyer | new, for review |
| `record.fields.level` | Level of the buyer | new, for review |
| `record.fields.levelStated` | Kind of buyer (notice's words) | new, for review |
| `record.fields.suppliers` | Supplier(s) | new, for review |
| `record.fields.purpose` | Purpose (from the notice) | new, for review |
| `record.fields.summary` | In plain words | new, for review |
| `record.fields.whyAi` | Why it counts as AI (the notice's words) | new, for review |
| `record.fields.value` | Value | new, for review |
| `record.fields.valueLabel` | What the value is | new, for review |
| `record.fields.procedure` | Procedure | new, for review |
| `record.fields.noticeDate` | Notice date | new, for review |
| `record.fields.awardDate` | Award date | new, for review |
| `record.fields.period` | Contract period | new, for review |
| `record.fields.noticeId` | Notice id | new, for review |
| `record.fields.notice` | Official notice | new, for review |
| `record.fields.portal` | Portal | new, for review |
| `record.fields.kind` | Kind of notice | new, for review |
| `record.fields.codes` | Classification codes (as stated) | new, for review |
| `record.fields.related` | Related notices | new, for review |
| `record.fields.rules` | Found with search rules | new, for review |
| `record.fields.statusAsOf` | Date retrieved | new, for review |
| `record.registerLink` | The same system in the Global Algorithm Register | new, for review |
| `record.sources` | Sources | new, for review |
| `record.official` | Official source | new, for review |
| `record.licence` | Terms of the source content | new, for review |
| `record.related` | Related records | new, for review |
| `record.changes` | Changes to this record | new, for review |
| `record.correction` | Something wrong or out of date? Write to us through the contact page; corrections are dated and public. | new, for review |
| `methodology.pageTitle` | Methodology — Public AI Procurement Database — aipolicy | new, for review |
| `methodology.title` | How the database is built | new, for review |
| `methodology.lede` | What one record is, how notices are found, when a notice counts as AI, how it is checked, and the search rules themselves. | new, for review |
| `methodology.sections[0].h` | One record | new, for review |
| `methodology.sections[0].p` | One record is one contract award or one tender, as one official notice states it. It names the buyer, the supplier or suppliers, the purpose in the notice's own words, the value and currency as stated, the procedure and its dates, the official notice id and link, and the classification codes as stated. | new, for review |
| `methodology.sections[1].h` | Where the notices come from | new, for review |
| `methodology.sections[1].p` | Only the official public portals: Tenders Electronic Daily for the European Union, SAM.gov and USAspending for the United States federal government, and Contracts Finder and Find a Tender for the United Kingdom. Every record links to its official notice. Other trackers and news are never the source. | new, for review |
| `methodology.sections[2].h` | When a notice counts as AI | new, for review |
| `methodology.sections[2].p` | A notice counts only when the notice itself describes what is bought as an AI or automated-decision system, or as a service to build, supply, run, test or evaluate one. The words that matched are quoted in the record. Generic IT, products called smart or digital without AI words, and notices that mention AI only in passing are excluded. | new, for review |
| `methodology.sections[3].h` | Written search rules | new, for review |
| `methodology.sections[3].p` | Notices are found with written search rules: keyword lists in the language of the notice, together with classification codes such as the CPV families 48000000 (software) and 72000000 (IT services). The rules were written before the search, are published below, and are changed only by a new, dated version that says why. | new, for review |
| `methodology.sections[4].h` | The notice's own words | new, for review |
| `methodology.sections[4].p` | Every field is as the notice states it. A field the notice does not address reads "not stated"; it is never guessed. The plain summary is ours and is marked "summary: aipolicy". Values are shown as stated and are not converted or added up. | new, for review |
| `methodology.sections[5].h` | Checks and review | new, for review |
| `methodology.sections[5].p` | Each record is checked independently against its notice before it is published. A published record shows that it has not yet been reviewed by a person until a person has reviewed it. A record whose check is uncertain or failed is not published. | new, for review |
| `methodology.sections[6].h` | Link to the Global Algorithm Register | new, for review |
| `methodology.sections[6].p` | Where the same system is in the Global Algorithm Register, the record links to that entry. A record without a link says nothing about whether the system is registered. | new, for review |
| `methodology.sections[7].h` | What it does not say | new, for review |
| `methodology.sections[7].p` | A notice is not proof that a system was delivered, used or worked as described. Not every public purchase of AI is published as a notice, and a purchase described in other words is not found by the search rules. | new, for review |
| `methodology.sections[8].h` | Changes and corrections | new, for review |
| `methodology.sections[8].p` | Every change to a record is kept as a dated version, and the database is archived as dated snapshots. Corrections are dated and public. | new, for review |
| `methodology.rulesTitle` | The search rules | new, for review |
| `methodology.rulesLede` | Each version was written before the search it governs. A later change is a new version, with the date and the reason. | new, for review |
| `methodology.rulesLabels.portals` | Portals | new, for review |
| `methodology.rulesLabels.period` | Period | new, for review |
| `methodology.rulesLabels.kinds` | Notices | new, for review |
| `methodology.rulesLabels.terms` | Keywords | new, for review |
| `methodology.rulesLabels.codes` | Classification codes | new, for review |
| `methodology.rulesLabels.steps` | How the rules are applied | new, for review |
| `methodology.rulesLabels.written` | Written | new, for review |
| `methodology.rulesLabels.changes` | Changes to the rules | new, for review |
| `methodology.rulesLabels.noChanges` | No change yet. | new, for review |

The search rules themselves (`methodology.searchRules`: UK-1, EU-1, US-1 — portals, period, keyword lists per notice language, codes, steps) are published on the method page as written in docs/PROCUREMENT.md §3 (new, for review; the non-English keyword lists of EU-1 are to be checked by a native-language or Fable translation check before the EU search runs).
API methodology rules (`/v1/public-procurement/methodology`, new, for review): one_notice, counts_as_ai, search_rules, sources, not_stated, review (texts in api/src/modules/datasets/public-procurement/definition.ts). Dataset row (ds_datasets, migration 379): coverage, update policy, licence scope, three limitations (new, for review).
Rule-change log (`methodology.rulesChanges[0]`, new, for review): UK-2 of 7 Dec 2026 — the nine clarifications made during the first UK search (also `methodology.searchRules` UK-2 steps 5–12), from api/data/research-2026-12/procurement/SEARCH-RULES-batch1.md.
Admin texts (not public): admin/src/pages/observatory/ProcurementReview.jsx, admin/src/sections.jsx (publicProcurement).

## Phase 4 — monthly updates, Over time, aipolicy updates (new, published under decision P; 7 Dec 2026)

### Over time (website and app: database and observatory pages; `site/src/content/dbviz.json` → `overTime`)
- `title`: Over time
- `intro`: Month by month, counted from published records only. Shown once a series has at least three monthly points.
- `currencyTitle`: {label} ({currency})
- `month`: Month
- `method`: “When it happened” counts records by the date of the event; it can change when older records are found or a record is withdrawn. “What our record shows each month” is what the published dataset held at the end of each month; earlier months are never rewritten, and a withdrawal is noted below. More records reflect what has been published and collected, not how often something happens.
- `csv`: Download these series (CSV)
- `window`: The chart shows the latest {n} months. The table and the CSV hold every month from {from}, the earliest date our records state.

### Series kinds (API `api/src/modules/series/index.ts`, shown as the chart tag and in "How this is counted")
- Labels: a: 'When it happened', b: 'What our record shows each month'
- Note a: 'Counted by the date the official source gives for the event. Records without a stated date are not counted. Recounted every month from published records, so a record withdrawn after review drops out.',
- Note b: 'Counted from our published records at each monthly snapshot. Starts with the first snapshot and is never backfilled; a past month keeps the count it had.',

### Series titles
- Laws and standards adopted (kind a)
- Laws and standards entering into force (kind a)
- Published records (kind b)
- Deadlines on the state falling due (kind a)
- Competent authorities for AI designated in law (kind a)
- Standards adopted or recognised (effective date) (kind a)
- Jurisdictions with a competent authority designated in law (kind b)
- Standards adoptions recorded (kind b)
- Duties on the state recorded (kind b)
- Systems put into use (start date stated by the register) (kind a)
- Impact assessments published (kind a)
- Systems listed (kind b)
- Systems withdrawn by their register (kind b)
- Evaluations published (kind a)
- Evaluations recorded (kind b)
- Documented cases (kind a)
- Cases recorded (kind b)
- Decisions (kind a)
- Decisions with a fine (kind a)
- Fines (amount as stated) (kind a)
- Actions recorded (kind b)
- Remedy routes by the outcome they can give (kind b)
- Routes (kind b)
- Contracts and tenders (kind a)
- Contract value (as stated) (kind a)
- Contracts and tenders recorded (kind b)
- Promises made (date of the instrument) (kind a)
- Promises by status (kind b)
- Published records, per tracker (observatories, kind b)

### News: category and article page (`site/src/content/news/ui.json` → `article`; migration 380)
- Category name: aipolicy update
- Category description: Short notes on what changed in aipolicy's own records: a database going live, the monthly round-up, a promise reaching a status, a bill moving a stage, a correction. Facts from our published records only, each linked.
- `updateShort`: aipolicy update: written from our own records, no AI
- `disclosureUpdate`: This is an aipolicy update: a short article written from a fixed template when one of our databases changes. No AI wrote it; every figure in it comes from the published records and was checked against them automatically before publication. Records published under our monthly update are marked "not individually reviewed" until a person accepts them.
- `updateLinksTitle`: In the databases
- `updateLinksIntro`: The records this update is about.

### Update article templates (`api/src/news/update-articles.ts`; headline / standfirst / paragraphs per kind, fixed)
- `roundup`: Monthly round-up: "New in our records this month"
- `launch`: A database, observatory view or tool goes live
- `index_edition`: A new edition of the AI Accountability Index
- `promise_status`: A promise reaches a status (kept, extended; "not kept" only after the owner accepts it)
- `bill_stage`: A followed bill moves a stage (passed a chamber, enacted, dropped)
- `correction`: A public correction that changes a figure or date people may have used
- Full template text: see TEMPLATES in the file; each ends with these fixed sentences:
  - sources: 'Every record links to its official primary source, with the date it was retrieved.',
  - label: 'Records published after the independent source check, and not yet reviewed by a person, carry that label on their page until they are reviewed.',
  - corrections: 'If we correct a record, the change is listed on our public Corrections page.',
  - method: 'This note was written from a fixed template using only our published records; it is not reporting on outside events.',

## Phase 6 — aipolicy AI Accountability Index (new, for review; 7 Dec 2026)
Source: `site/src/content/accountability-index.json` (pages `/research/index/`, `/research/index/jurisdiction/`,
`/research/index/method/`, the featured card and jump link on Research & Analysis). The name ("aipolicy AI Accountability
Index") and the question ("When AI is used on people here, can it be seen, tested, challenged and corrected?") are
APPROVED (prompt). Everything below is new under decision P and is not visible: the pages are hidden until the owner
publishes the first edition. Indicator names, questions and coding rules shown on the method page come from
`api/src/modules/accountability-index/indicators.ts` (listed in `docs/INDEX-METHOD.md` §9).
- Contact form topic (`ContactPage.jsx`, shown only with the index): "Challenge a score (AI Accountability Index)".

- `label`: Pilot edition
- `titleSuffix`: aipolicy AI Accountability Index
- `crumb.label`: Research & Analysis
- `crumb.href`: /research/
- `featured.eyebrow`: Featured
- `featured.text`: A composite index computed only from aipolicy's own published records. Every score links to the records behind it.
- `featured.cta`: Open the index
- `jumpLabel`: Accountability Index
- `page.pageTitle`: aipolicy AI Accountability Index
- `page.description`: When AI is used on people here, can it be seen, tested, challenged and corrected? A pilot index computed only from aipolicy's published records, with every score linked to its evidence.
- `page.lede`: Six pillars, equal weight: rules, rules in practice, visible systems, tested systems, enforcement and redress. Computed only from aipolicy's own published records; every score links down to the indicator and the records behind it. Built for peer review.
- `page.standingNote`: Pilot edition. A jurisdiction is scored only when at least 80% of the indicators in every pillar are recorded; otherwise it shows "not yet scored" with what is missing. Missing data never counts as zero. Ranks are shown as ranges because they change with reasonable choices of weights and aggregation.
- `page.incidentsNote`: Incidents are context, never part of the score: more documented incidents often reflect more transparency, so no jurisdiction is marked down for them.
- `page.mapTitle`: Where the index is scored
- `page.mapSub`: Scored jurisdictions are shaded; the others are not yet scored.
- `page.mapYes`: Scored
- `page.mapNo`: Not yet scored
- `page.tableTitle`: Scores
- `page.usStatesTitle`: US states (separate table)
- `page.columns.jurisdiction`: Jurisdiction
- `page.columns.score`: Score (0–100)
- `page.columns.rank`: Rank range
- `page.columns.gap`: Paper vs practice
- `page.columns.coverage`: Indicators recorded
- `page.notScored`: not yet scored
- `page.gapHelp`: Paper vs practice: pillar 1 (Rules) minus the average of pillars 2 to 6. A large positive number means the rules on paper are ahead of what can be seen in practice.
- `page.changesTitle`: What changed this month and why
- `page.noChanges`: No change since the last edition.
- `page.downloadsTitle`: Downloads
- `page.csv`: All indicators and scores (CSV)
- `page.xlsx`: All indicators, scores and evidence (Excel)
- `page.historyTitle`: Version history
- `page.correctionsTitle`: Corrections
- `page.noCorrections`: No corrections so far.
- `page.challenge`: Challenge a score
- `page.challengeText`: If you think a score or an indicator is wrong, tell us with the record or official source that shows it. Accepted challenges are corrected and listed here with their date.
- `page.methodLink`: How the index is built
- `page.loading`: Loading the index…
- `page.unavailable`: The index could not be loaded. Please try again later.
- `jurisdiction.pageTitle`: Jurisdiction — aipolicy AI Accountability Index
- `jurisdiction.pillarsTitle`: The six pillars
- `jurisdiction.indicatorsTitle`: Indicators and the records behind them
- `jurisdiction.notRecorded`: not recorded
- `jurisdiction.records`: records
- `jurisdiction.officialSource`: official source
- `jurisdiction.overTimeTitle`: Changes over time
- `jurisdiction.overTimeNote`: What our record shows each month: the score of each published edition. A past month is never rewritten.
- `jurisdiction.missingTitle`: Not yet scored: what is missing
- `jurisdiction.back`: All jurisdictions
- `method.pageTitle`: Method — aipolicy AI Accountability Index
- `method.title`: How the index is built
- `method.lede`: The method follows the OECD/JRC Handbook on Constructing Composite Indicators: indicators on a common scale, equal-weight aggregation of six pillars, and published robustness and sensitivity checks. Built for peer review; not audited.
- `method.sections.0.h`: What it measures
- `method.sections.0.p`: When AI is used on people in a jurisdiction, can it be seen, tested, challenged and corrected? The unit is a jurisdiction: a country, the European Union as its own unit, and US states in a separate table.
- `method.sections.1.h`: Only our own published records
- `method.sections.1.p`: Every indicator is coded from records aipolicy has published in its databases, each resting on an official primary source. A record that is unpublished after review drops out at the next edition, and the change is listed. Records of a database whose public pages are not live yet are not used.
- `method.sections.2.h`: Indicators
- `method.sections.2.p`: Each indicator is a yes/no or a level between 0 and 1, never a raw count that favours big countries. A "no" needs a published record that shows the absence: a law coded article by article that does not contain the provision, a duty whose deadline passed with no official notice found, an official search that found no register, or an official source stating it. For what can be seen in practice, a recorded search that found nothing also counts as 0. Anything else is "not recorded".
- `method.sections.3.h`: Missing data
- `method.sections.3.p`: "Not recorded" never counts as zero. A pillar score is the average of the indicators that are recorded. A jurisdiction is scored only when at least 80% of the indicators in every pillar are recorded; otherwise it shows "not yet scored" with what is missing. The threshold is not lowered to reach a number of jurisdictions.
- `method.sections.4.h`: Scores
- `method.sections.4.p`: Pillar scores run from 0 to 100. The index is the equal-weight average of the six pillars. The paper-vs-practice gap is pillar 1 (Rules) minus the average of pillars 2 to 6, shown as its own figure.
- `method.sections.5.h`: Robustness
- `method.sections.5.p`: Ranks are recomputed under alternative weightings (Rules at half weight; visible and tested systems at double weight; enforcement and redress at double weight; each pillar left out in turn) and two aggregation methods (arithmetic and geometric mean). Each jurisdiction's rank is published as the range it takes across these checks, for example "between 4th and 7th". How well the indicators of each pillar hang together is reported as Cronbach's alpha.
- `method.sections.6.h`: Incidents
- `method.sections.6.p`: Incidents are context, never part of the score: more documented incidents often reflect more transparency, so no jurisdiction is marked down for them.
- `method.sections.7.h`: Editions and updates
- `method.sections.7.p`: The index is recomputed after every approved monthly update and kept as a dated, versioned edition. Its scores form a time series per jurisdiction (what our record shows each month; a past month is never rewritten). Each edition lists what changed and why. It is labelled "Pilot edition" until a full annual edition is published.
- `method.sections.8.h`: Corrections and right of reply
- `method.sections.8.p`: Anyone can challenge a score through the contact form ("Challenge a score"). Accepted challenges are corrected and listed publicly with their date.
- `method.sections.9.h`: Independence
- `method.sections.9.p`: aipolicy Advisory never advises any government on its own score in this index.
- `method.indicatorsTitle`: Every indicator and its coding rule
- `method.columns.id`: Indicator
- `method.columns.rule`: Coding rule
- `method.columns.source`: Source database
- `method.columns.missing`: When not recorded

## Phase 9 — Look up a public office and charts others can embed (new, for review; 8 Dec 2026)

Tool name (working name for "Was an algorithm used on me?"): **Look up a public office**. Both features are off (switches `officeLookup`, `chartEmbeds`); nothing below is public yet.

### Look up a public office (`site/src/content/office-lookup.json`)
- `common.name`: Look up a public office
- `common.titleSuffix`: Look up a public office — aipolicy
- `common.description`: Find a public office and see which automated systems it has published, your rights regarding decisions about you, where to complain, and a letter to ask the office for information.
- `common.eyebrow`: Global Algorithm Register · Updated monthly
- `common.standingNote`: Every statement on these pages comes from a published record with its source. It is not legal advice.
- `common.offline`: The office could not be loaded. Please try again later.
- `common.notFound`: This office is not in the published index.
- `common.notStated`: not stated
- `common.notRecorded`: not recorded
- `search.label`: Look up a public office
- `search.placeholder`: Office name, abbreviation or place (for example: tax office, BAZG, Utrecht)
- `search.country`: Country
- `search.anyCountry`: All countries
- `search.hint`: Accents, letter case and small typos are ignored. You can type the name in any official language, an abbreviation or part of the name.
- `search.privacy`: Your search runs in your own browser. It is never sent to us or stored. We do not use your location.
- `search.results`: {n} offices
- `search.none`: No office in the published index matches. Try part of the name, another language or the abbreviation.
- `search.systems`: {n} published systems
- `search.system`: 1 published system
- `search.browse`: Browse by country
- `search.browseIntro`: Choose a country, then the level of government and the region. Lists are alphabetical.
- `search.levels.supranational`: Supranational
- `search.levels.national`: National
- `search.levels.regional`: Regional (state, province, canton, region)
- `search.levels.local`: Local (city, municipality)
- `search.levels.other_public`: Other public bodies
- `search.noRegion`: Without a region
- `office.published`: What this office has published
- `office.publishedIntro`: Automated systems this office or its government has listed in an official register, with the register's own description.
- `office.noneListed`: No system of this office is in the registers our sources cover.
- `office.policyArea`: Policy area
- `office.role`: Role in decisions
- `office.status`: Status
- `office.register`: Source register
- `office.entry`: Official entry
- `office.checked`: Last checked
- `office.added`: Added in {month}
- `office.withdrawn`: Withdrawn from its register on {date}
- `office.englishName`: English name (aipolicy's summary)
- `office.withheld`: Some codes are not shown: a code assigned only by our keyword rules is published only after a person has checked it.
- `office.tellsTitle`: What this does and does not tell you
- `office.tells.0`: This is what the office or its government has published.
- `office.tells.1`: If a system is not listed, that does not mean it is not used.
- `office.tells.2`: Publishing a list is itself a form of transparency: an office that lists systems is not shown as worse than one that lists none.
- `office.coverage`: Our sources cover these levels of government in {country}: {levels}.
- `office.coverageNone`: no list found in our sources
- `office.coverageChecked`: no list on the official site, checked on {date}
- `office.coverageSources`: Registers used
- `office.rightsTitle`: Your rights here
- `office.rightsIntro`: Taken from the checked routes of Where to turn for {country} and this level of government, with the law and its own words.
- `office.rightsNone`: We have not yet checked the rights that apply here.
- `office.rightsDpa`: The data protection authority listed in Where to turn: {authority}.
- `office.rightsRegional`: This is a regional or local office: the rules of its region apply, which are separate from the national rules.
- `office.law`: Law
- `office.article`: Article
- `office.quote`: The law's words
- `office.complainTitle`: Where to complain
- `office.channel`: How
- `office.cost`: Cost
- `office.deadline`: Deadline
- `office.lawyer`: Lawyer needed
- `office.complaintPage`: Official complaint page
- `office.notReviewed`: Not yet reviewed by a person: published after an independent check against its sources.
- `office.contactTitle`: Contacting the office
- `office.contactPage`: Official contact page
- `office.website`: Official website
- `office.contactNone`: We have not recorded the office's official contact page. Use the official entry of a system above or the office's own website.
- `office.parent`: Part of
- `office.level`: Level of government
- `office.region`: Region
- `office.aka`: Also written as
- `office.abbreviations`: Abbreviations
- `office.howTitle`: How we know this
- `office.howSystems`: Published systems: the Global Algorithm Register, built from official registers (index rebuilt on {date}).
- `office.howRights`: Rights and where to complain: Where to turn (routes checked against the authorities' own pages and the law, latest {date}).
- `office.howRightsNone`: Rights and where to complain: no checked route of Where to turn for this office yet.
- `office.howLetter`: The letter: {law}, checked against the law's text on {date}.
- `office.glossary`: Terms such as "automated decision" and "profiling" are explained in the glossary.
- `letter.title`: Ask the office for information
- `letter.intro`: A letter that asks the office for the information the law gives you a right to. It asks; it does not say that a system was used on you.
- `letter.none`: A letter for this place has not been checked yet. The rights and routes above still apply.
- `letter.privacy`: The letter is put together in your browser. Your name and address are never sent to us or stored. Print it or copy it.
- `letter.name`: Your name
- `letter.address`: Your address
- `letter.officeAddress`: The office's postal address
- `letter.reference`: A reference, if you have one (for example a case number)
- `letter.language`: Language
- `letter.official`: Official language: send this version
- `letter.readingAid`: For your understanding; send the official-language version
- `letter.basis`: Legal basis
- `letter.copy`: Copy the letter
- `letter.copied`: Copied
- `letter.print`: Print
- `letter.checked`: Checked against {law}, {articles}, version of {version}, on {date}.
- `letter.notAdvice`: This is not legal advice.
- `home.title`: Look up a public office
- `home.text`: Find a public office and see which automated systems it has published, your rights and where to complain.
- `home.cta`: Look up an office
- `header.label`: Look up an office
- `header.href`: /public-offices/
- `registerBox.title`: Look up a public office
- `registerBox.text`: Type the name of an office, city or agency to see its published systems, your rights and where to complain.

### Charts others can embed (`site/src/content/embeds.json`)
- `button`: Embed
- `panelTitle`: Embed this chart
- `fixed`: Fixed at this edition
- `fixedNote`: Never changes: your page always shows what you saw today ({edition}).
- `fixedNotAvailable`: This chart is recounted from the sources' dates each month, so it can only be embedded as "always latest".
- `latest`: Always latest
- `latestNote`: Updates with each monthly update.
- `code`: Code to paste
- `copy`: Copy the code
- `copied`: Copied
- `png`: Download PNG
- `svg`: Download SVG
- `credit`: Credit line
- `creditTemplate`: Source: aipolicy, {dataset}, data as of {date}{licence}, aipolicy.ai
- `help`: How embedding works
- `unpublished`: This chart is no longer published.
- `unpublishedLink`: See the current figures on aipolicy
- `loading`: Loading the chart…
- `counts`: What it counts
- `dataDate`: Data as of
- `table`: Table view
- `month`: Month
- `back`: Open on aipolicy
- `noscript`: The chart as an image.
- `page.title`: Use our charts
- `page.lede`: You can put aipolicy's charts on your own site. Each one carries its source, the date of its data and a link back.
- `page.sections.0.h`: Two choices
- `page.sections.0.p`: "Fixed at this edition" never changes: an article published today keeps showing what its author saw. It is offered for charts whose past months are never recounted. "Always latest" updates with each monthly update; if the chart is no longer published (for example because too few records remain), it says so and links back, instead of showing old or partial numbers.
- `page.sections.1.h`: The credit line
- `page.sections.1.p`: Every embedded chart shows the credit line "Source: aipolicy, [database], data as of [date], aipolicy.ai". Please keep it, also under a downloaded image.
- `page.sections.2.h`: Privacy
- `page.sections.2.p`: Embedded charts set no cookies and track no one. We count how often each chart is loaded and on which website domain, nothing else.
- `page.sections.3.h`: Accessibility
- `page.sections.3.p`: Each embedded chart has a table view with every value, works from 300 pixels wide, in light and dark mode, and shows a plain image when JavaScript is off.

### Embed page (`api/src/modules/embeds/page.ts`, fixed)
- Credit line: Source: aipolicy, <dataset>, data as of <date>, aipolicy.ai (a licence is added only after the owner decides)
- No longer published: This chart is no longer published.

## Phase 10 — Follow the big debates (bills step by step, compare proposals, debates, key texts)

All new wording is in `site/src/content/debates.json` (one file, sections `common`, `bills`, `compare`, `keyText`,
`debates`, `commitments`). Nothing in approved page copy was changed. Please approve or edit:

- **Review label** (`common.reviewNote`): Published after an independent check against the official sources. Not yet
  reviewed by a person.
- **Neutrality line** (`common.noSide`): aipolicy takes no side in this debate.
- **Bills step by step** (`bills.*`): title, lede, the seven stage names (introduced, in committee, passed first
  chamber, passed second chamber, final text agreed, signed or enacted, in force), the two side states (attached to
  another bill, dropped), "Every step on the record", "Changes to this record", the unconfirmed-attachment note, and
  the method line.
- **Compare proposals** (`compare.*`): title, lede, "How to read this table" text, the cell values Yes / Partly / No /
  Not addressed / Not yet researched, "The text was read; it does not address this.", the CSV and embed labels, the
  held-rows note ("Rows whose sources we could not yet read are not shown until they can be checked.").
- **Disclosure** (`compare.disclosure`, also on key-text cards that name Anthropic): the same disclosure line already
  approved for the Commitments methodology in Phase 2 B (our research tools include Claude, made by Anthropic).
- **Key text cards** (`keyText.*`): What it proposes / What is new / What has actually been done / Figures to get
  right; footer "Summary by aipolicy. The original text is the authority."
- **Debate pages** (`debates.*`, hidden until 4 pages are complete and pass the balance check): The question / What
  has actually happened / Positions on record (named organisations and office-holders only, ordered by date) / No
  statement on record found / What's next / No scheduled event found in official calendars.
- **Commitments "Due soon"** (`commitments.*`, on the Commitments Tracker, which stays hidden): Due soon / Recently
  checked / check-by date passed, not yet assessed / extended to / None at the moment.
- **Parts labels** (`site/src/content/arms/databases.json`, `observatories.json`): "Bills step by step", "Compare
  proposals" (AI Law & Standards Database and Frontier AI & Commitments Observatory), "Where the debates stand" (AI
  Policy Pipeline Observatory; shown only when the debate pages are on).
- **Compare embed:** the credit line follows the Phase 9 embed page; no licence until the owner decides (the embed code
  box appears only when `chartEmbeds` is on).

## Phase 7 — the "how aipolicy is built" drawings and the intro film (published under decision P; 8 Dec 2026)

Written counts and labels brought in line with the 8 + 4 regrouping (old → new):
- `site/src/content/architecture.json` arms[Observatories].text: "Six monitoring products on how AI develops: frontier AI, safety, risk, geopolitics, socioeconomic impact and research." → "Four observatories on how AI develops: frontier AI and commitments, the policy pipeline, safety and risk, and AI and society." (shown in the Blueprint list form and on the home page's four arms).
- `architecture.json` armTips.observatories: "Six monitoring products on how AI develops, each with its own trackers." → "Four observatories on how AI develops, each a view over the same records."
- `architecture.json` armTips.databases: "Open, sourced databases in subject groups: laws and rules, AI in government, oversight and enforcement, harm and remedy." → "Open, sourced databases in four groups: the rules, the systems, the harms and the consequences."
- `architecture.json` arms[Databases].groups: "Laws and rules", "AI in government", "Oversight and enforcement", "Harm and remedy" → "The rules", "The systems", "The harms", "The consequences" (the approved group headings; anchors #db-rules … #db-consequences).
- Blueprint database count: now counts the databases as grouped on the Databases page (a merged database once; a switched-off one not at all). Before, it added the Provision Matrix as a separate database.
- Code comments in `components/hub/HubEntrance.jsx` ("six databases") updated; the Changelog's historical entries are left as written.

Intro film, version 4 (`design/film/source/intro-v3.html`, `film-beats.json`; captions repeat these exactly):
- Brand and end cards: "Fair AI, for all." then "Safe AI, for all." (only the red word changes; owner, 7 Dec 2026). Captions: "Fair and safe AI, for all."
- How it is built 3 of 4: "Every later change is approved by a person. / Corrections are public and dated." → "Every record passes a review gate. / What fails is held for review. Corrections are public and dated." (decision P: auto-published records are not approved by a person first). In the drawing: "A PERSON APPROVES" → "WHAT FAILS IS HELD"; follow-one-record step 4 "A person approves" → "Passes the review gate".
- Databases: "Ten databases, in four subject groups." / "Nine databases, in four subject groups." → "{Eight|Seven} databases, in four groups." (the number of databases shown in that variant: seven before launch, while the Bias Registry is hidden), then the approved names in the four approved groups, with "Compare proposals" under the AI Law & Standards Database. Record close-up label: "AI Enforcement & Litigation Tracker · one record".
- Observatories: heading "Watching how AI itself, and its effects, are changing." → "Watching how AI, and its effects, are changing."; "Six observatories. Each follows one field." → "Four observatories, each a view over the same records."; the four approved names with their approved one-liners. Close-up kicker "02 · Observatories · AI security" → "02 · Observatories · AI Safety & Risk"; card label "AI Risk Intelligence · key question" → "AI Safety & Risk Observatory · key question".
- Research & Analysis: "Four data tools. No AI. No ranking." → "No AI. No ranking."; list groups "Library" (Research library, AI Research Intelligence), "Data tools" (Compare jurisdictions, Timeline, Trends, Signals), "Research Lab" / "Built-in experiments" (launch only).
- Chapter "What you can use" → "For you": "Search. Compare. Cite. Download." → "Search. Cite. Download."; list "Use the records" (Search, Cite, Download, Open API); launch only: "Report AI bias" / "Anonymous, with consent for each use", "Ask aipolicy" / "Answers from the published records, each cited". Removed: the four use cards and "Who it is for" (not in the owner's chapter list).
- Removed from the cuts (kept in the source): the Provision Matrix close-ups ("Many trackers tell you a law exists." / "20 AI laws, read against 31 questions.") and the observatory chart ("Key questions, answered with charts."): close-ups only where the owner listed them.
- Ready, not shown (their features are off): "Was an algorithm used on me?" / "Find an office, see what it published, know your rights." / card "Look up a public office" with "What the office published about its automated systems, and the routes to challenge a decision." and the typed search "Agency name or city"; the app chapter (approved `app-promo.json` texts, QR to aipolicy.ai/get-app/) appears only with a current app version.

## Phase 8 — In numbers and risk profiles (new wording, published under decision P; 8 Dec 2026)

All new texts are in `site/src/content/in-numbers.json` (no existing approved copy changed). Main lines:
- Block title "In numbers"; "Records in our database, as of {date}. The figures describe our record, not the world."
- "{n} of these {total} records ({pct}%) are published and not yet reviewed by a person; they are counted."
- "Our research of this database is complete back to {date}. Earlier years may be missing records." / "Our research of past years is not complete yet: counts for earlier years describe what we have recorded so far, not every year's full output".
- "Percentages are shown only when the base is at least 20 records; below that the counts are shown." "One record can count in several rows, so the rows do not add up to the total." "Not counted, and why". "Download this chart's numbers (CSV)".
- Chart titles and category labels come from the existing vocabularies (status groups, risk categories, record types).
- Risk profiles (hidden until a profile passes its check): "Risk profiles"; "Each profile follows one kind of AI risk through the accountability chain: …"; the seven step titles ("Harm: documented cases", "Harm: risks developers state", "Rules: laws and standards that address it", "Rules: whether they are applied", "Testing: evaluations and audits", "Enforcement: what regulators and courts did", "Remedy: routes for the people affected"); "Where the chain stops, in our database"; "The gap describes our record, not the world. A missing law in a jurisdiction we have not researched is "not covered", never "no law". …"; "Risk profiles show what is recorded. They do not rank risks or say how dangerous a risk is."; link from the observatory "Risk profiles: each risk through the accountability chain".

## Phase 8 B — design-pass and Phase 6 check fixes (new wording, published under decision P; 8 Dec 2026)

No approved copy changed. New or shortened texts:
- `site/src/content/office-lookup.json` eyebrow: "Global Algorithm Register · Updated monthly" → "Updated monthly" (the register's name already heads the page; design pass #41).
- "In numbers" → Rules in practice, "Not counted, and why" (new line, shown while no confirmed GOV-INS-01 observation exists): "Jurisdictions with a competent authority for AI designated in law: no confirmed observation of this indicator is recorded yet, so a count would show an empty field as 0."
- Accountability Index coding rules (`indicators.ts`, method page and `docs/INDEX-METHOD.md` §9): "a recorded search with no evidence found 0" removed from V3, V4, V5, T1, T2, E1, E3, D1, D4, with the added sentence "A recorded search with no evidence found is not recorded until the owner decides how it counts."; source label "…: a recorded search with no evidence found (not recorded until the owner decides)". New rule texts for V1 (register found with an official address, national/supranational/union level), V2 (only registers whose source lists an impact-assessment field), P2 ("partly" without a delivery date not counted) and E1 (decision = final decision, settlement or decision under appeal).
- Accountability Index CSV column "rank" → "central_rank_see_range".
- Commitments "Due soon": "Show {n} more" / "Show fewer" reuse the existing explorer labels.
- Compare proposals page: structured data type Dataset → WebPage (no licence claimed until the owner sets one).

## Phase 5 — completeness audit, missing items (new wording, published under decision P; 8 Dec 2026)

No approved copy changed. New or applied texts:
- `site/src/content/arms/observatories.json` (Frontier AI & Commitments Observatory, "monitors"): "Evaluations of named models: in the AI System Evaluation & Audit Database" → "… in the AI Evaluation & Audit Database". Not new wording: the database's approved Phase 1 name, applied where the old name was left.
- "In numbers" of the AI Law & Standards Database (API, `api/src/modules/numbers/index.ts`; shown once a bill is published, which it is now): figure "Bills followed step by step"; table "Bills followed step by step, by stage reached and jurisdiction" with the seven approved stage names as columns ("Stage not recorded" when a bill has none); note "Each bill counts once, under the furthest of the seven stages its official record shows. Only the bills we follow step by step, not every bill."; unit "bills" (`site/src/content/in-numbers.json`).
- Intro film, three new beats, each shown only in a variant where its feature is live (`design/film/source/film-beats.json`); every line is existing approved site text, only the kicker "Observatories" and the marked words are film styling:
  - Risk profiles: "Risk profiles: each risk through the accountability chain" / card "Risk profiles show what is recorded. They do not rank risks or say how dangerous a risk is." (from `in-numbers.json`);
  - Where the debates stand: the page's lede and its "Positions on record" note (from `debates.json`);
  - Due soon: the "Due soon" note (from `debates.json`) and the Commitments Tracker's approved description.
- Monthly guides (internal, not public): new paragraphs on risk-profile link checks, chart embeds and key-text cards in `docs/prompts/MONTHLY-RESEARCH.md` and `docs/HOW-MONTHLY-UPDATES-WORK.md`.
- Phase 5 design checks (8 Dec): style and markup fixes only, no wording: header "Look up an office" shown from 1340 px; chart labels and dots get roles and readable label colours; observatory menu numbers darker (`docs/DESIGN-REVIEW-MONDAY.md`).

## Phase 5 — Changelog (new wording, published under decision P; 8 Dec 2026)

`site/src/content/changelog.json`: eleven new entries, dated 8 December 2026, newest first on the page. No earlier entry was changed; the file's `_status` line notes the new entries. Every entry carries `_status` "Published under decision P …". Text of each entry (title, description, bullets):

### v1.17.0 · site · app · home · About · Home and About: changes of 2 December 2026
- Description: Changes the owner made on 2 December 2026 that were not yet logged, and the home heading of 7 December 2026.
- About: the principles section ("Six rules we never bend.") was removed. Its wording is kept in the site's content files.
- "How aipolicy is built" moved from About to How we verify. On wide screens the five kinds of sources are shown in one line.
- Home: under "Fair AI, for all." the line now reads "We keep the record that holds AI to account." It replaces "aipolicy: Know the rules. Watch the risks. Read the evidence. Follow the news." The footer uses the same line.
- Home: the intro film is shown in an app window on a stand: a top bar with three dots and the address, thin edges and a soft shadow. The red corner marks were removed. On phones the window is shown without the stand.
- Home: the heading alternates between "Fair AI, for all." and "Safe AI, for all." (owner, 7 December 2026). Screen readers, search engines and readers who turn animations off get one line: "Fair and safe AI, for all."

### v1.18.0 · site · app · API · databases · observatories · Eight databases in four groups, and four observatories
- Description: The databases and observatories were regrouped. No record was added, changed or removed by the regrouping: 13,014 records before and after. The ten old addresses forward to the new pages.
- Database groups: "Laws and rules", "AI in government", "Oversight and enforcement", "Harm and remedy" → "The rules", "The systems", "The harms", "The consequences".
- Global AI Law & Standards Database → AI Law & Standards Database. The AI Law Provision Matrix is now its part "Compare article by article".
- AI Governance Implementation Database, Standards Implementation Tracker and Duties on the state → Rules in Practice Tracker, with the parts "Governance implementation" and "Standards implementation".
- Global Algorithm Register: name unchanged. The AI Impact Assessment Registry is now its part "Impact assessments".
- AI System Evaluation & Audit Database → AI Evaluation & Audit Database.
- AI Accountability & Remedy Database → AI Remedy Database.
- AI Incident Map, AI Enforcement & Litigation Tracker and aipolicy Bias Registry: names unchanged. The Bias Registry stays hidden until it operates.
- Six observatories → four. Frontier AI & Models Observatory → Frontier AI & Commitments Observatory (parts: Models; Chips and export controls).
- AI Geopolitics & Strategy Observatory → AI Policy Pipeline Observatory (parts: National strategies; What changed; Deadlines for governments). Its chips and export controls moved to the Frontier AI & Commitments Observatory. The 37 international agreements and declarations, records of the AI Law & Standards Database, are listed in the AI Policy Pipeline Observatory.
- AI Safety & Alignment Observatory and AI Risk Intelligence Observatory → AI Safety & Risk Observatory (parts: Safety; Risk).
- AI Socioeconomic Impact Observatory → AI & Society Observatory.
- AI Research Intelligence Observatory → AI Research Intelligence, a tool of Research & Analysis.
- Counts written on pages, in the drawings of how aipolicy is built and in the film now read eight databases and four observatories; older entries of this Changelog keep the counts of their day.

### v1.18.1 · databases · observatories · Three new datasets built, not yet shown
- Description: Three new datasets are built and hold their first checked records. Each stays switched off until it reaches its go-live threshold; until then none of it is shown.
- Where to turn (The consequences): who oversees AI in a jurisdiction and how to challenge an automated decision. Threshold: 20 jurisdictions with at least two checked routes each.
- Commitments Tracker (in the Frontier AI & Commitments Observatory): the promises AI companies made in the 2023 and 2024 commitments, each with its status and evidence, with check-by dates, the new statuses and a "Due soon" list. Threshold: every promise of those commitments recorded and checked.
- Public AI Procurement Database (The systems): AI systems public bodies bought, from official procurement records. Threshold: one jurisdiction searched completely for 2024 to 2026, with its search rules published.

### v1.18.2 · site · app · API · data · Changes over time: time series and "Over time" charts
- Description: Each record keeps its earlier versions, each dataset is saved monthly, and the main counts are kept as monthly series.
- Two kinds of series are kept apart: counts by the date of the event, and what our database held at the end of each month. A month that has ended is never rewritten.
- "Over time" charts appear on a database or observatory page once its series has three monthly points, with a table view and the numbers as CSV.
- Short "aipolicy update" articles in AI Policy News report changes in our own records (a database going live, the monthly round-up, a correction). They are written from fixed templates, with no AI, and every figure is checked against the published records.

### v1.18.3 · site · app · API · databases · observatories · "In numbers" on database and observatory pages
- Description: An "In numbers" block with figures and charts, counted from the published records when the page opens.
- Shown on the AI Law & Standards Database, Rules in Practice Tracker, Global Algorithm Register, AI Evaluation & Audit Database, AI Incident Map, AI Enforcement & Litigation Tracker and AI Remedy Database, and on the four observatories.
- The figures describe our records, not the world. Percentages are shown only from a base of 20 records; a note says when 10% or more of the counted records are not yet reviewed by a person; each chart has a table view and its numbers as CSV.
- "Not counted, and why" lists measures we do not count because no record field holds them reliably.
- The AI Law & Standards Database adds "Bills followed step by step", by stage reached.

### v1.18.4 · site · app · API · Law & Standards · Follow the big debates: Bills step by step and Compare proposals
- Description: Two new views of the AI Law & Standards Database, published after the independent source check and labelled "not yet reviewed by a person".
- Bills step by step: 11 bills (EU and US federal), each step dated and linked to the official record. Also linked from the AI Policy Pipeline Observatory.
- Compare proposals: 8 laws, bills and proposals on frontier and general-purpose AI, side by side on 11 fixed questions, each answer quoted and linked, with key-text cards and the table as CSV. Also linked from the Frontier AI & Commitments Observatory. Two more rows are held because their source has not yet been read.
- Where the debates stand (debate pages) is built and switched off until four debates are complete and have passed a balance check.

### v1.18.5 · site · app · API · Built, switched off until they can operate
- Description: These are built and tested but not shown. Each is switched on only when its condition is met; this Changelog will say so.
- aipolicy AI Accountability Index: off until the owner approves a first edition. In the latest draft no jurisdiction has enough recorded indicators to be scored, and the threshold was not lowered.
- Risk profiles (AI Safety & Risk Observatory): off until a profile passes its link check.
- "Was an algorithm used on me?" (working name "Look up a public office"): off until the checks of its name merges and letter templates are complete and the owner approves the launch.
- Charts others can embed, with a "Use our charts" page: off until the owner sets the licence named in the credit line.

### v1.18.6 · data · Law & Standards · Corrections found, not yet made
- Description: A check of the official records found later changes that some of our records do not yet show. The records will be corrected after a second check, each correction with its own dated entry here and on the Corrections page.
- EU AI Act: Regulation (EU) 2026/1744 (the Digital Omnibus) sets 2 December 2026 for the marking duty of Article 50(2) for systems placed on the market before 2 August 2026, and adds two prohibitions from 2 December 2026.
- xAI v. Colorado: two records say the US Justice Department "intervened" on 24 April 2026; its own release says it moved to intervene.

### v1.18.7 · site · app · film · A new intro film
- Description: Version 4 of the intro film follows the new structure. The earlier version is kept in the archive.
- Cuts: the main film (2:07), a 60-second cut (0:51) and the short loop on the home page, each with English captions.
- Chapters: how aipolicy is built; the databases in their four groups, with "Compare proposals"; the four observatories; Research & Analysis; News & Publications; what you can use. It ends on "Fair AI, for all." and "Safe AI, for all."
- Every line was checked against the site. "Every later change is approved by a person." became "Every record passes a review gate. What fails is held for review.", since records can now be published after the independent source check, before a person reviews them.
- Features that are switched off are not shown in the film; their scenes appear only once they are live.

### v1.18.8 · site · app · design · Design pass
- Description: Layout and readability fixes across database, observatory and tool pages. No approved wording changed.
- "In numbers": long figures no longer break; figures in two-by-two grids; "not recorded" rows muted and last; year labels never overlap.
- Red is used only for ended, repealed or overturned; a key-question card on each observatory; compact bill stages; the first column of Compare proposals stays in view when scrolling.
- On phones: tap targets of at least 44 pixels and minimum text sizes; chart labels readable for colour-blind readers and screen readers.

### v1.18.9 · code · Code clean-up
- Description: Unused code was removed after a tool search and an independent check; nothing that switched-off features need was removed.
- 29 unused exports removed from 23 files (65 lines); no file and no package removed.
- Code of features that are built but switched off, records, migrations, snapshots and the film archive were kept.
- Every removal is listed with its reason and can be undone on its own.

## Phase 5 — aipolicy update articles (8 Dec 2026)

Written from the fixed Phase 4 templates (no new template text). Files: `api/data/monthly/2026-12/update-articles/*.json` (loaded by the monthly import, `bash deploy/monthly-import.sh`; in the preview database on 8 Dec 2026). New wording is only the facts each file gives the template:
- Launch "The new grouping of aipolicy's databases" (`/databases/`): one-line "The databases are now shown in four groups: the rules, the systems, the harms and the consequences. Four observatories follow how AI and its effects change, and the old addresses forward to the new pages."; 10,722 published records (the public databases, counted on 8 Dec 2026). **Held for the owner** (the launch template describes a database page, not a regrouping).
- Launch "Bills step by step" (`/intelligence-hub/law-and-standards/bills/`): one-line = the page lede (debates.json, Phase 10 wording); 11 records, 2 jurisdictions. **Scheduled 10 Dec 2026.**
- Launch "Compare proposals" (`/intelligence-hub/law-and-standards/compare-proposals/`): one-line "Laws, bills and proposals on frontier and general-purpose AI, side by side, on the same fixed questions. Each answer quotes the text and links to it." (the page lede's "most capable" is a word the check refuses); 8 records. **Scheduled 15 Dec 2026.**
- Admin label for the new state: "Scheduled" (AIPolicy News → aipolicy updates).


## Decided 8 Dec 2026 under owner decision 3 (wording and layout proposals; Changelog v1.22.0)

Owner, 8 Dec 2026: "As you think best." Each choice below is the most accurate and plain option; no claim was added without a source.

| Item | Decision | Where |
|---|---|---|
| Home item 42 | "Enforcement & litigation" → "Enforcement & Litigation" (the database's own name) | content/home-design.json; also content/architecture.json (2 labels) |
| Layout A (database pages) | Step 1 applied: "In numbers" no longer repeats figures or charts the page already shows (`omit` prop: Enforcement actions, jurisdictions, by-jurisdiction chart; Evaluation & Audit count; Remedy routes and jurisdictions; Where to turn routes, jurisdictions, by-jurisdiction and kind-of-authority charts; Procurement count; Commitments promises and status chart). Step 2 not applied: the block stays after the records, because moving a 1,000–2,800 px block above the record list would push the records far down, and the summary strip already gives the key figures first. | components/dbviz/InNumbers.jsx; the six database pages |
| Layout B (observatory pages) | Not moved, for the same reason; its figures (records the whole observatory follows, topics) are not shown elsewhere on the page. | — |
| Index wording proposals 24–28 | Already true or already applied by the index work of 8 Dec (method 1.1): 24 every value now links to its source records (findings 5, 6, 21 fixed: no register zero, V2 links its register source); 25, 26, 27 and 28 applied in content/accountability-index.json and the API's over_time_note. No further change. | content/accountability-index.json |
| Compare proposals | Licence line under the table: "Licence: AIPolicy's own work in this table (the answers, the notes on what is missing, and the key-text summaries) is published under CC BY 4.0. Quoted text keeps its source's terms." Structured data is a Dataset with that licence again (owner decision 4). Other Compare wording kept as published. | content/debates.json `compare.licence`; compare-proposals/index.astro |
| Accessibility: small chart marks (target size) | Kept as drawn. Every chart has a table view and a CSV with the same values, the equivalent that WCAG 2.5.8 allows; enlarging thin bars and map dots would change what the charts show. | — |
| Accessibility: title block | Applied: the heading row is outside the `<dl>`; the `<dl>` is its own two-column grid, so the block looks the same. axe `definition-list`: 0 on the pages checked. | components/ds/TitleBlock.jsx, styles/ds.css (+ ds-method, ds-record, press) |
| Logo label | Name kept ("aipolicy — home"). The drawn "i" now carries a real "i" in transparent text instead of a visually hidden one, so the visible text is "aipolicy" (copy, label-in-name check). axe `label-content-name-mismatch` on the logo: 0. | components/Logo.astro, Logo.jsx |
| Part-page headings (P1.DW1) | The approved part names are the headings: "Compare article by article" (/ai-law-provisions/, crumbs Databases / AI Law & Standards Database / Compare article by article, part row added), "Standards implementation", "Impact assessments"; page titles "<part> — <database> — aipolicy". /rules-in-practice/ page title "Rules in Practice Tracker — aipolicy". Dataset names in citations and method pages are unchanged. | law-provisions.json, standards-implementation.json, impact-assessments.json, governance-implementation.json, state-duties.json, state-duties-method.json, law-provisions-method.json, ProvisionsShell.astro, ai-law-provisions/index.astro, changes.astro |
| Phase 2 A texts (Where to turn) | Approved as published after checking each claim: monthly re-read (monthly update collects the registered pages), primary sources only, dated versions and snapshots (`SNAPSHOT_BEFORE_LISTING`), downloads free with a reader account (decision 4). No change. The Hub sentence "each of its eight databases" now takes the computed count `{count}`, so it reads "nine" by itself when Where to turn goes live. | content/hub/ui-register.json, HubEntrance.jsx |
| Phase 2 B texts (Commitments Tracker) | Approved, with one correction: the Anthropic sentence (above). The method's "not kept is shown only after a person has accepted it" matches the code (`not_kept_accepted_at`) and stays. | commitments-tracker.json, api definition.ts `same_rules` |
| Evaluation & Audit calls (P3.DS.7) | (1) METR: "not stated". The stored passage ("conducted under an unpaid agreement") does not state independence, and the developer could review the text. EV-15451C9A and EV-CB3FA37B corrected on the preview DB through the correction path (history, public change log). (2) Scope: developers' own evaluations are included, labelled "self-reported by the developer" (the database already enforces this); ratings of organisations are not included (they do not test an AI system). Method texts updated; "selected by written rules, without AI" removed (the research rounds use AI research helpers). | evaluations.json, methodology/evaluations.json, api evaluations/definition.ts |
| Shared method sentence | "Records added by monthly updates are approved one by one by a person." (untrue since decision P of 2 Dec) → "Records added by monthly updates are published after an independent check against their sources and carry the label \"not yet reviewed by a person\"." in the 5 databases that carried it. | 10 content files, api review-basis.ts |

**Check of decision 3 (8 Dec 2026, Changelog v1.22.1):** the shared method sentence named the label "not yet reviewed by a person", but records of these five databases show "Bulk-published, not individually reviewed" (`vocab.ts` human_review); it now reads "Records added by monthly updates are also published after an independent check against their sources and carry the same label." "Selected by written rules, without AI" was also removed from the Remedy, Impact assessments and Standards implementation method texts (site and API), for the same reason as Evaluation & Audit. Scratch scripts `api/.tmp-wl/` removed from the branch.
