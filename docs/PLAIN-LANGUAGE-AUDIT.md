# Plain-language audit of the gateway pages — 1 Dec 2026

Usability review fix 21 asks for reading grade ≤ 8 on gateway pages (problem 8: "Reading level grade 10–13 on gateway pages; … jargon unexplained"). This audit measures the 15 gateway pages from their content JSON and proposes DRAFT rewrites of the hardest sentences. **Proposals only: no content file was edited** (CLAUDE.md working rule). Glossary and "In plain words" drafts: docs/WORDING-PACK-GLOSSARY.md.

## Which 15 pages

The site is not public yet, so there are no visit counts. The 15 pages are the ones a first-time visitor reaches first: the home page, the four entries of the main menu and the hub pages under them, the most linked databases and tools (Home tiles, menus, the persona review's task paths), About and Methodology.

## Method

- **Text measured:** the visible prose of each page as stored in its content JSON (keys beginning with `_`, addresses, colours and labels under six words left out). Text written inside components and live figures from the API are not included. Placeholders such as `{n}` count as one word.
- **Formula:** Flesch-Kincaid grade = 0.39 × words per sentence + 11.8 × syllables per word − 15.59.
- **Syllables:** the standard vowel-group counter (the one most FK tools use). As a check, the same text was also measured with dictionary hyphenation (pyphen), which counts fewer syllables; that column is shown too. The real grade is likely between the two.
- **Two numbers per page:** *lead* = the paragraph(s) a visitor reads first (title lede and the first explanatory note); *all prose* = every sentence of six words or more in the page's content sections.
- Product names (aipolicy, Observatories, Intelligence Hub, Global Algorithm Register) count as long words and add up to about one grade; they are not rewritten.
- Scripts and raw results: session scratchpad (`fk.py`, `fk.json`, `rewrites.py`).

## Results

| # | Page | Route | Lead grade | Lead grade (hyphenation check) | All prose grade | Words (all prose) | Words per sentence | Lead grade after the DRAFT rewrites | All prose after |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Home | `/` | **11.3** | 9.2 | **9.4** | 133 | 12.1 | 7.0 | 6.8 |
| 2 | Databases | `/databases/` | **8.1** | 5.4 | **10.6** | 365 | 14.0 | 6.1 | **9.0** |
| 3 | Observatories | `/observatories/` | 7.8 | 6.9 | **8.5** | 509 | 12.7 | 5.5 | 7.4 |
| 4 | Research & Analysis | `/research/` | **13.1** | 10.5 | **14.4** | 314 | 20.9 | 7.0 | **8.8** |
| 5 | About | `/about/` | **12.8** | 11.0 | **10.8** | 329 | 17.3 | **8.2** | **8.6** |
| 6 | Methodology & independence | `/methodology/` | **10.1** | 8.4 | **10.6** | 449 | 14.5 | **8.9** | **8.7** |
| 7 | Intelligence Hub | `/intelligence-hub/` | 8.0 | 6.1 | 7.9 | 254 | 11.5 | 5.6 | 6.6 |
| 8 | AI Bias (Bias Registry arm) | `/registry/` | **13.2** | 12.2 | **15.2** | 508 | 18.1 | 7.9 | **11.6** |
| 9 | AI Incident Map | `/registry/incident-map/` | **8.7** | 7.3 | 7.2 | 370 | 14.2 | 6.8 | 6.1 |
| 10 | AI Law & Standards | `/intelligence-hub/law-and-standards/` | **9.3** | 6.6 | **8.1** | 330 | 12.7 | 8.0 | 7.0 |
| 11 | Global Algorithm Register | `/intelligence-hub/algorithm-register/` | **9.9** | 7.5 | **9.3** | 337 | 14.7 | **8.5** | 7.6 |
| 12 | Enforcement & Litigation | `/enforcement/` | **14.1** | 12.3 | 7.6 | 203 | 10.7 | 6.8 | 5.4 |
| 13 | AI Law Provision Matrix | `/ai-law-provisions/` | 6.0 | 5.4 | 7.4 | 415 | 15.4 | 6.0 | 6.1 |
| 14 | Accountability & Remedy | `/accountability/` | **10.0** | 8.6 | **8.1** | 288 | 14.4 | 6.5 | 6.0 |
| 15 | Compare jurisdictions | `/research/compare/` | **8.1** | 6.4 | 5.4 | 185 | 11.6 | 3.9 | 4.0 |

Bold = above grade 8. Before: 12 of 15 leads are above grade 8 (worst: Enforcement 14.1, AI Bias 13.2, Research & Analysis 13.1, About 12.8, Home 11.3). With the rewrites below, every lead but three is at or under 8; the three left (Methodology 8.9, Algorithm Register 8.5, About 8.2) are held up by product names and by sentences not rewritten here. Page-wide grades stay above 8 on AI Bias (11.6), Databases (9.0), Research (8.8), Methodology (8.7) and About (8.6) because of long lists in cards and capability texts that this audit does not rewrite one by one.

## What makes the text hard (in order of effect)

1. **Long lists in one sentence.** Most hard sentences are a list of 6–12 nouns joined by commas, colons and em dashes ("laws that apply and in the pipeline, institutions, enforcement decisions, incidents with outcomes, …"). Split into 2–3 sentences, keep 3–4 examples, say "and more".
2. **Abstract nouns where a verb would do:** governance, implementation, availability, corroboration, verification, procedural status, classification. Prefer "how AI is governed", "put into practice", "checked", "how far the matter has got".
3. **Unexplained terms on entry pages:** jurisdiction, procedural status, evidence class, codebook, provision, binding, legal basis, practical availability, primary source, algorithmic, observatory, tracker, impact assessment, settlement without admission. All are now in the glossary for tap-to-define.
4. **Two ideas joined by a semicolon** (Enforcement standing note, Law & Standards dev note, Compare lede). Use full stops.
5. **Meta descriptions** (`description`) are among the hardest text on several pages (Research 21.3, Observatories 19.3, Databases 17.0, Enforcement 15.2). They are read in search results and by screen readers; rewrite them last, after the visible lede is approved.

## Content-rule issues found while reading (for the owner; not wording-level)

These lines are visible on gateway pages and conflict with CLAUDE.md rule 1 ("Everything shown is Live"; built features that cannot operate are hidden) or with fix 18. They need a decision, not a rewrite:

- **"In build" / "in development" still in public copy:** Home `page.arms.flow` ("The Observatories, in build"); About `hero.intro` ("The platform is in development") and `arms[1].desc`; Observatories `badge` "In build" and `description`; Research `page.description` and `page.ask` (Ask aipolicy "in build, for paying subscribers"); Law & Standards `landing.inBuild` (real-time alerts and Ask aipolicy); Provision Matrix `common.draft` ("Draft: in development"); AI Bias `header.badge`/`header.intro`; Databases `biasRegistry.kicker`; navigation `status` "In build" on two menu items; footer blurb ("Audits and a global incident registry are in development").
- **Features described that do not operate yet:** AI Bias page capabilities and steps (referral to legal aid, expert triage, pattern detection, "risk forecasting"); the whole /methodology/ page describes the Bias Registry's intake pipeline in the present tense ("The report is stored and the reporter is given a claim code") while intake is hidden. Home arms text "Daily AI policy news" while AI-written news is hidden.
- **Headline figure:** "110+ jurisdictions in scope" (Home stats, Hub description, Law & Standards landing) vs "100+" in CLAUDE.md rule 2 — fix 18 asks for one figure.
- **"Ten open databases"** counts the Bias Registry, which is hidden until Live.
- The rewrites below drop "in build" where a sentence was rewritten anyway; they do not decide the status question.

## Proposed DRAFT rewrites of the hardest sentences

Each rewrite keeps the facts of the original and adds none. A few drop words to shorten a sentence ("in build", "daily", "Ten", "risk forecasting", "runs studies built for peer review" on Home, some list items); those touch the content-rule issues above and need the owner's decision. Grades are for the single sentence or passage. Product names are kept.

### Home (`/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `home.json page.hero.intro` | It brings together sourced databases, monitoring and human expertise to follow regulation, algorithmic bias and emerging developments, for a more transparent, fair and accountable AI future. | 19.1 | It brings together sourced databases, monitoring and human experts. They follow AI rules, unfair AI and new developments. The aim is AI that is more open, fair and accountable. | 7.7 |
| `home.json page.hero.intro` | aipolicy is an independent platform for AI governance, policy and research. | 13.4 | aipolicy is independent. It looks at how AI is run, the rules for it, and research on it. | 5.0 |
| `home.json page.arms.flow` | The Databases hold sourced records on AI bias, AI law and public-sector AI. The Observatories, in build, follow six fields of AI as they develop. Research & Analysis compares and charts what the records show, and runs studies built for peer review. News & Publications brings daily news, aipolicy monthly, and reports and briefs. | 8.1 | The Databases hold sourced records on AI bias, AI law and AI in public services. The Observatories follow six fields of AI as they change. Research & Analysis compares and charts what the records show. News & Publications brings AI policy news, aipolicy monthly, reports and briefs. | 7.4 |

### Databases (`/databases/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `arms/five-arms.json databases.description` | Ten open aipolicy databases in two groups: AI Bias (reports, documented cases, evaluations, remedies) and the Intelligence Hub (AI law, enforcement, public-sector AI). | 17.0 | Open aipolicy databases in two groups. AI Bias covers harm cases, tests of AI systems and remedies. The Intelligence Hub covers AI law, enforcement and AI in public services. | 7.7 |
| `arms/five-arms.json databases.lede` | The aipolicy databases in one place: AI Bias, built around people's reports and documented cases, and the Intelligence Hub, on AI law, enforcement and public-sector AI. | 15.0 | Here are all our databases. AI Bias is about what happens to people: cases, tests and remedies. The Intelligence Hub is about AI law, how it is enforced, and AI in public services. | 5.5 |
| `arms/databases.json cards.groups[hub].note` | Six databases on the rules and how they are applied: AI law and standards, enforcement, public-sector algorithms, impact assessments, and how standards and governance are implemented. | 15.9 | Six databases on the rules and how they are used. They cover AI laws and standards, how laws are enforced, AI used by public bodies, impact reviews, and rules put into practice. | 7.2 |

### Observatories (`/observatories/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `arms/observatories.json description` | Six aipolicy observatories, in build: each follows one field of AI as it changes — model releases, compute, research, conferences, safety, risk, geopolitics and socioeconomic impact — with its own sources and trackers, reviewed by a person. | 19.3 | Six observatories. Each follows one field of AI as it changes, such as new models, computing power, research, safety, risk, world politics or jobs. A person checks every item. | 7.3 |
| `arms/observatories.json lede` | An observatory is a monitoring service for one field of AI: it follows what is new — model releases, compute, papers, conferences, frameworks — with its own sources and trackers, and shows what is happening. | 16.2 | An observatory watches one field of AI and shows what is new. Think of new models, computing power, papers, meetings and safety plans. Each one has its own sources and trackers. | 5.2 |
| `arms/observatories.json items[ai-safety].short` | Which safety commitments AI developers made and what public evidence shows of their delivery, how their safety frameworks change, and what safety research is published. | 15.9 | The safety promises AI developers made, and the public proof that they kept them. How their safety frameworks change. What safety research is published. | 6.7 |

### Research & Analysis (`/research/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `arms/analysis.json tools[compare].text` | Two to four jurisdictions side by side: laws that apply and in the pipeline, institutions, enforcement decisions, incidents with outcomes, public-sector algorithms, assessments, evaluations, standards, governance indicators and observatory facts — each count linked to its records. | 22.7 | Compare two to four places side by side. See laws in force and on the way, public bodies, enforcement, incidents, AI in public services, tests, standards and more. Each count links to its records. | 4.8 |
| `arms/analysis.json page.lede` | Our own research — the Research Lab, reports and the research programme, built for peer review — and tools that analyse the published records of the aipolicy databases and observatories: compare jurisdictions side by side, follow events on a timeline, read trends and significant developments. | 22.0 | Our own research, built for peer review: the Research Lab, reports and the research programme. And tools that work on the published records: compare places, follow a timeline, and see trends and notable changes. | 7.7 |
| `arms/analysis.json page.description` | aipolicy Research & Analysis: Ask aipolicy (in build, for paying subscribers), the Research Lab and research programme, and data analysis tools that compare jurisdictions, chart records over time and list significant developments, counted from published records. | 21.3 | Research & Analysis: our research, and tools that compare places, chart records over time and list key changes. Every count comes from published records. | 6.9 |
| `arms/analysis.json tools[signals].text` | Significant developments month by month, flagged by written rules: binding instruments adopted or in force, major enforcement decisions, incidents with a court or regulator outcome, new evaluations and policy developments. | 20.5 | Key changes, month by month, picked by written rules. For example: binding laws that are passed or start to apply, big enforcement decisions, and incidents a court or a regulator has decided. | 8.7 |
| `arms/analysis.json page.analysis.note` | Tools that analyse the published records of the aipolicy databases and observatories by written rules, without AI. | 13.9 | Tools that work on the published records of our databases and observatories. They follow written rules and use no AI. | 6.6 |

### About (`/about/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `about.json alignment.text` | Research & Analysis compares what the records show and plans studies, built for peer review, on whether assurance methods hold outside the settings they were tested in. | 12.7 | Research & Analysis compares what the records show. It also plans studies, built for peer review, on one question: do the methods used to check AI still work outside the tests where they were tried? | 7.0 |
| `about.json alignment.text` | aipolicy works on the practical side of that question: the gap between what a system was designed or approved to do and what it then does to real people. | 12.0 | We work on the practical side. That is the gap between what a system was built or cleared to do, and what it then does to real people. | 3.8 |
| `about.json arms[observatories].desc` | Observatories watch how AI itself, and its effects, are changing: six observatories, in build, on frontier AI, safety, risk, geopolitics, socioeconomic impact and research. | 17.4 | Observatories watch how AI itself, and its effects, are changing. There are six. They cover frontier AI, safety, risk, world politics, the economy and society, and research. | 8.0 |
| `about.json hero.intro` | aipolicy, based in Bern, Switzerland, follows how AI is governed and how it affects people, from the first documented case to the final rule. | 12.0 | aipolicy is based in Bern, Switzerland. It follows how AI is governed and how it affects people, from the first documented case to the final rule. | 7.2 |

### Methodology & independence (`/methodology/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `methodology.json levels[1].desc` | One first-person account, internally consistent, no external corroboration yet. | 18.1 | One person's own account. It hangs together, but nothing outside confirms it yet. | 5.1 |
| `methodology.json limits[1].desc` | Equalised error rates, calibration and predictive parity cannot generally all be satisfied at once, and choosing between them is a normative decision rather than a technical one. | 17.7 | Common tests of fairness usually cannot all be met at the same time. Choosing between them is a question of values, not of technique. | 6.3 |
| `methodology.json levels[4].desc` | Verified against the system itself or its documentation — through testing, disclosure, regulatory record or the operator’s own admission. | 17.7 | Checked against the system itself or its papers. This can be by testing, by what was disclosed, by a regulator's record, or by what the operator admitted. | 7.6 |
| `methodology.json stages[04].desc` | Evidence is examined, corroboration is sought from public records, filings and reporting, and a second reviewer must agree before anything is published. | 16.1 | We examine the evidence. We look for support in public records, court papers and the press. A second reviewer must agree before anything is published. | 7.0 |
| `methodology.json limits[0].desc` | People who know they were harmed by an algorithm are a small and non-random subset of those who were. | 7.3 | Only some of the people harmed by an algorithm know it, and they are not a random group. | 6.5 |
| `methodology.json limits[0].desc` | Our corpus shows where harm surfaces, not how often it occurs. | 4.8 | Our reports show where harm comes to light, not how often it happens. | 4.0 |

### Intelligence Hub (`/intelligence-hub/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `hub/ui-register.json entrance.description` | Open, sourced databases on AI governance, updated monthly: the Global AI Law & Standards Database (110+ jurisdictions in scope) and the Global Algorithm Register. | 14.4 | Open databases on how AI is governed. Each fact has its source, and they are updated each month. They include the Global AI Law & Standards Database and the Global Algorithm Register. | 5.9 |
| `hub/ui-register.json entrance.living.text` | Between one update and the next, records can be added, corrected or withdrawn, so a figure or a record you see today may read differently later. | 11.8 | At each update, records can be added, corrected or withdrawn. So a figure you see today may change later. | 4.3 |
| `hub/ui-register.json entrance.lede` | Open databases on how artificial intelligence is governed and used, kept apart and never mixed. | 11.5 | Open databases on how AI is governed and used. Each one is kept separate. | 4.0 |

### AI Bias (Bias Registry arm) (`/registry/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `arms/registry.json capabilities[06].detail` | Employees reporting bias in systems built by their own employer face distinct legal exposure. aipolicy is not a designated reporting channel under EU Directive 2019/1937, and filing here confers no protection under it — we say so at the point of submission, explain which channels do carry protection in the relevant jurisdiction, and can refer reporters to legal advice before they submit anything. | 29.4 | If you report bias in a system your own employer built, your legal position is different. We are not an official channel under EU Directive 2019/1937. So a report here gives you no protection under it. We tell you this before you send it, and we name the channels that do protect you. | 5.8 |
| `arms/registry.json steps[02].detail` | Before any report enters the public dataset, it will undergo independent verification against our structured taxonomy — checking plausibility and internal consistency without ever requiring the reporter to submit identifying evidence. | 24.4 | Before a report goes into the public data, a reviewer checks that it makes sense. You never have to send papers that show who you are. | 5.4 |
| `arms/registry.json capabilities[02].detail` | Reporters who ask for help are planned to be routed, confidentially, to vetted legal-aid organisations, advocacy groups or regulators relevant to their sector and jurisdiction — aipolicy will never share contact details without explicit, separately-recorded consent. | 23.3 | If you ask for help, we plan to pass your case on in confidence. It would go to checked legal-aid groups, campaign groups or regulators for your sector and country. We never share your contact details without your clear, separate consent. | 6.4 |
| `arms/registry.json header.intro` | The structured database is designed for pattern detection, trend analysis and risk forecasting for researchers, regulators and the public. | 15.4 | The data is built to help researchers, officials and the public spot patterns and trends. | 7.6 |
| `arms/registry.json header.intro` | A confidential reporting platform, in build, for individuals who have experienced unequal treatment, discrimination or other harms from AI systems. | 15.8 | A private place to report unfair treatment, discrimination or other harm from AI systems. | 10.1 |

### AI Incident Map (`/registry/incident-map/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `incident-map.json banner.settlementNote` | A settlement without admission is not a finding, and the organisation did not accept liability. | 13.1 | A settlement is not a finding. The organisation did not accept legal blame. | 6.9 |
| `incident-map.json common.devNote` | It is a selection of documented cases, not a count of all harm caused by automated systems, and coverage is uneven between countries and languages. | 12.6 | It is a selection of documented cases, not a count of all harm. Some countries and languages are better covered than others. | 5.3 |
| `incident-map.json dash.read` | Every case here is documented by a court, a regulator, an official inquiry or the press, and each one shows how far the matter has got. | 11.8 | Every case here is documented by a court, a regulator, an official inquiry or the press. Each one shows how far the matter has got. | 6.7 |
| `incident-map.json dash.lede` | A sourced map and timeline of documented cases in which an automated system harmed people, or is alleged in legal proceedings to have done so. | 11.6 | A map and timeline of cases in which an automated system harmed people, or is alleged in legal action to have done so. Each case has its sources. | 5.5 |

### AI Law & Standards (`/intelligence-hub/law-and-standards/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `hub/ui.json dash.licence` | Licence: aipolicy's own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. | 16.5 | Licence: you may reuse our own work in this database under CC BY 4.0 if you credit aipolicy. This covers our summaries, labels, layout and codebook. | 7.6 |
| `hub/ui.json landing.description` | A source-based living database of AI laws, strategies and institutions, updated monthly and built to cover 110+ jurisdictions in scope. | 12.9 | A database of AI laws, strategies and public bodies, each with its sources. It is updated monthly, with 110+ jurisdictions in scope. | 5.9 |
| `hub/ui.json common.devNote` | It shows published records only, each with its own verification label; records that have not been checked against the primary source say so. | 11.3 | It shows published records only. Each has a label that says how far it was checked against the original source. | 4.8 |

### Global Algorithm Register (`/intelligence-hub/algorithm-register/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `hub/ui-register.json methodology.sections[what].body[0]` | The Global Algorithm Register is a database of algorithmic and AI systems that public bodies themselves have declared in official registers and inventories. | 16.5 | This register lists AI and other computer systems that public bodies have named in their own official lists. | 9.8 |
| `hub/ui-register.json dash.description` | A living database, updated monthly, of AI and algorithmic systems that public bodies have declared in official registers, each with a link to its official source. | 14.5 | AI and other automated systems that public bodies have declared in official lists. Updated monthly. Each links to its official source. | 6.2 |
| `hub/ui-register.json methodology.sections[what].body[1]` | Every entry was taken from a source that was actually retrieved: a downloaded file, the answer of a public interface, or the entry's own web page. | 12.7 | Every entry comes from a source we really opened. That can be a downloaded file, a public data service, or the entry's own web page. | 6.3 |
| `hub/ui-register.json dash.lede` | Algorithmic and AI systems that public bodies have declared in official registers and inventories, brought into one database. | 14.4 | AI and other computer systems that public bodies have named in their official lists, brought together in one place. | 9.8 |
| `hub/ui-register.json dash.caveat` | Bodies that are exempt from declaring, for example in defence and intelligence, are absent. | 10.9 | Bodies that do not have to declare, for example in defence and intelligence, are missing. | 9.1 |

### Enforcement & Litigation (`/enforcement/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `enforcement.json explorer.lede` | Investigations, complaints, decisions, sanctions and appeals by courts, regulators and data protection authorities concerning AI systems — each with its official source and its procedural status. | 18.7 | Investigations, complaints, decisions, fines and appeals about AI systems. They come from courts, regulators and data protection bodies. Each has its official source and shows how far the matter has got. | 7.9 |
| `enforcement.json explorer.standingNote` | An investigation, a complaint or a preliminary finding is not a decision; a settlement is not a finding of wrongdoing; an overturned decision no longer stands. | 15.9 | An investigation, a complaint or a first view is not a decision. A settlement is not a finding of wrongdoing. A decision that was overturned no longer stands. | 6.6 |
| `enforcement.json explorer.description` | Regulatory enforcement and court cases concerning AI systems, with official sources and procedural status. | 15.2 | Action by regulators and courts about AI systems. Each has its official source and shows how far it has got. | 4.8 |

### AI Law Provision Matrix (`/ai-law-provisions/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `law-provisions.json method.limits` | Limits: nine instruments in this first batch; implementing rules are not coded; the first release was checked by program and by an independent AI check, not yet cell by cell by a person or by a native speaker of Korean, Japanese or Chinese. | 18.2 | Limits: this first batch has nine laws. Rules made under those laws are not coded. The first release was checked by a program and by an independent AI check. A person, or a native speaker of Korean, Japanese or Chinese, has not yet checked it cell by cell. | 4.6 |
| `law-provisions.json method.items[5]` | Where the official text is not in English, the quotation is given in the original language with a working translation by aipolicy, marked as not official. | 14.5 | If the official text is not in English, we quote it in the original language. We add our own working translation, marked as not official. | 6.7 |
| `law-provisions.json method.items[1]` | Cells are coded from the official text only (official journal, government gazette or legislature site), never from summaries. | 13.1 | Each cell is read from the official text only, such as the official journal or the parliament's website. We never use summaries. | 6.9 |

### Accountability & Remedy (`/accountability/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `accountability.json explorer.lede` | Ways to obtain an explanation, a human review, to complain, appeal or seek a remedy when AI or automated systems are used — per country and institution, with the legal basis and the practical availability each shown with its own source. | 19.5 | Ways to get an explanation or a human review, to complain, to appeal or to seek a remedy when AI or automated systems are used. Listed by country and body. The right in law and how it works in practice each have their own source. | 6.0 |
| `accountability.json explorer.standingNote` | Every record shows the legal basis (the formal right) and the practical availability (a procedure documented by the institution, or evidence of use with its period) separately, each with its own source. | 18.6 | Every record shows two things apart, each with its own source. The legal basis is the right in law. The practical availability is a procedure the body documents, or proof that people used it, with the period. | 7.4 |
| `accountability.json common.lawNotPractice` | The legal basis and the practical availability are shown separately, each with its own source. | 12.3 | The right in law and how it works in practice are shown apart, each with its own source. | 4.5 |

### Compare jurisdictions (`/research/compare/`)

| Where | Current text | Grade | DRAFT rewrite | Grade |
|---|---|---|---|---|
| `arms/analysis.json compare.lede` | Two to four jurisdictions side by side, from the published records of every aipolicy database and observatory. | 13.9 | Compare two to four places side by side. The figures come from the published records of all our databases and observatories. | 5.9 |
| `arms/analysis.json compare.lede` | Each count is the number the database's own list shows for the same filter, and links to it; the records behind it are listed with their sources. | 9.4 | Each count matches the database's own list for the same filter, and links to it. The records behind it are listed with their sources. | 3.3 |
| `arms/analysis.json compare (counts note)` | Every count is a count of published records; a larger number means more has been recorded so far, not better or stricter governance. | 10.8 | Every count is a count of published records. A bigger number means more has been recorded so far. It does not mean better or stricter rules. | 4.1 |

## Also recommended (layout, from the same review)

- Put the page's "In plain words" box (plain-words.json) under the lede on every database, observatory and tool page.
- Mark the page's glossary terms (plain-words.json `terms`) as tap-to-define on first use.
- Left-align body text and switch off hyphenation on phones (fix 22); justified text makes long words harder to read.
- Keep sentences to 20 words or fewer in ledes and notes; one idea per sentence; lists of more than four items as bullet lists.
- Before launch, test the rewritten ledes with the low-literacy and non-native persona (7a), as the review advises.
