# Wording pack: Home 2 — hero, four arms, Advisory, About, Databases, aipolicy monthly, accuracy audit

**Status: DRAFT, not approved.** Prepared 1 Dec 2026 from the owner's requests of 1 Dec 2026 (items 1–10 below).
Nothing here is published before the owner approves it (CLAUDE.md working rule). Every new or changed public string is
in a content JSON file whose `_status` says DRAFT, and is listed here old → new. Substantive claim changes have one dated
DRAFT Changelog entry (`site/src/content/changelog.json`, v1.16.0, 1 Dec 2026).

The four arms used throughout: **Databases · Observatories · Research & Analysis · News & Publications**. Advisory is a
separate paid service behind the firewall, not an arm. "Research & Analysis" links to `/research/` (the merge of Analysis
and Research is done by another engineer; see *Hand-offs*).

## Decisions for the owner

| # | Question | Proposal |
|---|---|---|
| H1 | Product name of the newsletter | The sign-up forms now say **"aipolicy monthly"** (lowercase m), as asked; the hero button reads "Subscribe to aipolicy". Still "aipolicy Monthly" elsewhere: newsletter archive and edition pages (`weekly/ui.json`: archiveTitle, disclosure, prefs texts), Privacy (`privacy.json`), confirmation page (`system-messages.json` confirmPage), search (`search/ui.json`), News & Publications (`arms/publications.json` title, lede, description), the app's More menu (`app.json`), Pricing (`pricing.json`), the admin panel, and the API's confirmation e-mail subject ("Confirm your aipolicy Monthly subscription"). **Approve "aipolicy monthly" everywhere?** If yes, one follow-up changes all of them (the e-mail subject is in `api/src/routes/subscriptions.ts`). |
| H2 | Update cadence on the database cards | Cards say **"Updates: Monthly"** (your wording "updated monthly"). The API's own metadata (`ds_datasets.update_frequency`) still says *weekly* for Impact Assessments, Evaluations and Enforcement and *irregular* for Governance Implementation, while their public texts say "updated every month". Proposal: correct the four metadata values to `monthly` by migration (API owner), so the API and the pages agree. |
| H3 | Home hero figures | The three figures under the hero buttons (110+ / arms / CH) were removed from the website hero so the name and the four arms lead (they stay on About and in the app home strip, corrected). Keep removed? |
| H4 | "Reporting is open now" (AI Bias page, Verified incidents workstream) | CLAUDE.md rule 1 says the registry is not live, but the report form accepts reports when connected. Not changed. Please confirm which is true at launch: "Reporting is open now" or "Reporting opens at launch". |
| H5 | Advisory services "On request" | Four services are marked *On request* (regulatory analysis, policy briefings, research reports from the databases, training) and two *In development* (public-sector algorithm/impact-assessment review; AI bias and accountability review). Please confirm the four can be offered today. |
| H6 | About: "Who we serve" removed | Removed to keep the page simple (your request). Its texts described the Registry support pathway and Advisory audits; nothing else on the page depended on it. |
| H7 | Founder and office texts | Kept word for word (moved into `about.json`). "Multilingual reach (DE / FR / IT / EN)" is only partly supported (the site is in English; studies have translations). Keep, or say "English, with studies in DE / FR / IT"? |

## 1. Hero buttons (`content/home.json` page.hero)

| Key | Old | New |
|---|---|---|
| primary.label / href | Explore Bias Registry → `/registry/` | **Explore Databases** → `/databases/` (red, same style) |
| secondary.label / href | Explore Intelligence Hub → `/intelligence-hub/` | **Explore Observatories** → `/observatories/` (ink, same style) |

## 2. Hero organisation (`content/home.json` page.hero; `HomePage.jsx`; styles in `pages/index.astro`)

The hero leads with the name: the eyebrow (unchanged, "AI Accountability & Policy Intelligence"), then **aipolicy** as
the large wordmark (h1, "ai" in red), then the line "Fair / Accountable / Explainable AI, for all." (unchanged words,
now the tagline), the platform sentence, and the **four arms** appearing gently one after another (0.6 s, then every
0.32 s; CSS on load, never on scroll; with reduced motion they are simply there), then the two buttons. Nothing on the
page is hidden until scrolled to any more (the former scroll reveal is no longer used).

| Key | Old | New |
|---|---|---|
| hero.intro | aipolicy is a global platform for AI governance, alignment and research. It brings together comprehensive data, human expertise and advanced AI capabilities to explore regulation, algorithmic bias and emerging developments, advancing a more transparent, fair and accountable AI future. | aipolicy is an independent platform for AI governance, policy and research. It brings together sourced databases, monitoring and human expertise to follow regulation, algorithmic bias and emerging developments, for a more transparent, fair and accountable AI future. *(AI is switched off; "advanced AI capabilities" was not supported.)* |
| hero.armsLabel (new, screen readers) | — | The four arms of aipolicy |
| hero.arms[0] (new) | — | 01 **Databases** — Open, sourced records on AI bias, AI law and public-sector AI → `/databases/` |
| hero.arms[1] (new) | — | 02 **Observatories** — Six monitors following how AI develops, in build → `/observatories/` |
| hero.arms[2] (new) | — | 03 **Research & Analysis** — Comparisons, trends and studies drawn from the records → `/research/` |
| hero.arms[3] (new) | — | 04 **News & Publications** — Daily AI policy news, aipolicy monthly, reports and briefs → `/publications/` |
| hero.stats[0] | 110+ · jurisdictions with published records | 110+ · **jurisdictions in scope** *(wrong before: records are published for 104 jurisdictions today — live on the Hub; rule 2)* |
| hero.stats[1] | 5 · arms, one purpose | **4** · arms, one purpose |
| hero.stats[2] | CH · Swiss office | CH · Swiss office, Bern |

### Ask aipolicy on the home page (owner decision, 1 Dec 2026)

The Ask aipolicy chat box directly under the hero was **removed** from the home page ("I want this only to open as a
page if someone clicked ask aipolicy"). The chat lives on its own page, `/ask/`. The home page mentions Ask aipolicy only
as text in the Research & Analysis arm description (no box). (`HomePage.jsx`; `pages/index.astro` no longer loads `styles/arms.css`.)

### Ask aipolicy on the Databases page (owner decision, 1 Dec 2026)

The embedded chat box below the databases is replaced by a small link card (`arms/databases.json` cards.ask, DRAFT):
**Ask aipolicy** · *In build* — "Ask a question of these databases: answers come from the published records, with a source
for every statement. Ask aipolicy is in build and will be available only to paying subscribers." Button: **Ask aipolicy →**
`/ask/`. The app's Databases tab shows datasets only (no card).

## 3. Advisory (`content/arms/advisory.json`, new page `pages/advisory.astro`)

The old page (an audit-practice page) is replaced. Old texts, for the record: kicker "Independent bias audits"; intro
"Independent, methodology-driven AI bias audits, risk assessments and remediation consulting for private companies,
public institutions and multilateral organisations — spanning every major legal framework … Advisory draws only on what
the Registry, Research and the Intelligence Hub publish."; six capabilities (bias and fairness audits; regulatory
conformity assessments; pre- and post-deployment monitoring; counterfactual fairness testing; expert-witness reports and
DPIA support; board education and vendor due-diligence) with "signed report" details; who for (Frontier AI labs; banks,
insurers and healthcare providers; public institutions and regulators; HR, legal, compliance and DEI leaders); a five-step
audit protocol (Scope, Data audit, Measure, Remediate, Report "a signed audit report … mapped to the EU AI Act, ISO/IEC
42001 and NIST AI RMF"); workstreams; figures "6 core audit capabilities · 5-step audit protocol · 7+ frameworks".

New texts (all DRAFT):

- **Title (meta)**: aipolicy Advisory — Independent AI governance analysis and reports
- **Description (meta)**: Consulting from aipolicy in the areas the platform covers: AI governance and regulatory analysis by jurisdiction, policy briefings, research reports from the aipolicy databases, and reviews in development. Independent, with a public firewall.
- **Kicker**: Advisory · **Title**: Independent advice, built on what aipolicy already covers.
- **Lede**: aipolicy Advisory offers analysis, reports and briefings on request, in the fields the platform works on every day: AI law and regulation by jurisdiction, public-sector algorithms, AI bias and accountability. Every piece of work rests on sourced records and documented public sources, and states its method.
- **Button**: Send an enquiry → `/contact/?topic=advisory` (preselects "Advisory (analysis, reports, briefings)")
- **Status line**: Advisory is being set up. Enquiries are welcome now: each one is checked for conflicts of interest before any work is agreed. Review and audit methods are in development, and aipolicy does not certify systems.
- **What Advisory offers** — note: Each service draws on the aipolicy databases and on public sources. Services marked "in development" are not yet offered.
  - *On request* · **AI governance and regulatory analysis** — Which AI laws, regulations, standards and enforcement decisions apply in the jurisdictions you work in, and what they require, mapped from sourced records. *Draws on* Global AI Law & Standards Database · AI Enforcement & Litigation Tracker
  - *On request* · **Policy and compliance briefings** — Written briefings on one law, standard or policy question, for a board, a team or a public body, with a source for every statement. *Draws on* Intelligence Hub databases · Standards Implementation Tracker
  - *On request* · **Research reports from the databases** — Bespoke reports drawn from the published records of the aipolicy databases: comparisons across jurisdictions, trends over time and sector overviews. *Draws on* The ten aipolicy databases
  - *On request* · **Training and briefing sessions** — Sessions for teams, boards and public bodies on AI regulation, algorithmic bias and accountability, built on documented cases. *Draws on* AI Incident Map · AI Accountability & Remedy Database
  - *In development* · **Public-sector algorithm and impact-assessment review** — A review of how a public body declares its algorithms and documents its impact assessments, set against published registers and assessment frameworks. *Draws on* Global Algorithm Register · AI Impact Assessment Registry
  - *In development* · **AI bias and accountability review** — A structured review of an AI system's documentation, decision process and routes to remedy, set against documented cases and accountability mechanisms. It ends with a report, never a certificate. *Draws on* AI Incident Map · AI System Evaluation & Audit Database · AI Accountability & Remedy Database
- **Who it is for**: Public bodies and regulators · Organisations that deploy AI systems · Law firms, compliance and policy teams · Civil society organisations and researchers *(no client is named)*
- **How an enquiry works**: 01 Enquiry — You describe the question, the jurisdictions concerned and what you need. · 02 Independence check — Before anything is agreed, the request is checked against the firewall register for conflicts of interest. · 03 Scope — The question, the sources, the deliverable and the timeline are agreed in writing. · 04 Work — The work uses published records and documented public sources, with the method stated. · 05 Report — You receive a report with its sources. No client can approve, delay or suppress a finding. *(matches the admin lifecycle: enquiry → screening → conflict check → scoping → … → report)*
- **Independence and the firewall** — Advisory is paid work, so it is separated from aipolicy's public work by structure, as the Methodology page sets out: *The firewall*, *Recusal*, *No client veto* (the Methodology page's approved sentences, word for word) and *No certification*: aipolicy does not certify systems. Advisory does not certify the developers whose systems Research examines. Link: Methodology & independence →
- **Closing**: Start with a question. — Write to us through the contact form and choose "Advisory". Each engagement is scoped and quoted individually after the independence check; no fees are published.

Menu and footer: the labels stay "Advisory" (they live in `navigation.json`, owned by the Research & Analysis engineer —
see *Hand-offs* for the footer blurb).

Contact page (`components/ContactPage.jsx`, hardcoded): intro "Bias audits, research collaborations, …" → "Advisory
enquiries, research collaborations, …"; option "Bias audit (Advisory)" → "Advisory (analysis, reports, briefings)" (still
contains "Advisory", so the admin's Advisory routing is unchanged).

## 4. About (`content/about.json`, `pages/about.astro`)

| Key | Old | New |
|---|---|---|
| hero.eyebrow | Who we are | About aipolicy |
| hero.title | We follow AI bias from the first report to the final rule. | Independent, evidence-based work on how AI is governed. |
| hero.intro | aipolicy is a global platform for AI governance, alignment and research, based in Bern, Switzerland, working for one thing: fair AI, for all. | aipolicy, based in Bern, Switzerland, follows how AI is governed and how it affects people, from the first documented case to the final rule. The platform is in development, organised in four arms. |
| figures (were hardcoded) | 4 arms, one purpose · CH Swiss office, Bern · 110+ jurisdictions in scope | unchanged (now in JSON) |
| arms (was angles) | Hear it. / Test it. / Track it. / Prevent it. — Bias Registry, Research, Intelligence Hub, Advisory | **Record it.** Open, sourced databases on AI bias, AI law and public-sector AI, updated monthly. → Databases · **Watch it.** Six observatories, in build, that monitor frontier AI, safety, risk, geopolitics, socioeconomic impact and research. → Observatories · **Understand it.** Comparisons, trends and studies drawn from the records, built for peer review. → Research & Analysis · **Explain it.** Daily AI policy news, aipolicy monthly, reports and briefs. → News & Publications |
| advisory (new) | — | Advisory is separate from the four arms and works behind a public firewall: it offers analysis, reports and briefings on request. About Advisory → |
| principles[1] | Methodological rigour — Every audit is built to follow a documented, reproducible methodology — designed to be defensible to regulators, courts and peer review. | **Evidence first** — Every record shows its sources, and a record is published only after a person has approved it. |
| principles[5] | Open methodology — Audit protocols, taxonomies and tooling are to be published openly, so that they can be scrutinised, replicated and improved. | Open methodology — Each database publishes its method, and aipolicy's own work in the databases is licensed CC BY 4.0, so that it can be scrutinised, replicated and improved. |
| served ("Who we serve", 4 cards) | People affected by AI bias · Frontier AI labs & enterprise · Regulators, courts & institutions · European universities & academics | **removed** (H6) |
| meta description | …is a global platform for AI governance, alignment and research. We follow AI bias from the first report to the final rule. | aipolicy, based in Bern, Switzerland, is an independent, evidence-based platform for AI governance and policy, organised in four arms: Databases, Observatories, Research & Analysis, and News & Publications. |

## 5. Hero phone buttons (`content/app-promo.json`, `HeroPhone.astro`)

| Key | Old | New |
|---|---|---|
| newsletter | Subscribe to aipolicy Monthly | **Subscribe to aipolicy** ("ai" in red; owner, 1 Dec 2026: the word "monthly" dropped from this button; it still leads to the one aipolicy monthly sign-up) |
| download | Download aipolicy app | unchanged words; "ai" now red (it was ink: the buttons sit in a slot where the site's brand styling did not reach) |
| newsletterAria (new, screen readers; contains the visible label) | — | Subscribe to aipolicy monthly, the free newsletter |
| newsletterPath | `#newsletter` | `/newsletter/#subscribe` (on the home page the button still jumps to the footer form; without it, the same form on /newsletter/) |
| body (get-app band) | Everything on aipolicy.ai — the three-minute report, the registry, research and the Intelligence Hub — as a simple app … | Everything on aipolicy.ai — the three-minute report, the databases, research and analysis, and AI policy news — as a simple app you download and install from this page (in development). |

Buttons made more compact (owner, 1 Dec 2026): 46 px tall (≥ 44 px touch target), 30 px icon circles, 14 px type;
"ai" is the logo red on the white button and the lighter brand red (#E8785A) on the ink button for contrast; on hover both
turn red and the name takes the button's text colour.

## 6. One aipolicy monthly sign-up (`content/monthly.json` new, `lib/monthly.js` new)

Every sign-up — footer (all pages), News & Publications, AI Policy News (home and briefing), the newsletter archive, the
app's AI News tab, the hero "Subscribe" button, the app More link — uses the same texts and posts to the same endpoint
(`POST /v1/subscriptions`, double opt-in). There was no separate or legacy newsletter path left to remove (the two forms
already used the same endpoint; they now share one module, so the wording cannot drift). Sources recorded for the
admin's "Where people signed up": `footer:<page>`, `monthly:<page>`, `monthly-c:<page>` (cut to 60 characters — longer
page addresses used to be refused by the API's 60-character limit).

| Key | Old (footer / news block) | New (one text) |
|---|---|---|
| title | Newsletter / aipolicy Monthly | aipolicy monthly |
| intro | aipolicy Monthly: a monthly briefing on what aipolicy published and the month's AI policy news. / A monthly briefing on what aipolicy published in its databases and the month's AI policy news. Confirm by e-mail; unsubscribe with one click. | A free monthly briefing on what aipolicy published in its databases and the month's AI policy news. Confirm by e-mail; unsubscribe with one click. |
| label | Email address / Your e-mail address | Your e-mail address |
| placeholder | Email / you@example.org | you@example.org |
| button | Subscribe | Subscribe |
| thanks | Thanks — check your inbox to confirm. We never share your address. / Thank you. Check your inbox to confirm your subscription. | Thank you. Check your inbox to confirm your subscription to aipolicy monthly. We never share your address. |
| offline | (footer showed "Thanks" without sending anything) | The sign-up is not connected yet on this version of the site. |
| news/ui.json newsletterTitle | aipolicy Monthly | aipolicy monthly (only the AI Policy News rail's label for screen readers) |

## 7. Databases (`content/arms/databases.json` → `cards`; `DatabasesArm.jsx`; `styles/databases.css`)

Every figure is live (`GET /v1/datasets` and each database's public summary); no number is typed in.

- **Intro**: Each database is a separate, sourced collection. Each card shows what the database holds, how much of it is published today and the date of its data. The figures are read live from the aipolicy API.
- **At a glance**: tiles "{n} published entries across {n} databases" (note: Each database counts its own unit: cases, records, systems, assessments and so on.) · "{n} countries and jurisdictions with at least one published entry in the mapped databases" (of {n} on the aipolicy jurisdiction list) · "{date} latest date of the data" (next monthly update {date}); map "Where the databases have published entries" with legend "Databases with entries: none yet · 1 · 2 · 3 · 4+" and the note "Each country is shaded by how many databases hold at least one published entry about it. Entries about the European Union or international bodies count in the totals, not on the map. The Bias Registry and the AI Governance Implementation Database are not mapped here: the first publishes no places, the second has no country breakdown on this page yet."; "Countries and jurisdictions covered, by number of databases ({n})"; bars "Published entries by database" — "Live counts. Bars share one scale, so the largest database sets the length."; "Show these figures as a table" (Database · Group · Published entries · Places · Date of the data); "not published yet".
- **Groups**: AI Bias — Four databases on what happens to people: documented cases of harm, evaluations and audits of AI systems, routes to remedy, and people's own reports of AI bias. · Intelligence Hub — Six databases on the rules and how they are applied: AI law and standards, enforcement, public-sector algorithms, impact assessments, and how standards and governance are implemented.
- **Card one-liners**: Incident Map — Documented cases in which an automated or AI system harmed people, or is alleged in legal proceedings to have done so, each with its public sources. · Evaluations — Published evaluations and audits of AI systems and models, with the version and date tested and the evaluator's independence. · Accountability — Rights to explanation and human review, complaint routes, appeals and other remedies for AI decisions, each with its legal basis. · Bias Registry — Confidential reports from people who experienced unfair treatment by an AI system. Only aggregate statistics are ever published. · Law & Standards — AI laws, regulations, strategies and institutions around the world, each record with its sources. · Enforcement — Regulatory enforcement and court cases concerning AI systems, with official sources and procedural status. · Algorithm Register — Algorithmic and AI systems that public bodies themselves have declared in official registers and inventories. · Impact Assessments — Impact assessments of AI and algorithmic systems, with their framework, completion and availability. · Standards Implementation — Evidence of how AI-related standards are referenced in law, adopted and used, version by version. · Governance Implementation — Indicators on AI governance approved by a researcher and observed per jurisdiction, each with its source. Not a ranking.
- **Count labels**: documented cases · evaluations · mechanisms · reports in the public statistics · records · actions and cases · declared systems · assessments · pieces of evidence · confirmed observations; places: countries / jurisdictions.
- **Card labels**: Database {n} · In development · Entries by year (peak {year}: {n}) · "{n} of {total} jurisdictions on the aipolicy list" · Coverage · Updates: Monthly (H2) · Date of the data (next update {date}; not dated yet) · Open licence: CC BY 4.0 (aggregate statistics only) · "Not published yet: statistics appear once {k} reports may be published." · Browse records / View the statistics (Bias Registry) · Method · Loading the live figures… · The live figures could not be loaded. Each database's own page shows them. · The live figures appear when the site is connected to the aipolicy API. · Live figures from the aipolicy API, read {date}.

The cards replace the earlier panels on `/databases/` (those panels stay on `/registry/` and `/intelligence-hub/`). The
app's Databases tab shows the same summary and cards.

## 8. Old four-arm structure removed

| Where | Old | New |
|---|---|---|
| Home "How aipolicy Works" (`home.json` page.arms, workCycle) | Five arms, one purpose…; Analysis and Research as two arms | Four arms, one purpose: fair AI for all. Flow: The Databases hold sourced records on AI bias, AI law and public-sector AI. The Observatories, in build, follow six fields of AI as they develop. Research & Analysis compares and charts what the records show, and runs studies built for peer review. News & Publications brings daily news, aipolicy monthly, and reports and briefs. Arm 3: **Research & Analysis** — Comparisons, trends and country profiles counted from published records; Ask aipolicy (in build, for paying subscribers) and studies built for peer review. (role: Analysis and studies). Arm 4 role: News, monthly, reports. Link under the arms: "See the full service portfolio →" `/services/` → **"Advisory: independent analysis on request →"** `/advisory/` |
| Home "Alignment" (`home.json` page.alignment) | 01 Bias Registry · 02 Research · 03 Intelligence Hub · 04 Advisory ("Built to test deployed systems as configured…") | intro ends "Each of the four arms is built to cover one part of it." 01 **Databases** — Record what happens after deployment: documented cases, reports of AI bias and the rules that apply, each with its source. 02 **Observatories** — Built to follow what developers and governments commit to on frontier AI and safety, and how those commitments change (in build). 03 **Research & Analysis** — Compares what the records show and plans studies on whether assurance methods hold outside the settings they were tested in, built for peer review. 04 **News & Publications** — Reports what changes each day and each month, in plain language, with the sources. |
| Home unused lists | `home.json` top-level `arms` (old four arms) and `page.arms.servicesFlow` | removed |
| Services `/services/` (`services.json`, `services.astro`) | "Services" · Four arms (Bias Registry, Research, Intelligence Hub, Advisory "Applies all three"); "Still unsure? Start with a short scoping call — pro-bono for civil society and individuals, capacity permitting." | eyebrow **aipolicy**; Four arms. One purpose: fair AI for all.; flow as Home; firewall: "Advisory, the paid service, sits outside the four arms behind a firewall: registry findings never reach advisory clients ahead of publication, and we decline engagements from organisations under open investigation."; cards Databases ("Records what happens." + the approved Bias Registry sentence), Observatories ("Watches how AI develops."), Research & Analysis ("Explains what the records show."), News & Publications ("Reports what changes."); band "Advisory — Independent analysis, reports and briefings on request, in the fields the four arms cover. Review methods are in development; aipolicy does not certify systems. About Advisory →" (the unsupported pro-bono offer is removed) |
| Alignment page (`alignment.json` arms, `alignment.astro`) | "Four arms, one question"; Registry / Research / Intelligence Hub (**SUBSCRIPTION**) / Advisory ("Advisory tests the deployed system as configured…") | "One question, four parts"; "Each part of aipolicy already holds one piece…"; "The Databases supply the ground truth. The Observatories turn commitments into dated, citable records. Research & Analysis tests whether findings generalise. Advisory, a separate paid service, puts the burden where the deployment happens."; cards Databases, Observatories (IN BUILD; "…The AI Safety & Alignment Observatory is being built for this."), Research & Analysis, Advisory · SERVICE ("…a separate paid service outside the four arms, is being built to review the deployed system as configured…"; point 1 "Alignment questions added to review scope once review methods leave development…"); hero CTA "How each part carries it"; "…how each part of aipolicy is being built to work on it." |
| AI Bias page "Explore the other arms" (`arms/registry.json` otherArms) | Research · Intelligence Hub · Advisory | Observatories · Research & Analysis · News & Publications |

## 9. Copy accuracy audit (site build and app build)

Method: every page of both builds was extracted to text and searched for counts, dates, places, legal statuses,
partnerships, "peer-reviewed", "live", team, office, store apps, procurement and weekly-newsletter mentions; each hit was
checked against the API (local copy of the production data, 1 Dec 2026) or the repo's docs. Database records were not
touched (separate recheck).

| Page | Claim | Problem | Fix |
|---|---|---|---|
| Home hero | "110+ jurisdictions with published records" | Records exist for 104 jurisdictions (`/v1/intel/stats`); 110+ is scope (rule 2) | "110+ jurisdictions in scope" |
| Home hero | "5 arms, one purpose" | Four arms now | "4" |
| Home hero | "…advanced AI capabilities…" | AI is switched off; Ask aipolicy in build | "sourced databases, monitoring and human expertise" |
| Home arms / Alignment / Services / About / AI Bias page | Old arm structure (Bias Registry, Research, Intelligence Hub, Advisory; or five arms) | Outdated | Four arms (§8) |
| Alignment | Intelligence Hub card labelled "SUBSCRIPTION" | Rule 4: alerts in build, not sold | Observatories "IN BUILD" |
| Alignment, Home | "Advisory tests the deployed system…", "Built to test deployed systems" | Rule 1: present-tense operating service | "is being built to review…" |
| Advisory | Audits, conformity assessments, signed audit reports, expert-witness reports, "6 core audit capabilities", "5-step audit protocol" | Rule 1 (not operating), firewall not stated on the page | Rewritten (§3), firewall stated |
| Methodology | "We sell audits." / "Our audits are opinions on evidence…" | Rule 1 | "We are building a paid advisory service." / "Advisory reviews, once they leave development, will be opinions…" ; "A project that audits other people's processes" → "examines" |
| Services | "pro-bono for civil society and individuals, capacity permitting" | No such programme documented | Removed |
| Contact | "Bias audits, …" | Rule 1 | "Advisory enquiries, …" |
| About | "Every audit is built to follow…" ; "Audit protocols … are to be published" | Rule 1 / outdated | Principles 02 and 06 rewritten (§4) |
| AI Bias page | Step 04 "can be confidentially connected to legal-aid organisations…" ; trend reports "our analysts review…" | Present tense for planned features (rule 1) | "(planned)", "are planned to…" |
| Databases | Panels, no single place with counts/dates/licence | Clarity; counts must be live | Live cards and summary (§7) |
| Footer | Sign-up showed "Thanks — check your inbox" when nothing was sent (site without API) | Inaccurate confirmation | Shows "not connected" instead |
| Get the app band | "the registry, research and the Intelligence Hub" | Old structure | §5 body |
| Hero phone | "128,940 scanned / 3 flagged" glass cards | Illustrative | Already labelled "preview" and "Illustrative preview — not live production data." — kept |
| All pages | "peer-reviewed", "countries tracked", store apps, procurement, "weekly" newsletter | Checked: "peer review" only as intent; no "countries tracked"; no store links (get-app says no stores); procurement only as a topic or in methodology caveats; "aipolicy Weekly" only for the archived editions | No change |
| Imprint / About / schema | Office in Bern, founder | Consistent across imprint, about, footer and schema.org | No change |

Counts: pages audited — site build 1,295 pages (most are record pages generated from the databases, not copy), app
build likewise; copy pages reviewed by hand: Home, About, Advisory, Services, Databases, Alignment, Methodology, Contact,
Get the app, AI Bias, Publications, Newsletter, Pricing, Press, Imprint, Privacy. Changed: 9 pages (Home, About, Advisory,
Services, Databases, Alignment, Methodology, Contact, AI Bias) plus the footer and the newsletter blocks on every page.

## 10. Admin

See `docs/ADMIN-CONTENT-MAP.md` (new). The admin Configuration page's "Where every other setting lives" list now names
the website wording files and the database listing (`api/src/modules/config/registry.ts` ELSEWHERE, two rows).

## Hand-offs (files owned by other engineers — not changed here)

- **Research & Analysis engineer** (`navigation.json`, research/analysis pages, AppTabBar, app More):
  - Main menu and footer: "Analysis" and "Research" → one item **"Research & Analysis"** (`/research/`).
  - Footer "Initiative" column: remove "Services" or relabel it "aipolicy at a glance"; keep "Advisory". Footer blurb
    (`footer.blurb`): "aipolicy is a global platform for AI governance, alignment and research, based in Bern, Switzerland.
    Audits and a global incident registry are in development." → proposed "aipolicy is an independent platform for AI
    governance, policy and research, based in Bern, Switzerland. Advisory reviews and the Bias Registry are in development."
  - `footer.newsletter` (title "Newsletter", intro, label, placeholder, button, thanks) is no longer read (the footer reads
    `content/monthly.json`); it can be deleted.
  - App More: group title "The five arms" (`arms/five-arms.json` app.moreGroupTitle) → "The four arms"; its list
    (Databases, Observatories, Analysis, Research, News & Publications) → the four arms.
  - Research page (`arms/research.json` otherArms "Explore the other arms": Bias Registry, Intelligence Hub, Advisory) →
    Databases, Observatories, News & Publications.
  - `arms/five-arms.json` `arms` (five entries) and `api/test/datasets.test.ts` (expects the five ids) → four arms.
- **API owner**: H2 (update_frequency metadata); H1 e-mail subject; `api/src/admin/advisory.ts` comment "The Advisory
  method on the website (advisory.json "steps")" — the website no longer lists the audit work steps; the admin's internal
  work steps (Scope, Data audit, Measure, Remediate) are unaffected.

## 11. Home: how aipolicy is built; alignment moves to About (1 Dec 2026, second request)

Owner, 1 Dec 2026: *"make sure that all this data and information is organized properly, so the user is not confused on
what is being done or proposed or presented. … in the home page, under 4 arms, … a brief architecture of aipolicy, so
people can see visually how the platform is built and what it includes. … I would delete then The Problem section and
Alignment. Maybe I would talk a little bit about the alignment in the About section (one paragraph on how the platform
tackles this issue)."* Everything below is **DRAFT**, in content JSON marked DRAFT; one DRAFT Changelog entry
(`changelog.json`, v1.16.0, "Home: how aipolicy is built; alignment moves to About").

### 11.1 Decisions for the owner

| # | Question | Proposal |
|---|---|---|
| H8 | One status scale | **Live** = open to use now · **In build** = being built, parts may show as a preview · **Planned** = decided, not started; with the standing note "aipolicy is in development before launch: what is live today can still change, and every change is dated." Each status is a word plus a shape (filled dot, half dot, ring), never colour alone. Approve the three words and their definitions? |
| H9 | Databases "Live" vs "In development" | The architecture marks the Databases arm **Live** (its records are open and source-checked today), while each card on /databases/ still says "In development" (the API's `status: in_development`). Pick one word for both: keep "Live" on Home and change the cards, or say "In build" on Home? |
| H10 | Advisory "on request" = Live | The architecture shows Advisory's analysis, reports and briefings on request as **Live** and reviews of deployed systems as **In build** (same as the Advisory page). Depends on H5 (whether the four services can be offered today). |
| H11 | "How aipolicy works" row removed from the website home | It repeated the four arms of the hero; the architecture now shows them with their contents and status. The same row stays in the app home (`AppHome.jsx`) and its flow sentence on Services. Agree? |
| H12 | Sector "Report an incident in this sector" | Unchanged, but the Bias Registry is "in development" (CLAUDE.md rule 1) and H4 is open. Add "(in build)" to this button until reporting opens? |

### 11.2 Removed (`HomePage.jsx`, `content/home.json`)

| What | Where it went |
|---|---|
| Home "The Problem" (eyebrow, title "AI is making life-altering decisions — biased, unseen, unchallenged.", intro, note, the case diagram and the AI Incident Map link) | Removed from the website home. `page.problem.title` deleted; `page.problem`'s other keys and `cases` stay, because the app's AI Bias tab (`AppBias.jsx`) shows them. |
| Home "Alignment" (eyebrow, "Where alignment meets real decisions.", intro, four arm cards, "Read the alignment programme") | Removed; `page.alignment` deleted. One paragraph on About (11.4). |
| Home "How aipolicy works" (four arms row, "Advisory: independent analysis on request →") | Removed from the website home (H11); `page.arms` and `workCycle` kept for the app home and Services. Advisory is now in the architecture. |
| The Alignment page `/alignment/` (`pages/alignment.astro`, `content/alignment.json`) | Retired; **301 → `/about/#alignment`** (`site/scripts/seo-redirects.mjs`). Footer link "Alignment programme" (`navigation.json`) and the app's More link (`app.json`) removed. The page and its wording are kept, not built, in `docs/retired/`. |

### 11.3 New: "How aipolicy is built" (`content/architecture.json`, `components/home/Architecture.jsx`)

Directly under the hero. Every figure is read live from the API (`/v1/datasets`, `/v1/observatories`,
`/v1/analysis/meta`, `/v1/news/meta`); without the API the blocks read complete with no figure.

| Key | New (DRAFT) |
|---|---|
| eyebrow | How aipolicy is built |
| title | From public sources to what you can use, in five layers. |
| intro | Everything on aipolicy starts from public sources, is checked by a person and kept in one shared record system. The four arms build on that record; Advisory sits outside it, behind a firewall. |
| status | Live · In build · Planned |
| legend | Status: Live — open to use now · In build — being built; parts may show as a preview · Planned — decided, not started. Note: "aipolicy is in development before launch: what is live today can still change, and every change is dated." |
| 01 Sources | "Public and free sources only." Official gazettes and legislatures · Regulators and courts · Public registers · AI developers' own publications · Research repositories |
| 02 Collection & checking | "Nothing is published until a person has checked it against its source." Monthly collection from the listed sources (Live) · Every record checked by a person before publication (Live) · An evidence class on every record (Live) · Corrections made in public, with dates (Live → /corrections/) |
| 03 Shared record system · the Knowledge Engine | "One record, kept in one place; every other part links to it." Search across all published records (Live → /search/) · One record layer for every database and observatory (In build) · Links between records: laws, regulators, cases, systems (In build) |
| 04 Four arms | "Four products, each built on the same records." |
| — Databases (Live) | "Open, sourced records, updated monthly." Live: "{n} databases · {entries} published entries" (fallback "Ten databases in two groups"); groups AI Bias · {n} databases (→ /registry/), Intelligence Hub · {n} databases (→ /intelligence-hub/) |
| — Observatories (In build) | "Six monitoring products on how AI develops: frontier AI, safety, risk, geopolitics, socioeconomic impact and research." Live: "{n} observatories · {running} with trackers running" (+ "· {n} published items" once any are published; fallback "Six observatories") |
| — Research & Analysis (Live) | "What the records show, counted by written rules, and studies built for peer review." Compare jurisdictions, Timeline, Trends, Signals (Live; each hidden if switched off in the admin) · Research Lab studies (In build) · Monthly research reports (Planned) |
| — News & Publications (In build) | "What changes, in plain language, with the sources." Daily AI policy news (In build) · aipolicy monthly (sign-up open) (In build); "{n} news articles published" once there are any |
| 05 What you can use | "Ways in, for everyone from the public to researchers and officials." Search (Live) · Data downloads and the open API (Live → /api-docs/) · A citation for every database, with the date of the data (Live) · Ask aipolicy, for paying subscribers (In build → /ask/) · Real-time alerts (In build) |
| Advisory (beside layers 04–05) | Kicker "Separate service". "Paid analysis, reports and briefings on request, in the fields the four arms cover. Outside the four arms." Analysis, reports and briefings on request (Live, H10) · Reviews of deployed AI systems (In build). "Firewall. Findings never reach Advisory clients before they are published, and Advisory does not certify developers whose systems aipolicy examines." |
| footnote | "Figures read live from the aipolicy API on {date}." / without the API: "Figures appear here when the page can reach the aipolicy API." |

### 11.4 About: one paragraph on alignment (`content/about.json` → `alignment`, `pages/about.astro` `#alignment`)

Placed after the four arms and Advisory, before the Principles. Built only from the retired Home/Alignment wording.

| Key | New (DRAFT) |
|---|---|
| kicker | Alignment |
| title | How aipolicy approaches alignment |
| text | Alignment asks whether an AI system does what it was meant to do. aipolicy works on the practical side of that question: the gap between what a system was designed or approved to do and what it then does to real people. The Databases record what happens after deployment, each case and rule with its source. The Observatories, in build, are designed to follow what developers and governments commit to on frontier AI and safety, and how those commitments change. Research & Analysis compares what the records show and plans studies, built for peer review, on whether assurance methods hold outside the settings they were tested in. aipolicy does not forecast superintelligence, and it has no alignment findings of its own yet. |

### 11.5 Home clarity pass (read top to bottom as a first-time visitor)

| Key | Old | New |
|---|---|---|
| page.hero.arms (each) | Status only in the Observatories text | A status chip after each arm name, from `architecture.json` (one source): Databases **Live**, Observatories **In build**, Research & Analysis **Live**, News & Publications **In build** |
| page.hero.arms[1].text | Six monitors following how AI develops, in build | Six monitors following how AI develops (the chip says "In build") |
| page.sectors.intro (new) | — | Twelve sectors where an AI decision can change a person's life. Open one for a short brief on how bias can arise there. |

Order of the home page now: hero (name, tagline, platform sentence, four arms with status, two buttons, the illustrative
phone, labelled as such) → How aipolicy is built → Priority sectors. No section repeats another.

## 12. Architecture diagram, About "How aipolicy is built", owner decisions (1 Dec 2026, third request)

Owner, 1 Dec 2026: *"for architectural visuals in the home page, it has to be truly impressive, easy to follow, etc.
then with the option to expand the architecture and see fully what is going on in this platform."* Then: *"maybe the how
aipolicy is built should be in about. that would be better. then architecture detailed visual could be in the spot where
the problem was. for example in the home page mini version of architecture visual, and below in the page the expanded
version. it really needs to appear as architecture not some lame duck design with crazy lines of text."*

Everything below is **DRAFT** (content JSON marked DRAFT), with one DRAFT Changelog entry (`changelog.json` v1.16.1) for
items 4 and 10; the v1.16.0 DRAFT entry's first bullet now describes the diagram.

### 12.1 What changed on the pages

| Where | Old | New |
|---|---|---|
| Home hero, right column | Phone mock-up with the illustrative "bias scan" (`HeroPhone.astro`) | Mini architecture diagram (`components/home/ArchDiagram.jsx`, `variant="mini"`): Sources → Monthly cycle (Collect → Check → Review gate, "AI off") → Knowledge Engine → four arms (status, live count) → What you can use; Advisory outside the firewall. Link **"See how aipolicy is built ↓"** scrolls to the expanded diagram. The two buttons "Subscribe to aipolicy" and "Download aipolicy app" are unchanged, now in `HeroCtas.astro` under the diagram. |
| Home, directly under the hero | Text-card section "How aipolicy is built" (`Architecture.jsx`, removed) | Expanded diagram (`variant="full"`, `#architecture`): eyebrow "Architecture", title "How aipolicy is built", lede, status legend, "Pause the animation", "Show as a list", the diagram, hint, **"Read how it works in detail →"** (`/about/#how-aipolicy-is-built`), live-figures note. |
| /get-app/ | Phone without a visible label (the disclaimer only inside the scanner, hidden in the compact view) | Same phone, with the visible label "Illustrative preview — not live production data." under it (existing wording `home.json` page.engine.disclaimer). |
| About | — | New section **"How aipolicy is built, layer by layer"** (`#how-aipolicy-is-built`, `components/about/HowBuilt.astro`, wording `architecture.json` → `about`), placed after Alignment, before Principles. |
| Footer, Initiative | — | New link "How aipolicy is built" → `/about/#how-aipolicy-is-built` (after About). |

No separate `/how-aipolicy-works/` page was created (owner's revised plan).

### 12.2 New wording (DRAFT) — `architecture.json`

- `diagram`: eyebrow "Architecture"; title "How aipolicy is built"; lede "From public sources to what you can use: one monthly cycle, one shared record system, four arms. Advisory sits outside, behind a firewall."; column heads "Sources · Monthly cycle · Knowledge Engine · Four arms · What you can use"; node labels (Gazettes & legislatures, Regulators & courts, Public registers, AI developers, Research; Collect "from every listed source", Check "against the source", Evidence class "on every record", Review gate "before publication"; Knowledge Engine "Shared record system" with Records (In build), Links (In build), Search index (Live); Corrections (Live); Search, Downloads & API, Citations (Live), Alerts, Ask aipolicy "for subscribers" (In build); Advisory "Separate paid service", On request (Live), Reviews of deployed AI (In build)); "aipolicy platform", "every month", "AI off", "Firewall", "published only", "corrections from readers"; one-line tooltip per node (`nodes.*.tip`, `armTips`); live counts "{n} databases · {entries} entries", "{n} observatories · {trackers} trackers", "{n} data tools", "{n} articles published" (fallbacks "10 databases", "6 observatories", "4 data tools", "Daily news · aipolicy monthly"); "Hover over a part of the diagram, or move to it with the Tab key, to see what it does." / "Tap a part of the diagram to see what it does."; "Show as a list" / "Hide the list"; "Pause the animation" / "Play the animation"; "Read how it works in detail".
- `about`: title "How aipolicy is built, layer by layer"; intro; ten numbered parts — 01 Sources (five kinds with examples: EU Official Journal, US Federal Register, parliaments; CNIL, Garante, UK ICO, competition and consumer authorities, court judgments; algorithm registers e.g. NL, UK; model releases, system and model cards, safety frameworks and commitments; papers, working papers, reports, research institutes) · 02 The monthly cycle (Start, Collect, Process [AI step · switched off], Check [AI], Review gate, Record system and search, Analysis, aipolicy monthly [AI, never sent automatically], Report, Close; note "AI is used only inside this cycle, in the stages marked AI, and it is switched off today…") · 03 Checking and the review gate (lede = the single sentence; Against the source, Evidence class, Review gate, Versions) · 04 Evidence classes (the six public classes with one line each) · 05 Corrections · 06 The shared record system · 07 The four arms and their products (the ten databases with their status, the six observatories from `observatories.json`, the four R&A tools Live / Research Lab In build / Monthly research reports Planned, Daily news and aipolicy monthly In build / Reports and briefs Planned) · 08 What you can use · 09 Advisory and the firewall · 10 AI and cost controls ("AI is off until it is switched on", "A monthly cap", "Ask aipolicy has its own limit"; no amounts are published). Then **"If you are new, start here"** for Members of the public, Journalists, Researchers, Officials and public bodies, Companies, Civil society — links only to pages that exist; "Report AI bias" and "Research Lab" carry "In build".
- `intro` (layer list): "…is checked by a person and kept…" → "Every record is checked against its source before publication and kept…"; layer 02 text and item → the single sentence.
- `databaseStatus`: Live by default, Bias Registry In build.

### 12.3 Owner decisions applied (old → new)

| # | Decision | Where | Old | New |
|---|---|---|---|---|
| 1 | Status words approved | `architecture.json` status; `styles/status.css` (moved from `architecture.css`) | Live · In build · Planned (draft) | Approved; one chip everywhere (Home, diagram, About, /databases/) |
| 2 | Databases Live everywhere, Bias Registry In build | `/databases/` cards (`DatabasesArm.jsx`) | "In development" on every card (API status) | Status chip: **Live**; Bias Registry **In build** (`architecture.json` → `databaseStatus`). The now unused label `databases.json` cards.labels.inDevelopment stays for the app. |
| 3 | Advisory on request Live; reviews In build | diagram, list, About | (draft) | as decided |
| 4 | One sentence: "Every record is checked against its source before publication." | `five-arms.json` databases.lede (Databases page) | "…Living databases, updated monthly; a record is published only after a person has approved it." | "…Living databases, updated monthly. Every record is checked against its source before publication." |
| 4 | | `about.json` principles 02 | "Every record shows its sources, and a record is published only after a person has approved it." | "Every record shows its sources. Every record is checked against its source before publication." |
| 4 | | `architecture.json` intro, layer 02 | "…is checked by a person…", "Nothing is published until a person has checked it against its source.", "Every record checked by a person before publication" | the single sentence |
| 4 | | `services.json` Observatories highlight | "Reviewed by a person" | "Checked against the source" |
| 5 | "How aipolicy works" row removed | Home | — | confirmed (no change) |
| 6 | Sector button | `home.json` page.sectors.report.label | "Report an incident in this sector →" | "Report an incident in this sector (in build) →" |
| 7 | "aipolicy monthly" (lowercase m) | `weekly/ui.json` (archive, edition, preferences pages: 6), `privacy.json` (1), `system-messages.json` confirmation page (2), `search/ui.json` (4), `app.json` More menu (2), `pricing.json` (1), `navigation.json` footer.newsletter.intro (1, not read by the footer); API: `routes/subscriptions.ts` confirmation subject "Confirm your aipolicy Monthly subscription" → "Confirm your aipolicy monthly subscription" and its text; `experiments/invitations.ts` footer "You receive this because you subscribe to aipolicy monthly." | "aipolicy Monthly" | "aipolicy monthly" |
| 8 | Update frequency monthly | migration `api/migrations/345_monthly_update_frequency.sql` (additive UPDATE) | `ds_datasets.update_frequency` weekly for enforcement, impact-assessments, evaluations | monthly |
| 9 | Old hero figures stay removed | Home | — | confirmed (no change) |
| 10 | AI Bias page, Verified incidents | `arms/registry.json` workstreams[0].desc | "Reporting is open now; the public browsable dataset is being assembled as verified reports accumulate." | "Reporting is in build and opens at launch; the public browsable dataset will be assembled as verified reports accumulate." |
| 11 | About multilingual | `about.json` office.text; reach.text | "Swiss neutrality, legal certainty and multilingual reach (DE / FR / IT / EN) — …by design." · "… EU · UK · US & beyond · DE / FR / IT / EN" | "Swiss neutrality and legal certainty — …by design. The site is in English; German, French and Italian are planned." · "… EU · UK · US & beyond · English now; DE / FR / IT planned" |

### 12.4 Hand-offs (left for the engineers who own these files)

- **News & Publications** (being rebuilt): "aipolicy Monthly" → "aipolicy monthly" still in `arms/publications.json` (description, lede, monthly.title), `AppNews.jsx` (comment only), `pages/publications.astro` and newsletter page comments, `arms/five-arms.json` arms[3].text "Daily AI policy news, aipolicy Monthly, and reports and briefs." and role "News, Monthly, reports".
- **API / newsletter**: edition e-mail subjects and List-Id come from `publicationName()` in `api/src/weekly/editions.ts` and `render.ts` (`name: 'aipolicy Monthly'`), and `ds_datasets.name` for `weekly` is "aipolicy Monthly" (migration 245); several tests assert these (`newsletter-monthly`, `weekly`), so they were not changed here.
- **Database pages** (observatory shells): the breadcrumb tag "In development" on Enforcement, Accountability, Evaluations, Governance, Impact Assessments, Standards and the Hub pages still differs from decision 2 ("Live").
- **Decision 4 elsewhere** (database-specific method texts, not changed): `incident-map.json` "A case is published only after a person has reviewed it", `law-provisions.json` (Provision Matrix engineer), `arms/observatories.json` "checked by a person" (Observatories engineer), `arms/analysis.json` "records that a person has checked against their sources".
