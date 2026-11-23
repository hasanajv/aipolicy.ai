# Deduplication engine (M4.9)

Milestone M4.9 of `docs/architecture/migration-plan.md`; brief §4 (dataset 4: "cross-source dedup … no automatic merging
of uncertain duplicates; source-level entries plus canonical system records"), §5 (shared entities), §8 ("dedup by
identifiers, URLs, normalised titles, names/aliases, organisations, dates …; never auto-merge uncertain; duplicate-review
queue"), §27 ("unresolved duplicates" per dataset). Migration `095_dedup.sql`; code `api/src/modules/dedup/*`
(`normalise.ts`, `sources.ts`, `engine.ts`, `decide.ts`), `api/src/admin/dedup.ts`, job `api/src/jobs/dedup.ts`; admin page
*Sources & datasets → Duplicates (all datasets)* (`admin/src/pages/core/Duplicates.jsx`). Tests `api/test/dedup.test.ts`.

## In plain words (for the owner)

Every night the platform looks, in each dataset, for records that may describe the same thing twice: the same law
entered twice, one incident reported by two collectors, one algorithm listed by two registers, two observatory records
read from the same decision, one organisation known under two names. It does this with fixed rules that anyone can
read below — **no AI** (AI stays off). For each pair it finds it stores a score from 0 to 1 and the list of reasons,
each with how much it added or took away ("same official identifier +0.60", "dates more than three years apart −0.15").

**Nothing is merged by the computer, whatever the score.** Each pair becomes a task in the review list. A person opens
it, sees the two records side by side with every difference marked, and decides:

* **Same record.** The person chooses which record is kept and, for each field that differs, which value it ends up
  with. The dataset's own functions do the change, so the record's history and versions are written as for any other
  edit. The other record is not deleted: it is archived and its id keeps working as a redirect to the record kept. A
  published record is never merged into one that is not published.
* **Different records.** Remembered: that pair is never proposed again.
* **Related records.** Both stay; a link between them is recorded.
* **Later.**

The Algorithm Register is a special case, on purpose: each entry is what one official register publishes, so the
platform does not change or hide any of them. "Same record" there records that the two entries describe **one system**
(the start of the canonical system records the brief asks for).

Canonical entities (authorities, organisations, companies, departments) use the same engine and the same review flow;
their merge is the reversible entity merge built in M1.7.

The number of records still waiting in an open pair is the "unresolved duplicates" figure of the coverage matrix and
the population report, per dataset and jurisdiction.

## 1. The rules (rules version 1)

### 1.1 Normalisation (`normalise.ts`, pure functions)

| Function | What it does |
|---|---|
| `foldText` | lower case; accents removed (Unicode NFKD); ß → ss, æ → ae, œ → oe, ø → o, ł → l, đ/ð → d, þ → th …; Cyrillic and Greek transliterated to Latin letters (ου → ou); every other character a space |
| `titleKey` | `foldText` without the short function words of 13 languages (en fr de es it nl pt sv da no fi pl cs): "Loi relative à l'intelligence artificielle" and "Loi sur l'intelligence artificielle" have the same key |
| `nameKey` | organisation names: brackets removed, legal forms of many legal systems removed (Ltd, Inc, GmbH, AG, S.A., SAS, S.p.A., S.L., B.V., N.V., AB, Oy, Sp. z o.o., s.r.o., Kft, d.o.o., OOO, K.K., Sdn Bhd …; spaced forms like "S. p. A." joined first), function words removed, words sorted (word order does not separate "Ministry of Justice" and "Justice, Ministry of") |
| `acronymOf` | initials of the significant words ("State Board of Elections" → sbe), at least three |
| `urlKey` | scheme dropped, host lower case without "www.", no trailing slash, tracking parameters (utm_*, fbclid, gclid …) removed, parameters sorted; the fragment kept only when it names a record (`#record=…`, the Register's convention) |
| `identifierKey` | an official identifier compared without spaces, punctuation or case ("JORF 2024-123" = "JORF 2024 123") |
| `identifiersInUrl` | CELEX numbers and ELI paths read from an official address |
| `trigramSim`, `tokenJaccard` | similarity of two normalised texts (the pg_trgm definition, computed in the program so both database engines give the same result) |
| `dateDistanceDays` | distance between two partial dates (YYYY, YYYY-MM, YYYY-MM-DD) |

### 1.2 What is read per dataset (`sources.ts`)

| Dataset | Records | Titles | Identifiers | Addresses | Organisations (canonical entities) |
|---|---|---|---|---|---|
| Law & Standards | `intel_records` not deleted, not merged, not rejected | title, original title | gazette reference; CELEX and ELI in the official address | official address | issuing institution |
| Incident Map | `im_cases` not rejected, not merged | title, case name | — | every source address | the deployer as written; the entities the case mentions (M1.7 mentions, merges followed) |
| Algorithm Register | `algo_systems` listed (not hidden, not withdrawn) | original name, English name | — | entry address (with its `#record=`) | the public body as written; its entity |
| Observatories (Enforcement, Procurement, any later one) | `obs_records` not rejected or archived | title | case reference, procurement id, notice id, contract id (when the observatory's table has them) | every source address | authority, respondent, procuring organisation, supplier, AI system entities |
| Canonical entities | `ent_entities` AUTH, INST, DEPT, ORG, CO not merged or rejected | every name, alias, translation, spelling, historical name | — (identifiers are unique per entity already) | websites (institution attribute, developer addresses of mentions) | — |

Laws and standards are compared as Law & Standards records (each is its own entity since M1.7).

### 1.3 Blocking (which records are compared at all)

Two records are compared only when they share a blocking key:

* an official identifier, or an address — across the whole dataset; a key shared by more than **3** records is a
  dataset-level address (a register's download file, a news front page) and blocks nothing;
* the Register's own "possibly the same system" flag;
* rare words of their normalised titles within the same jurisdiction: at least two shared words (one for one-word
  titles); a word found in more than **60** records of a jurisdiction is too common to block.

Entities: names folded to the same `nameKey` anywhere; an acronym or abbreviation within the same scope; the same
website; two shared rare name words within the scope. Scope: public bodies (AUTH, INST, DEPT) within one country,
departments only within one authority; organisations and companies globally (their country is not recorded).

### 1.4 Scores and reasons

Records (`scorePair`): the score is the sum of the weights below, between 0 and 1. A pair is proposed at **0.55** or
more. Band: high ≥ 0.85, medium ≥ 0.70, low below.

| Reason (code) | Weight |
|---|---:|
| Same official identifier (`same_identifier`) | +0.60 |
| Different official identifiers of the same kind (`different_identifier`) | −0.40 |
| Same address / same source document (`same_url`) | +0.40 |
| Same title once normalised (`same_title`) | +0.50 |
| Similar titles (`similar_title`, similarity ≥ 0.45) | +0.50 × similarity |
| Titles differ (`different_title`) | −0.10 |
| Names the same organisation — canonical entity, all its names and aliases (`same_entity`) | +0.15 |
| Same organisation name without legal form and word order (`same_org_name`) | +0.12 |
| Different organisations (`different_org`) | −0.25 |
| Same jurisdiction / different jurisdictions | +0.05 / −0.20 |
| Dates within a month / within a year / more than three years apart | +0.10 / +0.05 / −0.15 |
| Different kinds of record (law and policy; two observatory record types) | −0.25 |
| Register: two different sources / the same source lists both | +0.05 / −0.20 |
| Register: flagged by the Register's own rule | +0.10 |

Entities (`scoreEntities`): same `nameKey` of any of their names +0.60; similar names (≥ 0.6) +0.55 × similarity; one name
is the initials of the other +0.50; same website +0.40; same country +0.05; different countries −0.30; one recorded as a
public body and the other as an organisation −0.10. Threshold 0.55.

Every reason is stored with its label, weight and what it compared (`reasons` JSON), and shown on the pair's page.

## 2. Tables (migration 095)

| Table | What it holds |
|---|---|
| `dd_candidates` | one row per pair of records (`left_id` < `right_id`, unique per record type): dataset, score, band, reasons, the blocking key, rules version, state `open` / `deferred` / `same` / `different` / `related` / `superseded`, who decided, when, why, the record kept, first and last seen, last run |
| `dd_decisions` | every decision, append-only: decision, record kept and merged, the field choices, what the dataset's functions changed, reason, person, time |
| `dd_redirects` | the losing record of a merge → the record kept (older redirects to the losing record are moved to the record kept) |
| `dd_links` | confirmed links: `related` (both kept) or `same_system` (Register entries of one system) |
| `dd_runs` | one row per run with per-dataset statistics or the error |
| `ent_match_candidates.reasons`, state `related` | the entity pairs of M1.7 gain explained reasons and the decision "related" |
| `im_cases.merged_into` | an Incident Map case merged into another |

## 3. The run

Worker job **`dedup`** (daily 04:40 UTC, before the coverage matrix) queues **`dedup_run`** on the shared job queue
(M4.1; one per day: idempotency key `dedup:<date>`; retries and dead letter as for every queue job). CLI:
`npm run dedup:run` (all) or `npm run dedup:run -- --dataset=incident-map --dataset=entities`. "Run now" on the page
(administrators). No network, no AI.

Each dataset is one transaction: load → block → score → upsert. A pair a person decided is never touched again; an open
pair found again keeps its id (its score and reasons are refreshed); a superseded pair found again is reopened; an open
pair the rules no longer propose (a record was edited, removed, merged or rejected elsewhere) becomes **superseded**. A
second run without changes writes nothing new (tested). Entity pairs are added to `ent_match_candidates` with method
`dedup_engine`; existing open pairs from the entity sync get the engine's reasons when the engine finds them too, and
the others get their sync signals explained in the same vocabulary.

## 4. Review and decisions

The review list (`rev_tasks`, M1.12) mirrors every open or deferred pair as queue **`record_duplicate`** (kind
`duplicate`, class B, priority by band; dataset and admin area per row: Law & Standards and the Register → hub,
Incident Map → incidents, observatories → observatories) and, as before, the entity pairs as `entity_duplicate`; both
link to the pair's page (`#/duplicates/rec-<id>`, `#/duplicates/ent-<id>`). The M6.2 workspace leaves duplicate
decisions to that page (the side-by-side choice cannot be a one-click decision).

Admin API `/admin/api/duplicates` (route capability `sources:view` / `sources:edit`; inside, a person sees only pairs of
datasets whose area their role opens, and decides only with that area's edit capability; advisors have no access; "Run
now" administrators only):

| Route | |
|---|---|
| `GET /` | pairs with filters `dataset`, `state` (default open + later), `band`, `q`; the summary |
| `GET /summary` | counts per dataset, state and band; the last run |
| `GET /:key` | the comparison: both records, every field side by side with what differs and what can be taken over, sources (Incident Map), names and records naming it (entities), decisions, redirects |
| `POST /:key/decide` | `{decision: same|different|related|defer|reopen, keep, fields: {field: left|right}, reason, confirm}` |
| `POST /run` | run the engine now |

**Same record** per dataset, always through the dataset's own write functions:

| Dataset | Record kept | Losing record |
|---|---|---|
| Law & Standards | chosen fields via `updateRecord` (editor change, versioned) | `mergeRecords`: evidence, provisions, milestones, documents, relationships moved; `state = archived`, `merged_into` set (the public API already answers 301); versioned |
| Incident Map | chosen fields (`setFields`, `edited_fields`), the losing case's sources not yet cited added after its own, history line, version; a public "updated" line when it is published | unpublished (public "withdrawn" line) if it was public, then rejected, `merged_into` set; `GET /v1/incidents/cases/<id>` answers 301 `{merged_into}` when the case kept is published |
| Observatories | chosen common fields via the scaffold's `updateRecord` (checklist of a published record enforced) | unpublished / rejected, then archived via `moveRecord`, with the reason |
| Algorithm Register | unchanged | unchanged; `dd_links.same_system` |
| Canonical entities | the M1.7 merge (names, identifiers, mentions, children moved; reversible from the entity page); the losing entity's name kept as preferred name when chosen | `status = merged`, `merged_into` |

Publication rule: a published losing record cannot be merged into a record that is not published (409
`publication_mismatch`: keep the published one, or publish the other first); the record kept keeps its own publication
state; nothing is published by a merge. A merge needs `confirm: true` and a reason; it is not "reopened" (restore the
archived record in its dataset instead; entity merges are undone on the entity page). Every decision: `dd_decisions` and
the activity log ("merged two duplicate records", "decided a duplicate pair: …").

## 5. Coverage

"Unresolved duplicates" (`modules/coverage/compute.ts`, M4.11) now counts, per dataset and jurisdiction, the records in at
least one open or deferred pair (a record in two pairs counts once), for Law & Standards (newly applicable), the
Incident Map, the Register and every observatory (newly applicable). The Incident Map still adds its intake candidates
flagged as possible duplicates (M2.3). The Register still counts entries carrying its own "possibly the same system"
flag until a person decides that pair.

## 6. Results on a copy of the preview database (18 Nov 2026)

`scratchpad/p4e-pg` (a copy of `scratchpad/p4d-pg`; migrations 095 and the other engineers' 100, 101 applied). Run 1 about
2.6 s on PGlite, run 2 about 2.3 s with nothing new.

| Dataset | Records read | Pairs compared | Open pairs (high / medium / low) | Records with an unresolved duplicate (coverage) |
|---|---:|---:|---:|---:|
| Law & Standards | 366 | 336 | 0 | 0 |
| Incident Map | 185 | 398 | 0 | 0 (no intake candidates on the copy) |
| Algorithm Register | 9,821 | 25,855 | 14 (2 / 0 / 12) | 28 (CA 10, US 6, EU 4, NL 4, FR 2, GB 2; of the US entries 3 are in Connecticut, Maryland and Vermont) |
| Observatories | 0 (no records on the copy) | 0 | 0 | 0 |
| Canonical entities | 4,870 | 7,208 | 676 open in total: 619 from the entity sync (M1.7) + 57 new from the engine (same multilingual name key 29, acronym/abbreviation 19, similar names 13, same website 1 — reasons can combine) | — |

The two high Register pairs are exactly the two pairs the Register's own rule flags (`possible_duplicate_of`), now with
the same canonical public body; the twelve low ones are the same system name in one country listed by two sources
(six) or twice by the same source under different ids (six, scored down by −0.20). Law & Standards: the closest pair
("Enforcement Decree of the AI Basic Act" / the Act itself, 0.49) stays below the threshold, as it should. Incident
Map: one pair sharing a regulator's page about two retailers scored 0.49 once "different organisations" counts −0.25.
The review list gained 14 `record_duplicate` tasks; the entity queue 57 (all reconciliation checks passed).

## 7. Not done yet

* No AI or embedding similarity (AI is off; the reasons are designed so an AI-suggested reason can be added later as one
  more labelled line, never as a decision).
* ~~Algorithm Register canonical system records (M2.8)~~: built 23 Nov 2026 on the `same_system` links (§8). The Register's
  own `possible_duplicate_of` flag is still recomputed by its refresh (it is a signal, not a decision).
* Observatory public pages do not yet answer a redirect for an archived merged record (the redirect is in
  `dd_redirects`; the observatory route belongs to the scaffold).
* Law & Standards institutions are entities: duplicate institutions are reviewed as entity pairs; two institutions that
  are both dataset records still need the institutions' own merge first (M1.7 rule).
* News (its own event clustering) and the Bias Registry (sealed reports) are outside the engine.
* Undo of a record merge is a manual restore in the dataset (entity merges have a one-click undo).

## 8. Canonical Register system records (M2.8, 23 Nov 2026)

Migration `176_register_canonical_systems.sql`; code `api/src/modules/relationships/canonical.ts`; admin API
`/admin/api/register-systems` (route capability `hub:view` / `hub:edit`); admin *Intelligence Hub → Canonical systems*. Tests in
`api/test/relationships.test.ts`.

### In plain words (for the owner)

When a person decides in duplicate review that two Algorithm Register entries are the same system (or confirms a "same
system" relationship in the Relationships list), the platform now groups them under **one canonical system record** with
its own permanent identifier (`SYS-` and ten characters). Each entry stays **exactly as its official register publishes it**:
the platform reads the entries and never changes or hides one. An open pair, a score or a rule never forms a system — only a
person's decision does. The canonical records are visible in the admin panel only: showing them publicly ("the same system in
other sources") needs wording you approve first.

### 8.1 How systems are formed

* **Input**: the confirmed SAME_SYSTEM links of the unified relationship layer (`rel_all`, docs/INTELLIGENCE.md §9): the
  duplicate-review decisions (`dd_links.same_system`) and confirmed SAME_SYSTEM rows of `rel_relationships`.
* **Groups**: the connected sets of entries (A = B and B = C → one system A, B, C).
* **Stable id**: `SYS-` + the first 10 hex of sha256("algo-canonical|" + the smallest entry id) when a system is formed; never
  changed or reused afterwards. Growth keeps the id. Two systems joined by a new link: the older keeps its id, the other
  becomes `merged` with `merged_into` (its id keeps resolving: the admin API answers `{moved_to}`). A link reopened so that a
  group splits: the system keeps the part holding its anchor entry (else the part holding most of its entries); the rest forms
  a new system (or revives its own earlier, dissolved id). A system left without a group is `dissolved` (kept).
* **When**: in the same transaction as the decision (duplicate review "same" on the Register, a SAME_SYSTEM decision in the
  Relationships list), and every day in job `relationships` (idempotent: a second run changes nothing).
* **History**: `algo_canonical_history` (append-only): formed, entry added/removed, merged into, absorbed, dissolved,
  revived, with who.

### 8.2 Tables

| Table | What it holds |
|---|---|
| `algo_canonical_systems` | id, anchor entry, status (active, merged, dissolved), merged_into, times |
| `algo_canonical_members` | entry → system (an entry belongs to at most one system) |
| `algo_canonical_history` | every change, append-only |

`algo_systems` gains nothing (no column, trigger or write): tested by a checksum of every entry before and after forming,
growing, merging and splitting systems.

### 8.3 Admin

`GET /admin/api/register-systems` (filters status, name or id; counts per status), `GET /:id` (the entries side by side with
their source fields as published, the confirmed links that join them with who, when and why, the history; a merged id →
`{moved_to}`), `POST /sync` (administrators). The duplicate-review decision answers with `canonical_system`.

### 8.4 On the preview copy

`scratchpad/p51-pg`: no Register pair had been decided by a person (the copy holds no duplicate-review decision), so **0
canonical systems** were formed — as it should be. The tests form, grow, merge and split systems from person decisions.

### 8.5 Not done

* Public system page and the "same system in other sources" block on Register entry pages (M2.8 [COPY]); a public endpoint
  waits for that wording.
* A canonical entity of type `SYS` in `ent_entities` for each system (so profiles can name it): deferred until the public
  page exists.
