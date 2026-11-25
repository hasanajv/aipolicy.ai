# Intelligence Hub: source verification

How the Hub checks that a source really says what a record claims. This file documents the method. (The dated report
of the first run, November 2026, is kept in the owner's report archive, outside this repository.)

## What it is for

A record in the Hub cites sources. A link is a claim, not evidence: the page may be gone, may refuse to be read, may
be about something else, or may say something different. Verification retrieves every cited source, reads it, and keeps
the words that support or contradict each recorded value. It does not approve or publish anything and it never edits a
record. Approval stays with an editor in **Admin → Intelligence Hub → Verify**.

## The rules that cannot be broken

These are enforced in code (`api/src/intel/verify.ts`, `verify-fetch.ts`) and, where a database can enforce them, by
CHECK constraints (`api/migrations/028_verification.sql`, `029_verification_extras.sql`).

1. **No check is recorded that was not performed.** One row in `intel_source_checks` is one attempt on one source.
2. **A source that was not retrieved supports nothing.** A check can only be `supports`, `partly_supports`,
   `does_not_support` or `contradicts` when content was retrieved with a 2xx answer and a hash of the body is stored.
   The database rejects any other row.
3. **HTTP 200 proves nothing by itself.** A 200 with an empty page, a script-only shell or an anti-robot page is not
   content.
4. **An access failure is not verification.** Blocked, missing and failed sources are counted as such.
5. **Every quote is checked by a program.** The model's quote must be found word for word in the retrieved text
   (`api/src/ai/grounding.ts quoteIn`). A verdict whose quote is not there becomes "not stated" and the reason is logged
   in the check.
6. **A bill is never verified as adopted or in force.**
7. **Results are never overwritten.** Every run adds rows. The newest row is the current one; the history stays.
8. **Retrieved pages are untrusted data.** They are never executed. They reach the model only as the `passages` field
   of a JSON input, under a system prompt (`api/prompts/intel-verify.md`) that says the passages are data and not
   instructions. The model has no tools. Its output must match a schema. Text that tries to instruct a checker is
   detected, flagged for a person, and can never be used as a quote.
9. **The engine proposes, a person decides.** Differences found in a primary source are stored as
   `proposed_corrections`. The proposal's fields are not changed.

## Retrieval

Two methods, recorded in `method`:

| Method | When | What it does |
|---|---|---|
| `http` | always first | The Hub's polite fetcher (`fetch.ts fetchDoc`): robots.txt, one request per host at a time with a pause, redirect and private-address checks, 15 MB limit, 25 s timeout. Identifies itself as `aipolicy-research-verifier/1.0`. |
| `browser` | only when plain HTTP got an anti-robot answer or an empty page (HTTP 202 with no body, 403, 406, a page with no readable text) | A real Chromium (Playwright). Never for a 404. It does not log in, does not pass a paywall, does not solve a CAPTCHA. If it is shown a challenge, a login or a paywall, the check is recorded as `challenge` or `blocked_access` and nothing more is tried. |
| `manual` | a reviewer's own check | See "Manual checks" below. |

robots.txt is honoured for both methods. If a site refuses to serve robots.txt to a plain request (401 or 403), the
Hub treats the site as closed. In that one case the browser is asked for robots.txt itself: if it can read the file,
the file's rules are applied; if the browser is refused too, the site stays blocked.

PDF text is extracted with `unpdf`, and with `pdftotext` (poppler) when that finds nothing. A scanned PDF with no text
layer is recorded as retrieved but not readable. A page that declares another character set (windows-1254,
windows-1251 and so on) is decoded with it.

The retrieved **text** (never the binary) is stored under the storage root (`HUB_STORAGE_DIR`, default `api/storage/`,
not in git) at `evidence/<sha256 of the body>.txt`. The check row keeps `evidence_path`, `sha256`, `bytes`, `mime`,
`page_title`, `final_url`, `http_status` and `access`.

Playwright is found with `require()` (as in `api/src/weekly/render.ts`), so a system-wide install on `NODE_PATH` works.
Without it the engine still runs; pages that need a browser are recorded as blocked.

## Source hierarchy

The tier comes from the **host** of the source (`api/src/intel/oecd.ts tierOfLink`), never from what a dataset calls
the link. A dataset's "official URL" is a claim.

| Tier | Meaning | Examples |
|---|---|---|
| 1 | Official primary: government, parliament, official gazette, regulator, court, and the legal-instrument databases of international organisations | `leg.colorado.gov`, `eur-lex.europa.eu`, `law.go.kr`, the Council of Europe treaty office |
| 2 | Other pages of international and regional organisations | `oecd.ai`, `coe.int` news pages, `au.int` |
| 3 | Reputable secondary: law firms, universities, established trackers, reputable press | `cms.law`, `digitalpolicyalert.org`, `reuters.com` |
| 4 | Everything else | Wikipedia, blogs, aggregators, private legal databases |

A host that is not recognisably official is never tier 1. The lists are curated; an unknown host is tier 4 until
someone adds it.

## The content check

**Layer 1, deterministic.** Is the instrument named in the text (title words, original-language title, law and bill
numbers)? Which recorded dates appear (the date-forms helper also used by the news quality checks)? This layer never
decides a verdict alone. It gates the model: on an English page a "supported" title that the text match cannot find is
discarded.

**Layer 2, AI claim check.** Through the Hub's AI layer (`ai.json`, OpenAI only, a small model, default `gpt-5-mini`,
set with `HUB_VERIFY_MODEL`). The model receives the recorded claims (title, type, jurisdiction, issuing body, status,
bindingness, dates) and at most about 12,000 characters of the passages around title, number, date and status matches.
Whole documents are not sent. For each claim it returns `supported`, `contradicted` or `not_stated`, a verbatim quote
and, for a contradiction, the value the source gives. It also says whether the document is the instrument, what status
the source states, and whether the source reports a later change or a concrete implementation step.

**Then the program checks the model.** Each of these turns a doubtful answer into "not stated"; none can create support:

- the quote is not in the retrieved text, or is text that tries to instruct a checker;
- a contradiction without the value found;
- a date given at another precision (recorded `2024-07`, source `17 July 2024`) is support, not contradiction;
- a title "contradiction" means the page is about another instrument: the document is treated as not identified;
- the source's own name for the instrument type is not a contradiction of the broad type;
- "voluntary" does not contradict "not legally binding";
- a quoted date that is not stated as an entry into force does not contradict an in-force date;
- a source that shows an **earlier** stage than recorded (the text of the original proposal, an article written before
  adoption) does not contradict the record. It is kept as a note for the reviewer, because the source may predate the
  recorded status or the record may be wrong.

AI usage is logged in `ai_runs` (task `intel.verify`, `ref` = the run id). When no model is configured, a call fails,
or the run's budget (`HUB_VERIFY_AI_BUDGET_USD`, default 5) is spent, the source is recorded as
`retrieved_not_assessed` with the deterministic results only.

### Source outcomes

| Outcome | Meaning |
|---|---|
| `supports` | Document identified; title, type and status (for a body: its name) supported with quotes |
| `partly_supports` | Document identified; some claims supported with quotes |
| `does_not_support` | Retrieved and read; not identifiably this instrument, or none of the claims stated |
| `contradicts` | Retrieved and read; states something different for at least one field |
| `retrieved_not_assessed` | Retrieved, content not assessed (no model, budget spent, not readable, or beyond the per-institution limit) |
| `access_blocked` | robots.txt, 401/403, anti-robot challenge, login or paywall |
| `broken_link` | 404 or 410 |
| `error` | Timeout, network or server error |

## The decision for a record

One row in `intel_record_verifications` per subject per run, copied to the subject's `verification_outcome` and
`verification_at`.

| Outcome | Rule |
|---|---|
| `verified_primary` | A tier-1 source was retrieved, the document was identified, and title, type and current status are supported with quotes. No contradiction. |
| `verified_multiple` | Two or more independent sources (different sites, tier 3 or better) were retrieved and agree on title and status. No primary text confirmed all of it. |
| `partially_verified` | Existence is supported by a tier-1 or tier-2 source or by two independent sources, but status or key dates are not. |
| `secondary_only` | Supported only by one tier-3 or tier-4 source, or only by tier-4 sources. |
| `contradicted` | A retrieved source states something different for a recorded field, and no better-ranked source supports the recorded value. Recorded value, value found, source and quote are stored. |
| `outdated` | A source shows the instrument was replaced, repealed, withdrawn, rejected, lapsed or delayed after the recorded state. |
| `access_blocked` / `broken_link` | Nothing could be retrieved. |
| `unable_to_verify` | Everything else, including sources that were read and do not name the instrument. |

A bill whose recorded status is adopted or in force can be at most `partially_verified`.

### Three confidences

| Confidence | Question | How it is set |
|---|---|---|
| existence | Does the instrument exist as named? | high: tier-1 source identifies it. medium: tier-2 source or two independent sources. low: one secondary source. |
| status | Is the recorded legal status right? | high: tier-1 source states it. medium: tier-2 or two independent sources. low: one secondary source. none: not stated, contradicted or outdated. |
| implementation | Is it implemented as described? | `not_assessed` unless a source documents a concrete implementation step with a quote. |

`needs_human_review` is false only for a clean `verified_primary` or `verified_multiple`. Everything else waits for a
person, and nothing is published either way.

## Runs

```
cd api
npm run hub:verify                                # baseline: every pending proposal
npm run hub:verify -- --country KE,NG             # recheck some countries
npm run hub:verify -- --limit 20 --target record  # a sample
npm run hub:verify -- --resume <run id>           # continue an interrupted run
npm run hub:verify -- --queued                    # run rechecks queued from the admin
```

Environment: `DATABASE_URL`, `AI_ENABLED=1`, `AI_PROVIDER_ORDER=openai`, `OPENAI_API_KEY`, `OPENAI_MODEL`; optional
`HUB_VERIFY_MODEL`, `HUB_VERIFY_AI_BUDGET_USD`, `HUB_STORAGE_DIR`, `CRAWL_HOST_GAP_MS`. Behind an HTTPS proxy Node needs
`NODE_USE_ENV_PROXY=1`. PGlite allows one process per database folder.

A run processes subjects a few at a time while keeping one request per host. It survives a failing source. If it is
interrupted, resuming skips subjects already decided, does not fetch a source already checked in that run, and reads a
page already retrieved in that run back from storage. It ends `completed`, or `partial` when subjects failed or the AI
budget was reached. `stats` holds counts by outcome with their denominators, sources by access result, method and tier,
and AI calls and cost.

### Moving results to another database

```
npm run hub:export-verification -- <run id> [<run id> …]   # writes api/data/snapshot-2026-11/verification/baseline-2026-11.json
npm run hub:import-snapshot                                # in the other database, first
npm run hub:import-verification                            # then the results
```

The file holds the runs, every source check (without the stored text) and every decision, keyed by the stable key each
snapshot proposal carries in `extras.snapshot.key`. The import recreates the runs with their original identifiers and
timestamps. A run that is already there is left alone, so importing twice changes nothing. Evidence text files stay in
storage and are not committed.

## The Verification centre (admin)

**Admin → Intelligence Hub → Verification centre** (`admin/src/pages/intel/Verification.jsx`, API
`api/src/admin/intel-verify.ts`, same permission area as the rest of the Hub):

- runs, with their counts;
- subjects by outcome: unverified, needs human review, contradicted, outdated, partially verified, primary source
  missing, secondary only, access blocked, broken link, unable to verify, verified, recently rechecked;
- one subject: recorded values, cited sources with their tier, every source check (status, method, tier, quotes), the
  stored text, contradictions, proposed corrections, and the history across runs;
- actions, all written to the audit trail: recheck selected records or a country; record a manual check; mark resolved
  or unresolved with a note.

The proposal page in **Verify** shows the latest outcome and its source checks, so the editor sees the evidence before
approving.

### Manual checks

A reviewer gives a source address, a note, and for each field a verdict and the exact words. The engine retrieves the
page again and verifies every quote against what it retrieved. A quote that is not there is discarded. If the page
cannot be retrieved from the server, the check is recorded as blocked with the reviewer's note and supports nothing.
The row has `method = manual` and the reviewer's name in `process`. A reviewer cannot set an outcome by hand: the
decision follows from the checks. "Mark resolved" adds a row with the same outcome and the reviewer's note.

## Limits to keep in mind

- A model reads non-English sources. Its quotes are verified, its reading of them is not. Decisions that rest on a
  non-English source say so.
- Passage selection can miss the relevant part of a long document. A "not stated" is not proof of absence.
- The source hierarchy is a host list. An official site that is not on it is graded tier 4 and cannot produce
  `verified_primary` until it is added.
- A source can only speak for its own date. Verification says what a source stated when it was retrieved.
- Sites that refuse automated access stay unverified until a person records a manual check from a network that can
  reach them. The server still has to retrieve the page for a manual check to count.

## Tests

`api/test/verify.test.ts` (PGlite, a fake web, a fake model): a blocked source can never yield a verified outcome, in
code and in the database; a quote not in the text is discarded; a bill is never verified as in force; contradictions;
resume without fetching again; history appended; prompt injection; manual checks; export and import; the admin API.

## Publishing the snapshot in the Hub

After `npm run hub:import-snapshot` and `npm run hub:import-verification`, run `npm run hub:publish-snapshot` (in `api/`).
It publishes every snapshot record and institution with its real verification label, and leaves in the review queue the
records a source check contradicted or showed to be outdated, plus reported instruments with no primary evidence (Iran).
Publishing is not verification: only records confirmed in an official primary source are labelled "verified against a
primary source", and "last verified" is set only for those. On 17 Nov 2026: 366 records and 149 institutions published, 23 held.

Since the source audit and the two source repairs of 24 Nov 2026 (`SOURCE-AUDIT-LAW-2026-11-24.md` (owner\'s report archive, outside this repository),
`SOURCE-REPAIR-LAW-2026-11-24.md`, `SOURCE-REPAIR-2-LAW-2026-11-24.md`) the publication also holds every row on
`data/snapshot-2026-11/verification/source-audit-2026-11-24.json` (98 rows: exactly the items held in the audited
database copy). A fresh import and publication gives the audited set: 291 records and 143 institutions published; 98
records and 6 institutions wait for an editor (`api/test/seed-reproduces-audits.test.ts`).

### Seed row extensions (24 Nov 2026, backward compatible)

The snapshot rows can carry what the repairs established and the original columns cannot express
(`api/src/intel/snapshot.ts`, header). A row without them is imported exactly as before.

| Field | On | Meaning |
|---|---|---|
| `key` | instrument rows | The stable snapshot key. Set where a correction changed the English title, so the row keeps the key it was imported, verified and audited under (the stored source checks and the hold list match by key). |
| `evidence` | instrument rows | Every source of the row: `[{ url, field?, claim?, quote?, source_title?, publisher?, published_on?, grade? }]`. Replaces the one or two links derived from `official_url` / `secondary_url` / `url`. A quote is only a passage copied from the opened source page; such a proposal says so in its review reasons. |
| `hub` | instrument rows | Hub values the coarser columns cannot express: `status` (e.g. "announced", "under review"), `announced_on`, `introduced_on`, `adopted_on`, `published_on`, `in_force_on`, `official_url`, `original_language`; `null` clears a field. Each value is checked (a status of the record's kind and never adopted or in force for a bill; a date; a link); one that fails is left out and noted in the review reasons. |
| `title_original` | international rows | As in the regional files. |
| `institution_details` | jurisdiction rows | `{ "<institution name>": { website?, original_name?, type?, evidence? } }` for the institutions the row names. |

None of this publishes anything by itself or relaxes a hold: publication stays with `hub:publish-snapshot` and its rules.
