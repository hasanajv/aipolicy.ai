# Owner decisions log

Decisions taken by the owner (Valon Hasanaj) on the programme in `BRIEF-2026-11-18.md`. Engineers read this before
starting a milestone. Newest first.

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
