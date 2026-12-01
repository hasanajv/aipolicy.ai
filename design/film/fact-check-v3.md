# aipolicy introduction film, version 3 — fact check

Checked on 1 Dec 2026 against the repository (`/home/user/aipolicy.ai/design_handoff_aipolicy_site`). Paths are relative to that folder; "line" is the line in the file on that date.

**Version 3 changes four things from version 2, in both variants and all cuts, and nothing else:** (1) "Every record links to its official source." / "Every fact links to its source, with the date it was checked."; (2) the databases are listed in the four subject groups of the site (ten in the launch film, nine in the pre-launch film); (3) the observatory chart shows no values at all; (4) "Every later change is approved by a person." The rows concerned are marked **v3**.

**Two variants.** *Both* = in the launch and the pre-launch film. *Launch* = in the launch film only (Ask aipolicy, Report AI bias, Research Lab, aipolicy monthly): these features are built but operate only once their prerequisite exists (owner rule "Everything visible is Live", `docs/architecture/DECISIONS.md` line 266; `CLAUDE.md` rules 1 and 4), so the pre-launch film leaves them out.

**Result column.** *Proven* — repeats or follows directly from wording or data in the repository. *Proven, new wording* — the fact is there, the sentence is new. *Lead's wording* — a line given by the coordinator as verified (trust, differentiator, promises lines); the repository copy of `docs/WORDING-PACK-FRAMING.md` does not yet contain the section "Revised after the competitor check", so I could not check those lines against the file. *Owner to decide* — listed again at the end.

No status label ("live", "in build", "planned", "in development") appears in either film. No count of records, countries or jurisdictions appears. Numbers shown: 10 databases (launch film), 6 observatories, 4 data tools, 20 laws, 31 questions, 7 steps, "up to five", and the dates and identifiers of two real records.

## 1. Problem and brand (both)

| On screen | Proof | Result |
|---|---|---|
| "AI rules, cases and developments are scattered." "Hard to compare. Hard to check." Card labels: Law, Court judgment, Regulator's decision, Public register, Model release, Safety framework, Research paper, Standard, Impact assessment, Incident, Guidance, Export control | Framing of the problem, not a claim about aipolicy. The kinds named are the kinds of source and record aipolicy reads: `site/src/content/architecture.json` lines 23–40 and the source examples from line 470. | Proven, new wording |
| Logo; "Fair AI, for all." | `site/src/content/app-promo.json` line 4; logo geometry from `site/src/lib/logo.js`. | Proven |
| "An independent record of how AI is governed, and how AI is changing." | Wording decided by the lead for version 2. "aipolicy is an independent platform…" (`site/src/content/home.json` line 288); "Databases are the record of how AI is governed. Observatories watch how AI itself, and its effects, are changing." (`DECISIONS.md` line 262). | Proven, new wording |
| "aipolicy.ai" | Project domain; `site/src/content/about.json` line 110 (`info@aipolicy.ai`). | Proven |

## 2. How it is built: the building (both)

The drawing follows concept C "The Blueprint" with concept A's "follow one record" (`design/arch-concepts/`, adopted by the owner: `DECISIONS.md`, entry "Architecture visuals and platform-wide design language").

| On screen | Proof | Result |
|---|---|---|
| "Built on public, free sources." "The foundations." | "Public and free sources only." `architecture.json` line 23. The film avoids the word "only" as instructed. | Proven, new wording |
| Gazettes & legislatures · Regulators & courts · Public registers · AI developers · Research | `architecture.json`, source nodes from line 293. | Proven |
| **v3** "Every record links to its official source." | Wording given by the coordinator for version 3. Support: "every record lists its sources" (`site/src/content/architecture.json` line 560); each record page links its sources (for example "Official decision" on the enforcement record shown later). **Limit:** some records rest on secondary reporting, not an official source (evidence class "Secondary reporting"). | Lead's wording · Owner to decide (1) |
| **v3** "Every fact links to its source, with the date it was checked." | Wording given by the coordinator for version 3. Support: `architecture.json` line 560; record contract "evidence with retrieval time" (`docs/ROADMAP-RESEARCH-GRADE.md`, foundation item 5, in warn mode). | Lead's wording |
| Hall labels: COLLECT · CHECK · EVIDENCE CLASS · REVIEW GATE · A PERSON APPROVES · ONE MONTHLY CYCLE | `architecture.json` diagram nodes: Collect, Check ("against the source", line 327), Evidence class, Review gate (line 335), Monthly cycle. "A person approves": next row. | Proven |
| (unchanged from v2; note that step 2 still reads "Checked against its source") Follow one record: "Collected from a public source" → "Checked against its source" → "Evidence class recorded" → "A person approves" → "Stored once, as one record" | Stages of the monthly cycle in `architecture.json` (section "The monthly cycle": Collect, Check — "Checks each record against its source and gives it an evidence class", Review gate, Record system). "One record, kept in one place" line 72. | Proven, new wording |
| **v3** "Every later change is approved by a person." | Wording given by the coordinator for version 3. `docs/architecture/DECISIONS.md` line 259: "Every monthly update after the first release goes to the admin review queue and is approved by a person; no automatic approval." "Later" covers the fact that the first release of the Provision Matrix and the observatory trackers was approved on an independent AI check. | Lead's wording |
| "Corrections are public and dated." | `architecture.json` line 61 and the corrections section. | Proven |
| "One shared record system." "Each record is kept once, in one place." Archive labels: RECORDS · EACH KEPT ONCE · SEARCH INDEX | `architecture.json` lines 69–75 ("Shared record system", "One record, kept in one place", "Search across all published records"). The film does **not** show links between records or law-in-practice chains. | Proven |
| "Four arms, built on the same records." Rooms: Databases · Observatories · Research & Analysis · News & Publications | `architecture.json` line 93 and arms from line 132. | Proven |
| Terrace: Search · Data & API · Citations (+ "Ask aipolicy" in the launch film) | `architecture.json`, "What you can use", lines 105–117. Alerts are not drawn. | Proven |
| Title block: "aipolicy · SECTION A–A · HOW IT IS BUILT · NOT TO SCALE"; level labels "Public sources", "Checking hall", "The archive", "Four arms", "Open terrace" | Drawing conventions from concept C (`design/arch-concepts/src/c.js`). | Proven |

## 3. Databases (both, except where marked)

| On screen | Proof | Result |
|---|---|---|
| "The record of how AI is governed." | `DECISIONS.md` line 262; `site/src/content/arms/five-arms.json` line 154. | Proven |
| **v3** Launch: "Ten databases, in four subject groups." Pre-launch: "Nine databases, in four subject groups." | The four subject groups of the Databases arm: `site/src/content/arms/databases.json`, `cards.groups` (titles at lines 132, 143, 153, 163); `site/src/components/arms/DatabasesArm.jsx` lines 4–5 and 12–13 ("The Bias Registry is left out until its intake operates"). Ten names are listed in those groups, nine without the Bias Registry. | Proven |
| **v3** Laws and rules: Global AI Law & Standards Database · AI Law Provision Matrix · Standards Implementation Tracker | `databases.json`, group `laws`: law-and-standards, law-provisions, standards-implementation; names from `cards.items`. | Proven |
| **v3** AI in government: Global Algorithm Register · AI Impact Assessment Registry. Oversight and enforcement: AI System Evaluation & Audit Database · AI Enforcement & Litigation Tracker. Harm and remedy: AI Incident Map · AI Accountability & Remedy Database · (launch) aipolicy Bias Registry | Same file, groups `government`, `oversight`, `harm`. | Proven |
| **v3** Not listed: AI Governance Implementation Database | It has a card entry in `databases.json` (`cards.items`) but is in none of the four groups, so the film does not list it. With it the site would show eleven names. | Owner to decide (3) |
| "Updated monthly" · "Sources on every record" · "Cite and download" | `databases.json` line 317; `architecture.json` lines 560, 727, 733. | Proven |
| "Every record cites its sources." "With its evidence class, version history and a citation." | `architecture.json` lines 560, 57, 572, 733. | Proven |
| Record: "NJCM et al. v. State of the Netherlands, ECLI:NL:RBDHA:2020:1878"; Decision or judgment · Court proceedings · Netherlands · EN-F500A251; Rechtbank Den Haag; SyRI (Systeem Risico Indicatie); status as of 2020-02-05; "Section 65 SUWI Act and Chapter 5a SUWI Decree declared to have no binding effect."; data.rechtspraak.nl | Record page screenshot `scratchpad/ux-wave-a/shots/after-enforcement_record_id_EN-F500A251-1440.png`; outcome, date and source address confirmed in `api/data/snapshot-2026-11/verification/observatories-2026-11-24/verdicts-enforcement.json` from line 1594. | Proven |
| Evidence class — "What kind of evidence stands behind the record" | `architecture.json`: "Each record says what kind of evidence stands behind it." The record's actual class ("Official, not independently verified") is not shown because that phrase is on the list of words to avoid. | Proven |
| "Earlier versions kept, with their dates" · "aipolicy (2026). NJCM et al. v. State of the Netherlands … record EN-F500A251." | `architecture.json` line 572; shortened from the "Cite this record" box of the same screenshot. | Proven |
| "Many trackers tell you a law exists." "aipolicy shows what it says: each law is read against the same list of questions." / "Every answer gives the article, the exact words of the official text and the date it was read." | Differentiator line as given by the coordinator after the competitor check, split over two cards without changing the words (the "and" joining the two halves becomes a full stop). Support: `site/src/content/law-provisions.json` line 18 and line 108 ("Every law is read against the same questions"); each cell carries "Coded on {date}" (same file, `cell.coded`). **Limit:** a "Not found" answer has no article or quotation by nature. | Lead's wording |
| "20 AI laws, read against 31 questions." | `api/data/law-provisions/release-1.json` (9 laws) and `release-2.json` (11 laws), 31 cells each; codebook of 31 provisions (`law-provisions.json` line 108). The coordinator reports 617 of the 620 answers confirmed; the film shows no such count. | Proven |
| The matrix picture (20 columns × 31 rows) | Values copied from the two release files (present / partial / absent / not applicable; one cell "unclear" in the Council of Europe convention, drawn like "not found" without a dot). Column names are shortened by me (for example "CN Deep Synthesis", "CoE Convention", "IT Law 132/2025"); row names as on the page. **Limit:** the picture shows the coded value of all 620 cells; the three not yet confirmed are not distinguished because the release files do not mark them. | Proven · Owner to decide (4) |
| Cell: EU AI Act · European Union · Labelling of AI-generated content · Present · "Article 50(2), (4); Article 111(4)" · "shall ensure that the outputs of the AI system are marked in a machine-readable format and detectable as artificially generated or manipulated." · "Read on 1 Dec 2026" · "Coded on 1 Dec 2026" | `release-1.json`, EU AI Act, `content_labelling` (line 178), copied character for character; `coded_on` 2026-12-01 in both releases (line 4). | Proven |
| "AI Law Provision Matrix" shown without a status label | `site/src/content/law-provisions.json` line 2: "Listed and indexable since 1 Dec 2026 … listed in the Databases arm under \"Laws and rules\""; its wording is still DRAFT in the wording pack. | Proven |

## 4. Observatories (both)

| On screen | Proof | Result |
|---|---|---|
| "Watching how AI itself, and its effects, are changing." "Six observatories. Each follows one field." "Each with its own sources and trackers." | `site/src/content/arms/observatories.json` lines 9, 7, 4. | Proven |
| Frontier AI & Models — "Model releases and the compute behind them" | Line 199. | Proven |
| AI Safety & Alignment — "Developers' commitments: each promise with its source, and no grades" | Promises line as given by the coordinator. Support: line 212 ("Which safety commitments AI developers made and what public evidence shows of their delivery"); "never a score or a ranking" (line 287). | Lead's wording |
| AI Risk Intelligence — "Documented, potential and speculative risks, kept apart" | Line 225. | Proven |
| AI Geopolitics & Strategy — "Thresholds in law, export controls and chip policy" | Line 239. | Proven |
| AI Socioeconomic Impact — "Work, productivity, inequality and public services" | Line 252. | Proven |
| AI Research Intelligence — "What is published, where, by whom, on which topics" | Line 265. | Proven |
| "Key questions, answered with charts." "Counted by written rules. Never a score or a ranking." | Line 287. | Proven |
| **v3** Chart: "Key question · Which models are released, by whom?" · Open weights / Not stated · per quarter · "Chart layout, shown without figures." | Question from `observatories.json` line 199; legend from the Frontier AI chart. I read `scratchpad/integ/preview/observatories-preview.json` as instructed: its `mode` is `review_preview`, its label is "Review preview — collected, not yet reviewed or published", and every observatory in it has `status: in_development` and `wording: draft`. It therefore holds no approved or published figures, so the film uses the fallback: the same chart shape with empty, equal, dashed bars, no numbers, no line and no invented values. | Proven (layout only) |
| "AI security threats, as documented." "Misuse of AI systems and attacks on them, from public reports." | `docs/OBSERVATORIES.md` line 706 (key question `risk-misuse`) and line 723 (tracker "Security incidents & attacks"). | Proven |
| "AI Risk Intelligence · key question: What misuse of AI systems and attacks on them are documented?" | `OBSERVATORIES.md` line 706, shortened. | Proven |
| Grid rows: Phishing and social engineering · Malware development · Influence operation · Fraud or scam · Prompt injection · Data poisoning · Deepfake or voice impersonation · Automated intrusion (AI agent) | Technique labels, `api/src/modules/datasets/ai-risk/definition.ts` lines 112–117 (eight of the seventeen codes). | Proven |
| Grid columns: State-linked (as stated) · Criminal (as stated) · Commercial (as stated) · Researcher or tester · Not stated | Same file, lines 105–109 ("Researcher or disclosed tester" shortened). The grid is the layout of the real matrix `incidents_tech_actor` (technique × kind of actor); **the cells are empty: no counts are shown.** | Proven |
| "Developers' threat reports" · "Government advisories" · "MITRE ATLAS case studies" | Same file, lines 100–102 and rule `sources` (line 163). | Proven |
| "Actor and technique are recorded as the source states them." | Rule `as_stated`, line 164. | Proven |
| "Counts are counts of public reports, not of attacks." | Limitation, line 167, word for word. | Proven |
| "Official risk assessments are tracked beside them." | `OBSERVATORIES.md` line 708 (key question `risk-assessments`) and line 732 (tracker "Official risk assessments"). | Proven, new wording |

Not shown: the 65 security incident reports collected (not stated as published), named national cyber agencies or reports, and the cyber-capability evaluations in Frontier AI (`OBSERVATORIES.md` line 633) — left out for space; say if they should be added.

## 5. Research & Analysis (both)

| On screen | Proof | Result |
|---|---|---|
| "What the records show, counted by written rules." "Four data tools. No AI. No ranking." | `architecture.json` line 173; `site/src/content/arms/analysis.json` lines 23 and 299. | Proven |
| Compare jurisdictions — "Two to four, side by side" · Timeline — "Dated events, in order" · Trends — "Published records per year" · Signals — "Flagged by written rules" | `analysis.json` lines 42, 212, 56, 63. The site says "newest first"; the film says "in order" to avoid the word "first". | Proven |
| "Every number links to the records behind it." "Graphics schematic." | `analysis.json` line 23. The four small graphics carry no data. | Proven |

## 6. Ask aipolicy (launch)

Shown as the dark chat window of the site (`site/src/components/arms/AskBox.jsx`; screenshot `scratchpad/ux-wave-a/shots/after-ask-1440.png`).

| On screen | Proof | Result |
|---|---|---|
| "Ask aipolicy · for subscribers" · badge "Subscribers" | `CLAUDE.md` rule 4; `five-arms.json` line 133 ("Paying subscribers only"). | Proven |
| "Ask in plain language." "Answers come from the published, checked records." | `five-arms.json` line 52: designed "to answer from the published records, with a source for every statement"; prompt rule 1, `api/prompts/ask-aipolicy.md` ("Answer only from the sources"). | Proven, new wording |
| "Research assistant · answers from published records" | `five-arms.json` line 132 ("…answers only from published records"); "only" removed as instructed, so this differs by one word from the real interface. | Proven |
| "Ask about AI laws, cases, enforcement or public-sector algorithms" · "Send" · "Searching the published records…" | `five-arms.json` line 141 and key `asking`. | Proven |
| "Every statement cites its record." "And it says what the records do not cover." | `five-arms.json` line 92 ("Every statement cites a record") and line 109 ("What the records do not cover"); prompt rules 1–2. | Proven |
| Question typed: "Has a court ruled on the Dutch SyRI system?" | A sample question written for the film. | Proven, new wording |
| "Answer from the published records" · **"Illustrative answer"** · "Finding:" · "What the records do not cover" · "Sources" | Interface strings, `five-arms.json` lines 91, 113, 109, 108. The answer was written for the film, not produced by a real run, and is labelled on screen. | Proven |
| "Rechtbank Den Haag declared Section 65 SUWI Act and Chapter 5a SUWI Decree, on SyRI, to have no binding effect (5 February 2020). [1]" | Facts of record EN-F500A251 (section 3 above). | Proven |
| "No published record on an appeal was found. Absence of records is not absence of activity." | Second sentence: `five-arms.json` line 118. First sentence: illustrative; the verification note for this record removed an unsupported statement about an appeal (`verdicts-enforcement.json`, EN-F500A251, "reason"). | Proven (as an illustration) |
| "[1] NJCM et al. v. State of the Netherlands, ECLI:NL:RBDHA:2020:1878 · AI Enforcement & Litigation Tracker · Netherlands · 2020-02-05 · EN-F500A251" | The same real record. The real source row also shows the evidence class; it is left out (see section 3). | Proven |

## 7. Report AI bias and the Research Lab (launch)

| On screen | Proof | Result |
|---|---|---|
| "Research by aipolicy · Bias Registry" · "Anyone can report AI bias." | `site/src/content/arms/databases.json`, Bias Registry text ("A confidential reporting platform for individuals…"); `docs/REGISTRY.md` line 7. | Proven, new wording |
| "No name, no e-mail." | `REGISTRY.md` line 21: "No contact details are collected. No name, e-mail or phone." | Proven |
| "Consent is asked for each use." | `REGISTRY.md` line 22. | Proven |
| "Report AI bias · seven steps": What happened · The automated system · Why it seems unfair · The impact · In your own words · About you and consent · Check and send | `site/src/content/survey/report-instrument.json`, `steps` (line 5). | Proven |
| Consent rows: "Store this report for research into AI bias" (required to keep it) · "Publish an anonymised, aggregated summary" (optional) · "Share coded answers with university researchers" (optional) · "Quote short passages, with anything identifying removed" (optional) | Same file, lines 1260–1276 (shortened) and line 1299 ("We can only keep your report if you agree to this"); `REGISTRY.md` line 22 (the other three are optional). | Proven |
| "Checked by hand — every report" | `report-instrument.json` line 1314: "every report will be checked by hand". | Proven |
| "Coded — with one codebook" | `REGISTRY.md` lines 3 and 7 (codebook 3.0.0; the form is built entirely from the codebook). | Proven |
| "Published — as aggregate statistics" | `REGISTRY.md` lines 71–74; `databases.json`, Bias Registry one-liner ("Only aggregate statistics are ever published"). Nothing is published until 50 reports qualify (line 72); the film does not say statistics exist yet. | Proven |
| "Research by aipolicy · Research Lab" · "Our own studies, run on the platform." | `docs/RESEARCH-LAB.md` section 1 (respondents answer in the study engine); `analysis.json` line 8 ("Our own research — the Research Lab…"). | Proven, new wording |
| "Protocol locked before fieldwork." · "Protocol — Pre-registered, fingerprinted and locked before launch." · "SHA-256" | `RESEARCH-LAB.md` line 84 ("the protocol is fingerprinted with SHA-256 and locked") and line 43 (templates come with a filled-in pre-registration). | Proven |
| "Ethics approval — Recorded for each protocol version before fieldwork." | `RESEARCH-LAB.md` lines 124–130 (per experiment, per protocol version, before launch; signed by the owner). | Proven |
| "Fieldwork — Participants respond on the platform." Survey · A/B experiment · Choice game · Card game · Quick poll | `RESEARCH-LAB.md` lines 9–17 (formats). | Proven |
| "Results published with the method." "Results — Published with the protocol and the method." | `RESEARCH-LAB.md` line 85 ("publish results") and line 66 (public protocol page). | Proven, new wording |

## 8. News & Publications (both, except where marked)

| On screen | Proof | Result |
|---|---|---|
| "The day's top AI policy stories." "Up to five a day, chosen by written rules. An editor approves each day." | `docs/NEWS-DIGEST.md` line 16; `site/src/content/news/news-publications.json` lines 33 and 42. | Proven |
| "Today's top AI stories" · "Publishers' own headlines" · "Selected by written rules, without AI. Each story links to its original source." | Same file, lines 31 and 33. The five story slots are grey bars: no headline is reproduced or invented. | Proven |
| Launch: "aipolicy monthly — A free briefing by e-mail, once a month" | `site/src/content/arms/publications.json` line 17; `site/src/content/monthly.json` line 5. Left out of the pre-launch film because e-mail sending is among the features not yet operating (`DECISIONS.md` line 266). | Proven |

## 9. What you can use, who it is for, independence (both, except where marked)

| On screen | Proof | Result |
|---|---|---|
| "Search. Compare. Cite. Download." "Open to everyone." | `architecture.json` lines 75, 107, 112 and line 99 ("Ways in, for everyone…"). | Proven |
| Search — "One search across everything published" · Compare — "Jurisdictions side by side, from the published records" · Cite — "A citation for every database and record, with the date of the data" · Download — "Data downloads and the API" | `architecture.json` lines 721, 733, 107 ("…and the open API"; "open" dropped); `analysis.json` line 42. | Proven |
| Pre-launch main film: "One record. Many uses." Researchers — cite and download · Officials — compare jurisdictions · Companies — follow laws and enforcement · Journalists — find the official source · Everyone — find rights and routes to remedy | Start-here paths in `architecture.json` (section "If you are new, start here") and `databases.json` line 194. Wording kept to what is built (no "see what may apply", "check a claim" or "know your rights"). | Proven, new wording |
| "Advisory is a separate service, behind a firewall." "It does not certify developers whose systems aipolicy examines." | `architecture.json` lines 754, 267, 253; `CLAUDE.md` rule 8. | Proven |
| "FIREWALL" · "Advisory — separate paid service" · "NEXT DOOR, NOT INSIDE" · "Works from what is already public." · "Findings never reach Advisory clients before they are published." | `architecture.json` lines 765 and 253. Reviews of deployed AI systems are not mentioned. | Proven |
| 60-second cuts: "Advisory is a separate service, behind a firewall." (one line on the "What you can use" card) | As above. | Proven |

## Words kept out of both films

"In development", "in build", "planned", "coming soon"; "only", "first", "unique", "no other tracker", "independently verified", "open data", "free download"; "comprehensive", "complete", "real-time", "peer-reviewed", "countries tracked". Checked by a word search over every on-screen string of all four timelines (result: none).

## Points for the owner

1. **"Every record links to its official source."** Some records rest on secondary reporting; for those the link is to a source that is not official.
2. **The caption strip of "Follow one record" still reads "Checked against its source"** (step 2 of 5), and the hall still carries the labels CHECK and REVIEW GATE · A PERSON APPROVES. I left them because the brief for version 3 named four fixes and no others. If the "checked before publication" claim should go everywhere, step 2 can read "Linked to its source".
3. **The AI Governance Implementation Database is not listed**, because the four subject groups in `databases.json` do not include it. The ten names in the launch film are the ten that the groups hold (the AI Law Provision Matrix and the Bias Registry among them); with the Governance Implementation Database there would be eleven.
4. **Matrix picture shows all 620 coded answers;** three are not yet confirmed and cannot be told apart in the release files.
5. **The observatories and the daily top stories are shown as operating** in both films, while the observatory preview file still says "collected, not yet reviewed or published". The films should be published after their first-release approval.
6. **The observatory chart now carries no values.** A real published series can replace it once the first release is approved.
7. **Launch film** needs, before use: AI switched on and subscriptions open (Ask aipolicy), the registry operator (Report AI bias), ethics approval in place (Research Lab), e-mail sending (aipolicy monthly).
8. **The lines marked "Lead's wording"** could not be checked against `docs/WORDING-PACK-FRAMING.md`.
