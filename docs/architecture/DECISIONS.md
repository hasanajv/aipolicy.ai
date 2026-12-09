# Owner decisions log

Decisions taken by the owner (Valon Hasanaj) on the programme in `BRIEF-2026-11-18.md`. Engineers read this before
starting a milestone. Newest first.

## 2 December 2026 — Show what exists first; the full explorer

- **Home background: world map rejected; back to the subtle background (owner, 2 Dec 2026).** The owner rejected
  concept B ("The world, on the record", a dot-matrix world map on the seam between the hero and the four arms) after
  seeing it on the previews, and chose the previous subtle background again: a faint drafting grid fading out behind the
  hero, a warm light behind the film monitor, alternating paper bands, a short red section mark on each section's top
  rule, a soft glow in each arm's colour behind the arm cards and a faint paper grain (`site/src/styles/home-bg.css`,
  CSS only, no motion). The hero's extra bottom padding for the map is gone; the fluid hero sizing of
  docs/SIZING-AUDIT-2026-12-02.md and the section order ("Home order" below) stay. The map's SVGs and their generator
  script were removed from the repository; the four concepts remain only in the working folder `bgconcepts/concepts/`.
  The live previews were reverted by republishing the publish9 bundle; the source builds to the same output.
- **Home background: concept B, world map (owner, 2 Dec 2026; superseded the same day, see above).** The drafting-grid
  background was set aside ("something more creative") and, of four concepts, the owner chose B: a dot-matrix world
  map on the seam between the hero and the four arms (red = a country with a national law of its own coded in the AI
  Law Provision Matrix, the United States in a lighter red, dark = EU member states), with more bottom padding on the
  hero for it. Rejected later that day.
- **Show what exists first (owner, 2 Dec 2026).** In every table, matrix, list and chart, rows or items with real content
  (Done, Partly, values, records) come first and empty ones ("Not yet assessed", "Not yet checked", "—", no data, zero)
  go lower: the reader must never get the impression that a dataset is empty. Default order: rows with the most decided
  or evidenced cells first, then by strength of evidence (Done > Partly > other stated states), alphabetical as the
  tiebreak within a group; empty rows last, under a quiet separator ("Not yet assessed (n)"), folded after a few rows
  with "Show all"; a visible sort control keeps the alphabetical order available. Summary figures lead with what exists
  ("5 done · 9 not yet assessed"). "—" is told apart from "Not yet assessed": where "—" means not applicable, a legend
  says so. Applied to: the observatory tracker tables (API `sort=content`, a tier, never a count or a score: Done, Partly,
  other, not yet assessed), the commitments matrix, the duties on the state (done, partly and "as reported" first; then
  no official notice found; not yet due next; "Not yet checked" last), the explorer's default sorts, facet and country
  lists (values with records first, by count), and charts (bars with values first; zero categories listed in a note,
  not drawn). Not applied where the order is a fixed codebook order (the provision rows of the Provision Matrix; every
  law in it is coded, so no law column is empty) or a written "never ordered by value" rule (the Governance
  Implementation jurisdictions, listed by name).
- **Full explorer (owner, 2 Dec 2026: "fully open and well interact with a dataset or observatory").** One shared explorer
  for every database and observatory (`site/src/components/explorer/`): whole-window mode with a fullscreen toggle and
  Esc, search, faceted filters with counts and "Clear all", a sortable table with a column chooser, a chart and a map
  view, a record side panel (all fields, sources with quotes, related records, Cite this, permalink; the record page
  stays "Open full page"), the whole view in the address, and downloads of the filtered result (open, no account).
  Observatory pages get four tabs: Overview, Explore records, Trackers, Method. API additions: Law & Standards
  `year_from`/`year_to` (list and exports) and `facets=1`; tracker `sort=content` and filters on the tracker open data
  (`/data`). Wording DRAFT: docs/WORDING-PACK-LAUNCH.md, "Full explorer (owner, 2 Dec 2026)".

## 24 November 2026
- **Approval pack (reports/OWNER-APPROVALS-2026-11-24.md): owner chose "All recommended".** Every item is approved as
  recommended (wording of the hidden draft pages, the listed decisions B1–B17, the corrections policy A4.1, the extra
  public fields A5.1). Each visible change gets a dated Changelog entry.
- **Next steps 1–5 approved ("yes"):** apply approvals; full test run **plus a full source audit of every dataset**
  ("double check every source to make sure it is credible and no fake or hallucinations in the datasets"); push to
  `transformation`; refresh previews; final report. Records that fail the audit leave publication and go to review.
- AI stays off (no "switch AI on" given).
- **Monthly newsletter instead of the Weekly (owner, 24 Nov):** "switch to monthly newsletter, which will be
  automatically produced after the dataset updates are completed, and this letter would address key findings from that
  dataset and from the news that were published throughout the month." The Weekly becomes "aipolicy Monthly"; when a
  monthly update run completes, a draft edition is generated automatically from (a) what that run and the month's
  reviews actually published in each dataset (new and changed published records, corrections, coverage changes) and
  (b) the news articles published during the month. Facts only from published data, every item linked to its record or
  article. While AI is off the draft is built from fixed templates (no AI prose); with AI on, AI may draft summaries
  under the existing grounding rules. Sending still needs the existing approval step (lead's reading: "automatically
  produced" = drafted automatically, not sent unseen). Subscribers and their consent carry over; the subscription
  wording, frequency statements and privacy text are updated with a Changelog entry.
- **Brand rule (owner, 24 Nov): "use aipolicy whenever you refer to the platform. ai in red, policy in black. For all
  others, AI Policy."** The platform is always written "aipolicy" (lower case, one word; also "aipolicy Weekly" etc.),
  styled with "ai" in the brand red and "policy" in ink wherever the text is rendered on a page (plain text in titles,
  meta, e-mails and files). The general subject is written "AI Policy"/"AI policy" as normal English. Supersedes the
  "AIPolicy" spelling in the owner's home introduction (same sentence, platform name in the new form).
- **SEO decisions (owner, 24 Nov):** D1 brand in titles and site text: "aipolicy" (lower case; the owner's own home
  introduction sentence keeps its "AIPolicy" as written). D3 rebuild after publication at most every 6 hours, only if
  something changed. D4 AI search crawlers allowed on public pages only. D6 IndexNow and D7 short 301 addresses
  (/ai-bias/, /ai-regulation/, /ai-incidents/, …): owner had no preference — lead applies both (free, no tracking,
  reversible). D5 GA4/GTM: not added. D2 visible titles/descriptions/H1s: approval pack to follow. D8 Register systems
  indexing: later.
- **SEO programme (owner, 24 Nov): "MASTER PROMPT: AIPOLICY — GLOBAL SEO ARCHITECTURE AND IMPLEMENTATION"** — full text
  condensed in docs/architecture/SEO-BRIEF-2026-11-24.md. Implement after/alongside the finishing package. Lead's
  boundaries: (a) no keyword stuffing, no generic AI-written articles, every factual sentence sourced (content rules in
  CLAUDE.md stay binding); new explanatory/topic pages are built and kept unlisted as DRAFT until the owner approves the
  wording, while data-driven pages (records, country profiles, datasets) follow the indexing-eligibility rule;
  (b) Search Console and Bing verification are prepared (owner adds the codes); Google Analytics/Tag Manager are NOT
  added because the site promises no tracking cookies — any analytics change is an owner decision with a privacy-page
  update; (c) the SEO validation report is an SEO deliverable and is allowed (the postponed "final report" is a
  different document).
- **Home introduction and Report button (owner, 24 Nov).** Hero intro replaced verbatim with the owner's text ("AIPolicy is a global platform for AI governance, alignment and research, …"), justified; the home "Report AI Bias — 3 minutes" button now opens the AI Bias page (/registry/), whose red report button is enlarged. Changelog v1.14.13. This supersedes "A Swiss-based research project" as the home-page self-description.
- **Database placement and finishing package (owner, 24 Nov, after the current tasks):**
  1. Remove the Explore menu. AI Bias arm: Bias Registry, AI Incident Map, AI System Evaluation & Audit Observatory,
     AI Accountability & Remedy Observatory. Intelligence Hub: "Laws and enforcement" (Law & Standards, Enforcement &
     Litigation, Standards Implementation) and "Public-sector AI" (Algorithm Register, Impact Assessments, Procurement,
     Governance Implementation); coverage and profiles stay in the Hub. Research and Advisory hold no databases. App
     tabs mirror this (AI Bias tab: 1–4; AI Hub tab: 5–11).
  2. Bias Registry: public template ready; when reports arrive it automatically produces aggregate summaries only
     (thresholds, consent rules unchanged; never individual reports).
  3. All datasets clean, interactive, 100% accurate; fields (categories) with so many missing values that they make a
     dataset look incomplete are removed from public views and downloads (kept internally). Lead's rule: a field is
     shown only if filled for at least half of the published records, apart from identity fields and fields that apply
     only to a defined subset (shown with that subset) — list every removed field in the docs and Changelog.
  4. Downloads for registered (reader-account) users: Excel and R (data + labelled R load script; also CSV/JSON as now)
     for every dataset.
  5. App fully synchronised with the website.
  6. A professional admin panel that manages every platform feature.
  7. A monthly update system the owner starts on request ("Run monthly update" in admin): runs every collector, change
     detection, deduplication, verification and coverage, and reports what is new for review; nothing is published
     without a person.
  8. Check that everything works end to end.
  9. An integrated Research agent that helps a researcher make sense of the platform's datasets (owner, 24 Nov).
     Lead's design within the standing rules: built as "Ask aipolicy" (brief §10; CLAUDE.md rule 4: always labelled
     "in build", never sold as part of a subscription). Works now without AI as a guided research assistant over
     published data only (pick datasets, build filters, compare, explain fields from the codebooks, cite records,
     export); the AI answering mode (retrieval over published records with citations, states limits) is built and
     stays off until the owner says "switch AI on".
- **Final report (M8.11): postponed by the owner ("do not produce the final report… maybe at a much later stage").** Do not write it until the owner asks.
- **Algorithm Register keyword-rule codes (owner, 24 Nov: "Hide until a person checks").** Role in decisions, policy
  area and function codes produced by our keyword rules are not shown publicly (site, API, downloads) unless the
  register itself states the value or a person has confirmed it; they stay in the admin for review. Filters count only
  shown values.
- **Register methodology sentence (owner: "Yes, make it exact").** Replace "not translated, shortened or edited" with an
  exact description of what we do (several source fields joined under our labels; very long texts cut at about 4,000
  characters; no translation), with a dated Changelog entry.
- **Home page named cases (owner, 24 Nov: "indeed fix it ... do not change the design just put cases that are
  relevant and 100% accurate").** Correct the 11 home-page case cards per
  reports/HOME-PAGE-CORRECTIONS-PROPOSAL-2026-11-24.md; any card whose current facts cannot be fully confirmed against
  an openable primary/credible source today (e.g. AMS Austria, where the court rulings could not be opened; pending
  dockets that may have moved) is replaced by a relevant, fully sourced published Incident Map case (preferably a final
  court/regulator finding). Design unchanged; dated Changelog entry.

### 24 November 2026 — approval pack applied
- Every item of the pack applied as recommended; checklist appended to `reports/OWNER-APPROVALS-2026-11-24.md`
  ("Applied on 24 November 2026"). Migrations 200 (publication switches on) and 201 (corrections policy); Changelog
  v1.14.0–v1.14.7; OpenAPI description 1.3.0. Conditions kept: the Public API page is listed only once info@aipolicy.ai
  works (B11, `api-docs.json` `listing.listed: false`); the app band stays off the home page until the store links exist
  (A3.1); an editor approves every AIPolicy News article (A3.2, setting `news.editor_approves_every_article`, on).
- Not applied here: B17 (marking paywalled news sources "Not collected: paid access") is a source-registry data change
  and the source registry is being audited by another engineer in parallel — handed over; copies of Canadian catalogue and
  procurement responses stored before B6/B7 are not deleted by the code change (new collections keep metadata only).

## 23 November 2026
- **Quotation length on Accountability record pages (owner: "okay as u think best").** Text quoted from institution
  pages, guidance and reports whose licence does not allow reuse (CC BY-ND, all rights reserved, ©, no licence
  stated) is limited to a short quotation (≤ 300 characters) when a person enters it, so record pages follow the same
  rule as the downloads. Official legal texts with an open reuse licence (e.g. EU texts) are not limited.

## 18 November 2026, night (answers to the pending-decisions list)
1. **E-mail sending:** owner "ok" — the owner will set up info@aipolicy.ai and a sending service later; mail stays
   logged, not sent, until then.
2. **Free accounts:** owner "ok" — the owner creates Turnstile, CourtListener, api.data.gov, EUR-Lex web service and
   an uptime monitor; keys go into the configuration centre.
3. **WhatsApp sign-in:** "make it ready and will install much later" — keep the adapter ready, switched off, with a
   step-by-step setup guide; no Meta setup now.
4. **Research ethics approver:** the owner (Valon Hasanaj) signs each experiment manually. The ethics gate is
   configured with the owner as approver (approval per experiment, recorded with date and reference).
5. **Translations:** owner trusts the drafted translations; no native-speaker review needed. Remove the "awaiting
   native review" marks.
6. **Privacy legal review:** not wanted ("nope"). Recorded; the lead still notes it as a general recommendation only.
7–10. **Wording approved ("ok"):** the two privacy sentences (WhatsApp sign-in, downloads); a public view of law-change
   timelines; a public coverage view; the "Explore" menu grouping the observatories. Text to follow the content rules
   in CLAUDE.md (pre-launch tense, scope not coverage, no invented numbers) and get Changelog entries.
11. **AI:** owner replied "amazing" to the cost estimate. This is **not** "switch AI on": AI stays off until the owner
   explicitly says "switch AI on".

### 18 November 2026, night — implemented (items 3, 4, 5, 7, 8, 9)
- **3 WhatsApp:** adapter ready and switched off; token read through the configuration centre (`resolveSecret`, the
  environment wins); switch and three values as Super-Administrator settings; guide `docs/WHATSAPP-SETUP.md`.
- **4 Ethics:** migration 115 — gate on, the owner (Super Administrator) records each study's decision with date and
  reference (documents optional); "Awaiting your ethics approval" in the admin.
- **5 Translations:** the "awaiting native review" note on the experiment page headers (de, fr, it, sv, et) removed;
  texts unchanged.
- **7 Privacy:** the two sentences (sign-in by WhatsApp, data downloads) on the privacy page, section 2; Changelog v1.13.1.
- **8, 9:** public "What changed over time" on Law & Standards records and institutions, and the public page Coverage by
  jurisdiction (/intelligence-hub/coverage/), with `GET /v1/intel/{records|institutions}/:id/timeline` and
  `GET /v1/coverage`; Changelog v1.13.2.
- **10 Explore menu:** not done here (navigation is being edited separately).
- **10 Explore menu, implemented (Changelog v1.13.3):** header "Explore" after Home (same panel design as Services,
  keyboard accessible), the same list in the mobile menu and as the app's More → Explore group: the six publicly listed
  databases (incl. the AI Impact Assessment Registry, listed the same day under the "Procurement decisions" item 1,
  migration 125) and Coverage by jurisdiction. Planned or unlisted observatories (Evaluations) do not appear.

## 18 November 2026, evening (Procurement decisions)
1. **Observatory databases on the website.** Owner: "for now, the databases should be in csv files and also organized
   directly in website as you have done with other databases before." Enforcement and Procurement are listed on the
   website like the existing databases (Intelligence Hub presentation, CSV/Excel/JSON downloads for signed-in readers),
   using their draft wording, which is now treated as approved by this instruction; changelog entry required. Records
   still appear only after a person has checked and published them (no automatic publication). The current
   unpublished candidates are also exported as CSV files for the owner (reports/).
2. **Rwanda procurement data (CC BY-NC-SA): include.** Its records keep their own licence (non-commercial,
   share-alike), shown per record and in downloads; our CC BY 4.0 does not apply to them.
3. **Prozorro (Ukraine), Kenya PPRA, Croatia (no licence stated): include.** Collected as public official data with
   full source attribution and "licence not stated by the publisher" shown per record.
4. **SAM.gov: include.** Switched on once the owner has created the free api.data.gov key and stored it in the
   configuration centre.

## 18 November 2026 (answers to the Phase 0 questions)

1. **Law & Standards records published from the snapshot (M1.2).** Owner: keep "AI-assisted", say the records are to a
   great extent reviewed by an editor, and add a no-responsibility note. Open point raised with the owner: the 366
   records have not yet been reviewed one by one by an editor (53 are verified against a primary source), so the
   label may only say "reviewed by an editor" for records an editor has actually reviewed. Implementation waits for
   the owner's choice of wording (see the lead's message of 18 Nov); the disclaimer is approved.
2. **Staff sign-in (M1.3).** Two-step sign-in becomes mandatory for every staff account. The owner is the Super
   Administrator.
3. **Advisory "Certify" (M7.4).** Remove the "Certify" step and the "Certifications (in development)" mention.
4. **Retention.** No time limit for the audit log, contact enquiries, inactive reader accounts and raw source
   documents (deletion on request and the Registry's own retention rules still apply).
5. **Observatory order (Phase 3).** Enforcement → Procurement → Impact Assessments → Evaluations → Standards →
   Accountability → Governance.
6. **Free accounts.** The owner will create the free accounts (Cloudflare Turnstile, CourtListener,
   api.data.gov / SAM.gov, an uptime monitor). E-mail provider: not yet chosen.
7. **Research ethics (M7.1).** Approver to be decided later. Build the backend for an ethics-approval step now
   (approver, decision, date, reference, documents) so it can be filled in later; the gate is configurable.
8. **Navigation (M8.6).** Group the observatories under an "Explore" menu.
9. **OECD descriptions.** No request to the OECD; OECD.AI / STIP descriptions stay internal.
10. **AI.** No AI runs until the owner explicitly says yes. Before that, the owner wants a strict, detailed cost
    estimate for: the monthly database updates, the daily news, and the weekly newsletter.

### 18 November 2026, later
- **Item 1 approved (owner "yes"), implemented.** Records bulk-published from the November 2026 snapshot now show:
  "AI-assisted research, checked against its sources by automated verification; editorial review is in progress.
  Provided for information only: aipolicy accepts no responsibility for errors or omissions. Always consult the
  official text." Approval line: "Published from the November 2026 research snapshot". A record switches to the
  editor wording once an editor reviews it. Changelog v1.12.2.
- The same "yes" approved the two small fixes: AIPolicy News saved-articles text (accounts now exist) and the
  /registry/delete link on the privacy and data-request pages.
- That "yes" did **not** switch AI on. AI needs an explicit "switch AI on" from the owner.
- **Visit counting and the notice (owner: "do what makes most sense").** Visits keep being counted anonymously on our
  own server (no cookies, nothing on the device), but a visitor can opt out with "Don't count my visits"; the privacy
  page section 8 now describes exactly what is stored and counted, with a "change my choice" button. Changelog
  v1.12.3. Legal review of the privacy page is still recommended before launch.
- **Experiment page header translations (same decision).** Drafted for de, fr, it, sv, et; marked as awaiting review
  by a native speaker.
- **Traffic (owner, 18 Nov).** All views and traffic visible in the admin (Audience); no public view counts anywhere.
  The public news API no longer returns per-article view numbers (most-read ordering kept).
- **Advisory step 05 wording (owner: "do as you think is best").** "the clauses … that it satisfies" → "the clauses …
  it was assessed against" (Changelog v1.12.4).
- **E-mail (owner).** Later; the owner will open info@aipolicy.ai. Sending mail (sign-in links, newsletter,
  confirmations) needs an SMTP or e-mail-sending service tied to that mailbox; until then mail is logged, not sent.
- **Data licence (owner "yes, as you think is best", 18 Nov).** aipolicy's own work — incident summaries and
  classifications, our coding and derived fields, database structure, codebooks — under **CC BY 4.0** (reuse with
  credit to aipolicy). Third-party content inside the data keeps its source's terms: Register entries keep each
  register's licence (shown per source); quotations and official texts remain the property of their authors; OECD
  descriptions stay internal. Implemented in dataset metadata, methodology pages, downloads and API (M8.5 part).
- **Licence, implemented (Changelog v1.12.5).** Bias Registry: no licence recorded while it publishes nothing; when its
  aggregate statistics go public they follow the same CC BY 4.0 rule (lead's decision under the owner's "as you think
  is best"). Individual reports are never published under any licence.

- **24 Nov 2026 — Alignment on the home page.** Owner approved a short Alignment section straight after "The Problem" on the home page (approved draft text: "Where alignment meets real decisions." plus one line per arm and a link to /alignment/), and removing "Alignment" from the top menu. The Alignment page stays online, linked from the home section and the footer. Changelog v1.14.22.
- **24 Nov 2026 — Top menu.** Owner: "instead of services, I would write aipolicy". The top-menu item "Services" now reads "aipolicy" (brand-styled); it still opens /services/ with the four arms in its dropdown. Changelog v1.14.22.
- **24 Nov 2026 — Hub "Sectors" tab.** Owner: "yes" to removing the Law & Standards "Sectors" tab while sectors are hidden by the completeness rule (v1.14.21). The page /intelligence-hub/sectors/ still exists; restore the tab in content/hub/ui.json when sectors pass 50%. Changelog v1.14.22.
- **24 Nov 2026 — Home intro in two sentences.** Owner chose version A: "aipolicy is a global platform for AI governance, alignment and research. It brings together comprehensive data, human expertise and advanced AI capabilities to explore regulation, algorithmic bias and emerging developments, advancing a more transparent, fair and accountable AI future." Changelog v1.14.23.
- **24 Nov 2026 — Publish the initial collections after checking.** Owner: "for this initial version, whatever you have produced should be checked carefully, no hallucination, and then publish it in the dataset public. After this, once monthly updates come, I should be able to approve the new changes for each database." Independent source verification of every waiting record (Impact Assessments, Enforcement, Accountability, Evaluations, Standards Implementation, Governance indicators and values); records that pass are published under this owner decision (labelled as checked against sources, not as individually reviewed by a person); held records stay unpublished. Monthly updates thereafter need the owner's approval per database.
- **24 Nov 2026 — Home figure.** Owner: "as u think is most accurate". Hero stat "110+ jurisdictions in scope" → "110+ jurisdictions with published records" (119 = 118 countries + EU had ≥1 published record across Law & Standards, Incident Map and Algorithm Register on 24 Nov). This supersedes CLAUDE.md rule 2 for this one figure only, because coverage is now real and measured; elsewhere "in scope" wording stays. Changelog v1.14.25.
- **24 Nov 2026 — Living database label.** Owner: the databases are no longer labelled "In development". Label "Living database · Updated monthly" (cards, kickers, page labels; site and app); standard note "A living database: it is updated every month, and new records are added only after they have been checked against their sources. It is not a complete list." (noun adapted per database; the Governance Implementation Observatory keeps its own qualifiers). Accuracy fix: "a person has checked" → "checked against their sources", because the initial collections were published after an independent source check, not a person-by-person review. Citations read "aipolicy Intelligence Hub" without "(in development)". GET /v1/datasets texts follow (migration 255); the status code 'in_development' is unchanged. Not changed: the Bias Registry's pre-launch wording (CLAUDE.md rule 1), everything "in build" (rule 4), the Research library, the Algorithm Register's system status value "in development", the Changelog's history. Changelog v1.14.24.
- **24 Nov 2026 — Founder title.** Owner: "simply put FOUNDER". About ("Leadership · Founder & CEO" → "Founder") and Press ("Founder & CEO" → "Founder"). Changelog v1.14.27. (Other engineers: v1.14.26 is reserved for the Procurement removal entry.)
- **24 Nov 2026 — Procurement removed.** Owner: delete the Procurement & Vendor database (no records). Removed from site, app and public API; code kept dormant. (Implementation: site/src/pages/procurement/ removed, Hub card and links removed; migration 256 sets ds_datasets 'procurement' to status 'retired', public false, so /v1/datasets omits it and /v1/procurement answers 404; tables, code and collectors kept. Changelog v1.14.24.)
- **24 Nov 2026 — SEO approval pack applied.** Owner answered "Yes, apply all (Recommended)" to S1–S36 (reports/SEO-APPROVAL-PACK-2026-11-24.md); S23 drops "produced with universities and regulators" (not yet true). Applied by the lead from the exact edit plan; Changelog v1.14.28.
- **24 Nov 2026 — Initial collections published (implementation of "Publish the initial collections after checking").** Published by the owner's decision after the independent source check (reports/VERIFY-*-2026-11-24.md), with every correction of the check applied as given and the owner's acceptance of its proposals (26 Dutch WCAG records → "Other evidence"; Amsterdam fairness analysis and Axon Draft One self-reported; Canada's impact levels "as stated in the document"; Governance sources replaced where they cited aipolicy.ai pages; NL/GB register counts as of 2026-11-17; 8 indicator wording fixes; the "Draft definition … awaiting a researcher's approval" sentence removed). Published: Impact Assessments 192, Enforcement 76, Accountability 30, Standards Implementation 40, Evaluations 14, Governance 41 indicators and 79 observations. Held (Review list, queue "Held by the independent source check"): 81, 57, 3, 1, 2 and 53 — the check's holds plus 38 records the platform's own publication checklist still refuses (34 Enforcement records with no official source; one each in Impact Assessments, Standards, Evaluations). Recorded as the decision, never as a person's review: migration 257 adds approval basis 'owner_decision' (approver "Owner decision of 24 Nov 2026", publisher "Initial collections 2026-11-24 publication", no staff account; human_review "bulk-published, not individually reviewed"). Empty summaries: fixed sentence template over the record's own fields, marked in method_note; required fields the collections never filled are left empty (documented list, docs/DATASETS.md) and hidden by the completeness rule. Owner (same day): held records are cleared by the owner himself in the admin (Review list → approve and publish / edit, then publish / keep held / reject), recorded as his own individual review. Monthly updates: migration 258, the owner approves each run per database before its items can be published (docs/MONTHLY-UPDATE.md §4c). Script: api/scripts/publish-initial-collections-2026-11-24.mts. Report: reports/PUBLICATION-2026-11-24.md. Changelog v1.14.29.
- **25 Nov 2026 — Hub listing 2-2-2.** Owner: "move ai standards implementation tracker down. make the listing 2 2 2". Groups: Laws and enforcement (Law & Standards, Enforcement); Public-sector AI (Register, Impact Assessments); new heading "Implementation in practice" (Standards Implementation, Governance Implementation). Changelog v1.14.30.
- **25 Nov 2026 — Scope figure 110+ everywhere.** Owner: "100+ jurisdictions in scope make this 110+ similar as in the title. avoid these inconsistencies". All "100+" scope mentions → "110+" (About, Research arm, Hub, Law & Standards, API coverage via migration 260). Changelog v1.14.31.
- **25 Nov 2026 — Home red button.** Owner: home button "Explore Bias Registry" (→ /registry/); on the Registry page "Report AI bias — 3 minutes" stays and leads to the form (/report-bias/). Changelog v1.14.32.
- **25 Nov 2026 — Final audit fixes approved.** Owner: "Yes, fix all" (data/link audit items A, B, C, D, F) and "Yes, apply all" (design-audit wording W1–W10). Wording applied by the lead from an exact, tested edit plan (87 edits); Changelog v1.14.33. Mailbox info@aipolicy.ai confirmed working by the owner.
- **25 Nov 2026 — AI Bias page order.** Owner: Bias Registry panel, identical format, placed after the Evaluation and Accountability databases. Order: Incident Map, Evaluations | Accountability, Bias Registry; "What reports show" stays after. Changelog v1.14.34.
- **25 Nov 2026 — Hub update table.** Owner: "first week of the month, living database … do not write not available". Fallbacks: Data as of → "Living database"; Next update → "First week of the month"; schedule → "First week of every month". Changelog v1.14.34.
- **25 Nov 2026 — Downloadable app, no store apps.** Owner: "I am not planning to produce an iOS app or android. am planning to use a simple downloadable app. So write carefully Download aipolicy app. then once the new page pops up, you could have the download sign, and also a QR code for downloading. also make sure that admin has a specific section which will help me manage the app version." Changelog v1.14.35.
- **25 Nov 2026 — Admin panel reshuffled for the owner's daily work.** Owner: "this has to be fully reshuffled … separate sections for each dataset, approvals, updates, rejections … I need to fully fully update these datasets whenever I want … super intuitive … make sure that aipolicy weekly is done aipolicy monthly newsletter. make sure it is 100% automated … make sure I see where the Research Assistant is … the admin panel is addressing in backscene all what the platform offers." Implemented: menu by arm with Today, breadcrumbs and a global search; every database with the same tabs (Overview · Approvals · Updates · Rejected & withdrawn · Records · Sources · Fields & visibility · Texts & settings · Downloads), the Bias Registry with its own sections; "Run an update now" per database (the monthly update with a dataset filter; nothing published by it); the owner's approval item by item (migration 264); aipolicy Monthly sent automatically after a 48-hour review window once the owner has decided the update's databases (migration 265; "Send automatically" on by default; never without an e-mail service; the footer of an automatically sent edition is a proposed wording awaiting the owner); the Research Assistant under Research with "Data it uses"; a Platform map of every public feature. docs/ADMIN-CONTROL-CENTRE.md §13.
- **25 Nov 2026 — Downloadable app, no stores.** Owner: "I am not planning to produce an IOS app or android. am planning to use a simple downloadable app … make sure that admin has a specific section which will help me manage the app version." Implemented: app versions in the admin (aipolicy App → App versions; migration 266), public GET /v1/app/latest and /v1/app/download (counted, nothing personal), /get-app/ reads the current version (download sign disabled with `noRelease` while none is current), QR code to https://aipolicy.ai/get-app/; the store redirect logic removed. Wording by the lead (app-promo.json, Changelog v1.14.35).
- **25 Nov 2026 — aipolicy Monthly: drafted automatically, published by the owner.** Owner: "newsletter can be produced automatically after the dataset updates, but I need to be able to read and edit and then publish it from admin". Supersedes the automatic sending of the same day ("Admin panel reshuffled…", migration 265 as first written; never deployed). Kept: the draft is produced by itself once the owner has decided every database of a finished monthly update (published records and the month's published news only; template, no AI). Removed: the scheduler send, the 48-hour review window, pause/cancel, the countdown and the "Send automatically" / review-window settings; nothing is sent without the owner's publish (approve one exact version, then send, after a confirmation). Today and the newsletter page show "aipolicy Monthly draft ready — read, edit and publish". Every edition keeps the original footer ("read and approved by an editor before it is sent"); the proposed "sent automatically" footer is withdrawn. Migration 265 rewritten as `265_newsletter_draft_not_sent.sql` (drops `newsletter_auto_sends` where the earlier version ran). docs/AIPOLICY-MONTHLY.md §0.5.
- **25 Nov 2026 — Clean-up before publication: the app is an installable web app (decision 1 of 4).** Owner: the downloadable app is an installable web app; no App Store or Google Play version. Removed on 26 Nov 2026: the Capacitor shell `app/` (iOS and Android projects, configuration, updater plugin), `site/scripts/app-update.mjs` and the updater script in `BaseLayout.astro`, the store logic that could never switch on (`downloadTarget()`, the `apple-itunes-app` meta, the `apple-app-site-association` / `assetlinks.json` files, the four empty store keys of `site/src/content/app-promo.json`; no visible wording changed), and the Capacitor origins in `SITE_ORIGINS`. Kept: the app build of the site (`PUBLIC_APP=1` → `site/app-dist`, icons and web app manifest). The install flow on `/get-app/` and the admin page "App versions" are finished separately.
- **25 Nov 2026 — Clean-up before publication: working papers leave the repository (decision 2 of 4).** Owner: design mock-ups, duplicates, wording lists, the owner's brief, the session handover note and dated reports are not part of the published code. Removed on 26 Nov 2026 after a copy was stored outside the repository: `pages/`, `assets/`, the root files `HUB-WORDING.md`, `REGISTRY-WORDING.md`, `RESEARCH-WORDING.md`, `SURVEY-V2-FOR-APPROVAL.md`, `docs/CRAWL-RESULTS-2026-11-15.md`, `docs/UX-AUDIT-2026-11.md`, `docs/TRANSFORMATION-REPORT-2026-11.md`, `docs/HUB-VERIFICATION-REPORT-2026-11.md` and its appendix, `docs/architecture/BRIEF-2026-11-18.md`, `RESUME-2026-11-23.md`, `SEO-BRIEF-2026-11-24.md`, and the report output `flagged-rows-2026-11.json`. Earlier entries of this log that name those files, or files under `reports/`, refer to papers the owner keeps outside the repository. `CLAUDE.md` (the content rules) and the product documentation stay.
- **25 Nov 2026 — Clean-up before publication: personal data (decision 3 of 4).** Owner: the design file with a personal mobile number is deleted (it went with `pages/`; the Git history is not rewritten). In the five files of the Module 3 study (a prepared study, product content in use) the named researcher's university e-mail address is replaced by the project's public contact address, info@aipolicy.ai; her name and affiliation stay as in the study specification.
- **25 Nov 2026 — Clean-up before publication: the Procurement & Vendor database is removed for good (decision 4 of 4).** Owner: remove all its code now. This supersedes "code kept dormant" of 24 Nov 2026 (migration 256). Removed on 26 Nov 2026: the module `api/src/modules/datasets/procurement/`, the worker job `procurement-collect`, its step in the monthly update, its registered sources, its admin entries and demo data, its site components and content file, its tests and fixtures, `docs/PROCUREMENT.md`. Migration `273_procurement_tables_dropped.sql` deletes its candidate records and drops its table `pr_procurements`; the migration files 075 and 256 stay, as does the retired row in `ds_datasets`. The redirect `/procurement/*` → `/intelligence-hub/` stays. Earlier entries of this log about Procurement (18 Nov 2026, evening) record decisions about a database that no longer exists; their item 1 (observatory databases listed like the existing ones) still stands for the other observatories.
- **25 Nov 2026 — Clean-up before publication: also removed.** The first Intelligence Hub page's API `/v1/hub/*` (the website had stopped calling it) and the first report form's intake `POST /v1/reports` (reports are submitted through `POST /v2/reports`; status, messages and deletion stay on `/v1/reports`); public API description 1.8.0 (`docs/API.md` §3). The old Sectors tab `/intelligence-hub/sectors/` and the first newsroom address `/newsroom/` are answered by 301 redirects. The internal rename of "weekly" to "monthly" in file, folder and job names is **not** done now: it follows after publication.
- **25 Nov 2026 — Ask aipolicy is to become a major feature of the Research arm (decided; build paused).** Owner: "I think you need to integrate it as a major feature in the Research arm. But only if you make it fully fullyyy smart. At a later stage I can talk about token usage of this feature but make sure it is fully advanced". The build was started and then paused the same day at the owner's request (to save usage this week); the files were put back as they were, so nothing of it is in the product yet. Faults found in testing that remain open: a year filter drops records without a date and says "no records published"; a question about a field (e.g. "binding") is answered by text search; regions such as "Europe" are not understood. AI stays off.
- **30 Nov 2026 — aipolicy 2.0 adopted.** Owner uploaded "AIPOLICY 2.0 — MASTER IMPLEMENTATION PROMPT" (seven pillars, three operating modes, strict cost controls, commercialisation) and asked for full, careful implementation, phase by phase without stopping, starting 30 Nov 2026 at 18:00 (Zurich). Text kept with the project brief material. Decisions given the same day:
  - **Ask aipolicy for paying subscribers only.** Owner: "Ask aipolicy chat must be available only to paying subscribers." CLAUDE.md rule 4 updated accordingly.
  - **Operational AI cap USD 40 a month** (replaces the prompt's USD 50). Owner: "I need costs that do not exceed claude token usage more than 40$ for all things except aipolicy chat. so the running of the news, and monthly updates of databses should not cost more than 40$ in tokens amonth." Covers daily news, the monthly full update, the newsletter and every other operational AI workflow; Ask aipolicy has its own ledger (USD 3 per paying user a month, revenue-backed).
  - **Order of work:** the engineer decides (owner: "as you know best"). The paused items (final preview publish, app, research assistant upgrade, written audit, accuracy recheck) are folded into the 2.0 phases; the accuracy recheck still comes before website publication.
  - **AI stays switched off** until the owner says exactly "switch AI on"; Phase 1 builds and tests the safeguards first. New public wording is collected for the owner's approval and is not published before it.
- **30 Nov 2026 — aipolicy 2.0: five public arms.** Owner approved five arms, one per reader-facing pillar: **1. Databases** (pillar 1: the 10 databases, kept in two groups inside it, AI Bias and Intelligence Hub), **2. Observatories** (pillar 2: the six new observatories), **3. Analysis** (pillar 4), **4. Research** (pillar 5: Ask aipolicy chat for paying subscribers, Research Lab, studies), **5. News & Publications** (pillar 6: AI news, aipolicy Monthly, reports; owner: "arm 5 should be News & Publications"). Pillar 3 (Knowledge Engine) appears as search and related-record links; pillar 7 (Commercialisation) as pricing/subscribe, account and the admin panel; neither is an arm. Advisory leaves the arms and is linked from the "aipolicy" menu and the footer. The "Report AI bias" button stays prominent on the home page and in Databases. Existing addresses keep working or forward with permanent redirects. The new menu and page wording are shown to the owner before they go live.
- **30 Nov 2026 — Placement of Ask aipolicy and aipolicy Monthly (owner: "amazing").** Ask aipolicy chat: home in the **Research** arm (question box high on the Research page; Research Lab and studies below); the same question box on the Databases, Observatories and Analysis pages leads to the one chat; non-subscribers see the box, example questions and "Subscribe to ask" (access checked on the server); app: Research tab. aipolicy Monthly: in **News & Publications** as one of three sections (daily AI news · aipolicy Monthly with latest issue, archive and e-mail sign-up · reports and briefs); sign-up box stays in the footer and on the home page; the newsletter e-mail stays **free**; app: News tab.
- **30 Nov 2026 — aipolicy 2.0: hosting, AI provider, naming.**
  - **Database on the server itself** (owner chose option b): no Supabase Pro; PostgreSQL runs on the Hetzner server (already supported by deploy/), with off-server backups required. This keeps the USD 70 base ceiling reachable.
  - **Claude (Anthropic) as the primary AI provider**, to be connected by the owner later with his own API key. Routine tasks use the cheapest suitable Claude model; a more capable Claude model only where a task is explicitly assigned to it; never automatic escalation. OpenAI stays supported by the gateway but is not the default. Until the key exists, AI stays off.
  - **Naming** (owner: "as u think is best"): "Observatory" is reserved for the six new monitors of the Observatories arm; the three existing databases currently called "…Observatory" (AI System Evaluation & Audit, AI Accountability & Remedy, AI Impact Assessments) are renamed to "… Database" in public wording — wording shown to the owner before publication; addresses do not change.
- **30 Nov 2026 — aipolicy 2.0 Phase 1 and Phase 2 (core) built.** Phase 1: platform audit (docs/architecture/AIPOLICY-2.0-AUDIT.md) and the financial safeguards (docs/COST-CONTROLS.md): one central AI gateway (only module that may reach a provider; enforced by test), the USD 40 operational ledger with atomic reservations and the 50/70/85/95/100% thresholds (shares: daily news 20, monthly cycle 14, newsletter 1, manual 3), the separate Ask aipolicy ledger (USD 3 per paying user, revenue-backed) with server-side entitlement (nobody entitled until payments exist), model catalogue with Claude as primary and prices to be confirmed by the owner, no automatic escalation, token/request limits, the USD 70 platform ledger with empty fixed-cost lines for the owner, the Cost Control Centre, a Finance Administrator role, and "switch AI on" restricted to the Super Administrator with the typed phrase. Free paths to AI spend closed (Hub "Ask" and the research-assistant answer need a paid entitlement; public search makes no AI call). Phase 2: Knowledge Engine core (docs/KNOWLEDGE-ENGINE.md): common record layer with evidence classes, knowledge graph from stated links only, cross-database duplicate review. Migrations 268, 274–280, 286–289. Global search (WP2.3) follows.

## 1 December 2026 — owner decisions after the 2.0 delivery

- **Ask aipolicy is a chat.** Mini chat window; non-subscribers can type and send, the reply leads to Subscribe (question not sent). Chat also on the Home page under the hero. The red header button opens the chat ("Ask aipolicy"); AI Policy News stays in the menu. Wording DRAFT (docs/WORDING-PACK-ASK.md).
- **Observatories are products, not databases.** Databases = verified archives ("what exists"); observatories = monitoring services with their own sources and trackers ("what is happening and what it means"). Observatory pages never re-list database records (links only). Layout per observatory: what's new this month, trackers, indicators & timelines, monthly briefing (AI, off until "switch AI on"), sources & method, related in our databases. Build order: Frontier AI + Research, then the other four.
- **Analysis and Research merge** into one arm, "Research & Analysis". Public arms: Databases · Observatories · Research & Analysis · News & Publications. Analysis features ship only when real, tested and useful; "Planned" placeholders without data are removed.
- **Home:** hero buttons "Explore Databases" / "Explore Observatories"; the hero leads with aipolicy and reveals the four arms; "aipolicy monthly" (lowercase m, "ai" in red) in the hero buttons; every newsletter sign-up leads to the one aipolicy monthly subscription; Advisory rewritten as advisory/consulting services in the platform's fields (firewall kept); About refined to the 2.0 vision; databases presented more clearly; old four-arm wording removed; full public copy accuracy audit; every public block mapped to its place in the admin.
- **Ten further improvements, no new arm** (after the current work): country pages (Databases), Cite this on every record + monthly citable data releases, Follow (delivered in aipolicy monthly), What changed this month (News & Publications) + record change history, Standards & independence page (aipolicy menu/footer), accessibility and speed audit, open data page + Google Dataset Search markup (Databases), legal pages (footer), embeddable cards/charts, Start here (home) and press kit (Press page).
- **Original aipolicy products (owner yes, 1 Dec 2026), built from scratch, no redirection:** (1) AI Law Provision Matrix — major AI laws coded clause by clause with article citations (new database; feeds Compare); (2) Model Disclosure tracker (Frontier AI observatory, in build); (3) Commitments vs Delivery tracker (Safety observatory, in build); (4) Compute & capability thresholds in law (Geopolitics observatory, in build); (5) Government AI Use Tracker — flagship view of the Algorithm Register (Databases); (6) AI Governance Trends cards — only series that are not artefacts of collection, each with its coverage (Research & Analysis). Later, after launch: (7) aipolicy's own AI bias evaluations of major models (Research; needs AI budget, peer-reviewed method, legal review).
- **Quality rules (owner, 1 Dec 2026):** (a) no repetition — nothing is recorded or shown twice; other parts link to the one place it lives; (b) maintainable — every database, tracker and chart has a declared update path (monthly collector or admin entry), sources, expected monthly review load, source-failure handling and a visible "last updated"; point-in-time collections are labelled; (c) no garbage — written inclusion criteria and relevance thresholds per tracker, noise filtered before review, precision measured; (d) organise and analyse — each observatory answers 3–5 key questions with charts/matrices computed by written rules (no AI, no scores, no rankings). Before the next preview: one platform-wide audit for duplication, dead pages, maintenance load and quality.
- **Useful for everyone (owner, 1 Dec 2026):** "it has to be a platform that is super useful for people from all backgrounds and organizations." Every page works at two levels (plain-language summary first, full detail and sources below; glossary). "Start here" paths per audience: public (know-your-rights guides per country, linked to Report AI bias), journalists (check a claim, embeds), researchers (open data, citations, methods), officials (two-page country briefs, comparisons), companies (what may apply, deadlines calendar, alerts — information not legal advice), civil society and educators (teaching packs, reporting route). Before every preview: persona walkthroughs completing real tasks; fix dead ends. Also approved: trust layer (named people, standards and independence page, conflict-of-interest register, monthly transparency note), "suggest a record or correction", freshness and coverage indicators, more languages starting with German and French.
- **Model choice (owner, 1 Dec 2026):** use Claude Fable 5.2 for advanced research and analysis jobs (clause-level law coding, accuracy rechecks, verification of backfills); the coordinating session and routine engineering stay on Opus 5.5.
- **Unique user tools (proposed 1 Dec 2026, built on aipolicy's own coded data):** Compliance Navigator (information, not legal advice), Law Comparison Workbench, Provision Library, Deadlines Calendar, Model Governance Card, Country Brief Builder, "Am I affected?" (public-sector algorithms + rights), Evidence Explorer. Foundation first: the AI Law Provision Matrix (Fable 5.2).
- **Blanket approval (owner, 1 Dec 2026):** "you have my full approval to build and use whatever you deem as useful and appropriate." Covers the unique tools above, the ten improvements, the audience and trust work and the original products. Standing rules still apply: AI stays off until "switch AI on"; new public wording is DRAFT for approval; no real hosting, payments or credentials without the owner; no deletion of records; public data only.
- **Clarity and home page (owner, 1 Dec 2026):** everything must be organised so a visitor is never confused about what is being done, proposed or presented (status labels: live / in build / planned, consistently). Home: under the four arms, a visual architecture of aipolicy showing how the platform is built and what it includes. Remove the Home "The Problem" and "Alignment" sections; About gets one paragraph on how aipolicy approaches alignment; the separate /alignment/ page is retired with a redirect to that paragraph.
- **Hero and wording decisions (owner "do as you think is best", 1 Dec 2026):** the hero phone is replaced by a compact animated architecture of aipolicy with "See how aipolicy is built →" opening a full page (/how-aipolicy-works/, also the "Start here"); the full architecture section is removed from lower on Home; the phone moves to /get-app/. Status words Live / In build / Planned; Databases "Live" (Bias Registry "In build"); Advisory on-request services "Live", reviews of deployed AI "In build"; one sentence everywhere: "Every record is checked against its source before publication."; "Report an incident (in build)"; "aipolicy monthly" lowercase everywhere; update-frequency metadata monthly; old hero figures stay removed; "Reporting is open now" → in-build wording; "multilingual reach" reworded to what is true. All wording stays DRAFT for the final approval.
- **First-release approval delegated to the lead engineer (owner, 1 Dec 2026):** "Until [then] approve whatever you think you are confident. Only when monthly updates happen, then I would want a human to check them and then approve from the admin." Rule: the first release of the AI Law Provision Matrix and of the observatory trackers is approved by the lead engineer (an AI model, Claude) only for items that pass an independent Fable 5.2 check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail or cannot be verified stay in the review queue for a person. Approvals are recorded under a dedicated, clearly named staff account ("aipolicy first release — AI-checked"), audit-logged, and reversible from the admin. Every monthly update after the first release goes to the admin review queue and is approved by a person; no automatic approval. Public method wording must say this truthfully (first release checked by program and an independent AI check; monthly updates approved by a person) — wording DRAFT for the owner.
- **Keep growing the data (owner, 1 Dec 2026):** "keep pushing and strengthening the datasets and observatories whenever there is room for growth, without compromising quality and credibility." Standing rule: every database and tracker keeps a written growth list (coverage gaps, sources not yet read, blocked sources needing a person, new official sources); each build wave takes items from it. Growth never relaxes inclusion criteria, verification or the review rule (first release: independent Fable 5.2 check; monthly updates: a person approves).
- **Structured periodic updates for every database and observatory (owner, 1 Dec 2026):** "all these databases and observatories need to have an infrastructure and setup which allows for smooth structured periodic updates, monthly for now, but could become more frequent at some point next year." Builds on the existing schedule system (docs/AUTOMATION.md: one frequency per database, observatory, tracker, source and job; monthly by default; a faster frequency is proposed with its cost estimate and confirmed by a Super Administrator). Rule: every database, observatory tracker and the Provision Matrix re-check must be a registered target of the monthly cycle with its own collector or admin-entry path, its own review queue, "last updated" and staleness flag; nothing is hard-wired to "monthly" so a target can move to fortnightly, weekly or daily by a setting, not a code change. Checked end to end (dry-run of a full cycle) before the next preview.
- **Databases vs observatories: the dividing rule (owner, 1 Dec 2026: "adopt all … it has to be credible and a sound distinction").** Databases are **the record of how AI is governed**: laws and their provisions, regulators, enforcement, incidents, public-sector algorithms, remedies, impact assessments, evaluations and audits, standards — complete registers within a stated scope, one checked, citable record per item ("what exists, what happened"). Observatories **watch AI itself and its effects**: frontier models, safety practice, risk, economy and society, research, geopolitics of compute — question-led monitoring with trackers, indicators and time series ("what is changing, what does it mean"). Rule: anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back, never stores it again. Consequences: (1) compute thresholds in law move to Law & Standards / the AI Law Provision Matrix (threshold provision with value, unit and status), shown in the Geopolitics observatory as a view; (2) export controls and chip measures become a Law & Standards record type, shown in the Geopolitics observatory as a view; (3) the AI Research observatory keeps only monitoring (topics, institutions, conferences, trends) and links to Research Publications for the papers; (4) observatory trackers stay and are also offered as open data; (5) a one-line explainer of each arm wherever it appears (DRAFT): "Databases are the record of how AI is governed. Observatories watch how AI itself, and its effects, are changing."
- **Freedom to reorganise (owner, 1 Dec 2026):** "you should have the freedom to reorganize things as you best think works for the platform, also ask your specialized agents to help you with these categorization or sources or advice." The lead engineer may restructure arms, databases, observatories, tools and naming where that makes the platform clearer and more credible, using specialist reviews. Standing limits unchanged (wording DRAFT for approval, no data loss, AI off, public data only).
- **Landing page design pass on Fable 5.2 (owner, 1 Dec 2026):** after the current work is integrated, a Fable 5.2 design pass refines and substantially enhances the home page: "the existing design but much more advanced in visuals, featuring and whatever you think would be necessary." Keeps the brand, palette, typography and layout language; raises visual quality, motion, data storytelling, featured content and usability (usability review findings). Wording changes DRAFT for approval; no mock data presented as live.
- **Research-grade roadmap adopted in full (owner, 1 Dec 2026):** "do whatever it takes to fully address all the points … literally all. use fable 5.2 if and when needed … advanced and credible info … organize work as you best think." docs/ROADMAP-RESEARCH-GRADE.md (workstreams A–G, four waves) is approved and is executed after today's integration and publication; the lead organises sequencing, agents and models (Fable 5.2 for legal coding, link extraction, verification and research-heavy work). Standing rules unchanged.
- **Everything visible is Live (owner, 1 Dec 2026: "ok then everything should appear live").** Status labels on public pages: only Live. Built features that cannot operate yet (Ask aipolicy, AI-written news/briefings/summaries, subscriptions, e-mail sending, Bias Registry intake, Advisory reviews of deployed AI, real-time alerts) are hidden from public pages and the app until their prerequisite exists, then switched on and shown as Live; they stay complete in code and admin. CLAUDE.md content rules 1 and 4 updated accordingly. An activation checklist ("to switch on X, provide Y") goes to the owner with the final report. Never label something Live that does not operate.
- **Architecture visuals and platform-wide design language (owner, 1 Dec 2026: "these architecture concepts are … brilliant … make sure in the advanced platform design you can use such skills to advance the overall platform").** Use all three concepts (scratchpad/arch-concepts → to be copied into design/arch-concepts/): C "The Blueprint" (building section) for the home page, with A's "Follow one record" stepper in its expanded version; A "The Assay" for the method / how-we-verify pages; B "The Living Map" for the Knowledge Engine / law-in-action views once those links are live. The Fable 5.2 design pass extends this information-design language (ink on paper, red annotations, meaningful motion, peelable layers, follow-one-record, reduced-motion complete at rest, list alternative) across the platform: database and record pages, observatories, the Provision Matrix, Research & Analysis tools, News & Publications, About and the admin's overview screens. Statuses follow the "everything visible is Live" rule.
- **Intro film (owner, 1 Dec 2026):** about 2 minutes is the main film, 60 s cut as teaser; text only, original light music; never the words "in development"/in build/planned; treated as ready for publishing. It includes Ask aipolicy, Report AI bias and the Research Lab (launch version) and is integrated into the home page hero ("Watch: aipolicy in 2 minutes") as soon as the final version is rendered; the owner suggests small changes after everything is complete. A pre-launch version without the not-yet-operating features is kept in case the site is published before those features are switched on.
- **Fable 5.2 for all visual design (owner, 1 Dec 2026):** the landing page, the intro film, illustrations and the platform-wide design pass (prototypes and their porting into the site) are done on Claude Fable 5.2.
- **Open downloads without login (owner, 1 Dec 2026: "yes").** All CC BY data downloads (database exports, observatory tracker CSV/JSON/data packages, Provision Matrix CSV, monthly releases) are available without an account. Rate limits and abuse protection stay; third-party text keeps its own licence terms; personal data never appears in exports. Accounts remain for Follow, Ask aipolicy and subscriptions. Monthly versioned releases with DOIs on Zenodo follow in roadmap wave 1 (needs the owner's free Zenodo account).
- **Fable 5.2 for complex work (owner reminder, 1 Dec 2026):** use Claude Fable 5.2 whenever a task is complex — research, legal coding and verification, design, film, data analysis, architecture and integration-critical engineering. Routine, mechanical tasks may run on other models.
- **Detailed methodology everywhere (owner, 1 Dec 2026):** the AI Law Provision Matrix gets a detailed methodology section (how it is made and how every figure is calculated), and the same applies to every database, observatory and tool that shows figures or classifications: scope and inclusion, sources, definitions, evidence, checking and approval, exact calculation of every figure and chart, update cycle, limits, versions and citation. Plain language first, technical detail expandable; wording DRAFT for approval; content from the code, never beyond it.
- **Matrix: per-law first release and general laws (lead, under the owner's delegation, 1 Dec 2026).** First release is scoped per law: a newly coded law's independently confirmed, unchanged, quote-passing answers may be approved on the AI-checked basis once; every later change to an existing law is approved by a person (migration 363). Instruments carry `scope_type` (`ai_specific` | `general_law_ai_relevant`); general laws relevant to AI (lead's short list: EU GDPR, Illinois BIPA) are always labelled, filterable in the page, API and CSV, and never mixed into AI-law figures. Codebook v3.1 sentences (statutory-minimum rule for min_amount; user-number threshold = partly; practice vs output-content split; general-law convention) are adopted and must be published in codebook.ts.
- **Matrix methodology wording decisions (lead, 1 Dec 2026):** the methodology names the lead engineer as an AI system (Claude) acting under the owner's delegation; it shows the blind-check agreement (91 % on four batch-3 laws) beside the higher rates; the list of laws shown is read from the live API; GDPR amendment status is treated as resolved from the EU Publications Office's official data (no amending act; one consolidated version), recorded with that source.
- **Truthful verification wording (lead, 1 Dec 2026, from the methodology audit).** The platform-wide sentence "Every record is checked against its source before publication." is not true for every record (Algorithm Register entries are not checked one by one; 265 published records lack a quoted source; initial collections were bulk-published by owner decision on 24 Nov). Until a verification campaign closes the gap, public wording says only what is true per database ("Every record links to its official source"; "checked against its source" only where it is), and texts claiming individual review "by a person" are corrected to the actual basis (owner bulk decision 24 Nov / AI-checked first release / person approval of monthly updates). Wave 1 adds a Fable verification campaign that adds quotations and checks for the 265 unquoted records and samples the Algorithm Register.
- **Methodology audit fix pass (lead delegation, 1 Dec 2026; docs/METHODOLOGY-CODE-GAPS.md, status column).** Rules fixed in code, each with a test (`api/test/methodology-audit-fixes.test.ts`): (1) **dates of different precision** are compared at their own precision at a window boundary (a month- or year-precision date counts when its month or year is the boundary's or later; "before" is the exact opposite); (2) on monthly charts a **year-only date** is counted as "year only", not "undated"; (3) **caps** stay (400 marks, 2,000 value series) but are disclosed: total, drawn, not drawn and a note are served, and the newest items are drawn; (4) **"Other"** counts items once; (5) **one rounding rule for shares**: whole per cent, half up, "<1" and ">99" at the ends, none without a denominator; (6) **"jurisdictions"** counts a record for its main and for every other jurisdiction it names — the country filter's rule; (7) **one vocabulary**: a target is "stale", a record "possibly outdated", a tracker compiled on one date "point-in-time" (due for re-compilation); (8) trackers serve items under every catalogue status except planned and retired. Decisions the owner may reverse: **Governance Implementation is labelled "monthly"** (catalogue and registry now agree with the owner's label of 24 Nov; it was "irregular"); **Research Publications** stays out of the Databases index but is searchable and is counted in Compare and Trends only while it has published records; its citation points to /research-publications/. Migration 365 (texts and the search view only).
- **Launch configuration (owner, 1 Dec 2026):** "once I launch the platform online I will activate AI and let the registry fully active." The public launch happens together with switching on AI and the Bias Registry intake. The site is built and previewed in its launch configuration: features.json switches for Ask aipolicy, AI-written news/briefings/summaries, Bias Registry intake (Report AI bias, registry pages), Research Lab and Advisory reviews ON in the launch build, with their wording in present tense (no "will appear", no in-build labels). The pre-launch configuration (switches off) stays available for any non-launch deployment. Features that need accounts the owner opens at launch (payments, e-mail) follow the same rule once the owner confirms them. AI stays OFF in this development environment until the owner says "switch AI on".
- **News publication named "aipolicy News" (owner, 1 Dec 2026).** The news publication's name becomes "aipolicy News", written with the aipolicy wordmark ("ai" in red, "policy" in ink, then "News"), so it reads as the platform's own news, like the strip "aipolicy News & Publications". Replaces "AI Policy News" everywhere it is the publication's name: the /news/ masthead (brand span at masthead size; subtitle unchanged), cover-card and page kickers, page, Open Graph and Twitter titles, site content, the app, admin labels, e-mails (alerts, monthly section kicker), RSS feed title, Google News sitemap publication name, OpenAPI descriptions and the default AI prompts. Plain text where HTML is not available (titles, meta, feeds, e-mail text parts, admin). Unchanged: historical texts (changelog entries, corrections history, past newsletter editions, migrations) and the generic phrase "AI policy news" where it names the topic. Owner-approved, not DRAFT; docs/WORDING-PACK-NEWS-PUBLICATIONS.md.
- **Bias Registry statistics count reviewed reports only (owner, 1 Dec 2026).** A report enters the public statistics only after a reviewer has coded it (and not as "Not credible"), never on arrival. Replaces the as-built rule (counted from arrival unless declined, merged or "Not credible"). Code change plus the methodology text (`registryAsBuilt`) follow.
- **App published at launch (owner, 1 Dec 2026).** Launch day includes publishing a current app version, so /get-app/ works from day one (launch checklist step). Until then the page says no version is available.
- **Strategy 9.5 adopted (owner, 1 Dec 2026; docs/STRATEGY-9.5-2026-12-01.md).** Added to the roadmap: (1) a published accuracy study with named outside checkers and per-jurisdiction editors; the study design is built now, reviewers are recruited by the owner; (2) **changes over time as a standing mechanism**: every matrix answer keeps a dated version history: each monthly update that changes an answer creates a new version with its own quotation and text version, never overwriting the old one, plus back-coding of earlier texts (drafts, adopted, amended); a "What changed in the text" view per law; (3) **duties on the state**: the duties a law places on government itself, with deadline and dated delivery status ("Done on [date], source" / "No official notice found as of [date]"), updated through the monthly cycle — to be built in full, updatable; (4) "Test the matrix" open test set from the human-checked answers; signature: the yearly AI Regulation Panel (jurisdiction × quarter × questions). Owner on public wording: the method states that human experts approve the answers and will continue to approve them — worded only as far as it is true at each point (see the lead note in the wording pack): the first release was AI-checked under the owner's delegation; every later change is approved by a person.
- **Over-time and state-duties design decisions (owner, 1 Dec 2026; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md).** D1: back-coded earlier texts of a law are released like the first release — AI-checked (independent Fable confirmation), approval basis `first_release_ai_checked`, once per text version; all later monthly changes are approved by a person. D5: public history shows approval basis and date only; approver names stay in the admin (outside expert reviewers named with their consent). D6: a Bias Registry report a reviewer has coded "Unverified" counts in the public statistics (only reviewed reports count; "Not credible", declined and merged never count). Lead (D2, D3, D4, D7): no intermediate drafts in the first pass; duties on the state as a separate codebook, not matrix questions; no new catalogue entry; Law & Standards legal statuses gain `vetoed`, `rejected`, `lapsed`.
- **Research-grade roadmap scheduled for next week (owner, 1 Dec 2026).** Waves 1–4 of docs/ROADMAP-RESEARCH-GRADE.md (with its additions, except S2/S3/registry rule which ship now) start next week, after this publication. This publication: everything built so far plus S2 changes over time, S3 duties on the state and the Bias Registry rule. No new tasks are added before then.
- **Regulation calendar deleted (owner, 1 Dec 2026).** The Intelligence Hub page `/intelligence-hub/calendar/` ("AI regulation calendar") is deleted, not hidden: none of the 285 published records held a dated milestone, so a visible menu entry led to an empty page (persona review 2, task 3.3). Removed: the page, its two Hub menu entries, the calendar views in `components/hub/ThinPages.jsx` and `Directory.jsx`, the `calendar` block of `content/hub/ui.json`, the "Calendar" box of `content/plain-words.json`, the glossary's links to it, the entry in `content/arms/analysis.json` `more` and in the header's arm list. The old address forwards to `/intelligence-hub/` (`scripts/seo-redirects.mjs`). Code and pages only: no record, milestone or date was deleted; the milestone tables and the public data route `GET /v1/intel/calendar` stay (the Hub's overview and monthly functions read the same milestones). The **Deadlines Calendar of next week's roadmap is a new build**, on dated milestones that exist by then; it does not revive this page. The AI Research observatory's "Conference calendar" tracker is a different thing and is unchanged. Recorded in docs/CODE-AUDIT-2026-12-01.md.
- **Enforcement alerts: nothing public offers them (owner question, 1 Dec 2026; persona review 2, task 6.4).** Checked: the Enforcement tracker's pages and wording, the follow button on country pages, the account page ("Your e-mail update lists … news articles, Intelligence Hub records and Hub developments"), the follow options the API offers (`GET /v1/account/options`: countries, news sections, Hub themes), the alert e-mail settings, pricing, the app, the architecture texts and the API description. No public place offers or suggests an alert, a follow or a feed for the Enforcement tracker, so there was nothing to delete; the review's failure was the absence of such an alert, not a false offer. The alerts that operate (news and Hub follow, daily or weekly e-mail) are kept as they are.
- **Persona review 2 fixes (lead, 1 Dec 2026; wording DRAFT in docs/WORDING-PACK-LAUNCH.md "Persona review fixes"; Changelog v1.16.3 DRAFT).** D1: the count of databases and groups has one source (`site/src/lib/database-count.js`, from `content/arms/databases.json` `cards`); no count is typed into a text. D2: a decision under appeal reads "Decided, under appeal. The decision is not final." D3 and D4: two Enforcement records corrected through the data release's correction route (`api/data/releases/2026-12-01/accuracy-recheck/persona-review-corrections.json`, manifest step `persona-review-corrections`): EN-ECC1A6EF keeps "Overturned or annulled" and now quotes the Garante's own notice of the Tribunale di Roma judgment n. 4153/2026; EN-E602BCA1 moves from Ireland to the European Union (jurisdiction of the authority). D5: "110+ jurisdictions in scope" everywhere (owner figure of 25 Nov). D6: the Frontier AI figure "Releases with disclosure checked" states the first-release AI check. "Sign in to follow" carries the country through the sign-in (`?next=` with `follow=`).
- **Wave A final and standing corrections (matrix lead, under the owner's delegation, 1 Dec 2026).** Every recommended verdict of the blind second coding of Wave A is accepted (`api/data/law-provisions/text-versions/wave-a-blind/verdicts.json`), including California SB 1047 / monitoring after deployment = Present (the blind reading); final values in `text-versions/wave-a-final/` (approval basis `first_release_ai_checked`, D1; agreement 118 of 124, 95.2 %). Four coding-rule clarifications are adopted as DRAFT (docs/LAW-PROVISION-MATRIX-METHOD.md, "Coding-rule clarifications of 1 December 2026"): "prohibited practice" only for texts worded "shall not deploy … if"; sending a policy document to an authority is documentation, not registration; a yearly review of a protocol is not monitoring; keeping only a stop or shutdown capability is human oversight "Partly". New York ch. 699: standing `law`, in effect from 2026-03-19, end of the period open (needs a lawyer). Colorado SB 24-205: standing `law`, duties applied from 30 June 2026, replaced on 1 January 2027 by SB 26-189; the federal court order of 27 April 2026 barring the Attorney General from enforcing it is recorded as reported in the Final Fiscal Note of SB 26-189. Corrections C1–C5 and N1–N5 (STANDING.md) are applied to released data by the new data-release step `standing-corrections` (sealed files not edited; nothing deleted; answer notes recorded as corrections with their reason), to the method copy as DRAFT (docs/WORDING-PACK-PROVISIONS.md, "Standing corrections (1 Dec 2026)"), with Changelog v1.16.4 (DRAFT).
- **Ask aipolicy: chat layout and one free question (owner, 2 Dec 2026).** Ask aipolicy becomes a full chat experience (conversation history on the left, chat in the middle, composer at the bottom, like common LLM chat apps). Every free account (signed in by e-mail) gets one free question with a full answer; from the second question the 'paying subscribers' message and the plans appear. A daily overall cap on free questions keeps costs inside the AI budget (operations cap USD 40/month); when the cap is reached, the free question waits until the next day. Amends the 30 Nov decision (paid only) and CLAUDE.md rule 4 (owner to approve the CLAUDE.md wording).
- **"On the record this month" moved to News (owner, 2 Dec 2026).** The section "What is new, and what it shows" (components/home/HomeLive.jsx) leaves the home page and is shown on the News & Publications front page (/news/), below the day's stories. Wording unchanged.
- **Every finished change is always published (owner, 2 Dec 2026).** Standing rule, added to CLAUDE.md: after each finished and checked change, republish the affected previews (website, app, admin) and tell the owner what is visible.
- **Pricing page hidden (owner, 2 Dec 2026).** "Delete the pricing category, I do not need it for now." The Pricing page (`/pricing/`) and every public link to it are hidden in both build profiles by a new feature switch `pricingPage` (off; site/src/content/features.json, with `pricingPage: []` in api/src/routes/features.ts FEATURE_NEEDS). The code (pages/pricing.astro, components/account/Pricing.jsx, content/pricing.json) stays. lib/features.js: `plansOnSale()` = subscriptions operate (the former `pricingListed()`); `pricingListed()` = plans on sale and `pricingPage` on. Paid subscriptions still operate at launch: the Ask aipolicy paywall and daily-cap cards keep saying Ask continues for paying subscribers and lead to `/contact/` ("Ask about a subscription", DRAFT, docs/WORDING-PACK-LAUNCH.md "Pricing hidden (owner, 2 Dec 2026)"), since the account page has no checkout of its own; "Subscribe" under the home film leads to the aipolicy monthly sign-up (`/newsletter/#subscribe`); the menu, app More page, account "See plans" and sitemap entries are not shown; `/pricing/` forwards to `/` (302, scripts/seo-redirects.mjs). Stripe's cancel address (api/src/routes/commerce.ts `/pricing/?checkout=cancelled`) is unchanged: no checkout can start while the page is hidden, and the address would forward home. To bring the page back: set `pricingPage` on (or list it in profiles.launch.on) and rebuild.
- **No search icon on the home page header (owner, 2 Dec 2026).** Search stays on every other page and in the phone menu.
- **Home order: architecture after the four arms (owner, 2 Dec 2026).** "How aipolicy is built" (the expanded Blueprint, `#built`) moves up to follow "Four arms, one record". Order: hero → Four arms, one record → How aipolicy is built → In plain words → Why aipolicy → What brings you here (last). Only the order changes (components/HomePage.jsx); wording unchanged; the hero link "See how aipolicy is built ↓" still points to `#built`. Same day, owner-approved: quieter-than-flat home backgrounds (styles/home-bg.css: a faint drafting grid and warm wash in the hero, alternating paper bands, a short red hairline at each section start, a soft glow in each arm's colour), CSS only, no new motion.
- **Film captions off by default (owner, 2 Dec 2026).** The text-only film shows its own text on screen; the caption overlay (e.g. "Four arms, built on the same records.") is no longer switched on automatically on Home, About and Press. Captions stay available from the player's CC control.
- **Owner delegation (2 Dec 2026): "improve and change whatever you think is needed."** Lead applied: footer blurb uses the new hero line; CLAUDE.md rule 4 updated to the free-question rule, e-mail alerts and hidden Pricing; polish pass across the site.

## Home hero and header reorganised (owner, 2 Dec 2026)

- **Buttons.** "Ask aipolicy" (red) and "Report AI bias" (black) moved from the header of the home page into the hero.
  They take the places of "Explore Databases" and "Explore Observatories", and each shows only while it operates.
  An Explore button takes the place of any that is hidden. Other pages keep both buttons in their header.
- **Menu.** The last menu item is renamed "About" (was "aipolicy", linking to /services/). It now links to /about/ and
  its menu keeps About, How we verify, Advisory and Contact.
- **Film actions.** "Subscribe" and "Download the app" under the film are smaller, sized to their text rather than full
  width.
- **Background.** The home header is transparent over the hero until the page scrolls, so header, hero and background
  read as one surface. The hero runs straight into the four arms without a paper-2 band.
- **Moving visual (rejected).** Blueprint traces with travelling red signals were tried and rejected by the owner the same day ("unprofessional"), as were a dark ink hero, a deeper warm sand hero and four further directions (C–F). The hero keeps the subtle drafting grid until the owner chooses.
- **Silent preview loop.** Earlier the same day, the film got a silent preview loop: a 12-second muted excerpt (the
  four arms) plays in the monitor after 3 seconds, on screens of 761px and wider only (film.files.loop).
- **Wording.** "About" is the owner's own wording; no other new words were added.

## App redesign: five tabs and a minimal menu (owner, 2 Dec 2026)

- **Tab order (owner).** "I want 2 buttons on the left, two on the right and the middle button": Research · Databases ·
  **Home** (centre, the aipolicy mark) · Observatories · News. Each tab opens the website's own page of that arm
  (/research/, /databases/, /, /observatories/, /app/news/ with the News | Publications switch), so the app stays in sync
  with the website. The tab names are in one list, `content/app.json` `tabs`. The owner asked for "Datasets" and then
  confirmed the website's label "Databases".
- **Home (owner).** The website home's content, arranged for a phone, with **Ask aipolicy** and **Report AI bias** as the
  two buttons at the top. Both stay behind their feature switches (lib/features.js `ask`, `biasReporting`): hidden
  cleanly before launch.
- **Menu (owner).** "On the top side where the button to login or signup is … a minimalist option which shows about us,
  contact, advisory." The app's top bar shows the account button (while accounts operate) and a ⋯ button that opens a
  bottom sheet: About, Contact, Advisory first, then every other website page in quieter folded groups. The More tab
  and page are folded into it; /app/more/ still opens the same menu as a page.
- **App only.** The app has its own top bar (components/app/AppHeader.astro) and styles (styles/app-shell.css, written
  into app pages only), so the website's files are unchanged by this work.

## Research page trimmed; app home first screen (owner, 2 Dec 2026)

- **Research & Analysis page.** Three parts are deleted:
  - the "In plain words" box and the Ask aipolicy banner under the hero;
  - the "Our research" heading and its line;
  - "Who it's for" and "How it works". These stay on the Bias Registry page, which shares the component and is
    controlled by its `noWho` option.

  Ask aipolicy is still reached from the jump links, the header and the app.
- **App home, first screen.** It holds three things, top to bottom:
  - the heading set as a poster ("Fair" in red; "AI," and "for all." on their own lines);
  - the film as a clean screen with no monitor. The silent loop starts by itself after 3 s, also on phones in the app.
    The film line, the full / 60-second switch and Subscribe are never shown in the app.
  - Ask aipolicy as a chat-style prompt bar, with Report AI bias as a quiet second action.

  Everything else on the app home comes only on scrolling.

## 2 Dec 2026 — Changes over time is a core rule for every dataset (owner)

Owner: "Changes over time yes this. we need to keep this right."

Binding for every database and observatory, including those added later:

- **History is kept.** No change to a record overwrites its history. Every change is a dated version saying what changed, when and why. Two kinds of change are kept apart:
  - the world changed;
  - we corrected our reading.
- **Monthly snapshots.** Every approved monthly update takes a dated snapshot of each dataset.
- **Two kinds of time series, always labelled:**
  - **(a) "When it happened"**: built from dates stated in the sources, never estimated.
  - **(b) "What our record shows each month"**: counted from the snapshots and never backfilled.
- **Status history.** Status changes (commitments, deadlines, cases) keep their full dated history, with the evidence for each step.
- **Public "Over time" charts** appear only once a series has at least 3 monthly points. Each chart has a table view and a CSV download.
- **Plan:** implemented in the Monday plan, `docs/prompts/MONDAY-2026-12-07.md`, Phase 4 item 5.

## 2 Dec 2026 — Publish first, review later (decision P, owner)

Owner: "these changes and databases observatories could be automatically published, then from next monthly update I could accept or reject them."

**Automatic publication.** New research records, and the new databases once they reach their go-live thresholds, are published automatically after an independent source check.

**Label until reviewed.** Each such record carries the existing "not yet reviewed by a person" label. It shows as Verified only after the owner accepts it. The owner accepts or rejects these records from the next monthly update onwards.

**A reject unpublishes.** The record is never deleted. Substantive corrections to public records are logged publicly.

**Held for the owner's review, never auto-published:**
- records that name a private individual;
- "not kept" commitment statuses;
- procurement "bought but not registered" leads;
- records the checker marked uncertain;
- records from batches that failed the 10% check gate;
- anything in the Bias Registry.

**Wording.** For the Monday job only, new public wording may be published, and is listed in `docs/WORDING-PACK-MONDAY.md` for later review.

Recorded in `docs/prompts/MONDAY-2026-12-07.md` (version 3).

## 2 Dec 2026 — aipolicy AI Accountability Index (owner)

The owner asked for a built-in, credible composite index, placed prominently in Research & Analysis and updated monthly.

**Design**
- Six equal pillars: rules, rules in practice, visible systems, tested systems, enforcement, redress.
- Indicators are coded only from aipolicy's own published records.
- The paper-vs-practice gap is a headline figure.
- Incidents are context, never part of the score.
- Missing data is never counted as zero. A jurisdiction is scored only when 80% of the indicators in every pillar are recorded.
- The method follows the OECD/JRC handbook, with rank ranges rather than single ranks.
- The index is labelled "Pilot edition" and "built for peer review".
- There is a "Challenge a score" route.
- Firewall: Advisory never advises any government on its own score.

**Approval**
- The owner approves the first public edition.
- After that, monthly editions publish automatically under decision P.

**Plan:** `docs/prompts/MONDAY-2026-12-07.md`, Phase 6.

## 7 Dec 2026 — Regroup into 8 databases in 4 groups and 4 observatories (Monday prompt, Phase 1)

Approved by the owner in the job prompt: the 8 database names, the 4 group headings (The rules, The systems, The harms, The consequences) and the 4 observatory names. Record written in Phase 5 (completeness audit, 8 Dec 2026), from the Phase 1 plan and commits.

- **Presentation layer only.** Labels, menus, pages, filters and forwards change; tables, record ids, `ds_datasets.id` values, API slugs and record addresses stay. No table is merged and nothing is deleted (migration 375 changes labels only; 376 one text). Plan: `docs/PHASE1-PLAN.md`.
- **One source of truth for the grouping:** `api/src/modules/datasets/grouping.ts` (databases with their parts, groups, observatories, research tools); search labels, the coverage report and the monthly update read their names and order from it; the admin menu has its mirror in `admin/src/grouping.js` (DB_GROUPS, DATABASES_8, OBSERVATORIES_4) with reviewed / awaiting review / held counts (`GET /grouping/counts`).
- **Merged databases are one page with parts** (sections or filters per part); the old part pages stay at their addresses.
- **Observatories are views over records, not databases** (`docs/OBSERVATORIES.md` section 0). AI Research Intelligence becomes a tool inside Research & Analysis; Research Publications its library.
- **Old addresses forward** (list: `docs/REDIRECTS-2026-12.md`; checked by `site/scripts/check-redirects-2026-12.mjs` in every build).
- **Record counts unchanged:** 13014 before and after (`docs/PHASE1-COUNTS-BEFORE.txt`, `docs/PHASE1-COUNTS-AFTER.txt`).
- Geopolitics records that fit neither observatory stay stored, not shown (`docs/PHASE1-HIDDEN-GEOPOLITICS.md`; next entry for the owner's decision on agreements and investments).
- Open for the owner: part pages that keep their part's old name as their heading (renaming them is copy).
- Wording: `docs/WORDING-PACK-MONDAY.md` ("Phase 1").

## 7 Dec 2026 — International agreements shown in the AI Policy Pipeline Observatory (owner)

The owner decided (7 Dec 2026, 13:50: "as you think best fits") where the international agreements of the former AI Geopolitics & Strategy view go after the Phase 1 split.

- The 37 Law & Standards records of kind `agreement` are shown in the **AI Policy Pipeline Observatory** as an observatory view: the link and count "International agreements and declarations (AI Law & Standards Database)" to `/intelligence-hub/international/`. The count is of published records only.
- They stay records of database 1 (AI Law & Standards Database): nothing moved, ids unchanged.
- The 3 Strategic Measures of the track "investment" stay out of public view. Their tracker returns, in the Policy Pipeline Observatory, once it passes its own public rule (INVESTMENTS_PUBLIC_RULE).
- Code: `HIDDEN_GEOPOLITICS_DRAWS` is empty; the draw `agreements` is in the policy-pipeline part `strategies` (`api/src/modules/datasets/grouping.ts`); the link in `geopoliticsProduct` (`api/src/modules/observatories/trackers/safety-geopolitics.ts`); the part's `scope.related` in `site/src/content/arms/observatories.json`.

Record: `docs/PHASE1-HIDDEN-GEOPOLITICS.md`.

## 7 Dec 2026 — Where to turn: database 9 (Monday prompt, Phase 2 A)

Approved by the owner: the name "Where to turn" and the description *"Who oversees AI where you live, and how to challenge a decision made about you by an automated system."*, in the group "The consequences".

- **One record = one route** (one country or sub-national unit, one kind of decision, one authority), on the shared observatory scaffold: `obs_records` + `wtt_routes`, migration 377 (reversible; nothing is deleted). Field keys are the research file's own snake_case keys (`docs/WHERE-TO-TURN.md` §2). Every field has a supporting quote (one claim per field); a field the sources do not address reads "not stated".
- **Publication under decision P** (2 Dec 2026): the importer publishes a route only when its independent check passed and the batch gate is recorded as passed; it then shows "not yet reviewed by a person" until the owner accepts it. Uncertain or failed routes, routes with a held reason and routes naming a private individual are held (`pub_holds`, rule 6). Two database triggers enforce this (`wtt_route_complete`, `wtt_owner_decision_needs_passed_check`).
- **History from the first record:** record versions through the scaffold; dated snapshots after each import run that published something and in the monthly snapshot job before the dataset is listed (`SNAPSHOT_BEFORE_LISTING`); snapshots are served publicly only once the dataset is public.
- **Hidden until the go-live threshold** (20 jurisdictions with at least 2 checked routes each): `ds_datasets.public = false`, unlisted in the data dictionary, site feature `whereToTurn` driven by `site/src/content/where-to-turn-live.json`, which the job `where-to-turn:live` writes. The Databases page, the Hub entrance, the "How it is built" list and the computed database count leave it out while it is off.
- **Owner review:** admin review queue sorted by risk with Accept / Reject (unpublish with a reason; public Corrections entry) / Fix, Approve / Decline for held routes, and an Excel export for review.
- The first batch is **not imported yet**: `batch-1.jsonl` has no check results or gate file, so every route would be held.
- Record: `docs/WHERE-TO-TURN.md`; wording: `docs/WORDING-PACK-MONDAY.md` ("Phase 2 A — Where to turn").

## 7 Dec 2026 — Commitments Tracker, inside the Frontier AI & Commitments Observatory (Monday prompt, Phase 2 B + Phase 10 A statuses)

Approved by the owner: the name "Commitments Tracker" and the description *"Every public promise AI companies and governments made about AI safety, broken into single promises, with the evidence of whether it was kept."*

- **One record = one single promise**, on the shared observatory scaffold: `obs_records` + `ctr_promises`, migration 378 (reversible; nothing is deleted). A new dataset (`commitments-tracker`, ids CT-…), not an extension of the older Safety Commitments tracker (migration 311), which stays unchanged; carrying its records over is a proposal for the owner.
- **Final status schema now** (Phase 10 A built in): kept, partly kept, not kept, withdrawn, not yet assessed, not yet due, extended; check-by date with its basis and "what would show it was kept"; extended keeps both dates and the announcement. Database checks: no evidenced status without the evidence's address and words; extended needs the announcement; not yet due needs a check-by date.
- **Two status layers.** The assessed status is internal; the public status is written by the trigger `ctr_promise_status`. An assessed "not kept" without the owner's acceptance is shown as "not yet assessed" with no evidence (rule 6); the record itself is published under decision P. Accept / do not accept in the review queue; a later change clears an acceptance.
- **Status history from the first change:** `ctr_status_history`, append-only, written by a trigger (dated, with the evidence); public endpoint `/v1/commitments-tracker/records/:id/status-history` shows each entry as it was shown at the time.
- **Hidden until the go-live threshold** (every signatory × each of the 8 items of the 2023 White House and 2024 Seoul commitments: 280 pairs, published and checked): `ds_datasets.public = false`, unlisted in the dictionary, site feature `commitmentsTracker` driven by `site/src/content/commitments-tracker-live.json` (job `commitments-tracker:live`); the observatory's part link "Commitments Tracker" carries `liveWhen`.
- **Owner review:** queue sorted by risk, Accept / Reject / Fix, Approve / Decline, accept-not-kept / reject-not-kept, "Due soon" (60 days + overdue), Excel export.
- The importer (`commitments-tracker:import`, research files `api/data/research-2026-12/commitments/*.jsonl`) is built but **not run** in Phase 2.
- Record: `docs/COMMITMENTS-TRACKER.md`; wording: `docs/WORDING-PACK-MONDAY.md` ("Phase 2 B — Commitments Tracker").

## 7 Dec 2026 — Public AI Procurement Database, database 10 in "The systems" (Monday prompt, Phase 2 C)

Approved by the owner: the name "Public AI Procurement Database" and the description *"What governments buy: public contracts and tenders for AI systems, linked to the official notice."*

- **A new database, not the old one.** The AI Procurement & Vendor Database (`procurement`, `pr_procurements`) stays removed (25 Nov 2026, migrations 256/273). The new one has its own id `public-procurement`, table `ppr_contracts`, ids PP-…, pages `/public-procurement/`; migration 379 (reversible; nothing deleted).
- **One record = one contract award or tender**, as one official notice states it; it counts only when the notice itself describes an AI or automated-decision system (`why_ai_quote` required by the trigger `ppr_contract_complete`); decision P publication only after a passed check (`ppr_owner_decision_needs_passed_check`).
- **Written, versioned search rules** (`ppr_search_rules`: UK-1, EU-1, US-1, written before searching; a change is a new version with a required reason), published on the method page; keyword lists per notice language, CPV 48000000/72000000 recorded on every record and required with the ambiguous short forms (EU-1).
- **Search coverage is recorded** (`ppr_search_coverage`), so "complete" is a fact in the database, not a claim. Go-live threshold: one jurisdiction with a complete run for every portal × award/tender for 2024–2026, at least one published record, none unchecked, and its rules version on the method page (`jobs/public-procurement-live.ts`; site feature `publicProcurement`, `onWhenData`).
- **"Bought but not registered"** is the internal `register_status = not_found`: shown in admin only (Leads tab), never served publicly, never published as a finding. A Register link (`register_entry_id`, FK to `algo_systems`, plus an `obs_links` row) is shown publicly only when set.
- Versions and dated snapshots from the first record (`SNAPSHOT_BEFORE_LISTING`). Importer built, **not run** in Phase 2.
- Hub entrance: added the missing panel configuration for databases 9 and 10 (Where to turn would otherwise fail to render once its switch is on; no new wording for it).
- Record: `docs/PROCUREMENT.md`; wording: `docs/WORDING-PACK-MONDAY.md` ("Phase 2 C").

## 7 Dec 2026 — Monthly updates for all 14 datasets, Over time, aipolicy updates (Monday prompt, Phase 4)
- **Extend, not a second system.** The existing monthly update gets two steps ("new-dataset-sources", "time-series"); the
  approval now re-takes snapshots of every dataset and the kind (b) count; the Monthly update page gets three sections.
- **Procurement portals are a research run, not a collector.** A record needs the notice's own AI words quoted and the
  independent check, so the 5 portals are registered with `collection = 'manual'` and their search rules; the pages behind
  published routes and commitments are collected automatically for change detection only.
- **Owner review = Accept / Reject / Fix**, owner only (Super Administrator), sorted by dataset risk (enforcement, procurement,
  remedy first; then money). Commitments are accepted on their own screen ("not kept" needs its own acceptance).
- **Two kinds of series kept apart** (`ts_points`): (a) by the source's event date, recounted monthly, never a future month;
  (b) at each snapshot, frozen by trigger. Bias Registry not counted. The three new datasets' series stay hidden until the
  dataset is public. Public sections only with 3+ monthly points; chart = latest 36 months, table and CSV = all months.
- **aipolicy updates** are template articles in their own news category, checked number by number against facts read from
  the records; zero-record round-ups are not written; held kinds wait for the owner. Not part of the daily target.
- **No schedule created** for the research run: waits for the owner (MONDAY-PROGRESS.md).

## 7 Dec 2026 — Phase 3: one generic research importer (Monday prompt, Phase 3 steps 4-5)
- **`npm run research:import -- --dataset <id> --file <batch.jsonl> [--dry-run]`** (api/src/jobs/research-import.ts) maps the
  eight research datasets into their EXISTING tables: enforcement, remedy (accountability), evaluation-audit, impact
  assessments, standards (rules in practice) and the observatory record datasets through the record scaffold; incidents into
  im_cases (validated by validateCase); register entries into algo_systems (a new official register is added to algo_sources
  with refresh_mode 'none'; entries take the latest register snapshot as first_seen); law into intel_proposals applied by
  applyProposal with the bulk actor "Snapshot research-2026-12 publication"; governance values into gov_observations
  (origin 'derived:research_import', confirmed by owner decision). Duties on the state are not imported by it (they need their
  codebook release); such lines are reported as unsupported.
- **Decision P** as in Phase 2: passed (or not_sampled in a passed batch) → published, label "not yet reviewed by a person";
  uncertain / held_reason / gate failed / clean issue / open checklist → imported unpublished with the reason (pub_holds,
  im_cases.hold_reason, pending proposal, hidden register entry); failed → not imported, reported as dropped
  (batch-N-import.json beside the file). Duplicates (same primary source address, or title + date + jurisdiction) are not
  imported; the platform's dedup engine then runs.
- **"Complete back to <date>"** per research dataset is stored in settings key `research.complete_back_to` (the earliest of
  the stored date and the batch's earliest time block, or --complete-back-to). Not yet read by the "Over time" charts or the
  coverage report: wiring it in is a later step.

## 7 Dec 2026 — aipolicy AI Accountability Index (Monday prompt, Phase 6)
- **A composite index, owner-ordered.** Governance Implementation stays "not a ranking, no overall score"; the index is a
  separate product built on top of all databases (method `docs/INDEX-METHOD.md`, OECD/JRC handbook; operations
  `docs/ACCOUNTABILITY-INDEX.md`). It reads only published records, and only from databases whose public pages are live
  (`ds_datasets.public`, or the matrix's / duties' own public switch): a hidden database never leaks into a public score.
- **Missing is never zero; threshold 80% per pillar**, never lowered to reach a number; ranks as ranges over 20 robustness
  scenarios. Incidents are context only.
- **Editions are records:** dated, versioned, never deleted or rewritten (trigger); corrections move the next edition.
  Scores go into `ts_points` (`accountability-index`, kind b, snapshot `accountability-index@<id>`).
- **Publishing:** the first public edition needs the owner's OK (super administrator, `owner_ok`); after it, each edition
  computed when the owner approves a monthly update publishes itself (decision P, `aai_settings.auto_publish`); the owner
  can withhold any edition. The public pages switch on through `accountability-index-live.json` (features.json `onWhenData`).
- **Firewall:** Advisory never advises a government on its own score.

## 8 Dec 2026 — Look up a public office and charts others can embed (Monday prompt, Phase 9)
- **Working name** "Look up a public office" (the prompt's "Was an algorithm used on me?"); final name under decision P,
  listed in `docs/WORDING-PACK-MONDAY.md` "Phase 9". Route `/public-offices/`. No ratings, scores or judging words; a test
  scans the wording, the letter templates and the API answers.
- **Offices come only from the published Global Algorithm Register** (`algo_systems`, visible rows): one office per
  (jurisdiction, level, region, normalised name). Forms that differ only in accents, case or spacing are joined
  automatically and logged in `ofl_merges` as "not checked"; close forms are only proposed. Every automatic merge is
  checked (by Fable, or a person) before the tool can go live; a "different" verdict splits the forms from the next rebuild.
- **Rights routes come from Where to turn**, published records only. In federal countries (AT, BE, CH, DE, US, CA, AU, …)
  a regional or local office gets its own region's routes only; otherwise national routes apply. No route means
  "not yet checked", never a guess.
- **"Does not publish" is never claimed without a dated check** with an official https source (`ofl_coverage.checks`);
  the default is "no list found in our sources".
- **Search runs in the browser** over a static index built at deploy time: what someone searches for is never sent or kept.
  Letters are filled in the browser and never sent; a test checks that the letter code makes no network call.
- **Letter templates** go live only when both Fable checks (law: 100% of sentences; translations) have passed; the
  database refuses anything else (`ofl_template_live_rule`). A changed text or a law-page change takes one offline.
- **Switch:** `officeLookup` turns on by itself only when `office-lookup-live.json` lists countries, which
  `npm run office-lookup:live` writes when at least 10 countries have both offices and published routes and every
  automatic merge is checked with an error rate under 2%.
- **Embeds are served by the API** (`/v1/embeds/page/:id`, plain HTML, no script, inline SVG with a table view) behind a
  Netlify 200 rewrite from `/embed/*`. Only that path may be framed (`frame-ancestors *`, no X-Frame-Options); the rest of
  the site keeps DENY. No cookies. Loads are counted per chart, site and month (`emb_loads`), never per visitor.
- **Fixed embeds only for series kind b** (frozen past months); kind a is recounted each month, so it is offered as
  "latest" only. A chart no longer published shows "This chart is no longer published." with a link back.
- **Licence:** the credit line carries no licence until the owner decides (CC BY waits for the owner; `EMBED_LICENCE`,
  `site/src/content/embeds.json` → `licence`). `chartEmbeds` stays off until then.

## 8 Dec 2026 — Follow the big debates (Monday prompt, Phase 10)

- **One versioned store** `p10_items` (migration 383) for bills, comparison rows, debates and key-text cards; every
  change is a new version, history in `p10_history` (stage changed, deadline moved, position added, published, held,
  unpublished, reviewed). Nothing is deleted or edited in place (triggers). Hash of canonical JSON so re-imports of the
  same record add no version.
- **Publication = decision P:** only records whose check passed or was not sampled, in a file that passed the gate
  (`phase10/CHECK.md`), are published, labelled "Not yet reviewed by a person". Everything else is held for review in
  admin (Bills, compare proposals, debates). A database CHECK enforces it unless a person reviewed the record.
- **Bills:** seven fixed stages plus two side states; the stage reached is the highest main step on the official record.
  The monthly update (step `bill-stages`) re-reads govinfo BILLSTATUS files; EU and UK bills are re-checked by the
  research run. Series `bills_by_stage` (monthly) and `bill_stage_dates` (by event date).
- **Compare proposals:** 11 fixed questions; cells Yes / Partly / No / Not addressed with quote and link; a cell not read
  is "Not yet researched", never "Not addressed". Rows by date; no score or rank. CSV and embed (embed behind
  `chartEmbeds`).
- **Debates:** positions only from named organisations and office-holders, own words, dated and linked, ordered by date.
  The pages (`debatePages`) switch on only when 4 debates are complete and passed a balance check recorded in admin.
- **Switches:** `billsStepByStep`, `compareProposals`, `debatePages` are on-when-data from
  `site/src/content/debates-switch.json` (written by `npm run debates:live`).
- **A0 corrections** that would change approved copy are proposals for the owner (MONDAY-PROGRESS "Waiting for owner");
  no approved copy changed tonight.

## 2026-12-08 — Phase 7: the intro film is built from the site's data; the drawings follow 8 + 4
- **Film data out of the film:** `design/film/source/film-data.json` is generated by `build-film-data.mjs` from the
  site's content (databases.json `cards`, observatories.json, features.json profiles, app-promo.json, home.json kinetic
  words); the beat list (template, chapter, feature key, seconds per cut) is `film-beats.json`. A beat or list item
  appears in a variant exactly when its feature is on in that profile; the app chapter only with a current version.
- **Templates:** list, feature, app and the kinetic end card; hand-made scenes kept where they still fit
  (`design/film/source/SCENES.md`). Close-ups only where the owner listed them (record, AI Safety & Risk); the Matrix
  and chart beats stay in the source at 0 s.
- **One command:** `bash design/film/render-all.sh` (data → check mode → contact sheets → frames → music → encodes →
  captions → archive → install); `--if-changed` for the monthly site rebuild (`cd site && npm run film`).
- **Decision P in the film:** "approved by a person" became "passes a review gate; what fails is held for review".
- **Archive:** replaced film files are kept in `design/film/archive/<date>/`, which is not committed (the same files
  are in git history).
- **Blueprint count:** the databases are counted as grouped on the Databases page (merged databases once, switched-off
  ones not at all), no longer "datasets + 1 for the Matrix".

## 8 Dec 2026 — Licence, downloads, citation, chart embeds (owner decisions 2 and 4)

- **Licence:** CC BY 4.0 for AIPolicy's own work in every database (Where to turn, Commitments Tracker and Public
  Procurement included); source terms kept per row. Chart embeds: `EMBED_LICENCE = 'CC BY 4.0'`, credit line
  "Source: AIPolicy (aipolicy.ai), <database>, data as of <date>, CC BY 4.0"; `chartEmbeds` switched on.
- **Downloads:** replaces "Open downloads without login" of 1 Dec 2026. Bulk downloads need a free reader account
  (`readerDownload` in `api/src/account/downloads.ts`; 401 `sign_in_required` otherwise); `DOWNLOADS_OPEN=1` restores
  open downloads where sign-in cannot operate. No Zenodo, no DOI.
- **Citation:** author "AIPolicy", never a person (migration 386 for `ds_datasets.citation`; site templates, BibTeX,
  CITATION.cff/.bib).
- **Agreement:** published on the method notes where it is computed (AI Law Provision Matrix: 917 of 930, 98.6 %).

## 8 Dec 2026 — Fluid scale for wide viewports (screen size and browser zoom)

- **Owner request (8 Dec 2026):** the site adjusts by itself to the reader's screen size and zoom ("90 %, 80 % …"). A
  1440 px laptop at 80 % zoom has an 1800 px CSS viewport, at 67 % 2149 px; a 1920 monitor at 80 % 2400 px. Measured
  before the change: one fixed 1320 px column and fixed px type from 1440 px up, so at 2149–2560 px the page was a small
  column between 400–620 px empty margins with 11.5–13 px body text on the database pages.
- **Decision: fluid CSS, never JavaScript zoom detection and never overriding the reader's zoom.** Up to 1440 px CSS
  nothing changes (phones, tablets, laptops, anyone who zooms in). Above it (`site/src/styles/global.css`):
  `html { font-size: clamp(100%, 74.2857% + 0.28571vw, 120%) }` (1.0 at 1440 px, 1.2 at 2560 px, based on the reader's
  own default font size) and `--page-max: clamp(82.5rem, 46vw + 657.6px, 120rem)` (1320 px at 1440, about 1835 px at
  2560); `--page-in` follows it; `--read-max: 62.5rem` for prose columns.
- **Type in rem.** Every font size in `site/src/styles/*.css` (not `home-bg.css`), in the two observatory chart CSS files
  and in the `font-size` / `font:` of the shared components and non-home pages was converted from px to rem (px ÷ 16,
  identical at the default setting), so text follows the fluid root and also the reader's browser font-size setting.
  Rules styling SVG chart text keep px (their drawings size their own labels). Text-measure `max-width`s of 320–1100 px
  became rem, so line lengths keep their character count as type grows. Fixed page columns (1240/1260/1320/1350 px)
  now use `--page-max`; prose columns use `--read-max` or rem. The home film may grow to 920 px on wide screens.
- **Header:** the full desktop row now stays down to 1100 px (was 1240), so a 1440 laptop at 110–125 % zoom keeps the
  desktop navigation; with the Report button in the row the switch stays at 1240 px.
- **Accessibility:** WCAG 1.4.4 — the largest scale is 1.2 × the smallest (limit 2.5 ×), and all text is rem-based, so
  browser zoom and the font-size setting enlarge it; at 200 % zoom on a 1440 screen text is exactly 2 ×. WCAG 1.4.10 —
  no horizontal scroll at 320 CSS px. Phones (390 px) render as before.
- Not converted yet (follow-up): inline `fontSize` numbers in JSX style objects and the home components owned by the
  home jobs (`components/home/*`, `HomePage.jsx`, `HowBuilt.astro`, `AppPromo.astro`); they keep their px sizes.

## Home background illustration: "Evidence trail" (owner, 8 Dec 2026)
The owner asked for a darker background and a minimalist illustration. Five darker versions (A–E) were shown, and the owner kept the colour as it is. Six illustrations (F–K) were then shown, and the owner chose F, "Evidence trail": a source page, then a verification seal, then a record ledger, then a red registration mark labelled PUBLIC, as thin lines with red accents (end of `site/src/styles/home-bg.css`).
- Static and decorative (screen readers skip it).
- Shown only at 1280 px or wider and 700 px or taller; hidden in forced-colors mode.
- Checked at 7 desktop sizes: it never overlaps text, buttons or the film.
The same day the home heading was set to break in two lines for both words: "Fair AI," / "for all." and "Safe AI," / "for all." (`components/HomePage.jsx`).

## 9 Dec 2026 — Fit to the screen (automatic scale on laptops and desktops) and logo on the left

- **Owner (9 Dec 2026):** "everything in the website … seem too big without reducing the screen size … people often do not
  know how to adjust their screens … make sure this change happens automatically in any device"; and "push the logo to the
  corner left, and keep all others (Databases, Observatories …) on the right side".
- **Decision:** on screens 1024 px wide or more with a mouse or trackpad (`pointer: fine`; touch tablets keep full size; not the app) the root element gets CSS `zoom` in steps, the smaller of a
  width step and a height step: 0.95 below 1680 × 1000, 0.9 below 1536 × 860, 0.85 below 1440 × 800, 0.8 below 1366 × 720
  (`site/src/styles/global.css`, custom property `--fit` carries the step). This is the same as the reader zooming out,
  so every length (px and rem) shrinks together and the layout stays as designed. Media queries are not affected by CSS
  zoom, so breakpoints still follow the real screen. Phones and tablets keep their own layouts. The reader's own zoom and
  font-size setting still apply on top (WCAG 1.4.4).
- `--page-max` uses `46vw / var(--fit, 1)` so the column uses the room the scale frees.
- The wide-screen growth of 8 Dec now starts at 1920 px instead of 1440 px and stops at 115 % at 2560 px
  (`clamp(100%, 55% + 0.375vw, 115%)`), replacing the 8 Dec formula.
- Desktop header: design "L" of 8 Dec (logo in the middle) is replaced; the logo is in the left corner and all four main
  links, the account and the menu button are on the right.
