# Knowledge Engine (aipolicy 2.0, Phase 2: WP2.1, WP2.2, WP2.4)

**Date:** 30 November 2026 · **Spec:** aipolicy 2.0 Pillar 1 (common data architecture), Pillar 3 (Knowledge Engine:
entity resolution, duplicate detection, provenance, knowledge graph, data quality), Part VIII (evidence vs reporting vs AI
interpretation), Part IX (architecture). **Audit:** `docs/architecture/AIPOLICY-2.0-AUDIT.md` §7, §12 (WP2.1, WP2.2, WP2.4).

**No AI anywhere in this layer.** Every value comes from a fixed, written rule over data the platform already stores.
The Bias Registry is never part of it (confidential reports). Nothing here is shown on the public website yet: the API
labels are **draft wording** (`wording: "draft"`); the site uses none of them before the owner approves.

---

## 1. What was built, in plain words

1. **One shape for every record** (`ke_records`): a read-only view over the five storage families — Law & Standards
   (records and institutions), AI Incident Map, Algorithm Register, the five observatories on the shared scaffold, and
   Governance Implementation observations — with the Pillar 1 common fields under one set of names. Nothing is copied;
   the original tables stay the only source of truth.
2. **An evidence class for every record**, one of the six Pillar 3 classes, derived by one rule from verification values
   the platform already keeps. A record no rule can classify is "not classified" — never a guess.
3. **A knowledge graph** of entities (countries, governments, regulators, organisations, companies, laws, standards,
   risks, technologies …) and records, joined by edges that either (a) repeat what a published record says in its own
   fields ("stated"), or (b) a person confirmed ("confirmed"). Proposals never appear. Every edge carries its provenance.
4. **Duplicates across databases**: the existing duplicate engine now also compares records of different databases.
   A person decides each pair; records of two databases are never merged.
5. **An admin page** (Settings → Sources & data quality → Knowledge Engine) with live figures and the duplicate queue.

## 2. Common record layer (WP2.1) — migration 286

| Object | What it is |
|---|---|
| `ke_evidence_classes` | The six classes with definition and rule (a table, so wording can change without touching a rule). |
| `aip_ke_evidence_class(authority, review, support, classification, research, submission)` | The rule (SQL, immutable). Mirrored in `api/src/modules/knowledge/records.ts` `evidenceClassOf`; the test checks both agree on all 3,600 input combinations. |
| `ke_public_records` | The public filter of every family in one place (same filters as the public routes and `GET /v1/datasets`). |
| `ke_records` | The unified view (columns in the migration header). |

**Field mapping** follows audit §7 and is served at `GET /v1/records/meta` (`FIELD_MAP`). Highlights: Register
`jurisdiction` → country; Register `public_body` → responsible institution, `developer` → organisation; observatory
institution/organisation/dates come from each dataset's own table (authority, institution, evaluator, adopting body;
respondent, developer/deployer, organisation, author); source address = the source that establishes the record.

**Evidence classes** (first matching rule wins):

| Class | Rule (inputs: `ev_verification` dimensions, migration 048; dataset labels where no dimension rows exist yet) |
|---|---|
| Unverified submission | the record came from a submission and no person reviewed it individually |
| Verified | human review = individually reviewed **and** claim-to-source support = supported |
| AI-generated interpretation | classification = AI-suggested **and** support is neither supported nor partly supported **and** not individually reviewed |
| Research finding | the sources that establish the record are research publications, no official source |
| Official, not independently verified | best source authority tier 1 (official primary) or tier 2 (intergovernmental) |
| Secondary reporting | best source authority tier 3 or tier 4 |
| (not classified) | none of the above can be decided from what is recorded |

Fallbacks (records without dimension rows, i.e. not yet published): Law & Standards evidence grade A→tier 1, B→2,
C/D→3, E→4 and the verification outcome → support (the same mapping as `verification.ts`); Incident Map source types →
tier (same as `verification.ts`); observatory sources → the registered source's authority tier; Governance observations:
the authority of the Law & Standards record at the same address, a person's confirmation = individually reviewed.

**History** is not copied: `GET /v1/records/{dataset}/{id}/meta` reports the stored versions (`rec_versions` for Law &
Standards, Incident Map and Register; `obs_history`/`obs_changes` for observatories; Governance observations are one row
per coded value).

## 3. Knowledge graph (WP2.2) — migrations 287, 288

**Entity types** (`ent_types`, replaces the CHECK list of migration 046 by a foreign key; the 13 existing codes are
unchanged): added GOV, REG, IO, RINST, PERS, RISK, POL, TECH. **Relation types** (`rel_types`, `in_brief = false`; the
brief's 13 are unchanged): DEVELOPED_BY, RELEASED, EVALUATED_BY, ADDRESSES_RISK, DOCUMENTS_HARM, USES_TECHNOLOGY,
DERIVED_FROM, DESCRIBED_BY (migration 287), SAME_SUBJECT (289). `rel_end_types` gains `gov_observations`.

**Categories** (`ke_categories`; rule per node in view `ke_nodes`): the 17 Pillar 3 kinds (countries, governments,
regulators, international organisations, companies, AI models, research institutions, researchers, publications,
legislation, standards, incidents, enforcement decisions, AI systems, risks, policies, technologies) plus three the data
needs (other organisations; impact assessments and evaluations; implementation evidence and indicators). Regulators =
REG entities, any entity named as the authority of an enforcement record or as a regulatory accountability body, and Law
& Standards institutions recorded with supervisory or enforcement powers ("yes") or a regulator type. International
organisations = IO, and bodies whose country is EU or INT.

**Stated edges** (`ke_edges`; rules version 1; `api/src/modules/knowledge/graph.ts`):

| Rule | Edge | From |
|---|---|---|
| `record_country`, `record_other_country` | record APPLIES_IN country | the record's country / other countries, matched by `aipolicy:country` identifier |
| `mention` | entity USES / PROVIDES / ISSUED / PUBLISHED / RESPONSIBLE_FOR / IMPLEMENTS record; record APPLIES_IN / APPLIES_TO entity | resolved `ent_mentions` (ambiguous and "not a name" mentions are never linked) |
| `entity_field` | INVESTIGATES, APPLIES_TO, APPLIES, ASSESSES, EVALUATES, EVALUATED_BY, PROVIDES, PUBLISHED, IMPLEMENTS | entity-id columns of the observatory tables and `im_cases.authority_entity_id` (none filled in the current data) |
| `responsible_institution` | institution RESPONSIBLE_FOR Law & Standards record | `intel_records.institution_id` |
| `origin_ref` | observatory record DERIVED_FROM source record | `obs_records.origin` + `origin_ref` |
| `dataset_ref` | entity DESCRIBED_BY record | `ent_entities.dataset_ref` |
| `harm_type` | case DOCUMENTS_HARM risk | `im_cases.harm_types` (RISK entities from the Incident Map codebook) |
| `technology` | entry USES_TECHNOLOGY technology | `algo_systems.technology` **only** where the register states it (`source_field`, `human_confirmed`); keyword-rule codes are not used |

Each edge records: the record that states it, the field, the value as written, how it was matched, the record's source
address, the rule and version, first and last seen. The sync is idempotent (second run: nothing created or gone) and
deterministic (content hash shown in the admin page); an edge whose field no longer states it is marked gone (kept) and
comes back if stated again. Co-mention is not an edge: two records naming the same organisation meet at its node.
Not used on purpose: Law & Standards `technologies` (AI-suggested classification, not confirmed).

**Confirmed edges** are read live from `rel_all` (status confirmed only): obs_links, rel_relationships (incl. the
cross-database decisions), dd_links, Law & Standards relationships.

**Publication** is decided at read time, so it follows the databases at once: a stated edge is public only when the
record that states it and its other end are public (entity: not merged or rejected); a confirmed edge only when both ends
are public; an entity is public as a country or as the end of a public edge. `ent_entities.pub_state` is not changed.

**Public API** (`api/src/routes/graph.ts`, `records.ts`; OpenAPI 1.9.0, `docs/API.md`):
`GET /v1/graph/meta`, `/v1/graph/entities`, `/v1/graph/entities/{id}` (404 `merged` + `moved_to`),
`/v1/graph/records/{type}/{id}`, `GET /v1/records/meta`, `/v1/records/{dataset}/{id}/meta`. Edges with the same relation,
direction and other end are one edge with every provenance. Ordered by relation and name; never a score or ranking.

## 4. Provenance and duplicates across databases (WP2.4) — migration 289

`api/src/modules/dedup/cross.ts` runs the engine's own loaders and scoring (`engine.ts`, new option `cross`) over all
databases and keeps pairs of two different databases, with two adjustments (both visible in the reasons): the "kind of
record" rule is not applied, and organisations compare by canonical entity whatever role each record gives it. A pair
where one record was compiled from the other is never proposed (DERIVED_FROM edge instead); two records compiled from
the same third record get the informational reason `same_origin`.

Decisions (`ke_cross_candidates`; the database refuses a decision without a staff account and reason): **same** →
confirmed SAME_SUBJECT relationship; **related** → confirmed RELATES_TO; **different** → remembered; **defer**. Each
decision also writes `rel_evidence`, `rel_decisions` (append-only), `dd_decisions` (`subject_type 'ke_cross'`) and the
admin activity log. Records are never merged across databases. Review queue: `rev_tasks` queue `cross_duplicate`
(area sources; link `#/knowledge-engine/cross/<id>`). Record changes stay where they were already kept (record versions,
observatory history); this layer changes no record.

## 5. Admin page

Settings → Sources & data quality → **Knowledge Engine** (`#/knowledge-engine`; API `/admin/api/knowledge`, area
`sources`): public records per database and evidence class (all records in brackets), public records without a source
address or last-verified date, graph nodes per category and edges per relation (public; stated vs confirmed), relationship
proposals still waiting, the runs, and the cross-database queue with a side-by-side page to decide each pair (edit right
of both databases). "Run now": administrators. The demo build shows clearly marked sample figures (`admin/src/demo-knowledge.js`).

## 6. Running it, and the hand-over

- CLI: `npm run knowledge:sync` (vocabulary entities, stated edges, cross-database pairs); admin "Run now".
- **Not yet scheduled**: `api/src/worker.ts` belongs to another engineer / WP4.1. Hand-over patch: a daily job calling
  `runKnowledgeSync(db, 'knowledge-sync')` from `api/src/jobs/knowledge-sync.ts` after `entities-sync`, `dedup` and
  `relationships`; and a stage in the Mode B monthly cycle (WP4.2) after the database refreshes.
- Rollback: each migration header lists its rollback (views and new tables drop; the entity type FK can be turned back
  into the CHECK list while no entity of a new type exists).

## 7. Figures on the corrected database copy (`pg-final-v4`, 30 Nov 2026)

Run on a copy (the original was never written). Sync: 2.97 s graph, 1.07 s duplicates; second run created nothing.

- **Records** in the layer: 11,149 (public 10,857). Public by evidence class: official, not independently verified
  8,211; secondary reporting 2,445; AI-generated interpretation 138 (95 Law & Standards records, 43 institutions: AI-researched,
  no supporting source check); research finding 1; verified 2; not classified 60 (Governance observations whose source
  authority is not recorded); unverified submission 0 (no submission path feeds these tables today).
- **Entities**: 5,718 (18 new vocabulary entities: 10 risks, 8 technologies); public 5,623.
- **Stated edges**: 33,231 current (APPLIES_IN 14,058; USES 10,034; USES_TECHNOLOGY 4,363; PROVIDES 3,215;
  DERIVED_FROM 473; DOCUMENTS_HARM 331; DESCRIBED_BY 309; PUBLISHED 273; APPLIES_TO 133; IMPLEMENTS 40;
  RESPONSIBLE_FOR 2). Public: 32,604.
- **Confirmed edges**: 0 (all 572 relationships in `rel_all` are still proposals awaiting a person).
- **Duplicates across databases**: 10 open pairs (all Evaluations ↔ Impact Assessments compiled from the same Register
  entry and citing the same document, score 0.88–1.0); 234 pairs skipped as known origins.

## Addendum (1 Dec 2026): the dividing rule and Law & Standards
Governance instruments live in a database once (owner decision; `docs/OBSERVATORIES.md` §29, migration 355). Two Law &
Standards subtypes were added (kind legal): `export_control` (export-control rule or listing: AI chips, chip-making equipment,
model weights) and `chip_policy` (chip subsidy or industrial-policy act). Legal compute thresholds are values of the AI Law
Provision Matrix's threshold provision (`lpm_threshold_values`), attached to Law & Standards records. The Knowledge Engine
reads these records like every other Law & Standards record; the observatories read them only through views.
