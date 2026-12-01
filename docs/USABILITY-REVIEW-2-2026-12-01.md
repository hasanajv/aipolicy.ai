# Persona usability review 2 — integrated launch build, 1 Dec 2026

Second round, after wave A of `docs/USABILITY-REVIEW-2026-12-01.md`. Wording in section 6 is **DRAFT — proposal only**;
nothing in it has been applied (owner approves copy; CLAUDE.md working rule).

## 1. What was tested, and how

- **Build:** `site/` built with `PUBLIC_FEATURE_PROFILE=launch`, `PUBLIC_NEWS_DESIGN_PREVIEW=1`,
  `PUBLIC_API_BASE=same-origin` (`astro build`, then `drop-app-pages` and `drop-hidden-pages`; the SEO, OG-image and
  publish-check steps of `npm run build` were not run). 346 pages.
- **Data:** the API (`api/src/preview.ts`) on a private copy of the integrated preview database, AI off. So every data
  view was live, unlike round 1 (static, no API). The copy, the build and the test reports and accounts made in it have
  been deleted.
- **Method:** scripted Playwright walkthroughs at 1440 × 900 and 390 × 844, deviceScaleFactor 1, plus a crawl of all
  346 pages at both widths and 13 data-driven pages (records, filtered lists, a comparison) checking: failed requests,
  page errors, horizontal overflow, internal links, in-page anchors, controls without an accessible name, one H1.
  Keyboard: tab order on Home, the phone menu, the matrix, the report form; Escape and focus return.
- **Limits:** one evaluator, scripted; no real users, no screen reader, no contrast or reading-level measurement this
  round. News articles are the design-preview samples, so news was judged for layout and flow, not content. Plans,
  payment, WhatsApp sign-in and the app download are not configured in the preview database, so those views showed
  their "not at the moment" messages. Screenshots (12): session scratchpad `persona/shots/`.

## 2. Result in one table

Grades: **E** done easily · **F** done with effort · **X** failed.

| Persona | Tasks | E | F | X | Round 1 success |
|---|---|---|---|---|---|
| 1 Researcher citing a provision | 4 | 2 | 2 | 0 | 50 % |
| 2 Ministry official comparing countries | 4 | 2 | 2 | 0 | 33 % |
| 3 Compliance lead ("which rules apply to me") | 4 | 1 | 2 | 1 | 50 % |
| 4 Journalist checking a claim fast | 3 | 2 | 1 | 0 | 50 % |
| 5 Member of the public reporting harm (phone) | 4 | 3 | 1 | 0 | 50 % |
| 6 NGO advocate tracking enforcement | 4 | 2 | 1 | 1 | 75 % (civil society) |
| 7 Returning subscriber: news and alerts | 5 | 2 | 2 | 1 | not tested |
| **All** | **28** | **14** | **11** | **3** | |

25 of 28 tasks could be completed (89 %); half without friction. The three failures are all a promised thing that is
empty or closed: the regulation calendar, alerts for enforcement, and "Subscribe to ask" with no plan on sale.

Technical sweep: no broken internal link, no broken in-page anchor, no horizontal overflow, no control without an
accessible name and no page error on any of the 346 + 13 pages at either width. All 172 distinct data and download links
answer (checked; no account needed). One layout defect found and fixed (section 5).

## 3. Walkthroughs

### Persona 1 — researcher citing a provision

| # | Task | Steps | Grade |
|---|---|---|---|
| 1.1 | Find what the EU AI Act says on telling users they deal with AI | Home → tile C or Databases → AI Law Provision Matrix → row "Transparency to users" × EU AI Act → panel with article, verbatim quotation, text version read, checks | E |
| 1.2 | Cite that provision | The panel has a deep link in the address bar (`?cell=eu-ai-act~transparency_users`) but **no "Cite this" and no copy button**; the citation has to be written by hand | F |
| 1.3 | Cite the law record | Panel → "The law in Law & Standards" → record → "Cite this record": Copy, BibTeX, JSON, print. Works, no account | E |
| 1.4 | Download the matrix and check how it was made | "Download CSV / JSON — No account needed" on the matrix; method page linked from the panel | F (see notes) |

Stuck or confusing:
- The cell panel says "Codebook version 2" while the page header says "Codebook version 3.1". Probably correct (the cell
  was coded under an earlier codebook), but nothing says so; a researcher will read it as an error.
- The cell cites "Article 50(1), (3), (5)"; the quotation is from 50(1) only. Fine, but the label "exact words of the
  official text" sits under all three references.
- Record page: "3 stored versions" next to "No changes recorded since this record was first published" and a timeline
  that shows only "First recorded — v3 · current". Three versions with no listed change reads as a contradiction.
- Two citation formats: Hub records give "Title. Jurisdiction. Recorded status … data as of …"; the other databases
  give "aipolicy (2026). Title. Database, record ID. URL (accessed …)". A researcher citing both gets two styles.
- The approval basis is stated honestly ("No person reads each answer at that stage"). Good; keep.

### Persona 2 — ministry official comparing countries

| # | Task | Steps | Grade |
|---|---|---|---|
| 2.1 | Compare what the EU, Korea and Japan laws say, provision by provision | Home → tile D → matrix opens with EU / Korea / Japan pre-selected, "27 of 31 provisions differ", "Differences only" | E |
| 2.2 | Compare EU, US, UK, China by what is recorded | Research & Analysis → Compare jurisdictions → quick set → 19 rows, counts link to the filtered lists, US split "10 national, 9 state", CSV and copy link | E |
| 2.3 | Get one brief of the Netherlands | Countries → Netherlands gives law and policy only (0 in force, 1 draft, EU regulations listed). The other databases for the Netherlands (1,803 register entries, 7 enforcement actions, 11 incidents, 40 impact assessments) are on a second page, `/intelligence-hub/profiles/country/?code=NL`, and **the law page does not link to it** | F |
| 2.4 | Print or export the brief | Citation and "Download this country's records (CSV)" on the law page; no single printable brief across databases | F |

Stuck or confusing:
- The country page shows "Laws and regulations in force: 0" for the Netherlands in a large figure. The small print
  ("plus 3 EU regulations that apply directly", then "4 EU instruments in force are recorded") is correct but the two
  counts, 3 and 4, differ on one screen.
- "Institutions on record: Ministry of Economic Affairs and Climate Policy — Could not be verified" as the only
  institution of an EU member state looks thin to an official; the page does say absence is not a finding.
- "Latest monitoring run: No monitoring run has been completed yet" on a database labelled "updated monthly".

### Persona 3 — compliance lead ("which rules apply to me")

| # | Task | Steps | Grade |
|---|---|---|---|
| 3.1 | Find rules for a companion chatbot | Header search "chatbot" → 630 results in groups; Hub records first: California SB 243, Washington HB 2225, GUARD Act (bill), Australia codes | E |
| 3.2 | See what SB 243 requires, with the article | Matrix column "California SB 243" → cells with section and quotation | F (22 columns; the state laws are far right and truncated: "California AI Transparen…", "California CCPA regulati…") |
| 3.3 | See which deadlines are coming | More → Calendar: "No dates are recorded yet. None of the 285 published records has a dated milestone" | **X** |
| 3.4 | Answer "which rules apply to my product in my markets" | No route by product type and market. Tile E ("What may apply to my product") opens the whole Law & Standards database; the user must filter by country and read each record | F |

Stuck or confusing:
- The calendar is a dead end that a visible menu entry leads to. Application dates exist in the data (search results
  show "1 Jan 2027" for Washington HB 2225, "1 Jan 2026" for SB 243) but the calendar counts none.
- Search results label US state laws "United States" only; the state is in the title for some (Washington HB 2225) and
  missing for others ("Companion chatbots law (SB 243)").
- 608 of the 630 "chatbot" results are Algorithm Register entries; the four law records are shown first, which rescues
  it, but the total alarms.

### Persona 4 — journalist checking a claim fast

| # | Task | Steps | Grade |
|---|---|---|---|
| 4.1 | "Italy fined OpenAI €15 million" — true today? | Search "OpenAI fine Italy" → 2 results → enforcement record: fine of EUR 15 million, **overturned** by the Tribunale di Roma (18 Mar 2026), official decision link, cite | E |
| 4.2 | Check the Dutch childcare benefits case | Search "Dutch childcare benefits" → enforcement record and incident case, each with sources and status | E |
| 4.3 | Verify the overturn against a source | The record lists **one** source: the Garante's 2024 press release about the fine. No source for the 2026 court judgment that the status rests on | F |

Stuck or confusing:
- 4.3 is the serious one for this audience: the headline status of the record ("Overturned or annulled") is not
  supported by any listed source. The page says so indirectly ("Not recorded: a claim-by-claim check against the
  source"). Needs a source added or the status worded as reported.
- Dates in "Key facts" are ISO ("2026-03-18", "2024-11-02") while every other date on the page is "18 Mar 2026".
- Version history shows a change dated 25 Nov 2026 with the note "Accuracy audit 26 Nov 2026".
- In the enforcement list, the European Commission's proceedings against X (Grok) are filed under **Ireland**, while
  the map says actions are placed "by the jurisdiction of the authority or court". The authority is the Commission.

### Persona 5 — member of the public harmed by AI (phone, 390 px)

| # | Task | Steps | Grade |
|---|---|---|---|
| 5.1 | Find where to report | "Report AI bias" is in the phone header on every page | E |
| 5.2 | File a report | 7 steps, required answers only: sent, reference ID shown with Copy and "Save as a text file". Empty "Next" lists the missing answers and moves focus to the first one | E |
| 5.3 | Check the report later | Check your report → reference ID → status steps, message box, delete | E |
| 5.4 | Find out whether my city uses such a system and where to complain | Tile A → Algorithm Register → Netherlands + Social benefits: 168 systems, but titles are in Dutch as published; remedies are in a different database (Accountability & Remedy), not linked from the system list | F |

Stuck or confusing:
- The form intro says "about 3 minutes"; there are 7 steps with about 110 answer options and fields (most optional). Realistic for the
  required answers only.
- Step 6 offers "Would you like help from aipolicy?". Check that the reply promise matches what the registry operator
  can deliver on launch day (rule 1).
- The privacy notice now takes 10 % of the phone screen (was about 25 %). Fixed.
- A select with a long option is cut off on phones ("Rejected or denied (applicatior"). Native control; cosmetic.

### Persona 6 — NGO advocate tracking enforcement

| # | Task | Steps | Grade |
|---|---|---|---|
| 6.1 | See enforcement by country, status and sanction | Enforcement tracker: map, status chart, sanction kinds, amounts by currency, list with sanction column | E |
| 6.2 | Download and cite | CSV / JSON / R, no account; "Cite this record" on each action | E |
| 6.3 | Go from an incident to its enforcement action and back | Incident case → linked enforcement action works. **Enforcement action → incident: no link** | F |
| 6.4 | Be told when a new action is published for my country | Following a country covers "news articles, Intelligence Hub records and Hub developments" only. No alert, feed or "what changed" page for the Enforcement tracker | **X** |

Stuck or confusing:
- Rows with status "Decision under appeal" (for example Clearview AI, fine of GBP 7,552,800) carry the note "Not
  decided. An investigation or a complaint is not a finding of wrongdoing." A decision under appeal has been decided.
- "14 of 75 records have no public date" on the timeline, and the "Sanctions with an amount" chart places amounts
  "from 1 with no public date" outside any year. Honest, but an advocate cannot tell why a decided fine has no date.
- The chart segments are 8–14 px wide tap targets on phones; "Show as a table" is the workable route.

### Persona 7 — returning subscriber wanting news and alerts

| # | Task | Steps | Grade |
|---|---|---|---|
| 7.1 | Sign in | Login → e-mail → link → account. No password. Works | E |
| 7.2 | Follow a country and set e-mail frequency | Country page "Follow Netherlands" → "Following: Netherlands"; account lists it; Weekly / Daily / Off | E |
| 7.3 | Follow from a country page when signed out | "Sign in to follow Netherlands" → /auth/ → the mailed link opens /account/, not the country. The follow is not carried over | F |
| 7.4 | Read today's news and past editions | News home, sections, Daily Briefing work (sample articles in this build). aipolicy Monthly: "No edition is in the archive at the moment" | F |
| 7.5 | Use Ask aipolicy as a subscriber | Ask → type a question → "for paying subscribers … Subscribe to ask" → Pricing: "No plan is on sale at the moment" | **X** (in this configuration) |

Stuck or confusing:
- 7.5 is the round-1 problem "Subscribe to ask while subscriptions are not open" in a new form. It disappears only if
  a plan is published before the launch build goes out. The header button "Ask aipolicy" is the most prominent control
  on every page, so this dead end would be the first thing many visitors meet.
- The account and sign-in pages show a "Continue with WhatsApp" tab whose only content is "WhatsApp sign-in is not
  available".
- Newsletter preferences can only be reached from a link in an edition; a signed-in reader cannot reach them from the
  account page, and no edition has been sent.
- "Saved on this device" and "Saved items" in the account are two lists; the difference is explained, but an article
  saved before signing in does not move into the account.

## 4. Compared with round 1

| Round 1 problem | Now |
|---|---|
| 1 No way in by question or audience | **Fixed.** "Start here" with six tiles under the hero, "In plain words" boxes on gateway pages, glossary terms |
| 2 Status confusion | **Mostly fixed.** No "In build" or "Review preview" on public pages (only in the changelog). Left: the phone mock-up on /get-app/ still shows "ENGINE 129,379 scanned · FLAGGED" (labelled illustrative); "Subscribe to ask" with no plan on sale |
| 3 Promised features empty | **Partly.** Observatories now hold published items (64, 63, 55 …). Still empty: Calendar (0 of 285), Monthly archive, experiments ("No study is open"), app download ("No version … available", and a 404 from `/v1/app/latest` in the console) |
| 4 Search hidden, incomplete | **Fixed.** Search in the header and phone bar; 14 result groups across all databases; plain words work ("benefits fraud algorithm", "fine") |
| 5 Country views split | **Remains.** Law page and cross-database profile are still two pages; the law page does not link to the profile |
| 6 Compare misleads | **Fixed.** One tool (the old address redirects), national vs state split, counts link to lists, pointer to the matrix for law text |
| 7 Brand word breaks | **Fixed** as far as tested (home link named "aipolicy — home"; buttons render correctly on red) |
| 8 Reading level | **Improved**, not measured this round |
| 9 Citing and reuse | **Mostly fixed.** Cite on Enforcement and Remedy; downloads without account; sanction column. Left: no cite on a matrix cell; state missing in search results |
| 10 Duplicates and noise | **Partly.** Incident → enforcement link exists, not the reverse. "110+ jurisdictions in scope" (11 places) and "100+ jurisdictions in scope" (How we verify) both appear; rule 2 says "100+" |
| Cookie banner 25 % of phone | **Fixed** (10 %) |

## 5. Code fixes made in this round

One defect met the bar "clear and low-risk".

1. **Annotation number covered the first letters of the evidence-class tag** on every record page below 1100 px wide
   and in print (the "3" badge sat on the "O" of "Official, not independently verified").
   File: `site/src/styles/ds-record.css` — four lines added, in the `max-width: 1099.98px` block and the `print` block:
   the tag in `.rs-head` gets a 36 px left margin and its number is placed in that margin, vertically centred. Wide
   screens (leader lines) are unchanged. Verified in a rebuilt copy at 390 px (final values) and at 900 and 1440 px (first values, 30 px);
   overflow re-checked on the record pages at 390 px.
   No wording changed, so no changelog entry.

Nothing else was changed. No broken link, overflow, missing label or keyboard trap was found to fix. No file under
`site/src/content/**` was touched.

## 6. Proposals — DRAFT, not applied

### 6.1 Statements that look untrue or contradict the page (owner decision needed; each needs a changelog entry if changed)

| # | Where | Now | Problem | DRAFT proposal |
|---|---|---|---|---|
| D1 | /databases/ H1 and meta, Home, Services, the architecture text (`content/arms/five-arms.json`, `home.json`, `services.json`, `architecture.json`) | "Ten open databases, in four subject groups." | The same page counts "11 databases" and shows a fifth group, "Other databases · 1" (AI Governance Implementation Database); Home's drawing says "11 databases" | Either "Eleven open databases, in five groups." or keep "Ten … in four subject groups" and take the eleventh out of the count and the list. Not applied: it is a choice between two true sentences and spans four content files |
| D2 | Enforcement list and filters (`content/enforcement.json`, key `notAFinding`, used for status "Decision under appeal") | "Not decided. An investigation or a complaint is not a finding of wrongdoing." | Wrong for a decision under appeal: it has been decided and is not final | New note for that status only: "Decided, under appeal. The decision is not final." (needs a new key and one line in `EnforcementExplorer.jsx`) |
| D3 | Enforcement record EN-ECC1A6EF (Garante / OpenAI) | Status "Overturned or annulled"; 1 source (the 2024 press release) | The status rests on a 2026 judgment that is not among the sources | Add the judgment or the Garante's notice as a source; until then show the status with "as reported" |
| D4 | Enforcement record EN-E602BCA1 (Commission / X, Grok) | Jurisdiction "Ireland" | The page rule is "jurisdiction of the authority or court"; the authority is the European Commission | File under "European Union" |
| D5 | /how-we-verify/ vs the rest | "100+ jurisdictions in scope" vs "110+ jurisdictions in scope" (11 places) | Two scope figures; CLAUDE.md rule 2 gives "100+" | One figure everywhere |
| D6 | Frontier AI observatory, tile "Releases with disclosure checked: 10" | "Releases whose developer's published materials a person has checked for the disclosure items." | The status line of the same observatory says first items were checked "by an independent AI check" | Confirm a person checked all 10; if not: "… have been checked for the disclosure items." |

### 6.2 Wording and small design proposals

| # | Where | DRAFT proposal |
|---|---|---|
| W1 | Matrix cell panel | Add "Cite this provision" with a copy button: "[Law], [article]: [provision]. aipolicy AI Law Provision Matrix, coded [date], codebook version [n]. [link to the cell]" |
| W2 | Matrix cell panel, "Codebook version 2" | "Coded under codebook version 2; the current codebook is 3.1." |
| W3 | Record timeline, when versions > listed changes | "3 stored versions. Versions without a public note changed layout or internal fields only." (if that is the fact) |
| W4 | Country law page | A line under the figures: "Everything aipolicy holds on [country], across all databases →" to the profile page; and the reverse link |
| W5 | Country law page, EU members | "0 national · 4 EU instruments apply directly" as the headline figure, so 0 is not read alone; use one count (3 or 4) |
| W6 | Calendar | Until dates are recorded, take "Calendar" out of the "More" menu (rule 1), or fill it from the in-force and application dates the records already hold |
| W7 | Ask aipolicy, when no plan is on sale | Replace "Subscribe to ask" by "Ask aipolicy is not open for new subscribers at the moment." and lead with the guided research page; or hide the header button until a plan is published |
| W8 | Sign-in and account | Hide the WhatsApp tab while WhatsApp sign-in is not configured |
| W9 | "Sign in to follow [country]" | Carry the country through sign-in and confirm "You now follow [country]" on the account page |
| W10 | Account, "Countries and topics you follow" | Say what is not covered: "Enforcement actions, incidents and register entries are not part of the e-mail update yet." |
| W11 | Enforcement record | Add "The same matter in the AI Incident Map →" where a linked case exists |
| W12 | Enforcement "Key facts" | Dates as "18 Mar 2026", as elsewhere |
| W13 | Search results, US state laws | Show "United States · California" |
| W14 | Report form intro | "About 3 minutes if you answer only the questions marked *." |
| W15 | /get-app/ phone mock-up | Replace the "ENGINE … scanned / FLAGGED" screen (round-1 fix 5) by a real screen of the app |
| W16 | Citation format | One format for all databases |
| W17 | Algorithm Register system list | A line above non-English results: "Titles are shown as the public body published them." with a link to the remedy database for that country |

### 6.3 To check before launch (not usability defects of the code)

- Publish at least one plan, or apply W7, before the launch profile is deployed.
- `/v1/app/latest` answers 404 when no app version is registered; the page handles it, the console logs an error.
- The download limiter answered 429 after about 30 downloads from one address within a few minutes. A class or a
  newsroom behind one address could meet it; consider a higher ceiling for the open exports.
- Run the 5-person moderated tests per audience that round 1 already asked for; this round is again scripted.

## 7. Follow-up, 1 Dec 2026 (after this review)

D1–D6, the calendar (deleted by owner decision), "Sign in to follow" (W9) and the two pre-launch points of §6.3 were
acted on the same day: docs/WORDING-PACK-LAUNCH.md "Persona review fixes" (old → new, DRAFT), Changelog v1.16.3 (DRAFT),
docs/architecture/DECISIONS.md, docs/CODE-AUDIT-2026-12-01.md and docs/ACTIVATION-CHECKLIST.md ("A plan before Ask
aipolicy", "Download limits to know before launch": the limit met in §6.3 is 30 bulk downloads per address per
60-minute window in the code). The text above is left as it was written.
