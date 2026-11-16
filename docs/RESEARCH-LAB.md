# Research (Arm 2): the Experiments Lab

How studies are designed, approved, fielded, analysed and published. Last updated 16 Nov 2026 (Lab v2: soft/full launch, announcements, amendments, new formats).

## 1. Formats

One engine, six formats. A study can mix any of the question types below — a chat story, a card game, a points budget and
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

**Core profile** (optional, end of the study): age band, gender, region, education — the same codes in every study
(`p_age`, `p_gender`, `p_region`, `p_education`), so results can be broken down and compared across studies.

**Templates** (Admin → Research → New study): *Fair or not?* (card game), *Who should the AI approve?* (choice game),
*Does a human in the loop change trust?* (A/B), *Quick poll*, *Attitudes to automated decisions* (survey tracker), *What
matters in an AI decision?* (mixed: chat story, faces, 100 points, most/least, piles, quick-reaction cards). Each
comes with consent text and a filled-in pre-registration.

## 2. Lifecycle

draft → **preview link** (try it; answers checked, never saved) → send for review → **a second person approves**
(the protocol is fingerprinted with SHA-256 and locked) → launch (**soft** or **full**) → live ⇄ paused → closed (by hand
or automatically at the target) → **publish results** (optional).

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
- **Data quality flags** (responses are flagged, never deleted): *too fast* (under a third of the planned time),
  *same answer everywhere* (grids, decks, choice games), *failed attention check*. Results can be shown with or without them.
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
| choice game | marginal means: share of profiles with each feature that were chosen (50% = no effect), 95% CI | — |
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
Stata (multi-choice as 0/1, rankings and grids as one column each, quality flags).

## 5. Public pages (website and app)

| Page | Shows |
| --- | --- |
| `/experiments/` (app: Experiments) | Open studies (format, minutes, how many took part) and published results. Deep link `?s=<slug>` |
| `/experiments/protocol/?s=` | The pre-registration from approval on: question, hypotheses, analysis plan, target, dates, fingerprint. What each version showed is revealed only after fieldwork |
| `/experiments/results/?s=` | Published results: summary, shares/means with 95% CIs, tests in plain language; flagged responses, attention checks, free text and groups below `REGISTRY_CELL_MIN` never shown |
| `/experiments/preview/?k=` | Private preview link (not indexed) |

After submitting, respondents see **how others answered** (one-choice and rating questions, once 20 people have answered;
can be switched off per study) and can share the study.

## 6. API

Public: `GET /v1/experiments` · `GET /v1/experiments/announcements` · `POST /v1/experiments/:slug/start` · `POST /v1/experiments/:slug/responses` ·
`GET /v1/experiments/:slug/protocol` · `GET /v1/experiments/:slug/results` · `POST /v1/experiments/preview/:key/{start,responses}`.

Admin (`/admin/api/experiments`): list · `GET /templates` · create (from a template or a format) · get/put/delete ·
submit/return/approve · `POST /:id/launch {mode: soft|full, announce: {email, banner, news}}` · `POST /:id/go-full {announce, pilot: keep|discard}` ·
`POST /:id/amend {reason, changes}` · pause/close/duplicate · `POST /:id/draft-summary` · `GET /:id/fieldwork` · `GET /:id/results?clean=1&by=p_age&pilot=1&version=2` ·
`GET /:id/respondents[/:code]` · `GET /:id/share` · `POST|DELETE /:id/share/preview` · `POST /:id/publish-results` ·
`POST /:id/unpublish-results` · `GET /:id/responses.xlsx|csv`.

Subscribers: `POST /v1/subscriptions/study-invites {token}` switches off study invitations only.

Tests: `api/test/lab.test.ts` (every format including the mixed study, quality flags, quotas, auto-close, preview, protocol,
publishing, statistics, soft launch → amendment → full launch with four-eyes, pilot data, announcements, invitations)
and `api/test/arms.test.ts` (lifecycle, four-eyes approval).
