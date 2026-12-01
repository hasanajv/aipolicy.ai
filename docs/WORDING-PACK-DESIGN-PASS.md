# Wording pack: design pass (home page, Blueprint, design-system components) — DRAFT, for the owner's approval

Prepared 1 Dec 2026 with the port of the design pass (part 1: foundation and home page). **Nothing here is approved.** Every new or moved public line is listed with the content file that holds it (CLAUDE.md working rule: site copy changes only with the owner's approval). The files carry a `_status` note marking them DRAFT. Lines marked *framing* are from `docs/WORDING-PACK-FRAMING.md`; lines marked *competitor check* are the public wording recommended in `docs/competitor-check-2026-12/report.md`; lines marked *prototype* come from the approved design-pass prototypes (`design/design-pass/`); lines marked **new** were written for this port.

## Decisions needed from the owner

1. **Door A, "Am I affected?"** The framing line says "…and how to report harm"; reporting is hidden until the Bias Registry intake operates. A pre-launch line is used and the door leads to the Algorithm Register until the "Am I affected?" tool exists.
2. **Review gate.** The drawing's gate reads "Review gate" only, and step 5 of "Follow one record" reads "Every record passes the review gate before it is published." The "Why aipolicy" text keeps the competitor check's sentence "Changes are approved by a person before they are published." The first-release sentence (coded and re-checked by AI) belongs on the method page (part 2).
3. **Door F, "Teach or campaign"** has no line in the framing pack; the prototype's line is used.
4. **The earlier home page's "Priority sectors" block and the rotating headline word** are not part of the approved design and are no longer on the website home (their wording stays in `content/home.json`; the app home still uses it).
5. **Film slot.** Until the film files are in `site/public/video/`, nothing is rendered (lead decision). With the files: a labelled button "Watch: aipolicy in 2 minutes" with the poster.
6. **Glossary link** in the footer's Resources column, and the glossary page going public while its 149 definitions are DRAFT (`docs/WORDING-PACK-GLOSSARY.md`).
7. **Records and Links shelves** in the drawing are drawn as outlines without a status, because `content/architecture.json` does not mark them live. The prototype had replaced "Links" by "Versions (Live)"; say which you prefer.

## 1. Home page — `site/src/content/home-design.json`

### Hero and film slot

| Key | Text (DRAFT) | Origin |
|---|---|---|
| hero.line | aipolicy is the independent record of how AI is governed — and how AI is changing — with every fact linked to its source. | framing `one_line`, ending changed by the lead's truthful-wording decision (was "traced to its official source"); replaces the hero paragraph and the eyebrow |
| hero.seeBuilt | See how aipolicy is built | prototype |
| hero.figure (screen readers) | How aipolicy is built, as a drawing of a building | new |
| film.label | Watch: aipolicy in 2 minutes | prototype |
| film.meta | 2:29 · text and music · captions | prototype; the length is the v3 launch film's (2 min 29 s) |
| film.title | aipolicy in 2 minutes | new |
| film.poster | Title card of the film “aipolicy in 2 minutes” | new |
| film.close | Close the film | new |
| film.full | Full film · 2 minutes | new |
| film.short | Short version · 60 seconds | new |
| film.captionsLabel | English | new |
| film.fallback | Your browser cannot play this film here. | new |
| film.open | Open the film file | new |

The hero's name, tag ("Fair AI, for all."), the two buttons and the four arms' names and one-line texts are unchanged (`content/home.json`).

### Start here

| Key | Text (DRAFT) | Origin |
|---|---|---|
| start.key | Start here | prototype |
| start.title | What brings you here? | prototype |
| start.intro | Six ways in, by what you need to do. Each one starts on a page that works today. | prototype |
| start.startsAt | Starts at: | prototype |

| Door | For | Title | Text (DRAFT) | Leads to | Origin |
|---|---|---|---|---|---|
| A | For the public | Am I affected? | Find out where public bodies use AI, and what routes exist when a decision goes wrong. | Starts at: the Algorithm Register → `/intelligence-hub/algorithm-register/` | **new** (pre-launch variant of framing `audience.public`) |
| B | For journalists | Check a claim | Check a claim in minutes: every fact with its official source. | Starts at: search the record → `/search/` | framing `audience.journalists` |
| C | For researchers | Data & methods | A sourced, citable, downloadable research infrastructure for AI governance. | Starts at: data, citations, methods → `/databases/` | framing `audience.researchers` |
| D | For officials | Compare or brief | See how other countries regulate AI, provision by provision. | Starts at: compare laws → `/ai-law-provisions/` | framing `audience.officials` |
| E | For companies | What may apply to my product | Know which AI rules may apply to you, where and from when — information, not legal advice. | Starts at: AI laws by country → `/intelligence-hub/law-and-standards/` | framing `audience.companies` |
| F | For civil society and educators | Teach or campaign | Sourced cases and plain-language explainers to teach with and to build a case on. | Starts at: cases with sources → `/registry/incident-map/` | prototype (no framing line) |

### Why aipolicy

| Key | Text (DRAFT) | Origin |
|---|---|---|
| why.key / why.title | Why aipolicy / Four things you can check for yourself | prototype |
| why.items[0] | **Exact text, not summaries** — Many trackers tell you a law exists. aipolicy shows what it says: each law is read against the same list of questions, and every answer gives the article, the exact words of the official text and the date it was read. | competitor check (title: prototype) |
| why.items[1] | **Every fact linked to its source** — Every record links to its source, and says what kind of evidence stands behind it. Monthly updates are approved by a person before they are published. Corrections are public and dated. | **new**, after the truthful-wording decision (the competitor-check sentence claimed every fact is checked and every change approved by a person) |
| why.items[2] | **Governance and AI, connected** — The rules, the cases, the incidents and the government uses of AI are kept as linked records in one place, next to a watch on how AI itself is changing. | competitor check (title: prototype) |
| why.items[3] | **No scores** — aipolicy does not score or rank countries or companies. It says what it covers and what it does not. | competitor check (title: prototype) |

### What is new (shown only with published data from the API)

| Key | Text (DRAFT) | Origin |
|---|---|---|
| live.key | On the record this month | prototype |
| live.title | What is new, and what it shows | prototype |
| live.intro | Read from the published record. Nothing here is written by AI. | prototype |
| live.loading | Reading the published record… | new |
| live.records.title | Latest confirmed records | prototype |
| live.records.note | The most recently published record in each of five databases. | **new** (says how the five are chosen) |
| live.records.checked | source checked | prototype |
| live.records.more | All databases | prototype |
| live.top5.title | Today's top 5 in AI policy | prototype |
| live.top5.note | Selected from listed sources by written rules, without AI. Headlines are the publishers' own; each links to the original. | prototype |
| live.top5.original | read the original | prototype |
| live.top5.more | All days | new |
| live.matrix.title | From the AI Law Provision Matrix | prototype |
| live.matrix.headline + sub | {n} of {total} coded laws contain a labelling rule; {n} more in part. | prototype (numbers from the API) |
| live.matrix.values | Present, Partly, Not found, Not applicable, Unclear | the API's own value labels |
| live.matrix.cite | {law} · {articles} · exact words of the official text | prototype |
| live.matrix.strip (screen readers) | One mark per coded law | new |
| live.matrix.more | Open the matrix | prototype |
| live.multiples.title | One key question per observatory | prototype |
| live.multiples.intro | Each chart is a count of what the tracker holds, computed by a written rule. No scores, no rankings. | prototype |
| live.multiples.open | Open the observatory | prototype |
| live.multiples.of / shown | {value} of {of} / {n} of {total} shown | new |

The question of the matrix highlight, the quotation, the article, the names of the databases, the observatories' key questions and figure labels are the API's own wording (the API's "DRAFT — " prefix is removed for display; that wording is approved with its own packs).

### Four arms

| Key | Text (DRAFT) | Origin |
|---|---|---|
| arms.key | The platform | prototype |
| arms.title | Four arms, one record | prototype |
| arms.intro | Databases are the record of how AI is governed. Observatories watch how AI itself, and its effects, are changing. | framing `arms.databases` + `arms.observatories` |
| arms.items[/databases/] | All databases · links: AI Law Provision Matrix (`/ai-law-provisions/`), Enforcement & litigation (`/enforcement/`), Algorithm Register (`/intelligence-hub/algorithm-register/`) | prototype; link labels **new** where the prototype's page does not exist |
| arms.items[/observatories/] | All six observatories · links: Frontier AI & Models (`/observatories/frontier-ai/`), AI Safety & Alignment (`/observatories/ai-safety/`), AI Geopolitics & Strategy (`/observatories/ai-geopolitics/`) | prototype; link labels **new** where the prototype's page does not exist |
| arms.items[/research/] | All tools · links: Compare jurisdictions (`/research/compare/`), Trends (`/research/trends/`), Country pages (`/intelligence-hub/countries/`) | prototype; link labels **new** where the prototype's page does not exist |
| arms.items[/news/] | All news · links: The day's top stories (`/news/`), What changed this month (`/intelligence-hub/changes/`), Publications (`/publications/`) | prototype; link labels **new** where the prototype's page does not exist |

## 2. The Blueprint — `site/src/content/blueprint.json`

Labels inside the drawing are short because they must stay readable at 12 px (13 px on phones).

| Key | Text (DRAFT) | Origin |
|---|---|---|
| aria (screen readers) | Section drawing of aipolicy as a building. Foundations: public sources. Ground floor: a checking hall where every record is checked against its source and passes a review gate. First floor: one archive, the Knowledge Engine. Second floor: four rooms, the four arms. Roof terrace: what you can use. Advisory is a separate building behind a firewall. | prototype, gate sentence reworded |
| sources | Gazettes & legislatures / Gazettes, Regulators & courts / Regulators, Public registers / Registers, AI developers / Developers, Research / Research | prototype |
| hall | COLLECT · CHECK · EVIDENCE CLASS · CLASS · REVIEW GATE · GATE · HELD · ONE MONTHLY CYCLE · AI · OFF | prototype; gate: "REVIEW GATE" only |
| archive.cabinets | RECORDS · LINKS BETWEEN RECORDS · SEARCH | prototype; "LINKS BETWEEN RECORDS" **new** |
| arms units | databases, observatories, data tools; News: "daily top 5" (only when a day is approved) | prototype; "daily top 5" **new** |
| uses | Search, Data & API, Citations, Compare laws, Country pages | prototype (Alerts and Ask aipolicy are not drawn) |

| Key | Text (DRAFT) | Origin |
|---|---|---|
| levels[1] | Foundations · **Public sources** · free and official only — Public and free sources only. Nothing private, nothing paid for. | prototype |
| levels[2] | Ground floor · **The checking hall** · checked against the source — Records are checked against their sources and pass a review gate before publication. One run each month. Items: Collect, monthly; Check against the source; An evidence class on every record; Review gate: what fails stays in review; AI: off | prototype; sub and gate item **new** |
| levels[3] | First floor · **The archive** · the Knowledge Engine — The Knowledge Engine. One record, kept in one place; every other part links to it. Items: Search index; Records; Links between records | prototype |
| levels[4] | Second floor · **Four arms** · one record, four uses of it — Four rooms on the same floor, each built on the same records. | prototype |
| levels[5] | Roof terrace · **What you can use** · open to everyone — Open to everyone, from the public to researchers and officials. | prototype |
| whole | Section A–A · **The whole building** — Read it from the ground up: public sources, a checking hall with a review gate, one archive, four arms, and a terrace open to everyone. Peel a layer to see what is in it. | prototype, "a person at the gate" → "a review gate" |

### Follow one record (eight steps)

| Step | Title | Text (DRAFT) | Origin |
|---|---|---|---|
| 1 | Collected | Once a month, every listed public source is read. A new document is picked up from the foundations. | prototype |
| 2 | Quote matched | At the checking desk, the words quoted in the record are looked up in the source itself. | prototype |
| 3 | Date checked | The date in the record is checked against the source. | prototype |
| 4 | Evidence class | The record says what kind of evidence stands behind it. | prototype |
| 5 | Review gate | A record passes the review gate before it is published. What fails stays in review. | **new** wording (was "A person approves") |
| 6 | One record | Stored once in the archive, the Knowledge Engine. Every change is kept and dated. | prototype |
| 7 | Four arms | The same record serves Databases, Observatories, Research & Analysis and News & Publications. | prototype |
| 8 | Yours to use | Search it, download it, cite it. Found an error? It goes back to the checking hall. | prototype |

| Key | Text (DRAFT) | Origin |
|---|---|---|
| advisory | Advisory · separate paid service · NEXT DOOR, NOT INSIDE · Sees published records only, like any reader. · FIREWALL · Nothing passes before publication. Advisory does not certify developers whose systems aipolicy examines. | prototype (firewall sentence: CLAUDE.md rule 8) |
| corrections | CORRECTIONS CHUTE · FROM READERS / ↑ corrections from readers go back to the checking hall | prototype |
| titleBlock | SECTION A–A · HOW IT IS BUILT · NOT TO SCALE · COUNTS FROM THE API · REV {date} | prototype; "COUNTS FROM THE API" **new** (was "Counts: sample") |
| ui.kicker | Architecture | prototype |
| ui.title | How aipolicy is built | prototype |
| ui.intro | A section through the building: public sources as foundations, a checking hall with a gate, one archive, four rooms, and a terrace open to everyone. | prototype |
| ui.seeBuilt | See how aipolicy is built | prototype |
| ui.peel | Peel a layer: | prototype |
| ui.peelGroup | Peel a layer | prototype |
| ui.pause | Pause the animation | prototype |
| ui.play | Play the animation | prototype |
| ui.list | Show as a list | prototype |
| ui.listTitle | The architecture as a list | prototype |
| ui.follow | Follow one record | prototype |
| ui.followLabel | Follow one record through the building | prototype |
| ui.prev | Previous step | prototype |
| ui.next | Next step | prototype |
| ui.range | Step in the record's journey | **new** |
| ui.note | Counts are read from the aipolicy API. Only what is live carries the Live mark. | **new** |
| ui.outside | Outside the platform | prototype |
| ui.outsideItems | Corrections: readers report an error; it goes back to checking and is corrected in public, with the date; Advisory: a separate paid service behind a firewall. It sees published records only | prototype |
| ui.listCycle | Monthly cycle: collect, check, review | prototype |
| ui.listArchive | Knowledge Engine: one shared record system | prototype |
| ui.newsDaily | daily top 5 | **new** |

## 3. "In plain words" box for the home page — `site/src/content/plain-words.json` (`pages.home`)

| Key | Text (DRAFT) | Origin |
|---|---|---|
| what | aipolicy is a record of how AI is governed, and a watch on how AI itself is changing. Every fact links to its source. | **new** (from framing `one_line`) |
| do | Pick what you need below, search the records, or open a database or an observatory. | **new** |
| notTell | It does not score or rank countries or companies, and it is not legal advice. | **new** (competitor check, "Scores"; matrix notice) |
| terms | record, official-source, database, observatory | glossary ids |

The reading grade of this box has not been measured with the counter used for the other boxes (`_check.fkGrade` is empty).

## 4. Navigation — `site/src/content/navigation.json`

| Key | Text (DRAFT) | Origin |
|---|---|---|
| footer, Resources column | Glossary → `/glossary/` | **new** link (the label is the glossary's own title) |

## 5. Where existing DRAFT wording is now shown

- `/glossary/`: the page and its 149 definitions (`content/glossary.json`, listed in `docs/WORDING-PACK-GLOSSARY.md`).
- `/databases/` and the home page: the "In plain words" box (`content/plain-words.json`).
- Tap-to-define words open the glossary's plain definition.

## 5a. Follow-up decisions by the lead (1 Dec 2026) — all DRAFT

| Where | Text (DRAFT) | Note |
|---|---|---|
| `home-design.json` live.records.checked / linked | source checked / source linked | "source checked" is shown for a record only when the API states it for that record (claim-to-source support "supported" or evidence class "verified", and a quoted source); otherwise "source linked"; no site-wide assumption |
| `navigation.json` start | Start here → `/#start` | the header's red button while Ask aipolicy is hidden (desktop and phone menu) |
| `navigation.json` footer.blurb | …with every fact linked to its source. Based in Bern, Switzerland. | same change as the hero line (was "traced to its official source") |
| `plain-words.json` ui.more / ui.less | More / Less | the "In plain words" box opens with its first sentence on phones |
| `blueprint.json` aria, levels[2].text, steps[1], steps[4] | see section 2 | no sentence says that every record is checked |

Still saying "checked against the source": the drawing's hall label ("Checked against the source", "checked against the source") names what the hall is for, not a claim about every record. Not changed here because they are not part of this port: `architecture.json` ("Every record is checked against its source before publication", used on About), and the glossary's "Monthly update" definition.

## 6. Proposed Changelog entry (CLAUDE.md rule 7), once approved

> **Home page redesigned.** The home page now opens with a drawing of how aipolicy is built, six ways in by audience, and featured content read from the published record. The hero paragraph was replaced by one sentence: "aipolicy is the independent record of how AI is governed — and how AI is changing — with every fact linked to its source." A glossary was added.

## Part 3 (1 Dec 2026): AI Law Provision Matrix, its methodology page, "Compare definitions", observatory template — DRAFT

Prepared with the port of part 3 of the design pass. **Nothing here is approved.** Every string below is new; existing
strings of `content/law-provisions.json`, `content/law-provisions-method.json`, `content/arms/observatories.json` and
`content/methodology/*.json` are reused unchanged and are listed in their own packs.

### Decisions needed from the owner (part 3)

1. **General laws on the matrix.** General laws relevant to AI (today: the GDPR) stand in their own group behind a divider, carry the tag "General law relevant to AI" and the line "General law: these rules apply to personal or biometric data, not to AI as such." (both from `law-provisions-method.json` → `lawLabels`), can be filtered ("Laws shown"), and are left out of the summary figures. Approve the wording under `design.summary` and `design.scope`.
2. **"How it was checked" note and the approval basis in the cell detail** (`design.notes.checked`, `design.zoom.basisText`). The API does not say, answer by answer, which kind of approval an answer has; the detail therefore states the rule for both kinds and the approval date, and does not claim one of them for the answer.
3. **"Compare definitions": the three groups** (`design.definitions.groups`). The grouping is made by a written rule on the term each answer records (`structured.term`): "general" when a term defined is artificial intelligence, an AI system or an AI model as such (also "AI-related technology" and the Italian terms); "narrower" otherwise; "none" when the answer is "Not found". The page says the groups are a reading aid, not a legal classification. Approve the rule and the group names.
4. **Two existing lines are no longer shown on the matrix page:** `common.draft` ("First batch of laws. More laws are added as they are coded and checked.": there are three batches now) and `page.plain` (replaced by the "In plain words" box and the hint line). `method.items` / `method.limits` moved to the methodology page's own text. The strings stay in the file.
5. **Methodology page, `whenBuilt`.** `whenBuilt.scopeFilter` and `whenBuilt.scopeColumn` are now shown (sections 8 and 10): the filter and the column operate.
6. **Methodology text that no longer matches the page** (content of `law-provisions-method.json`, not changed here): section 8 "How Compare counts differences" says a missing answer "differs from any real value"; the page (audit A7) does not count such a row and reports it as "not compared". The CSV column list in section 10 does not name `scope_type`.
7. **Observatory figures: two annotations** drawn from the data (`figures.ann`): "Not stated" on a chart that has such a value, "First items" on the first month that holds an item when earlier months of the window are empty.
8. **Observatory method layers.** The five layer names (`strata.layers`) and which section of `content/methodology/<key>.json` each layer shows: Sources → "sources", Inclusion rule → "scope", Checks → "evidence", Review gate → "checks", Update path → "updates". The methodology files are DRAFT and are shown here for the first time; reviewer notes in them (the `source` of a part, "Existing text…" parts, DRAFT markers) are not shown.
9. **Observatory title block** shows "Collected: monthly cycle" (from the API), last collection, published items, latest activity. The existing line "Collected once a month; every item checked by a person" (`status.schedule`) is no longer shown on the observatory page (truthful-verification decision of 1 Dec 2026); the string stays in the file.

### `site/src/content/law-provisions.json` → `design`

| Key | Text (DRAFT) |
|---|---|
| `tabs.label` | View |
| `tabs.matrix` | Matrix |
| `tabs.definitions` | Compare definitions |
| `summary.label` | What is published |
| `summary.aiLaws` | AI-specific laws |
| `summary.generalLaws` | general laws relevant to AI |
| `summary.provisions` | questions per law |
| `summary.answers` | answers published |
| `summary.quoted` | with a quotation |
| `summary.generalOne` | {n} general law relevant to AI is shown as its own group. Its {cells} answers are not counted in the figures above. |
| `summary.generalMany` | {n} general laws relevant to AI are shown as their own group. Their {cells} answers are not counted in the figures above. |
| `summary.generalOnly` | General laws relevant to AI only. These figures are not AI-law figures. |
| `notes.checkedTitle` | How it was checked. |
| `notes.checked` | The first release of each law was coded and re-checked by AI against the official text, and a program tested every quotation. Every later change is approved by a person. |
| `notes.methodLink` | How the matrix is made |
| `compare.key` | Compare laws |
| `compare.hint` | Pick up to four laws by their column heads to draw the comparison. Select a cell to read the article and the quotation. |
| `compare.keys` | Keyboard: arrow keys move between cells, Enter opens a cell. |
| `compare.none` | No laws chosen. |
| `compare.one` | Pick one more law to compare. |
| `compare.differ` | {n} of {total} provisions differ |
| `compare.margin` | {n} of {total} differ |
| `compare.notCompared` | {n} not compared: a chosen law has no published answer. |
| `compare.clear` | Clear |
| `compare.diffOnly` | Differences only |
| `compare.remove` | Remove {law} from the comparison |
| `compare.pick` | {law}, {jurisdiction}. Compare this law. |
| `scope.label` | Laws shown |
| `scope.all` | All laws |
| `scope.ai` | AI-specific |
| `scope.general` | General laws |
| `scope.generalTag` | General law |
| `scope.empty` | No law of this kind is published at the moment. |
| `legend.label` | Values |
| `legend.shape` | Shape carries the answer; colour repeats it. |
| `legend.none` | No published answer |
| `legend.nonePlain` | no published answer |
| `grid.cell` | {law}, {provision}: {value} |
| `grid.cellArticle` | {law}, {provision}: {value}, {article} |
| `grid.foot` | "Not found" means the text read on the coding date contains no such rule. Other laws of the same jurisdiction are outside the cell. |
| `zoom.key` | Detail |
| `zoom.close` | Close the detail |
| `zoom.noArticle` | no article cited |
| `zoom.exact` | exact words of the official text |
| `zoom.original` | Original language |
| `zoom.checks` | Checks |
| `zoom.checkQuote` | Quotation found word for word in the article cited (program check). |
| `zoom.checkText` | Text read: {text} |
| `zoom.approved` | Approved on {date} |
| `zoom.basis` | Approval basis |
| `zoom.basisText` | First release of a law: an answer is approved on the AI check, and only if a second AI reading confirmed it. No person reads each answer at that stage. Every later change is approved by a person. |
| `zoom.codebook` | Codebook version {v} |
| `zoom.codedOn` | Read on {date} |
| `sheet.key` | Comparison sheet |
| `sheet.title` | Where the chosen laws differ |
| `sheet.titleLaws` | Where {laws} differ |
| `sheet.and` | and |
| `sheet.intro` | The same comparison as a list: each provision that differs, with every law's answer, article and exact words. |
| `sheet.choose` | Choose at least two laws in the matrix. |
| `sheet.read` | Read the cell |
| `sheet.showAll` | Show all {n} differing provisions |
| `sheet.oneTitle` | {law}: every answer |
| `sheet.oneIntro` | One law as a list: every question with its answer, article and exact words. Choose a second law to compare. |
| `sheet.showAllOne` | Show all {n} answers |
| `definitions.key` | Compare definitions |
| `definitions.title` | How each law defines what it regulates |
| `definitions.intro` | The exact words of each definition, side by side, from the "Definition of AI" answers of the matrix. |
| `definitions.rule` | The groups follow a written rule applied to the term each answer records. They are a reading aid, not a legal classification. |
| `definitions.term` | Term defined |
| `definitions.count` | {n} laws |
| `definitions.countOne` | 1 law |
| `definitions.groups.general.title` | Defines AI in general terms |
| `definitions.groups.general.text` | The term defined is artificial intelligence, an AI system or an AI model. |
| `definitions.groups.narrow.title` | Defines a narrower technology |
| `definitions.groups.narrow.text` | The text defines the technology or service it regulates, not AI in general. |
| `definitions.groups.none.title` | No definition in this text |
| `definitions.groups.none.text` | The text read contains no definition. Another text of the same jurisdiction may hold one. |
| `definitions.generalTitle` | General laws relevant to AI |
| `definitions.generalNote` | Shown apart and not counted in the groups above. |
| `download.json` | JSON |
| `download.note` | No account needed. |
| `noscript` | The matrix is drawn in your browser from the live data. Without JavaScript you can still download every answer as a CSV file and read how the matrix is made. |
| `figures.key` | Worked examples, from today's data |
| `figures.intro` | Three figures counted in your browser from the published answers, each by the rule in the table below. They change when the data changes. |
| `figures.tabs.chart` | Chart |
| `figures.tabs.table` | Table |
| `figures.tabs.method` | Rule |
| `figures.byValue.no` | Example 1 |
| `figures.byValue.title` | How many answers have each value? |
| `figures.byValue.headline` | answers published for AI-specific laws |
| `figures.byValue.sum` | {parts} = {total} |
| `figures.byValue.value` | Value |
| `figures.byValue.answers` | Answers |
| `figures.byValue.generalRow` | General laws relevant to AI, counted apart |
| `figures.byValue.aria` | Published answers of AI-specific laws, by value |
| `figures.byLaw.no` | Example 2 |
| `figures.byLaw.title` | How many answers does each law have? |
| `figures.byLaw.headline` | AI-specific laws have all {total} answers published |
| `figures.byLaw.law` | Law |
| `figures.byLaw.answers` | Answers published |
| `figures.byLaw.aria` | Published answers per AI-specific law |
| `figures.compare.no` | Example 3 |
| `figures.compare.title` | How does Compare count a difference? |
| `figures.compare.headline` | provisions differ between {laws} |
| `figures.compare.question` | Question |
| `figures.compare.result` | Counted as |
| `figures.compare.differs` | differs |
| `figures.compare.same` | same |
| `figures.compare.notCompared` | not compared |
| `figures.compare.foot` | The first {n} questions of the codebook, as the page counts them today. |
| `figures.ruleLabel` | Rule |
| `figures.whereLabel` | Where |

### `site/src/content/arms/observatories.json` → `figures`, `titleBlock`, `strata`

| Key | Text (DRAFT) |
|---|---|
| `figures.no` | Fig. {n} · Question {q} |
| `figures.tabs.chart` | Chart |
| `figures.tabs.table` | Table |
| `figures.tabs.method` | Method |
| `figures.rule` | Rule |
| `figures.figure` | Figure |
| `figures.counted` | Counted how |
| `figures.readWith` | Read with care |
| `figures.updated` | Updated |
| `figures.updatedText` | Collected in the monthly cycle. Last collection: {date}. |
| `figures.notes` | Notes on this chart |
| `figures.more` | More figures for this question |
| `figures.ann.notStated.key` | Not stated |
| `figures.ann.notStated.text` | No source we hold states it. Not stated does not mean no. |
| `figures.ann.firstItems.key` | First items |
| `figures.ann.firstItems.text` | Earlier months are empty, not quiet: the tracker holds no item dated before this month. |
| `titleBlock.tag` | Observatory {num} |
| `titleBlock.collected` | Collected |
| `titleBlock.monthly` | monthly cycle |
| `strata.title` | How this observatory is built |
| `strata.intro` | Peel a layer to see what is in it. The same five layers hold up every observatory. |
| `strata.peel` | Peel a layer: |
| `strata.group` | Method layers |
| `strata.whole` | All five layers |
| `strata.layer` | Layer {n} |
| `strata.wholeKicker` | The method in five layers |
| `strata.detailsLabel` | Full detail |
| `strata.layers[0].n` | 01 |
| `strata.layers[0].label` | Sources |
| `strata.layers[0].section` | sources |
| `strata.layers[1].n` | 02 |
| `strata.layers[1].label` | Inclusion rule |
| `strata.layers[1].section` | scope |
| `strata.layers[2].n` | 03 |
| `strata.layers[2].label` | Checks |
| `strata.layers[2].section` | evidence |
| `strata.layers[3].n` | 04 |
| `strata.layers[3].label` | Review gate |
| `strata.layers[3].section` | checks |
| `strata.layers[4].n` | 05 |
| `strata.layers[4].label` | Update path |
| `strata.layers[4].section` | updates |
| `strata.more` | The rest of the method |
| `strata.moreIntro` | What the observatory is, its fields, how every figure is calculated, its limits, and versions and citation. |
| `strata.live` | Sources and rules, read live |
| `strata.liveIntro` | The source list and the written rules as the API serves them today. |


# Part 2 — record sheets, How we verify, methodology blocks (DRAFT, for the owner's approval)

Prepared 1 Dec 2026 with the port of the design pass, part 2. **Nothing here is approved.** Every line below is new public wording written for this port (or taken from the approved prototypes `design/design-pass/record.html` and `method.html` and changed to the truthful-verification rule of DECISIONS.md, 1 Dec 2026). The texts of the methodology blocks themselves are not repeated here: they are in `site/src/content/methodology/*.json` and listed in `docs/WORDING-PACK-METHODOLOGY.md`. The "In plain words" boxes are in `docs/WORDING-PACK-GLOSSARY.md`.

## Decisions needed from the owner (part 2)

1. **Approval basis on every record page.** Each record now states the basis the database stores for it: "Approved by a person", "Published by owner decision of 24 Nov 2026 … not reviewed one by one by a person", "First release, AI-checked", "Published in bulk" (bulk publication without a stored basis: Law & Standards and Incident Map imports), "Taken from the source as declared" (Algorithm Register) or "Not recorded". Confirm the six texts (`notes.approval.*`).
2. **"Not recorded" list.** The "Checks recorded" note also lists what is not recorded for the record (no claim-by-claim check, no individual review by a person, no quotation). Confirm that this is shown on every record.
3. **How we verify: the first collections.** A third sheet says the databases' first collections were published by the owner's decision of 24 Nov 2026 after a source check, and that Algorithm Register entries are not checked one by one (`who.bulk`).
4. **How we verify: the lead engineer is named as an AI model** (`who.first.text`), as in the methodology wording pack, decision 3.
5. **The record that is followed** (`follow`): EN-F500A251 (NJCM et al. v. State of the Netherlands), as in the prototype. Its artefacts are read from the API at build time.
6. **Link to /how-we-verify/** from the footer or the "aipolicy" menu: not added (navigation wording is yours); today the page is linked from every record sheet and every methodology block.
7. **Existing texts that the new notes contradict** (not changed): the Law & Standards record page can read "Verified against a primary source" beside the evidence class "AI-generated interpretation" of the common record layer; the governance pages say "confirmed by a person" where the stored basis is the owner's decision (methodology wording pack, B10).

## 1. The annotated record sheet — `site/src/content/record-sheet.json`

| Key | Text (DRAFT) |
|---|---|
| `view.label` | How to read this record |
| `view.annotated` | Annotated |
| `view.plain` | Plain page |
| `howto.key` | How to read this record |
| `howto.text` | The sheet is the record. Each numbered note says what is recorded about it and where that sits on the sheet. |
| `howto.notes` | {n} notes |
| `howto.method` | How we verify |
| `notes.source.title` | Source |
| `notes.source.official` | The first source listed on the record. It is an official source: the body that made the decision or keeps the register published it. |
| `notes.source.other` | The first source listed on the record. Open it to read it at its publisher. |
| `notes.source.count` | {n} sources are listed on this record. |
| `notes.source.linkOk` | link opened on {date} |
| `notes.source.official_tag` | official source |
| `notes.quote.title` | Exact quote |
| `notes.quote.text` | These words are recorded as a quotation from the source, in the source's own language. |
| `notes.quote.supports` | What it supports |
| `notes.date.title` | Date and what it is |
| `notes.date.text` | A date is kept as precisely as the source gives it: a year, a month or a day. |
| `notes.date.basis` | basis |
| `notes.class.title` | Evidence class |
| `notes.class.text` | A class describes the evidence behind a record, not its importance. |
| `notes.class.none` | Not classified. A record no rule can classify is shown as not classified, never given a class by guess. |
| `notes.checks.title` | Checks recorded |
| `notes.checks.text` | Only what is recorded for this record is listed. |
| `notes.checks.sources` | {n} source listed |
| `notes.checks.sourcesMany` | {n} sources listed |
| `notes.checks.official` | An official source is listed |
| `notes.checks.quote` | A quotation from the source is recorded |
| `notes.checks.link` | The source link opened on {date} |
| `notes.checks.supported` | A source check found that the source supports the record |
| `notes.checks.partly` | A source check found that the source supports part of the record |
| `notes.checks.checkedOn` | Last source check recorded: {date} |
| `notes.checks.statedBySource` | Classifications are taken as the source states them |
| `notes.checks.notDone` | Not recorded |
| `notes.checks.noClaimCheck` | A claim-by-claim check against the source |
| `notes.checks.noPerson` | A review of this record on its own by a person |
| `notes.checks.noQuote` | A quotation from the source |
| `notes.approval.title` | Approval basis |
| `notes.approval.published` | published {date} |
| `notes.approval.person.head` | Approved by a person |
| `notes.approval.person.text` | A person reviewed this record and approved it before it was published. |
| `notes.approval.owner_decision.head` | Published by owner decision of 24 Nov 2026 |
| `notes.approval.owner_decision.text` | This record was published with a whole batch by a recorded decision of the owner, after a source check. It was not reviewed one by one by a person. |
| `notes.approval.first_release_ai_checked.head` | First release, AI-checked |
| `notes.approval.first_release_ai_checked.text` | Approved for the first release because an independent AI check confirmed it against its official source. Later changes are approved by a person. |
| `notes.approval.migration_carry_over.head` | Carried over with its earlier decision |
| `notes.approval.migration_carry_over.text` | Moved from an earlier store together with the approval decision recorded there. |
| `notes.approval.bulk.head` | Published in bulk |
| `notes.approval.bulk.text` | This record was published with a whole batch. It was not reviewed one by one by a person. |
| `notes.approval.not_reviewed.head` | Taken from the source as declared |
| `notes.approval.not_reviewed.text` | This entry is shown as its source declares it. Entries are not checked one by one. |
| `notes.approval.unknown.head` | Not recorded |
| `notes.approval.unknown.text` | The basis of approval is not recorded for this record. |
| `notes.approval.monthly` | Every monthly update after the first release is approved by a person. |
| `sheet.record` | Record |
| `sheet.published` | Published |
| `sheet.lastChecked` | Last checked |
| `sheet.version` | Version {n} |
| `sheet.changed` | Changed {date} |
| `sheet.class` | Evidence class |
| `timeline.key` | Version history |
| `timeline.title` | Every change, kept and dated |
| `timeline.stored` | {n} stored versions. |
| `timeline.storedOne` | 1 stored version. |
| `timeline.publicOnly` | The changes with a public note are shown. |
| `timeline.label` | Changes to this record |
| `timeline.first` | First recorded |
| `timeline.last` | Last change |
| `timeline.current` | current |
| `timeline.change.added` | Added |
| `timeline.change.updated` | Updated |
| `timeline.change.corrected` | Corrected |
| `timeline.change.withdrawn` | Withdrawn |
| `timeline.change.new` | Added |
| `timeline.change.changed` | Updated |
| `timeline.change.confirmed` | Confirmed |
| `timeline.noNote` | No public note. |
| `timeline.next` | Next monthly update |
| `timeline.nextText` | The database is updated every month. If nothing changed, nothing is added here. |
| `timeline.correction` | Something wrong or out of date? |
| `timeline.correctionLink` | Ask for a correction |
| `timeline.correctionAfter` | Corrections are dated and listed on the record. |
| `use.key` | Cite this record |
| `use.title` | Use it |
| `use.copy` | Copy the citation |
| `use.copied` | Citation copied |
| `use.bibtex` | BibTeX |
| `use.json` | JSON |
| `use.print` | Print or save as PDF |
| `use.note` | No account is needed. aipolicy's own work is under CC BY 4.0; quoted source text keeps its own terms. |
| `use.versionSuffix` | version {n} |
| `observation.summary` | What is recorded about this value |
| `observation.source` | Source |
| `observation.sourceText` | The source this value rests on. |
| `observation.quote` | Exact quote |
| `observation.date` | Date and what it is |
| `observation.asOf` | as of {date}: the day this value was recorded as current |
| `observation.searched` | searched on {date} |
| `observation.basis` | How the value was reached |
| `observation.derived` | Derived by a written rule from published records of other aipolicy databases. |
| `observation.coded` | Coded by a person from the source. |
| `observation.rule` | rule |
| `observation.confirmed` | confirmed on {date} |
| `observation.records` | {n} published records behind it |

## 2. How we verify — `site/src/content/how-we-verify.json`

| Key | Text (DRAFT) |
|---|---|
| `pageTitle` | How we verify — aipolicy |
| `description` | Follow one record from its source to the page you read: which checks are made, by what, what happens when one fails, and on what basis a record is published. |
| `crumb` | How we verify |
| `title` | How we verify |
| `lede` | Follow one record from its source to the page you read. This page says which checks are made, by what, and on what basis a record is published. Corrections are public and dated. |
| `buttons.follow` | Follow one record |
| `buttons.who` | Who checks what |
| `drawing.aria` | Drawing of the route of one record: public sources are read, the record is checked and passes a review gate, it is stored once in the Knowledge Engine, it serves the four arms, and it is yours to use. Corrections from readers go back to checking. Advisory is separate, behind a firewall. |
| `drawing.sources.name` | Public sources |
| `drawing.sources.sub` | free and official only |
| `drawing.sources.read` | READ ONCE A MONTH |
| `drawing.checks.name` | The checks |
| `drawing.checks.sub` | quote · date · evidence class |
| `drawing.checks.held` | held in review |
| `drawing.checks.gate` | Review gate |
| `drawing.record.name` | One shared record |
| `drawing.record.sub` | the Knowledge Engine |
| `drawing.arms.name` | Four arms |
| `drawing.use.name` | What you can use |
| `drawing.corrections[0]` | corrections from readers |
| `drawing.corrections[1]` | made in public, with the date |
| `drawing.route` | the route of one record |
| `stepper.title` | Follow one record |
| `stepper.label` | Follow one record through the checks |
| `stepper.prev` | Previous step |
| `stepper.next` | Next step |
| `stepper.range` | Step in the record's journey |
| `stepper.artifact` | On the real record |
| `stepper.note` | The record followed is real: {id}, {title}, in the {database}. It is read from the published data when this page is built. |
| `stepper.open` | Open the record |
| `steps.key` | The eight steps |
| `steps.title` | What is checked, by what, and what happens when it fails |
| `steps.intro` | The same journey as a list. Select a step to move the drawing above. |
| `steps.by` | Checked by |
| `steps.fail` | If it fails |
| `steps.items[0].title` | Collected |
| `steps.items[0].text` | Once a month, every listed public source is read. A new document is picked up as a candidate. A collector cannot publish anything. |
| `steps.items[0].by[0]` | Program |
| `steps.items[0].fail` | A source that refuses automated reading, or cannot be reached, is marked as not collected. Nothing is guessed. |
| `steps.items[1].title` | Quote matched |
| `steps.items[1].text` | Where a record holds a quotation, the quoted words are looked up in the text of the source itself. |
| `steps.items[1].by[0]` | Program |
| `steps.items[1].by[1]` | Independent AI check (first release) |
| `steps.items[1].fail` | In the first release, an item whose quotation is not found is not released. It stays in the review queue for a person. |
| `steps.items[2].title` | Date checked |
| `steps.items[2].text` | The date in the record is compared with the source. It is kept as precisely as the source gives it: a year, a month or a day. |
| `steps.items[2].by[0]` | Independent AI check (first release) |
| `steps.items[2].by[1]` | Person (monthly updates) |
| `steps.items[2].fail` | A date the source does not give stays empty. It is never filled in. |
| `steps.items[3].title` | Evidence class |
| `steps.items[3].text` | A written rule gives each record an evidence class from separate answers: how authoritative the source is, whether it supports the record, and whether a person reviewed the record on its own. |
| `steps.items[3].by[0]` | Written rule |
| `steps.items[3].fail` | When no rule applies, the record is shown as not classified. “Verified” is used only when a person reviewed the record individually and the source supports it. |
| `steps.items[4].title` | Review gate |
| `steps.items[4].text` | Nothing is public unless it was approved and published, and the database stores on what basis. Before approval the server runs a fixed checklist. |
| `steps.items[4].by[0]` | Server checklist |
| `steps.items[4].by[1]` | Person, or the stored basis |
| `steps.items[4].fail` | A blocking item on the checklist stops publication. What fails stays in the review queue and is not shown. |
| `steps.items[5].title` | One record |
| `steps.items[5].text` | Stored once in the Knowledge Engine. Every change is kept as a dated version. |
| `steps.items[5].by[0]` | Program |
| `steps.items[5].fail` | Nothing is recorded twice. Other pages link to the one record. |
| `steps.items[6].title` | Four arms |
| `steps.items[6].text` | The same record serves Databases, Observatories, Research & Analysis and News & Publications. |
| `steps.items[6].by[0]` | Program |
| `steps.items[6].fail` | Observatories link to records. They never store them again. |
| `steps.items[7].title` | Yours to use |
| `steps.items[7].text` | Search it, download it, cite it. No account is needed. |
| `steps.items[7].by[0]` | You |
| `steps.items[7].fail` | Found an error? Ask for a correction. It goes back to checking, and the change is public and dated. |
| `artifacts.source` | Source picked up |
| `artifacts.quote` | Quotation recorded on the record |
| `artifacts.noQuote` | This record holds no quotation. |
| `artifacts.date` | Date and what it is |
| `artifacts.class` | Evidence class |
| `artifacts.gate` | Approval basis |
| `artifacts.published` | published {date} |
| `artifacts.stored` | Stored once |
| `artifacts.versions` | {n} stored versions |
| `artifacts.where` | Where it appears |
| `artifacts.search` | search |
| `artifacts.use` | What you can do with it |
| `artifacts.useText` | Cite it, download it, or ask for a correction. |
| `who.key` | Who checks what |
| `who.title` | The first release and every update after it |
| `who.intro` | We say exactly how each check is done, so you know what “checked” means here. |
| `who.gate` | REVIEW GATE |
| `who.first.key` | First release |
| `who.first.title` | Checked by program, then by an independent AI check |
| `who.first.text` | For the first release of the AI Law Provision Matrix and of the observatory trackers, the owner delegated approval to the project's lead engineer, which is an AI model. A second, independent AI model checked each item against its official source. |
| `who.first.ticks[0]` | Source fetched from its official publisher |
| `who.first.ticks[1]` | Quotation found word for word |
| `who.first.ticks[2]` | Date and facts confirmed |
| `who.first.foot` | An item is released only when every field that was checked was confirmed and the quotation was found. Everything else stays in the review queue for a person. These approvals are recorded under a separate, clearly named account, “aipolicy first release — AI-checked”, and can be reversed. No person read these items one by one. |
| `who.monthly.key` | Every monthly update |
| `who.monthly.title` | Approved by a person |
| `who.monthly.text` | From the first monthly update on, every new or changed item goes to the review queue and is approved by a person in the admin. There is no automatic approval. |
| `who.monthly.ticks[0]` | Sources are read again on the schedule, monthly by default |
| `who.monthly.ticks[1]` | The server checklist runs before approval |
| `who.monthly.ticks[2]` | Every change is kept as a dated version on the record |
| `who.monthly.foot` | The record page shows the version history and the public changes. |
| `who.bulk.key` | The databases' first collections |
| `who.bulk.title` | Published by owner decision of 24 Nov 2026 |
| `who.bulk.text` | The first collections of the databases were published in batches by a recorded decision of the owner, after a source check. These records are labelled “not individually reviewed”. Entries of the Algorithm Register are shown as their official registers declare them and are not checked one by one. Every record page states its own basis under “Approval basis”. |
| `evidence.key` | Kinds of evidence |
| `evidence.title` | What stands behind a record |
| `evidence.intro` | Each record says what kind of evidence stands behind it. The class describes the evidence, not how important the record is. |
| `corrections.key` | Corrections |
| `corrections.title` | When we are wrong |
| `corrections.intro` | Anyone can ask for a correction on any record. It goes back to checking, like a new document. |
| `corrections.steps[0][0]` | You report it |
| `corrections.steps[0][1]` | on the record, with the source if you have one. |
| `corrections.steps[1][0]` | It is checked |
| `corrections.steps[1][1]` | against the source. |
| `corrections.steps[2][0]` | The record changes in public, |
| `corrections.steps[2][1]` | with the date and what changed, and the old version is kept. |
| `corrections.link` | Corrections and how to ask for one |
| `nots.key` | What we do not claim |
| `nots.items[0]` | Coverage is “100+ jurisdictions in scope”, not every country. |
| `nots.items[1]` | The method is built for peer review; it has not been externally peer-reviewed. |
| `nots.items[2]` | A record shows what a source says. It is not legal advice. |
| `nots.items[3]` | Not every record has been checked one by one. Each record page says what is recorded for it. |
| `nots.more` | Methodology and independence |
| `methods.key` | Method of each database |
| `methods.title` | The detailed methodology, database by database |
| `methods.intro` | Scope, sources, definitions, checks, the exact rule behind every figure, limits and versions. |

## 3. Labels of the methodology block — `site/src/content/methodology-ui.json`

| Key | Text (DRAFT) |
|---|---|
| `key` | Detailed methodology |
| `toc` | The ten sections |
| `details` | Technical detail |
| `detailsCount` | {n} parts |
| `sheet` | Method |
| `sections` | Sections |
| `plainFirst` | Plain text first, technical detail one tap below |
| `verify` | How we verify, step by step |
| `kind.database` | Database |
| `kind.observatory` | Observatory |
| `kind.tool` | Tool |


### Follow-up, 1 Dec 2026 (lead decisions)

Part 3 decisions 6 and 9 are settled: the matrix methodology text now matches the page, and `status.schedule` is reworded and shown under the observatory title block. The page no longer filters any sentence of the method text; the rewording is listed old → new in `docs/WORDING-PACK-METHODOLOGY.md`.

## Part 2, follow-up (lead decisions, 1 Dec 2026) — DRAFT

| Where | Key | Text (DRAFT) | Why |
|---|---|---|---|
| `site/src/content/navigation.json` | `servicesMenu` (after About) and `footer.columns[Initiative]` (before "Methodology & independence") | How we verify → `/how-we-verify/` | Lead decision: the page is in the "aipolicy" menu and the footer. The footer has no Trust column; the link sits in Initiative, beside the methodology link |
| `site/src/content/record-sheet.json` | `law.classLine` | Evidence class: {label} | Law & Standards record page: shown in place of "Verified against a primary source" when the common record layer does not agree (evidence class is not Verified and no source check supports the record). The same text goes into the citation's "Verification:" part |
| `site/src/content/record-sheet.json` | `law.pending` | Source check recorded | The same place, while the record layer has not answered (first paint, no JavaScript) |
| `site/src/content/record-sheet.json` | `observation.lineDerived` | Proposed by a written rule from the platform's published data, then confirmed | Governance pages: replaces "Proposed from the platform's published data and confirmed by a person" (`governance-implementation.json` `jurisdiction.derived`, left in the file). Who confirmed is the stored basis, shown under "What is recorded about this value" |
| `site/src/content/record-sheet.json` | `observation.lineCoded` | Coded from the source, then confirmed | Governance pages: replaces "Coded by a person" (`jurisdiction.coded`, left in the file) |
| `site/src/content/methodology-ui.json` | `from` | (removed) | Each detail's `source` (the file it was written from) is editor-only and no longer shown |

## Part 4 (1 Dec 2026): Research & Analysis, News & Publications, About, Services and Advisory, Press — DRAFT

Design pass, part 4. All new wording is in one file, `site/src/content/design-pass-4.json` (`_status` DRAFT). Existing
wording was not changed, with one exception listed under "Reworded": eight sentences in the tool methodology blocks
(`docs/WORDING-PACK-METHODOLOGY.md`, last section). Nothing here is approved.

### Decisions needed from the owner (part 4)

1. **Press, "aipolicy in brief".** The framing lines of `docs/WORDING-PACK-FRAMING.md` are used in their truthful form
   (DECISIONS.md, 1 Dec 2026, "Truthful verification wording"): "with every fact **linked** to its official source"
   (pack: "traced"), "each record **linked** to its official source" (pack: "checked against"), and the trust line is
   "Every record links to its official source. Every change is dated. Corrections are public." (pack: "A person
   approves every update", which is not yet true of every record). The News arm line is "the day's top AI-policy
   stories" (pack adds "and the aipolicy monthly", which is hidden until e-mail operates). Approve, or give other lines.
2. **Press: existing texts left as they are** (not changed, flagged): the page description and the boilerplate still
   say "AI bias auditing"; the "Brand assets" box says files "will be published here shortly". Under "Everything
   visible is Live" the owner may want both revised.
3. **Advisory title block**: "Offered: On request · Before any work: Independence check · Fees: Quoted per enquiry ·
   Certification: None". Each restates a sentence already on the page.
4. **News: the rule note moved up.** The paragraph "How they are chosen: …" (unchanged wording) is now note A beside the
   day's title block instead of small print under the list; the foot links to the detailed methodology
   (`/news/digest/#method`).
5. **News: "N sources report this"** is 1 + the number of "also reported by" sources the API returns for the story.
6. **Tool methodology sentence**: "The method of the tool is DRAFT and is approved by the owner part by part." →
   "Every change to this method is dated in the changelog." (and two similar). Approve, or remove the sentence.
7. **Advisory / methodology wording not changed, flagged**: the four firewall rules on /advisory/ still say "Registry
   findings" and "open registry investigation" (Services already says "findings"); the tool methodology says "The Bias
   Registry's confidential reports are never read" while the Bias Registry is hidden.

### New strings (`site/src/content/design-pass-4.json`)

| Key | Text (DRAFT) | Shown on |
|---|---|---|
| `research.flow.key` | How the tools read the record | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.title` | From the published records to a number you can open | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.steps[0].k` | Published records | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.steps[0].v` | Only what the databases and observatories have published. | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.steps[1].k` | A written rule | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.steps[1].v` | Each count follows a rule stated in words. No AI. | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.steps[2].k` | A figure | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.steps[2].v` | A count, never a score or a ranking. | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.steps[3].k` | Back to the records | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.steps[3].v` | Every number opens the records behind it. | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.flow.span` | The same records, read four ways | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.laws.key` | Comparing what the laws say? | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.laws.title` | Compare laws, clause by clause | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.laws.text` | Compare jurisdictions counts published records. To compare what AI laws actually say, article by article, use the AI Law Provision Matrix. | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.laws.link` | Compare laws in the matrix | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.laws.href` | /ai-law-provisions/ | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.methodLayer` | Method, one layer down | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `research.methodOpen` | The full method of this tool | /research/ (arm page), /research/compare/ (the link to the matrix), every tool page ("Method, one layer down") |
| `figure.tabs.chart` | Chart | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.tabs.table` | Table | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.tabs.method` | Method | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.tabs.comparison` | Comparison | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.tabs.list` | List | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.no` | Fig. {n} | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.compare.headline` | {n} of {m} | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.compare.headlineText` | rows where the counts differ | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.compare.foot` | {n} jurisdictions side by side · counts of published records | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.trends.headlineText` | published records with a year, {from}–{to} | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.trends.headlineOne` | published records with a year, {from} | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.trends.yearUsed` | Year used | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.trends.notInChart` | Not in the chart | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.trends.none` | None | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.trends.readWith` | Read with care | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.trends.computed` | Computed | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.timeline.title` | Dated events per year | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.timeline.headlineText` | dated events in this selection | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.timeline.rules` | The date each kind of event uses | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.timeline.undated` | Not placed | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.signals.title` | Signals per month | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.signals.headlineText` | signals in this selection | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.signals.chartLabel` | Signals per month, newest months | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.signals.month` | Month | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.signals.signals` | Signals | Figure frames of Compare, Trends, Timeline, Signals |
| `figure.signals.notJudgement` | What a signal says | Figure frames of Compare, Trends, Timeline, Signals |
| `methodPage.peel` | Method of one tool: | /research/method/ |
| `methodPage.peelGroup` | Show the method of one tool | /research/method/ |
| `methodPage.whole` | All four | /research/method/ |
| `methodPage.wholeKey` | Research & Analysis | /research/method/ |
| `methodPage.wholeTitle` | One set of rules, four tools | /research/method/ |
| `methodPage.wholeText` | Each tool has its own detailed methodology on its own page: what it reads, the written rule behind every number, its limits and how to cite it. | /research/method/ |
| `methodPage.open` | Open the detailed methodology | /research/method/ |
| `news.sheet` | Daily top five | /news/ and /news/digest/ (the daily top five) |
| `news.day` | Day | /news/ and /news/digest/ (the daily top five) |
| `news.sources` | Sources read | /news/ and /news/digest/ (the daily top five) |
| `news.rule` | Rule | /news/ and /news/digest/ (the daily top five) |
| `news.published` | Published | /news/ and /news/digest/ (the daily top five) |
| `news.stories` | Stories | /news/ and /news/digest/ (the daily top five) |
| `news.ruleKey` | Selected by written rules, without AI | /news/ and /news/digest/ (the daily top five) |
| `news.wordsKey` | The publishers’ own words | /news/ and /news/digest/ (the daily top five) |
| `news.wordsText` | Headlines and summaries are quoted from the publisher. Nothing here is written by aipolicy. | /news/ and /news/digest/ (the daily top five) |
| `news.alsoKey` | Also reported by | /news/ and /news/digest/ (the daily top five) |
| `news.sourcesOne` | 1 source reports this | /news/ and /news/digest/ (the daily top five) |
| `news.sourcesMany` | {n} sources report this | /news/ and /news/digest/ (the daily top five) |
| `news.methodLink` | How the five are chosen, in detail | /news/ and /news/digest/ (the daily top five) |
| `news.methodHref` | /news/digest/#method | /news/ and /news/digest/ (the daily top five) |
| `news.archiveSheet` | Archive | /news/ and /news/digest/ (the daily top five) |
| `news.days` | Days published | /news/ and /news/digest/ (the daily top five) |
| `news.latest` | Latest day | /news/ and /news/digest/ (the daily top five) |
| `publications.plain` | This page lists what aipolicy has published to read at length. Each entry opens the page where the material itself is kept. | /publications/ |
| `publications.methodLink` | How the day’s top five stories are chosen | /publications/ |
| `publications.methodHref` | /news/digest/#method | /publications/ |
| `about.drawingKey` | The building, in one drawing | /about/ → "How aipolicy is built" |
| `about.drawingNote` | The same drawing as on the home page. There you can peel it layer by layer and follow one record through it. | /about/ → "How aipolicy is built" |
| `about.sheet` | How it is built | /about/ → "How aipolicy is built" |
| `about.cells.layers` | Layers | /about/ → "How aipolicy is built" |
| `about.cells.steps` | Sections | /about/ → "How aipolicy is built" |
| `about.cells.status` | Shown | /about/ → "How aipolicy is built" |
| `about.cells.statusValue` | Only what operates | /about/ → "How aipolicy is built" |
| `firewall.key` | The firewall, drawn | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.title` | Public work on one side, paid work on the other | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.public` | Public work | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.publicNote` | The four arms: open records, methods and corrections. | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.paid` | Paid work | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.paidNote` | Advisory: analysis, reports and briefings on request. | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.wall` | Firewall | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.flowYes` | Published material only | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.flowYesNote` | Advisory works from what is already public. | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.flowNo` | No advance findings | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.flowNoNote` | Nothing unpublished crosses, in either direction. | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.label` | Drawing of the firewall between aipolicy’s public work and Advisory: only published material crosses to Advisory; unpublished findings and advance notice never cross. | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `firewall.rules` | The four rules | The firewall drawing: /advisory/, /services/, /about/ (section 09) |
| `advisory.sheet` | Advisory | /advisory/ (title block) |
| `advisory.cells.offer` | Offered | /advisory/ (title block) |
| `advisory.cells.offerValue` | On request | /advisory/ (title block) |
| `advisory.cells.check` | Before any work | /advisory/ (title block) |
| `advisory.cells.checkValue` | Independence check | /advisory/ (title block) |
| `advisory.cells.fees` | Fees | /advisory/ (title block) |
| `advisory.cells.feesValue` | Quoted per enquiry | /advisory/ (title block) |
| `advisory.cells.cert` | Certification | /advisory/ (title block) |
| `advisory.cells.certValue` | None | /advisory/ (title block) |
| `press.key` | aipolicy in brief | /press/ ("aipolicy in brief") |
| `press.oneLine` | aipolicy is the independent record of how AI is governed — and how AI is changing — with every fact linked to its official source. | /press/ ("aipolicy in brief") |
| `press.twoKey` | In two sentences | /press/ ("aipolicy in brief") |
| `press.two` | aipolicy brings together the world’s AI laws, enforcement cases, incidents and government uses of AI in one place, each record linked to its official source. Alongside that record it watches how AI itself is developing — frontier models, safety commitments, risks and economic effects — so anyone can see what exists, what is changing and where the gaps are. | /press/ ("aipolicy in brief") |
| `press.differKey` | What is different | /press/ ("aipolicy in brief") |
| `press.differ` | Most trackers tell you a law exists. aipolicy shows what it actually says, article by article, and compares it across countries. | /press/ ("aipolicy in brief") |
| `press.trustKey` | What you can check | /press/ ("aipolicy in brief") |
| `press.trust[0]` | Every record links to its official source. | /press/ ("aipolicy in brief") |
| `press.trust[1]` | Every change is dated. | /press/ ("aipolicy in brief") |
| `press.trust[2]` | Corrections are public. | /press/ ("aipolicy in brief") |
| `press.armsKey` | The four arms | /press/ ("aipolicy in brief") |
| `press.arms[0].name` | Databases | /press/ ("aipolicy in brief") |
| `press.arms[0].text` | the record of how AI is governed. | /press/ ("aipolicy in brief") |
| `press.arms[0].href` | /databases/ | /press/ ("aipolicy in brief") |
| `press.arms[1].name` | Observatories | /press/ ("aipolicy in brief") |
| `press.arms[1].text` | watch how AI itself, and its effects, are changing. | /press/ ("aipolicy in brief") |
| `press.arms[1].href` | /observatories/ | /press/ ("aipolicy in brief") |
| `press.arms[2].name` | Research & Analysis | /press/ ("aipolicy in brief") |
| `press.arms[2].text` | compare, follow trends, find the evidence. | /press/ ("aipolicy in brief") |
| `press.arms[2].href` | /research/ | /press/ ("aipolicy in brief") |
| `press.arms[3].name` | News & Publications | /press/ ("aipolicy in brief") |
| `press.arms[3].text` | the day’s top AI-policy stories. | /press/ ("aipolicy in brief") |
| `press.arms[3].href` | /news/ | /press/ ("aipolicy in brief") |
| `press.sheet` | Press kit | /press/ ("aipolicy in brief") |
| `press.cells.contact` | Contact | /press/ ("aipolicy in brief") |
| `press.cells.based` | Based in | /press/ ("aipolicy in brief") |
| `press.cells.basedValue` | Bern, Switzerland | /press/ ("aipolicy in brief") |
| `press.cells.verify` | Method | /press/ ("aipolicy in brief") |
| `press.cells.verifyValue` | How we verify | /press/ ("aipolicy in brief") |
| `press.verifyHref` | /how-we-verify/ | /press/ ("aipolicy in brief") |
| `press.filmKey` | Film | /press/ ("aipolicy in brief") |

### Existing wording now shown in new places (unchanged)

| Wording | From | Now also shown |
|---|---|---|
| "In plain words" boxes `research`, `research-compare`, `research-timeline`, `research-trends`, `research-signals`, `research-method` | `content/plain-words.json` (DRAFT) | Under the title of /research/ and of each tool page |
| The detailed methodology of Compare, Trends, Timeline, Signals | `content/methodology/{compare,trends,timeline,signals}.json` (DRAFT) | Under each tool ("Method, one layer down"); summaries and section links on /research/method/ |
| The detailed methodology of the daily top five | `content/methodology/news-top5.json` (DRAFT) | /news/digest/#method (replaces the one-paragraph note at the foot of that page; the paragraph itself is note A of each day) |
| Chart / Table / Method labels of a figure | this file (`figure.tabs`), same words as part 3 | Figure frames of the tools |
| The rules of each kind of event (Timeline) and of each signal (Signals), from the API | `GET /v1/analysis/timelines`, `/signals` | The Method layer of the figure (they were a folded list under the results) |
| The four arms' names | `content/architecture.json` `arms` | The firewall drawing |

### Left out, by rule

- The news page's "From our publications" rail no longer shows "No report or brief has been
  published yet." while none is published: the block is left out until there is one (rule 1). The string stays in
  `content/news/news-publications.json`.

### Part 4 follow-up (1 Dec 2026, lead decisions) — DRAFT, applied

| Where | Old | New (DRAFT) |
|---|---|---|
| `/research/method/`, rule 1 (`content/arms/analysis.json` `method.sections[0].text`) | … Each record was checked against its sources before publication. … The Bias Registry's confidential reports are never read. | … Each record links to its official source; how each database checks its records is on its methodology page. … (the Bias Registry sentence is now `more[0]` with `liveWhen: biasReporting`: shown once the intake operates) |
| Tool methodology, section 3 (`content/methodology/{compare,trends,timeline,signals}.json`) | "… never counted. The Bias Registry's confidential reports are never read." (one paragraph) | The paragraph ends at "never counted."; "The Bias Registry's confidential reports are never read." is its own entry `{ text, liveWhen: "biasReporting" }`, shown once the intake operates. Same in `search.json` section 1 ("Reports sent to the Bias Registry are never in the index."; that block is not shown on a page yet). Wording unchanged. |
| Advisory, firewall rule 1 (`content/arms/advisory.json` `firewall[0].text`) | Registry findings are never shared with Advisory clients before publication, and Advisory is never given advance notice of an investigation touching its clients. | Findings are never shared with Advisory clients before publication, and Advisory is never given advance notice of work that touches its clients. |
| Advisory, firewall rule 2, Recusal (`firewall[1].text`) | We decline advisory engagements from any organisation that is the subject of an open registry investigation, for the duration of that investigation. | We decline advisory engagements from any organisation whose systems aipolicy is examining, for as long as that work is open. |
| Press, page description (`design-pass-4.json` `press.description`; was typed in `press.astro`) | Press contact, boilerplate and brand assets for journalists covering AI bias and accountability. | Press contact, boilerplate and brand assets for journalists covering AI governance and policy. |
| Press, organisation boilerplate (`press.boilerplate`; was typed in the page) | aipolicy — a Swiss-based research project on AI accountability and policy intelligence — is an initiative for AI bias auditing, research built for peer review and regulatory intelligence. Based in Bern, Switzerland, aipolicy is designed to serve private companies, public institutions, European universities and individuals affected by algorithmic decisions. | aipolicy is an independent, evidence-based platform for AI governance and policy, based in Bern, Switzerland. It keeps open, sourced databases on how AI is governed, runs observatories on how AI itself is changing, publishes research and analysis built for peer review, and selects the day's top AI-policy stories by written rules. |
| Press, brand assets (`press.assets`; was typed in the page) | Logo files and screenshots will be published here shortly. Email info@aipolicy.ai for brand assets in the meantime. | For logo files and screenshots, write to info@aipolicy.ai. |

Not changed, same wording elsewhere (for the owner): `/methodology/` (Methodology & independence) still carries the two
old firewall sentences ("Registry findings …", "open registry investigation"); `/in-the-news/` still says "AI bias
auditing"; the Press founder line and "Topics we comment on" still name audits. Once approved, the Advisory and Press
changes need a dated Changelog entry (CLAUDE.md rule 7).

### Part 4 follow-up 2 (1 Dec 2026, lead decisions) — DRAFT, applied

| Where | Old | New (DRAFT) |
|---|---|---|
| `/methodology/` (Methodology & independence), "The firewall" and "Recusal" | The two sentences typed in the page ("Registry findings are never shared …", "… subject of an open registry investigation …") | The page now reads `content/arms/advisory.json` `firewall[0]` and `[1]`: the same two sentences as on /advisory/ (table above), written once |
| `/in-the-news/`, description and intro | … aipolicy's work on AI bias auditing and accountability. | … aipolicy's work on AI governance and policy. |
| Press, founder line (`design-pass-4.json` `press.founder`; was typed in the page) | Founder. Research and advisory work on algorithmic fairness, EU AI Act compliance, and audit methodologies. | Founder. Research on algorithmic fairness, AI governance and the EU AI Act. |
| Press, "Topics we comment on", third topic (`content/press.json`) | Audit & methodology: Independent audits of high-risk AI · Bias measurement methodology · Model & dataset documentation | Evaluation & methodology: Published evaluations and audits of AI systems · Bias measurement methodology · Model & dataset documentation |
| Search methodology, "Never in the index" (`content/methodology/search.json`; not shown on a page yet) | One sentence: "Bias Registry reports; internal notes of any dataset; …" | A list of the same six items; "Bias Registry reports" carries `liveWhen: biasReporting` |
| Meta description of a record of Enforcement, Evaluations, Impact Assessments, Accountability, Standards Implementation (`site/src/lib/seo/pages.js` `observatoryDescription`) | "<status>. <first sentence of the summary>" | The same, closed by "Record <ID>." (e.g. "… Record EN-359E0F36."), so that no two records share a description. Generated text, shown by search engines only |

Still for the owner, not changed: the heading of `/methodology/` section 01 says "We also run a registry of
algorithmic harm"; `/in-the-news/` shows an empty state ("No coverage published yet.").

### Proposed Changelog entry (CLAUDE.md rule 7) — DRAFT, not published; for the owner's approval

- **Version:** next patch version · **Date:** 2026-12-01 · **Tag:** policy · wording
- **Title:** Advisory, Press and methodology wording brought in line with what operates today
- **Description:** A claims pass over Advisory, the Press kit and the method pages. Several sentences described
  services that do not operate (an incident registry's investigations, audits) or said more about checking than is true
  of every record.
- **Bullets:**
  - Advisory and Methodology & independence, firewall rule: "Registry findings are never shared …" now reads "Findings
    are never shared with Advisory clients before publication, and Advisory is never given advance notice of work that
    touches its clients."
  - Advisory and Methodology & independence, recusal rule: "… the subject of an open registry investigation …" now
    reads "We decline advisory engagements from any organisation whose systems aipolicy is examining, for as long as
    that work is open."
  - Press kit: the boilerplate, the page description and the founder line no longer name "AI bias auditing" or audit
    work; the third comment topic is "Evaluation & methodology"; the brand-assets note no longer promises files
    "shortly" and gives the address to write to. In the News: the same description change.
  - Research & Analysis method, rule 1: "Each record was checked against its sources before publication" now reads
    "Each record links to its official source; how each database checks its records is on its methodology page."
  - Tool methodologies (Compare, Trends, Timeline, Signals): the sentence on the wording's approval status is replaced
    by "Every change to this method is dated in the changelog."; sentences about the Bias Registry are shown only
    while its intake operates.

### Part 4 follow-up 3 (1 Dec 2026, lead decisions) — DRAFT, applied

| Where | Old | New (DRAFT) |
|---|---|---|
| `/methodology/`, section 01 heading (`design-pass-4.json` `independence`) | We are building a paid advisory service. We also run a registry of algorithmic harm. Those two facts have to be separated by structure, not by good intentions. | While the Bias Registry intake is off (`biasReporting`): "We are building a paid advisory service next to our public work. The two have to be separated by structure, not by good intentions." The old heading is kept (`withRegistry`) and returns by itself when the intake is switched on. |
| `/in-the-news/` | An empty page ("No coverage published yet.") | Hidden, with its footer link, while `site/src/content/press-coverage.json` has no entry; the address forwards to `/press/`. It appears by itself at the first build after an entry is added (`content/features.json` `pressCoverage`, `onWhenData`). No wording change. |
| Meta description of a record (first sentence of its summary) | Cut at the first full stop, also inside "N.D.", "Inc.", "No.", "Art.", "U.S.", "e.g." | Abbreviations no longer end the sentence (`site/src/lib/seo/pages.js` `firstSentence`). Generated text. |
