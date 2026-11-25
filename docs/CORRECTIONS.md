# Corrections and organisation responses

Milestones M7.5 (corrections and organisation responses for every public dataset), M7.6 (correction history per AIPolicy
News article) and the correction items of M7.7 (Weekly) of `docs/architecture/migration-plan.md`. Brief §3 layer 4, §8
("Corrections: request, organisation response, new source, review, decision, dated public history and change log"),
§13, §15 ("correction route" on record pages); CLAUDE.md rule 7. Built 23 Nov 2026. Migrations `185_corrections.sql`,
`186_news_dataset_updates.sql` (article history part), `187_weekly_datasets.sql`; 188–189 unused.

## In plain words (for the owner)

- Anyone can now **ask for a correction** of a published record in any public database (and of a published AIPolicy News
  article), or, for an organisation named in a record, **send its response**. Name, e-mail and role are optional and only
  used to answer; they are never published and are deleted automatically (below).
- Every request appears in the **Review** list (queue "Correction requests and organisation responses") for the people of
  that database's area, and is **decided by a person with a written reason** (Accepted, Partly accepted, Not accepted,
  Waiting for information, Duplicate, Spam, Withdrawn). Every step is kept.
- A correction becomes public only when a person **writes and publishes a dated entry** in the record's **correction
  history**, usually pointing to the record version in which the record was corrected. A published entry is never edited
  or deleted — it can only be withdrawn, with a public note (enforced by the database).
- An organisation's response is published next to the record **only with the organisation's consent** (database rule) and
  after a person has reviewed it; if the text is shortened, a public note says so.
- **Listed since 24 Nov 2026** (owner approval pack A4.1): the form `/corrections/` (indexed, footer) and the history page
  `/corrections/record/` (noindex: its address carries the record id), linked from every record page of the listed
  databases and every News article (`site/src/components/CorrectionRoute.astro`). The corrections **policy**
  (`docs/CORRECTIONS-POLICY-DRAFT.md`) is approved; what it adds is in §10.

## 1. Where it lives

| Part | Files |
|---|---|
| Tables, rules | `api/migrations/185_corrections.sql` (`corr_requests`, `corr_decisions`, `corr_entries`, `corr_responses`, view `corr_public_history`, triggers `corr_published_is_final`, `corr_decisions_append_only`; `rev_tasks.kind` + `correction`, `organisation_response`; setting `corrections.intake`) |
| Which records | `api/src/modules/corrections/subjects.ts` (public rule per dataset from `modules/intelligence/datasets.ts` adapters; institutions, Governance indicators, News articles) |
| Logic | `api/src/modules/corrections/store.ts` (requests, decisions, entries, responses, public history, retention) |
| Public API | `api/src/routes/corrections.ts`, mounted at `/v1/corrections` (`app.ts`) |
| Admin API | `api/src/admin/corrections.ts`, mounted at `/admin/api/corrections`; route row `^/corrections` (dashboard) in `admin/permissions.ts`; `npm run roles:sync-demo` run |
| Review queue | `correction_request` in `api/src/modules/review/sync.ts` (per-row dataset and area) |
| Retention | `correctionsRetention` called by `api/src/jobs/retention.ts` (daily worker job "retention") |
| Admin screens | `admin/src/pages/core/Corrections.jsx` (`#/corrections`, `#/corrections/<CR-…>`; Review area tab), demo `admin/src/demo-corrections.js` (sample data) |
| Draft pages | `site/src/pages/corrections/index.astro` (form), `site/src/pages/corrections/record.astro` + `site/src/components/CorrectionsHistory.astro` (history section, also the draft section for article and record pages); wording `site/src/content/corrections.json`; sitemap exclusion `site/astro.config.mjs` |
| Tests | `api/test/corrections.test.ts` (11 tests) |

## 2. Which records

A request, an entry and a response concern a record that is **public now**, in a dataset listed publicly
(`ds_datasets.public`, not planned) or a published News article (`news` is a publication). The public rule is the one the
dataset's own public route uses (the intelligence adapters). Unknown, unpublished, withdrawn and unlisted give the same
404 — nothing is revealed about records that are not public.

| Dataset | Record type (`subject_type`) | Versions (`version_source`) |
|---|---|---|
| incident-map | `im_cases` | `rec_versions` |
| law-and-standards | `intel_records`, `intel_institutions` | `rec_versions` |
| algorithm-register | `algo_systems` | `rec_versions` |
| the five record observatories | their table (`enf_actions`, `ia_assessments`, …) | `rec_versions` |
| governance-implementation | `gov_indicators` (approved) | `gov_indicator_versions` |
| news | `news_stories` (published; the public id is the slug) | `news_story_versions` |

The Bias Registry publishes no records and takes no requests here (its own deletion route is unchanged).

## 3. Public API (`/v1/corrections`)

- `GET /meta` — kinds, datasets taking requests, limits, personal-data rules, `wording: "draft"`.
- `POST /requests` — `{kind: correction|organisation_response, dataset, record_id, part?, message (10–5000), source_url?,
  organisation? (required for a response), name?, email?, role?, consent_publish?, captchaToken?}`; 201
  `{status: "received", reference: "CR-…"}`. **Anti-spam (the existing measures):** the shared rate limit (`guard`, bucket
  `corrections`, 5 per hour per hashed address — rows purged after 24 h as before), the captcha check of the contact form
  (Cloudflare Turnstile when `CAPTCHA_PROVIDER=turnstile` and `TURNSTILE_SECRET` are set, otherwise none — the form works without it; the visitor's
  address is never sent to Cloudflare), a hidden honeypot field (answered 201, nothing stored), at most 5 links per message,
  strict schema, and the same message about the same record within 24 h is stored once (keyed hash). The inbox is told a
  request is waiting — its reference, dataset and record only, never the text or the sender. Switch `corrections.intake`
  off (admin screen) → 503, nothing stored. In OpenAPI `NOT_DESCRIBED` (a site form).
- `GET /records/{dataset}/{id}` — the record's public history: published entries (withdrawn ones with their note) and the
  Incident Map's existing public corrections (`im_corrections`, unchanged), plus published organisation responses. 404 when
  the record is not public. Never a requester, a request id or a staff name: entries carry date, kind,
  text, parts changed and the record version number only.
- `GET /recent?since&until&dataset&limit` — published entries across datasets, records still public only.

## 4. Review and decisions (admin)

- Requests are mirrored into `rev_tasks` (queue `correction_request`, kind `correction` or `organisation_response`,
  class C, high risk for responses and Incident Map requests; no contact details copied) and open `#/corrections/<id>`.
- Rights: route row dashboard; inside, each request, entry and response is limited to the datasets of the person's areas
  (`hub` Law & Standards and Register, `incidents` Incident Map, `news` News, `observatories` observatories and Governance):
  `<area>:view` to read, `<area>:edit` to decide and write. Contact details only with `<area>:edit`. Advisors and
  researchers see none. Closing or opening the public form: administrators.
- Every decision needs a reason (DB rule `corr_decided_with_reason`) and is appended to `corr_decisions` (append-only);
  every write is in the activity log. Allowed decisions per kind are fixed (`DECISIONS` in `store.ts`; a response is
  "published" only by publishing it).
- Requests received another way (e-mail, letter) are recorded by a person (`origin = staff`, `recorded_by`).

## 5. Personal data and retention

Collected: the record, the message, an optional source and, only if given, name, e-mail and role. Not collected: address
(only its keyed hash in the shared rate-limit table, 24 h, as for every form), browser details. Retention (daily job):
contact details erased **90 days after a decision**, or **36 months after receipt** if never decided (the contact-form
period); spam requests emptied (text, source, contact) **30 days** after the decision. The decision log and the published
history are kept (they name no requester). The privacy page states it (section 2, "Corrections and responses", approved 24 Nov 2026; `corrections.json` →
`privacyProposal`).

## 6. Public history and record versions

`corr_entries` — kind (correction, clarification, update), date shown, public summary (no e-mail addresses accepted),
public labels of the parts changed, the record version (checked to exist in the record's version table), the request
(internal link). States: draft → published (by a person, name and time) → withdrawn (with a public note). The trigger
`corr_published_is_final` refuses any edit or deletion of a published or withdrawn entry or response. Only while the
record is public is anything shown. News: every correction or update note an editor adds to a published article
(`news/publish.ts editStory`, unchanged behaviour on the article) is also written as a published entry linked to the
article version; earlier notes were copied by migration 186 (once). `news_stories.corrections` still feeds the article
page as before.

## 7. Organisation responses

`corr_responses` — organisation, the text as received (internal), the text to publish (a differing text needs a public
`edit_note`, DB rule), an optional public statement of the organisation, the date received, consent (copied from the
request). Published only with consent (`corr_response_published_with_consent`), by a person with a reason, while the
record is public; withdrawn only with a public note. The reviewer sees the organisations the record names (canonical
entity mentions) to check that the response comes from one of them.

## 8. Results (23 Nov 2026)

`test/corrections.test.ts` 11 tests on both engines. On a copy of the preview database (`scratchpad/p7c-pg`, from
`p5a-pg`; migrations 170–194 applied, of which 185–187 are this work): 11 datasets take requests (every listed database
plus News); 0 earlier article notes to copy (no published article carries one in the copy); review-sync reconciles with the
new queue (0 open). Totals of the full runs: `docs/architecture/implementation-status.md`.

## 9. Deferred / owner decisions

- ~~The corrections policy~~ — approved 24 Nov 2026 (§10). ~~Linking the pages, the privacy sentence, a Changelog
  entry~~ — done 24 Nov 2026 (record and article pages link the history page; the section itself is not embedded).
- E-mail answers to requesters (mail is logged, not sent, until the owner's sending service exists); an answer template.
- Corrections of Governance observations (today: the indicator; an observation is named in the message).
- A public "all corrections" page fed by `/v1/corrections/recent` (wording needed).

## 10. Policy approved on 24 Nov 2026 (migration 201)

The owner approved every *Proposed* choice of `docs/CORRECTIONS-POLICY-DRAFT.md` (approval pack A4.1). Added:

| Rule | Where |
|---|---|
| Answer due date: 10 working days (Monday–Friday) after receipt; 3 for an organisation's response about an Incident Map case or an enforcement record | `corr_requests.answer_due_on`, set by the trigger `corr_requests_answer_due` (functions `aip_add_working_days`, `corr_answer_days`); open requests back-filled. Shown in the admin list and detail and as the review task reason "Answer due by …"; such responses are priority 2 in the review list |
| High-impact corrections need a second person | `corr_entries.high_impact` (checkbox in the entry dialog; proposed for Incident Map and enforcement records); `publishEntry` and the constraint `corr_entry_high_impact_second_person` refuse publication by the person who wrote the entry |
| One appeal (second review) within 30 days, decided by another person | `POST /admin/api/corrections/:id/appeal {note}` ("Record an appeal" in the request screen); `corr_requests.appeal_requested_at`, `appeal_note`, `appeal_original_decider`, `appeal_decided_at`; the next decision (or publication of a response) by the first decider is refused (`second_person_required`) |
| An organisation's response is published only after its identity is checked | `corr_responses.identity_check` (internal note in the "Prepare" dialog); `publishResponse` refuses without it; constraint `corr_response_published_after_identity_check` (NOT VALID for rows published before 201) |
| Public wording | the API answers `wording: "approved"`; the policy's times and appeal are not stated on the website (no public text was submitted for them) |

Fixed on the way: preparing an already prepared response a second time (the update path of `draftResponse`) answered
500 (an unused query parameter); it now updates. Tests: `test/corrections.test.ts` (12 tests).

