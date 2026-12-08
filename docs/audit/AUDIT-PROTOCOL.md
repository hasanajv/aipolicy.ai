# External sample audit — protocol

Status: **draft for the owner** (8 Dec 2026). Nothing here is published on the site, and nothing here may be described as
"peer-reviewed" or "externally audited" until an audit has actually been carried out and its results published
(CLAUDE.md rules 1 and 3). Until then the most that can be said is that the data is *built for* independent checking.

## 1. Purpose

An independent expert checks a random sample of published records against their cited public sources and scores each
one. The result is an error rate per dataset, a list of every error found, and the corrections made. All of it is
published, including the errors (CLAUDE.md rule 7, `docs/CORRECTIONS-POLICY-DRAFT.md`).

## 2. The sample

| Item | Value |
|---|---|
| Frame | every record published in the preview data snapshot of 8 Dec 2026, 10:32 UTC (bulk exports of the public API): `docs/audit/frame.csv`, 11,448 records in 10 datasets |
| Design | stratified by dataset; proportional allocation with a floor of 5 per dataset (largest-remainder method) |
| Size | 50 records |
| Seed | 20261208 (mulberry32; ids sorted per dataset; partial Fisher–Yates) |
| Script | `api/scripts/audit/draw-sample.mjs` (`--check` redraws from `frame.csv` and fails on any difference) |
| Files for the auditor | `sample.csv` (one row per record, scoring columns empty), `sample-records.json` (the full public record, its metadata and every quote/archived copy the research files hold for it) |

Sample composition:

| Dataset | Published records in frame | Sampled | Sampling weight (records per sampled record) |
|---|---:|---:|---:|
| accountability (Remedies & Accountability) | 28 | 5 | 5.6 |
| algorithm-register (Global Algorithm Register) | 9,985 | 5 | 1,997 |
| commitments-tracker (Frontier AI commitments) | 484 | 5 | 96.8 |
| enforcement (Enforcement & Litigation Tracker) | 117 | 5 | 23.4 |
| evaluations (Evaluation & Audit) | 27 | 5 | 5.4 |
| governance-implementation (confirmed observations) | 76 | 5 | 15.2 |
| impact-assessments | 192 | 5 | 38.4 |
| incident-map (AI Incident Map) | 190 | 5 | 38 |
| law-and-standards (AI Law & Standards) | 309 | 5 | 61.8 |
| standards-implementation | 40 | 5 | 8 |

Because there are 10 datasets, the floor of 5 uses the whole sample: the allocation is in practice equal, not
proportional. Consequences, stated in every publication of results:

- Results are reported **per dataset**. With 5 records per dataset, one error means "1 of 5", not "20%": the report gives
  counts and an exact 95% interval (Clopper–Pearson), never a bare percentage.
- An overall error rate, if given at all, is weighted by the column above (the Algorithm Register carries 87% of the
  weight); the unweighted "x of 50" is given beside it.
- Not in the frame: Where to turn routes, the AI Safety & Risk and other observatory records imported after the capture
  (11:00–11:30 UTC, 8 Dec), Bias Registry aggregates, News articles, and institution profiles. A later round should
  redraw from a fresh capture.

## 3. What the auditor checks, per record

Open the record at its public URL (column `public_url`; if the site is not yet public, the same record is in
`sample-records.json`). Then, for each field named in `fields_to_check` (values in `field_values`):

| # | Check | Question |
|---|---|---|
| C1 | **Source exists** | Does the cited source (`source_url`, `other_source_urls`) open? If not, does the archived copy (`archive_url`) open? Is the source what the record says it is (publisher, document type, date)? |
| C2 | **Source supports each field** | For every field in `fields_to_check`: does a cited source state it? A field the sources do not state must be shown as not stated, never filled by inference. Note each field that is unsupported or wrong in `fields_wrong`. |
| C3 | **Quote present and accurate** | Where a quote is recorded (`quote_recorded`, `first_quote`, quotes in `sample-records.json`): does it appear verbatim in the source (ellipses marked)? Does it support the field it is attached to? |
| C4 | **Scope and inclusion** | Does the record meet its dataset's inclusion rule (methodology page of the dataset; e.g. an Enforcement record is a formal legal action concerning an AI system — investigation, complaint or lawsuit, decision, appeal, settlement or closure — by a court, regulator, data protection authority, equality body or competition or consumer authority, `docs/ENFORCEMENT.md`)? Is it in the right dataset, and not a duplicate of another record? |
| C5 | **Dates and jurisdiction** | Are the dates right (event date vs. publication date; "as of" date)? Is the country/jurisdiction right (national vs. state/city; EU law recorded as EU, not as one member state)? |
| C6 | **Status and wording** | Is the procedural status current as of `status_as_of`? Is a pending case or an unproven allegation marked as unproven, with the subject's public position where one exists (CLAUDE.md rule 6)? Is the wording neutral (no evaluative words about named parties)? |
| C7 | **No private individuals** | Does the record name a private individual (anyone who is not a public official acting in office, a public figure in a public role, or a party who is itself an organisation)? Any such name is a major error regardless of the source. |
| C8 | **Labels** | Is the record's verification label honest (e.g. "Secondary sources only", "not yet reviewed by a person")? |

The auditor does not judge whether the law or the action is good or bad, and does not check fields outside
`fields_to_check` unless an error there is obvious (then it is noted, not scored).

## 4. Scoring

Each record gets one score in column `score`:

| Score | Meaning | Examples |
|---|---|---|
| **pass** | Every checked field is supported by a cited source; no check fails. | — |
| **minor fix** | The record is right in substance, but something needs fixing that would not mislead a reader about the facts. | a date off by days with no effect on the period; a supported field cited only to a secondary source where a primary one is easy to add; a dead link with a working archived copy; a missing "not stated"; a quote with small transcription differences |
| **major error** | A reader would be misled, or a content rule is broken. | a field contradicted by its source or supported by no source; wrong country or year; a record outside the dataset's scope; a pending case shown as decided or an allegation as fact; a private individual named; a quote not in the source; a source that does not exist |

Also fill `fields_wrong` (field names, separated by `;`), `auditor_note` (what is wrong and what the source says, with the
page or paragraph), and `minutes_spent`. A record with both minor and major problems is scored major.

## 5. Disagreements

1. aipolicy's data team reads every score and note within 10 working days and either accepts it or writes a short
   reasoned response citing the source.
2. Where the team does not accept a score, the auditor sees the response and may keep or change the score, in writing.
3. If they still disagree, a second independent reviewer (same qualifications, no prior role in this audit) reads the
   record, the source, and both positions, and decides. That decision is final for this round.
4. All three steps are kept, and the published report shows the auditor's original score, any change, and the reason.
   A score is never changed silently, and aipolicy never edits the auditor's notes.

## 6. Publishing the results

- Everything is published, errors included: the filled `sample.csv`, the per-dataset counts with intervals, the auditor's
  report as written, aipolicy's responses, and the outcome of any disagreement.
- Every record scored *minor fix* or *major error* gets a public, dated correction entry in its correction history
  (`docs/CORRECTIONS.md`), and every substantive change to a public claim gets a dated Changelog entry (CLAUDE.md rule 7).
  The entries link to the audit report; records that were corrected show the corrected version.
- If a major error suggests a systematic problem (for example, a rule that fills a field the same wrong way in many
  records), the report says so, and the fix is applied to every affected record, not only to the sampled one, with the
  number of records changed.
- Wording of the publication: "independently sample-audited by <institution>, <date>, <n> records; results and
  corrections: <link>". Never "peer-reviewed", never "verified" for records outside the sample.
- The owner approves the publication (CLAUDE.md: nothing is published without the owner's approval); the owner may not
  remove or soften results.

## 7. Practical notes from the dry run (`DRY-RUN.md`)

- Some official pages render only with JavaScript (e.g. the Dutch data protection authority's decision pages): the
  auditor needs a normal browser, not a text download.
- 17 of 50 sampled records have an archived copy recorded; for the rest the auditor uses the live source and, if it is
  gone, records "source not available" (C1). Before the audit starts, aipolicy should save archived copies of every
  cited source of the 50 records and add them to `sample.csv`.
- Some public exports list only the first source of a record (`sources_count` says how many there are). The second
  source is recovered from the research files into `other_source_urls` where possible; the auditor should ask if a
  record says it rests on more sources than are listed.
