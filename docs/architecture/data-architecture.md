# Data architecture: the shared evidence model

## In plain words (for the owner)

Every dataset on aipolicy answers the same underlying questions: *what is this, who is involved, where does the
information come from, what exactly does the source say, how far has it been checked, who approved it, and when was
it last looked at?* Today each database answers them in its own way. This document defines one shared way, so that
the Incident Map, the Law database, the Register and the seven new observatories can be compared, linked and searched
together.

Four ideas carry the design:

1. **Things have one identity.** An organisation, an AI system, a law or a country gets one stable aipolicy
   identifier, with its other names (aliases, translations, former names) and the identifiers other registers use.
2. **Every statement has its evidence.** A fact in a record points to a retrieved document, the exact quotation, and
   where in the document it is (page, section). A fact without evidence is shown as unsupported, not invented.
3. **"Verified" is not one word.** Instead of one score, each record shows separate checks: could the source be
   reached, how authoritative is it, does the quotation support the claim, is the record complete, has a person
   reviewed it, is the status current. The existing labels of each database keep their exact meaning; they are
   translated into these checks, not replaced.
4. **Nothing is overwritten.** Every change creates a new version, every decision is recorded, and records move
   through clear publication states (draft → in review → published → withdrawn/archived).

Existing data are not moved or deleted. New shared tables are added next to the existing ones and filled from them;
the website keeps reading the existing tables until each switch has been tested.

---

## 1. Identifier scheme

| Object | Format | Rule |
|---|---|---|
| Canonical entity | `E-` + type code + `-` + 10 hex (e.g. `E-ORG-7B0B4AA12C`) | random at creation; never reused; merges keep both ids (`merged_into`) |
| Source (registry) | existing text ids kept (`nl-algoritmeregister`, `us-cfpb-newsroom`, news ids); new: kebab-case `<country>-<publisher>-<feed>` | unique, immutable |
| Document | uuid (as `intel_documents.id`) + `sha256` of body | content addressed by checksum |
| Claim | bigint | internal |
| Dataset record ids (public) | keep existing: `AR-…` (Register), `IM-…` (Incident Map), uuid (Law DB). New datasets: `IA-` assessments, `PR-` procurement, `EV-` evaluations, `EN-` enforcement, `AM-` accountability mechanisms, `GI-` governance indicators, `ST-` standards-implementation | stable for the life of the record; derived from a source key where a source key exists (as the Register and Incident Map already do) |

Type codes: `CTRY` country, `JUR` jurisdiction (sub-national/supranational), `AUTH` public authority, `DEPT`
department, `ORG` organisation (non-company), `CO` company, `SYS` AI system, `MOD` AI model, `LAW` law/regulation,
`STD` standard, `CASE` legal case, `INST` institution (research/IO), `PUB` research publication. Incidents,
enforcement actions, contracts, assessments and evaluations are dataset records that are *also* registered as
entities (so relationships can point at them) with the dataset id as their identifier.

## 2. Canonical entities (brief §5)

```sql
CREATE TABLE ent_entities (
  id              text PRIMARY KEY,                    -- E-ORG-…
  type            text NOT NULL CHECK (type IN ('CTRY','JUR','AUTH','DEPT','ORG','CO','SYS','MOD','LAW','STD','CASE','INST','PUB',
                                                'INCIDENT','ENFORCEMENT','CONTRACT','ASSESSMENT','EVALUATION','MECHANISM','SOURCE')),
  name            text NOT NULL,                       -- preferred English display name
  name_original   text,                                -- in the original language
  language        text,                                -- ISO 639-1 of name_original
  country         text REFERENCES countries(code),     -- primary country, null for international
  jurisdiction    text,                                -- e.g. US-CA, EU, INT
  parent_id       text REFERENCES ent_entities(id),    -- department → authority, model → developer …
  attributes      jsonb NOT NULL DEFAULT '{}',          -- type-specific, validated per type in code
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active','historical','merged','candidate')),
  merged_into     text REFERENCES ent_entities(id),
  dataset_ref     text,                                -- 'register:AR-…', 'incidents:IM-…', 'legal:<uuid>' when the entity is a dataset record
  pub_state       text NOT NULL DEFAULT 'internal',    -- see §7
  created_by      text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  name_fold       text GENERATED ALWAYS AS (aip_fold(name || ' ' || coalesce(name_original,''))) STORED
);
CREATE INDEX ent_entities_type_country_idx ON ent_entities (type, country);
CREATE INDEX ent_entities_trgm_idx ON ent_entities USING gin (name_fold gin_trgm_ops);
CREATE UNIQUE INDEX ent_entities_dataset_ref_idx ON ent_entities (dataset_ref) WHERE dataset_ref IS NOT NULL;

CREATE TABLE ent_aliases (            -- aliases, translations, historical names, abbreviations
  id bigserial PRIMARY KEY, entity_id text NOT NULL REFERENCES ent_entities(id) ON DELETE CASCADE,
  alias text NOT NULL, language text, kind text NOT NULL CHECK (kind IN ('alias','translation','historical','abbreviation','legal_form_variant')),
  valid_from text, valid_to text, source_id text, alias_fold text GENERATED ALWAYS AS (aip_fold(alias)) STORED,
  UNIQUE (entity_id, alias_fold, kind));
CREATE INDEX ent_aliases_trgm_idx ON ent_aliases USING gin (alias_fold gin_trgm_ops);

CREATE TABLE ent_identifiers (        -- identifiers other systems use
  entity_id text NOT NULL REFERENCES ent_entities(id) ON DELETE CASCADE,
  scheme text NOT NULL,                -- wikidata, celex, eli, lei, oecd_ai, ted_notice, ror, iso_std, register:<source_id>, court_ecli …
  value text NOT NULL, source_id text, verified boolean NOT NULL DEFAULT false,
  PRIMARY KEY (scheme, value));
CREATE INDEX ent_identifiers_entity_idx ON ent_identifiers (entity_id);

CREATE TABLE ent_match_candidates (   -- entity resolution: never auto-merge uncertain
  id bigserial PRIMARY KEY, left_id text NOT NULL, right_id text NOT NULL, score real NOT NULL,
  signals jsonb NOT NULL,              -- {name_trgm, same_identifier, same_country, same_url, ai_suggested}
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open','merged','distinct','deferred')),
  review_task_id bigint, decided_by text, decided_at timestamptz, UNIQUE (left_id, right_id));
```

Seeding: `CTRY` from `countries` (199); `JUR` from distinct `algo_systems.jurisdiction` / `subnational_unit`;
`AUTH`/`ORG` from `intel_institutions` (149), distinct `algo_systems.public_body` per country (normalised with
`body_norm`), `im_cases.deployer`/`developer`; `LAW` from `intel_records` where `kind='legal'` (160); `SYS` from
`algo_systems` (one *source-level* entity per row is **not** created; instead canonical systems are created only when a
reviewer confirms a cluster, see §8.4). Every seeded entity starts `status='candidate'` unless it comes from an already
published, person-reviewed record.

**Implemented (18 Nov 2026, M1.7, migration `046_entities.sql`; module doc `docs/ENTITIES-AND-EVIDENCE.md`).**
Differences from the sketch above, all deliberate: type `INST` is an institution whose public-authority status is not coded
(Law & Standards institutions of type other, standards body, research institution, international organisation) and
`ORG` an organisation whose legal form is not established; the dataset-record types (`INCIDENT`, `ENFORCEMENT`, …) are
left until those datasets link entities. `status` gains `rejected` (not an entity); new columns `confidence`
(high/medium/low), `origin`, `managed_by_person` (a person's edit is never overwritten by the sync), `notes`,
`synced_at`; `name_fold` is over `name` only (other names are matched through `ent_aliases`). `country` has no foreign key
(validated in the admin). `ent_aliases.kind` gains `name` (exactly one per entity) and `spelling`, records its `source`,
and has a generated `alias_loose` for review proposals. `ent_identifiers` records `source`; `verified` is set only for
identifiers a person entered. New tables: **`ent_mentions`** (which record names which entity, in which role, matched how
— the deployer/developer/public-body roles live here until typed relationships, M5.1), **`ent_merges`** (reversible merge
history), **`ent_changes`** (entity history). `ent_match_candidates` adds the decision note and a check `left_id <
right_id`. Seeding differs: `JUR` from `algo_systems.subnational_unit` (per country) plus EU/INT; Register public bodies
written "Agency — unit" give an `AUTH` and a `DEPT`; Register developers only where `developer_type` is external or
mixed; `LAW`/`STD` from the 160 legal records. Automatic joining only for folded-equal names in one scope (type group +
country; organisations have no country of their own); everything else becomes a review item. The 149 institutions and
160 legal records are candidates (bulk-published, not individually reviewed). Backfill is the idempotent job
`entities-sync`.

## 3. Source registry (brief §6)

One table of record for all sources. Connector-specific configuration stays in the existing tables, linked by id.

```sql
CREATE TABLE src_sources (
  id                 text PRIMARY KEY,
  name               text NOT NULL,
  publisher_entity   text REFERENCES ent_entities(id),
  country            text REFERENCES countries(code), jurisdiction text, institution text,
  category           text NOT NULL,            -- government, regulator, parliament, court, gazette, register, procurement_portal,
                                               -- standards_body, igo, research, civil_society, media, wire, company, search_index
  official           boolean NOT NULL,         -- official/primary vs secondary
  authority_tier     smallint NOT NULL CHECK (authority_tier BETWEEN 1 AND 4),   -- §6.2 (single platform scale)
  website            text, api_url text, feed_url text, data_url text,
  languages          text[] NOT NULL DEFAULT '{}',
  datasets           text[] NOT NULL DEFAULT '{}',   -- which datasets it feeds (incidents, legal, register, news, …)
  connector          text NOT NULL,            -- rss, api_json, api_xml, csv, xlsx, html_listing, sitemap, pdf_index, search_api,
                                               -- socrata, ckan, gov_uk_search, browser, manual
  connector_config   jsonb NOT NULL DEFAULT '{}',
  access             text NOT NULL DEFAULT 'public' CHECK (access IN ('public','free_registration','not_collected_paid','not_collected_terms','not_collected_robots','not_collected_technical')),
  access_note        text,                     -- e.g. "owner creates free account at …"; "not collected: paid access"
  licence            text, terms_note text, robots_policy text, rate_limit_per_min integer, auth_secret_name text,  -- name in cfg_secrets, never the value
  update_frequency   interval, schedule_cron text, priority smallint NOT NULL DEFAULT 5,
  enabled            boolean NOT NULL DEFAULT true, trusted boolean NOT NULL DEFAULT false,   -- discovered sources start untrusted
  last_attempt_at    timestamptz, last_success_at timestamptz, next_run_at timestamptz,
  consecutive_failures integer NOT NULL DEFAULT 0, reliability real,   -- success share over last 30 attempts
  owner              text, notes text, added_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  legacy_table       text, legacy_id text      -- 'news_sources' / 'algo_sources' / 'im_feeds' + id
);
CREATE UNIQUE INDEX src_sources_legacy_idx ON src_sources (legacy_table, legacy_id) WHERE legacy_table IS NOT NULL;
CREATE INDEX src_sources_due_idx ON src_sources (enabled, next_run_at);

CREATE TABLE src_attempts (            -- every collection attempt (replaces per-module health counters over time)
  id bigserial PRIMARY KEY, source_id text NOT NULL REFERENCES src_sources(id), job_id bigint,
  started_at timestamptz NOT NULL, finished_at timestamptz, ok boolean, http_status integer, error_class text, message text,
  found integer, new_docs integer, changed integer);
CREATE INDEX src_attempts_idx ON src_attempts (source_id, started_at DESC);

CREATE TABLE src_suggestions (...)     -- generalises intel_source_suggestions (discovered sources, review before trusted)
```

Backfill (Phase 1): one `src_sources` row per `news_sources` row (157 seeds + discovered), per `algo_sources` row
(77, including the 41 not ingested with `access`/`access_note` from `not_ingested_reason`), per `im_feeds` row (19),
per OECD index (2), plus one row per generated GDELT search family (`gdelt-country-news`, `gdelt-country-debate`,
`gdelt-eu-ai-act`) with the country list in `connector_config` instead of 617 rows. `news_sources`, `algo_sources` and
`im_feeds` gain `registry_id text REFERENCES src_sources(id)` and keep working unchanged. JSON seed files become
seed-only inputs of a one-time import (an admin-edited row is never overwritten, as `managed_in_admin` does today).

**Implemented (18 Nov 2026, M1.5/M1.6, migration `043_source_registry.sql`; module doc `docs/SOURCE-REGISTRY.md`).**
Differences from the sketch above, all deliberate: `frequency_hours integer` instead of an `interval` (edited as hours
in the admin; `update_frequency_stated` keeps a source's own wording); no foreign key on `country` (news sources use
`EU`/`INT`, validated in code) or `publisher_entity` (until `ent_entities` exists, M1.7); extra columns `institution`,
`native_labels` (the existing scales' labels, verbatim), `authority_basis`, `collection` (automatic/manual/none),
`origin`, `legacy_missing_at`, `managed_in_registry`, health counters; `access` gains `not_collected_login` and
`not_collected_scope`; a `src_changes` history table; `src_attempts.kind` (`test`/`collection`). The GDELT searches are
**four** families (`gdelt-country-news`, `gdelt-country-policy`, `gdelt-country-debate`, `gdelt-eu-ai-act`): the policy
searches of `intel/discovery.ts` are a family of their own. The backfill is the idempotent sync job `sources-sync`.
`src_suggestions` is left to M4.10.

## 4. Documents, passages and checksums

Generalise `intel_documents` rather than replace it: it already has `canonical_url`, `content_hash`, `etag`,
`last_modified`, `http_status`, `text`, `language`, `mime`, `pages` and versions.

```sql
-- Phase 1: rename-free generalisation. intel_documents stays the physical table; a view doc_documents exposes it.
ALTER TABLE intel_documents ADD COLUMN registry_source_id text REFERENCES src_sources(id),
  ADD COLUMN dataset text, ADD COLUMN retrieved_at timestamptz, ADD COLUMN http_headers jsonb,
  ADD COLUMN raw_path text,                     -- storage path of the raw bytes under storage/raw/<sha256>
  ADD COLUMN text_path text,                    -- storage path of extracted text (large texts leave the row)
  ADD COLUMN extraction_method text,            -- html_readability, unpdf, pdftotext, ocr, csv_row, api_json
  ADD COLUMN licence text, ADD COLUMN storage_class text NOT NULL DEFAULT 'public_source';  -- public_source | restricted
ALTER TABLE intel_document_versions ADD COLUMN raw_path text, ADD COLUMN http_status integer, ADD COLUMN diff_summary jsonb;

CREATE TABLE doc_passages (
  id bigserial PRIMARY KEY, document_id uuid NOT NULL REFERENCES intel_documents(id) ON DELETE CASCADE,
  version_hash text NOT NULL,                  -- content_hash of the document version the passage comes from
  ordinal integer NOT NULL, page integer, section text, char_start integer, char_end integer,
  text text NOT NULL, language text, UNIQUE (document_id, version_hash, ordinal));
```

`intel_source_checks.sha256`/`evidence_path` (verification retrievals) and `algo_files` (register raw downloads) are
linked to documents by checksum in Phase 2 (`document_id` column added, backfilled where `sha256` matches); their rows
are not moved.

## 5. Claims with quotation and location

```sql
CREATE TABLE ev_claims (
  id              bigserial PRIMARY KEY,
  subject_type    text NOT NULL,            -- dataset table name: intel_records, im_cases, algo_systems, pr_contracts, …
  subject_id      text NOT NULL,
  field           text NOT NULL,            -- field name or 'record'
  value           jsonb,                    -- the value the claim supports (null = existence)
  document_id     uuid REFERENCES intel_documents(id),
  passage_id      bigint REFERENCES doc_passages(id),
  url             text NOT NULL,            -- as cited, even when no document was retrieved
  quote           text,                     -- exact quotation, original language
  quote_found     boolean,                  -- program check: quote appears verbatim in the retrieved text (ai/grounding.ts)
  page integer, section text,
  method          text NOT NULL CHECK (method IN ('source_field','extracted_rule','ai_extracted','human_entered','imported_snapshot')),
  ai_operation_id bigint,                   -- ai_operations row when method = ai_extracted
  support         text CHECK (support IN ('supports','partly_supports','does_not_support','contradicts','not_assessed')),
  created_by      text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  superseded_by   bigint REFERENCES ev_claims(id));
CREATE INDEX ev_claims_subject_idx ON ev_claims (subject_type, subject_id, field);
```

Migration: `intel_evidence` (902 rows) → `ev_claims` with `method='imported_snapshot'` (all 902 have no quote, so
`quote` null and `support='not_assessed'`); `im_sources` (492) → one `record`-level claim per source with its
`quote` (86) and `supports`; `intel_source_checks.claims` jsonb → claims with `support` from the check verdict. The
old tables remain the write path for their modules until the module switches; a nightly reconciliation job compares
counts per subject.

**Implemented (18 Nov 2026, M1.8, migration `047_evidence.sql`; module doc `docs/ENTITIES-AND-EVIDENCE.md`).**
Differences from §4–§5, all deliberate: `intel_documents` is **not** altered; new tables `doc_documents` (one row per
address without `#fragment`, matched by the SQL function `aip_url_key()`, with registry source, licence, collection
method, storage class, retrieval state) and **`doc_versions`** (each recorded retrieval, copied from the row that recorded
it: verification checks, incident sources, Register snapshots, crawler documents and versions) are filled by the sync;
`doc_passages` references a version rather than a content hash and records how the passage was located
(`located_by`). `ev_claims.method` is `source_field | keyword_rule | ai | human | imported_snapshot` (the last for snapshot
rows whose producing method is not recorded on the row). The claim-level verification dimensions of §6.1 are **columns
of `ev_claims`** (`source_accessibility`, `source_authority`, `retrieval`, `claim_support` + `claim_support_method`,
`quote_found` + `quote_found_basis`, `classification_confidence`, `human_review`), with the rule in `verification_basis`
and the existing labels verbatim in `native`; NULL means "not recorded". New column `value_in_text` keeps the
verification engine's deterministic `text_match` (the claimed value found in the text), which is not a quotation check.
Origin row, content hash, `superseded_at`/`superseded_by` and `legacy_missing_at` give the history. Claims come from
`intel_evidence` (902), `intel_source_checks` (one per check and per checked field), `im_sources` (492) and the Register
(one per entry and per coded field); `intel_evidence.retrieved_at` is the time the row was written, not a retrieval, and
is kept only in `native`. Record-level `ev_verification` (and the sealed `registry_verification`) remain M1.9. Backfill
is the idempotent job `evidence-sync`.

## 6. Verification dimensions (brief §7), and the mapping of existing vocabularies

### 6.1 Dimensions

```sql
CREATE TABLE ev_verification (
  id bigserial PRIMARY KEY,
  subject_type text NOT NULL, subject_id text NOT NULL,
  dimension text NOT NULL CHECK (dimension IN ('source_accessibility','source_authority','retrieval','claim_support',
                     'completeness','classification_confidence','human_review','current_status')),
  value text NOT NULL,             -- controlled per dimension (below)
  basis text,                      -- short machine-readable reason
  evidence jsonb,                  -- {check_ids:[…], claim_ids:[…], run_id}
  native_vocab text, native_value text,   -- the dataset's own label this row was derived from (kept verbatim)
  assessed_by text NOT NULL, method text NOT NULL CHECK (method IN ('program','ai_assisted','human')),
  assessed_at timestamptz NOT NULL DEFAULT now(),
  current boolean NOT NULL DEFAULT true);
CREATE UNIQUE INDEX ev_verification_current_idx ON ev_verification (subject_type, subject_id, dimension) WHERE current;
```

| Dimension | Values |
|---|---|
| source_accessibility | `retrieved` · `blocked` (robots/401/403/challenge/paywall) · `broken` (404/410/NXDOMAIN) · `error` · `not_attempted` · `not_collected_paid` |
| source_authority | `tier1_official_primary` · `tier2_igo` · `tier3_reputable_secondary` · `tier4_other` (host-based, from `tierOfLink`) |
| retrieval | `retrieved_and_read` · `retrieved_not_readable` (scanned PDF) · `retrieved_not_assessed` · `not_retrieved` |
| claim_support | `supported` · `partly_supported` · `not_stated` · `contradicted` · `not_assessed` |
| completeness | `complete` · `missing_required` · `missing_optional` (with field list in `basis`) |
| classification_confidence | `stated_by_source` · `extracted` · `keyword_rule` · `ai_suggested` · `human_confirmed` · `not_coded` |
| human_review | `individually_reviewed` · `bulk_published_no_individual_review` · `not_reviewed` · `rejected` |
| current_status | `confirmed_current_at:<date>` · `possibly_outdated` · `superseded` · `not_checked` |

Public display: each record page shows the dimensions as separate labelled lines (never a single score, never colour
alone). The **wording** of these public labels needs the owner's approval (migration-plan M1.9).

**Implemented (18 Nov 2026, M1.9, migration `048_verification_dimensions.sql`; `docs/VERIFICATION-DIMENSIONS.md`).**
Differences, all deliberate: rows exist for **published** records of the four public datasets only (`subject_type` ∈
intel_records, intel_institutions, im_cases, algo_systems); columns `basis` (the rule in words), `detail` (e.g. missing
fields), `native` (the dataset's labels, verbatim), `value_hash` (an unchanged derivation keeps its row) and
`superseded_at` instead of an `evidence` column; a CHECK constraint holds each dimension's vocabulary. Every dimension
also accepts `not_recorded`; `current_status` has the extra values `not_confirmed` (checked, status not confirmed) and
`stated_as_of:<date>` (the status as the source stated it on that date, not re-confirmed — Incident Map `status_as_of`,
Register last retrieval), so that "confirmed" is only used where a check confirmed it. The sealed
`registry_verification` table is not built (the Bias Registry's report coding is not one of the four datasets).
Incident Map source authority comes from the source **type** (court, regulator, official report, legislative record →
tier 1; study, press, NGO → 3; operator statement → 4). Register classification confidence is stored per record (the
weakest coded field), 9,821 × 8 rows, rather than a lazy view.

### 6.2 One authority scale

`authority_tier` 1–4 (host-based, the verification engine's existing scale) becomes the platform scale. The existing
scales are kept and mapped, not rewritten:

| Existing | Mapping to tier | Kept as |
|---|---|---|
| News `tier` 1 (primary/official or wire) / 2 / 3 | official hosts → 1, wires → 3, established newsroom → 3, specialist/discovery → 4 (computed from host, not from tier) | `news_sources.tier` (drives news ranking, unchanged) |
| Hub `grade` A (official) … E (other) | A→1, B→2, C/D→3, E→4 | `intel_evidence.grade`, `news_sources.grade` |
| Incident `evidence_grade` A/B/C | not an authority tier of one source: it grades the *case's* evidence base. Mapped to a case-level `source_authority` = best tier among its sources; the A/B/C grade stays the public grade | `im_cases.evidence_grade` (meaning unchanged) |
| Register `kind` of record | official_register/official_survey → tier 1 source; oversight_compendium → 1 or 2 per publisher; research_compilation/academic_repository → 3; commercial_ai_category/non_official_open_database → 3–4 | `algo_sources.kind` (meaning unchanged) |

### 6.3 Mapping per dataset (meanings unchanged)

**Law & Standards: `verification_outcome` (`api/src/intel/verify.ts`)** → dimensions, and the brief's §4.3 labels:

| Native outcome | Dimensions derived | Brief label (public, needs wording approval) |
|---|---|---|
| `verified_primary` | accessibility retrieved; authority tier1; retrieval read; claim_support supported (title, type, status); current_status confirmed_current_at(check date) | Verified against retrieved primary source |
| `verified_multiple` | retrieved; best tier 3; supported by ≥2 independent | Supported by secondary sources (two or more agree) |
| `partially_verified` | retrieved; tier1/2 or 2 sources; claim_support partly (existence yes, status/dates not) | Primary source identified; status not confirmed |
| `secondary_only` | retrieved; tier 3–4 only | Supported by secondary source |
| `contradicted` | claim_support contradicted | Conflicting source information |
| `outdated` | current_status superseded / possibly_outdated | Historical or superseded – needs confirmation |
| `access_blocked` | accessibility blocked | Not yet verified (source refused automated access) |
| `broken_link` | accessibility broken | Not yet verified (cited source no longer available) |
| `unable_to_verify` | claim_support not_stated | Not yet verified |
| no decision | not_assessed | Not yet verified |

The three confidences (existence, status, implementation) are kept on `intel_record_verifications` and copied as
`basis`. A bill can still never be more than `partially_verified` (rule kept in code and as a test).

**Law & Standards: `intel_records.verification` (human/automatic)** → `human_review`. Reconciliation of finding F1:
the 366 rows whose `verified_by = 'Snapshot 2026-11 publication'` map to `bulk_published_no_individual_review`;
`intel_records.verification` gains the value `bulk` (CHECK extended), and the 366 rows are corrected in a migration
that also writes a version row ("verification label corrected: bulk publication of the 2026-11 snapshot, not an
individual review") — no other field changes.

**Law & Standards: legal status** → brief's ten unambiguous statuses, via a mapping column, not a rewrite:

Legal statuses (`LEGAL_STATUSES`, `api/src/intel/taxonomy.ts:39`, 14 values) and policy/agreement statuses map as
follows (the native value is kept; the brief status is a derived column `legal_status_brief`):

| Native value (kind) | Brief legal status |
|---|---|
| `in_force`, `partially_applicable`, `fully_applicable`, `amended` (legal) | In force (qualifier: partially applicable / amended, with an `AMENDS` relationship) |
| `adopted`, `published` (legal) | Adopted, not in force — **only if** no `in_force_on` ≤ today; otherwise a review task |
| `announced`, `under_consultation`, `drafted`, `introduced`, `under_review` (legal) | Draft / proposal |
| `repealed` | Repealed |
| `superseded` (legal, policy, agreement) | Superseded |
| `withdrawn` | Withdrawn |
| `expired` (policy; legal via `ends_on`) | Expired |
| any status with `kind = 'policy'` (`announced`, `in_preparation`, `adopted`, `being_implemented`, `completed` …) | Strategy / policy (with its own status shown) |
| `subtype` guidance / code_of_practice | Guidance |
| `subtype = 'standard'` | Standard |
| `kind = 'agreement'` statuses (`negotiation`, `open_for_signature`, `in_force`, …) | kept as agreement statuses; "In force" / "Draft / proposal" by the same rules |

In the preview database the legal and policy statuses in use are adopted 191, in_force 88, drafted 46,
in_preparation 20, partially_applicable 12, withdrawn 3, repealed 2, expired 2, null 2.

Ambiguous rows (e.g. `adopted` with a past `in_force_on`) become review tasks; nothing is relabelled silently.

**Algorithm Register: `*_basis`** (`source_field` / `rule` / `not_coded`) → `classification_confidence`
(`stated_by_source` / `keyword_rule` / `not_coded`). The values `extracted`, `ai_suggested`, `human_confirmed` are added
to the CHECK for future use. `kind` → `source_authority` of the entry's source (above). A Register entry's
`human_review` is `not_reviewed` unless an editor confirms it (no change to public wording today: entries describe what
public bodies declare).

**Incident Map** — `legal_status` (13 values) and `status_group` (established / alleged_or_pending / reported /
not_upheld) are **procedural status**, not verification; they stay exactly as they are and map to `current_status`
only via `status_as_of` (dated). `evidence_grade` A/B/C stays the public grade. Derived dimensions: accessibility from
`im_sources.ok`/`last_checked` (today: `not_attempted` for all 492); `human_review` = `individually_reviewed` when
`published_by` is a person, `bulk_published_no_individual_review` when `published_by='import (preview)'` (184 rows in
the preview database; production imports never publish).

**Bias Registry** — `report_coding.verification` (unverified / plausible / corroborated / verified / not_credible) is
an *internal analyst coding of a confidential report*. It maps to internal-only `claim_support` + `human_review` rows
written to a **separate, sealed table** `registry_verification` (same shape) so that report-level data never enter the
shared `ev_verification` table, the search index or Ask.

**News** — grounding checks (`news_stories.quality`, `claims`) → `claim_support` per article; approval →
`human_review`.

## 7. Publication states

One vocabulary for "can the public see this", added next to each dataset's own workflow state:

| `pub_state` | Meaning | Public API |
|---|---|---|
| `internal` | candidate, draft, in review, held, rejected | never |
| `scheduled` | approved, waiting for its time | never |
| `published` | public | yes |
| `withdrawn` | was public, removed with a reason (public change-log line where the dataset has one) | 404 / listed in changes |
| `archived` | historical, kept read-only | per dataset (e.g. Register withdrawn entries readable by id) |

Mapping (a generated column or a view per dataset; native states untouched): `intel_records.state` published→published,
archived→archived, others→internal; `im_cases.state` published→published, unpublished→withdrawn, others→internal;
`algo_systems` hidden_at not null→withdrawn, withdrawn_at not null→archived, else published; `news_stories.status`
published→published, scheduled→scheduled, archived→archived, else internal; `newsletter_editions.status`
distributed→published; `research_outputs.published_at` not null and classification public→published; reports
→ always internal (only aggregates are published).

A `pub_events` table records each transition (subject, from, to, actor, reason, at) and feeds the dataset change logs.

**Implemented (18 Nov 2026, M1.11, migration `049_record_versions.sql`; `docs/RECORD-VERSIONS.md`).** The owner's brief of
18 Nov names the shared vocabulary **draft, in_review, published, unpublished, withdrawn, archived**; it replaces the
table above (`internal` split into draft / in_review; `scheduled` not used by the four datasets; `unpublished` added).
Mapping (SQL function `aip_pub_state`, view `pub_states`; native columns unchanged): Law & Standards records and
institutions discovered…classified → draft, awaiting_verification/verified → in_review, published → published,
archived/rejected → archived, deleted → withdrawn if it had been published, else archived; Incident Map candidate →
draft, in_review (also held) → in_review, published, unpublished, rejected → archived; Register hidden → unpublished,
withdrawn by its source → archived, else published. News, Weekly and research outputs are not mapped yet.

## 8. Versioning, review workflow and relationships

### 8.1 Record versions

Keep `intel_record_versions` (pattern: full snapshot + field diff + reason + actor + evidence ids). Generalise as
`rec_versions` (subject_type, subject_id, version, snapshot jsonb, changes jsonb, reason, actor, review_task_id,
at, UNIQUE(subject_type, subject_id, version)). Existing per-dataset history tables (`im_history`, `algo_changes`,
`news_story_versions`, `newsletter_versions`, `experiment_amendments`) stay; new datasets use `rec_versions` directly;
Law DB versions are exposed through a view.

**Implemented (M1.11).** `rec_versions` (snapshot without volatile columns, `changes` as `{field: {from, to}}`, content
hash, `pub_state` and `native_state` at the version, `changed_by`, `reason`, `origin`; no `review_task_id` yet) for the
four datasets; written by hooks called after the existing write functions (not rewritten) and by the job
`versions-sync` (version 1 backfill; changes made without a hook recorded as "unattributed"). `intel_record_versions`
keeps its own numbering and is not exposed through a view yet.

### 8.2 Review workflow

```sql
CREATE TABLE rev_tasks (
  id bigserial PRIMARY KEY, dataset text NOT NULL, subject_type text NOT NULL, subject_id text,
  kind text NOT NULL,             -- new_record, update, status_change, duplicate, relationship, correction, source_trust, entity_match, org_response
  automation_class char(1) NOT NULL CHECK (automation_class IN ('A','B','C')),
  priority smallint NOT NULL DEFAULT 5, risk text NOT NULL DEFAULT 'normal' CHECK (risk IN ('low','normal','high')),
  reasons text[] NOT NULL DEFAULT '{}', proposal jsonb, previous jsonb, ai_operation_id bigint,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open','assigned','deferred','needs_evidence','escalated','approved','rejected','merged','superseded')),
  assignee text, due_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), legacy_table text, legacy_id text);
CREATE INDEX rev_tasks_queue_idx ON rev_tasks (state, priority, created_at);
CREATE TABLE rev_decisions (id bigserial PRIMARY KEY, task_id bigint NOT NULL REFERENCES rev_tasks(id), decision text NOT NULL,
  note text, edited_fields jsonb, actor text NOT NULL, role text NOT NULL, at timestamptz NOT NULL DEFAULT now());
```

Existing queues (`intel_proposals` pending 23, `im_cases` in_review/candidate, `im_candidates`, `news_stories`
awaiting_verification, `newsletter_editions` awaiting_approval, `intel_source_suggestions`) are mirrored into `rev_tasks`
by a sync job with `legacy_table/legacy_id`, and decisions taken in the unified workspace call the module's existing
decision function (e.g. `applyProposal`, Incident Map `publish`), so each module's rules keep applying.

**Implemented (18 Nov 2026, M1.12 read view, migration `053_review_tasks.sql`; `docs/REVIEW-TASKS.md`).** `rev_tasks`
with `queue`, `dataset`, `area` (the admin area whose roles see it), `admin_only`, `kind`, `title`, `item_count`
(count-only tasks: the Bias Registry), `automation_class`, `priority` 1–9, `risk`, `reasons`, `state` (open, assigned,
deferred, needs_evidence, resolved), `native_state`, `assignee`, `link` (the existing admin screen), `opened_at`,
`legacy_table/legacy_id`, `content_hash`. Mirrored queues: the ones listed above plus Incident Map intake candidates,
entity duplicate-review items, Bias Registry reports awaiting triage (count only), Advisory approvals and independence
holds, Research Lab approvals. `rev_decisions` and the decisions themselves come with M6.2.

### 8.3 Typed relationships with evidence

```sql
CREATE TABLE rel_relationships (
  id bigserial PRIMARY KEY,
  from_id text NOT NULL REFERENCES ent_entities(id), to_id text NOT NULL REFERENCES ent_entities(id),
  type text NOT NULL CHECK (type IN ('USES','PROVIDES','PUBLISHED','ASSOCIATED_WITH','ADDRESSED_BY','REGULATES','APPLIES_TO',
        'HAS_ASSESSMENT','HAS_EVALUATION','AWARDED','INVESTIGATES','RELATES_TO','APPLIES_IN',
        'AMENDS','IMPLEMENTS','REPLACES','SUPERSEDES','ENFORCES','INTERPRETS')),   -- last row: legal types from intel_relationships
  valid_from text, valid_to text,
  state text NOT NULL DEFAULT 'proposed' CHECK (state IN ('proposed','confirmed','rejected','retired')),
  method text NOT NULL, ai_operation_id bigint, confidence text,
  created_by text NOT NULL, confirmed_by text, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_id <> to_id));
CREATE UNIQUE INDEX rel_relationships_uniq ON rel_relationships (from_id, to_id, type, coalesce(valid_from, ''));
CREATE TABLE rel_evidence (relationship_id bigint NOT NULL REFERENCES rel_relationships(id) ON DELETE CASCADE,
  claim_id bigint NOT NULL REFERENCES ev_claims(id), PRIMARY KEY (relationship_id, claim_id));
```

Rule: the public explorer shows only `confirmed` relationships with at least one `rel_evidence` row. Co-mention never
creates a relationship (a test asserts that a candidate generated from co-occurrence alone has `state='proposed'`).
`intel_relationships` (0 rows) and `intel_record_institutions` (0) migrate into this table.

### 8.4 Register: source-level entries plus canonical systems

`algo_systems` rows remain the source-level entries (preserving original records and language). Canonical systems
are `ent_entities` of type `SYS` linked to entries by `ent_identifiers (scheme='register:<source_id>', value=
source_record_id)`. Clusters are proposed by `ent_match_candidates` (same body+name across sources — today's
`possible_duplicate_of` gives 2 — plus trigram similarity of name/body/supplier and same URL) and confirmed by a
reviewer. Public pages keep showing entries; a canonical system page lists its entries with their sources.

## 9. Proposed SQL table list (new)

| # | Table | Key columns | Indexes |
|---|---|---|---|
| 9.1 | `ent_entities`, `ent_aliases`, `ent_identifiers`, `ent_match_candidates` | §2 | type+country; trigram on folded name/alias; (scheme,value) PK |
| 9.2 | `src_sources`, `src_attempts`, `src_suggestions` | §3 | due (enabled,next_run_at); legacy unique |
| 9.3 | `doc_passages` (+ columns on `intel_documents`, view `doc_documents`) | §4 | (document_id, version_hash, ordinal) |
| 9.4 | `ev_claims` | §5 | (subject_type, subject_id, field) |
| 9.5 | `ev_verification`, sealed `registry_verification` | §6 | partial unique on current |
| 9.6 | `rel_relationships`, `rel_evidence` | §8.3 | (from_id,type), (to_id,type) |
| 9.7 | `rec_versions`, `pub_events` | §8.1, §7 | (subject_type, subject_id, version) |
| 9.8 | `rev_tasks`, `rev_decisions` | §8.2 | (state, priority, created_at); (assignee, state) |
| 9.9 | `ds_datasets` (id, name, description, methodology_md, coverage_md, limitations_md, licence, update_policy, citation, version, last_updated, contact, public) and `ds_snapshots` (dataset, version, created_at, file paths, row counts, checksum). **Implemented** in `042_datasets.sql` (M1.4; `docs/DATASETS.md`): texts are plain columns, `methodology_url` links the existing methodology page, version and record counts are read live, a CHECK keeps planned datasets non-public | | |
| 9.10 | `search_index` (subject_type, subject_id, dataset, title, snippet, country, year, facets jsonb, url, tsv tsvector, name_fold text, updated_at; PK (subject_type, subject_id)) | §target 6 | GIN tsv; GIN trigram name_fold; (dataset, country) |
| 9.11 | `ai_operations` (id, task, provider, model, prompt_name, prompt_version, input_ref, output jsonb, output_hash, ok, cost_usd, ai_run_id → `ai_runs`, created_at) | §automation 6 | (task, created_at) |
| 9.12 | `aud_log` (hash-chained; see security doc) | | (at), (actor_id) |
| 9.13 | `cfg_secrets` (name PK, ciphertext, key_version, last4, set_by, set_at) | | |
| 9.14 | `perm_roles`, `perm_role_permissions`, `perm_user_roles` | security doc | |
| 9.15 | `notif_outbox` (channel, recipient_ref, template, payload, state, attempts, next_attempt_at) | | (state, next_attempt_at) |
| 9.16 | `search_synonyms` (term, language, expansions[]) | | |

Required extensions: `pg_trgm` (new), `pgvector` (existing, optional), `pgcrypto` not needed (`gen_random_uuid()` is
core in PG13+). PGlite test setup must load `pg_trgm` (`@electric-sql/pglite/contrib/pg_trgm`) via the `extensions`
option in `api/src/db-pglite.ts`.

## 10. Dataset-specific tables

Common columns on **every** dataset record table (brief §4 "common to all", §20): `id` (public stable id),
`entity_id` (→ `ent_entities`), `pub_state`, workflow `state`, `last_checked_at`, `next_review_at`, `reviewer`,
`record_version`, `source_version` (content hash of the main source at last check), `created_at`, `updated_at`,
`method_note`. Sources/evidence via `ev_claims`; verification via `ev_verification`.

### 10.1 Existing datasets (columns to add; nothing removed)

| Dataset | Table(s) | Add |
|---|---|---|
| Incident Map | `im_cases`, `im_sources`, … | `entity_id`, `region`/`city` (split from `place`), `investigation_date`, `court_or_regulator_entity`, `proceeding`, `organisation_response` (+ `organisation_response_at`; `subject_position` stays), `secondary_sources` via `im_sources.type`, `reviewer`, `next_review_at`, `last_checked_at`, `pub_state` (generated) |
| Bias Registry | `reports`, `report_coding` | `language_detected`, `spam_score`, `retention_reminder_at`; nothing shared |
| Law & Standards | `intel_records`, `intel_provisions`, `intel_milestones` | `entity_id`, `legal_status_brief` (mapped, §6.3), `english_title`/`original_title` (exist), `repealed_on`, `amendment_of`, `next_review_at`, `reviewer`; provisions gain `in_force_on`/`applicable_on` (provision-level dates); `intel_record_change_proposals` = `rev_tasks` kind `update` |
| Algorithm Register | `algo_systems`, `algo_sources` | `entity_id` (canonical system), `supplier_entity_id`, `authority_entity_id`, `procurement_ref`, `retired_on`, basis values extended; `algo_sources.registry_id` |
| Registry reports (aggregates) | `registry_pulse` | none |

### 10.2 New observatories (brief §4, fields abbreviated to the columns that need structure; free text in `notes`)

| # | Table | Key columns |
|---|---|---|
| 5 | `ia_assessments` | id `IA-…`, entity_id, system_entity_id, authority_entity_id, country, jurisdiction, type (aia, fria, dpia_ai, equality, human_rights, public_sector_risk, conformity, independent_audit, accountability_report), assessment_date, publication_date, author, independent_reviewer, legal_framework_entity_id, risks_assessed text[], affected_groups text[], consultation, mitigation, human_oversight, monitoring, public_availability, document_url, document_id |
| 6 | `pr_tenders`, `pr_contracts`, `pr_parties` | tenders: id `PR-…`, notice_id, portal_source_id, country, authority_entity_id, title, description, category (cpv codes text[]), method, tender_status, published_on, deadline; contracts: contract_id, tender_id, supplier_entity_id, value, currency, award_date, duration, renewal, contract_status, purpose, sector, clauses jsonb (oversight/audit/transparency/data_protection/accountability: disclosed yes/no/not_stated + quote claim id); parties: role (supplier, subcontractor, lead) — "tender ≠ award ≠ deployment" enforced by separate tables and states |
| 7 | `evo_evaluations`, `evo_results` | evaluations: id `EV-…`, system_entity_id, model_entity_id, developer_entity_id, evaluator_entity_id, publication_entity_id, published_on, conducted_from/to, model_version, system_version, type, benchmark, methodology, sample, population, task, groups, category (bias_fairness, disparate_performance, robustness, explainability, safety, privacy, reliability, accessibility, human_oversight, sector_performance), main_findings, limitations, uncertainty, replication; results: metric, value, unit, group, context — comparisons only within the same metric+task+population (check constraint in code) |
| 8 | `enf_actions`, `enf_events` | actions: id `EN-…`, title, jurisdiction, authority_entity_id, respondent_entity_id, system_entity_id, legal_framework_entity_ids text[], alleged_violation, opened_on, decided_on, procedural_status (investigation, complaint, preliminary_finding, final_decision, under_appeal, overturned, settled, closed), outcome, sanction_amount, sanction_currency, remedy, appeal_status, final_status, official_decision_url; events: dated procedural steps. Link to incidents via `rel_relationships` (INVESTIGATES / ADDRESSED_BY), not merged | **Implemented 18 Nov 2026 (M3.1, migration 067; `docs/ENFORCEMENT.md`)** on the shared scaffold (M3.0, migration 066; `docs/OBSERVATORY-SCAFFOLD.md`): common columns in `obs_records`, events in the shared `obs_events` (no `enf_events`), incident links in `obs_links` until `rel_relationships` (M5.1); `closed` is `closed_without_finding`; a separate `finding` column with constraints keeps investigation ≠ finding; `status_as_of`, `respondent_position`, `case_reference`, `action_type`, `sanction_type` added |
| 9 | `acc_mechanisms` | id `AM-…`, country, jurisdiction, institution_entity_id, legal_basis_entity_id, type (explanation, human_review, admin_appeal, judicial_appeal, complaint, ombuds, equality_body, dpa_complaint, compensation, public_reporting, access_to_information, transparency_obligation), eligible_persons, sectors, procedure, time_limits, human_review, appeal_rights, remedy_types, languages, accessibility, public_guidance_url, evidence_level (formal_right, documented_procedure, observed_implementation), last_verified_at |
| 10 | `gov_indicators`, `gov_indicator_versions`, `gov_observations` | indicators: code, dimension, concept, operational_definition, unit, source, coding_rules, evidence_requirements, missing_data_rule, update_frequency, limitations, layer (de_jure, institutional_capacity, de_facto), methodology_state (draft, approved_by_researchers); observations: indicator_version, country, period, value, value_text, evidence claim ids, coder, reviewed_by. **No composite index table** until a methodology is approved (class C) |
| 11 | `std_standards`, `std_adoptions` | standards: id `ST-…`, standard_entity_id, body_entity_id, number, version, publication_date, status; adoptions: jurisdiction, legal_recognition (referenced_in_law, harmonised, voluntary_guidance, procurement_requirement), referencing_law_entity_id, implementation_guidance_url, public_sector_application, conformity_refs, evidence. Copyright: only metadata and short quotations, never standard text unless licensed |

### 10.3 The observatory scaffold (implemented 18 Nov 2026, M3.0, migration 066)

The "common columns on every dataset record table" above live in ONE shared table, `obs_records` (id with prefix,
dataset, record type, state and generated `pub_state`, provenance with `created_by_kind` person/system, reviewer,
reviewed/last checked/next review, record and source version, method note, approval and publication by staff account,
edited fields), with `obs_sources` (→ `doc_documents`, `src_sources`), `obs_events`, `obs_links`, `obs_history`,
`obs_changes` and `obs_dataset_sources`. Each observatory adds only its own table (`id` references `obs_records`). The
publication rule is a constraint (`obs_published_by_a_person`). The shared layers accept the observatory record types:
`rec_versions` and `ev_verification` subject types, `aip_pub_state` (generic branch) and `pub_states`, `search_documents`
(views `obs_search_source`/`obs_search_rows`, trigger), `reader_downloads.database`, the review list (one queue per
observatory), the quality report, dataset counts. Entity mentions of observatory records are written by the record
functions (`ent_mentions`, roles authority/respondent/ai_system); the entities and verification syncs reconcile only
their own record types. Details: `docs/OBSERVATORY-SCAFFOLD.md`.

## 11. Migration of populated tables (backward compatible, no data loss)

| Populated table (preview rows) | Strategy | Reconciliation |
|---|---|---|
| `intel_records` (366), `intel_institutions` (149) | add columns; create `ent_entities` (LAW/AUTH/ORG) with `dataset_ref`; correct `verification` for the 366 bulk-published rows (F1) with a version row each | count of records = count of LAW/policy entities with dataset_ref; every correction has a version row |
| `intel_evidence` (902) | copy to `ev_claims` (`imported_snapshot`) keeping ids in `legacy_id`; old table stays readable | per-record claim count equality |
| `intel_source_checks` (1,033), `intel_record_verifications` (1,172) | untouched; derive `ev_verification` rows (`native_vocab='hub.verification_outcome'`) | one current `claim_support` row per verified record |
| `intel_proposals` (538) | mirror 23 pending into `rev_tasks` | pending count equal |
| `algo_systems` (9,821), `algo_sources` (77) | add columns; `src_sources` rows for 77 sources; derive `classification_confidence` rows lazily (view, not 9,821×4 rows) | — |
| `im_cases` (185), `im_sources` (492) | add columns; entities for deployers/developers as `candidate`; claims from sources | per-case source count equality |
| `news_sources` (seeded at runtime), `im_feeds` (19) | `src_sources` + `registry_id` | every legacy row has a registry row |
| `countries` (199) | CTRY entities (one-to-one, id kept in `ent_identifiers` scheme `iso3166`) | 199 = 199 |
| `staff_users`, `admin_audit` | roles mapped (§security); `admin_audit` kept as is; new events go to `aud_log`, a view unions both | — |

General rules: every migration is additive (`ADD COLUMN … NULL`, new tables, views); backfills run as **jobs**
(idempotent, resumable, batched) rather than inside the migration, so start-up migrations stay fast on Supabase; a
reconciliation job writes counts to `job_runs.stats` and fails loudly on mismatch; old columns are dropped only in a
later, separate milestone after the owner has seen one month of reconciled operation. Rollback for each milestone =
stop writing the new tables (feature flag in `settings`), the old paths are still intact.
