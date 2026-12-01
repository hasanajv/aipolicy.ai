# Wording pack: platform framing — DRAFT, for the owner's approval

Prepared 1 Dec 2026. Nothing here is published before the owner approves it (CLAUDE.md working rule). Where each line would go is listed; the integration and the Fable 5.2 landing page design pass place them as DRAFT.

## Lines

| Key | Text (DRAFT) |
|---|---|
| one_line | aipolicy is the independent record of how AI is governed — and how AI is changing — with every fact traced to its official source. |
| two_sentences | aipolicy brings together the world's AI laws, enforcement cases, incidents and government uses of AI in one place, each record checked against its official source. Alongside that record it watches how AI itself is developing — frontier models, safety commitments, risks and economic effects — so anyone can see what exists, what is changing and where the gaps are. |
| differentiator | Most trackers tell you a law exists. aipolicy shows what it actually says, article by article, and compares it across countries. (Add "…and connects it to what happens in practice" once the law-in-action links are live.) |
| trust | Every fact traced to its official source. A person approves every update. Corrections are public. |
| arms.databases | Databases — the record of how AI is governed. |
| arms.observatories | Observatories — watch how AI itself, and its effects, are changing. |
| arms.research | Research & Analysis — compare, follow trends, find the evidence. |
| arms.news | News & Publications — the day's top AI-policy stories and the aipolicy monthly. |
| audience.researchers | A sourced, citable, downloadable research infrastructure for AI governance. |
| audience.officials | See how other countries regulate AI, provision by provision. |
| audience.companies | Know which AI rules may apply to you, where and from when — information, not legal advice. |
| audience.journalists | Check a claim in minutes: every fact with its official source. |
| audience.public | Find out where AI is used on you, what your rights are, and how to report harm. |

## Placement (proposed)
- Home: hero subline → `one_line` (replaces the current hero paragraph only with approval); `differentiator` + `trust` as a strip under the architecture; Start here tiles use the `audience.*` lines.
- About: opening paragraph → `two_sentences`; principles section → `trust`.
- Intro film: thesis card, differentiator moment, trust line, audience beat.
- Press kit and partner one-pager: `one_line`, `two_sentences`, `differentiator`, `trust`, arms lines.
- Meta description (home): `two_sentences` (shortened to ≤ 160 characters at build).

## Words to use / avoid
Use: independent, sourced, verified against the official text, public data, compare, the record, watch/monitor.
Avoid for now: comprehensive, complete, real-time, peer-reviewed, "countries tracked" (say "jurisdictions in scope"), any claim about features that are not operating.

## Applied where in-build wording was removed (1 Dec 2026, "Everything visible is Live") — DRAFT

The owner decided that public pages show only what operates, labelled Live. Where removing "in build" / "in development"
/ "planned" wording left a gap, the framing lines above were used, or the sentence was shortened. No redesign; the
landing page design pass comes later. All DRAFT, for approval.

| Where | Was | Now (DRAFT) |
|---|---|---|
| Footer blurb (`navigation.json` footer.blurb) | aipolicy is a global platform for AI governance, alignment and research, based in Bern, Switzerland. Audits and a global incident registry are in development. | aipolicy is the independent record of how AI is governed — and how AI is changing — with every fact traced to its official source. Based in Bern, Switzerland. (`one_line`) |
| Home "How aipolicy works" flow (`home.json` page.arms.flow; app home, Services) | The Databases hold sourced records … The Observatories, in build, follow six fields … News & Publications brings daily news, aipolicy monthly, and reports and briefs. | The Databases are the record of how AI is governed. The Observatories watch how AI itself, and its effects, are changing. Research & Analysis compares and charts what the records show, and runs studies built for peer review. News & Publications brings the day's top AI-policy stories. (`arms.*`) |
| Home hero arm 04 (`home.json` page.hero.arms[3].text) | Daily AI policy news, aipolicy monthly, reports and briefs | The day's top AI-policy stories |
| Home work cycle 02/03, Services arm 02/03, About arm 02, Five arms text | "Six observatories, in build, on …"; "… Ask aipolicy (in build, for paying subscribers) and studies …" | "Six observatories on …"; "… and studies built for peer review." |
| Home sector brief button | Report an incident in this sector (in build) → | Report an incident in this sector → (shown only once the Bias Registry intake operates) |
| Services (`services.json`) | Databases: "Ten open databases in two groups, AI Bias and the Intelligence Hub …"; note "Bias Registry (in development): …"; highlights "In build", "Ask aipolicy (in build)", "aipolicy monthly"; News: "Daily AI policy news, aipolicy monthly, and reports and briefs."; firewall "registry findings" | "Ten open databases in four subject groups — laws and rules, AI in government, oversight and enforcement, harm and remedy. Living databases, updated monthly."; note removed; those highlights removed; News: "The day's top AI-policy stories, selected by written rules."; firewall "findings" |
| Services Advisory text | … Review methods are in development; aipolicy does not certify systems. | … aipolicy does not certify systems. |
| Advisory (`arms/advisory.json`) | description "… and reviews in development"; status "Advisory is being set up. … Review and audit methods are in development, and aipolicy does not certify systems."; servicesNote "… Services marked "in development" are not yet offered." | description without the reviews; status "Enquiries are welcome: each one is checked for conflicts of interest before any work is agreed. aipolicy does not certify systems."; servicesNote "Each service draws on the aipolicy databases and on public sources." (the two review services are hidden until they operate) |
| About (`about.json`) | hero "The platform is in development, organised in four arms."; principle 03 "The registry, in development, is built never to log reporter metadata …"; office "… German, French and Italian are planned."; reach "… a worldwide expert network, assembled per engagement, is planned. … DE / FR / IT planned"; alignment "The Observatories, in build, are designed to follow …" | "The platform is organised in four arms."; "aipolicy is built never to log the metadata of people who report to it, so that sources are protected even from us."; "The site is in English."; "Swiss core, working with experts assembled per engagement. EU · UK · US & beyond · English now"; "The Observatories follow …" |
| About "How aipolicy is built" intro (`architecture.json` about.intro) | … and what is live, in build or planned today. | This is what happens at each step. |
| Architecture legend note | aipolicy is in development before launch: what is live today can still change, and every change is dated. | Everything shown here is live; every change is dated. |
| Architecture tips | Alerts "Real-time alerts are in build …"; Ask "… in build."; Advisory "… (live); reviews of deployed AI systems (in build). …" | Alerts "Real-time alerts on what changed in the records."; Ask "The research assistant answers from the published records, with a source for every statement."; Advisory "Analysis, reports and briefings on request. Works only from what is already published." (alerts, Ask and reviews hidden until on) |
| Press boilerplate | … regulatory intelligence and a global incident registry in development. | … research built for peer review and regulatory intelligence. |
| Search intro (`search/ui.json`) | … AI Policy News articles, aipolicy monthly editions and public research outputs. The platform is in build, so results cover only what is published today. | … the observatories' trackers and public research outputs. Results cover only what is published today. |
| App promo body | … the three-minute report, the databases, … (in development). | The databases, research and analysis, and AI policy news on aipolicy.ai — as a simple app you download and install from this page. |
| Research & Analysis (`arms/analysis.json`) | description with "Ask aipolicy (in build, for paying subscribers), the Research Lab"; research note "… in development and built for peer review."; method title "… — method (draft) —"; method lede "This method is a draft awaiting the owner's approval; …"; "method DRAFT" | description: "aipolicy Research & Analysis: aipolicy's research programme, built for peer review, and data analysis tools …"; "… built for peer review."; "How Research & Analysis counts — method — aipolicy"; "… The full technical text is published by the API."; marker removed (the method stays DRAFT in docs/WORDING-PACK-RESEARCH-ANALYSIS.md) |
| Research library (`research/library-ui.json`), Research programme kicker | "In development" tags and "The library is in development: …"; "Research programme — in development" | Tags removed; "Entries are added one by one, after an editor has cleared them."; "Research programme" |
| Research Publications (`research-publications.json`) | "In build · Updated monthly"; "In build: publications are added monthly, …" | "Updated monthly"; "Publications are added monthly, …" |
| Hub (`hub/ui.json`) | menu "Ask aipolicy (in build)"; alerts "Real-time alerts are in build"; follow note "… Real-time alerts are in build."; institutions "…, which is in development."; methodology "Ask aipolicy: research assistant (in build) and real-time alerts (in build) are not offered as a service."; landing "In build. Real-time alerts and Ask aipolicy …" | "Ask aipolicy" (menu item hidden until on); alerts sentence removed; follow note without alerts; "."; paragraph removed; landing note removed |
| Methodology & independence | description and intro "How aipolicy turns a report into a finding …" | While the Bias Registry intake is hidden: "How aipolicy works: the firewall between published and paid work, what we will not claim, and who does the work."; intro without "how a report becomes a finding"; sections 02–03 hidden, 04–05 renumbered 02–03 |
| Privacy | "(Ask aipolicy, in build)"; "for each data file you download" | "(Ask aipolicy)"; "for each data file you download while signed in"; "Data files can be downloaded without an account, and a download without an account is not recorded. If you download a data file while signed in …" |
