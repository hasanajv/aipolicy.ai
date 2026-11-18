# Change detection and Law & Standards change monitoring

Milestones **M4.8** (change detection everywhere) and **M2.7** (Law & Standards change monitoring) of
`docs/architecture/migration-plan.md`. Brief §4 dataset 3 ("legal change monitoring … creating proposed updates, never
overwriting; version history and legal timelines"), §8 (detect → store new version → diff → affected records →
field-level suggestions → evidence → review → keep previous version → publish per approval rules), §19–21 ("a missing
page is not proof a record is invalid"). Migration `080_change_detection.sql`; code `api/src/modules/changes/*`,
`api/src/intel/change-monitor.ts`, `api/src/jobs/change-detect.ts`, `api/src/admin/changes.ts`; admin
*Sources & datasets → Change detection*, the *Legal timeline* panel on Law & Standards records and institutions, and a
*Detected change* section on proposals in Verify. Tests `api/test/change-detection.test.ts`.

## In plain words

When a document the platform relies on changes, the platform now says **what changed** (paragraph by paragraph),
**which records rest on it**, and **what a person should check**: a quotation that is no longer in the source, a date
that now reads differently, a value the source no longer states, a legal change the official text announces (an
amendment, a repeal, a new entry-into-force date, a consultation, guidance, an institution abolished). These are
**suggestions**, never edits. For Law & Standards, a suggestion that carries a concrete value becomes a **proposal** in
the existing Verify flow; everything else is a review task. The record changes only when a person approves the
proposal or makes the change in the record's own editor — that is when its new version is written.

When a source stops answering (404 or 410), the platform does **not** change the record: a missing page is not proof
that the record is wrong. It opens a "source unavailable" review task, and closes it again when the source answers.

No AI is used anywhere in this. Rules are fixed: text comparison, quotations, dates and numbers, and keyword patterns
per language for legal events.

## 1. Tables (migration 080)

| Table / column | What it holds |
|---|---|
| `doc_versions.paragraph_fp`, `paragraphs` | 12 hex characters per paragraph of the extracted text (sha256 of the normalised paragraph), concatenated. Kept for **every** version, also where the licence allows metadata only: a fingerprint is not a copy, and it lets the next version be compared |
| `chg_changes` | one row per detected change: `content_changed` (checksum changed), `unavailable` (404/410), `available_again`; from/to version, basis of the comparison (`stored_text`, `fingerprints`, `new_text_only`, `none`), the paragraph diff as hunks (`{a, b, del, add}` + excerpts **only where a copy may be kept**), counts, records affected, material or not, `change_key` (one row per change whichever path saw it first) |
| `chg_suggestions` | one per record × field × finding: kind (`quote_missing`, `value_changed`, `value_missing`, `legal_event`, `source_unavailable`, `source_changed`), the record's current value, the value read from the new text (or none: a person decides), **old passage and new passage**, the rule, priority and importance, state (`open`, `proposed`, `applied`, `dismissed`, `superseded`), the proposal, who decided, the record version it led to |
| `chg_legal_events` | M2.7: legal events detected by rule, from a changed watched document or a listed item (gazette, parliament), with the matched sentence, the date and instrument number stated, how the item was tied to the record, the proposal |
| `chg_watches` | M2.7: the official addresses watched per published record (official address, primary sources of its claims) and institution (website); next check, last outcome |
| `rev_tasks.kind` | widened with `source_change` and `source_unavailable` (the CHECK keeps every value already allowed) |

## 2. Where changes are seen

| Path | When | Text available |
|---|---|---|
| `storeDocument` hook (`onNewVersion`) | every new content version stored by a connector, the law monitor or a manual submission | the new text in memory (even when only metadata may be kept); the earlier text from its stored file, else its fingerprints |
| `scanChanges` (job `change-detect`) | versions written by other writers since the last scan: the verification engine's retrievals copied by `evidence-sync`, connector versions the hook missed | stored text files (`text/`, `evidence/`) |
| `scanChanges`, crawler path | the Hub crawler's own versions (`intel_document_versions` → `intel_documents`), e.g. after `hub-recheck` re-read an official page (AI off: the page is versioned, then processing stops) | both texts (kept by the crawler) |
| `runWatches` (job `law-monitor`) | each watched address, weekly, through the shared client (robots.txt, SSRF rules, per-host politeness) | as the hook |
| `collectSource` | a collected source answering 404/410 (only if the address is a known document) | — |

The first scan sets its starting point and reports nothing; `npm run changes:detect -- --backfill` compares every
earlier pair of versions once. Re-running changes nothing (`change_key`, `suggestion_key`, `event_key`).

## 3. Affected records and suggestions (fixed rules)

For every current claim (`ev_claims`, not superseded) on the changed document — Law & Standards records and
institutions, Incident Map cases, Register entries, observatory records (Enforcement …):

1. **Quotation** (the claim's quote or its located passage): found before, not found now → `quote_missing`, old passage =
   the paragraph that held it, new passage = the closest paragraph of the new text (share of words ≥ 0.35). If the
   field is a date and the closest paragraph states a date the old one did not → `value_changed` with that date.
2. **Claimed value** (title, name, date; dates matched in their written forms in en, fr, de, es, it, nl, pt):
   stated before, not now → `value_missing`, or `value_changed` when a different date stands in the same passage.
3. **Watched record, no finding** → `source_changed`, not material (recorded for the timeline, no task).
4. A change of bytes with no change of text (markup only) is recorded and goes no further.

**Priority**: base by dataset (Law & Standards records 3, institutions 4, Incident Map 3, observatories 3, Register 5),
−1 for important fields (status, legal dates, binding, title/name, the source itself), +2 for coded or analysis
fields, +1 for an unavailable source; 1 = most urgent. **Review**: queue `source_change` in the unified review list
(one task per change and record, class B, dataset and area of the record); Law & Standards suggestions that became
proposals are reviewed in the `hub_proposal` queue instead.

**Applying**: Law & Standards — approving the proposal in Verify (`applyProposal`, which writes the record version);
the suggestion follows (`applied` with the version number, `dismissed` when rejected). Other datasets — the person
makes the change in the record's own editor (versioned there), then marks the suggestion applied; this is refused
when the record has no version newer than the suggestion. Dismissing needs a note. Every decision is in the activity log.

## 4. A missing page is not proof

404/410 → one `unavailable` change per outage and a `source_unavailable` suggestion per record resting on the
document (claims and watches), review task kind `source_unavailable`. No status, no publication state, no field
changes. Time-outs, 5xx, robots refusals and failed look-ups are **not judged** (the watch records the outcome and
tries again). When the document answers again, the outage is closed (`available_again`) and its open suggestions are
superseded; the task resolves at the next review sync.

## 5. Law & Standards change monitoring (M2.7)

**Watches** (`syncWatches`): every published record's `official_url`, every published institution's `website`, and the
tier-1 official primary sources the claims of both rest on. Re-read weekly by `law-monitor` (every 6 hours, due
addresses only); each read is stored as a document version under the licence rule (copy only where permitted).

**Listings**: the official legislative sources in the registry (category gazette or parliament, Law & Standards, free
public, collectable) are read once a week each through their connector (`law_listing` queue job); the documents the
Hub crawler already holds from those sources are read by `change-detect`. Items are tied to a record by official
address, instrument number (2024/1689, No. 12-2023, BOE-…), or title similarity ≥ 72 % (`titleSimilarity` of the
Hub).

**Rules** (`modules/changes/rules.ts`, per language en, fr, de, es, it, nl, pt; dates and numbers in any language):
amendment, repeal, draft or bill, consultation, guidance, entry into force (only with a date that differs from the
recorded one), institutional change. They run on the paragraphs a watched document **added**, and on item titles and
summaries.

**Proposals** (`lawRouter`): amendment of a legal instrument in force → `status: amended`; repeal → `repealed`
(policies: `superseded`); entry into force → `in_force_on`; institution abolished/dissolved → `status: abolished`
(institution update proposals are now applied as updates, versioned); a draft, consultation or guidance on a record →
a development attached to the proposal. Review reasons include "Change of status" / "Change to legal dates or
bindingness" (high risk) and the rule. Two findings asking for the same value share one proposal. An item not tied to
any record that names AI and is a draft, consultation or guidance → a **create** proposal (confidence low, "New legal
instrument"; the title as listed, to be put into English by the reviewer); one already known by address → recorded
as a duplicate. Evidence attached to every proposal: the address, the passage, the rule, the change.

**Sources registered** (`modules/sources/code-sources.ts`): legislation.gov.uk Atom feeds for UK Public General Acts
and Statutory Instruments (OGL, no key, on); EUR-Lex RSS feeds (free, no key; addresses to be chosen and tested, off);
EUR-Lex web service (**needs free account — owner creates**, off); Congress.gov API (**needs a free api.data.gov key —
owner creates**, off). The Hub's existing gazette and parliament feeds (legislation.gov.uk new legislation, UK
Parliament bills, 16 parliaments, the EU Parliament press room) are read as well.

## 6. Legal timeline (admin)

`GET /admin/api/intel/timeline/:type/:id` (Hub area): the record's legal dates, its versions (`rec_versions`), its
proposals and their decisions, detected legal events, source changes and outages, milestones and developments, newest
first. Shown under the record (Records) and in the institution dialog (Countries).

## 7. Admin, roles, jobs

* *Sources & datasets → Change detection* (`/admin/api/changes`, area `sources`): summary, changes, one change with its
  diff and suggestions; each person sees the suggestions of their own datasets (Hub: Law & Standards and the
  Register; Incident Map; observatories), the rest is counted only. Decide (applied/dismissed) needs the dataset's
  area. *Run now* (scan + routing, no network) for administrators.
* Jobs: `change-detect` (daily 03:25 UTC), `law-monitor` (every 6 hours), queue type `law_listing`. CLI
  `npm run changes:detect [-- --backfill | --watches]`.
* Demo build: `admin/src/demo-changes.js` (sample data, "(demo)", example.org).

## 8. Not done yet

* ~~No public display of changes or timelines.~~ Done 18 Nov 2026 (owner decision, night, item 8): see section 9.
* The source licence decides whether paragraph excerpts are kept; for metadata-only sources the diff has positions and
  counts only, and old passages are the recorded quotations.
* Re-extraction of changed passages by AI (automation-architecture §7 step 4) is not used: AI is off. The rules do not
  interpret law; a person decides every proposal.
* Keys for the EUR-Lex web service and Congress.gov wait for the owner's free accounts and the secrets store (M6.7).
* Listings are matched to records by number, address and title only; entity aliases (M1.7) are not used yet.
* The first live run of the watches and listings needs public DNS (the sandbox has none; tested with local fixtures).

## 9. Public "Changes over time" (owner decision 18 Nov 2026, night, item 8)

`GET /v1/intel/records/:id/timeline` and `GET /v1/intel/institutions/:id/timeline` (`publicLegalTimeline` in
`api/src/intel/change-monitor.ts`, route in `api/src/routes/intel.ts`): built from the same data as the admin legal
timeline, reduced to what is published and applied:

* the record's versions written while it was published (`rec_versions.pub_state = 'published'`), with the changed
  public fields (bookkeeping and internal fields removed), and old and new values for the legal status and the legal
  dates (status as its public label);
* the approved update proposal behind each version (matched by field and time: decided at most ten minutes before the
  version), with its sources (the proposal's evidence addresses) and whether change monitoring found it;
* approved proposals with no matching published version, after first publication;
* "first published": the record's own `published_at` when earlier than version 1 (the 18 Nov 2026 backfill).

Never included: pending, rejected or needs-research proposals, suggestions (`chg_suggestions`), detected legal events,
source changes and outages, review notes and reasons, staff names. Unpublished or unknown records answer 404.
Site: the record page's "What changed over time" panel shows this list (the record's own version list stays as the
fallback while the timeline cannot be read), and the institution page has the same section
(`site/src/components/hub/ChangesOverTime.jsx`). Empty state: "No changes recorded since this record was first
published on {date}." Tests: `api/test/change-detection.test.ts` (record and institution).

