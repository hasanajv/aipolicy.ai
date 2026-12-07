# Next-stage prompt (version 1, 7 Dec 2026): citable data, country briefs, "What applies to me?", watchlists and alerts, the annual report, and the main pages in six more languages

To start, send: **"Use a workflow. Read docs/prompts/NEXT-STAGE-2026-12.md and carry it out from start to finish."**

If a session stops midway, send: **"Continue from docs/prompts/NEXT-STAGE-PROGRESS.md."**

**Start only after the Monday prompt is complete:** `docs/prompts/MONDAY-COMPLETION.md` exists, and every item in it is done, blocked or waiting for my OK. If it is not complete, stop and tell me.

---

Six additions, approved by me on 7 Dec 2026. They build on the data, versions, snapshots, charts and tools that the Monday prompt produced. **Run them in this order: A → B → C → D → E → F.**
- A (citable data) comes first, because B, C and E cite records and editions.
- F (languages) comes last, so it translates the finished pages.

**Everything in this prompt is to be done. Nothing is optional, skipped or quietly postponed.** If usage runs out, stop at a saved point and continue in the next session from the progress file. Only I can drop or postpone an item. If something truly cannot be done, record it as **blocked** with the reason and what would unblock it, and keep going with everything else. Ask me only at the points marked **ASK**. Each part ends with a **Done when** test.

## 0. Rules (binding)

All rules of `docs/prompts/MONDAY-2026-12-07.md` section 0 apply unchanged:
- wording and decision P;
- live-only;
- AI off;
- no mock data;
- never delete;
- official sources;
- never guess;
- privacy and secrets;
- no deployment;
- git;
- publishing and visual checks;
- plain language.

So do its "Where things live", its token-saving rules (models for helpers, usage guard) and its extra research rules. Read those sections of the Monday prompt once at the start.

In addition:
1. **New public wording** (tool texts, labels, help texts, report text, translations) is published under decision P and listed in `docs/WORDING-PACK-NEXT-STAGE.md`. The names below are working names. Their final wording is in that pack for my review.
2. **Information, not advice.** Nothing on the platform tells anyone they are or are not compliant, liable or protected. Tools show what the official texts say, quoted, with links.
3. **Accounts and personal data.**
   - Reader accounts hold only an e-mail address and what the reader chooses to follow.
   - No tracking.
   - Deleting an account deletes its data. This is the one exception to "never delete", because the data is a reader's own and not a record.
   - Follow the existing privacy pages and the erasure flow; update the privacy notice under decision P.
4. **Switches.** Each addition has a feature switch in `features.json`. It switches on only when its "Done when" test passes and, where stated, after my OK.

## Before you start

1. **Safety net.** Push a backup branch `backup/pre-next-stage-<date>` (tag pushes are refused by the proxy).
2. **Progress file.** Write `docs/prompts/NEXT-STAGE-PROGRESS.md`. If it exists, read it and continue from where it says.
3. **Credentials you will need** (ask for them with the secure credential form, never in chat):
   - **Zenodo** (A): I create the account. Ask me for a token for `sandbox.zenodo.org` first, then for `zenodo.org`.
   - **The e-mail sending service** (D): use the one in `docs/GO-LIVE-HETZNER-NETLIFY.md`. Until it exists, build and test with the existing test mailer, and leave sending switched off.

## A. Citable data: permanent identifiers (DOIs) and "cite this"

**Goal:** researchers can cite any dataset edition and any record in a way that stays valid for good.

1. **One Zenodo "concept" record per database and observatory,** under the name aipolicy. Each monthly snapshot (Monday prompt, Phase 4) becomes a new version with its own DOI. The concept DOI always resolves to the latest version.
2. **What each version contains:**
   - the published records only, as CSV and JSON, in the public field names;
   - a README (fields, method link, verification labels, "complete back to <date>", licence, how to cite);
   - a checksum file.

   Never anything held, unpublished or internal.
3. **Licence.**
   - **ASK** me once: CC BY 4.0 is proposed for aipolicy's own data.
   - Fields quoting third-party texts keep their sources' terms. The README says so.
4. **"Cite this" on every record and dataset page** (website and app). It gives:
   - APA, Chicago and BibTeX;
   - the record's permanent address;
   - the edition DOI;
   - the date retrieved.

   Record addresses never change. If a record moves, its old address forwards.
5. **Monthly.** An approved monthly update creates the new versions automatically. Add this step to `docs/prompts/MONTHLY-RESEARCH.md` and `docs/HOW-MONTHLY-UPDATES-WORK.md`.
6. **Test first on the Zenodo sandbox.** Move to the real Zenodo only after a full sandbox run passes. Real DOIs cannot be deleted, so never test on the real service.

### Done when
- [ ] A full sandbox run created every concept record and one version, and the files contain published records only (a test proves no held record is included).
- [ ] After that, the real records exist, and each dataset page shows its DOI and "Cite this". The citation formats are checked against the APA and BibTeX rules.
- [ ] The monthly update creates new versions (proven on the sandbox).

## B. Country briefs: one printable page per country

**Goal:** an official, diplomat or journalist gets the whole picture of one country on one page.

1. **Built only from published records**, every figure traceable to its records:
   - the main AI laws and their status;
   - the regulators named;
   - deadlines met, missed and coming up;
   - the public systems registered;
   - documented cases;
   - enforcement decisions;
   - remedies;
   - commitments made by the government;
   - bills in progress;
   - where people can turn;
   - the country's index result, or "not yet scored".
2. **Layout:**
   - one A4 page (two at most for countries with a lot of data), in the existing design;
   - a "How we know this" line;
   - "complete back to <date>" for each dataset;
   - "Data as of <date>" and the edition DOI.
3. **Empty sections** say "no published records yet". Never leave a gap that looks like "nothing happened".
4. **Formats:** a page on the website and app (`/countries/<code>/brief/`), print-ready, plus a PDF download made from the same page at build time.
5. **Which countries:** every country with at least 3 datasets holding published records. List the others in the progress file.
6. **Monthly:** briefs are rebuilt after each approved monthly update. Each brief keeps its earlier editions, so readers can compare.
7. **Checking:** a Fable 5.2 checker compares 100% of figures in 5 random briefs, plus all briefs of the 10 countries with the most records, against the database.

### Done when
- [ ] Briefs exist for every qualifying country on website and app, with a PDF download, checked at phone, laptop and desktop size and in print preview.
- [ ] Every figure checked in the sample matches the database. Empty sections are worded honestly.
- [ ] Monthly rebuild and earlier editions work (proven on a test run).

## C. "What applies to me?" (working name)

**Goal:** an organisation that uses or builds AI sees which official rules may concern it, with deadlines, quoted articles and links. It never gets a verdict.

1. **Inputs** (plain choices, no free text needed):
   - **jurisdiction(s):** country, plus US state or EU level where relevant;
   - **role:** builds AI, uses AI in its work, public body, or sells or imports AI;
   - **sector:** employment, credit, health, education, public services, law enforcement, critical infrastructure, other;
   - **what the AI does:** decides or recommends about people, creates content, recognises faces or emotions, chatbot, general-purpose model, other.
2. **Rules as data, not as AI.** Each law gets a rule file that maps the choices above to the provisions that may apply. Every mapping cites its article and quotes the text that triggers it. The engine is plain code; the platform's AI stays off.
3. **What it shows:**
   - for each provision that may apply: the law, the article, the quoted text, what it asks for, from when (with "deadline moved" history), the regulator, the official link, and its status in Rules in Practice;
   - grouped by "in force now", "coming" and "proposed";
   - for jurisdictions without enough data: "not yet covered" (no list).

   Every result carries the line: "This shows what official texts say. It is not legal advice and does not tell you whether you comply."
4. **First scope:**
   - the EU AI Act, plus the GDPR's article on automated decisions;
   - UK;
   - the US federal rules and the states already in the Law & Standards Database;
   - Canada, Brazil, Korea, Japan, China, Switzerland;
   - others as their data allows.
5. **Checking:**
   - a Fable 5.2 checker reviews 100% of mappings against the law text;
   - a second, separate Fable helper tests 30 realistic profiles (e.g. "a Swiss hospital using a triage tool") and checks that nothing that clearly applies is missing, and nothing clearly irrelevant is shown.
6. **ASK, lawyer check.** Before switching it on, prepare `docs/WHAT-APPLIES-REVIEW.md` for a lawyer to read: the method, the disclaimer, and 10 example results. I arrange the review. The tool goes live only after my OK.
7. **Privacy:** the choices are processed in the browser. Nothing is stored or sent (a test proves it), as with the letters.
8. **Link out:** each result links to the database records, Where to turn and "Compare proposals". Signed-in readers can follow the result (D).
9. **Monthly:** when a provision, date or status changes, the rule files are re-checked automatically, and changed mappings go to the checker.

### Done when
- [ ] Rule files exist for the first scope, and 100% of mappings are checked.
- [ ] The 30-profile test passes.
- [ ] Nothing is sent to the server.
- [ ] The disclaimer shows on every result.
- [ ] The page works on website and app at all three sizes.
- [ ] The lawyer-review file is ready. The switch stays off until my OK, and is then switched on.

## D. Watchlists and alerts

**Goal:** readers follow what matters to them and are told when it changes.

1. **Build on what exists:** reader accounts (sign-in by e-mailed link), saved items and follow, and e-mail alerts (`features.json`: `accounts`, `alerts`). Extend them; do not build a second system.
2. **What can be followed:**
   - a country;
   - a law or bill;
   - a database or observatory;
   - a company (its commitments, incidents and enforcement);
   - a public office (from "Was an algorithm used on me?");
   - a debate page;
   - a "What applies to me?" result.
3. **What triggers an alert:**
   - a new or changed published record about what is followed;
   - a bill stage change;
   - a commitment status change;
   - a deadline in the next 30 days;
   - a correction.

   Never held or unpublished records.
4. **Delivery:**
   - e-mail, daily or weekly digest, the reader's choice;
   - app push notifications in the aipolicy app, where the reader allows them;
   - every alert links to the record, and says plainly what changed.
   - Wording follows CLAUDE.md rule 4: alerts are described as daily or weekly e-mail alerts (and app notifications), never as "real-time", and are not shown publicly or sold until they operate.
5. **Control:** one-click unsubscribe in every e-mail; a page listing everything followed; account deletion removes all data at once (rule 3).
6. **Switch:** built and tested now. It goes live with the go-live, once the e-mail sending service exists. Until then it stays off.

### Done when
- [ ] Following works for every item type, and alerts are produced correctly in a test run with the test mailer.
- [ ] Push works in the app, as far as the preview allows. Digests, unsubscribe and deletion are proven by tests.
- [ ] No held record ever appears in an alert (a test proves it).
- [ ] The switch is documented in `docs/GO-LIVE-HETZNER-NETLIFY.md`.

## E. The annual report: "State of AI Accountability" (working name)

**Goal:** one flagship report a year that governments cite, the media report on and funders notice.

1. **First edition:** "State of AI Accountability 2026", built only from aipolicy's published records, as of the last approved monthly update.
2. **Contents:**
   - **The chain, worldwide:** rules → rules in practice → systems → harms → enforcement → remedies. For each link, what the records show, with numbers and charts from the "In numbers" and "Over time" work.
   - **The gaps:** where rules exist but no enforcement is recorded; where harm is documented but no remedy; deadlines missed. Each gap is backed by its records.
   - **Promises:** commitments by status, and what was due in 2026.
   - **The year's debates:** what happened, from the debate pages, with no side taken.
   - **The index:** this year's results, with its method.
   - **Coverage:** what the data cannot show, and which regions are thin, stated plainly.
3. **Formats:**
   - a web report in the existing reports section (`researchReports`);
   - a designed PDF;
   - a 2-page summary;
   - every chart embeddable;
   - the report's data with its own DOI (A).
4. **Honesty rules:**
   - every number traces to records;
   - no ranking or judging words beyond what the records show;
   - "complete back to" dates are stated;
   - a Fable 5.2 checker checks 100% of numbers and claims.
5. **ASK, show before.** Show me the full draft before anything is published. The report is published only after my OK. Prepare a press note and a short "aipolicy update" news article to go with it.
6. **Yearly:** write `docs/prompts/ANNUAL-REPORT.md`, a self-contained prompt for the next edition, so it is one command each year.

### Done when
- [ ] The draft, PDF, summary, embeds and data DOI are ready, and 100% of numbers and claims are checked.
- [ ] The draft is shown to me. After my OK, it is published with its news article and press note.
- [ ] The yearly prompt file exists.

## F. The main pages in six more languages

**Goal:** people outside the English-speaking world can use the platform's main pages and tools in their own language.

1. **Languages:** French, Spanish, Portuguese, German, Arabic (right-to-left) and Chinese (simplified).
2. **What is translated:**
   - home;
   - About;
   - How we verify;
   - the Databases and Observatories pages, and each database's and observatory's intro and method summary;
   - "Was an algorithm used on me?";
   - "What applies to me?";
   - Where to turn;
   - the country brief layout;
   - the help texts, menus and footer;
   - the app's equivalents.
3. **What stays as it is:**
   - **Records** stay in English plus their original-language quote. Their labels and field names are translated.
   - **News articles** are not translated in this round.
4. **How:**
   - written by Claude Code from the approved English wording;
   - each language checked by a separate Fable 5.2 helper against the English for meaning and tone (100% of strings);
   - legal terms use the official term from that language's own version of the law, where one exists (e.g. the EU AI Act in French).
5. **Labelling:** each translated page says "Translation by aipolicy" until a native speaker has reviewed it. Then the label goes.
   - **ASK** me to arrange native-speaker reviewers, starting with French and Spanish.
   - Prepare one review file per language, `docs/translations/<lang>-REVIEW.md`, with every string, English and translation side by side.
6. **Technical:**
   - language-prefixed addresses (`/fr/`, `/es/`, …);
   - a language switcher in the header and the app settings;
   - correct `lang` and `dir` attributes;
   - hreflang tags;
   - Arabic laid out right-to-left and checked visually;
   - a fallback to English, clearly marked, for any page not yet translated.
7. **Monthly:** when English wording changes, the affected strings are marked "needs update" and re-translated in the next monthly session. They are never left silently outdated.

### Done when
- [ ] All six languages are live for the pages listed, with 100% of strings checked. The labels, switcher, hreflang and right-to-left layout are checked visually at all three sizes.
- [ ] The review files exist for each language, and the "needs update" process is proven on a test change.

## Finish

1. **Film and drawings.** Add the new parts that are live to the film's data. Re-render with `bash design/film/render-all.sh`, which repeats its checks, and update the "how aipolicy is built" drawings.
2. **Completeness audit:** write `docs/prompts/NEXT-STAGE-COMPLETION.md`, as in the Monday prompt (Phase 5, step 0).
3. **Tests:** run the full test suite and the builds; fix what fails.
4. **Push and backup:** push to wip. **ASK** before transformation and main. Update `deploy/first-data.sh` to load everything new.
5. **Changelog and news:** write dated Changelog entries and the "aipolicy update" news articles for each addition that went live, within the weekly limit.
6. **Publish:** republish website, app and admin; look at each at phone, laptop and desktop size.
7. **Report to me in plain words, short:**
   - what is live;
   - what waits for my OK (lawyer check, native speakers, the report draft, the licence);
   - what is blocked and why;
   - the DOIs created;
   - which countries have briefs;
   - the "What applies to me?" scope and test results;
   - the alerts readiness for go-live;
   - the languages and their review status;
   - every decision you made on your own.
