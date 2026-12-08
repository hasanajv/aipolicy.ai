# aipolicy introduction film, version 4 — fact check

Checked on 8 Dec 2026 against the repository (`/home/user/aipolicy.ai/design_handoff_aipolicy_site`). Paths are relative to that folder. Same format as `fact-check-v3.md` (kept in `design/film/archive/v3/source/`).

**Version 4 (Phase 7 of the Monday prompt) changes the structure the film shows, and nothing about the facts already checked in v3.** Every line that v4 keeps unchanged keeps its v3 row and proof (`fact-check-v3.md`, sections named below). This file lists every line on screen in v4: unchanged lines by reference, new and changed lines with their proof.

**Variants.** Driven by `content/features.json`, never by hand (`design/film/source/build-film-data.mjs` → `film-data.json`). *Both* = launch and pre-launch film. *Launch* = launch film only: features on in profile `launch` and off before launch (Ask aipolicy, Report AI bias, Research Lab, aipolicy monthly, the Bias Registry). On in both profiles on 8 Dec 2026 (data-driven switches): compareProposals, billsStepByStep, provisionHistory, stateDuties. Off in both: officeLookup, chartEmbeds, accountabilityIndex, whereToTurn, publicProcurement, commitmentsTracker, researchReports, debatePages; the app chapter (no current app version known to the render: `FILM_API` not set, so `GET /v1/app/latest` was not asked; the chapter is left out).

**Numbers on screen.** No record counts, no country or jurisdiction counts, no "as of" figure. Counts of parts only: "Eight databases" (launch) / "Seven databases" (pre-launch: the Bias Registry is hidden until it operates), "Four observatories", "four groups", "7 steps" (Report AI bias), "up to five" (news), "1 of 4" … "4 of 4" (how it is built). The matrix figures of v3 (20 laws, 31 questions) are no longer in any cut.

**Result column.** *Proven* — repeats or follows from wording or data in the repository. *Proven, new wording* — the fact is there, the sentence is new (listed in `docs/WORDING-PACK-MONDAY.md`, "Phase 7"). *Owner to decide* — none.

## 1. Problem and brand (both)

| On screen | Proof | Result |
|---|---|---|
| Problem card and its document labels | Unchanged; v3 §1. | Proven |
| Logo; "Fair AI, for all." then "Safe AI, for all." (only the red word changes); captions "Fair and safe AI, for all." | `site/src/content/home.json` `kineticWords` ["Fair", "Safe"] and `kineticStill` "Fair and safe" (line 155–160, APPROVED by the owner on 7 Dec 2026). | Proven |
| "An independent record of how AI is governed, and how AI is changing." · "aipolicy.ai" | Unchanged; v3 §1. | Proven |

## 2. How it is built (both)

| On screen | Proof | Result |
|---|---|---|
| h1, h2, h4, a0 texts; the building's labels except the gate | Unchanged; v3 §2. "Four arms, built on the same records." still holds: `architecture.json` `arms` (4) and `blueprint.json` levels k=4. | Proven |
| **v4** "Every record passes a review gate." "What fails is held for review. Corrections are public and dated." | `site/src/content/blueprint.json` levels k=2: "Records are checked against their sources and pass a review gate before publication"; item "Review gate: what fails stays in review". Decision P (`docs/prompts/MONDAY-2026-12-07.md` rule 6): auto-published records pass the independent check; held records wait for the owner. Corrections: `architecture.json` "Corrections" layer; `/corrections/` page. Replaces v3's "approved by a person", no longer true for auto-published records. | Proven, new wording |
| **v4** Gate label "WHAT FAILS IS HELD"; follow-one-record step "Passes the review gate" | `blueprint.json` hall `gate` "REVIEW GATE", `held` "HELD"; steps[4] "Review gate". | Proven, new wording |

## 3. Databases (both; Bias Registry launch only)

| On screen | Proof | Result |
|---|---|---|
| "01 · Databases" · "The record of how AI is governed." | Unchanged; v3 §3. | Proven |
| **v4** "Eight databases, in four groups." (launch) / "Seven databases, in four groups." (pre-launch) | Counted from the names shown: `site/src/content/arms/databases.json` `cards.groups` (8 databases in 4 groups; Phase 1, approved names) minus those whose switch is off in the variant (`bias-registry` → `biasReporting`; Phase 2 additions `where-to-turn`, `public-procurement` off in both). The Databases page hides the same ones (`components/arms/DatabasesArm.jsx` `HIDDEN`). | Proven, new wording |
| **v4** Groups and names: The rules — AI Law & Standards Database (↳ Compare proposals), Rules in Practice Tracker · The systems — Global Algorithm Register, AI Evaluation & Audit Database · The harms — AI Incident Map, aipolicy Bias Registry (launch) · The consequences — AI Enforcement & Litigation Tracker, AI Remedy Database | `databases.json` `cards.groups` and `cards.items[*].name` (approved by the owner in the Monday prompt, "The 8 databases", lines 180–198); "Compare proposals": `cards.items.law-and-standards.parts` with `liveWhen: compareProposals`, on (`content/debates-switch.json` `compare`, 8 entries). | Proven |
| Record close-up EN-F500A251 (NJCM et al. v. State of the Netherlands, ECLI:NL:RBDHA:2020:1878 …) and its side cards | Unchanged; v3 §3 (the accuracy re-check of 1 Dec 2026, `api/data/releases/2026-12-01/accuracy-recheck/corrections.json`, confirms the date shown: `decided_on` 2020-02-05, quoted word for word from data.rechtspraak.nl). | Proven |
| **v4** Label "AI Enforcement & Litigation Tracker · one record" | The record's database, approved name unchanged by Phase 1 (`databases.json` `cards.items.enforcement.name`). | Proven |

## 4. Observatories (both)

| On screen | Proof | Result |
|---|---|---|
| **v4** "02 · Observatories" · "Watching how AI, and its effects, are changing." | Shortened from v3's "Watching how AI itself, and its effects, are changing." (v3 §4: `content/about.json` arms[Observatories].desc). | Proven, new wording |
| **v4** "Four observatories, each a view over the same records." | `content/arms/observatories.json` `items` (4); "observatories are views over records, not databases" (decision of 1 Dec 2026, `docs/OBSERVATORIES.md` §0; Monday prompt line 213). | Proven, new wording |
| **v4** Frontier AI & Commitments Observatory — "What AI companies release and promise." · AI Policy Pipeline Observatory — "What governments plan and promise: bills in progress, consultations, national strategies, upcoming deadlines." · AI Safety & Risk Observatory — "How serious risks develop." · AI & Society Observatory — "What AI does to people's lives: work, wages, public services, rights." | `observatories.json` `items[*].name` and `short` (approved, Monday prompt "The 4 observatories", lines 200–207). | Proven |
| **v4** Close-up kicker "02 · Observatories · AI Safety & Risk"; card label "AI Safety & Risk Observatory · key question" | AI Risk Intelligence is part of the AI Safety & Risk Observatory since Phase 1 (prompt line 205; `observatories.json` `_regroup_2026_12`). | Proven |
| Security close-up: "AI security threats, as documented." and the grid, sources and rule lines | Unchanged; v3 §4. | Proven |

## 5. Research & Analysis (both; Research Lab launch only)

| On screen | Proof | Result |
|---|---|---|
| "03 · Research & Analysis" · "What the records show, counted by written rules." | Unchanged; v3 §5. | Proven |
| **v4** "No AI. No ranking." | Kept from v3's "Four data tools. No AI. No ranking." (v3 §5); the count was dropped because the chapter now lists more than the tools. | Proven, new wording |
| **v4** Library: "Research library", "AI Research Intelligence" | `site/src/content/research/library-ui.json` `library.title` (page `/research/library/`); `observatories.json` `researchTool.title` (page `/research/intelligence/`; Phase 1: "AI Research Intelligence becomes a tool inside Research & Analysis"). | Proven |
| Data tools: Compare jurisdictions, Timeline, Trends, Signals | Unchanged names; v3 §5 (`architecture.json` arms[research].items[0].tools). | Proven |
| Research Lab · "Built-in experiments" (launch) and the Lab scene | `researchLab` in `features.json` profile launch; Lab scene unchanged, v3 §5. | Proven |
| Not shown: the AI Accountability Index (no public edition: `accountability-index-live.json` empty; `docs/checks/PHASE6-CHECK.md`), charts others can embed (`chartEmbeds` off). | — | — |

## 6. News & Publications (both; aipolicy monthly launch only)

| On screen | Proof | Result |
|---|---|---|
| "04 · News & Publications" scene, stories as bars, "aipolicy monthly" row | Unchanged; v3 §6. The monthly row now follows `monthlySignup` (on in launch) instead of the variant by hand. Reports (`researchReports`) are off in both profiles and not shown. | Proven |

## 7. For you (both; Report AI bias and Ask aipolicy launch only)

| On screen | Proof | Result |
|---|---|---|
| **v4** "For you" · "Search. Cite. Download." · "Open to everyone." | Search, citations and downloads: v3 §7 (`architecture.json` "What you can use" items). "Open to everyone." unchanged. | Proven, new wording |
| **v4** "Use the records": Search, Cite, Download, Open API | `navigation.json` "Search"; `architecture.json` use items "Citations", "Downloads and the open API" (`/api-docs/`). | Proven |
| **v4** "Report AI bias" · "Anonymous, with consent for each use" (launch) | v3's Report AI bias scene: "No name, no e-mail. Consent is asked for each use." (v3 §5). | Proven, new wording |
| **v4** "Ask aipolicy" · "Answers from the published records, each cited" (launch) | v3's Ask scene: "Answers come from the published, checked records." / "Every statement cites its record." (v3 §5). | Proven, new wording |
| Report AI bias scene, Ask aipolicy scenes (launch) | Unchanged; v3 §5. Kicker "for subscribers": CLAUDE.md content rule 4. | Proven |
| Short cut: "Advisory is a separate service, behind a firewall." | Unchanged; v3 §7. | Proven |
| Not shown: "Was an algorithm used on me?" (`officeLookup` off; `office-lookup-live.json` empty). Its scene is built and waits for the switch. | — | — |

## 8. The app (not shown in v4)
No current app version was known to the render, so the chapter is left out of every cut. When it appears, its texts are the approved `content/app-promo.json` ones (eyebrow, "Fair AI, in your pocket.", download label, QR line) and the QR code encodes https://aipolicy.ai/get-app/ (made with the site's `qrcode` package); no store badges.

## 9. Independence and end card

| On screen | Proof | Result |
|---|---|---|
| Independence beat (main cuts) | Unchanged; v3 §8. | Proven |
| End card: logo, kinetic tag line, "aipolicy.ai" | See §1. | Proven |

## Lines removed in v4 (not published)
The Provision Matrix beats ("Many trackers tell you a law exists.", "20 AI laws, read against 31 questions.", the EU AI Act Article 50 panel), the observatory chart beat ("Key questions, answered with charts."), the four use cards ("Compare … Cite … Download"), "Who it is for" and v3's "Every later change is approved by a person." None is untrue; they were removed to follow the owner's chapter list (close-ups only where listed) and decision P.

## Phase 5 re-render (8 Dec 2026)

The film was rendered again after the Phase 8 design pass with `bash design/film/render-all.sh` (one command; work files in a scratch folder). Check mode: 0 problems in every variant (pre-launch main 100.6 s, launch main 126.8 s, both 60-second cuts 50.6 s, vertical cuts the same). New files installed in `site/public/video/` and `design/film/prelaunch/`; contact sheets and `checks/*.json` replaced; the earlier files are in `design/film/archive/2026-12-08/`.

Three gated beats were added to `source/film-beats.json` (chapter Observatories, main cut only). Each is shown only when its switch in `site/src/content/features.json` is on, so none of them is in today's film:

| Beat | Switch | Texts | Result |
|---|---|---|---|
| rp, "Risk profiles" | `riskProfiles` | Existing site wording for the risk profiles (feature card and its line). | Not shown (switch off) |
| dw, "Where the debates stand" | `debatePages` | Existing wording of the debates page (title and lede). | Not shown (switch off) |
| ds, "Due soon" | `commitmentsTracker` | Existing wording of the Commitments Tracker "Due soon" list and card. | Not shown (switch off) |

A trial render with the three switches forced on in a scratch copy gave 23 beats and 0 problems; `features.json` was not changed. No new wording; nothing else on screen changed.
