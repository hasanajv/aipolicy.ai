# Wording pack: the five arms (WP3.4) — for the owner's approval

**Status: DRAFT, not approved. Nothing in this pack is published before the owner approves it** (CLAUDE.md working
rule; DECISIONS 30 Nov 2026, "The new menu and page wording are shown to the owner before they go live").
Prepared 30 Nov 2026 for aipolicy 2.0, Phase 3, work package WP3.4.

## In plain words

The website and the app are rearranged around the five arms you approved on 30 November 2026:

1. **Databases** — the ten databases, in the two groups AI Bias and Intelligence Hub (new page `/databases/`).
2. **Observatories** — the six new observatories (new page `/observatories/` and six pages under it). They show only
   records a person has published; until the first monthly update each says "Collection starts with the first monthly
   update."
3. **Analysis** — the comparison, trend, map, calendar, profile, coverage and indicator pages that already exist, in one
   place (new page `/analysis/`), plus the planned analyses, listed without any result.
4. **Research** — the existing `/research/` page, now with the Ask aipolicy question box at the top.
5. **News & Publications** — daily news, aipolicy Monthly and reports (new page `/publications/`).

No existing page or record changes its address. Advisory moves out of the arms into the "aipolicy" menu and the footer.
Three databases lose the word "Observatory" from their names (your naming decision). Everything else that is already
approved stays word for word; where a new page needs a title or a description of an existing tool, it reuses that tool's
own approved title and introduction.

**What I need from you:** approve, change or reject each item below. The decisions marked **[choose]** need an answer.

## Decisions to make

| # | Question | Proposal |
|---|---|---|
| D1 **[choose]** | Address of arm 5 | **`/publications/`** (short; the menu label stays "News & Publications"). `/news-and-publications/` forwards to it permanently, so both work. Alternative: the long address as the page and `/publications/` forwarding. |
| D2 **[choose]** | App tabs (max. 5) | **Home · Databases · AI News (centre) · Research · More.** Databases shows the ten databases only (your earlier instruction: database tabs show datasets only); AI News also holds News & Publications and aipolicy Monthly; Research holds Ask aipolicy, the studies (Research Lab) and the library; More lists Observatories, Analysis, Advisory and the rest. The AI Bias and AI Hub tabs become the one Databases tab. Alternative: Home · AI Bias · AI News · AI Hub · More (unchanged), with Research in More — fewer changes, but the tabs would no longer follow the arms. |
| D3 **[choose]** | Header | The five arms, then "aipolicy" (About · Advisory · Contact; Pricing from Phase 6), the account icon and the red "AI Policy News" button. "Home" leaves the menu (the logo leads home). Because five arms need more room, the menu folds into the ☰ button below 1120 px wide (was 860 px). Option: drop the "AI Policy News" button, since News & Publications is now in the menu. |
| D4 | Name "Research Lab" | Shown as the small heading above the studies on the Research page (new). |
| D5 | Ask aipolicy before Phase 5 | Every visitor sees the box, the example questions and "Subscribe to ask"; the button leads to the existing guided page `/research-assistant/` (works without AI) until the paid chat and Pricing exist. The question typed is not sent anywhere. |
| D6 | Pages still in four-arm wording (not changed, need your wording) | Services page (`/services/`: "Four arms. One purpose…", four arm cards; it now keeps the old four-arm paragraph under a separate key), Alignment page ("Four arms, one question"), the Home "Alignment" section (four arm cards incl. Advisory), Advisory texts ("what the other three arms publish"), the Research page's "Explore the other arms" cards (Bias Registry, Intelligence Hub, Advisory). I propose to rewrite these in a second pack once this one is approved. |
| D7 | Research assistant page text | `/research-assistant/` says "Not part of any subscription" (content/research-assistant.json `notice`). That conflicts with your decision that Ask aipolicy is for paying subscribers only. Not changed here (the page belongs to Phase 5); to be reworded then. |
| D8 | Names the API still sends | The databases list in the API (`ds_datasets.name`) still says "AI System Evaluation & Audit Observatory", "AI Accountability & Remedy Observatory" and "AI Governance Implementation Observatory". These appear in search results, downloads and the API. Renaming them needs a database migration by the API owner, after you approve the names. |
| D9 | Note on the finance code | `hub/intelligence.json` `api.sectors.finance.note` says "In the observatories this code means public finance". Left as is: "observatories" here means the record databases that code finance as public finance; I will propose exact wording once the codebooks are checked. |
| D10 | Spec name of the third renamed database | DECISIONS (30 Nov) names "AI Impact Assessments" among the three "…Observatory" databases. Its public name is "AI Impact Assessment Registry" (no "Observatory"); the third one actually called "Observatory" is the **AI Governance Implementation Observatory**, so that is the one renamed. |

## Structure and addresses

**Menu (desktop):** Databases · Observatories · Analysis · Research · News & Publications · aipolicy ▾ (About · Advisory ·
Contact · [Pricing, Phase 6, hidden until it exists]) · account · AI Policy News.
**Footer, "Initiative" column:** About · Methodology & independence · Alignment programme · Services · Databases ·
Observatories · Analysis · Research · News & Publications · Advisory (was: … · Services · Bias Registry · Research ·
Intelligence Hub · Advisory). The "Resources" column (with "Report AI Bias") and the newsletter box are unchanged.

| Arm | Page | What it groups (addresses unchanged) |
|---|---|---|
| 1 Databases | `/databases/` (new) | AI Bias: AI Incident Map, AI System Evaluation & Audit Database, AI Accountability & Remedy Database, Bias Registry (with "Report AI bias — 3 minutes"); group page `/registry/` unchanged. Intelligence Hub: Laws and enforcement · Public-sector AI · Implementation in practice (2-2-2, unchanged); group page `/intelligence-hub/` unchanged. Ask aipolicy box. |
| 2 Observatories | `/observatories/` (new) + `/observatories/frontier-ai/`, `/ai-safety/`, `/ai-risk/`, `/ai-geopolitics/`, `/ai-socioeconomic/`, `/ai-research/` | the six new observatories (pages are noindex while empty). Ask aipolicy box. |
| 3 Analysis | `/analysis/` (new) | `/intelligence-hub/compare/`, `/intelligence-hub/profiles/compare/`, `/intelligence-hub/profiles/trends/`, `/intelligence-hub/atlas/`, `/intelligence-hub/calendar/`, `/intelligence-hub/countries/`, `/intelligence-hub/profiles/`, `/intelligence-hub/coverage/`, `/intelligence-hub/implementation/`, `/governance-implementation/`. Ask aipolicy box. |
| 4 Research | `/research/` (exists) | Ask aipolicy box at the top → `/research-assistant/` for now; studies (Research Lab); monthly reports and library as before. |
| 5 News & Publications | `/publications/` (new) | `/news/`, `/news/briefing/`, `/newsletter/` (+ sign-up), `/research/library/`, `/intelligence-hub/reports/` |

**Redirects (permanent, one hop):** only one new rule, `/news-and-publications/` → `/publications/`. No page moves, so
no other redirect is needed; the existing short addresses are unchanged and nothing links to a redirect.

## Every new or changed sentence

Below: file, key, current text, proposed text. Lists of menu labels are shown above in "Structure and addresses".
New pages also show approved texts reused verbatim (not listed again): the database panels, the titles and
introductions of the linked tools (Analysis, Reports and briefs), AI Policy News' description and Daily Briefing texts,
the aipolicy Monthly archive texts and sign-up box.

### Changelog — `site/src/content/changelog.json` (new entry v1.15.0, DRAFT)

Title: "Five arms: Databases, Observatories, Analysis, Research, News & Publications". The full entry (description and
eight bullets) is in the file; it lists the new pages, the three renamed databases (old → new), the Home change ("Four
arms, one purpose" → "Five arms, one purpose"), the footer and the app tabs. Its date is to be set on publication.

### Header menu — `site/src/content/navigation.json`

| Key | Current | Proposed |
|---|---|---|
| `main` | Home · aipolicy · About · Contact | Databases · Observatories · Analysis · Research · News & Publications · aipolicy |
| `servicesMenu` ("aipolicy" menu) | aipolicy Bias Registry · aipolicy Research · aipolicy Intelligence Hub · aipolicy Advisory | About · Advisory · Contact (· Pricing, hidden until Phase 6) |
| `footer.columns[0].links` | … Services · Bias Registry · Research · Intelligence Hub · Advisory | … Services · Databases · Observatories · Analysis · Research · News & Publications · Advisory |

### App — `site/src/content/app.json`

| Key | Current | Proposed |
|---|---|---|
| `tabs` | Home · AI Bias · AI News · AI Hub · More | Home · Databases · AI News · Research · More |
| `more.groups[0].title` | The four arms | The five arms |
| `more.groups[0].links` | Bias Registry · Research · Intelligence Hub · Advisory | Databases · Observatories · Analysis · Research · News & Publications · Advisory |


## New files (every text is new)

### Arms, menu items, Ask aipolicy box, Databases page — `site/src/content/arms/five-arms.json` (new file)

| Key | Current | Proposed |
|---|---|---|
| `arms[0].num` | — (new) | 1 |
| `arms[0].name` | — (new) | Databases |
| `arms[0].role` | — (new) | Sourced records |
| `arms[0].text` | — (new) | Ten open databases in two groups, AI Bias and the Intelligence Hub. Living databases, updated monthly. |
| `arms[1].num` | — (new) | 2 |
| `arms[1].name` | — (new) | Observatories |
| `arms[1].role` | — (new) | Six monitors |
| `arms[1].text` | — (new) | Six observatories, in build, on frontier AI, safety, risk, geopolitics, socioeconomic impact and research. |
| `arms[2].num` | — (new) | 3 |
| `arms[2].name` | — (new) | Analysis |
| `arms[2].role` | — (new) | Comparisons and trends |
| `arms[2].text` | — (new) | Comparisons, trends, country profiles and governance indicators, counted from published records. |
| `arms[3].num` | — (new) | 4 |
| `arms[3].name` | — (new) | Research |
| `arms[3].role` | — (new) | Ask aipolicy and studies |
| `arms[3].text` | — (new) | Ask aipolicy (in build, for paying subscribers), the Research Lab and studies built for peer review. |
| `arms[4].num` | — (new) | 5 |
| `arms[4].name` | — (new) | News & Publications |
| `arms[4].role` | — (new) | News, Monthly, reports |
| `arms[4].text` | — (new) | Daily AI policy news, aipolicy Monthly, and reports and briefs. |
| `pricing.label` | — (new) | Pricing |
| `ask.kicker` | — (new) | Ask aipolicy |
| `ask.badge` | — (new) | In build |
| `ask.title` | — (new) | Ask a question of the aipolicy databases. |
| `ask.text` | — (new) | Ask aipolicy is a research assistant in build. It is designed to answer from the published records, with a source for every statement, and will be available only to paying subscribers. |
| `ask.label` | — (new) | Your question |
| `ask.placeholder` | — (new) | Type a research question |
| `ask.examplesTitle` | — (new) | Example questions |
| `ask.examples.research[0]` | — (new) | Which jurisdictions in scope have an AI-specific law in force? |
| `ask.examples.research[1]` | — (new) | What enforcement decisions concern automated decision-making in hiring? |
| `ask.examples.research[2]` | — (new) | How do the EU AI Act and ISO/IEC 42001 compare on risk management? |
| `ask.examples.research[3]` | — (new) | Which public bodies have declared algorithms used in welfare decisions? |
| `ask.examples.databases[0]` | — (new) | Which public bodies have declared algorithms used in welfare decisions? |
| `ask.examples.databases[1]` | — (new) | What enforcement decisions concern automated decision-making in hiring? |
| `ask.examples.observatories[0]` | — (new) | Which safety frameworks have AI developers published? |
| `ask.examples.observatories[1]` | — (new) | Which national AI strategies mention compute or semiconductors? |
| `ask.examples.analysis[0]` | — (new) | How do two jurisdictions compare on AI laws in force? |
| `ask.examples.analysis[1]` | — (new) | How has the number of published AI laws changed by year? |
| `ask.submit` | — (new) | Subscribe to ask |
| `ask.note` | — (new) | Until Ask aipolicy opens, the button leads to the guided research page, which works from published records without AI. |
| `databases.pageTitle` | — (new) | AI Policy Databases: AI Bias and Intelligence Hub — aipolicy |
| `databases.description` | — (new) | Ten open aipolicy databases in two groups: AI Bias (reports, documented cases, evaluations, remedies) and the Intelligence Hub (AI law, enforcement, public-sector AI). Updated monthly. |
| `databases.kicker` | — (new) | Databases |
| `databases.title` | — (new) | Ten open databases, in two groups. |
| `databases.lede` | — (new) | The aipolicy databases in one place: AI Bias, built around people's reports and documented cases, and the Intelligence Hub, on AI law, enforcement and public-sector AI. Living databases, updated monthly; a record is published only after a person has approved it. |
| `databases.appTitle` | — (new) | Databases |
| `databases.groups.bias.title` | — (new) | AI Bias |
| `databases.groups.bias.note` | — (new) | Reports of AI bias, documented cases, evaluations and audits, and routes to remedy. |
| `databases.groups.bias.open` | — (new) | Open the AI Bias page |
| `databases.groups.hub.title` | — (new) | Intelligence Hub |
| `databases.groups.hub.note` | — (new) | AI law and standards, enforcement, public-sector algorithms, impact assessments and implementation. |
| `databases.groups.hub.open` | — (new) | Open the Intelligence Hub |
| `research.labEyebrow` | — (new) | Research Lab |
| `app.moreGroupTitle` | — (new) | The five arms |

### Observatories arm and the six observatory pages — `site/src/content/arms/observatories.json` (new file)

| Key | Current | Proposed |
|---|---|---|
| `pageTitle` | — (new) | AI Observatories: frontier AI, safety, risk, geopolitics — aipolicy |
| `description` | — (new) | Six aipolicy observatories, in build, on frontier AI and models, safety and alignment, AI risk, geopolitics, socioeconomic impact and AI research, from sourced and approved records. |
| `kicker` | — (new) | Observatories |
| `badge` | — (new) | In build |
| `title` | — (new) | Six observatories, built on the same records. |
| `lede` | — (new) | Each observatory is a view across the aipolicy databases, the daily news and two new kinds of record, AI models and research publications. Records are collected from free and official sources, and a person approves each one before it is published. Collection starts with the first monthly update. |
| `listTitle` | — (new) | The six observatories |
| `open` | — (new) | Open |
| `recordsLabel` | — (new) | Records published |
| `empty.title` | — (new) | Nothing published yet |
| `empty.text` | — (new) | Collection starts with the first monthly update. Records will appear here once a person has checked each one against its source and approved it. |
| `loading` | — (new) | Loading the observatory… |
| `offline` | — (new) | The observatory is not connected yet on this version of the site. |
| `failed` | — (new) | The observatory could not be loaded. Please try again later. |
| `monitorsTitle` | — (new) | What it is built to follow |
| `relatedTitle` | — (new) | Related databases |
| `latestTitle` | — (new) | Latest published records |
| `back` | — (new) | All observatories |
| `pageTitleSuffix` | — (new) | aipolicy Observatories |
| `items[0].num` | — (new) | 2.1 |
| `items[0].name` | — (new) | Frontier AI & Models Observatory |
| `items[0].short` | — (new) | Model releases, developers, documented capabilities and benchmarks, open-source releases and compute. |
| `items[0].monitors[0]` | — (new) | Frontier model releases and their developers |
| `items[0].monitors[1]` | — (new) | Documented capabilities and benchmark results, with their source |
| `items[0].monitors[2]` | — (new) | Open-source and multimodal systems |
| `items[0].monitors[3]` | — (new) | AI infrastructure and compute |
| `items[0].related[0][0]` | — (new) | AI System Evaluation & Audit Database |
| `items[0].related[0][1]` | — (new) | /evaluations/ |
| `items[1].num` | — (new) | 2.2 |
| `items[1].name` | — (new) | AI Safety & Alignment Observatory |
| `items[1].short` | — (new) | Safety and alignment research, evaluation methods, oversight and published safety frameworks. |
| `items[1].monitors[0]` | — (new) | Alignment, interpretability and robustness research |
| `items[1].monitors[1]` | — (new) | Evaluation methods and model evaluations |
| `items[1].monitors[2]` | — (new) | Human oversight and control |
| `items[1].monitors[3]` | — (new) | Safety frameworks published by developers and public bodies |
| `items[1].related[0][0]` | — (new) | AI System Evaluation & Audit Database |
| `items[1].related[0][1]` | — (new) | /evaluations/ |
| `items[1].related[1][0]` | — (new) | Standards Implementation Tracker |
| `items[1].related[1][1]` | — (new) | /standards-implementation/ |
| `items[2].num` | — (new) | 2.3 |
| `items[2].name` | — (new) | AI Risk Intelligence Observatory |
| `items[2].short` | — (new) | AI incidents and failures, misuse, discrimination and systemic risks, each marked as documented or potential. |
| `items[2].monitors[0]` | — (new) | AI incidents and failures |
| `items[2].monitors[1]` | — (new) | Misuse, misinformation and manipulation |
| `items[2].monitors[2]` | — (new) | Algorithmic discrimination |
| `items[2].monitors[3]` | — (new) | Systemic and critical-infrastructure risks |
| `items[2].note` | — (new) | Documented events are kept apart from potential risks and speculative scenarios. |
| `items[2].related[0][0]` | — (new) | AI Incident Map |
| `items[2].related[0][1]` | — (new) | /registry/incident-map/ |
| `items[2].related[1][0]` | — (new) | AI Enforcement & Litigation Tracker |
| `items[2].related[1][1]` | — (new) | /enforcement/ |
| `items[2].related[2][0]` | — (new) | AI Accountability & Remedy Database |
| `items[2].related[2][1]` | — (new) | /accountability/ |
| `items[3].num` | — (new) | 2.4 |
| `items[3].name` | — (new) | AI Geopolitics & Strategy Observatory |
| `items[3].short` | — (new) | National AI strategies, international cooperation, export controls and semiconductor and compute policy. |
| `items[3].monitors[0]` | — (new) | National AI strategies and industrial policy |
| `items[3].monitors[1]` | — (new) | International AI diplomacy and cooperation |
| `items[3].monitors[2]` | — (new) | Export controls, semiconductor and compute policy |
| `items[3].monitors[3]` | — (new) | Strategic public investment in AI |
| `items[3].related[0][0]` | — (new) | Global AI Law & Standards Database |
| `items[3].related[0][1]` | — (new) | /intelligence-hub/law-and-standards/ |
| `items[3].related[1][0]` | — (new) | Profiles and comparisons |
| `items[3].related[1][1]` | — (new) | /intelligence-hub/profiles/ |
| `items[4].num` | — (new) | 2.5 |
| `items[4].name` | — (new) | AI Socioeconomic Impact Observatory |
| `items[4].short` | — (new) | Evidence on AI and work, productivity, inequality, education, public services and social protection. |
| `items[4].monitors[0]` | — (new) | Employment, labour markets and productivity |
| `items[4].monitors[1]` | — (new) | Inequality, education and social protection |
| `items[4].monitors[2]` | — (new) | AI in public administration and public services |
| `items[4].monitors[3]` | — (new) | Political and societal consequences |
| `items[4].related[0][0]` | — (new) | Global Algorithm Register |
| `items[4].related[0][1]` | — (new) | /intelligence-hub/algorithm-register/ |
| `items[4].related[1][0]` | — (new) | AI Impact Assessment Registry |
| `items[4].related[1][1]` | — (new) | /impact-assessments/ |
| `items[4].related[2][0]` | — (new) | AI Governance Implementation Database |
| `items[4].related[2][1]` | — (new) | /governance-implementation/ |
| `items[5].num` | — (new) | 2.6 |
| `items[5].name` | — (new) | AI Research Intelligence Observatory |
| `items[5].short` | — (new) | Academic publications, working papers and research reports, with their original bibliographic details. |
| `items[5].monitors[0]` | — (new) | Academic publications and working papers |
| `items[5].monitors[1]` | — (new) | Research reports from institutes |
| `items[5].monitors[2]` | — (new) | Scientific conferences and new methods |
| `items[5].monitors[3]` | — (new) | Emerging topics and research debates |
| `items[5].related[0][0]` | — (new) | Research library |
| `items[5].related[0][1]` | — (new) | /research/library/ |

### Analysis arm — `site/src/content/arms/analysis.json` (new file)

| Key | Current | Proposed |
|---|---|---|
| `pageTitle` | — (new) | AI Governance Analysis: comparisons, trends, profiles — aipolicy |
| `description` | — (new) | Comparisons between jurisdictions, records over time, country profiles and governance indicators, counted from the published records of the aipolicy databases. Not scores or rankings. |
| `kicker` | — (new) | Analysis |
| `title` | — (new) | What the records show, side by side. |
| `lede` | — (new) | Analysis brings together the tools that compare and chart the published records of the aipolicy databases: comparisons between jurisdictions, records over time, country profiles and governance indicators. Every figure is counted from published records and links back to them; none is a score or a ranking. |
| `sections[0].title` | — (new) | Comparisons |
| `sections[0].items[0].from` | — (new) | hub-ui#compare |
| `sections[0].items[1].from` | — (new) | intelligence#compare |
| `sections[1].title` | — (new) | Trends and timelines |
| `sections[1].items[0].from` | — (new) | intelligence#trends |
| `sections[1].items[1].from` | — (new) | hub-ui#atlas |
| `sections[1].items[2].from` | — (new) | hub-ui#calendar |
| `sections[2].title` | — (new) | Country profiles |
| `sections[2].items[0].from` | — (new) | hub-ui#countries |
| `sections[2].items[1].from` | — (new) | intelligence#index |
| `sections[2].items[2].from` | — (new) | coverage# |
| `sections[3].title` | — (new) | Governance indicators |
| `sections[3].items[0].from` | — (new) | hub-ui#implementation |
| `sections[3].items[1].from` | — (new) | governance#home |
| `planned.title` | — (new) | Planned |
| `planned.note` | — (new) | These analyses are planned. Each method will be published before any result, and no result is shown here until then. |
| `planned.items[0].name` | — (new) | Signals |
| `planned.items[0].text` | — (new) | Significant developments across the databases and observatories, each traceable to its evidence. |
| `planned.items[1].name` | — (new) | Early warning |
| `planned.items[1].text` | — (new) | Developments that may become important, marked as possibilities and never as established facts. |
| `planned.items[2].name` | — (new) | Global AI Governance Benchmark |
| `planned.items[2].text` | — (new) | A comparative framework across jurisdictions, with its indicators and method published first. |
| `planned.items[3].name` | — (new) | Policy–technology gap |
| `planned.items[3].text` | — (new) | Where technical developments and regulatory or institutional responses diverge. |

### News & Publications arm — `site/src/content/arms/publications.json` (new file)

| Key | Current | Proposed |
|---|---|---|
| `pageTitle` | — (new) | AI Policy News and Publications — aipolicy |
| `description` | — (new) | Daily AI policy news, aipolicy Monthly with its archive and free e-mail sign-up, and aipolicy's reports and briefs, in one place. |
| `kicker` | — (new) | News & Publications |
| `title` | — (new) | News, the monthly briefing and reports. |
| `lede` | — (new) | What aipolicy publishes to read, in three places: daily AI policy news, aipolicy Monthly, and reports and briefs. |
| `news.title` | — (new) | Daily AI news |
| `news.open` | — (new) | Open AI Policy News |
| `news.latest` | — (new) | Latest articles |
| `monthly.title` | — (new) | aipolicy Monthly |
| `monthly.latest` | — (new) | Latest edition |
| `monthly.free` | — (new) | Free by e-mail, once a month. |
| `reports.title` | — (new) | Reports and briefs |

## Changed approved texts

### Home page — `site/src/content/home.json`

| Key | Current | Proposed |
|---|---|---|
| `workCycle[0].name` | Bias Registry | Databases |
| `workCycle[0].desc` | Collects and analyses real-life reports of AI bias — anonymous by default, verified before publication. | Ten open databases in two groups, AI Bias and the Intelligence Hub. Living databases, updated monthly. |
| `workCycle[0].role` | Real-world cases | Sourced records |
| `workCycle[1].name` | Research | Observatories |
| `workCycle[1].desc` | Built to run experiments with respondents across the jurisdictions in scope, and to turn the evidence into studies with a stated method. | Six observatories, in build, on frontier AI, safety, risk, geopolitics, socioeconomic impact and research. |
| `workCycle[1].role` | Experiments | Six monitors |
| `workCycle[2].name` | Intelligence Hub | Analysis |
| `workCycle[2].desc` | Tracks the latest AI regulation and policy measures — and the trends they form. Also holds a register of algorithms declared by public bodies. | Comparisons, trends, country profiles and governance indicators, counted from published records. |
| `workCycle[2].role` | Law & policy | Comparisons and trends |
| `workCycle[3].name` | Advisory | Research |
| `workCycle[3].desc` | Applies what the other three arms publish — audits, conformity assessment and mandated research. | Ask aipolicy (in build, for paying subscribers), the Research Lab and studies built for peer review. |
| `workCycle[3].role` | Applies all three | Ask aipolicy and studies |
| `workCycle[4].num` | — (new) | 5 |
| `workCycle[4].name` | — (new) | News & Publications |
| `workCycle[4].desc` | — (new) | Daily AI policy news, aipolicy Monthly, and reports and briefs. |
| `workCycle[4].role` | — (new) | News, Monthly, reports |
| `page.hero.stats[1].value` | 4 | 5 |
| `page.arms.title` | Four arms, one purpose: fair AI for all. | Five arms, one purpose: fair AI for all. |
| `page.arms.flow` | The Registry collects real-life reports of AI bias. Research is built to run experiments with respondents across the jurisdictions in scope. The Intelligence Hub tracks AI policy and regulation, and the trends they form, and holds a register of algorithms declared by public bodies. Advisory draws on all three, which puts it in a unique position to advise. | The Databases hold sourced records on AI bias, AI law and public-sector AI. The Observatories, in build, follow six fields of AI as they develop. Analysis compares and charts what the records show. Research is built to answer questions from the evidence and to run studies with respondents. News & Publications brings daily news, aipolicy Monthly, and reports and briefs. |
| `page.arms.servicesFlow` | — (new) | The Registry collects real-life reports of AI bias. Research is built to run experiments with respondents across the jurisdictions in scope. The Intelligence Hub tracks AI policy and regulation, and the trends they form, and holds a register of algorithms declared by public bodies. Advisory draws on all three, which puts it in a unique position to advise. |

### Database renaming ("…Observatory" → "… Database"), owner's naming decision of 30 Nov 2026

Names, page titles and the short texts on those databases' own pages that say "the observatory". Addresses do not change. The generic method notes of the record databases (`hub/intelligence.json` `api.rules`, "records of this observatory …") are changed the same way so that "observatory" is used only for the six new ones.

#### `site/src/content/evaluations.json`

| Key | Current | Proposed |
|---|---|---|
| `common.titleSuffix` | AI System Evaluation & Audit Observatory — aipolicy | AI System Evaluation & Audit Database — aipolicy |
| `common.name` | AI System Evaluation & Audit Observatory | AI System Evaluation & Audit Database |
| `common.methodologyLink` | How the observatory is built | How the database is built |
| `common.offline` | The observatory could not be loaded. Please try again later. | The database could not be loaded. Please try again later. |
| `explorer.pageTitle` | AI System Evaluation & Audit Observatory — aipolicy | AI System Evaluation & Audit Database — aipolicy |
| `explorer.title` | AI System Evaluation & Audit Observatory | AI System Evaluation & Audit Database |
| `explorer.searchLabel` | Search the observatory | Search the database |
| `methodology.pageTitle` | Methodology — AI System Evaluation & Audit Observatory — aipolicy | Methodology — AI System Evaluation & Audit Database — aipolicy |
| `methodology.title` | How the observatory is built | How the database is built |
| `methodology.sections[4].p` | An evaluation describes what was tested and what the report found. The observatory never says that a system is safe, secure, fair, lawful or compliant. Where a report reaches a conclusion, it is quoted with its source. | An evaluation describes what was tested and what the report found. The database never says that a system is safe, secure, fair, lawful or compliant. Where a report reaches a conclusion, it is quoted with its source. |
| `methodology.sections[8].p` | It is not a complete list of AI evaluations: most are not published, and many are published by developers about their own systems. A system or country with more records is not necessarily one that is tested more. The observatory does not repeat the tests, assess the quality of the methods or verify the results. | It is not a complete list of AI evaluations: most are not published, and many are published by developers about their own systems. A system or country with more records is not necessarily one that is tested more. The database does not repeat the tests, assess the quality of the methods or verify the results. |
| `methodology.sections[9].p` | aipolicy's own work in the observatory (summaries, classifications, structure and codebook) is available under CC BY 4.0. Evaluation reports remain their publishers' and keep their own terms. | aipolicy's own work in the database (summaries, classifications, structure and codebook) is available under CC BY 4.0. Evaluation reports remain their publishers' and keep their own terms. |

#### `site/src/content/accountability.json`

| Key | Current | Proposed |
|---|---|---|
| `common.titleSuffix` | AI Accountability & Remedy Observatory — aipolicy | AI Accountability & Remedy Database — aipolicy |
| `common.name` | AI Accountability & Remedy Observatory | AI Accountability & Remedy Database |
| `common.methodologyLink` | How the observatory is built | How the database is built |
| `common.standingNote` | This observatory describes mechanisms as their sources state them. It is not legal advice and does not say what anyone is entitled to or should do. A right in law is not evidence that it is available or effective in practice. For a specific situation, the official body named on the record is the place to ask. | This database describes mechanisms as their sources state them. It is not legal advice and does not say what anyone is entitled to or should do. A right in law is not evidence that it is available or effective in practice. For a specific situation, the official body named on the record is the place to ask. |
| `common.offline` | The observatory could not be loaded. Please try again later. | The database could not be loaded. Please try again later. |
| `explorer.pageTitle` | AI Accountability & Remedy Observatory — aipolicy | AI Accountability & Remedy Database — aipolicy |
| `explorer.title` | AI Accountability & Remedy Observatory | AI Accountability & Remedy Database |
| `explorer.searchLabel` | Search the observatory | Search the database |
| `methodology.pageTitle` | Methodology — AI Accountability & Remedy Observatory — aipolicy | Methodology — AI Accountability & Remedy Database — aipolicy |
| `methodology.title` | How the observatory is built | How the database is built |
| `methodology.sections[4].p` | The observatory describes mechanisms; it does not advise. It never says what any person is entitled to or should do, and it does not assess an individual situation. For a specific situation, the official body named on the record is the place to ask. | The database describes mechanisms; it does not advise. It never says what any person is entitled to or should do, and it does not assess an individual situation. For a specific situation, the official body named on the record is the place to ask. |
| `methodology.sections[8].p` | It is not a complete list of accountability mechanisms. A country with more records does not necessarily offer more or better remedies: it may publish more, or publish in the places and languages we read. The observatory does not test whether a mechanism works, how long it takes or whether it succeeds. | It is not a complete list of accountability mechanisms. A country with more records does not necessarily offer more or better remedies: it may publish more, or publish in the places and languages we read. The database does not test whether a mechanism works, how long it takes or whether it succeeds. |
| `methodology.sections[9].p` | aipolicy's own work in the observatory (summaries, classifications, structure and codebook) is available under CC BY 4.0. Laws, official pages, guidance and reports remain their authors' and keep their own terms. | aipolicy's own work in the database (summaries, classifications, structure and codebook) is available under CC BY 4.0. Laws, official pages, guidance and reports remain their authors' and keep their own terms. |

#### `site/src/content/governance-implementation.json`

| Key | Current | Proposed |
|---|---|---|
| `common.titleSuffix` | AI Governance Implementation Observatory — aipolicy | AI Governance Implementation Database — aipolicy |
| `common.name` | AI Governance Implementation Observatory | AI Governance Implementation Database |
| `common.standingNote` | This observatory is a framework of indicators defined and approved by researchers. Each indicator is shown on its own, per jurisdiction. It is not a ranking, and it has no overall score or index. | This database is a framework of indicators defined and approved by researchers. Each indicator is shown on its own, per jurisdiction. It is not a ranking, and it has no overall score or index. |
| `common.offline` | The observatory could not be loaded. Please try again later. | The database could not be loaded. Please try again later. |
| `home.pageTitle` | AI Governance Implementation Observatory — aipolicy | AI Governance Implementation Database — aipolicy |
| `home.title` | AI Governance Implementation Observatory | AI Governance Implementation Database |
| `codebook.pageTitle` | Indicator codebook — AI Governance Implementation Observatory — aipolicy | Indicator codebook — AI Governance Implementation Database — aipolicy |

#### `site/src/content/corrections.json`

| Key | Current | Proposed |
|---|---|---|
| `datasets.evaluations` | AI System Evaluation & Audit Observatory | AI System Evaluation & Audit Database |
| `datasets.accountability` | AI Accountability & Remedy Observatory | AI Accountability & Remedy Database |
| `datasets.governance-implementation` | AI Governance Implementation Observatory | AI Governance Implementation Database |

#### `site/src/content/hub/intelligence.json`

| Key | Current | Proposed |
|---|---|---|
| `country.governanceLink` | This jurisdiction in the AI Governance Implementation Observatory | This jurisdiction in the AI Governance Implementation Database |
| `sectors.noSectorField` | Databases without a sector field are not shown here: the AI Enforcement & Litigation Tracker, the Bias Registry and the AI Governance Implementation Observatory. | Databases without a sector field are not shown here: the AI Enforcement & Litigation Tracker, the Bias Registry and the AI Governance Implementation Database. |

#### `site/src/content/api-docs.json`

| Key | Current | Proposed |
|---|---|---|
| `lede` | The aipolicy datasets and observatories are living databases, updated monthly. Their published records can be read through a read-only API, described in OpenAPI 3.1. Only records that have been checked against their sources and published are served. | The aipolicy databases are living databases, updated monthly. Their published records can be read through a read-only API, described in OpenAPI 3.1. Only records that have been checked against their sources and published are served. |

## Texts composed from the keys above

- Observatory page title: "{name} — aipolicy Observatories" (e.g. "AI Risk Intelligence Observatory — aipolicy Observatories").
- Observatory page description: "{name} (in build): {short}".
- Observatory card status: "Records published: {n}" once records exist; until then "Nothing published yet".
- Analysis card "AI Governance Implementation Database": the database's (renamed) name with its approved home lede.
- Home hero figure: "5" with the unchanged label "arms, one purpose".

## Where it lives (for the engineers)

Pages: `site/src/pages/{databases,observatories,analysis,publications}.astro`, `site/src/pages/observatories/[slug].astro`,
`site/src/pages/research.astro` (box added). Components: `site/src/components/arms/` (ArmHero, AskBox, DatabasesArm,
Observatories, Publications); styles `site/src/styles/arms.css`. Menu: `site/src/components/Header.astro`; app tabs:
`site/src/components/AppTabBar.astro`. Redirect: `site/scripts/seo-redirects.mjs` (SHORT_ADDRESSES).
Observatory data: `GET /v1/observatories` and `GET /v1/observatories/<key>` (WP3.1; keys from
`api/src/modules/observatories/taxonomy.ts`); a 404 or zero records shows the empty state.
