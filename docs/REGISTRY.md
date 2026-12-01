# The aipolicy Registry (Arm 1): how it works

How bias reports are collected, stored, handled and published. Last updated 16 Nov 2026 (codebook 3.0.0).

## 1. The report form (website and app)

`/report-bias/` on the website and the AI Bias tab in the app use the same form, built entirely from the codebook
`site/src/content/survey/report-instrument.json` (copied to `api/instrument/` by `npm run sync-instrument`).

| Step | Questions | Required |
| --- | --- | --- |
| 1 What happened | sector, what happened as a result, country, when, how they dealt with the organisation | sector, outcome, country |
| 2 The automated system | how they know AI was involved, confidence, whether they were told, reasons given, human review, what the system did, organisation / system / link (optional free text) | how they know |
| 3 Why it seems unfair | grounds (shuffled per person, order recorded), whether they share the characteristic, comparator | grounds |
| 4 The impact | severity 1–5, kind of harm, still affecting them, how many affected, challenged or appealed, reported elsewhere, outcome wanted | severity |
| 5 In your own words | story (guided by three prompts, at least 40 characters), evidence held, anything else | story |
| 6 About you and consent | role, age band, gender (all optional), help wanted, consents | consent to store |
| 7 Check and send | every answer with Edit links | — |

- **Every answer is stored as a stable code** (`bias_basis = age`), never as the label, so wording can change without breaking the data.
- **No contact details are collected.** No name, e-mail or phone. The only channel back to the reporter is the anonymous message box they open with their reference ID at `/report-bias/status/`.
- **Consent.** Storing the report requires explicit consent (GDPR Art. 9(2)(a): the grounds of bias are special-category data). Publication in aggregate statistics, sharing coded answers with university researchers and quoting are separate, optional consents. Quoting is not available to under-18s.
- **Identifiers in the text.** The form warns, as the person types, when the story seems to contain an e-mail address, phone number or account number. The server flags such reports for the analyst.
- **Drafts** are saved in the browser only (never on the server) until the person sends the report.
- **After sending**, the person gets the reference ID (claim code) once. They can copy it, save it as a text file, and open `/report-bias/status/` to see progress, read and answer messages, or go to deletion (`/registry/delete/`).

## 2. Storage and confidentiality (backend)

- **Encrypted by the application** (AES-256-GCM, key outside the database): story, additional notes, organisation, system, link, every message, and the analyst's case summary. Someone holding only the database sees coded answers.
- **Not stored:** IP addresses, names, e-mail addresses, exact times (the date only), the claim code itself (only an Argon2id hash of its secret part).
- **Organisation matching without decrypting.** `org_key` is a keyed hash of the normalised organisation name ("Example Bank AG" = "example bank"). Reports about the same organisation are grouped. The same is done for identical stories (`story_fingerprint`).
- **Retention.** After `REPORT_RETENTION_MONTHS` (24) the story, notes, organisation, system, link, organisation key, case summary and messages are destroyed; the coded answers remain for statistics. Reporters can delete everything earlier with their reference ID.
- **Access.** Only the roles *admin* and *analyst* can open the Registry in the admin panel. Opening a case file is written to the activity log.

### Automatic triage

When a report arrives, the server computes a priority from 0 to 10 and warning flags from the coded answers (`api/src/registry/triage.ts`). Priority orders the queue; it never decides a case.

| Adds to priority | Flag |
| --- | --- |
| severity 1–5 → 0–4 | — |
| health or safety harm (+2) | Health or safety harm |
| legal trouble, or reported/detained by authorities (+1) | Legal trouble |
| still affecting them (+1) | Still affecting the person |
| hundreds or more affected (+1) | Hundreds or more affected |
| any evidence (+1) | Has evidence |
| told a system decided (+1) | Told a system decided |
| knows someone treated differently (+1) | Knows someone treated differently |
| under 18 (+1) | Reporter under 18 |
| — | Wants help · Insider or whistleblower · Could not find how to challenge · Not told, or reasons refused · Text may contain identifiers |

## 3. The admin panel: Bias Reports

| Tab | What it is for |
| --- | --- |
| **Case queue** | All reports, most urgent first. Views: Needs a first look · High priority (7+) · Waiting for our reply · Unassigned · Mine · Asked for help · All open · Closed · Everything. Filters on sector, grounds, country, flag, verification, severity; search by reference; Excel download. |
| **Overview** | Open cases, high priority, backlog by age, flags, verification, received per week; what reports are about (sector, grounds, harm, country, severity); whether people got their rights (told, reasons, could challenge, won). Every bar opens the filtered queue. |
| **Messages** | Reporters waiting for a reply, and recent conversations. |
| **Public summary** | Exactly what the website and app show (or will show), the protection rules, and how close the Registry is to the publication threshold. |

**The case file** (one screen per report): progress path and next step; warning flags; the reporter's own words and organisation;
every answer grouped by form step (special-category answers marked); consents; the conversation with the reporter (with four
reply templates); **analyst coding** (verification: not verified / plausible / corroborated / verified / not credible; the role of
AI; rules that may apply; tags; a de-identified case summary); **related reports** (same organisation or same wording); history
and team notes; *Mark as duplicate* (closes it as merged and links it to the report kept).

## 4. What the public sees

`GET /v1/registry/stats` (cached for an hour) is the only public view: totals and trends, never a single report.

- Counted (owner decision of 1 Dec 2026; migration 371, view `registry_public_reports`): only reports a reviewer has coded, whose author agreed to an aggregated summary, except declined and merged reports and reports coded *not credible*. A report a reviewer coded *not verified* ("Unverified") counts; a report nobody has coded yet does not, and neither does a duplicate row without a reviewer's coding.
- Nothing is published until `REGISTRY_PUBLIC_MIN` (default 50) reports qualify. Until then the Registry page keeps its labelled sample shapes and the app shows nothing.
- Any count below `REGISTRY_CELL_MIN` (default 10) is hidden; shares are shown only when enough people answered.
- Only coded answers are used. Free text is never read for public figures.
- Shown: total; reports by month (12 months); sector; grounds; what happened; kind of harm; region; severity; whether people were told, given reasons, had a human review, and won a challenge.

### The Registry pulse (every two weeks)

A dark card above the report form (step 1) and in the app's AI Bias tab with a few headline figures: the three most
reported sectors, the most cited reason, the sector rising fastest since the previous fortnight, and up to three facts
(not told beforehand that a machine was involved · no real reasons · no human review · no way to challenge · still affected).

- Worker job `pulse` takes a snapshot every other Monday at 06:00 UTC (`registry_pulse` table; every snapshot is kept).
  Admin → Bias Reports → Public summary shows the current pulse and the next one, with an *Update now* button.
- Same rules as the statistics: consent to an aggregated summary, the publication threshold, and no figure based on
  fewer than `REGISTRY_CELL_MIN` people. "Rising" needs enough reports in both fortnights.
- Until a live snapshot exists, the card shows a sample, marked *Sample* and "not live data" (content rule 5).
- Public endpoint: `GET /v1/registry/pulse`.

## 5. Research use

De-identified, coded exports (k-anonymity, month-only dates, no free text) are described in `api/docs/RESEARCH-DATA.md`.

## 6. Tests

`api/test/report-form.test.ts` (codebook, validation, encryption, research export) and `api/test/registry.test.ts`
(triage, organisation matching, coding, duplicates, public thresholds and suppression, access by role).
