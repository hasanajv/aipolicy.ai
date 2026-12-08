# AI Geopolitics & Strategic Intelligence Observatory — tracker codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · observatory key `ai-geopolitics` · catalogue id `ai-geopolitics-observatory` (status `in_development`, not yet listed in the public catalogue) · stage `active`.

Machine-readable: [`json/observatory-ai-geopolitics.json`](json/observatory-ai-geopolitics.json). Source of truth: `api/src/modules/observatories/trackers/` (`registry.ts`, `safety-geopolitics.ts`, `risk-socioeconomic.ts`, `types.ts`, `query.ts`). Shared conventions: [COMMON.md](COMMON.md).

## 1. Purpose and scope

DRAFT — How states compete and cooperate on AI: the thresholds their laws set and their export controls and chip policy.

An observatory is a monitoring service with its own sources and trackers ("what is changing, what does it mean"); it is not a database. Under the dividing rule (owner decision of 1 Dec 2026), a legal or official governance instrument lives in a database once; an observatory shows it only as a view that links back. A tracker is **defined, not programmed**: it reads one record type of the shared scaffold (or, for a database view, an SQL view), with a written scope rule, fields with codebooks, filters, sorts, charts and notes. No AI is used anywhere in a tracker; ordering is never a ranking (`trackers/types.ts`).

Datasets this observatory shows (Target Registry): [`research-publications`](research-publications.md), [`strategic-measures`](strategic-measures.md).

## 2. Trackers

| Tracker | Reads | View | Scope (in words) |
|---|---|---|---|
| [Compute & capability thresholds in law](#tracker-thresholds) | `law-and-standards` / `obsv_ls_thresholds` | table | Threshold values of the AI Law Provision Matrix (provision "threshold for the most capable models"), attached to Law & Standards records; shown publicly once a person published the value and its record. |
| [Export controls & chip policy](#tracker-export_controls) | `law-and-standards` / `obsv_ls_export_controls` | table | Law & Standards records of the subtypes export_control and chip_policy (and their candidates in the Law & Standards intake); shown publicly once a person published the record. |

<a id="tracker-thresholds"></a>
### Tracker: Compute & capability thresholds in law (`thresholds`)

DRAFT — Thresholds written in law, regulation, executive orders or official guidance that trigger obligations — training compute, computing capacity, users, revenue — with the value as written, what it triggers, the article and the status. A view of the Global AI Law & Standards Database (the threshold provision of the AI Law Provision Matrix): each row links to the instrument's record.

**Unit of observation:** one item = one record of `law-and-standards` (one record), read from `obsv_ls_thresholds` (an SQL view over the database; nothing is stored in the observatory). The underlying records are those of the Global AI Law & Standards Database ([law-and-standards.md](law-and-standards.md)) and the AI Law Provision Matrix ([law-provision-matrix.md](law-provision-matrix.md)).

**Scope rule.** Threshold values of the AI Law Provision Matrix (provision "threshold for the most capable models"), attached to Law & Standards records; shown publicly once a person published the value and its record.

**Inclusion criteria (verbatim from code):**

- DRAFT — A number written in a law, regulation, executive order or official guidance that triggers obligations or a legal presumption, quoted from the instrument or its issuing authority.
- DRAFT — Its status (in force, applies from, guidance, revoked, rescinded) only with the words of a source that states it.

**Item title:** `o.title` · **Item date:** `coalesce(t.event_date, t.effective_date)`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `threshold` | Threshold (as written) | text |  |  | `t.value_text` |
| `jurisdiction` | Jurisdiction | enum | own list |  | `t.jurisdiction` |
| `unit` | Unit | enum | `strategic-measures`.`threshold_unit` |  | `t.unit` |
| `power` | Power of ten | number |  | The value as a power of ten (10^25 → 25), so that thresholds can be placed on one scale. | `t.value_log10` |
| `article` | Article | text |  |  | `t.article` |
| `instrument` | Instrument | text |  |  | `t.instrument_title` |
| `triggers` | What it triggers | text |  | Our short description; the instrument's own words are quoted. | `t.triggers` |
| `status` | Status | enum | `strategic-measures`.`status` |  | `t.status` |
| `status_quote` | Words stating the status | text |  |  | `t.status_quote` |
| `status_url` | Source of the status | url |  |  | `t.status_url` |
| `standing` | Standing | enum | own list |  | `CASE WHEN t.status IN ('revoked','rescinded') THEN 'withdrawn' WHEN t.status = 'guidance' THEN 'guidance' WHEN t.status IS NULL THEN NULL ELSE 'applies' END` |
| `date` | Date | date |  |  | `t.event_date` |
| `effective` | Applies from | date |  |  | `t.effective_date` |
| `quote` | In the instrument's words | text |  |  | `t.quote` |
| `source_url` | Source | url |  |  | `t.source_url` |
| `ls_url` | Record in the Law & Standards Database | url |  | Where this threshold is kept and reviewed; the observatory stores nothing of its own. | `CASE WHEN t.record_id IS NOT NULL AND EXISTS (SELECT 1 FROM intel_records x WHERE x.id = t.record_id AND x.state = 'published' AND x.deleted_at IS NULL) THEN '/…` |

Allowed values of **`jurisdiction`** (Jurisdiction):

| Code | Label | Definition |
|---|---|---|
| `EU` | European Union |  |
| `US` | United States |  |
| `CN` | China |  |
| `GB` | United Kingdom |  |
| `JP` | Japan |  |
| `KR` | South Korea |  |
| `NL` | Netherlands |  |
| `DE` | Germany |  |
| `FR` | France |  |
| `CA` | Canada |  |
| `BR` | Brazil |  |
| `IN` | India |  |
| `TW` | Taiwan |  |
| `SG` | Singapore |  |
| `AE` | United Arab Emirates |  |
| `SA` | Saudi Arabia |  |
| `AU` | Australia |  |
| `IT` | Italy |  |
| `ES` | Spain |  |

Allowed values of **`unit`** (Unit):

| Code | Label | Definition |
|---|---|---|
| `training_operations` | Operations used for training (FLOP) | Integer or floating-point operations used to train a model. |
| `operations_per_second` | Computing capacity (operations per second) | Theoretical maximum operations per second of a computing cluster. |
| `business_users` | Registered business users |  |
| `revenue` | Revenue |  |
| `other` | Other |  |

Allowed values of **`status`** (Status):

| Code | Label | Definition |
|---|---|---|
| `in_force` | In force |  |
| `applies_from` | Applies from the stated date |  |
| `adopted` | Adopted |  |
| `announced` | Announced |  |
| `guidance` | Guidance (not binding) |  |
| `revoked` | Revoked |  |
| `rescinded` | Rescinded |  |

Allowed values of **`standing`** (Standing):

| Code | Label | Definition |
|---|---|---|
| `applies` | In force or applying | In force, adopted, or applying from a stated date. |
| `guidance` | Guidance (not binding) |  |
| `withdrawn` | Revoked or rescinded | A source states that it was revoked or rescinded. |

Columns shown: `threshold`, `jurisdiction`, `unit`, `article`, `status`. Filters: `jurisdiction` (enum), `unit` (enum), `status` (enum). Sorts: Jurisdiction (A–Z); Date (newest first) (default `jurisdiction`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — A view of the Global AI Law & Standards Database: each threshold is a value of the AI Law Provision Matrix's threshold provision, attached to its instrument's record, and reviewed there.
- DRAFT — Values and articles as the instrument or its authority writes them; a revoked or rescinded threshold stays with the source that says so. Thresholds in different units are not comparable.

**Evidence class** of a view item: `CASE WHEN o.state = 'published' THEN 'verified' ELSE 'official_unverified' END` (the Knowledge Engine rule over the scaffold does not apply to a view).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | int-obs-geopolitics-official-pages |
| Expected review load | 0–2 a month (new laws, amendments, status changes); about 20 minutes a month |
| When a source breaks | A source that cannot be read, or whose quoted words changed, is noted in the collection run and the admin's source health; nothing is created from it. The page states when the sources were last checked. |
| Maintained by | The Law & Standards reviewers: thresholds in Law & Standards → Provision Matrix → Threshold values; export controls in Law & Standards → Verification queue (new record candidates). |

<a id="tracker-export_controls"></a>
### Tracker: Export controls & chip policy (`export_controls`)

DRAFT — Export-control rules and entity listings affecting AI chips and chip-making equipment, and chip subsidies and industrial-policy acts. A view of the Global AI Law & Standards Database (record types "export-control rule or listing" and "chip subsidy or industrial-policy act"): each row links to its record.

**Unit of observation:** one item = one record of `law-and-standards` (one record), read from `obsv_ls_export_controls` (an SQL view over the database; nothing is stored in the observatory). The underlying records are those of the Global AI Law & Standards Database ([law-and-standards.md](law-and-standards.md)) and the AI Law Provision Matrix ([law-provision-matrix.md](law-provision-matrix.md)).

**Scope rule.** Law & Standards records of the subtypes export_control and chip_policy (and their candidates in the Law & Standards intake); shown publicly once a person published the record.

**Inclusion criteria (verbatim from code):**

- DRAFT — US: a BIS final or interim final rule whose title or abstract names advanced computing, AI, semiconductors, integrated circuits, supercomputers, data centres or model weights; entity listings only when their own abstract does.
- DRAFT — Excluded by rule: procedural notices (public briefings, access procedures, documents that only extend a comment period or correct a rule, meeting notices) and unrelated controls (missile, nuclear).
- DRAFT — Other jurisdictions: a national export-control measure on AI chips or chip-making equipment, or a chip subsidy or industrial-policy act, from the government's own site.

**Item title:** `o.title` · **Item date:** `t.event_date`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `measure` | Measure | text |  |  | `t.instrument_title` |
| `jurisdiction` | Jurisdiction | enum | own list |  | `t.country` |
| `type` | Type | enum | `strategic-measures`.`measure_type` |  | `coalesce(t.measure_type, CASE t.subtype WHEN 'chip_policy' THEN 'subsidy_industrial' ELSE 'export_rule' END)` |
| `date` | Date | date |  | Publication or announcement date. | `t.event_date` |
| `effective` | Takes effect | date |  |  | `t.effective_date` |
| `status` | Status (Law & Standards) | text |  |  | `t.status` |
| `fr` | Official reference | text |  |  | `t.gazette_ref` |
| `quote` | In the source's words | text |  |  | `t.quote` |
| `evidence_status` | Evidence status | enum | `strategic-measures`.`evidence_status` |  | `'official_record'` |
| `source_url` | Source | url |  |  | `t.source_url` |
| `ls_url` | Record in the Law & Standards Database | url |  | Where this measure is kept and reviewed; the observatory stores nothing of its own. | `CASE WHEN t.record_id IS NOT NULL AND EXISTS (SELECT 1 FROM intel_records x WHERE x.id = t.record_id AND x.state = 'published' AND x.deleted_at IS NULL) THEN '/…` |

Allowed values of **`jurisdiction`** (Jurisdiction):

| Code | Label | Definition |
|---|---|---|
| `EU` | European Union |  |
| `US` | United States |  |
| `CN` | China |  |
| `GB` | United Kingdom |  |
| `JP` | Japan |  |
| `KR` | South Korea |  |
| `NL` | Netherlands |  |
| `DE` | Germany |  |
| `FR` | France |  |
| `CA` | Canada |  |
| `BR` | Brazil |  |
| `IN` | India |  |
| `TW` | Taiwan |  |
| `SG` | Singapore |  |
| `AE` | United Arab Emirates |  |
| `SA` | Saudi Arabia |  |
| `AU` | Australia |  |
| `IT` | Italy |  |
| `ES` | Spain |  |

Allowed values of **`type`** (Type):

| Code | Label | Definition |
|---|---|---|
| `compute_threshold` | Compute threshold |  |
| `other_threshold` | Other threshold (users, revenue …) |  |
| `export_rule` | Export-control rule |  |
| `entity_listing` | Entity listing |  |
| `licence_policy` | Licensing policy |  |
| `equipment_control` | Control on chip-making equipment |  |
| `subsidy_industrial` | Chip subsidy or industrial policy |  |
| `public_investment` | Public investment |  |
| `public_private_mobilisation` | Investment to mobilise (public and private) |  |

Allowed values of **`evidence_status`** (Evidence status):

| Code | Label | Definition |
|---|---|---|
| `official_record` | Official record | The body's own legal text, gazette or official page. |
| `announced_by_actor` | Announced by the government | The government says so itself; amounts and plans as announced, not audited. |
| `reported_by_third_party` | Reported by a third party |  |
| `scheduled_by_organiser` | Scheduled by its organiser |  |

Columns shown: `measure`, `jurisdiction`, `type`, `date`, `status`. Filters: `jurisdiction` (enum), `type` (enum). Sorts: Date (newest first); Jurisdiction (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — A view of the Global AI Law & Standards Database. US rules come from the Federal Register's own data by a written rule; their words are the Federal Register's abstract. Japan's and China's official notices could not be read automatically (see Sources & method).
- DRAFT — A list of measures, not an assessment of their effect.

**Evidence class** of a view item: `CASE WHEN o.state = 'published' THEN 'verified' ELSE 'official_unverified' END` (the Knowledge Engine rule over the scaffold does not apply to a view).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | us-federal-register-bis, int-obs-geopolitics-official-pages |
| Expected review load | 1–4 a month (mostly US rules); about 30 minutes a month |
| When a source breaks | A source that cannot be read, or whose quoted words changed, is noted in the collection run and the admin's source health; nothing is created from it. The page states when the sources were last checked. |
| Maintained by | The Law & Standards reviewers: thresholds in Law & Standards → Provision Matrix → Threshold values; export controls in Law & Standards → Verification queue (new record candidates). |

## 3. Key questions, charts and headline figures

Each observatory answers a few key questions with charts and figures computed by written rules — no AI, no scores, no rankings. Rules and methods are DRAFT wording.

**DRAFT — Where do legal compute thresholds sit relative to each other, and which still apply?** (`thresholds`)

Method: DRAFT — The scale that opens the page places each threshold at its value on a power-of-ten scale, one row per unit; status as its source states it. Units are never mixed. Charts: `thresholds_status`; figures: `thresholds_live`.

**DRAFT — Which jurisdictions added export controls or chip measures, and when?** (`export_controls`)

Method: DRAFT — Every measure dated as its official source dates it; US rules by the written Federal Register rule, other jurisdictions from their official pages. Charts: `export_timeline`; figures: `jurisdictions`.

**DRAFT — Which export-control and chip measures were added in the last 12 months, and of what kind?** (`last_12`)

Method: DRAFT — Measures dated in the last 12 months by their official source, counted per month and type; US rules by the written Federal Register rule. Charts: `export_last_12`; figures: `measures_12m`.

### Charts

| Chart | Label | Kind | Tracker | Rule |
|---|---|---|---|---|
| `threshold_scale` | Where legal thresholds sit: one scale per unit | scale | thresholds | DRAFT — Each threshold is one mark at its value on a scale of powers of ten, on the row of its unit (training compute and computing capacity are not comparable and never share a row), coloured by whether it applies, is guidance, or was revoked or rescinded, as its source states. Not a ranking of jurisdictions. Note: DRAFT — The European Union and the United States only, so far. California (SB 53), New York (RAISE Act) and South Korea (AI Basic Act) are to be added by a person: their official texts block automated reading. |
| `thresholds_status` | Thresholds by jurisdiction and status | matrix | thresholds | DRAFT — Number of thresholds in the tracker for each jurisdiction (rows, A–Z) and status (columns). A count of what the tracker holds. |
| `export_timeline` | Export-control and chip measures over time, by jurisdiction | dots | export_controls | DRAFT — Each measure is one dot at its publication or announcement date, on the row of its jurisdiction, coloured by its type. US rules from the Federal Register by written rule; other jurisdictions from their official pages. |
| `export_by_type` | Export-control and chip measures by type and jurisdiction | bars | export_controls | DRAFT — Number of measures in the tracker per type, split by jurisdiction. A count of what the sources hold, not of every measure in force. |
| `export_last_12` | Export-control and chip measures of the last 12 months, by type | stacked | export_controls | DRAFT — Number of measures per month of their publication or announcement date over the last 12 months, by type. A count of what the official sources hold, not of every measure. |

### Headline figures

| Figure | Label | Kind | Tracker | Rule (basis) |
|---|---|---|---|---|
| `thresholds` | Legal compute thresholds | count | thresholds | DRAFT — Thresholds quoted from the instrument or its issuing authority, with their article. |
| `thresholds_live` | In force or applying | share | thresholds | DRAFT — Thresholds whose status a source states as in force or applying from a date (not revoked, rescinded or guidance). |
| `measures` | Export-control & chip measures | count | export_controls | DRAFT — US rules from the Federal Register by written rule, and measures of other jurisdictions from their official pages. |
| `jurisdictions` | Jurisdictions with export-control or chip measures, over all dates | distinct | export_controls | DRAFT — Distinct jurisdictions among all the measures in the tracker, whatever their date (official sources the platform can read; see Sources & method). |
| `measures_12m` | Measures of the last 12 months | count | export_controls | DRAFT — Export-control and chip measures dated in the last 12 months. |

Related databases (links and counts only, never their records): National AI strategies and action plans (Global AI Law & Standards Database) (`law-and-standards`); International agreements and declarations (Global AI Law & Standards Database) (`law-and-standards`); Global AI Law & Standards Database (`law-and-standards`).

## 4. Status, verification and approval

Items are records of the datasets named above; their states, checklist and approval follow those datasets' codebooks and COMMON.md §6. The observatory publishes nothing of its own. The first release of the observatory trackers may be approved under the "aipolicy first release — AI-checked" account only for items that passed an independent AI check against the official source; every monthly update afterwards is approved by a person.

## 5. Update frequency

The observatory view itself has no collector (Target Registry kind `observatory_view`, collector derived from research-publications, strategic-measures); its figures are recomputed from the published items. Catalogue update frequency: `monthly`. Each tracker's upkeep is given above.

## 6. Licence

CC BY 4.0 for aipolicy's own work (tracker definitions, codes, counts and charts). Catalogue wording: "aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms." Quoted words of developers, governments and publishers stay under their own terms (COMMON.md §8).

## 7. Known limitations and coverage

- DRAFT — Country profiles and comparisons list the records we hold; they are not rankings and say nothing about a country's strength.
- DRAFT — Values and articles as the instrument or its authority writes them; a revoked or rescinded threshold stays with the source that says so. Thresholds in different units are not comparable.
- DRAFT — A list of measures, not an assessment of their effect.

## 8. Citation

Template: AIPolicy ({year}). AI Geopolitics & Strategic Intelligence Observatory, {edition}. https://aipolicy.ai/observatories/ai-geopolitics/ (accessed {accessed}).

Example: AIPolicy (2026). AI Geopolitics & Strategic Intelligence Observatory, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-geopolitics/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). AI Geopolitics & Strategic Intelligence Observatory — tracker codebook, version 1.0.0. docs/codebooks/observatory-ai-geopolitics.md.

## 9. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published tracker codebook, written from the tracker registry as it stands on this date. |
