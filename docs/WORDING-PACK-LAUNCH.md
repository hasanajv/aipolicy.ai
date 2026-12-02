# Wording pack — launch configuration (DRAFT for the owner's approval)

1 Dec 2026. Owner decision "Launch configuration" (docs/architecture/DECISIONS.md): the public launch happens together
with switching on AI, the Bias Registry intake, payments and e-mail sending, so the **launch build** shows Ask aipolicy,
AI-written news / briefings / summaries, the Bias Registry (Report AI bias, registry pages, status, deletion),
subscriptions and pricing, the aipolicy monthly sign-up, reader accounts (sign-in, Save, Follow), real-time alerts, the
Research Lab and Advisory reviews of deployed AI **as operating, in present tense**. This pack lists every text that was
rewritten for that, old → new. Nothing here is approved: every line is DRAFT until the owner approves it, and each
changed content file carries a `_launch_wording` note that says so.

How the two configurations work is in docs/ACTIVATION-CHECKLIST.md ("Feature profiles: launch and pre-launch").

## Rules followed

- **No status wording about these features:** no "in build", "in development", "planned", "coming soon", "will open",
  "opens at launch", "will appear", "not open yet". `site/scripts/check-public-build.mjs` passes in both profiles.
- **CLAUDE.md rules 1 and 4 hold in both profiles.** In the **pre-launch** profile every page and mention of these
  features is hidden, so nothing claims operation. In the **launch** profile the features are switched on the same day
  (docs/ACTIVATION-CHECKLIST.md, "Launch day"), so present tense is truthful. Ask aipolicy stays "for paying
  subscribers only" everywhere.
- **One wording per text unless it is seen in both profiles.** Most of these texts sit on pages that exist only in the
  launch profile, so they have one wording. Texts seen in both (what About, the architecture and two methodology
  sections say about AI) have two wordings: `{ "when": "aiWriting", "on": …, "off": … }` read with `pick()`, or two list
  items with `liveWhen` / `hideWhen`. No file is duplicated.
- **Operational messages instead of status labels.** Where a server prerequisite is missing at run time (no plan
  published, no payment account, the server cannot be reached, AI paused), the page shows a plain message about now
  ("… at the moment"), never "in build".
- **Truth limits kept:** nothing claims peer review (rule 3) or a seated advisory board; Advisory's firewall text is
  unchanged (rule 8); sample data stays labelled (rule 5: the Registry pulse and statistics keep "Sample — not live
  data" until 50 reports qualify); "jurisdictions in scope" unchanged (rule 2).
- **Registry wording follows the actual process** (docs/REGISTRY.md and the report instrument): no contact details are
  collected; the only channel back is the private message box opened with the reference ID; help means a reply that
  names an equality body, a data protection authority or a consumer organisation; a reviewer codes each report and its
  verification level; **single reports are never published**, only aggregate statistics once 50 reports qualify, with
  counts under 10 withheld. Claims the process does not support were removed (routing to "vetted legal-aid
  organisations", "independent verification", a "public, anonymised dataset" of incidents, "risk forecasting").

## Open points for the owner (decide before the launch build is published)

**Update, 1 Dec 2026 (truth-fix pass):** points 1, 2, 4, 5 and 7 now have a DRAFT replacement that is applied to the
build, listed old → new under "Truth fixes" at the end of this pack. The approved texts they replace are kept (in
the content file or in this pack) and return if the owner rejects the replacement. Points 3, 6 and 8 are unchanged.

1. **Methodology, sections 02–03** (`site/src/content/methodology.json` `stages`, `levels`; shown again once the intake
   operates; approved wording, **not changed here**). They describe a process that differs from the registry as built:
   "a second reviewer must agree before anything is published", "Published as an anonymised entry", "Every published
   entry carries the level of verification", four levels (Self-reported / Documented / Corroborated / Independently
   confirmed) and an escalation threshold. The system publishes aggregate statistics only, records five verification
   codes (not verified / plausible / corroborated / verified / not credible) and has no second-reviewer step. Either the
   process or the text must change; the `/registry/` page figure "4 published verification levels" depends on the same
   decision.
2. **"Real-time alerts"** (architecture: "What you can use"). What operates is an e-mail update, daily or weekly, sent
   when something new was published for what a reader follows. The description was rewritten to say that; the label
   "Real-time alerts" was kept. Confirm the name or change it to "E-mail alerts".
3. **Registry page, three hidden cards** ("Verified incidents", "Trend reports", "Support pathway"). They keep the tag
   "In development" and are therefore not drawn (the page draws only cards tagged Live). Their text was put in present
   tense and aligned with the process, but they stay hidden until the owner decides whether they are shown.
4. **Registry page, capability 06**: "… and can refer reporters to legal advice before they submit anything." Not a
   tense question, but there is no channel before submission other than the contact form. Left unchanged.
5. **`/auth/` intro**: "A reader account … lets you download the data files of the databases …" — data downloads need
   no account (owner, 1 Dec 2026). Not a tense question; left unchanged.
6. **Research Lab**: shown in the launch profile; with no launched study the pages say "No study is open at the
   moment." The per-study messages "This study is not open yet. It is planned to open on {date}." (and their five
   translations) describe one study's own schedule and were left unchanged.
7. **The app download page** (`/get-app/`: "The first version of the aipolicy app is being prepared…") is not one of the
   launch features and was left unchanged.
8. **Monthly research reports** are not part of the launch profile (the first report must exist). The two architecture
   items "Monthly research reports" were keyed to AI-written content and would have appeared as Live at launch with no
   report published; they are now keyed to `researchReports` (no wording changed).

## Old → new


### Ask aipolicy box (`/ask/`, arm pages)

`site/src/content/arms/five-arms.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `ask.chat.gateTitleInBuild` | Ask aipolicy is in build | Ask aipolicy is for subscribers | Shown only where Ask is on but no plan is on sale (a single override; neither profile). |
| `ask.chat.gateTextInBuild` | When it opens, Ask aipolicy will answer questions like this one for paying subscribers, with a source for every statement. Subscriptions are not open yet. Your question has not been sent anywhere. | Ask aipolicy answers questions like this one for paying subscribers, with a source for every statement. No plan is on sale at the moment. Your question has not been sent anywhere. | ″ |
| `ask.chat.gateFreeInBuild` | Free now: the guided research page searches the same published records, without AI. | Free: the guided research page searches the same published records, without AI. | ″ |
| `ask.noteInBuild` | Ask aipolicy is in build and subscriptions are not open yet. The guided research page is free and works from the same published records without AI. | Ask aipolicy is for paying subscribers; no plan is on sale at the moment. The guided research page is free and works from the same published records without AI. | ″ |

### Guided research page (`/research-assistant/`)

`site/src/content/research-assistant.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `pageTitle` | Ask aipolicy: research assistant (in build) — aipolicy | Ask aipolicy: research assistant — aipolicy |  |
| `badge` | In build | *(empty: not drawn)* | The badge is no longer drawn when empty. |
| `notice` | In build. This guided research page is free to use. It works from published records only, maps your words with written keyword rules (no AI), and never adds records or sources of its own. The Ask aipolicy chat is available only to paying subscribers. | This guided research page is free to use. It works from published records only, maps your words with written keyword rules (no AI), and never adds records or sources of its own. The Ask aipolicy chat is available only to paying subscribers. |  |
| `description` | Ask aipolicy (in build): find, compare and cite published records across the aipolicy databases. | Ask aipolicy: find, compare and cite published records across the aipolicy databases. |  |
| `ai.title` | Answer in words (in build, AI) | Answer in words (AI) |  |
| `ai.note` | In build. Answers only from the published records found for your question, and every statement cites a record. Check each statement against its source. | Written by AI only from the published records found for your question; every statement cites a record. Check each statement against its source. |  |

### Intelligence Hub: Ask page (`/intelligence-hub/ask/`)

`site/src/content/hub/ui.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `ask.pageTitle` | Ask aipolicy: research assistant (in build) — aipolicy Intelligence Hub | Ask aipolicy: research assistant — aipolicy Intelligence Hub |  |
| `ask.badge` | In build | *(empty: not drawn)* | The badge and the bold lead-in are no longer drawn when empty. |
| `ask.lede` | A research assistant, in build, designed to answer questions from the published records and the official documents behind them, with a citation for every factual statement. | A research assistant that answers questions from the published records and the official documents behind them, with a citation for every factual statement. |  |
| `ask.notice` | Ask aipolicy is in build and available only to paying subscribers. Check every answer against the sources it cites. | Ask aipolicy is available only to paying subscribers. Check every answer against the sources it cites. |  |
| `landing.inBuildTitle` | In build. | *(empty: not drawn)* | Not rendered by any page (kept as a key). |
| `landing.inBuild` | Real-time alerts and Ask aipolicy: research assistant are in build. Real-time alerts are not available as a service and are not part of any subscription. Ask aipolicy will be available only to paying subscribers. | Real-time alerts and Ask aipolicy: research assistant are available. Ask aipolicy is for paying subscribers only. | Not rendered by any page (kept as a key). |

### Pricing (`/pricing/`)

`site/src/content/pricing.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `metaDescription` | Plans and licences for aipolicy: individual plans, institutional licences, data licences and API access. Prices are shown here once they are published. | Plans and licences for aipolicy: individual plans, institutional licences, data licences and API access, with what each plan includes and what it costs. |  |
| `lede` | Paid plans for individual readers, licences for institutions and API access. What each plan includes and what it costs is shown here once it is published. | Paid plans for individual readers, licences for institutions and API access: what each plan includes and what it costs. |  |
| `notOpen` | Subscriptions are not open yet. Plans and prices have not been published. | No plan is on sale at the moment. Please come back later, or contact us about a licence. | Operational message: the server has no published plan. |
| `paymentsNotSetUp` | Payments are not set up yet. Plans cannot be bought online for now. | Online payment is not available at the moment. Please try again later, or contact us. | Operational message: the server has no payment account configured. |
| `notOnline` | Not available online yet | Not sold online: contact us |  |
| `ask.badge` | In build | *(empty: not drawn)* | The badge is no longer drawn when empty. |
| `ask.text` | Ask aipolicy is available to paying subscribers. It is in build. | Ask aipolicy, the research assistant, is available to paying subscribers. It answers from the published records, with a source for every statement. |  |

### Report AI bias form (`/report-bias/`; copied to `api/instrument/`)

`site/src/content/survey/report-instrument.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `ui.inBuild` | In build: the aipolicy Bias Registry is not open yet. Replies, help from support organisations and published statistics will start when it opens. | *(empty: not drawn)* | The note above the form is no longer drawn when empty (the form is shown only while the intake operates). |
| `ui.helpNote` | When the registry opens, we will reply in your report's private message box. You open it with your reference ID — no e-mail or phone number needed. | We reply in your report's private message box. You open it with your reference ID — no e-mail or phone number needed. |  |
| `ui.doneNext[0]` | When the registry opens, every report will be checked by hand. You can follow its progress and read any message from us on the Check your report page. | Every report is checked by hand. You can follow its progress and read any message from us on the Check your report page. |  |

### Check your report (`/report-bias/status/`)

`site/src/content/report-status.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `notConnected` | Reports cannot be checked online yet. This page will work once the Registry is connected. | Reports cannot be checked online at the moment. Please try again later. | Operational message: the server cannot be reached. |
| `noMessages` | No messages yet. If we need anything, our message will appear here — please check back. | No messages so far. If we need anything, our message appears here — please check back. |  |

### Bias Registry page (`/registry/`)

`site/src/content/arms/registry.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `header.intro` | A confidential reporting platform, in build, for individuals who have experienced unequal treatment, discrimination or other harms from AI systems. Reporters will be able to ask for advice and support. The structured database is designed for pattern detection, trend analysis and risk forecasting for researchers, regulators and the public. | A confidential reporting platform for individuals who have experienced unequal treatment, discrimination or other harms from AI systems. Reporters can ask for help in their report. Every report is stored as coded answers, so that patterns and trends can be published as aggregate statistics for researchers, regulators and the public. Reports are never published one by one. | Matches docs/REGISTRY.md §1 and §4: help is asked for in the form; only aggregate statistics are public. "Risk forecasting" dropped: no such process exists. |
| `header.badge` | In build | *(empty: not drawn)* | The badge is not drawn when empty. |
| `capabilities[1].text` | Optional confidential referral to legal and advocacy support | Optional help: a confidential reply naming organisations that can advise |  |
| `capabilities[1].detail` | Reporters who ask for help are planned to be routed, confidentially, to vetted legal-aid organisations, advocacy groups or regulators relevant to their sector and jurisdiction — aipolicy will never share contact details without explicit, separately-recorded consent. | Reporters who ask for help get a reply in their report's private message box. It names organisations that can advise them for free in their country, such as an equality body, a data protection authority or a consumer organisation. aipolicy collects no contact details, so none can be passed on. | Matches the actual process (docs/REGISTRY.md §1, the admin reply "Point to help"). The former text promised routing to vetted legal-aid organisations, which does not exist. |
| `capabilities[3].text` | Expert triage and verification before public dataset entry | Triage and verification before a report counts in the published statistics |  |
| `capabilities[3].detail` | A trained reviewer will check each submission for internal consistency and plausibility before it enters the public, anonymised dataset — filtering noise without ever requiring identifying documentation from the reporter. | A reviewer checks each report for internal consistency and plausibility and records its verification level before it counts in the published, aggregate statistics — filtering noise without ever requiring identifying documentation from the reporter. | docs/REGISTRY.md §3–4: analyst coding; reports coded "not credible" are not counted. No public dataset of single reports exists. |
| `capabilities[4].detail` | Once enough verified reports accumulate in a sector or region, statistical pattern detection is designed to flag clusters that may indicate a systemic issue with a specific vendor, algorithm or policy. | Reports about the same organisation, or with the same wording, are grouped for the reviewer without decrypting them. Once enough reports allow it, the Registry pulse names the sectors reported most and the sector rising fastest. | docs/REGISTRY.md §2 (organisation matching) and §4 (pulse). The former text described statistical cluster detection as designed, not operating. |
| `steps[1].detail` | A trained reviewer will assess each submission for internal consistency and completeness; if clarification is needed and the reporter opted into contact, questions will be handled through an encrypted, confidential channel. | A reviewer assesses each report for internal consistency and completeness, most urgent first. If clarification is needed, the question is asked in the report's private message box, which the reporter opens with the reference ID; messages are stored encrypted. |  |
| `steps[2].desc` | Independent verification before entry into the public, anonymised dataset. | A verification level is recorded before a report counts in the published, aggregate statistics. |  |
| `steps[2].detail` | Before any report enters the public dataset, it will undergo independent verification against our structured taxonomy — checking plausibility and internal consistency without ever requiring the reporter to submit identifying evidence. | Before a report counts in the published statistics, a reviewer records its verification level against our structured taxonomy — checking plausibility and internal consistency without ever requiring the reporter to submit identifying evidence. Single reports are never published. | "Independent verification" dropped: the check is done by the registry reviewer (docs/REGISTRY.md §3). |
| `steps[3].desc` | Optional routing to legal aid, advocacy groups and academic researchers (planned). | On request: a confidential reply naming organisations that can advise in the reporter's country. |  |
| `steps[3].detail` | Reporters who explicitly opt in are planned to be confidentially connected to legal-aid organisations, advocacy groups or academic researchers relevant to their case — a pathway kept entirely separate from the anonymous public dataset. | Reporters who ask for help get a reply in their private message box that names an equality body, a data protection authority or a consumer organisation in their country — an exchange kept entirely separate from the published statistics. |  |
| `workstreams[0].desc` | Anonymised, triaged incidents from the public registry — sortable by sector, region and harm type. Reporting is in build and opens at launch; the public browsable dataset will be assembled as verified reports accumulate. | Reporting is open. Reports are never published one by one: the registry publishes aggregate statistics by sector, region and harm type once enough reports allow it. | Not rendered: the three workstream cards keep the tag "In development" and stay hidden (ArmPage shows only cards tagged Live), because no browsable dataset, quarterly trend report or referral network operates. Owner decision needed before any of them is shown. |
| `workstreams[0].detail` | Every incident here will have passed independent verification for internal consistency before publication, and will be stripped of any identifying detail — the dataset is built for pattern analysis, not individual case tracking. | Every report counted has been checked for internal consistency, and nothing that identifies a person is published — the statistics are built for pattern analysis, not individual case tracking. | Not rendered (see above). |
| `workstreams[1].detail` | Each quarter, clusters of verified reports are planned to be reviewed to flag emerging systemic risks, such as a spike in one sector, once enough reports allow it. | Every two weeks the Registry pulse shows the sectors reported most and the sector rising fastest, once enough reports allow it. | Not rendered (see above). |
| `workstreams[2].desc` | Confidential routing to legal, advocacy and academic support for affected reporters (planned). | A confidential reply naming organisations that can advise affected reporters. | Not rendered (see above). |
| `workstreams[2].detail` | Reporters who opt into follow-up are planned to be matched, confidentially, to legal-aid organisations, advocacy groups or academic researchers suited to their sector and jurisdiction — never without their explicit consent. | Reporters who ask for help get a reply in their private message box naming organisations that can advise them for free in their country — never without their request. | Not rendered (see above). |

### Observatory pages: Monthly briefing

`site/src/content/arms/observatories.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `briefing.placeholder` | Briefings start when AI is switched on. | No briefing is published for this observatory at the moment. | Shown only while AI-written content operates. |
| `briefing.text` | Each month a short briefing will be drafted with AI from this observatory's published items only, citing every item it uses; a person reads and approves it before it appears here. AI is switched off for now, so no briefing has been written — nothing on this page is written by AI. | Each month a short briefing is drafted with AI from this observatory's published items only, citing every item it uses; a person reads and approves it before it appears here. Nothing else on this page is written by AI. |  |

### AI Policy News

`site/src/content/news/ui.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `empty` | No articles have been published yet. | No article is published at the moment. |  |
| `emptyNote` | AI Policy News publishes a small number of articles each day, chosen for their importance. The first articles will appear here once they are published. | AI Policy News publishes a small number of articles each day, chosen for their importance. Articles appear here as they are published. |  |
| `briefingNone` | No briefing has been published yet. One appears once at least two articles are published in a day. | No briefing is published today. One appears once at least two articles are published in a day. |  |
| `sectionEmpty` | No articles in this section yet. | No articles in this section at the moment. |  |
| `regionEmpty` | No articles for this region yet. | No articles for this region at the moment. |  |
| `newsletterOffline` | The sign-up is not connected yet on this version of the site. | The sign-up is not available at the moment. Please try again later. | Operational message: the server cannot be reached. |

### News & Publications rail

`site/src/content/news/news-publications.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `rail.issueNone` | No issue has been published yet. | No issue is published at the moment. |  |
| `rail.reportNone` | No report or brief has been published yet. | No report or brief is published at the moment. |  |

### aipolicy monthly sign-up

`site/src/content/monthly.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `offline` | The sign-up is not connected yet on this version of the site. | The sign-up is not available at the moment. Please try again later. | Operational message: the server cannot be reached. |

### aipolicy monthly archive (`/newsletter/`)

`site/src/content/weekly/ui.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `archiveEmpty` | No editions published yet. | No edition is in the archive at the moment. |  |
| `archiveEmptyNote` | The first edition will appear here once it has been sent to subscribers. | Each edition appears here once it has been sent to subscribers. |  |
| `archiveOffline` | The archive is not connected yet on this version of the site. | The archive is not available at the moment. Please try again later. | Operational message: the server cannot be reached. |

### Sign-in (`/auth/`)

`site/src/content/account/ui.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `auth.whatsappOff` | WhatsApp sign-in is not switched on yet | WhatsApp sign-in is not available | Operational message: the server has no WhatsApp keys. |

### Advisory (`/advisory/`)

`site/src/content/arms/advisory.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `services[4].status` | development | available | Tag "On request", as the other services (shown only while reviews of deployed AI operate). |
| `services[5].status` | development | available | ″ |

### How aipolicy is built (Home diagram, About)

`site/src/content/architecture.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `diagram.aiOff` | AI off | **launch:** AI<br>**pre-launch:** AI off | Two wordings: launch / pre-launch. |
| `diagram.aiOffTip` | AI is used only inside the monthly cycle, and it is switched off today. | **launch:** AI is used only in the marked steps. Every AI draft is read and approved by a person before it is published.<br>**pre-launch:** AI is used only inside the monthly cycle, and it is switched off today. |  |
| `about.sections[1].aiNote` | AI is used only inside this cycle, in the stages marked AI, and it is switched off today. Those stages then run by written rules or wait; nothing else depends on AI. | **launch:** AI is used inside this cycle only in the stages marked AI: it proposes, and a person decides what is published. Outside the cycle, AI drafts AIPolicy News articles and briefings, which a person approves before publication, and writes the answers of Ask aipolicy from the published records.<br>**pre-launch:** AI is used only inside this cycle, in the stages marked AI, and it is switched off today. Those stages then run by written rules or wait; nothing else depends on AI. |  |
| `about.sections[1].aiLabel` | AI step · switched off | **launch:** AI step<br>**pre-launch:** AI step · switched off |  |
| `about.sections[9].points[0].label` | AI is off until it is switched on | **launch:** AI only in marked steps<br>**pre-launch:** AI is off until it is switched on |  |
| `about.sections[9].points[0].text` | AI is switched off today. It can be switched on only by the owner, and then only for the marked steps of the monthly cycle. | **launch:** AI is switched on only by the owner, and only for the marked steps of the monthly cycle, news drafts and briefings, and Ask aipolicy. The owner can pause it at any time.<br>**pre-launch:** AI is switched off today. It can be switched on only by the owner, and then only for the marked steps of the monthly cycle. |  |
| `diagram.nodes.use-alerts.tip` | Real-time alerts on what changed in the records. | E-mail alerts on what was newly published for the countries and topics you follow. | Matches what the account sends (account page: an e-mail update, daily or weekly, only when something new was published). The label "Real-time alerts" is unchanged: owner to confirm the name against the daily / weekly rhythm. |
| `about.sections[7].items[3].text` | Real-time alerts on what changed in the records. | E-mail alerts on what was newly published for the countries and topics you follow. | ″ |

### The Blueprint drawing (Home)

`site/src/content/blueprint.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `hall.aiOff` | OFF | **launch:** ON<br>**pre-launch:** OFF |  |

### Bias Registry statistics on `/registry/` and the Databases card

`site/src/content/arms/databases.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `summaries.empty` | No aggregate statistics are published yet. | No aggregate statistics are published at the moment. | Statistics are published once 50 reports qualify (docs/REGISTRY.md §4). |
| `cards.labels.withheld` | Not published yet: statistics appear once {k} reports may be published. | Statistics appear once {k} reports may be published. | Bias Registry card on Databases. |

### Texts written in pages and components

| Where | Old | New (DRAFT) | Note |
|---|---|---|---|
| `site/src/pages/ask.astro` · page description | Ask aipolicy answers questions from the published aipolicy records, with a source for every statement. In build; for paying subscribers. | Ask aipolicy answers questions from the published aipolicy records, with a source for every statement. For paying subscribers. | |
| `site/src/pages/registry.astro` · page description | The aipolicy Bias Registry, in development: report unfair treatment by an AI system anonymously, in about three minutes, and see the documented AI incident cases. | The aipolicy Bias Registry: report unfair treatment by an AI system anonymously, in about three minutes, and see the documented AI incident cases. | |
| `site/src/components/ReportForm.jsx` · note above the form | **In build:** the aipolicy Bias Registry is not open yet. Replies, help from support organisations and published statistics will start when it opens. | *(not drawn)* | The note is drawn only when `ui.inBuild` has text. |
| `site/src/pages/research-assistant/index.astro`, `site/src/components/hub/Tools.jsx`, `site/src/pages/pricing.astro` · badge | In build | *(not drawn)* | A badge is drawn only when its text is not empty. |
| `site/src/components/home/ArchDiagram.jsx` · "AI off" marks | AI off (crossed dot) | **launch:** AI (dot, no cross)<br>**pre-launch:** AI off (crossed dot) | |
| `site/src/components/ds/blueprint/draw.js` · the AI switch of the checking hall | AI · OFF (lever down) | **launch:** AI · ON (lever up)<br>**pre-launch:** AI · OFF | |

### Methodology & independence, "What we will not claim" (two wordings, by "advisoryReviews")

`site/src/content/methodology.json` · `limits[2].desc` ("We do not certify systems.")

| Pre-launch (approved, unchanged) | Launch (DRAFT) |
|---|---|
| Advisory reviews, once they leave development, will be opinions on evidence available at a point in time, under a stated method. They are not certifications, not guarantees of legal compliance, and not transferable to a modified model. Where a formal certification is required, that is the role of an accredited body. | Advisory reviews are opinions on evidence available at a point in time, under a stated method. They are not certifications, not guarantees of legal compliance, and not transferable to a modified model. Where a formal certification is required, that is the role of an accredited body. |

### Methodology blocks (two wordings, by `liveWhen` / `hideWhen`: "aiWriting")

| Where | Pre-launch (unchanged) | Launch (DRAFT) |
|---|---|---|
| `site/src/content/methodology/law-and-standards.json` · section 6, last paragraph | The pipeline is built to use an AI model to read documents and propose values, with a quote for every value. AI tasks on the platform are switched off at present, so this step does not run until the owner switches AI on. | An AI model reads the documents and proposes values, with a quote for every value. It only proposes: every proposal is decided by a person, as described above. |
| same file · section 6, detail "AI status" | Owner, 1 Dec 2026: AI stays off until the owner says "switch AI on". … | *(not shown)* |
| `site/src/content/methodology/news-top5.json` · detail "What is not operating" | AI-written news articles, the daily briefing and AI summaries are switched off and hidden … This method covers only the daily selection of stories with the publishers' own words. | Heading "AI-written articles are separate": AI-written news articles, the daily briefing and AI summaries are a separate part of AI Policy News: each is drafted with AI and approved by a person before it is published. This method covers only the daily selection of stories with the publishers' own words. |

## Checked and left as they are

- Empty states of the databases, observatories and tools ("No records are published yet…", "Not yet verified against
  the primary source", "Adopted, not yet in force", a system's own status "Planned" / "In development"): they describe
  data, not a feature's status, and are true in both profiles.
- "AI answers are switched off at present. These are the published records found for your question…" (Ask aipolicy,
  evidence-only mode): the honest run-time message while AI is paused on the server; it is Ask's real behaviour then.
- "Sample figures — not live data. The pulse goes live once enough people have reported…" (rule 5).
- "No AI is used" statements of the databases, the analysis tools, search and the daily top stories: still true with AI
  switched on, because those parts do not use it.
- `site/src/content/arms/research.json` (monthly-report specimens) and the library placeholder on Research & Analysis:
  part of `researchReports`, which is not in the launch profile.
- The Changelog and the corrections history keep their historical wording.

## Truth fixes (1 Dec 2026, DRAFT): texts that were untrue in the launch build

Second pass after the launch-configuration report. Each text below said something the platform does not do. Every new
wording is DRAFT; each changed content file carries a `_truth_fixes` note. Checked against the code, not against other
texts: `api/src/admin/registry.ts`, `api/src/routes/registry.ts`, `api/src/routes/reports.ts`,
`api/src/registry/triage.ts`, `api/src/account/alerts.ts`, `api/src/account/downloads.ts`, `api/src/weekly/monthly.ts`,
`api/src/weekly/render.ts`, `api/src/routes/app.ts`, `site/src/components/ReportForm.jsx`.

### 1. Methodology, sections 02–03 (`/methodology/`, shown while the Bias Registry intake operates)

`site/src/content/methodology.json`. The approved `stages` and `levels` are **kept unchanged in the file** and are no
longer drawn; the page draws the new block `registryAsBuilt` instead (`site/src/pages/methodology.astro`). If the owner
rejects the replacement, deleting `registryAsBuilt` brings the approved text back — but that text describes a process
the registry does not have, so the process would then have to be built first.

What the registry does (code): a report is stored with a reference ID; the server computes a priority and flags and
groups reports by organisation and wording (it never rejects); **one** reviewer reads and codes it (five verification
codes: not verified, plausible, corroborated, verified, not credible); a reviewer includes it, puts it on hold, merges
it as a duplicate or declines it (a written reason is required for hold, merge and decline); only aggregate statistics
are published, never a report. There is no second reviewer, no published entry, no published level and no escalation
threshold.

| Key | Approved (kept, not drawn) | New (DRAFT, drawn) |
|---|---|---|
| page description (intake on) | How aipolicy turns a report into a finding: the firewall between published and paid work, six review stages, four verification levels, and what we will not claim. | How aipolicy handles a report: the firewall between published and paid work, six stages from a report to published statistics, five verification codes, and what we will not claim. |
| intro clause | … This page states how a report becomes a finding, how the arms are kept apart … | … This page states how a report is handled, how the arms are kept apart … |
| section 02 kicker | 02 — From report to finding | 02 — From report to published statistics |
| section 02 heading | Six stages, and a human at every gate. | Six stages, and a person behind every decision. |
| section 02 intro | … Screening tools may flag, rank or group reports; they never reject one. Every dismissal is made by a person and recorded with a reason. | … The automatic step ranks, flags and groups reports; it never rejects one. Every dismissal is made by a person and recorded with a reason. Reports are never published one by one: the only public output is aggregate statistics. |
| stage 01 Received | The report is stored and the reporter is given a claim code. No account, no email required. The code is the only handle — for status, for follow-up questions, and for withdrawing the report entirely. | The report is stored and the reporter is given a reference ID. No account, no e-mail address and no phone number are asked for. The reference ID is the only handle: for checking progress, for reading and answering messages, and for deleting the report. |
| stage 02 | **Screened** — Automated checks look for spam, near-duplicates and signs of coordinated submission. These checks flag and group; they never reject. Anything they raise goes to a person. | **Sorted automatically** — When a report arrives, the server computes a priority from 0 to 10 and warning flags from the coded answers, and groups reports that name the same organisation or have the same wording, without decrypting them. This orders the reviewers' queue. It never rejects a report and never decides a case. |
| stage 03 | **Triaged** — An analyst confirms the sector, assesses plausibility, and decides whether the report stands alone or belongs with others describing the same system or pattern. | **Reviewed** — A reviewer reads the report, most urgent first, and checks it for internal consistency and completeness. If something is unclear, the reviewer asks in the report's private message box, which the reporter opens with the reference ID. Every opening of a case file is written to the activity log. |
| stage 04 | **Verified** — Evidence is examined, corroboration is sought from public records, filings and reporting, and a second reviewer must agree before anything is published. Who reviewed, when, and on what basis is recorded. | **Coded** — The reviewer records how far the report is verified (one of five codes, section 03), the role AI played, the rules that may apply, and a summary without identifying details. One reviewer codes a report; who coded it, and when, is kept in the report's history. |
| stage 05 | **Resolved** — Published as an anonymised entry, merged into a pattern, held pending further evidence, or declined — with a reason the reporter can read using their claim code. | **Decided** — A reviewer includes the report in the Registry, puts it on hold, combines it with another report about the same case, or declines it. Putting on hold, combining and declining need a written reason, which is kept in the report's history. The reporter sees the outcome with the reference ID, and any explanation in the message box. |
| stage 06 | **Escalated** — Where a pattern crosses a defined threshold of independent reports, it becomes a research question or an audit target. The threshold is set in advance, not decided case by case. | **Counted** — Only aggregate statistics are published: never a single report, its text or the name of an organisation. A report is counted when its author agreed to an anonymised, aggregated summary, unless a reviewer has declined it, combined it with another report or coded it "Not credible". Nothing is published until 50 reports qualify, and any count below 10 is withheld. |
| section 03 kicker | 03 — Verification levels | 03 — Verification codes |
| section 03 intro | Every published entry carries the level of verification it actually reached. A reader should never have to guess whether they are looking at one person's account or an independently confirmed finding — and we should never be able to pass the former off as the latter. | For each report a reviewer records how far it is verified, with one of five codes. Reports are never published one by one, so no code is shown beside a report. A code has one effect on what is published: reports coded "Not credible" are left out of the statistics. A code is one reviewer's judgement on one account, and a figure in the statistics counts reports; it is not a finding that each event happened as described. |
| card label | LEVEL 1–4 | CODE 1–5 |
| level 1 | **Self-reported** — One first-person account, internally consistent, no external corroboration yet. Published only as testimony, never as a finding. | **Not verified** — Every report starts here. No reviewer has recorded an assessment yet. |
| level 2 | **Documented** — Supported by primary documents the reporter holds — a decision letter, a screenshot, correspondence — reviewed by an analyst. | **Plausible** — A reviewer has read the report and judged the account internally consistent and plausible. |
| level 3 | **Corroborated** — Multiple independent reports, or one report plus an external source such as a filing, a regulator action or published reporting. | **Corroborated** — A reviewer judged that the account is supported by more than the account itself, for example by evidence the reporter describes or by other reports about the same organisation. |
| level 4 | **Independently confirmed** — Verified against the system itself or its documentation — through testing, disclosure, regulatory record or the operator's own admission. | **Verified** — The strongest code: a reviewer judged the account confirmed. |
| (new) code 5 | — | **Not credible** — A reviewer judged that the account cannot be relied on. The report is left out of the published statistics. |

Notes for the owner:

- **The code holds only the five labels; it has no written criteria for them.** The one-line descriptions above stay
  close to the labels. If reviewers are to work to stricter criteria (what counts as "corroborated", "verified"), they
  must be written first and this section updated.
- **A report is counted only after a reviewer has coded it** (owner decision of 1 Dec 2026; migration 371, view
  `registry_public_reports`: consent given, status not declined or merged, a coding saved by a reviewer, coding not
  "not credible"). Until that decision the statistics counted a report from the day it arrived, and the first truth fix
  said so; stage 06 was changed again, see "Bias Registry: statistics count reviewed reports only" below.
- 50 and 10 are the server defaults `REGISTRY_PUBLIC_MIN` and `REGISTRY_CELL_MIN`; if they are changed on the server,
  stage 06 must follow.
- The reason for a hold or a decline is kept in the internal history (encrypted). The reporter reads it only if the
  reviewer writes it in the message box; the new stage 05 says so.

### 2. Bias Registry page (`/registry/`)

`site/src/content/arms/registry.json`

| Key | Old | New (DRAFT) | Note |
|---|---|---|---|
| `stats[1]` | **4** published verification levels | **5** verification codes a reviewer can record | No level is published. |
| `capabilities[3].text` | Triage and verification before a report counts in the published statistics *(DRAFT of the first pass)* | Every report is reviewed and coded by a person; only aggregate statistics are published | A report counts from arrival (see above), so "before it counts" was not true. |
| `capabilities[3].detail` | A reviewer checks each report for internal consistency and plausibility and records its verification level before it counts in the published, aggregate statistics — filtering noise without ever requiring identifying documentation from the reporter. *(DRAFT of the first pass)* | A reviewer checks each report for internal consistency and plausibility and records how far it is verified, without ever requiring identifying documentation from the reporter. A report whose author agreed to an aggregated summary is counted in the published statistics unless a reviewer declines it, combines it with another report or codes it "Not credible". | ″ |
| `steps[2].desc` | A verification level is recorded before a report counts in the published, aggregate statistics. *(DRAFT of the first pass)* | A reviewer records how far each report is verified. Reports coded "Not credible" are left out of the published statistics. | ″ |
| `steps[2].detail` | Before a report counts in the published statistics, a reviewer records its verification level against our structured taxonomy — checking plausibility and internal consistency without ever requiring the reporter to submit identifying evidence. Single reports are never published. *(DRAFT of the first pass)* | A reviewer records one of five verification codes for each report — checking plausibility and internal consistency without ever requiring the reporter to submit identifying evidence. Reports that are declined, combined with another report or coded "Not credible" are not counted in the published statistics. Single reports are never published. | ″ |
| `capabilities[5].text` | Plain guidance on where whistleblower protection does and does not apply | A plain warning that reporting here gives no whistleblower protection | The form warns; it does not explain which channels carry protection in a jurisdiction. |
| `capabilities[5].detail` | … aipolicy is not a designated reporting channel under EU Directive 2019/1937, and filing here confers no protection under it — we say so at the point of submission, explain which channels do carry protection in the relevant jurisdiction, and can refer reporters to legal advice before they submit anything. | … aipolicy is not a designated reporting channel under EU Directive 2019/1937, and filing here confers no protection under it or under national law. The report form says so as soon as a reporter states that they are an employee of the organisation, and advises them to consider legal advice before sending the report. aipolicy gives no legal advice and has no channel for it; a reporter who asks for help in the report gets a reply naming organisations that can advise in their country. | No referral to legal advice exists: no partner, no channel before submission. What exists is the warning in the form and the "Point to help" reply. First sentence ("Employees reporting bias … face distinct legal exposure.") unchanged. |

`site/src/components/ReportForm.jsx` (the warning shown when a reporter chooses "I'm an employee / whistleblower of the organisation")

| Old | New (DRAFT) | Note |
|---|---|---|
| … and aipolicy is not a designated reporting channel. Consider seeking legal advice first — we can point you to a partner. | … and aipolicy is not a designated reporting channel. Consider seeking legal advice before you send this report. aipolicy cannot give legal advice. | There is no partner to point to. |

### 3. "Real-time alerts" → "E-mail alerts (daily or weekly)"

What operates (`api/src/account/alerts.ts`, worker job `reader-alerts`): one plain e-mail a day or a week, only when
something new was published for the countries and topics a reader follows. Nothing is real-time. The feature key
`alerts` and the server flag `alertsOperator` are unchanged. The account page already calls it "E-mail updates".

| Where | Old | New (DRAFT) |
|---|---|---|
| `site/src/content/architecture.json` · "What you can use" list label | Real-time alerts | E-mail alerts (daily or weekly) |
| same file · `diagram.nodes.use-alerts.tip` and `about.sections[7].items[3].text` | E-mail alerts on what was newly published for the countries and topics you follow. | E-mail alerts, daily or weekly, on what was newly published for the countries and topics you follow. |
| `site/src/content/hub/ui.json` · `landing.inBuild` (not rendered) | Real-time alerts and Ask aipolicy: research assistant are available. … | E-mail alerts (daily or weekly) and Ask aipolicy: research assistant are available. … |
| `site/src/content/features.json` · `features.alerts.label` (internal, never shown) | Real-time alerts (Intelligence Hub) | E-mail alerts, daily or weekly (reader accounts; formerly "real-time alerts") |
| docs/ACTIVATION-CHECKLIST.md | Real-time alerts | E-mail alerts, daily or weekly |

Checked: the admin panel and the API have no text that says "real-time alerts". Not changed: the Changelog's history,
and **CLAUDE.md rule 4**, which still says "Intelligence Hub real-time alerts"; the owner may want to reword it to
"e-mail alerts".

### 4. Sign-in (`/auth/`) and the API page

| Where | Old | New (DRAFT) | Note |
|---|---|---|---|
| `site/src/content/account/ui.json` · `auth.intro` | A reader account is free. It lets you download the data files of the databases, save items and get an e-mail update about the countries and topics you follow. *(approved 24 Nov 2026, A3.4)* | A reader account is free. It lets you save items, follow countries and topics, and get an e-mail update, daily or weekly, about what you follow. Data files can be downloaded without an account. | Downloads need no account (owner, 1 Dec 2026; `api/src/account/downloads.ts`). |
| `site/src/content/api-docs.json` · Getting started, second paragraph | Reading needs no account and no key. Bulk downloads (CSV, JSON and Excel files) need a free reader account, as on the website. *(approved 24 Nov 2026)* | Reading needs no account and no key. Bulk downloads (CSV, JSON and Excel files) need no account either, as on the website. | Same fact; seen in both profiles. |

Not changed: `account/ui.json` `download.lock`, `download.dialogTitle`, `download.dialogText` ("Downloads are free with
an account" …) are read by no component any more; they can be deleted when the file is next approved.

### 5. The app page (`/get-app/`)

What exists: the app is an **installable web app** (the same pages built in app mode, with a manifest and a service
worker; `npm run build:app`). There are no App Store or Google Play apps (owner, 25 Nov 2026). The page offers the app
only once a version is made current in the admin panel (aipolicy App → App versions); none is current, and the app
build is not hosted at an address yet.

| Where | Old | New (DRAFT) | Note |
|---|---|---|---|
| `site/src/content/app-promo.json` · `noRelease` | The first version of the aipolicy app is being prepared. The download will appear here as soon as it is released. *(approved 25 Nov 2026)* | No version of the aipolicy app is available at the moment. The app is an installable web app that you add to your home screen from your browser; it is not in the App Store or on Google Play. | A statement about now, like the other operational messages. |
| `site/src/pages/get-app.astro` · the install steps (Android, iPhone, computer) | always shown | shown only once a current version exists | Without a version the steps had nothing to install: followed on the website they add the website, not the app. |

Open for the owner: the home page's "Download aipolicy app" band leads to this page while no version is available.
Either a version is made current on the launch day (docs/ACTIVATION-CHECKLIST.md, "Launch day", step 6) or the band
should be hidden until then (rule 1).

### 6. Intelligence Hub methodology, "What is AI-assisted" (two wordings, by "aiWriting")

`site/src/content/hub/ui.json` · `methodology.aiParas[0]`, read with `pick()` in `site/src/components/hub/Tools.jsx`

| AI on (approved sentence, unchanged) | AI off (DRAFT) |
|---|---|
| AI is used to read retrieved documents, to propose the structured fields of a record with the passage that supports each, and to draft summaries. Program code, not the model, then checks that every quoted passage really occurs in the retrieved text; values without a supporting passage are removed. | The Hub is built to use AI to read retrieved documents, to propose the structured fields of a record with the passage that supports each, and to draft summaries. AI tasks on the platform are switched off at present, so these steps do not run now; summaries published earlier keep their label. Program code, not the model, checks that every quoted passage really occurs in the retrieved text; values without a supporting passage are removed. |

### 7. Daily top five, method (`/news/digest/`): repository paths out of the public text

`site/src/content/methodology/news-top5.json`. The page never draws a detail's `source` part; three texts carried file
paths in the visible `text`.

| Detail | Old (public text) | New (DRAFT public text) | Moved to `source` |
|---|---|---|---|
| section 1 · "What is not operating" (AI off) | … are switched off and hidden (site/src/content/features.json, feature "aiWriting"). This method covers … | … are switched off and hidden. This method covers … | site/src/content/features.json (feature "aiWriting") |
| section 4 · "Where the lists are" | Governance signal and pre-score: api/src/news/stages.ts. Policy topics and AI terms: api/src/news/classify.ts. Policy terms of the gate: api/src/news/digest.ts. There is no separate codebook for the news selection; aipolicy News is a publication, not a dataset. | The word lists for the governance signal, the policy topics, the AI terms and the policy terms of the gate are written in the program code. There is no separate codebook for the news selection; aipolicy News is a publication, not a dataset. | the three file paths; docs/codebooks/README.md ("Not covered") |
| section 9 · "Source" → "How these limits were found" | docs/NEWS-DIGEST.md ("Merge measurement", "Real runs"). | The rule was run on real collected items on 1 Dec 2026, and every merge of two reports into one story was checked by hand. The rule misses some stories that describe the same event in different words. | docs/NEWS-DIGEST.md ("Merge measurement", "Real runs") |

Not changed, same kind of issue: the method blocks of Compare, Timeline, Trends, Signals and Search
(`site/src/content/methodology/compare.json`, `timeline.json`, `trends.json`, `signals.json`, `search.json`) still show
`docs/…` file names in a few public detail texts (fixed in "Truth fixes — follow-up" below).

### 8. About, "The monthly cycle": the stage "aipolicy monthly" (two wordings, by "aiWriting")

What the pipeline does (`api/src/weekly/monthly.ts`, `render.ts`): with AI on, the edition is written with AI and its
footer says "an AI-assisted editorial briefing"; with AI paused or without a provider, it is built from fixed templates
and the records' own published fields, and its footer says "without AI-written text". The stage stays marked as an AI
step (label "AI step" / "AI step · switched off").

`site/src/content/architecture.json` · `about.sections[1].stages[7].text`, read with `pick()` in
`site/src/components/about/HowBuilt.astro`

| Old | AI on (DRAFT) | AI off (DRAFT) |
|---|---|---|
| Drafts the monthly briefing. It is never sent automatically. | Drafts the monthly briefing with AI from records and articles the platform has published or approved for public communication; while AI is paused, it is drafted from fixed templates without AI-written text, and each edition says which. An editor reads and approves it; it is never sent automatically. | Drafts the monthly briefing from fixed templates and the published records and articles, without AI-written text. An editor reads and approves it; it is never sent automatically. |

### 9. Deploy safety (no wording)

A build that can be published must name its feature profile: `npm run build` and `npm run build:app` stop without
`PUBLIC_FEATURE_PROFILE` (docs/ACTIVATION-CHECKLIST.md, "Deploy safety"; docs/LAUNCH-CHECKLIST.md step 5.1).

## Truth fixes — follow-up (1 Dec 2026, DRAFT): repository paths out of the public method texts, and one name

Follow-up to item 7 above. The method blocks (`site/src/content/methodology/*.json`) are drawn by
`MethodologyBlock.astro` and `MethodLayers.astro` / `Details.astro`; neither draws a detail's `source` part. The texts
below showed repository file names (`docs/…`, `api/…`, file names such as `conferences.ts`) on public pages: the
methods of Compare, Timeline, Trends, Signals and Search, and — found by the same check over all of
`site/src/content` and the built pages — the Codebook details of every database and observatory method. Each path moved
to the detail's `source` part (appended where one existed); the public sentence is reworded minimally. Every changed
file carries a `_truth_fixes` note. Checked on a launch build (`PUBLIC_FEATURE_PROFILE=launch`): no repository path is
left in the visible text of any built page.

| File · detail | Old (public text) | New (DRAFT public text) | Moved to `source` |
|---|---|---|---|
| `accountability.json` | docs/codebooks/accountability.md (version 1.0.0); machine-readable: docs/codebooks/json/accountability.json. Shared conventions: docs/codebooks/COMMON.md. | The fields and values are defined in the codebook of this database (version 1.0.0), which also exists in machine-readable form, and in the shared conventions that apply to every database. | docs/codebooks/accountability.md; docs/codebooks/json/accountability.json; docs/codebooks/COMMON.md |
| `enforcement.json` | docs/codebooks/enforcement.md (version 1.0.0); machine-readable: docs/codebooks/json/enforcement.json. Shared conventions: docs/codebooks/COMMON.md. | The fields and values are defined in the codebook of this database (version 1.0.0), which also exists in machine-readable form, and in the shared conventions that apply to every database. | docs/codebooks/enforcement.md; docs/codebooks/json/enforcement.json; docs/codebooks/COMMON.md |
| `evaluations.json` | docs/codebooks/evaluations.md (version 1.0.0); machine-readable: docs/codebooks/json/evaluations.json. Shared conventions: docs/codebooks/COMMON.md. | The fields and values are defined in the codebook of this database (version 1.0.0), which also exists in machine-readable form, and in the shared conventions that apply to every database. | docs/codebooks/evaluations.md; docs/codebooks/json/evaluations.json; docs/codebooks/COMMON.md |
| `impact-assessments.json` | docs/codebooks/impact-assessments.md (version 1.0.0); machine-readable: docs/codebooks/json/impact-assessments.json. Shared conventions: docs/codebooks/COMMON.md. | The fields and values are defined in the codebook of this database (version 1.0.0), which also exists in machine-readable form, and in the shared conventions that apply to every database. | docs/codebooks/impact-assessments.md; docs/codebooks/json/impact-assessments.json; docs/codebooks/COMMON.md |
| `standards-implementation.json` | docs/codebooks/standards-implementation.md (version 1.0.0); machine-readable: docs/codebooks/json/standards-implementation.json. Shared conventions: docs/codebooks/COMMON.md. | The fields and values are defined in the codebook of this database (version 1.0.0), which also exists in machine-readable form, and in the shared conventions that apply to every database. | docs/codebooks/standards-implementation.md; docs/codebooks/json/standards-implementation.json; docs/codebooks/COMMON.md |
| `algorithm-register.json` | docs/codebooks/algorithm-register.md (version 1.0.0); machine-readable: docs/codebooks/json/algorithm-register.json. | The fields and values are defined in the codebook of this database (version 1.0.0), which also exists in machine-readable form. | docs/codebooks/algorithm-register.md; docs/codebooks/json/algorithm-register.json |
| `incident-map.json` | docs/codebooks/incident-map.md (version 1.0.0); machine-readable: docs/codebooks/json/incident-map.json. | The fields and values are defined in the codebook of this database (version 1.0.0), which also exists in machine-readable form. | docs/codebooks/incident-map.md; docs/codebooks/json/incident-map.json |
| `governance-implementation.json` | docs/codebooks/governance-implementation.md (version 1.0.0); machine-readable: docs/codebooks/json/governance-implementation.json; live codebook: /governance-implementation/codebook/ and the codebook download. | The codebook of this database (version 1.0.0), which also exists in machine-readable form; live codebook: /governance-implementation/codebook/ and the codebook download. | docs/codebooks/governance-implementation.md; docs/codebooks/json/governance-implementation.json |
| `governance-implementation.json` | docs/codebooks/governance-implementation.md (Known limitations); docs/ANALYSIS-METHODOLOGY.md §3 (limitations of the benchmark, which is not published). | The codebook of this database (its known limitations); aipolicy's analysis methodology, section 3 (limitations of the benchmark, which is not published). | docs/codebooks/governance-implementation.md (Known limitations); docs/ANALYSIS-METHODOLOGY.md §3 |
| `governance-implementation.json` | `derivation` names a written rule (derive.ts) that PROPOSES a value from the platform's own published data exactly as the coding rules say; a person confirms each proposal. A derivation never proposes "no" or a missing-data state. | `derivation` names a written rule that PROPOSES a value from the platform's own published data exactly as the coding rules say; a person confirms each proposal. A derivation never proposes "no" or a missing-data state. | the written rules: derive.ts |
| `research-publications.json` | docs/codebooks/research-publications.md (version 1.0.0); machine-readable: docs/codebooks/json/research-publications.json. Topic taxonomy: api/src/modules/observatories/taxonomy.ts. | The fields and values are defined in the codebook of this database (version 1.0.0), which also exists in machine-readable form. The topic taxonomy is written in the program code. | docs/codebooks/research-publications.md; docs/codebooks/json/research-publications.json; topic taxonomy: api/src/modules/observatories/taxonomy.ts |
| `research-publications.json` | Inclusion rule (AI-policy relevance v2, relevance.ts): a paper in English | Inclusion rule (AI-policy relevance v2): a paper in English | relevance rule: relevance.ts |
| `law-and-standards.json` | docs/codebooks/law-and-standards.md (version 1.0.0); machine-readable: docs/codebooks/json/law-and-standards.json. The AI Law Provision Matrix has its own codebook and methodology (docs/codebooks/law-provision-matrix.md). | The fields and values are defined in the codebook of this database (version 1.0.0), which also exists in machine-readable form. The AI Law Provision Matrix has its own codebook and methodology. | docs/codebooks/law-and-standards.md; docs/codebooks/json/law-and-standards.json; docs/codebooks/law-provision-matrix.md |
| `law-and-standards.json` | Extraction step (prompt api/prompts/intel-extractor.md): "relevant" and "relevance" (0–1), and "ai_relation" with the codes ai_specific, ai_provisions, indirect. | Extraction step (the written extraction prompt): "relevant" and "relevance" (0–1), and "ai_relation" with the codes ai_specific, ai_provisions, indirect. | extraction prompt: api/prompts/intel-extractor.md |
| `law-and-standards.json` | Owner, 1 Dec 2026: AI stays off until the owner says "switch AI on". Whether the extraction step is running on the live service cannot be read from the code alone; see docs/METHODOLOGY-CODE-GAPS.md. | Owner, 1 Dec 2026: AI stays off until the owner says "switch AI on". Whether the extraction step is running on the live service cannot be read from the code alone. | docs/METHODOLOGY-CODE-GAPS.md |
| `ai-geopolitics.json` | Observatory: docs/codebooks/observatory-ai-geopolitics.md and docs/codebooks/json/observatory-ai-geopolitics.json. Record types: docs/codebooks/law-and-standards.md; threshold values: docs/codebooks/law-provision-matrix.md. Shared conventions: docs/codebooks/COMMON.md. | Observatory: its own codebook, which also exists in machine-readable form. Record types: the codebook of Law & Standards; threshold values: the codebook of the AI Law Provision Matrix. Shared conventions: the conventions that apply to every database. | docs/codebooks/observatory-ai-geopolitics.md; docs/codebooks/json/observatory-ai-geopolitics.json; docs/codebooks/law-and-standards.md; docs/codebooks/law-provision-matrix.md; docs/codebooks/COMMON.md |
| `ai-research.json` | Observatory: docs/codebooks/observatory-ai-research.md and docs/codebooks/json/observatory-ai-research.json. Record types: docs/codebooks/observatory-developments.md, docs/codebooks/research-publications.md. Shared conventions: docs/codebooks/COMMON.md. | Observatory: its own codebook, which also exists in machine-readable form. Record types: the codebooks of observatory developments and Research Publications. Shared conventions: the conventions that apply to every database. | docs/codebooks/observatory-ai-research.md; docs/codebooks/json/observatory-ai-research.json; docs/codebooks/observatory-developments.md; docs/codebooks/research-publications.md; docs/codebooks/COMMON.md |
| `ai-risk.json` | Observatory: docs/codebooks/observatory-ai-risk.md and docs/codebooks/json/observatory-ai-risk.json. Record types: docs/codebooks/ai-risk-assessments.md, docs/codebooks/ai-risk-register.md, docs/codebooks/ai-security-incidents.md. Shared conventions: docs/codebooks/COMMON.md. | Observatory: its own codebook, which also exists in machine-readable form. Record types: the codebooks of AI risk assessments, the AI risk register and AI security incidents. Shared conventions: the conventions that apply to every database. | docs/codebooks/observatory-ai-risk.md; docs/codebooks/json/observatory-ai-risk.json; docs/codebooks/ai-risk-assessments.md; docs/codebooks/ai-risk-register.md; docs/codebooks/ai-security-incidents.md; docs/codebooks/COMMON.md |
| `ai-safety.json` | Observatory: docs/codebooks/observatory-ai-safety.md and docs/codebooks/json/observatory-ai-safety.json. Record types: docs/codebooks/research-publications.md, docs/codebooks/safety-commitments.md, docs/codebooks/safety-frameworks.md. Shared conventions: docs/codebooks/COMMON.md. | Observatory: its own codebook, which also exists in machine-readable form. Record types: the codebooks of Research Publications, safety commitments and safety frameworks. Shared conventions: the conventions that apply to every database. | docs/codebooks/observatory-ai-safety.md; docs/codebooks/json/observatory-ai-safety.json; docs/codebooks/research-publications.md; docs/codebooks/safety-commitments.md; docs/codebooks/safety-frameworks.md; docs/codebooks/COMMON.md |
| `ai-socioeconomic.json` | Observatory: docs/codebooks/observatory-ai-socioeconomic.md and docs/codebooks/json/observatory-ai-socioeconomic.json. Record types: docs/codebooks/public-opinion-ai.md, docs/codebooks/socioeconomic-evidence.md, docs/codebooks/socioeconomic-indicators.md. Shared conventions: docs/codebooks/COMMON.md. | Observatory: its own codebook, which also exists in machine-readable form. Record types: the codebooks of public opinion on AI, socioeconomic evidence and socioeconomic indicators. Shared conventions: the conventions that apply to every database. | docs/codebooks/observatory-ai-socioeconomic.md; docs/codebooks/json/observatory-ai-socioeconomic.json; docs/codebooks/public-opinion-ai.md; docs/codebooks/socioeconomic-evidence.md; docs/codebooks/socioeconomic-indicators.md; docs/codebooks/COMMON.md |
| `frontier-ai.json` | Observatory: docs/codebooks/observatory-frontier-ai.md and docs/codebooks/json/observatory-frontier-ai.json. Record types: docs/codebooks/ai-models.md, docs/codebooks/observatory-developments.md. Shared conventions: docs/codebooks/COMMON.md. | Observatory: its own codebook, which also exists in machine-readable form. Record types: the codebooks of AI models and observatory developments. Shared conventions: the conventions that apply to every database. | docs/codebooks/observatory-frontier-ai.md; docs/codebooks/json/observatory-frontier-ai.json; docs/codebooks/ai-models.md; docs/codebooks/observatory-developments.md; docs/codebooks/COMMON.md |
| `ai-geopolitics.json` | which tool releases threshold values is not determined from the files read (open item A7 of docs/METHODOLOGY-CODE-GAPS.md). | which tool releases threshold values is not determined from the files read (an open item). | open item A7 of docs/METHODOLOGY-CODE-GAPS.md |
| `ai-research.json` | A curated list of major AI and AI-policy conferences (conferences.ts); a conference is listed when its official page states its dates. | A curated list of major AI and AI-policy conferences; a conference is listed when its official page states its dates. | the curated list: conferences.ts |
| `ai-research.json` | When the dates line is no longer on the official page word for word, the collection notes it and a person updates the entry (conferences.ts); nothing is guessed. | When the dates line is no longer on the official page word for word, the collection notes it and a person updates the entry in the curated list; nothing is guessed. | the curated list: conferences.ts |
| `ai-safety.json` | a person adds the new version to frameworks.ts. The page states | a person adds the new version to the list of frameworks. The page states | the list of frameworks: frameworks.ts |
| `compare.json` | docs/codebooks/law-and-standards.md, enforcement.md, incident-map.md, algorithm-register.md, impact-assessments.md, evaluations.md, standards-implementation.md, accountability.md, governance-implementation.md, observatory-developments.md. | The codebooks of Law & Standards, Enforcement, Incident Map, Algorithm Register, Impact Assessments, Evaluations, Standards Implementation, Accountability, Governance Implementation and observatory developments. | docs/codebooks/law-and-standards.md, enforcement.md, incident-map.md, algorithm-register.md, impact-assessments.md, evaluations.md, standards-implementation.md, accountability.md, governance-implementation.md, observatory-developments.md |
| `compare.json` | docs/ANALYSIS-METHODOLOGY.md (header and §6). | aipolicy's analysis methodology (its header and section 6). | docs/ANALYSIS-METHODOLOGY.md (header and §6) |
| `timeline.json` | The date fields and statuses are defined in each database's codebook (docs/codebooks/). | The date fields and statuses are defined in each database's codebook. | docs/codebooks/ |
| `timeline.json` | docs/ANALYSIS-METHODOLOGY.md §1, §2, §6.2. | aipolicy's analysis methodology, sections 1, 2 and 6.2. | docs/ANALYSIS-METHODOLOGY.md §1, §2, §6.2 |
| `trends.json` | docs/ANALYSIS-METHODOLOGY.md §6.3 (the first two lines are its bold caveat, verbatim). | aipolicy's analysis methodology, section 6.3 (the first two lines are its bold caveat, verbatim). | docs/ANALYSIS-METHODOLOGY.md §6.3 |
| `signals.json` | docs/ANALYSIS-METHODOLOGY.md §1. | aipolicy's analysis methodology, section 1. | docs/ANALYSIS-METHODOLOGY.md §1 |
| `compare.json` | GET /v1/analysis/methodology; docs/ANALYSIS-METHODOLOGY.md; public data: /v1/analysis/comparison, /v1/analysis/comparison.csv, /v1/analysis/jurisdictions. | GET /v1/analysis/methodology (aipolicy's analysis methodology); public data: /v1/analysis/comparison, /v1/analysis/comparison.csv, /v1/analysis/jurisdictions. | docs/ANALYSIS-METHODOLOGY.md |
| `timeline.json` | GET /v1/analysis/methodology; docs/ANALYSIS-METHODOLOGY.md; public data: /v1/analysis/timelines. | GET /v1/analysis/methodology (aipolicy's analysis methodology); public data: /v1/analysis/timelines. | docs/ANALYSIS-METHODOLOGY.md |
| `trends.json` | GET /v1/analysis/methodology; docs/ANALYSIS-METHODOLOGY.md; public data: /v1/analysis/trends. | GET /v1/analysis/methodology (aipolicy's analysis methodology); public data: /v1/analysis/trends. | docs/ANALYSIS-METHODOLOGY.md |
| `signals.json` | GET /v1/analysis/methodology; docs/ANALYSIS-METHODOLOGY.md; public data: /v1/analysis/signals. | GET /v1/analysis/methodology (aipolicy's analysis methodology); public data: /v1/analysis/signals. | docs/ANALYSIS-METHODOLOGY.md |
| `search.json` | api/test/search-index.test.ts, api/test/global-search.test.ts. | Two automated tests check the search index and the global search. | api/test/search-index.test.ts; api/test/global-search.test.ts |
| `search.json` | docs/SEARCH.md §9.1, §9.3. Semantic re-ranking exists only behind an administrator switch that is off. | aipolicy's technical search documentation, sections 9.1 and 9.3. Semantic re-ranking exists only behind an administrator switch that is off. | docs/SEARCH.md §9.1, §9.3 |

Notes for the owner:

- "aipolicy's analysis methodology" and "aipolicy's technical search documentation" name the documents without their
  file names. The analysis methodology is served publicly at `GET /v1/analysis/methodology`; the search documentation
  is not published, so the Search "Source" detail names a document readers cannot open (Search is not in the launch
  build).
- Three texts headed "verbatim" lost only a file name in brackets (Governance Implementation "Rules of the codebook
  file", Research Publications rule `inclusion`, AI Research conference calendar). The API may still serve the
  Research Publications rule with "relevance.ts" in it (`api/src/modules/datasets/research-publications/definition.ts`).
- Law & Standards, detail "AI status" (shown while AI is off): only the file reference was removed. The rest
  ("Owner, 1 Dec 2026: … cannot be read from the code alone.") still reads as an editor's note on a public page; it may
  want rewording.
- Not changed: the Changelog (v1.14.28 names `reports/SEO-APPROVAL-PACK-2026-11-24.md`; history keeps its wording),
  and fields no page draws (`basis` in `glossary.json` and `plain-words.json`, `codebook.*` and `related` in the method
  files, `features.json` profile labels).

### Name: "AIPolicy News" → "aipolicy News" (owner-approved name; not DRAFT)

| Where | Old | New |
|---|---|---|
| `site/src/content/architecture.json` · `aiNote` (shown when "aiWriting" is on) | … Outside the cycle, AI drafts AIPolicy News articles and briefings … | … Outside the cycle, AI drafts aipolicy News articles and briefings … |

Other "AIPolicy News" spellings left as they are: Changelog entries (history), and editor-only fields (`_status` of
`news/ui.json`, `features.json` feature label).

## Persona review fixes (1 Dec 2026, DRAFT)

From the second persona usability review (`docs/USABILITY-REVIEW-2-2026-12-01.md`, D1–D6 and the three failures) and the
owner decision of 1 Dec 2026 on the regulation calendar. Every wording below is **DRAFT**: applied to the build so that the
pages stop contradicting themselves, not approved. Factual corrections are in the Changelog as v1.16.3 (DRAFT).

### D1. Count of databases (one source: `site/src/lib/database-count.js`, from `content/arms/databases.json` `cards`)

The count and the group list are no longer typed: the texts carry `{Count}`, `{groups}` and `{groupList}`, filled at build
time from the cards the Databases page lists (launch profile: 11 databases, 5 groups; pre-launch: 10 databases, 5 groups,
because the Bias Registry is hidden).

| Where | Old | New (as rendered in the launch profile) |
|---|---|---|
| `/databases/` H1 (`five-arms.json` `databases.title`) | Ten open databases, in four subject groups. | Eleven open databases, in five groups. |
| `/databases/` meta description (`databases.description`) | Ten open aipolicy databases in four subject groups: laws and rules, AI in government, oversight and enforcement, harm and remedy. Updated monthly. | Eleven open aipolicy databases in five groups: laws and rules, AI in government, oversight and enforcement, harm and remedy, other databases. Updated monthly. |
| `/databases/` lede (`databases.lede`) | … in one place, in four subject groups: laws and rules, AI in government, oversight and enforcement, harm and remedy. … | … in one place, in five groups: laws and rules, AI in government, oversight and enforcement, harm and remedy, other databases. … |
| `/services/` Databases card (`services.json` `arms[0].desc`) | Ten open databases in four subject groups — laws and rules, AI in government, oversight and enforcement, harm and remedy. Living databases, updated monthly. | Eleven open databases in five groups — laws and rules, AI in government, oversight and enforcement, harm and remedy, other databases. Living databases, updated monthly. |
| Texts no page renders today (`five-arms.json` `arms[0].text`, `home.json` `workCycle[0].desc`, `architecture.json` `arms[0].fallback`, `armTips.databases`, `fallback.databases`) | "Ten open databases in four subject groups: …", "Ten databases in four subject groups", "Ten open, sourced databases in four subject groups: …", "10 databases" | The number is taken out: "Open databases in subject groups: …", "Databases in subject groups", "Open, sourced databases in subject groups: …", "Databases" |

Owner choice still open: the fifth group is "Other databases" with one member, the AI Governance Implementation Database.
The IA review (`docs/architecture/IA-REVIEW-2026-12-01.md` §2.2) moves it to Research & Analysis as indicators; once that
is done the same texts read "ten … in four groups" by themselves.

### D2. Decision under appeal (`content/enforcement.json` `common.underAppealNote`, new key)

| Where | Old | New |
|---|---|---|
| Enforcement list rows, previews, the status chart and the record page, status "Decision under appeal" | Not decided. An investigation or a complaint is not a finding of wrongdoing. | Decided, under appeal. The decision is not final. |
| Publication checklist line in the admin and in the method page table (`api/src/modules/datasets/enforcement/definition.ts`, `content/methodology/enforcement.json`) | (the "Not decided…" line was listed for every not-final status) | New line `under_appeal`: Shown publicly with the note: "Decided, under appeal. The decision is not final." |

Investigations, complaints and preliminary findings keep "Not decided. …".

### D3 and D4. Two Enforcement records (data, through the correction route)

`api/data/releases/2026-12-01/accuracy-recheck/persona-review-corrections.json`, applied by the manifest step
`persona-review-corrections` (kind `accuracy-corrections`). Text that readers see:

| Record | Field | Old | New |
|---|---|---|---|
| EN-ECC1A6EF (Garante / OpenAI) | Appeal (details) | (empty) | OpenAI's opposition to the Garante's decision n. 755 of 2 November 2024 was upheld by the Tribunale di Roma, judgment n. 4153/2026, published 18 March 2026, as stated in the Garante's own notice on its press release |
| EN-ECC1A6EF | Source "ChatGPT, il Garante privacy chiude l'istruttoria…": quotation | (none) | Il provvedimento n. 755 del 2 novembre 2024 è stato temporaneamente rimosso dal sito web del Garante per la protezione dei dati personali a seguito della sentenza del Tribunale di Roma n. 4153/2026, pubbl. il 18/03/2026, con la quale è stata accolta l’opposizione proposta avverso il provvedimento del Garante |
| EN-ECC1A6EF | The same source: "supports" | The authority's findings, the EUR 15 million fine and the campaign order. | … + The procedural status (overturned): a notice the Garante added at the top of this press release states that the Tribunale di Roma, by judgment n. 4153/2026 published on 18 March 2026, upheld the opposition against decision n. 755 of 2 November 2024, and that the decision was temporarily removed from the Garante's website. The notice is quoted here; the judgment itself was not read. |
| EN-ECC1A6EF | Status | Overturned or annulled | unchanged (the official notice confirms it) |
| EN-E602BCA1 (European Commission / X, Grok) | Country | Ireland | European Union |
| EN-E602BCA1 | Summary (fixed sentence template) | … concerning X (Ireland), about “Grok”. … | … concerning X (European Union), about “Grok”. … |
| EN-E602BCA1 | Source "Press release IP/26/203": "supports" | Date basis: Opened 2026-01-26, … | … + Country: EU. The source’s words: “The European Commission has launched a new formal investigation against X under the Digital Services Act (DSA).” Jurisdiction: the authority is the European Commission, so the action is filed under the European Union (the tracker places an action by the jurisdiction of the authority or court, not by the respondent's seat). |

### D5. Scope figure

| Where | Old | New |
|---|---|---|
| `/how-we-verify/` (`content/how-we-verify.json`) | Coverage is “100+ jurisdictions in scope”, not every country. | Coverage is “110+ jurisdictions in scope”, not every country. |

"110+" is the owner's figure of 25 Nov 2026 (DECISIONS.md, "Scope figure 110+ everywhere"); the jurisdiction list of the
database holds 199 entries, so the figure is a floor. CLAUDE.md rule 2 still prints "100+": the owner may want to update it.

### D6. Frontier AI observatory, "Releases with disclosure checked" (API `trackers/registry.ts`; method page; codebooks)

| Where | Old | New |
|---|---|---|
| Figure note | Releases whose developer's published materials a person has checked for the disclosure items. | Releases whose developer's published materials have been checked for the disclosure items. The releases of the first release were checked by an independent AI check against the developer's official materials, not read one by one by a person; later additions are checked by a person. |
| Tracker "Disclosure", inclusion rule | Major model releases of the model tracker whose disclosure a person has checked: at least the latest flagship release of each developer in the tracker; more as reviewers check them. | Major model releases of the model tracker whose disclosure has been checked (first release: by an independent AI check against the developer's official materials; later additions: by a person): at least the latest flagship release of each developer in the tracker; more as they are checked. |

Basis: all 10 published releases carry the approval basis `first_release_ai_checked` in the integrated database.

### Regulation calendar deleted (owner, 1 Dec 2026)

Removed with the page `/intelligence-hub/calendar/`: the Hub menu entries "Calendar" and "Calendar of dates", the whole
`calendar` block of `content/hub/ui.json` (title "AI regulation calendar", lede, filters, kinds, the "No dates are recorded
yet" panel), the "Calendar" box of `content/plain-words.json`, and the glossary's "appears on: Calendar" for *Application
date* and *Entry into force* (`docs/WORDING-PACK-GLOSSARY.md` still lists that box; it no longer exists).

| Where | Old | New |
|---|---|---|
| `/research/`, "More analysis in the Intelligence Hub" (`content/arms/analysis.json` `moreNote`) | Country profiles, the world map, the calendar of dates, coverage and governance indicators keep their pages in the Intelligence Hub. | Country profiles, the world map, coverage and governance indicators keep their pages in the Intelligence Hub. |

### "Sign in to follow [country]" (`content/hub/ui.json` `country.followDone`, new)

| Where | Old | New |
|---|---|---|
| Country page, after coming back from the sign-in with the follow completed | (nothing: the follow was lost) | You now follow {name}. |

## Bias Registry: statistics count reviewed reports only (1 Dec 2026, DRAFT)

Owner decision of 1 Dec 2026 (`docs/architecture/DECISIONS.md`, "Bias Registry statistics count reviewed reports only",
with D6): a report is in the public statistics only when its author agreed to an aggregated summary, it is not declined
or merged, **a reviewer has saved a coding for it**, and that coding is not "Not credible". A report a reviewer coded
"Not verified" counts; a report nobody has coded yet does not. The rule is one database view, `registry_public_reports`
(migration 371), read by the statistics, the Registry pulse, the dataset catalogue and the coverage page. The thresholds
(50 reports, no count below 10) are unchanged and now apply to coded reports.

Changed in `site/src/content/methodology.json`, block `registryAsBuilt` (already DRAFT, see "Truth fixes" 1):

| Key | Old (DRAFT of the truth fixes) | New (DRAFT) |
|---|---|---|
| `stages[5].desc` (stage 06, "Counted") | Only aggregate statistics are published: never a single report, its text or the name of an organisation. A report is counted when its author agreed to an anonymised, aggregated summary, unless a reviewer has declined it, combined it with another report or coded it "Not credible". Nothing is published until 50 reports qualify, and any count below 10 is withheld. | Only aggregate statistics are published: never a single report, its text or the name of an organisation. A report is counted only after a reviewer has coded it, and not if the reviewer coded it "Not credible". Its author must have agreed to an anonymised, aggregated summary. Reports that are declined or combined with another report are not counted. Nothing is published until 50 reports qualify, and any count below 10 is withheld. |
| `levelsIntro` (section 03), third sentence | A code has one effect on what is published: reports coded "Not credible" are left out of the statistics. | A code has two effects on what is published: a report is counted only once a reviewer has recorded a code for it, and reports coded "Not credible" are left out of the statistics. |
| `levels[0].desc` (code 1, "Not verified") | Every report starts here. No reviewer has recorded an assessment yet. | Every report starts here. Until a reviewer records a code, the report is not counted. A reviewer who has read the report can also leave it at this code; it is then counted. |

**Applied on 1 Dec 2026 (DRAFT, owner-decided rule; S3 engineer)** in `site/src/content/arms/registry.json` (both DRAFT texts of the
truth fixes), and `steps[2].detail` gains "a report the reviewer leaves at \"Not verified\" is counted" (decision D6); `docs/REGISTRY.md` §4 follows the rule:

| Key | Old text | New text (DRAFT, applied) |
|---|---|---|
| `capabilities[3].detail`, last sentence | A report whose author agreed to an aggregated summary is counted in the published statistics unless a reviewer declines it, combines it with another report or codes it "Not credible". | A report is counted in the published statistics only after a reviewer has coded it, and not if the reviewer coded it "Not credible". Reports that are declined or combined with another report are not counted. |
| `steps[2].desc` | A reviewer records how far each report is verified. Reports coded "Not credible" are left out of the published statistics. | A reviewer records how far each report is verified. A report is counted only after that, and not if it was coded "Not credible". |

Still to follow the rule: `docs/codebooks/bias-registry.md` (regenerate through `api/scripts/codebooks/`). The admin page "Public statistics" already states the rule and shows two figures, "in the
public statistics" and "received and not yet coded".

A dated Changelog entry is needed when the owner approves (CLAUDE.md rule 7): the statistics now count reviewed reports
only.

## After approval

A dated Changelog entry for the launch (CLAUDE.md rule 7) and the removal of the `_launch_wording` and `_truth_fixes`
DRAFT notes. The truth fixes that change an approved claim (methodology sections 02–03, the `/auth/` intro, the API
page, the app page) each need their own line in that entry.


## Home restructure (owner, 2 Dec 2026)

The layout changes are the owner's own instructions (no DRAFT needed for layout). New wording is limited to the two
action labels below, taken from the owner's words; they are DRAFT until approved. No approved text was deleted:
sections that left the home page were moved, with their wording, as listed.

### New strings (DRAFT) — `content/home-design.json` `heroFilm`

| Where | Text | Leads to |
|---|---|---|
| Home hero, under the film | Download the app | `/get-app/` |
| Home hero, under the film | Subscribe | `/pricing/` while plans are listed (launch build); else the aipolicy monthly sign-up (`/newsletter/#subscribe`) while it operates; else not shown (prelaunch build) |

Reused unchanged (already in `content/home-design.json` `film`): the play button reads "Watch: aipolicy in two and a
half minutes"; the monitor's chin reads "2:29 · text and music · captions"; the switch reads "Full film · 2½ minutes" /
"Short version · 60 seconds".

### What moved

| Section | Before | Now |
|---|---|---|
| Intro film | small "Watch: aipolicy in two and a half minutes" card under the hero buttons (dialog player) | plays in the hero, in a drawn monitor (`components/home/HeroFilm.astro`). The card is gone from Home; About and Press keep it. |
| Compact architecture drawing ("How aipolicy is built, as a drawing of a building") | hero, right column | removed from the hero only. The drawing stays on Home as the expanded "How aipolicy is built" section (`#built`) and on About (`#how-aipolicy-is-built`); "See how aipolicy is built ↓" in the hero still points to `#built`. The figure label `hero.figure` is kept in the JSON, unused. |
| Four arms, one record | last section | first after the hero; each card opens its arm page (hover/focus state in the arm's colour) |
| One key question per observatory (`live.multiples`) | Home, inside "What is new" | `/observatories/`, below "The six observatories" (`components/arms/ObsKeyQuestions.jsx`); wording unchanged |
| Start here — "What brings you here?" | second section | last section |

Home order now: hero (film) → Four arms, one record → In plain words → Why aipolicy → How aipolicy is built → What is
new → Start here ("What brings you here?"). The app home is unchanged (the app has no film by design).

### Index cards (owner, 2 Dec 2026)

No wording change. The database cards (`/databases/`), the observatory cards (`/observatories/`) and the arm index
cards (`/research/`, `/publications/`, Analysis tools) open their main page from anywhere on the card, with a red
hover/focus state; their descriptions are no longer justified (left-aligned, no wide word gaps).

## Ask aipolicy chat (owner, 2 Dec 2026)

DRAFT, not approved. Owner decision of 2 Dec 2026 (docs/architecture/DECISIONS.md): Ask aipolicy as a full chat, and one
free question per free account; a daily overall cap on free questions. CLAUDE.md rule 4 still reads "paying subscribers
only": its new wording is for the owner to approve. Visible only in builds where Ask operates (`launch` profile).

### Changed strings (old → new)

| File, key | Old | New |
|---|---|---|
| `content/pricing.json` `ask.text` | Ask aipolicy, the research assistant, is available to paying subscribers. It answers from the published records, with a source for every statement. | Ask aipolicy, the research assistant, answers from the published records, with a source for every statement. One free question with a free account; after that, Ask aipolicy is for paying subscribers. |
| `content/research-assistant.json` `notice` | This guided research page is free to use. It works from published records only, maps your words with written keyword rules (no AI), and never adds records or sources of its own. The Ask aipolicy chat is available only to paying subscribers. | This guided research page is free to use. It works from published records only, maps your words with written keyword rules (no AI), and never adds records or sources of its own. The Ask aipolicy chat answers one free question with a free account; after that, it is for paying subscribers. |
| `content/hub/ui.json` `ask.notice` | Ask aipolicy is available only to paying subscribers. Check every answer against the sources it cites. | Ask aipolicy answers one free question with a free account; after that, it is for paying subscribers. Check every answer against the sources it cites. |
| `content/hub/ui.json` `landing.inBuild` | E-mail alerts (daily or weekly) and Ask aipolicy: research assistant are available. Ask aipolicy is for paying subscribers only. | E-mail alerts (daily or weekly) and Ask aipolicy: research assistant are available. Ask aipolicy answers one free question with a free account; after that, it is for paying subscribers. |
| `content/architecture.json` `diagram label (Ask aipolicy)` | Ask aipolicy, for paying subscribers | Ask aipolicy: one free question, then for subscribers |
| `content/architecture.json` `Ask aipolicy text` | The research assistant answers from the published records, with a source for every statement. For paying subscribers only. | The research assistant answers from the published records, with a source for every statement. One free question with a free account; after that, for paying subscribers. |
| `content/arms/analysis.json` `ask.text` | Ask a research question of the published records, with a source for every statement. For paying subscribers. | Ask a research question of the published records, with a source for every statement. Your first question is free with a free account. |
| `content/arms/five-arms.json` `ask.text` | Ask aipolicy is a research assistant. It answers from the published records, with a source for every statement, for paying subscribers. | Ask aipolicy is a research assistant. It answers from the published records, with a source for every statement. One free question with a free account; after that, for paying subscribers. |
| `content/arms/five-arms.json` `ask.note` | Ask aipolicy is for paying subscribers. Without a subscription, the guided research page works from the same published records without AI. | Ask aipolicy answers one free question with a free account; after that, it is for paying subscribers. The guided research page works from the same published records without AI. |
| `content/pricing.json` `notes` (new item) | — | One free question with a free account: Ask aipolicy answers it in full. After that, Ask aipolicy is part of the paid plans. |
| `content/privacy.json` `askChat` (new paragraph under Reader accounts, shown only while Ask operates) | — | **Ask aipolicy.** When you ask Ask aipolicy a question, we do not store the question or the answer. We record, for your account, that its one free question has been used and on which day, and, for each answered question, the date, the number of records shown and the AI cost, so that the free question and the subscription allowance can be counted. Your conversations are kept only in your browser's local storage on that device, under a code derived from your account, and you can delete each one in the chat. Deleting your account deletes these records; the AI cost ledger keeps only the amounts, under an account number that no longer leads to anyone. |
| `pages/ask.astro` `<title>` / description (now `content/ask-chat.json` `pageTitle`, `metaDescription`) | Ask aipolicy — research assistant for subscribers / Ask aipolicy answers questions from the published aipolicy records, with a source for every statement. For paying subscribers. | Ask aipolicy — research assistant / Ask aipolicy answers questions from the published aipolicy records, with a source for every statement. One free question with a free account. |

### New strings — `content/ask-chat.json` (the chat page `/ask/`)

The "Paying subscribers only" pill, "Subscribe to ask" and the gate texts of the former box (`five-arms.json` `ask.chat.lock`, `gateTitle`, `gateText` …) no longer appear on the first view; the paywall card below appears only after the free question.

| Key | Text |
|---|---|
| `pageTitle` | Ask aipolicy — research assistant |
| `metaDescription` | Ask aipolicy answers questions from the published aipolicy records, with a source for every statement. One free question with a free account. |
| `title` | Ask aipolicy |
| `subtitle` | Research assistant · answers only from published records |
| `intro` | Ask about AI laws, cases, enforcement or public-sector algorithms. Every statement in an answer links to the published record it comes from. |
| `freeHint` | Your first question is free with a free account. |
| `tryAsking` | Try asking |
| `newChat` | New chat |
| `history` | Conversations |
| `historyEmpty` | Your conversations appear here. |
| `historyNote` | Conversations are kept in this browser only, for your account. They are not stored on our servers. |
| `historySignedOut` | Sign in to keep your conversations on this device. |
| `deleteChat` | Delete conversation |
| `openMenu` | Show conversations |
| `closeMenu` | Hide conversations |
| `untitled` | New conversation |
| `today` | Today |
| `earlier` | Earlier |
| `you` | You |
| `assistant` | Ask aipolicy |
| `label` | Your question |
| `placeholder` | Ask a research question |
| `send` | Send |
| `keys` | Enter to send · Shift+Enter for a new line |
| `disclaimer` | Answers come from the published records only. Check each statement against its source. |
| `thinking` | Searching the published records… |
| `copy` | Copy answer |
| `copied` | Copied |
| `sources` | Sources |
| `showSources` | Show sources ({n}) |
| `hideSources` | Hide sources |
| `sourceChip` | Source {n}: {title} |
| `tooShort` | Please write a question of at least 8 characters. |
| `aiOff.title` | Answers start when the service opens |
| `aiOff.text` | AI answers are switched off at present, so Ask aipolicy cannot answer yet. Your free question stays unused. Meanwhile, the guided research page searches the same published records without AI. |
| `signIn.title` | Sign in to ask your free question |
| `signIn.text` | Every free account gets one question with a full answer. Enter your e-mail address and we send you a sign-in link; it brings you back here with your question. |
| `signIn.email` | E-mail address |
| `signIn.submit` | Send sign-in link |
| `signIn.sending` | Sending… |
| `signIn.sent` | Check your inbox: the link brings you back to this chat with your question. |
| `signIn.failed` | The sign-in link could not be sent. Please check the address and try again. |
| `signIn.notSent` | Your question has not been sent anywhere yet. |
| `paywall.title` | Ask aipolicy continues for paying subscribers |
| `paywall.text` | You have used the free question of your account. With a subscription you keep asking research questions, each answered from the published records with a source for every statement. |
| `paywall.plan` | {name}: {price} {interval} |
| `paywall.planFallback` | See the plans and prices |
| `paywall.subscribe` | Subscribe |
| `paywall.subscribeHref` | /pricing/ |
| `paywall.guided` | Without a subscription, the guided research page searches the same published records without AI. |
| `paywall.notSent` | Your question has not been sent anywhere. |
| `paywall.noPlanTitle` | Ask aipolicy continues for paying subscribers |
| `paywall.noPlanText` | You have used the free question of your account. No plan is on sale at the moment. The guided research page searches the same published records without AI. |
| `cap.title` | Free questions are used up for today — try again tomorrow, or subscribe. |
| `cap.text` | A limited number of free questions is answered each day. Your free question stays unused. |
| `interval.month` | per month |
| `interval.year` | per year |

Server message (API, `free_daily_cap`): "Free questions are used up for today — try again tomorrow, or subscribe." (the same sentence as `cap.title`).

### Proposed Changelog entry (not added to `content/changelog.json`)

CLAUDE.md rule 7 asks for a dated Changelog entry when a claim changes ("for paying subscribers only" → one free
question). The Changelog page is shown in both profiles and its entries have no `liveWhen`, so an entry about Ask would
appear in a `prelaunch` build where Ask is hidden. Proposed text, to add on the launch day (owner to approve):
"Ask aipolicy: one free question with a free account. Every free account can ask Ask aipolicy one question and gets a
full answer with its sources; after that, Ask aipolicy is for paying subscribers. A daily limit on free questions keeps
the AI cost within budget. The chat now keeps your conversations in your browser."


## Full explorer (owner, 2 Dec 2026)

DRAFT, not approved. Owner request of 2 Dec 2026: "when I go to a dataset, I do not have the option to fully open and well
interact with a dataset or observatory. Improve this." One shared full explorer for every database and observatory
(`site/src/components/explorer/`), with the owner rule "Show what exists first" (2 Dec 2026, docs/architecture/DECISIONS.md).
All new wording is in `site/src/content/explorer.json`; the sentences below are DRAFT. Interface labels (`ui`, `tabs`,
`columns`) are UI and listed for completeness only.

### New sentences (DRAFT) — `content/explorer.json` `text`

| Key | Text |
|---|---|
| `text.lede` | Every published record of this database: search, filter, sort and open each record with its sources. The view is in the address, so a link shows exactly what you see. |
| `text.ledeObs` | Every published item of this observatory's trackers: search, filter, sort and open each item with its source. The view is in the address, so a link shows exactly what you see. |
| `text.empty` | No published record matches these filters. Remove a filter or clear them all to see every record. |
| `text.emptyDataset` | Nothing is published in this database yet. Records appear here once a person has reviewed and published them. |
| `text.offline` | The records could not be loaded just now. Please try again in a moment. |
| `text.downloadNote` | The download holds the records that match the current filters, with the licence and citation. Open to everyone, no account. |
| `text.downloadLocal` | The download holds the records that match the current filters, built from the published data on this page. |
| `text.noChartYears` | This database does not date its records by year in a way that can be counted here; choose a category instead. |
| `text.chartNote` | Counts of the records that match the current filters. Values with no record are listed below the chart, not drawn. |
| `text.zeroNote` | No record in: {list}. |
| `text.mapNote` | Where the matching records are, by country. A country without a record may simply not be covered yet. |
| `text.noMap` | These records are not tied to a single country, so there is no map view. |
| `text.citeText` | aipolicy ({year}). “{title}”. {name}, record {id}. {url} (accessed {date}). |
| `text.trackerLink` | The items of this tracker are records of a database: open them there. |
| `text.noTrackers` | This observatory has no tracker with published items yet. |
| `text.governanceNote` | Each indicator is shown on its own: there is no total, score or ranking across indicators or jurisdictions, and no chart of values. |
| `text.phoneSheet` | Choose filters, then show the results. |
| `text.emptyTracker` | Nothing is published in this tracker yet. Items appear here once a person has reviewed and published them. |

### Show what exists first (DRAFT) — `content/explorer.json` `showFirst`

Used by the explorer, the observatory tracker tables (`arms/obs/Trackers.jsx`), the commitments matrix
(`observatories/Step2Charts.jsx`) and the duties of one law (`state-duties/LawDuties.jsx`).

| Key | Text |
|---|---|
| `showFirst.notYet` | Not yet assessed ({n}) |
| `showFirst.notYetChecked` | Not yet checked ({n}) |
| `showFirst.showAll` | Show all ({n}) |
| `showFirst.showFewer` | Show fewer |
| `showFirst.sortLabel` | Order |
| `showFirst.evidenceFirst` | Evidence first |
| `showFirst.alphabetical` | A–Z |
| `showFirst.statusFirst` | Status first |
| `showFirst.articleOrder` | Article order |
| `showFirst.noPromise` | · no promise under this instrument (not applicable) |
| `showFirst.summary` | {parts} |
| `showFirst.rule` | Rows with public evidence come first; rows not yet assessed are listed last. |
| `showFirst.notApplicable` | Not applicable |

### Interface labels (UI)

`ui`: "Explore all records", "Open full explorer", "Close explorer", "Fullscreen", "Exit fullscreen", "Search", "Filters", "Clear all", "Show results", "Columns", "Download", "CSV", "JSON", "Table", "Chart", "Map", "Views", "Sort", "Rows", "Comfortable", "Compact", "Per page", "Previous page", "Next page", "Page {p} of {n}", "{shown} of {total} records", "1 record", "{total} records", "Loading…", "Years", "From", "To", "Any", "Show {n} more", "Show fewer", "By year", "By", "Records", "Copy link", "Link copied", "Cite this", "Copy citation", "Permalink", "Open full page", "Sources", "Quoted passage", "Related records", "All fields", "Close record", "Record", "Tracker", "Search {name}", "Show all ({n})", "Evidence first", "A–Z", "Remove filter". `tabs` (observatory pages): "Observatory sections", "Overview", "Explore records", "Trackers", "Method". Column names reuse the databases' own field labels from the API.

### Where it appears

| Place | Change |
|---|---|
| Every database page (12: Law & Standards, Enforcement, Evaluations, Impact Assessments, Standards Implementation, Accountability, Algorithm Register, Incident Map, Governance Implementation, Research Publications, AI Law Provision Matrix, Duties on the state) | a strip with `text.lede` and the button "Explore all records →", which opens the full explorer over the whole window (`?fx=1`) |
| `/databases/` cards | "Explore all records →" first; "Browse records →" stays, as a secondary button |
| `/observatories/` cards | "Explore all records →" (opens the observatory's Explore records tab) |
| Each observatory page | four tabs: Overview, Explore records, Trackers, Method; the Explore records tab leads with `text.ledeObs` |
| Commitments matrix (AI Safety) | the summary line leads with what exists ("5 done · 33 not yet assessed"); order control "Evidence first / A–Z"; rows not yet assessed last, under "Not yet assessed (n)", folded after three with "Show all (n)"; the key `showFirst.noPromise` says that "·" means not applicable; the table view writes "Not applicable" instead of "—" |
| Duties of one law | order control "Status first / Article order" (default Status first) |

### Changed strings (old → new, DRAFT) — the commitments matrix's written order

| File, key | Old | New |
|---|---|---|
| `api/src/modules/observatories/trackers/safety-geopolitics.ts` `commitments_matrix.rule` and `site/src/content/methodology/ai-safety.json` (same sentence) | Rows in alphabetical order. | Rows with public evidence of delivery first, then the other stated states; rows not yet assessed last; alphabetical within each group (an A–Z order is one click away). |
| `site/src/content/methodology/ai-safety.json` (the chart's rule line) | Rows are in name order. | Rows with public evidence first, rows not yet assessed last, name order within (A–Z on request). |

- Moved (owner, 2 Dec 2026): "On the record this month — What is new, and what it shows" from the home page to the bottom of /news/ (no wording change).
- Film labels (owner, 2 Dec 2026): "in two and a half minutes" → "in two minutes"; "Full film · 2½ minutes" → "Full film · 2 minutes" (approved by the owner).

## Pricing hidden (owner, 2 Dec 2026)

Owner: "delete the pricing category, I do not need it for now." The Pricing page (`/pricing/`) is hidden in every build profile by a new feature switch `pricingPage` (site/src/content/features.json); the page code and `content/pricing.json` stay, so it can come back. Paid subscriptions still operate at launch, so nothing below says plans are gone: links that led to the Pricing page now lead to a page that exists.

### New string (DRAFT) — `content/ask-chat.json` `paywall`

| Key | Text | Where |
|---|---|---|
| `paywall.contact` | Ask about a subscription | Ask aipolicy (`/ask/`): the button of the paywall card ("Ask aipolicy continues for paying subscribers") and of the daily-cap card, leading to `/contact/` (replaces "Subscribe" → `/pricing/`). The account page has no checkout of its own (checkout starts only on the Pricing page), so the button goes to the contact page. |

### Removed while the page is hidden (no new wording)

| Place | Before | Now |
|---|---|---|
| Ask aipolicy paywall card | "See the plans and prices" when no price could be read | left out; the plan's name and price still show when the API returns one |
| aipolicy menu (header) and the app's More page | "Pricing" → `/pricing/` | not shown |
| Account page, "Your plan" | "See plans" → `/pricing/` | not shown (the section appears for readers who hold a plan, a licence seat or a paid feature, or arrive from a checkout or licence link) |
| Home, "Subscribe" under the film | → `/pricing/` | → `/newsletter/#subscribe` (aipolicy monthly sign-up) at launch; not shown before launch, as before |
| Sitemap | (the page was noindex and unlisted before launch) | the page is not in the build; `/pricing/` forwards to `/` (302) |
- Home hero line (owner, 2 Dec 2026, approved): "aipolicy is the independent record of how AI is governed — and how AI is changing — with every fact linked to its source." → "aipolicy: Know the rules. Watch the risks. Read the evidence. Follow the news."
- Blueprint title block (owner, 2 Dec 2026, "make it clearer"): SECTION A–A → OVERVIEW; NOT TO SCALE → SIMPLIFIED: SIZES ARE NOT TO SCALE; COUNTS FROM THE API → NUMBERS FROM THE LIVE RECORDS; REV {date} → UPDATED {date}; step key "Section A–A" → "Overview".
- Footer blurb (lead under the owner's delegation, 2 Dec 2026): "aipolicy is the independent record of how AI is governed — and how AI is changing — with every fact linked to its source. Based in Bern, Switzerland." → "aipolicy: Know the rules. Watch the risks. Read the evidence. Follow the news. An independent, sourced record, based in Bern, Switzerland."
- Typo fix, polish pass (lead under the owner's delegation, 2 Dec 2026; docs/POLISH-PASS-2026-12-02.md): the link label "Report AI Bias" → "Report AI bias", so it is written as everywhere else on the site (header button, Bias Registry pages, phone menu). Two places: the footer's Resources column (`content/navigation.json`) and the Contact page (`components/ContactPage.jsx`). No other wording changed in the pass; the observatory page breadcrumb now ends with the observatory's own name (its existing title, no new text).

## UX review and app parity (lead under the owner's delegation, 2 Dec 2026; DRAFT)

Details: docs/UX-REVIEW-AND-PARITY-2026-12-02.md. No new sentence was written: every label below is the website's own,
reused in a new place. Listed so the owner can see what moved and approve or reverse it.

| Place | Before | Now (DRAFT) |
|---|---|---|
| App tab bar (`content/app.json` `tabs`) | Home · Databases · AI News (centre mark) · Research · More | Databases · Observatories · Home (centre mark) · Research · AI News |
| App header, every screen (`components/Header.astro`) | (More was a tab) | a "More" button (⋯, label "More") at the top right |
| App More page, first group "The four arms" | Databases, Observatories, Research & Analysis, Ask aipolicy, News & Publications, Advisory | the four arms only; Ask aipolicy moves to "Take part", Advisory to "About" |
| App More page, links added (website menu and footer labels) | — | Read: "What changed this month", "Publications", "Country pages", "Glossary"; About: "How aipolicy is built", "How we verify", "Advisory" |
| App home (`components/AppHome.jsx`) | eyebrow "AI Accountability & Policy Intelligence", kinetic title, stat strip (110+ / 4 / CH), "Four arms, one purpose: fair AI for all." with four tiles | the website home's wording in the website's order: title, hero line, "Explore Databases", "Explore Observatories", "Ask aipolicy" (header button label), "Four arms, one record" with each arm's three links and "All …", "See how aipolicy is built", "Four things you can check for yourself", "What brings you here?" with the six doors, the Advisory row |
| App AI News, Top tab | — | "On the record this month" and the "New study" item, as on the website's /news/ |
| AI Law Provision Matrix, cell panel (website and app) | — | button "Copy citation" (the explorer's label); copies "aipolicy ({year}). “{law}, {articles}: {provision}”. AI Law Provision Matrix, record {law~provision}. {link} (accessed {date})." (the explorer's citation format) |
| App manifest `description` (install prompts) | "A Swiss-based research project on AI accountability — audits, research, intelligence and a global incident registry." (claimed a registry that is not open, rule 1) | the home page's meta description: "aipolicy is a global platform for AI governance, alignment and research, with open, sourced databases on AI law, AI incidents and public-sector AI, updated monthly." |
| App manifest shortcuts (long-press on the icon) | "Report AI Bias" or "Databases" | "Report AI bias" (while it operates), "Databases", "Observatories", "Research & Analysis", "AI News" |

## App redesign, 2 Dec 2026

Owner request of 2 Dec 2026 ("I want 2 buttons on the left, two on the right and the middle button … a minimalist
option which shows about us, contact, advisory"). Details: docs/APP-REDESIGN-2026-12-02.md. No new sentence was
written. Owner-approved labels: the tab names Research, Databases (owner confirmed the website's label instead of
"Datasets"), Home, Observatories, News, and About, Contact, Advisory in the menu. Everything else below is an existing
label reused in a new place, and is DRAFT until the owner confirms the placement.

| Place | Before | Now |
|---|---|---|
| App tab bar (`content/app.json` `tabs`) | Databases · Observatories · Home (centre) · Research · AI News | Research · Databases · **Home** (centre) · Observatories · News (owner) |
| App top bar, right | Search (icon), account (icon), More (⋯) | account (icon, "Login / Sign up", only while accounts operate) and the menu (⋯) |
| Menu button and sheet, for screen readers | "More" | "Menu" (the news site's own label, `content/news/ui.json`), close button "Close" (the matrix panel's label) — DRAFT |
| Menu sheet, first rows | (More page: eight groups) | About · Contact · Advisory (owner) |
| Menu sheet, folded groups | "The four arms", "Take part", "Read", "About", "Help and legal" | "Take part", "Read", "Initiative" (the website footer's column title, for the pages that were under "About"), "Help and legal" — DRAFT. "The four arms" is not repeated (they are the tabs); "Publications" is on the News tab's switch |
| Back button | arrow only | arrow and the name of the tab it returns to (a tab name), or "Back" (`app.back`) |
| App home | hero buttons "Explore Databases", "Explore Observatories", "Ask aipolicy"; each arm card with three links and "All …" | two action buttons "Ask aipolicy" and "Report AI bias" (each only while it operates); the four arms as tiles (name, "Live", one line); the six doors; the four checks; "See how aipolicy is built"; "Advisory: independent analysis on request" — all the website home's own words. The "Explore …" buttons and the arms' sub-links are not on the app home (the tabs open the same pages) — DRAFT |
| App manifest shortcuts (long-press on the icon) | "Report AI bias", "Databases", "Observatories", "Research & Analysis", "AI News" | "Ask aipolicy" and "Report AI bias" (each only while it operates), then the tabs in order: "Research", "Databases" (four at most) — DRAFT |

Presentation only (no wording changes, app only): the arm's number-and-name line above a landing page's title and the
text breadcrumbs ("Databases / AI Law Provision Matrix") are not shown in the app (the top bar shows them); an arm
landing page's summary shows three lines and opens fully with a tap; the Databases tab lists the databases before the
overview figures and map.
