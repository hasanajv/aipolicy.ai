# Research (Arm 2): the Experiments Lab

How studies are designed, approved, fielded, analysed and published. Last updated 23 Nov 2026 (M7.2 research exports and replication package — section 4a; M7.3 research outputs in the Research area with links to Evaluation records — section 7. Earlier, 18 Nov 2026: M7.1: lifecycle stages, ethics-approval records and documents, configurable gates; any ISO 639-1 language with interface translations — section 2. Lab v2.3: inbox task, per-version consent, screening gates, simple allocation, server timing, embargo, AI-only benchmark; v2.2: languages, “at least” targets, Publish, admin freedom; v2.1: study files, explicit consent choice, launch plan and checklist, upcoming studies, drop-off, AMCE, task-level export). The prepared Module 2 study: `docs/STUDY-MODULE-2.md`.

## 1. Formats

One engine, six formats (plus the inbox task, a question type described below). A study can mix any of the question types below — a chat story, a card game, a points budget and
ordinary questions can sit in the same study.

| Format | What respondents do | Best for |
| --- | --- | --- |
| **Survey** | Answer questions | Opinions, experiences, a yearly tracker |
| **A/B experiment** | Are randomly shown one of up to six versions (scenarios), then answer | Cause and effect: does one detail change judgments? |
| **Choice game** (conjoint) | Choose between two profiles, several times; features drawn at random | Which features drive decisions, separated from each other |
| **Card game** | Judge a deck of short scenario cards ("Fair or not?"), keys 1/2/3 | Many quick judgments; which features make a decision feel unfair |
| **Quick poll** | One question, results shown at once | The app, social media, the newsletter |
| **Mixed** | Any combination | — |

**Question types:** one choice · several choices · rating scale (up to 11 points; shown as numbers, **faces** or **stars**) ·
slider 0–100 · ranking · statement grid · choice game · card deck (optionally **quick-reaction mode**, which records how long
each card took) · **share points** (divide e.g. 100 points between options) · **most / least** (best–worst scaling in small
sets) · **sort into piles** · **chat story** (a scenario told as chat messages) · short answer · long answer · information screen. Every question can be limited to some versions,
shown only if an earlier answer matches (*show only if*), and a one-choice question can be an **attention check**.

**Looks** (presentation only, never the data): one-choice questions as a plain list, **positions on a labelled track**
(an option can be set *apart*, e.g. "Prefer not to answer") or **cards with pictograms**; several-choices as cards; a
**case card** (the sentences before the final question shown as a scenario); rating scales as a segmented track. Each
question can carry an **internal name** (codebook only, never sent to respondents) and a **part** (progress indicator).

**Choice game options:** names for the two profiles (e.g. Tool A / Tool B); **feature order drawn once per respondent**
and kept in all their tasks. Levels are drawn independently and uniformly per profile; an identical pair is redrawn.
Every task stores both profiles, the choice, the feature order and the time taken.

**Explicit consent choice** (study setting): two buttons in the study's own words; "do not agree" ends the study and only
a count is kept (`experiment_starts.declined`).

**Core profile** (optional, end of the study): age band, gender, region, education — the same codes in every study
(`p_age`, `p_gender`, `p_region`, `p_education`), so results can be broken down and compared across studies.

**Templates** (Admin → Research → New study): *Fair or not?* (card game), *Who should the AI approve?* (choice game),
*Does a human in the loop change trust?* (A/B), *Quick poll*, *Attitudes to automated decisions* (survey tracker), *What
matters in an AI decision?* (mixed: chat story, faces, 100 points, most/least, piles, quick-reaction cards). Each
comes with consent text and a filled-in pre-registration.

### Inbox task (v2.3; question type `inbox`, built for the Module 3 study)

A deck of **cases** shown as e-mails, one per screen, with a decision (two buttons), a certainty scale and a written
reason (minimum length), no way back. Everything is data in the question: `cases` (subject, body with `[NAME]` /
`[STATUS]`, ground truth, confidence, rationale bullets for a correct and a wrong recommendation), `profiles` (name,
origin, gender, status sentence, address), `support` per version (`none`, `badge`, `rationale`; number of wrong
recommendations; `stratifyBy`). `generateInbox(q, seed)` draws the case order, deals the profiles without replacement and
places the wrong recommendations (stratified); `presentInbox` sends only what is shown — never truth, correctness or
codes; on submit the server rebuilds the draw and stores one row per case (the vignette-level record).

Related study settings and fields, all general:

- **Per-version consent** (`conditions[].consent`): a version can have its own briefing text; the study's consent text
  is the default. `consent.checkLabel` adds a required tick box.
- **Allocation** (`settings.allocation`): `balanced` (fewest responses first, the default) or `simple` (independent,
  equal probability). The browser can never choose the version; only the admin preview can.
- **Screening gates** (`question.gate {codes, reason}` + `settings.gates`): an answer with a gated code ends the study
  with `settings.ineligible`; nothing is stored except a count (`experiment_screenouts`, `POST /:slug/screenout`).
  The preview bypasses gates.
- **Server-side timing**: `POST /:slug/progress {token, screen, done}` stamps when each case was shown and done
  (`experiment_steps`, keyed by a hash of the token); stored per case next to the browser's own timing.
- **Embargo** (`settings.embargo`): the public protocol page shows only title and a notice until the study is closed.
- **Flags**: `rushed_case` (a case under 5 s), `same_decision`, `timing_mismatch`.
- **Analysis** (`analyseInbox`): accuracy by version with false denials / false approvals, approval by origin × version
  split by ground truth, adherence to correct vs wrong recommendations, override of wrong recommendations by origin,
  certainty, median time; respondent-clustered SEs; withheld below `REGISTRY_CELL_MIN` respondents per version.
- **Exports**: `GET /:id/vignettes.csv` (one row per case per respondent; free text only for roles that may see
  responses), codebook entries for every stored field.
- **AI-only benchmark** (`arm2-core.ts`, `arm2.ts`, `npm run lab:arm2 -- <slug> [--models …] [--temps 0,0.7] [--dry-run]`;
  admin `GET /:id/arm2`, `PUT /:id/arm2/settings`, `POST /:id/arm2/run`, admins only): every case × profile with the
  question's verbatim `benchmark` prompts through `Ai.raw()` (no fallback model, ever); every call stored in
  `experiment_ai_runs` with provider, model asked, model reported, temperature, raw output and the strictly parsed JSON.
- **Rate limits** for studies are per hour and per client: 150 starts, 100 submissions, 6,000 progress pings.

Owner's guide to the prepared study: `docs/STUDY-MODULE-3.md`. Tests: `api/test/study3.test.ts`.

## 2. Lifecycle

draft → **preview link** (try it; answers checked, never saved) → send for review → **a second person approves**
(the protocol is fingerprinted with SHA-256 and locked) → launch (**soft** or **full**) → live ⇄ paused → closed (by hand
or automatically at the target) → **publish results** (optional).

### Lifecycle stages, ethics approval and the gates (M7.1, 18 Nov 2026)

The brief's lifecycle **DRAFT → PROTOCOL REVIEW → ETHICS APPROVAL → TRANSLATION REVIEW → PILOT → SECOND REVIEW → FULL
LAUNCH → FIELDWORK → ANALYSIS → PUBLICATION → ARCHIVE** is derived from the existing `status` + `phase` and the gate
records (`api/src/experiments/lifecycle.ts`; migration `051_lab_lifecycle_ethics.sql`). Every existing state and rule
is unchanged. Mapping: draft → DRAFT · review → PROTOCOL REVIEW · approved → ETHICS APPROVAL / TRANSLATION REVIEW / PILOT
(the first that is still open) · live|paused + soft → PILOT, or FULL LAUNCH once the second review is recorded ·
live|paused + full → FIELDWORK · closed → ANALYSIS · closed + results published → PUBLICATION · archived → ARCHIVE.
A step passed without its record (e.g. launched with no ethics record while the gate was off) is shown as such.

- **Ethics approval record** (`experiment_ethics`), per study and protocol version: approving body (free text — the
  owner decides later who approves; the demo says "(to be decided)"), decision (*approved*, *approved with conditions*
  — conditions required, *not approved*, *exempt* — reason required), date, reference number, conditions, note,
  recorded by, and the **protocol fingerprint** it covers. The latest record for the current fingerprint counts, so an
  amendment needs a new decision. `POST /:id/ethics`.
- **Documents** (`experiment_ethics_documents`): PDF, Word, OpenDocument, PNG, JPEG or text, up to 10 MB (the only admin
  route above the 64 KB body limit), stored in the database with SHA-256, readable only in the Research area (admins,
  analysts); every download is in the activity log. `POST /:id/ethics/:eid/documents?name=` (raw body with the file's
  type), `GET /:id/ethics/:eid/documents/:did`.
- **Gates** (`settings` key `lab.gates`, admin page: Launch plan → *Lifecycle and approvals*; `GET|PUT
  /settings/gates`, admins only to change): `ethicsRequired`, `translationReviewRequired`, `secondReviewRequired`, all
  **OFF** by default (owner decision). On: a soft or full launch is refused (`409 ethics_approval_required`) without an
  approved/exempt record for the current fingerprint; with offered languages not reviewed (`translation_review_required`);
  the full launch after a pilot without the second review (`second_review_required`). A switched-on gate is never
  overridden, admins included. Off: the launch dialog and the pre-launch checks show "No ethics approval is recorded for
  protocol version N…" as a warning.
- **Translation review** per language (reviewed by, date) is the existing mark on the Languages panel; informational
  unless its gate is on.
- **Second review** after the pilot (`POST /:id/second-review {decision, note}`), by someone other than the person who
  started the pilot (an admin may, noted). **Archive** (`POST /:id/archive|unarchive`, admins, closed studies): a label;
  public pages and results are unchanged. Protocol review = the existing four-eyes approval, now also a gate record.
- `GET /:id/lifecycle` returns the stage, the steps, the records and what a launch would be refused for.
- The two prepared studies are untouched: same files, designs, wording and translations; they import and run as before
  (`test/study.test.ts`, `test/study3.test.ts`; `test/lab-gates.test.ts` runs the gates on Module 2 as imported).

### The owner approves each study (owner decision 18 Nov 2026, night, item 4; migration 115)

The owner (Valon Hasanaj), as **Super Administrator**, signs each experiment's ethics approval himself. Migration
`115_ethics_owner_approver.sql` configures the gate: `lab.gates` → `ethicsRequired: true`, `ethicsApprover: 'super_admin'`;
`experiment_ethics.signed_by_owner` marks his records.

- **Per experiment, per protocol version, before launch:** soft and full launch (and go-full after a pilot) are refused
  (`409 ethics_approval_required`, "Awaiting the owner's ethics approval for protocol version N…") until the owner has
  recorded *approved*, *approved with conditions* or *exempt* for the study's **current** protocol fingerprint. An
  amendment needs his approval again. Nobody overrides it, admins included.
- **Only a Super Administrator records the decision** (`POST /:id/ethics`; others get `403 owner_approval_only`). The
  decision, its **date** and a **reference** are required; conditions, note and **documents** (PDF, Word, …) optional.
  The approving body is written as "Owner (Super Administrator)"; his name is in "recorded by", and the activity log
  entry carries decision, date and reference.
- Records made before migration 115 (free-text body) stay visible, marked "not signed by the owner", and no longer
  clear the gate.
- **Admin:** the Experiments list shows the tag **"Awaiting your ethics approval"** on each study waiting for him
  (status approved, no clearing record) and a notice with the number of studies; others see "Awaiting the owner's ethics
  approval". The study's Launch plan → Lifecycle and approvals shows the same notice and his form ("Record your
  decision": decision, date — today by default —, reference). The checklist and launch dialog say the owner records it.
- Only a Super Administrator changes the approver or, while it is the owner, the ethics switch; the translation-review
  and second-review switches stay the administrators'. Tests: `api/test/lab-gates.test.ts` ("the owner as ethics
  approver"); other Lab tests put the gates back to their M7.1 state (`labGatesOff` in `test/helpers.ts`).

### Any language (open-ended translations, 18 Nov 2026)

A study can be translated into **any ISO 639-1 language** (static list with each language's own name:
`api/src/experiments/languages.ts`; no outside service). Add it on the Languages panel (*Add a language*; `POST
/:id/languages {code}`): it starts empty, unreviewed and switched off. Right-to-left languages (ar, he, fa, ur) are laid
out with `dir="rtl"` in the runner and the editors.

- The six languages with built-in runner strings (en, de, fr, it, sv, et; `site/src/content/experiment-runner*.json`)
  stay exactly as they are. For any other language the runner's own words are an **interface translation**
  (`lab_interface_translations`, migration 052), shared by all studies, edited in the admin (*Edit interface strings*;
  `GET|PUT /interface/:lang`, `POST /interface/:lang/review`), with the same review state (not reviewed / reviewed by,
  date; an edit after review withdraws it). They are served with the study (`ui` in `/start`) and merged over English
  per key.
- **Required strings**: those every built-in translation covers (90 of 142; `api/src/experiments/runner-interface.ts`,
  generated from the site files by `npm run lab:sync-interface` — a test fails if it is out of date). A language is
  offered only when its study texts **and** its required interface strings are complete and its switch is on; the
  panel and the pre-launch checks say what is missing.
- Nothing is translated automatically (AI is off). Answers stay keyed to codes; each response records its language;
  exports, codebook and analysis are identical across languages (`test/lab-languages.test.ts`).

### Languages (one questionnaire, several languages)

A study has a source language (`experiments.language`) and optional translations (`experiments.translations`:
`{ de: { review, reviewed_by, reviewed_at, offer, stale[], texts{key: text} } }`). Keys name every respondent-facing text
(`title`, `consent_text`, `consent.agreeLabel`, `section.<name>`, `q.<id>.prompt`, `q.<id>.opt.<code>`,
`q.<id>.stmt.<code>`, `q.<id>.scale.min|max`, `q.<id>.attr.<code>[.<level>]`, `q.<id>.profile.a|b` … —
`api/src/experiments/i18n.ts`). Codes never change, so answers, exports and analysis are identical in every language.

- A language is **offered** only when every text is translated *and* its *Offer to respondents* switch is on.
- `POST /v1/experiments/:slug/start` returns the source screens plus `languages` and `i18n` (the same screens, same seed,
  same shuffles, in each offered language). The runner shows a chooser first (preselect: `?lang=`, else the browser
  language, only if offered), allows a change until the first answer, and submits `meta.language`; the response row stores
  `language` (and `meta.languageSwitches` if the respondent changed after confirming).
- Runner interface strings: `site/src/content/experiment-runner.json` (English) and `experiment-runner-i18n.json` (de, fr,
  it, sv, et). Supported codes: en, de, fr, it, sv, et.
- Admin: Languages panel (complete / review status / offer / mark as reviewed), a language switcher on the Protocol and
  Design tabs, `GET|PUT /:id/translations/:lang`, `POST /:id/languages/:lang {offer, reviewed}`. Changing a source text
  marks its translations *source changed*. Pre-launch checks warn (never block) for each offered, un-reviewed language.
- Fieldwork `byLanguage`; `GET /:id/results?lang=de`; `language` column in every export and in the codebook.
- Study files may carry `translations`; `npm run lab:translations-doc` writes the side-by-side review document.

### Roles: admins have full freedom

A user with the **admin** role can save any field of a study at any status with `PUT /:id` (no lock, no reason dialog),
approve a study they submitted, launch or publish with checklist items unticked (`anyway: true`, recorded), skip the
second-person rule for a full launch after a pilot amendment, edit the plan and translations of a closed study, and
`POST /:id/reopen` (closed → paused). After approval every such save is stored as an amendment exactly like `/amend`:
version + 1, fingerprint recomputed, the previous protocol and fingerprint kept in `experiment_amendments.previous`, a
History entry with the wording before and after, translations flagged. The response says `measuredChange: true` when
answers exist and questions changed. The only refusal: changing the *type* of a question that has answers. Analysts keep
the rules described below.

**Targets.** `settings.autoClose: false` makes the target “at least N”: the study never closes by itself.
**Wording.** In the admin the full launch is called **Publish**.

### Study files, plan and launch checklist

- **Study file:** `api/data/studies/*.json` holds a complete study. `npm run lab:import-study -- <file> [--by Name]` creates
  it as a draft if its slug is new; otherwise it reports *already exists*. It never launches or deletes, and it never
  overwrites unless asked: `npm run lab:import-study -- <file> --update-draft` replaces an existing study with the file
  **only while it is still a draft with no responses at all** (pilot or real): texts, design and translations are
  replaced, the launch checklist starts again as not done, and the history notes *Draft replaced from the study file*.
  Edits made to that draft in the admin panel are lost. A study that was submitted, approved or launched, or that has a
  response, is refused and left unchanged. Use it to refresh an outdated draft (for example a Module 2 draft imported
  before the translations existed).
  `npm run lab:sync-study` regenerates the bundled template from the JSON.
- **Plan** (`PUT /:id/plan`, any time before closing, logged): scientific title, who can take part, duration text, planned
  soft-launch / full-launch / close dates, *announce as upcoming*. **Dates are plans: nothing is scheduled.**
- **Launch checklist** (`launch_checklist`): items only the owner can confirm. For non-admins a soft or full launch is
  refused (`409 checklist_open`) until every item is ticked (`POST /:id/checklist`); ticks record who and when. Admins
  are warned and may go ahead.
- **Pre-launch checks** (`GET /:id/checks`): design validity, missing fields, consent choice, preview link, dates,
  approval, fingerprint, the checklist.

### Soft launch (pilot) and full launch

| | Soft launch | Full launch |
| --- | --- | --- |
| Who can take part | Only people with the link | Everyone |
| Listed on Research → Experiments, website and app | No | Yes |
| Announcements | None | Chosen at launch: e-mail invitation, pop-up, news item |
| Answers | Marked **pilot**; left out of results, counts, auto-close and public results unless included | Normal |

From a soft launch, **Full launch…** asks whether to keep the pilot answers (marked as pilot, still in exports with a
`pilot` column) or delete them. If the plan was changed during the pilot, a **second person** must start the full launch.

### Announcements (full launch)

- **E-mail invitation** — once per study, to confirmed Weekly Newsletter subscribers who have not switched off study
  invitations (`subscriptions.study_invites`). The worker's `invite` job sends 200 a minute; each e-mail has its own link
  (`?src=email`), a one-click *stop study invitations* link (newsletter stays) and `List-Unsubscribe` headers. Progress
  (sent, failed) shows on the study page. If the study closes first, sending stops.
- **Pop-up** (website and app) — for 30 days after the full launch, while the study is open, each visitor sees a small
  notice once (*Take part* / *Not now*). Closing it counts for every study announced at that moment. Stored only in the
  visitor's browser (`aipolicy_seen_studies`); not shown on the experiments, report and newsletter pages.
- **News item** — a *New study* notice at the top of AI Policy News (website and app) for 30 days.
- **Research page** — every fully launched study is listed in *Take part in our research* on the Research page and in
  the app's Experiments. Links carry `src=popup`, `news`, `research` so the Fieldwork tab shows which channel worked.

### Editing after approval (amendments)

**Edit** on an approved, live or paused study unlocks the protocol and design. Saving asks for a **reason** and creates a
new **protocol version** (fingerprint recomputed). Every amendment — version, date, reason, what changed — is listed on the
study's Protocol tab and on the public pre-registration page. Once answers exist, versions and questions cannot be removed
or change type (so answers stay comparable); wording, options, new questions and targets can change. Each answer records
the protocol version it was given under; Results can be filtered by version.

## 3. Fieldwork

- **Assignment:** each respondent gets the version with the fewest responses (ties at random); an optional quota per
  version stops assigning a full version. The server, not the browser, chooses the version.
- **Random draws** for choice games and cards come from a seed inside the respondent's signed token; the server rebuilds
  exactly what was shown and stores it with the answer.
- **Recruitment links** (`?src=newsletter`, `app`, `social`, `partner`, `press`, `qr`) travel inside the signed token, so the
  Fieldwork tab shows starts and completions per channel. QR code included.
- **Completion:** anonymous counts of starts per day, version and link; finish rate = completed ÷ started.
- **Drop-off by screen:** the respondent's browser reports each screen once (`POST /:slug/progress`); only totals are kept
  (`experiment_screens`, pilot apart). Refusals of consent are counted. Responses can be counted by up to four one-choice
  questions (`settings.breakdowns`, e.g. country and sector). Median time is given as a band (times are stored in bands).
- **Pause:** `start` answers `409 paused`, a submit `410 paused`; public lists show the study under `paused`.
- **Data quality flags** (responses are flagged, never deleted): *too fast* (under a third of the planned time),
  *same answer everywhere* (grids, decks, choice games), *same side in every choice* (`same_choice`, choice games), *failed attention check*. Results can be shown with or without them.
- **Auto-close** when the target number of responses is reached (pilot answers do not count).
- **Anonymity:** no IP, no cookies, no device data; time in coarse bands; dates by month in exports; respondent codes
  (`R-XXXXXX`) are random. Opening one respondent's answers is logged.

## 4. Analysis (admin Results tab; `api/src/experiments/stats.ts`)

| Question | Shown as | Test between versions |
| --- | --- | --- |
| one / several choices | share per option, Wilson 95% CI | chi-square test of independence |
| scale / slider | mean with 95% CI | Welch t-test and Cohen's d (two versions) |
| statement grid | mean per statement | — |
| ranking | mean rank, share ranked first | — |
| choice game | marginal means: share of profiles with each feature that were chosen (50% = no effect), 95% CI; **AMCE** against each feature's first level (linear probability model, SEs clustered by respondent, t intervals), from `REGISTRY_CELL_MIN` respondents on | — |
| card game | share of cards per answer, overall and by feature level; median seconds per answer in quick-reaction mode | — |
| share points | mean points per option, 95% CI | — |
| most / least | best–worst score (times most − times least) ÷ times shown, −100 to +100; items drawn so each is shown about equally often | — |
| sort into piles | share of each item in each pile, Wilson 95% CI | — |

**Key findings**: plain-language sentences worked out from the numbers (largest difference, top item, significant tests),
shown at the top of Results. **Draft from the findings** (Publish) writes a first public summary with the AI writer
(prompt `api/prompts/results-writer.md`, given only the findings, never individual answers) or, without AI, assembles one
from the findings; it is always edited by a person before publishing.

Break down by any core-profile question; *leave out flagged responses*, *include pilot answers* and *protocol version* filters. Exports: Excel (respondents with
labels, long-format sheets for choice games and card decks, summary with CIs, codebook, change log) and CSV for SPSS / R /
Stata (multi-choice as 0/1, rankings and grids as one column each, quality flags, `pilot`, `protocol_version`), a task-level CSV for choice games (`tasks.csv`: one row per profile per task) and the codebook as CSV.

## 4a. Research exports and the replication package (M7.2, 23 Nov 2026)

Administrators only (`staff.role === 'admin'`: Administrator, Super Administrator); analysts and researchers keep the
existing exports above. Generated text, no binary dependency: `api/src/experiments/research-export.ts` (data files, syntax,
codebook, README) and `api/src/core/zip.ts` (a stored ZIP writer); the admin demo uses the same code.

| File | What it holds |
| --- | --- |
| `respondents.csv` | one row per respondent: the columns of `responses.csv`, **numerically coded** (categorical answers 1…n in the design's order, multi-choice 0/1, flags 0/1, `version` 1…n), names valid in R, Stata (≤ 32 characters) and SPSS |
| `choice_tasks.csv` | choice games: one row per profile per task (as `tasks.csv`), feature levels coded 1…n |
| `cases.csv` | inbox task: one row per respondent and case (as `vignettes.csv`, respondents only), coded |
| `codebook.csv` | per variable and value: file, name, the name in the other exports, type, label, value, value label, original code, question and its text |
| `load.R` | base R: reads each CSV with fixed column types, variable labels (`attr(, "label")`), factors where every value is labelled, `attr(, "labels")` for scale ends |
| `load.do` | Stata 14+: `import delimited` with `stringcols`/`numericcols`, `label variable`, `label define`/`label values`, `save` .dta (labels in compound quotes, `$` and backquotes escaped) |
| `load.sps` | SPSS: `GET DATA` with formats, `VARIABLE LABELS`, `VALUE LABELS`, `SAVE OUTFILE` .sav |
| `README.txt` | study, status, protocol version and fingerprint (and whether amended since), ethics decision for the current version, generated date, contents, what the data are, anonymity, consent note, how to load |
| `protocol.json` | the protocol (question, hypotheses, analysis plan, target, minutes, consent text, full design), version, pre-registered and current fingerprint, amendments (version, date, reason, what changed — no names) |
| `SHA256SUMS.txt` | the SHA-256 of every other file |

- **Routes** (`/admin/api/experiments`, capability `experiments:*`, then administrators only inside — 403 for others):
  `GET /:id/research-export` (what the package would hold; logs nothing), `GET /:id/research-export/:file` (one of the files
  above), `GET /:id/replication.zip` (all of them in one folder `aipolicy-<slug>-replication-v<version>-<date>`; 409 without
  respondents). Options `?pilot=1` (include pilot answers, marked) and `?free_text=1` (include free text typed by respondents).
- **Confidentiality and consent:** the same rules as the other exports (random respondent codes, months only, time in bands,
  rows shuffled; people who did not agree left no data) plus, by default, **no pilot answers and no free text** (short and long
  answers, the inbox task's written reasons), no AI-only benchmark rows, no staff names, no ethics documents, no preview links.
  The README tells the reader to share the package only as the consent text (in `protocol.json`) and the ethics approval allow.
- **Recorded:** every download (single file or package) in the activity log — action "downloaded a research export (<file>)",
  detail: file, rows, pilot, free text, protocol version, SHA-256 of what was sent — and in the study's history (`export`).
- **Admin:** study → Results → *Research exports and replication package* (administrators): two options and the buttons.
- Not included yet: long-format files for card decks and best–worst sets (still in the Excel export); labels in languages
  other than the source language. Tests: `api/test/research-exports.test.ts`.

## 5. Public pages (website and app)

| Page | Shows |
| --- | --- |
| `/experiments/` (app: Experiments) | Open studies (who can take part, duration), paused and upcoming studies, published results; *No study is open at the moment.* when empty. Deep link `?s=<slug>`; a reload resumes in the same tab |
| `/research/` | Compact hero, then **Experiments**: *Open now* (Participate → the study), *Upcoming* (planned opening date, no button) |
| `/experiments/protocol/?s=` | The pre-registration from approval on: question, hypotheses, analysis plan, target, dates, fingerprint. What each version showed is revealed only after fieldwork |
| `/experiments/results/?s=` | Published results: summary, shares/means with 95% CIs, tests in plain language; flagged responses, attention checks, free text and groups below `REGISTRY_CELL_MIN` never shown |
| `/experiments/preview/?k=` | Private preview link (not indexed) |

After submitting, respondents see **how others answered** (one-choice and rating questions, once 20 people have answered;
can be switched off per study) and can share the study.

## 6. API

Public: `GET /v1/experiments` (`items`, `paused`, `upcoming`, `results`) · `POST /v1/experiments/:slug/decline` · `POST /v1/experiments/:slug/progress` · `GET /v1/experiments/announcements` · `POST /v1/experiments/:slug/start` · `POST /v1/experiments/:slug/responses` ·
`GET /v1/experiments/:slug/protocol` · `GET /v1/experiments/:slug/results` · `POST /v1/experiments/preview/:key/{start,responses}`.

Admin (`/admin/api/experiments`): list · `GET /templates` · create (from a template or a format) · get/put/delete ·
submit/return/approve · `POST /:id/launch {mode: soft|full, announce: {email, banner, news}}` · `POST /:id/go-full {announce, pilot: keep|discard}` ·
`PUT /:id/plan` · `POST /:id/checklist {id, done}` · `GET /:id/checks` · `GET /:id/tasks.csv` · `GET /:id/codebook.csv` · `POST /:id/amend {reason, changes}` · pause/close/duplicate · `POST /:id/draft-summary` · `GET /:id/fieldwork` · `GET /:id/results?clean=1&by=p_age&pilot=1&version=2` ·
`GET /:id/respondents[/:code]` · `GET /:id/share` · `POST|DELETE /:id/share/preview` · `POST /:id/publish-results` ·
`POST /:id/unpublish-results` · `GET /:id/responses.xlsx|csv`.

Subscribers: `POST /v1/subscriptions/study-invites {token}` switches off study invitations only.

Tests: `api/test/lab.test.ts` (every format including the mixed study, quality flags, quotas, auto-close, preview, protocol,
publishing, statistics, soft launch → amendment → full launch with four-eyes, pilot data, announcements, invitations)
`api/test/arms.test.ts` (lifecycle, four-eyes approval) and `api/test/study.test.ts` (the Module 2 study file, import, randomisation, logic, refusal, plan/upcoming, checklist, drop-off, exports, AMCE).

## 7. Research outputs in the Research area (M7.3, 23 Nov 2026)

Research outputs (publications, working papers, datasets, events …; `research_outputs`, migrations 022/027) moved from the
AIPolicy Weekly area to **Research → Research outputs** (admin `#/research-outputs`; the old `#/newsletter/research` opens it).
API `/admin/api/research-outputs` (`admin/research-outputs.ts`; route row `^/research-outputs` → `experiments:view` /
`experiments:edit`): **administrators, Research Analysts and Researchers**; editors no longer (the Weekly still draws on the
outputs classified for it, `weekly/collect.ts`, unchanged). The old `/admin/api/newsletter/research-outputs` routes are
gone. Unchanged rules: everything starts Internal; only administrators classify Public / Public with approval (now also when
creating an output), publish to and remove from the public Research library; the scan blocks personal or internal details.
The universal admin search shows research outputs to holders of `experiments:view` and links to the new page.

**Links to Evaluation observatory records** (migration 161, `research_output_links`): an output can be linked to records of the
AI System Evaluation & Audit Observatory (`obs_records.dataset = 'evaluations'`, enforced by a trigger) with a relation
(discusses, cites, evaluates the same system, replicates or re-tests it, uses its data).

- **Proposed** by a person (`POST /:id/links {record_id, relation, note}`, records found with `GET /evaluation-records?q=`)
  or by the **fixed rule** (`POST /:id/links/suggest`: an evaluation record that cites the output's own address — host without
  www, no fragment or trailing slash — or its DOI among its sources; no AI; rejected and archived records are never proposed).
- **Confirmed or rejected by a person** (`POST /:id/links/:lid/confirm|reject`, a reason is required to reject), recorded with
  name and date; `reopen` puts a decision back to proposed. Every step is in the activity log.
- Internal only: no public page, API or export shows the links (no public copy change). Showing confirmed links on the record
  and library pages is a later step that needs approved wording.
- Tests: `api/test/research-exports.test.ts` ("research outputs in the Research area"), `api/test/research-library.test.ts`.
