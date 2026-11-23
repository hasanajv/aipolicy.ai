# Canonical entities, documents, passages and claims

Milestones M1.7 (canonical entities) and M1.8 (documents, passages and claims) of
`docs/architecture/migration-plan.md`. Brief §5, §7, §8; data model in `docs/architecture/data-architecture.md` §2, §4–§6.

## In plain words

**Entities.** Before this, a ministry, a municipality, a company or a law existed only as text inside each dataset: the
Algorithm Register wrote "Gemeente Utrecht", the Incident Map "Municipality of Utrecht", the Law & Standards database
had its own list of institutions. There is now **one list of things** (`ent_entities`): every country, sub-national
jurisdiction, public authority (and its departments), institution, organisation, company, law and standard that the
datasets name, each with a stable aipolicy identifier (`E-AUTH-7B0B4AA12C`), its other names (translations, former
names, abbreviations, other spellings, each with its language), the identifiers other systems use (ISO 3166 codes and
the dataset's own record ids; others such as Wikidata only where our data carry them), and **the records that name it**.

The computer only joins two names automatically when they are the same name once capitals and accents are ignored
**and** they are in the same scope (the same kind of body in the same country). Everything that merely looks alike
("Microsoft" and "Microsoft Corporation", "State Board of Elections" and "State Board of Elections (SBE)") goes to a
**duplicate-review queue** where a person decides: merge (with confirmation, always reversible), different entities, or
later. Everything created automatically starts as a **candidate**, not as a confirmed entity.

**Evidence.** Before this, each dataset kept its sources its own way. There are now shared tables: **documents** (each
cited or retrieved address, with its source in the registry and its licence), their **retrievals** (when, HTTP status,
checksum, size, where the extracted text is stored, who retrieved it), **quotations** (passages, located in the stored
text where possible) and **claims** (one statement about one field of one record, with its document, quotation, location,
how it was produced, and separate checks: could the source be reached, how authoritative it is, was it retrieved, does
it support the claim, was the quotation found, has a person reviewed it). They are **copied** from the existing tables
every night; the existing tables stay where evidence is edited, and the public pages keep reading them.

Nothing is upgraded on the way: an empty quotation stays empty; a bulk publication of a research snapshot is recorded as
"bulk-published, not individually reviewed", never as a person's review; a check the row does not record is "not
recorded", never a guess.

## 1. Tables

| Table | What it holds | Migration |
|---|---|---|
| `ent_entities` | one row per entity: type, preferred name, original-language name and language, country, jurisdiction, parent (department → authority, sub-national unit → country), attributes copied from named source fields, status, confidence, `dataset_ref` (when the entity *is* a dataset record), `merged_into` | `046_entities.sql` |
| `ent_aliases` | names: `name` (the preferred one, exactly one per entity), `alias`, `spelling`, `translation`, `historical` (with valid from/to), `abbreviation`, `legal_form_variant`; language; where it came from. Generated `alias_fold` (`aip_fold`) and `alias_loose` (folded, without brackets, punctuation and common legal-form words) | 046 |
| `ent_identifiers` | (scheme, value) → entity, unique; source; `verified` only when a person entered it | 046 |
| `ent_mentions` | which record names the entity: record type and id, field, position in a list, the field verbatim, the name, the role (`public_body`, `deployer`, `developer`, `issuing_institution`, `subnational_unit`), the country used for matching, how it was matched, confidence | 046 |
| `ent_match_candidates` | the duplicate-review queue: pair, score, signals (why), state `open`/`merged`/`distinct`/`deferred`, who decided, when, note | 046 |
| `ent_merges` | merge history with everything the merge moved (names, identifiers, mentions, children, earlier status); undo sets `undone_at` | 046 |
| `ent_changes` | history of every entity (created, synced, edited, names and identifiers added or removed, merged, unmerged, split…) | 046 |
| `doc_documents` | one row per resource: address without `#fragment`, matching key `aip_url_key()`, title, publisher, language, licence (only when a source states it), registry source (`src_sources`), collection method, storage class, retrieval state | `047_evidence.sql` |
| `doc_versions` | one row per recorded retrieval, copied from the row that recorded it: time, retrieved by, HTTP status, the recorder's access label, final address, kept headers, type, size, SHA-256, raw and text storage paths, characters, extraction method, language, page title, the source's own "last updated" | 047 |
| `doc_passages` | quotations of a document with page, section and character range in the stored text, and how they were located | 047 |
| `ev_claims` | statements: record type, id and field, statement, value, document, retrieval, passage, address, quotation, page, section, other location, extraction method and note, the verification dimensions, the existing labels verbatim (`native`), the rule behind each dimension (`verification_basis`), origin row and content hash, superseded/missing markers | 047 |

Both migrations are additive: nothing in an existing table changes. 046 also gives `src_sources.publisher_entity` its
foreign key (`NOT VALID`, so earlier rows are not re-checked), which migration 043 had left open until this milestone.
047 adds the SQL function `aip_url_key(text)` (no fragment, scheme and host lower-case, no trailing slash).

## 2. Entity types and how they are seeded

| Type | Meaning | Seeded from (no external look-ups) | Status at seeding |
|---|---|---|---|
| `CTRY` | country | `countries` (kind `country`, 197) | active (reference list) |
| `JUR` | jurisdiction | `countries` EU and INT (2); `algo_systems.subnational_unit` per country (under the country) | EU/INT active; units candidate |
| `AUTH` | public authority | `intel_institutions` of a public type (ministry, regulators, AI office, task force, oversight body, independent agency, parliamentary committee, court); `algo_systems.public_body` (the part before " — "); Incident Map deployers stated as `public_body` or `police_or_justice` | candidate unless a person reviewed the record |
| `DEPT` | department or unit | `algo_systems.public_body` written "Agency — unit" by the Register importers (US federal and NYC inventories and others) | candidate |
| `INST` | institution whose public-authority status is not coded | `intel_institutions` of type `other`, `standards_body`, `research_institution`, `international_body` | as for AUTH |
| `ORG` | organisation whose legal form is not established | Register developers (`developer_type` external or mixed only), Incident Map developers and deployers stated as `other` | candidate |
| `CO` | company | Incident Map deployers stated as `company` | candidate |
| `LAW`, `STD` | law or regulation; standard | `intel_records` of kind `legal` (subtype `standard` → STD) | candidate unless a person reviewed the record |
| `SYS`, `MOD`, `CASE`, `PUB` | AI system, AI model, legal case, research publication | not seeded yet (canonical systems: M2.8) | — |

"Reviewed by a person" means the record's `verified_by` is a person: the 2026-11 snapshot publication
(`verified_by = 'Snapshot 2026-11 publication'`) and imports are not reviews, so the 149 institutions and 160 legal
records are **candidates**.

**Confidence** says how sure we are that the entity is one real thing: `high` (a reference list or a dataset record),
`medium` (a structured field of an official register), `low` (a free-text field such as an incident's deployer).

**Translated names** of countries come from the runtime's ISO 3166/CLDR tables (`Intl.DisplayNames`, the same source as
the English names in `countries`) for fr, es, ar, zh, ru, de, it, nl, pt. **ISO identifiers** are recorded only for
assigned ISO 3166-1 codes (not EU or INT); alpha-3 and numeric come from the ISO table the API already ships
(`i18n-iso-countries`). **Abbreviations** are taken only when the source writes them in trailing brackets
("State Board of Elections (SBE)" → SBE).

**Names that are not organisations** ("n/a", "Various", "In-house", "Niet van toepassing", a bare web address, a
paragraph longer than 200 characters) are recorded as mentions with `match = 'not_a_name'` and no entity. In-house
developers are not organisations of their own and are not seeded. A list in one field ("Vendor A; Vendor B") gives one
mention per name.

## 3. Matching: what is joined automatically and what is not

1. **Same scope, same folded name → one entity.** Scope = the type group (public bodies AUTH/INST; organisations
   ORG/CO; departments within their authority; places) plus the country. Organisations and companies have no country of
   their own in our data (the incident's country is where the incident happened, not where the company is), so their
   scope is global. Folding is `aip_fold()` (lower case, accents removed; migration 037). Laws are never joined by name:
   each legal record is its own entity.
2. **A name that matches two entities in its scope** (e.g. an abbreviation shared by two bodies) is not resolved:
   `match = 'ambiguous'`, no entity, the candidates in `signals`.
3. **Everything else that looks alike becomes a review item**, never a merge:
   * `same_name` (score 0.95): the same folded name on entities in different scopes (e.g. a company and a public body of
     the same name in one country; two legal records with the same title);
   * `loose_name` (0.90): the same name once brackets, punctuation and legal-form words are ignored;
   * `name_trgm` (the similarity): `pg_trgm` similarity ≥ 0.75 between public bodies of one country, or between
     organisations/companies. Pairs whose folded names differ in length by more than half are skipped before the
     similarity is computed (they cannot reach the threshold except through punctuation). Without `pg_trgm` this step is
     skipped and the first two still run (fallback of migration 041; admin search falls back to folded `LIKE`).
4. A person's decisions are final for the sync: a merged entity's names resolve to the kept one; a mention a person
   moved (`match = 'person'`) is never re-resolved; a pair marked different is not proposed again; a name a person
   removed is not added back; an entity a person edited keeps its name, type, country and status (`managed_by_person`).

## 4. Merge, undo, split, edit (admin)

*Sources & datasets → Entities / Duplicate review* (`admin/src/pages/core/Entities.jsx`); API
`src/admin/entities.ts`, mounted at `/admin/api/entities` behind the evidence-core area `sources` (admin, analyst,
editor; advisors have no access).

* **Merge** (from the review queue or "Merge into…" on an entity) needs a reason and `confirm: true`; the dialog asks
  the person to tick "I have checked that these are the same". The merged entity keeps its id with `status = 'merged'`
  and `merged_into`; its names (the preferred name becomes an "other name"), identifiers, mentions and children move to
  the kept entity; `ent_merges.moved` lists every row moved. Two dataset records (two institutions, two laws) cannot be
  merged here: merge the records in their dataset first.
* **Undo** puts back exactly what the merge moved (rows a later change moved elsewhere stay where they are), restores the
  earlier status and reopens the review item.
* **Split**: tick names and/or records on an entity, give the new entity a name; the chosen rows move to it and the pair
  is recorded as different.
* **Edit** name, original name, language, type, country, status (candidate, active, historical, rejected), parent,
  notes; **names** add/remove; **identifiers** add (recorded as checked by that person; refused when the identifier
  belongs to another entity)/remove (admin-entered ones only).
* Every change: `ent_changes` and the activity log.

## 5. Documents, passages and claims: where each comes from

| Existing table (stays authoritative) | Documents | Retrievals (`doc_versions`) | Quotations | Claims |
|---|---|---|---|---|
| `intel_evidence` (Law & Standards evidence) | the cited address | — (its `retrieved_at` is the time the row was written, kept in `native`, not a retrieval) | the quote, when not empty | one per row; subject the record, institution or proposal; field as recorded |
| `intel_source_checks` (verification engine) | the checked address | one per check: time, HTTP status, access label, final address, type, size, SHA-256, stored text path | each checked field's quotation, unless the engine discarded it | one per check (`field = 'record'`, the check's outcome) + one per checked field (`claimed`, `found`, `verdict`) |
| `im_sources` (Incident Map case sources) | the cited address | retrieval time and HTTP status as recorded by the research snapshot builder | the quote, when not empty | one per source (`field = 'record'`, statement = `supports`) |
| `algo_systems` (Register entries) | the dataset file or page (`entry_url` without `#record=…`/`#page=…`), with the source's licence and registry id | one per source × file × retrieval (the snapshot's `retrieved_at`, the source's own `source_updated`, the file's SHA-256 when the Register recorded it) | — | one per entry (`record`, location `record=…` or page from `#page=`) + one per coded field (policy area, function, technology, automation level) whose basis is not `not_coded` |
| `intel_documents` (+ versions; crawler) | the document | one per crawl version (ETag, Last-Modified, type kept as headers) | — | — |

### 5.1 Extraction method

`source_field` (copied from a source field), `keyword_rule` (a fixed rule: the Register's keyword rules, the verification
engine's program comparison without AI), `ai` (an AI model was involved: the check records `ai_model`), `human` (a
person: the manual verification lead's checks), and **`imported_snapshot`**: a row imported from a research snapshot
whose producing method is not recorded on the row (all `intel_evidence` and `im_sources` rows today). The fifth value
is deliberate: calling those rows "AI" or "human" would be a guess.

### 5.2 Verification dimensions, as recorded

Each dimension of `data-architecture.md` §6.1 that applies to a single claim is a column; NULL means the source row
records nothing about it. The rule is named in `verification_basis`, the existing labels are kept verbatim in `native`.
The mapping tables are in `src/modules/evidence/vocab.ts`.

| Dimension | From |
|---|---|
| `source_accessibility` | checks: `access`/`http_status` (ok → retrieved; robots, challenge, 401/403 → blocked; 404/410 → broken; error, timeout → error). Incident sources: the platform's own link check (`last_checked`, `ok`) — not yet run, so `not_attempted`. Register: the dataset was retrieved and the entry read from it → retrieved |
| `source_authority` | evidence `grade` (A → tier 1, B → 2, C/D → 3, E → 4; no grade → not recorded); checks `source_tier`; Register: the registry tier of the source. Incident sources: not recorded (their type is kept in `native`) |
| `retrieval` | checks: content retrieved with text → read; without text → not readable; else not retrieved. Incident sources: retrieved, not assessed (as recorded by the snapshot builder). Register: retrieved and read |
| `claim_support` (+ `claim_support_method`) | checks: outcome / per-field verdict (supported, partly supported, not stated, contradicted); access failures → not assessed; method `ai_assisted` when a model was used, `program` otherwise, `human` for the manual lead. Everything else: `not_assessed` |
| `quote_found` | copied from `intel_evidence.quote_found` where set; otherwise computed by program **only** where the retrieved text is stored (`program:evidence_text`, case and whitespace normalised); otherwise NULL |
| `value_in_text` | `intel_source_checks.claims[].text_match`: the engine's deterministic check that the *claimed value* (title, name, date) appears in the text. It is **not** a quotation check and is kept apart |
| `classification_confidence` | Register `*_basis`: `source_field` → stated by source, `rule` → keyword rule |
| `human_review` | evidence `human_verified` + `verified_by` (a snapshot publication → bulk-published, not individually reviewed); incident case `published_by` (`import (preview)` → bulk); the manual verification lead → individually reviewed; otherwise not reviewed |

Record-level dimensions (completeness, current status and the others per record) are in `docs/VERIFICATION-DIMENSIONS.md` (M1.9); their public wording comes with M1.10.

### 5.3 Changes and history

A claim records the md5 of its source row's content. When the source row changes, the claim is superseded
(`superseded_at`, `superseded_by` → the new claim); when the source row disappears, the claim stays with
`legacy_missing_at`. Retrievals and quotations are observations and are never rewritten.

## 6. The sync jobs and reconciliation

| Job (worker) | CLI | Admin | Schedule |
|---|---|---|---|
| `entities-sync` (`src/jobs/entities-sync.ts` → `src/modules/entities/sync.ts`) | `npm run entities:sync` | Entities → Sync now | daily 02:40 UTC |
| `evidence-sync` (`src/jobs/evidence-sync.ts` → `src/modules/evidence/sync.ts`) | `npm run evidence:sync` | Evidence → Sync now | daily 02:55 UTC |

No network, no AI. Each runs in one transaction and **fails and rolls back** when a reconciliation check fails:

* entities: countries = entities with `aipolicy:country`; institutions = entities `institutions:*`; legal records =
  entities `legal:*`; per record type and field, the names found in the source rows = live mentions; every mention
  without an entity is `ambiguous` or `not_a_name`; every entity not merged has exactly one preferred name.
* evidence: `intel_evidence` rows = claims, and per subject; `im_sources` rows = claims, and per case; checks = check
  claims; checked fields = field claims; Register entries = entry claims; coded fields = classification claims; no cited
  address without a document; quotations = passages; no "quotation found" without a quotation; no bulk publication
  shown as an individual review.

A second run creates nothing (tested on both engines).

## 7. Backfill on a copy of the preview database (18 Nov 2026)

On `scratchpad/ent-pg` (a copy of `scratchpad/p1-pg`; the run applied migrations 044–047 and the other engineers' 050–052 then present).
Entities: first run 21 s, second run 0 created / 0 updated / 16,253 mentions unchanged. Evidence: first run 14 s,
second run 0 created.

**Entities by type** (5,700): AUTH 2,589 · ORG 1,653 · DEPT 497 · JUR 473 (EU, INT and 471 sub-national units) · CTRY 197 ·
LAW 158 · CO 79 · INST 52 · STD 2. Status: active 199 (197 countries, EU, INT); **candidate 5,501**. Names 7,775
(preferred 5,700, translations 1,137, other names 547, abbreviations 391). Identifiers 1,099 (`aipolicy:country` 199;
ISO alpha-2, alpha-3, numeric 197 each; `aipolicy:institution` 149; `aipolicy:law-record` 160). No Wikidata QIDs: none
are present in the preview data.

**Mentions** (16,253): Register public bodies 9,821 (same name 6,968, new 2,850, ambiguous 3); Register sub-national units
2,934; Register developers 3,214 (same name 1,551, new 1,581, not a name 78, ambiguous 4); Incident Map deployers 200
(27 matched an existing entity) and developers 84 (33). Seven Law & Standards institutions are also named by Register
entries in the same country.

**Duplicate-review items** (619, all open): same name in another scope 100, same name without brackets/legal form 302,
similar spelling 217.

**Documents** 3,264 (Register dataset files and pages 2,164, retrieved by the verification engine 613, cited by a
research snapshot 487; retrieved 3,127, retrieval failed 137). **Retrievals** 3,822. **Passages** 2,900 (located in the
stored text 2,784: exact 2,697, whitespace-tolerant 87; not found 30; no stored text 86).

**Claims** 41,768: Register 33,802 (9,821 entries + 23,981 coded fields), verification engine 6,572 (1,033 checks + 5,539
fields), Law & Standards evidence 902, Incident Map sources 492. Method: source field 21,324, keyword rule 13,395, AI
5,538, imported snapshot 1,394, human 117. Support: not assessed 35,441, not stated 3,676, supported 2,326, partly
supported 178, contradicted 147. Human review: not reviewed 40,260, **bulk-published, not individually reviewed 1,391**
(902 Law & Standards evidence rows + 489 sources of the 184 cases published by the preview import), individually
reviewed 117 (the manual verification lead's checks). Quotations: 2,900, found in the stored text 2,811, not found 3,
not checked 86 (Incident Map quotations: no stored text). The 902 evidence rows carry no quotation, as before.

Reconciliation: every check passed (902/902 evidence rows, 492/492 sources, 1,033/1,033 checks, 5,539/5,539 fields,
9,821/9,821 entries, 23,981/23,981 coded fields, 0 cited addresses without a document, 2,900/2,900 quotations).

## 8. Not done yet

* No public API or public page reads these tables (Phase 5: profiles, relationship explorer). Relationships with
  evidence (`rel_relationships`, USES / PROVIDES …) exist since M5.1 (23 Nov 2026, docs/INTELLIGENCE.md §9): the Register's
  `public_body` and `developer` mentions are turned into PROPOSED relationships (entity USES / PROVIDES entry) whose evidence
  points at the entry's record claim (`ev_claims`) and document (`doc_documents`); a person confirms each. Co-mention is not a
  relationship. `rel_evidence` references `doc_documents`, `doc_passages` and `ev_claims`.
* Canonical AI systems over Register entries: built as `algo_canonical_systems` (M2.8, docs/DEDUPLICATION.md §8, admin only);
  `ent_entities` type `SYS` is still not seeded. Typed links from dataset rows (`entity_id`,
  `authority_entity_id`, …) and `src_sources.publisher_entity` values: filled when each dataset switches (M2.x).
* Review items live in `ent_match_candidates`; since M1.12 they are also mirrored into the unified review list (`rev_tasks`, `docs/REVIEW-TASKS.md`); decisions stay on the Duplicate review page.
* Record-level verification dimensions are derived since M1.9 (`docs/VERIFICATION-DIMENSIONS.md`); their public wording is M1.10; the sealed Registry table is not built.
* `intel_source_checks.sha256` / `algo_files` are linked to documents through `doc_versions`. Since M4.4 documents
  retrieved through a connector are stored content-addressed (§9); the existing collectors' own downloads (Hub crawler
  `intel_documents`, verification evidence texts, Register `algo_files`) keep their storage until they run as
  connectors (M4.5/M4.6).
* Documents are linked to a registry source only where the dataset states it (Register); matching other documents to
  sources by host is left to M4.

## 9. Raw document storage, text and language (M4.4, migration 057, 18 Nov 2026)

Every document a connector retrieves (`src/modules/connectors`, `docs/SOURCE-REGISTRY.md` §9) and every address a
person submits by hand is recorded by `src/modules/documents/store.ts`:

* **Document and version.** `doc_documents` (collection method `connector`, or `manual` for a submission; source,
  licence) and one `doc_versions` row per **content version**: a new version (`version_no` 1, 2, …) only when the
  SHA-256 of the body changes. An unchanged body, or a `304 Not Modified` answer to a conditional request, only moves
  `doc_documents.last_retrieved_at`. Content that changes back to an earlier version is recorded as current again
  (its version row is reused). Each version keeps: the address asked for and the final address, retrieval time, HTTP
  status and headers (content type, length, ETag, Last-Modified, Content-Language, disposition, cache headers),
  checksum, size, type, the storage decision and why, the extraction method and status, rows read (tabular files),
  title, language with method and confidence, connector and collection attempt (`src_attempts`).
* **Copies only where the licence permits.** `storagePolicy()` reads the registry: `raw_storage = 'metadata_only'` →
  never; `'permitted'` → yes (a person recorded the terms that allow it in `terms_note`); otherwise terms that forbid
  copies → no; an open licence in `licence` (CC BY/CC0, public domain, Open Government Licence, Licence Ouverte/Etalab,
  ODbL/ODC-BY/PDDL, Datenlizenz Deutschland, IODL, NLOD, US government work) or terms stating free reuse → yes;
  **anything else, including unknown → metadata and checksum only** (no copy, no text file; language and row count
  are still recorded). A submission without a registered source is metadata only.
* **Content-addressed.** A permitted copy is written once to `HUB_STORAGE_DIR/raw/<first two hex>/<sha256>` (temporary
  name, then rename) and listed in `doc_raw_files`; the same bytes from any document or source are one file. The
  extracted text goes to `text/<sha256>.txt`. `readRaw()` checks a file against its name.
* **Conditional requests.** A connector sends `If-None-Match`/`If-Modified-Since` only when a copy of the latest version
  is stored, so a 304 can be read from that copy (items of an unchanged feed are still listed).
* **Text extraction** (`extract.ts`), no new dependency: HTML — the Hub's extractor (`core/html.ts` `pageText`, the
  declared character set honoured); PDF — `unpdf` (pdf.js), then poppler's `pdftotext` when installed, `needs_ocr` for
  pages without a text layer (OCR is not configured); CSV — the Register's parser (`core/tabular.ts`, delimiter
  sniffed); XLSX — `exceljs`; JSON — `JSON.parse`; XML/RSS/Atom — `fast-xml-parser`. Text capped at 400,000
  characters, rows at 200,000.
* **Language detection** (`language.ts`), no AI and no service: **`franc` 6.2.0** (MIT; trigram profiles of 163
  languages with at least one million speakers, scripts such as Greek, Hebrew, Chinese, Japanese, Korean by Unicode
  range). Chosen because the platform's own `guessLanguage()` (intel/taxonomy.ts) knows ten Latin-script languages
  from five function words each — fine for a headline, too narrow for documents from 100+ jurisdictions — and
  `franc-min` (82 languages) lacks Danish, Finnish, Estonian, Slovak and Slovenian. The result is ISO 639-1 where a
  code exists. Irish, Maltese, Icelandic, Luxembourgish and Basque are not in franc: for them, for text under 40
  characters (10 for Chinese/Japanese/Korean), and when franc's two best candidates are within 0.05 of each other,
  the language the document declares (`<html lang>`, `xml:lang`, Content-Language) is used, else none. The method
  and the margin (`language_confidence`) are stored, so close neighbours (Bosnian/Croatian/Serbian, Malay/Indonesian,
  Norwegian/Danish) can be reviewed.
* **Retention: no time limit** (owner decision, DECISIONS.md item 4). Nothing deletes stored copies; deletion on
  request remains a manual, logged operation.
* **Storage report** (*Sources & datasets → Evidence → Raw document storage*, `GET /admin/api/evidence/storage`):
  stored copies (files, bytes, by type), connector versions with a copy vs metadata only, extracted texts, documents and
  bytes per source, languages detected, and disk use per storage sub-folder (`raw/`, `text/`, `evidence/`, `archive/`,
  …; a walk capped at 200,000 files per folder, shown as "at least" beyond that). The same panel takes a manual
  submission (`POST /admin/api/evidence/submit`: one public address, read once through the shared client).
