# Wording pack — usability wave A (1 Dec 2026)

**Status: DRAFT — nothing here is approved.** Every new or changed public sentence from the usability fixes of
`docs/USABILITY-REVIEW-2026-12-01.md` is listed old → new, with the content file that holds it. Each file also carries a
`_usability…` note marking the change as DRAFT. Fix numbers refer to the review's Fixes list.

Approve, reject or rewrite line by line. Once approved, the substantive changes to claims (sections 3, 4 and 5) need a
dated Changelog entry (CLAUDE.md rule 7); a proposed entry is at the end.

## 1. Header and menu (fixes 2, 4, 10) — `site/src/content/navigation.json`

| Where | Old | New |
|---|---|---|
| Header (desktop) and phone bar | — (no search, no report link in the header) | Search icon, accessible name **"Search"** → /search/ |
| Header (desktop), phone bar and phone menu | — ("Report AI Bias" only in the footer) | **"Report AI bias"** → /report-bias/ (label reused from the existing buttons) |
| Phone menu | Login / Sign up · Ask aipolicy | **Search** · Login / Sign up · **Report AI bias** · Ask aipolicy |
| Menu items Observatories, News & Publications | no status | **"In build"** mark (visible in the phone menu; on desktop read by screen readers as "(In build)") — the same status words as the Home tiles |

## 2. Privacy notice on phones (fix 25) — `site/src/layouts/BaseLayout.astro`

No new words. On screens ≤ 600 px the notice shows only its first sentence and the link:
"This site sets no tracking cookies. How we count visits", with the two buttons on one row. The second sentence
("We count visits anonymously on our own server, without storing anything on your device or identifying you.") stays on
wider screens and on the privacy page behind the link. Please confirm this is acceptable.

## 3. Bias Registry in build (fix 6)

`site/src/content/arms/registry.json`

| Key | Old | New |
|---|---|---|
| header.kicker | Verified incident registry | Incident registry |
| header.badge | — | In build |
| header.intro | A confidential reporting platform for individuals who have experienced unequal treatment, discrimination or other harms from AI systems. Reporters may seek advice and support. The structured database enables pattern detection, trend analysis and risk forecasting for researchers, regulators and the public. | A confidential reporting platform, in build, for individuals who have experienced unequal treatment, discrimination or other harms from AI systems. Reporters will be able to ask for advice and support. The structured database is designed for pattern detection, trend analysis and risk forecasting for researchers, regulators and the public. |
| capabilities 02 detail | Reporters who ask for help are routed, confidentially, to vetted legal-aid organisations, advocacy groups or regulators relevant to their sector and jurisdiction — aipolicy never shares contact details without explicit, separately-recorded consent. | Reporters who ask for help are planned to be routed, confidentially, to vetted legal-aid organisations, advocacy groups or regulators relevant to their sector and jurisdiction — aipolicy will never share contact details without explicit, separately-recorded consent. |
| capabilities 04 detail | A trained reviewer checks each submission for internal consistency and plausibility before it enters the public, anonymised dataset — filtering noise without ever requiring identifying documentation from the reporter. | A trained reviewer will check each submission for internal consistency and plausibility before it enters the public, anonymised dataset — filtering noise without ever requiring identifying documentation from the reporter. |
| capabilities 05 detail | Once enough verified reports accumulate in a sector or region, statistical pattern-detection flags clusters that may indicate a systemic issue with a specific vendor, algorithm or policy — often before any regulator or journalist has noticed. | Once enough verified reports accumulate in a sector or region, statistical pattern detection is designed to flag clusters that may indicate a systemic issue with a specific vendor, algorithm or policy. |
| steps 02 detail | A trained reviewer assesses each submission for internal consistency and completeness within 48 hours; if clarification is needed and the reporter opted into contact, questions are handled through an encrypted, confidential channel. | A trained reviewer will assess each submission for internal consistency and completeness; if clarification is needed and the reporter opted into contact, questions will be handled through an encrypted, confidential channel. (The "within 48 hours" promise is removed.) |
| steps 03 detail | Before any report enters the public dataset, it undergoes independent verification … | Before any report enters the public dataset, it will undergo independent verification … (rest unchanged) |
| workstreams[0].detail | Every incident here has passed independent verification for internal consistency before publication, and is stripped of any identifying detail — … | Every incident here will have passed independent verification for internal consistency before publication, and will be stripped of any identifying detail — … (rest unchanged) |

`site/src/content/arms/databases.json` — biasRegistry.kicker: "Database · In development" → "Database · In build".

`site/src/content/survey/report-instrument.json` (copied to `api/instrument/`, as `npm run sync-instrument` does)

| Key | Old | New |
|---|---|---|
| ui.inBuild (new, shown under the form's introduction) | — | In build: the aipolicy Bias Registry is not open yet. Replies, help from support organisations and published statistics will start when it opens. |
| ui.helpNote | We reply in your report's private message box. You open it with your reference ID — no e-mail or phone number needed. | When the registry opens, we will reply in your report's private message box. You open it with your reference ID — no e-mail or phone number needed. |
| ui.doneNext[0] | We check every report by hand. You can follow its progress and read any message from us on the Check your report page. | When the registry opens, every report will be checked by hand. You can follow its progress and read any message from us on the Check your report page. |

Still to look at (not changed, owner's call): the form's own lede ("Tell us. … Most people finish in about 3 minutes"),
the stats strip "3 min to file a confidential report", and the capability texts not listed above are written as if the
form were open; they are accurate about the form itself but say nothing about it being in build.

## 4. Removed sample figures and ticker (fixes 5, 7)

| Where | Removed |
|---|---|
| App home (`site/src/components/AppHome.jsx`) | The animated "aipolicy ENGINE" ticker (Bias scan · preview / Regulatory scan · preview rows, "128,940 scanned", "flagged" counters). It still runs inside the phone mock-up on /get-app/, where the owner kept it with its "illustrative preview — not live data" label. |
| Report form and the app's AI Bias tab (`site/src/components/RegistryPulse.jsx`, `site/src/content/registry-pulse.json`) | The "Bias Registry pulse" sample: 1,240 reports, 86 new, sector shares 31 % / 22 % / 14 %, "Age, in 27% of reports", "Housing … up 40%", 64 % / 71 % / 38 %. Nothing is shown until GET /v1/registry/pulse returns a live pulse; `sampleNote` is no longer used. |

## 5. Ask aipolicy while no plans are on sale (fix 8) — `site/src/content/arms/five-arms.json` `ask`

Shown only while `pricing.listed` is false; the existing texts come back unchanged once plans are listed.

| Key | Replaces | New |
|---|---|---|
| chat.gateTitleInBuild | chat.gateTitle "Answers are for subscribers" | Ask aipolicy is in build |
| chat.gateTextInBuild | chat.gateText | When it opens, Ask aipolicy will answer questions like this one for paying subscribers, with a source for every statement. Subscriptions are not open yet. Your question has not been sent anywhere. |
| chat.gateFreeInBuild | chat.gateFree | Free now: the guided research page searches the same published records, without AI. |
| noteInBuild | note | Ask aipolicy is in build and subscriptions are not open yet. The guided research page is free and works from the same published records without AI. |

Hidden while no plans are listed: the "Subscribe to ask" button (to the unlisted /pricing/) and "Already a subscriber? Sign in".
The button in the reply bubble is "Open the guided research page" (existing label `guidedLink`).

## 6. Compare jurisdictions (fix 12)

`site/src/content/arms/analysis.json` `compare`

| Key | Old | New |
|---|---|---|
| onlyDiffer | Only rows where they differ | Only rows where the counts differ |
| split (new; under a law count when any record is a state, province or city law) | — | Of these: {national} national, {subnational} state, provincial or local |

Layout only: the observatory note and the computation line ("Computed … · comparison@4 · method DRAFT · How this is counted")
now sit under a "Method" disclosure (existing label `common.method`); the "not a score or ranking" note stays visible.

API method text (`api/src/modules/analysis/definitions.ts`, JURISDICTION_RULE.law; also in docs/ANALYSIS-METHODOLOGY.md),
appended: "; a state, province or city law counts under its country and is shown with the unit its record names, and the
count says how many are national and how many subnational (comparison@4)". Each law in a cell now shows its state beside
the status ("In force · California"), taken from the record's own scope field.

## 7. Search (fix 3) — `site/src/content/search/ui.json`

| Key | Old | New |
|---|---|---|
| intro | One search across what has been published so far: Intelligence Hub records, institutions and country profiles, AI Policy News articles, aipolicy monthly editions and public research outputs. The platform is in build, so results cover only what is published today. | One search across what has been published so far: the records of every aipolicy database (AI law and standards, institutions and country profiles, enforcement and litigation, incidents, public-sector algorithms, impact assessments, evaluations and audits, standards and remedies), AI Policy News articles, aipolicy monthly editions and public research outputs. The platform is in build, so results cover only what is published today. |
| types (new groups; names = the registered dataset names) | — | AI Enforcement & Litigation Tracker / Enforcement action · AI Accountability & Remedy Database / Remedy mechanism · AI Impact Assessment Registry / Impact assessment · AI System Evaluation & Audit Database / Evaluation or audit · Standards Implementation Tracker / Standards record · AI Governance Implementation Database / Governance indicator |

Plain-word synonyms ("benefits" → welfare / social security / social assistance; "fine" → penalty / sanction; "rights" →
fundamental rights / remedy; and 12 more) are **proposed only** in migration `api/migrations/350_search_plain_word_synonyms.sql`.
They change nothing until a person approves each row in the admin (Search synonyms). They are search keys, not page text.

## 8. Incident Map ↔ Enforcement (fixes 17, 20)

`site/src/content/incident-map.json` `case`

| Key | Old | New |
|---|---|---|
| enforcementTitle (new side panel, only on a case that a tracker record names as its origin) | — | In the AI Enforcement & Litigation Tracker |
| enforcementNote | — | The court or regulator action on this matter is recorded there, with its procedural status and any sanction. |

Removed from the case banner when the banner already has a kicker ("Decided, not final", "Allegation — not a finding",
"Reported — …", "Not upheld — …"): the map group word ("Alleged or pending", "Reported", …) in the status line, so a case
never shows two different status words. Graded cases no longer show "How this record was checked" lines whose value is
"Not tried yet".

`site/src/content/dbviz.json` `record.datasetNames` (new): related records on a database record page now name the
database ("Compiled from · AI Incident Map") instead of its internal id ("Compiled from · incident-map"). Names are the
registered dataset names.

## 9. One headline figure (fix 18) — `site/src/content/arms/research.json`

| Old | New |
|---|---|
| Comparative legal analysis across the tracked jurisdictions | Comparative legal analysis across the jurisdictions in scope |

Not changed, for the owner: the headline scope figure stays **"110+ jurisdictions in scope"** (owner decision of
25 Nov 2026, "110+ everywhere"; the review and the brief for this wave suggested "100+"). The live denominator "of 199 on
the aipolicy jurisdiction list" (Databases page) and "{n} jurisdictions in scope" (Coverage, from the API: 198) sit next
to the 110+ headline; they are counts of the list, but read as a second scope figure. Decide one of: keep both, change
the headline to the live list size, or reword the denominator ("on the aipolicy jurisdiction list" only).

## 10. Arm explainers (owner decision 1 Dec 2026, databases vs observatories)

| File / key | Old | New |
|---|---|---|
| five-arms.json databases.lede (Databases page) | The aipolicy databases in one place: … | **Databases are the record of how AI is governed.** The aipolicy databases in one place: … (rest unchanged) |
| home.json page.hero.arms[Databases].text (Home tile) | Open, sourced records on AI bias, AI law and public-sector AI | Databases are the record of how AI is governed. |
| home.json page.hero.arms[Observatories].text (Home tile) | Six monitors following how AI develops | Observatories watch how AI itself, and its effects, are changing. |
| about.json arms[Databases].desc | Open, sourced databases on AI bias, AI law and public-sector AI, updated monthly. | Databases are the record of how AI is governed: open, sourced databases on AI bias, AI law and public-sector AI, updated monthly. |
| about.json arms[Observatories].desc | Six observatories, in build, that monitor frontier AI, safety, risk, geopolitics, socioeconomic impact and research. | Observatories watch how AI itself, and its effects, are changing: six observatories, in build, on frontier AI, safety, risk, geopolitics, socioeconomic impact and research. |

The menu has no descriptions, so nothing was added there.

## 11. Screen-reader-only text (fixes 23, 24)

- The Preact logo (used inside islands) now has the accessible name "aipolicy — home" (or "aipolicy" when it does not
  link home), as the Astro logo already had; screen readers no longer spell "a i policy".
- Database list pages: a visually hidden "Filters" heading (existing label) before the filters; the results count of the
  database explorers is announced as a heading.
- Enforcement list: new column "Sanction or measure" (the record page's existing label), with the amount in its own currency.

## Proposed Changelog entry (for after approval)

> **vX.Y.Z — {date}. Clearer status and easier ways in.** The Bias Registry is marked "In build" wherever it appears; the
> report form says the registry is not open yet, and no longer promises replies, help or a 48-hour review before it
> opens. The sample "Bias Registry pulse" figures and the illustrative "engine" ticker on the app's home screen were
> removed: they were labelled as samples but read as live data. Ask aipolicy says it is in build and that subscriptions
> are not open yet. "Across the tracked jurisdictions" now reads "across the jurisdictions in scope".
