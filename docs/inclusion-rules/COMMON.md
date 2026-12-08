# Inclusion rules: shared part (all datasets)

Version 1, 8 Dec 2026. Status: **proposal for the judge panel** (owner decision 17). These rules decide whether a held or
candidate record is published. They do not change any record by themselves, and they do not change any public site wording:
the public sentences that would change are listed, before and after, in `PUBLIC-WORDING-PROPOSALS.md` for the owner.

Each dataset file (`<dataset>.md`) adds its own definition and tests. A judge reads this file first, then the dataset file,
and applies the tests **in the order given, stopping at the first test that ends the decision**.

Why these rules exist: on 8 Dec 2026 two independent judges decided the same held records and disagreed on 52 of 898
items decided by both (enforcement 12 of 76, law and standards 13 of 138, algorithm register 4 of 90, incidents 2 of 15,
evaluations and remedy 2 of 29, rules in practice 9 of 382, commitments and where to turn 10 of 168). Most disagreements
were not about the facts of the case. They came from gaps in the written rules. This shared part closes the gaps common
to all datasets; each dataset file closes its own:

| Gap | Disagreements it caused (about) | Closed by |
|---|---|---|
| A source was "identified" (citation, link, search result) but not opened; one judge counted it, the other did not | 15 | C2 what counts as opened |
| Duplicates, updates and the unit of a record (one judge looked up published records, the other did not; a later step filed as a new record; a merge labelled "publish") | 12 | C5, and each dataset's unit |
| One judge could open a blocked site and the other could not | 9 | C1 shared fetch log |
| Whether a judge may replace a source that does not support the record | 8 | C3 source repair |
| Whether a natural person as subject takes a record out of scope | 3 | C6 private individuals |
| Dataset definitions left open (AI act vs AI setting; "seen in public"; "adopted"; a route that cannot be used today; what a promise is; whether a document is about the system) | 17 | the dataset files |

(Some items had two causes, so the column adds up to more than 52.)

## Possible outcomes

| Outcome | Meaning |
|---|---|
| `publish` | All tests pass. The record is published as it is. |
| `publish_with_fixes` | All tests pass once the fixes listed by the judge are applied (wording, dates, a replaced source, removed names). Counts as publish. |
| `reject` + reason code | A test failed. The record stays unpublished with the reason code and a one-line explanation. It is never deleted. |

There is no third "held for a person" outcome (owner decision 17: "held" is no longer a waiting state). What used to be
"held" is a **reject with a re-admission reason code**: the record is unpublished now and the next research round re-opens it
when the condition in the code is met. Codes marked *re-admit* below are of that kind; the others are final unless new
facts appear.

## C1. Shared fetch log: the evidence is shared, the decision is independent

Before judging a group, every source fetch made for it (by the collector, the checker or either judge) is written to one
fetch log per group: URL, date and time, HTTP status, route (direct, page-reading tool, archive copy, official mirror),
and the path of the stored copy. A judge **reads the fetch log first** and adds to it as they go.

- A source counts as opened when **any** entry in the log for it has a stored readable copy (full text, not a challenge
  page or a shell) made on or after the first day of the current research month.
- A verbatim quote stored by the collector from that address, with its collection date, counts as an entry with a stored
  copy for the quoted words (it shows the page was opened and what it said); it does not support other facts.
- A judge who cannot reach a site uses the stored copy. A decision is never made on access luck.
- Judges still decide separately. They do not read each other's decisions or reasons before writing their own.

This rule alone would have removed about 9 of the 52 disagreements.

## C2. What counts as "opened and read"

| Counts | Does not count |
|---|---|
| The full page or document, read where the fact sits | A search-engine result, snippet or index listing ("confirmed by search") |
| The same document read through a page-reading tool | A title, catalogue line or citation without the text |
| An archive copy (web.archive.org) of the exact address (owner decision 10) | A page that only links to the document |
| An official mirror of the document (court-run, legislature-run or government-run publication; a free legal information institute that publishes the official text, such as AustLII, SAFLII, Kenya Law, CanLII, BAILII) | A press, law-firm, NGO or party's page that says what the document contains |
| A complete copy of the document itself (with the issuer's header, number and date) hosted elsewhere, for example a judgment PDF on the applicant's site; the record names the host | An excerpt or summary of the document |

Proxy sources under owner decision 11 (official mirror; Official Journal or gazette; official press release; court docket
mirror; a reliable secondary source that quotes the document) may support the **facts** they quote, with the standing note
"Official source could not be opened automatically; checked via <proxy>". Whether a proxy also meets a dataset's
**official source** requirement is set in each dataset file. Where it is not said, the first four proxies meet it and the
fifth (a secondary source quoting the document) does not.

## C3. Source repair

Owner decision 17 says a record is published "fixed first where needed". So a judge **must** try to repair a record whose
listed source does not support it, before rejecting it for that reason:

1. Search in this order: the issuer's own site; an official mirror or the gazette; the issuer's press release; a court
   docket mirror; then (only where the dataset allows secondary sources) a reliable secondary source.
2. A replacement source counts only if it was opened and read (C2) and written to the fetch log with its URL and status.
3. If a replacement supports every fact in the record, the outcome is `publish_with_fixes`, with the unsupported source
   removed and the replacement added. If it supports some facts, the unsupported facts are removed or the record is
   rejected under the dataset's "core facts" test.
4. If no replacement is found after the search, the outcome is `reject` with `SOURCE_DOES_NOT_SUPPORT` (re-admit).

The repair search is bounded: about 10 minutes per record. A judge writes which steps were tried.

## C4. Identity: is the source about this record?

The source must name the same subject as the record: the same instrument (title or number), case (case number or
parties), system (system or use-case name) or organisation, **and the same jurisdiction**. The jurisdiction is the
country or body that issued the document or took the action, as the document itself says it, never the country of the
website that hosts it. A source about a similar thing in another jurisdiction, or about an earlier or different
instrument, does not support the record: `WRONG_SUBJECT` (final).

## C5. Duplicates and updates (always the first test)

Before any other test, the judge looks the record up among the **published** records of the same dataset by its
identifiers (each dataset file lists them: standard number, Official Journal or Federal Register document number, bill
or act number, case number, system and organisation). The lookup and its result are written in the decision.

- Same unit as a published record: `reject` with `DUPLICATE` (final). New facts the duplicate holds are listed as fixes
  for the published record.
- A later step of something already published (an appeal ruling, an opinion on an instrument, an assessment, a status
  change), where the dataset's unit makes it part of the published record: `reject` with `MERGE_AS_UPDATE` (final for this
  record; the step is added to the published record as an update or event).
- A record covering two units (for example two standards in one record) where both are already published: `DUPLICATE`.
  Where one is not, the record is split and the unpublished unit judged on its own.

## C6. Private individuals

A natural person as respondent, subject, claimant or user is **never** a reason to reject (owner decision 17). Their name
is removed from every field, including the title and the case name, and the record is judged on the rest. Public
officials acting in their office and organisations are named. A record is rejected for privacy only where it cannot be
told without identifying a private person (for example a case about one named person's health): `PRIVATE_PERSON_ONLY`.

## C7. Allegations, pending matters and later reversals

- A pending matter may be published when the dataset allows it; it is marked as alleged or unproven, with the subject's
  position or "no public statement found in the sources consulted".
- A ruling that was later vacated, reversed or annulled is never shown as a finding. Each dataset says whether the record
  is kept with its current status or rejected.
- A record whose status is not supported by an opened source is rejected with `STATUS_UNSUPPORTED` (re-admit) unless the
  status can be fixed from an opened source.

## Shared reason codes

| Code | Test | Re-admit? |
|---|---|---|
| `DUPLICATE` | C5 | no |
| `MERGE_AS_UPDATE` | C5 | no (the step goes to the published record) |
| `WRONG_SUBJECT` | C4 | no |
| `SOURCE_NOT_OPENED` | C2: the only sources for a core fact could not be opened by anyone, and no proxy allowed by the dataset was opened | yes, when a copy is opened |
| `SOURCE_DOES_NOT_SUPPORT` | C3: listed and replacement sources do not support the record | yes, when a supporting source is found |
| `NO_OFFICIAL_SOURCE` | the dataset requires an official source and none was opened | yes, when the official document is opened |
| `STATUS_UNSUPPORTED` | C7 | yes |
| `OUT_OF_SCOPE` | the dataset's scope test | no |
| `PRIVATE_PERSON_ONLY` | C6 | no |

Each dataset file adds its own codes.

## How agreement is measured

Two judges agree on an item when both publish (with or without fixes) or both reject. Reason codes and fixes are compared
separately and reported, but do not count against agreement. The target is more than 95% agreement on every group.
