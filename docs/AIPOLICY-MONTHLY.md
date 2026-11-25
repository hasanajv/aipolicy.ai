# aipolicy Monthly — technical documentation (formerly aipolicy Weekly)

*Your Monthly Briefing on Global Artificial Intelligence.* Owner decision of 24 November 2026
(`docs/architecture/DECISIONS.md`, "Monthly newsletter instead of the Weekly"): the newsletter is monthly. When a monthly
update run finishes, a **draft** edition is produced automatically from what the run and the month's reviews actually
**published** in each dataset and from the AI Policy News articles published in the month; it is checked, and — since 25 Nov
2026 — sent automatically after a review window (§0.5), or after the existing version-bound approval. This page was `docs/AIPOLICY-WEEKLY.md`; §0 describes the monthly change,
§1–§11 the workflow that stays (selection, writing with AI, checks, approval, sending, archive).

## 0. aipolicy Monthly (24 Nov 2026, migration `245_newsletter_monthly.sql`)

Code: `api/src/weekly/monthly.ts` (automatic draft, template, period), `weekly/run.ts` (worker tick), `weekly/collect.ts`
(updated records, figures), `weekly/public-gate.ts` (`figures:`), `weekly/generate.ts` (`contentSchema`: the monthly
blocks), `weekly/render.ts` (masthead and blocks per publication), `admin/weekly.ts`, `admin/src/pages/weekly/*`.
Test: `api/test/newsletter-monthly.test.ts` (both engines). The folder keeps its name `weekly/`, the worker job keeps
its name `weekly` (its pause and history carry over) and the dataset row keeps its id `weekly`.

### 0.1 Cadence, period, schedule

* **Settings** `newsletter.schedule` = `{ cadence: 'monthly', afterMonthlyUpdate: true, monthDay: null, prepareAt, sendAt,
  targetPages, language, notify }`. The weekday preparation is gone (a stored weekly schedule reads as the monthly
  default; migration 245 rewrote the row). `monthDay` (1–28, off by default) adds a calendar preparation on that day at
  `prepareAt` UTC. Admin: Newsletter → Settings → Schedule (monthly), and the automation centre (job `weekly`).
* **Period** (`monthlyPeriod`): from the day after the previous monthly edition's period (archived editions do not
  count; Weekly editions do not count), otherwise the calendar month of the end date — or, when the end date falls in
  the first seven days of a month, from the first day of the previous month. The end is the day the run finished.
* **Editions** carry `cadence`: every edition made before 245 is `weekly` and stays in the archive exactly as published
  (masthead "aipolicy WEEKLY", its tagline, headings and footer); new editions are `monthly`. Numbers continue (one
  sequence, public addresses `/newsletter/edition/?n=` unchanged).
* **Subscribers** carry over: `subscriptions.frequency` 'weekly' became 'monthly' (default 'monthly'); status,
  confirmation, tokens, topics, source and suppressions are untouched; the sender accepts both values. Preferences
  offer "Monthly".

### 0.2 The automatic draft after a monthly update

The worker tick (`autoDraftAfterRuns`, every minute) looks for monthly update runs (`mu_runs`) that finished
`completed` or `partial` in the last 35 days and that the newsletter has not handled. The most recent one is claimed
in `newsletter_auto_drafts` (one row per run: drafted / updated / skipped / failed, with the edition) — so a run is
handled once, even with two workers; older unhandled runs are recorded as superseded. Then:

* no open monthly edition → a new one for the period above, linked to the run (`newsletter_editions.mu_run_id`);
* an open monthly draft (not approved) → its period is extended to the run's end and it is linked to the new run;
* an open monthly edition that is approved, scheduled or sending → not touched (outcome `skipped`, with the reason).

The edition gets the request `regenerate`; the same tick drafts it (`draftMonthly`): collect → public gate →
template (AI paused or no provider) or the existing AI path (AI on: `prepare`, i.e. selection and writing under the
grounding rules of §5) → checks → new version, **awaiting approval** (or blocked with the reason). No hook was added to
`jobs/monthly-update*.ts`: the newsletter reads the finished run.

**Owner notice.** In the admin panel: the newsletter centre shows the draft with "Drafted automatically after monthly
update #N" (link to `#/monthly-update/N`), the table "Drafts after monthly updates", and the review list item "aipolicy
Monthly draft, <period> (after monthly update #N)". By e-mail only when an e-mail service is configured (`SMTP_URL`): to
the administrators and the person who started the run; otherwise one log line. Never to subscribers.

**Regenerate.** Workspace → "Draft again (new version)" (`POST /admin/api/newsletter/editions/:id/regenerate`) builds the
draft again from what is published now; refused for an approved or scheduled edition. "Prepare" on a monthly edition
does the same.

### 0.3 What the template draft contains (AI paused: no generated prose)

Only fixed sentences and the records' own **published** fields (title, summary, date, link). Candidates come from
`collect.ts` under each dataset's own public rule and pass the public gate.

| Block | Content |
|---|---|
| Headline, introduction | "What was published: <Month YYYY>" (or the dates); a fixed sentence naming the period |
| This month at a glance | per database, its **figures** (`figures:<dataset>`): published records now and in how many jurisdictions; published before the period and still public; newly published; updated; corrections published; the jurisdictions with their first published record in the period. Counted live under the database's public rule, never pipeline figures |
| One block per database (order of their numbers) | "New" records published in the period, "Updated" records published before and changed in the period (Law & Standards and Incident Map: `rec_versions` while published; observatories: their public update date), Register "New entries" grouped per jurisdiction, verified Hub developments, approved Governance indicators — each with its link |
| Bias Registry | only "The Bias Registry published its aggregate figures" when a live published pulse exists in the period (`registry:pulse:<id>`); never a report, never a per-report detail |
| Corrections published | correction, clarification and update notes published in the period about records still public |
| Research | research outputs and study results published in the period, as classified for publication |
| In the news this month | every AI Policy News article published in the period: headline, date, link, its own approved summary (the dek) |
| What to watch next month | published Hub milestones due in the 30 days after the period |

Content model: `contentSchema` = the AI `editionSchema` plus optional `datasets[]`, `news[]` and `drafting`
('template' | 'ai'); the AI is still asked for `editionSchema` only. Checks (§5) cover the new blocks (citations,
eligibility, numbers — the period's own dates count as known —, personal details); the length check is informational
for a template draft. The footer says how the edition was drafted ("drafted automatically from fixed templates … without
AI-written text" or the AI-assisted disclosure).

### 0.5 Sent automatically (owner decision of 25 Nov 2026: "100% automated"; migration 265)

Code: `api/src/weekly/auto-send.ts`, `weekly/monthly.ts` (`approvalsDone`, `runsWaitingForApprovals`), `weekly/run.ts` (step 4
of the tick), `weekly/render.ts` (footer), `admin/weekly.ts` (`/automation`, `/editions/:id/auto-send/:action`),
`admin/src/pages/weekly/Overview.jsx` (`AutoSendPanel`). Test: `api/test/newsletter-auto-send.test.ts` (both engines).

* **When it is drafted.** After a monthly update of all databases has finished (completed or partial) **and the owner has
  decided every database of it** that brought items in (approved or declined, whole or item by item). Until then the tick
  reports `waiting_for_approvals` and the newsletter page and Today say so. On the optional calendar day (`monthDay`) the
  draft also waits while a finished update has undecided databases. An update started for one database does not trigger a
  draft. The draft is the template edition of §0.3 (AI is off): published records and published articles only.
* **The review window.** When the automatic draft is ready, a row in `newsletter_auto_sends` starts the window
  (`schedule.reviewHours`, default 48). The send time is the first `schedule.sendAt` (UTC) at or after the end of the
  window, on `schedule.sendDay` when set (`dueAt`). During the window the owner can open and edit the edition (the version
  current at the send time is the one sent), **pause** it, **resume** it, or **cancel** the automatic send (the manual,
  version-bound approval stays available). Every change is in the activity log.
* **Sending.** When the time comes and `schedule.autoSend` is on (default on), the tick approves the CURRENT version with the
  existing `approve` (blocking checks, records needing approval, the public gate) on the owner's standing decision — the
  approver is recorded as "Automatic send (owner decision of 25 Nov 2026)", never as a person — and sends it with the existing
  `sendEdition` (the public gate again, confirmed subscribers only, unsubscribe headers). Any refusal holds the edition
  (`held`, with the reason) and nothing is sent; "Send automatically again" retries after the cause is fixed.
* **No e-mail service, no send.** Without `SMTP_URL` the edition is held with the note "no e-mail service is set up", a log line
  is written, and the owner sees it on the newsletter page and Today. Nothing is recorded as sent.
* **The footer of an automatically sent edition** says what happened: "… drafted automatically from fixed templates and the
  published records and articles it lists, without AI-written text; it is checked automatically and sent automatically after
  a review period in which an editor can change or stop it. It involves no original interviews." (proposed wording; an edition
  approved by a person keeps the existing footer). This sentence is public newsletter copy: **for the owner's approval**.
* **Settings** (Newsletter → Settings → Schedule and automatic sending): Send automatically (administrators), Review window
  (hours), Send day, Send time (UTC). Stored in `newsletter.schedule` (`autoSend`, `reviewHours`, `sendDay`, `sendAt`).
* The AI prompts `weekly-editor` and `weekly-selector` (used only when AI is on) now name the publication aipolicy Monthly
  and a monthly edition; their file names stay.

### 0.4 Not done

* The AI path for a monthly edition writes the edition as before (§5); it does not add the per-database blocks and the
  news list (those are template blocks). With AI on, an editor can add them by drafting with AI paused.
* (Done 25 Nov 2026: the admin menu group is "News & Newsletter", the item "aipolicy Monthly"; no "Weekly" remains in the
  admin; editions of the earlier format are labelled "Earlier format (before Nov 2026)".)

## 1. What it replaces

The previous Weekly Briefing (`briefing/briefing.ts`, `admin/briefings.ts`, prompt `briefing-writer`) drafted one
version from a data pack and sent it after approval. It had no confidentiality classes, no versions (an edit after
approval was still sent), no editorial selection report, no PDF and no archive. It was retired; the subscription
system (double opt-in, one-click unsubscribe, suppression by hash) was kept and extended.

## 2. Workflow

```
DRAFT → DATA CHECK → AI GENERATION → QUALITY REVIEW → CONFIDENTIALITY REVIEW → AWAITING APPROVAL → APPROVED
      → SCHEDULED → SENDING → DISTRIBUTED          (BLOCKED: a check failed · FAILED: a step failed · ARCHIVED)
```

* **Preparation** (since 24 Nov 2026: after each monthly update, §0; or "Prepare"/"Draft again" in the admin panel; until
  then the worker job `weekly` prepared on a weekday for the last 7 days): collects, classifies, scans, selects, writes, checks,
  renders the PDF and e-mails the admins. Long steps always run in the worker; the panel only records the request.
* **Approval**: an admin approves the current version number; the approval stores that version's SHA-256. Any edit or
  section rewrite creates a new version and removes the approval. Saving, previewing or generating is never approval.
* **Sending**: only when the edition is approved and the version about to go out is the approved one (checked again
  at send time; otherwise it is held back with a reason). Groups: all confirmed subscribers, the test group, or by
  topic preference. Resumable, one delivery record per subscriber, `List-Unsubscribe` one-click headers. Test sends go
  to staff accounts only, after approval.

## 3. Sources and eligibility (`weekly/collect.ts`, `weekly/confidential.ts`)

| Module | What is collected | Classification |
|---|---|---|
| AIPolicy News | articles published in the period | public |
| Intelligence Hub | verified developments and newly verified records in the period; milestones due in the next 30 days | public |
| Research | research outputs (publications, working papers, datasets, events…) as staff classified them; studies open to the public; study results published in the period | as classified (default internal) / public |
| Registry | the published, aggregated Registry figures — never individual reports | public |

Classes: public, public with approval, internal, confidential, restricted, unknown. Only public records, and public
with approval records once an admin approved them for that edition, are eligible. Internal, confidential, restricted
and unknown records are never sent to a model; in the admin panel they appear only as "(internal record)". Manual
inclusion never overrides this. Before any call, a scan blocks records whose text contains e-mail addresses, phone
numbers, account or identity numbers, IP addresses, internal links, confidentiality markers or internal notes. Only
minimal fields reach the model (title, short summary, country, dates, type, status, public links). The finished
edition is scanned again.

### 3a. Every public database, and the public gate (M7.7, 23 Nov 2026)

* **New module `datasets`** (migration 187; cite prefix `D`): records newly published in the period in the Incident Map
  and the six record observatories (each by its own public rule; Law & Standards records stay in `hub`), approved
  Governance indicators, Algorithm Register entries grouped per register jurisdiction (never one item per entry), and
  correction notes published in the period about records still public (section "platform" when no AI scores them).
  Only datasets listed publicly. Classification public; the scan and minimisation apply as for every record.
* **The public gate** (`weekly/public-gate.ts`): after collection (before selection), at approval and again right before
  any send or test send, every candidate is checked against its own dataset's public rule (`stillPublic`). A record that
  stopped being public is excluded; if it was in the selection, **approval is refused** (`no_longer_public`) and an
  approved edition is **held back** (status blocked, with the reason) instead of being sent. Unknown reference kinds fail
  closed. The **Bias Registry** contributes only a live published aggregate (`registry:pulse:<id>`); any other Registry
  reference is refused. The last result is kept on the edition (`newsletter_editions.public_gate`).
* Labels proposed for the new sections are in `site/src/content/corrections.json` (`weekly`, DRAFT). On a copy of the
  preview database, an edition for 1–23 Nov 2026 collected 90 dataset items (60 Incident Map cases, 30 Register groups) next
  to 732 Hub items; the gate checked 818 eligible candidates and removed none.

## 4. Selection

One call to an economical model scores eligible records on global significance, policy and regulatory importance,
research significance, societal and economic implications, novelty, international relevance and evidence quality
(weights 20/20/15/15/10/10/10, editable; applied in code), with a section and a confidence. Records describing the
same development across modules (explicit links between a news article and the Hub development or record behind it,
or very close titles) form one cluster; only the best item of a cluster is used, with links to all. Section limits
follow the target length. The selection report lists included and excluded records with reasons, confidentiality
exclusions, duplicate clusters, missing information and sensitive items.

## 5. Writing and checks (`weekly/generate.ts`)

One call writes the edition (headline, introduction, editor's note, key developments, at a glance, up to four sections
of items with what / where / who / why it matters / next, what to watch next week, platform notes), each statement
citing the ids of the records it uses. A section can be rewritten alone with an instruction. Checks: every citation
exists and is eligible (block), every number appears in the approved material (block), legal status matches the Hub —
a proposal, draft or consultation is never called adopted or in force (block), personal or internal details (block),
uncited paragraphs, repetition across sections, length against 3–5 pages, one country dominating (review).

## 6. Design and outputs (`weekly/render.ts`)

Deep navy, white and soft neutrals with one restrained accent; Georgia for reading and Helvetica/Arial for structure
in e-mail (no web fonts required). Outputs: table-based e-mail HTML with inline styles (600 px), plain text, a
responsive web edition, and an A4 PDF printed from the web edition by Chromium, whose pages are counted from the file.
Every edition carries the AI-assisted disclosure (written with AI from approved records, checked, approved by an
editor; no original interviews) and a corrections route through the contact page.

## 7. Delivery infrastructure

SMTP via `SMTP_URL` (any provider). Admin → Newsletter → Deliverability looks up SPF, DMARC and (with
`MAIL_DKIM_SELECTOR`) DKIM for the sender's domain. Bounces and complaints: `POST /v1/newsletter/mail-events` with the
`X-Mail-Webhook-Secret` header (`MAIL_WEBHOOK_SECRET`); a complaint or permanent bounce deletes the address and adds
its hash to the suppression list. Subscribers manage topics through `/newsletter/preferences/?token=` (the token in
every e-mail).

## 8. Costs

Weekly calls are recorded per edition (`ai_runs.ref` = edition id). Limits: calls per edition (default 6), dollars per
edition (default $2) and per month (default $10), priced models only. A typical edition is two calls: selection and
writing (plus any section rewrites an editor requests).

## 9. Public archive

`/v1/newsletter/editions` (distributed editions only), `/v1/newsletter/editions/:n` (JSON), `.html`, `.pdf`. The site's
`/newsletter/` page lists them; an empty archive says so.

## 10. Tests

`api/test/newsletter-monthly.test.ts` (aipolicy Monthly, both engines): migration 245 (subscribers default to monthly,
the schedule, the dataset row, the period rule); a completed monthly update run produces exactly one draft with only
published items (an in-review case, an unverified record, a draft article and a Bias Registry report never appear; an
older case updated in the month is listed as updated) and the month's news with its approved summary, no AI call, the
template disclosure, the owner notice by e-mail with the run link and nothing to subscribers; a second tick does
nothing; scheduling and sending are refused without approval; "Draft again"; the public gate refuses approval and holds
back an approved send when a cited record is unpublished; after approval it goes to confirmed subscribers (also those
carried over with the weekly value); an aipolicy Weekly edition of the archive keeps its masthead and footer.
`api/test/weekly.test.ts` runs the AI path (AI switched on) unchanged.


`api/test/weekly.test.ts`: the scan and eligibility rules, cross-module clustering, the full flow (internal record
excluded and shown only by reference, approval-only record waiting, record with an e-mail address blocked, duplicate
news article merged with its Hub development, editor cannot approve, approval bound to version, edit removes approval,
stale approval refused, staff-only test send, send to confirmed subscribers only with unsubscribe headers, archive and
PDF), a misstated legal status blocking approval, preferences by token, and bounce suppression via the webhook.

## 11. Real run, 16 November 2026 (scratch database, real model)

Two real articles approved in the scratch database; an edition for 10–16 November: 2 eligible records, both selected;
selection $0.0011 and writing $0.0041 (`gpt-5-mini`); 745 words; every check passed; PDF measured at 3 pages; status
awaiting approval. A first attempt padded a second section with the same two developments (1,101 words, 7 pages):
repeating a development across sections now blocks approval, ids are stripped from prose, and the print layout is
compact for short editions.
