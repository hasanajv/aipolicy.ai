# AI Safety & Alignment Observatory — tracker codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · observatory key `ai-safety` · catalogue id `ai-safety-observatory` (status `in_development`, not yet listed in the public catalogue) · stage `active`.

Machine-readable: [`json/observatory-ai-safety.json`](json/observatory-ai-safety.json). Source of truth: `api/src/modules/observatories/trackers/` (`registry.ts`, `safety-geopolitics.ts`, `risk-socioeconomic.ts`, `types.ts`, `query.ts`). Shared conventions: [COMMON.md](COMMON.md).

## 1. Purpose and scope

DRAFT — Which safety commitments AI developers made and what public evidence shows of their delivery, how their safety frameworks change, and what safety research is published.

An observatory is a monitoring service with its own sources and trackers ("what is changing, what does it mean"); it is not a database. Under the dividing rule (owner decision of 1 Dec 2026), a legal or official governance instrument lives in a database once; an observatory shows it only as a view that links back. A tracker is **defined, not programmed**: it reads one record type of the shared scaffold (or, for a database view, an SQL view), with a written scope rule, fields with codebooks, filters, sorts, charts and notes. No AI is used anywhere in a tracker; ordering is never a ranking (`trackers/types.ts`).

Datasets this observatory shows (Target Registry): [`research-publications`](research-publications.md), [`safety-commitments`](safety-commitments.md), [`safety-frameworks`](safety-frameworks.md).

## 2. Trackers

| Tracker | Reads | View | Scope (in words) |
|---|---|---|---|
| [Commitments vs delivery](#tracker-commitments) | `safety-commitments` / `osc_commitments` | table | Every Safety Commitments item: the promises of the curated instruments (Frontier AI Safety Commitments, Seoul 2024; US voluntary commitments, 2023; EU General-Purpose AI Code of Practice, 2025). |
| [Safety frameworks](#tracker-frameworks) | `safety-frameworks` / `osf_frameworks` | table | Every Safety Frameworks item: one per published version whose document (or the developer's page) states its date. |
| [Safety research](#tracker-research) | `research-publications` / `rp_publications` | link | Research Publications items with at least one safety topic (alignment, safety research, interpretability, robustness, evaluation methods, model evaluations, evaluations and audits, control and oversight, human supervision, agentic risks) by the written keyword rules of the topic taxonomy, AND a safety term in their own title (the written relevance rule shown in Sources & method). |

<a id="tracker-commitments"></a>
### Tracker: Commitments vs delivery (`commitments`)

DRAFT — Public safety commitments of AI developers, one row per developer and promise: the promise in the instrument's own words, its date and due date, and the evidence of delivery as a public source shows it, with that source's words.

**Unit of observation:** one item = one record of `safety-commitments` (one commitment), read from `osc_commitments`. Field-level codebook of the underlying records: [safety-commitments.md](safety-commitments.md).

**Scope rule.** Every Safety Commitments item: the promises of the curated instruments (Frontier AI Safety Commitments, Seoul 2024; US voluntary commitments, 2023; EU General-Purpose AI Code of Practice, 2025).

**Inclusion criteria (verbatim from code):**

- DRAFT — An instrument is included when it is a public safety commitment of AI developers with an official page that lists who committed.
- DRAFT — One item per developer and instrument, for the promise with a public deliverable (Seoul: publish a safety framework by the summit in France; US 2023: security testing before release; EU Code: sign and adhere).
- DRAFT — EU Code signatories are included only when they are also named by another instrument here or have a framework in the Safety frameworks tracker (relevance threshold: developers of frontier models by our written lists).
- DRAFT — A candidate is created only when the promise's words and the developer's name are still on the official page.

**Item title:** `o.title` · **Item date:** `t.made_on`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `developer` | Developer | text |  |  | `CASE lower(t.developer_name) WHEN 'google' THEN 'Google' WHEN 'google deepmind' THEN 'Google' WHEN 'nvidia' THEN 'NVIDIA' WHEN 'naver' THEN 'NAVER' WHEN 'inflec…` |
| `instrument` | Instrument | enum | `safety-commitments`.`instrument` |  | `t.instrument` |
| `quote` | The promise, in the instrument's words | text |  | Quoted from the instrument. | `t.promise_quote` |
| `named` | Named by the source | text |  |  | `t.named_quote` |
| `made_on` | Date of the instrument | date |  | The date the instrument was published or the list updated — not a signature date. | `t.made_on` |
| `made_on_basis` | What this date is | text |  |  | `t.made_on_basis` |
| `signed` | Signature date | text |  |  | `coalesce(t.signed_on, t.signed_on_note)` |
| `due_on` | Due by | date |  | As the instrument sets it. | `t.due_on` |
| `due_quote` | Words that set the due date | text |  |  | `t.due_quote` |
| `due_url` | Source of the due date | url |  |  | `t.due_url` |
| `delivery` | Evidence of delivery | enum | `safety-commitments`.`delivery_status` | What a public source shows, with its words. "Not yet assessed" until a person has checked; "no public evidence found" means none was found where we looked. | `t.delivery_status` |
| `delivery_quote` | Evidence, in its source's words | text |  |  | `t.delivery_quote` |
| `delivery_on` | Date of the evidence | date |  |  | `t.delivery_on` |
| `delivery_on_basis` | How the evidence's date is known | text |  |  | `t.delivery_on_basis` |
| `delivery_url` | Evidence (source) | url |  |  | `t.delivery_url` |
| `source_url` | Instrument (source) | url |  |  | `t.promise_url` |

Allowed values of **`instrument`** (Instrument):

| Code | Label | Definition |
|---|---|---|
| `seoul_frontier_2024` | Frontier AI Safety Commitments (Seoul, 2024) | The commitments agreed by organisations at the AI Seoul Summit, May 2024, as published by the UK government. |
| `us_voluntary_2023` | US voluntary commitments (2023) | Voluntary commitments of AI companies announced by the White House in July and September 2023. |
| `eu_gpai_code_2025` | EU General-Purpose AI Code of Practice (2025) | The code published by the European Commission in July 2025; signatories as listed on the Commission's page. |
| `developer_framework` | The developer's own framework | A promise a developer makes in its own published safety framework or policy. |
| `other` | Other |  |

Allowed values of **`delivery`** (Evidence of delivery):

| Code | Label | Definition |
|---|---|---|
| `done` | Done | A public source shows the promised deliverable, on or before the stated date (or no date was set). |
| `done_after_due` | Done after the stated date | A public source shows the promised deliverable, dated after the date the instrument set. |
| `partial` | Partial | A public source shows part of the promised deliverable (a person's decision, with the source's words). |
| `no_public_evidence` | No public evidence found | A person looked in the places named in Sources & method and found none. It does not mean nothing was done. |
| `not_yet_due` | Not yet due | The date the instrument set has not been reached. |
| `not_assessed` | Not yet assessed | Nobody has checked the delivery yet, or the promise has no dated public deliverable. |

Columns shown: `developer`, `instrument`, `quote`, `delivery`, `delivery_on`. Filters: `developer` (values), `instrument` (enum), `delivery` (enum). Sorts: Developer (A–Z); Date (newest first) (default `developer`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Each promise is quoted from its instrument; the evidence of delivery is quoted from its own public source. Nothing here is a verdict on a developer, and nothing is ranked.
- DRAFT — For the Seoul commitments a written rule proposes the evidence from the Safety frameworks tracker (the version in force at the Paris summit, 10 February 2025); a person decides every status.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | int-obs-safety-commitment-pages |
| Expected review load | 0–5 new items a month (a new signatory or instrument); statuses re-checked when a framework is added; about 20 minutes a month |
| When a source breaks | A page that cannot be read, or whose quoted words changed, is noted in the collection run and shown in the admin's source health; nothing is created from it. The page states when the sources were last checked. |
| Maintained by | An analyst of the observatories (admin: AI Safety observatory → Approvals; Safety Commitments → Records), who also adds new instruments to instruments.ts. |

<a id="tracker-frameworks"></a>
### Tracker: Safety frameworks (`frameworks`)

DRAFT — Published versions of developers' frontier safety frameworks and policies: the version history, the date each document states, the risk domains it covers and its thresholds in its own words.

**Unit of observation:** one item = one record of `safety-frameworks` (one framework version), read from `osf_frameworks`. Field-level codebook of the underlying records: [safety-frameworks.md](safety-frameworks.md).

**Scope rule.** Every Safety Frameworks item: one per published version whose document (or the developer's page) states its date.

**Inclusion criteria (verbatim from code):**

- DRAFT — A developer's own published framework or policy for severe or catastrophic risks from frontier AI (not a general AI-principles page).
- DRAFT — One item per version whose document, or the developer's own page, states its date; undated documents are listed for a person, not queued.
- DRAFT — A candidate is created only when every quoted word is still in the document.

**Item title:** `t.framework_name || ', ' || coalesce(t.version_label, '')` · **Item date:** `t.published_on`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `framework` | Framework and version | text |  |  | `t.framework_name \|\| ', ' \|\| coalesce(t.version_label, '')` |
| `developer` | Developer | text |  |  | `t.developer_name` |
| `date` | Date | date |  | As the document or the developer's page states it; otherwise from the PDF's metadata (to the month) or the file name — see "How the date is known". | `t.published_on` |
| `date_basis` | How the date is known | enum | `safety-frameworks`.`date_basis` |  | `t.date_basis` |
| `date_evidence` | Date evidence | text |  |  | `t.date_evidence` |
| `domains` | Risk domains covered | enum_list | own list | By written keyword rules over the document's words shown below (or a person); see Sources & method. | `t.risk_domains` |
| `revision` | Version | enum | own list |  | `CASE WHEN (t.published_on = (SELECT min(f2.published_on) FROM osf_frameworks f2 JOIN obs_records o2 ON o2.id = f2.id WHERE lower(f2.developer_name) = lower(t.de…` |
| `current` | Latest in the tracker or earlier | enum | own list |  | `CASE WHEN (t.published_on = (SELECT max(f2.published_on) FROM osf_frameworks f2 JOIN obs_records o2 ON o2.id = f2.id WHERE lower(f2.developer_name) = lower(t.de…` |
| `quote` | Version and date, in the document's words | text |  |  | `t.date_quote` |
| `domain_quotes` | The document's words naming its risk domains | list |  |  | `t.domain_quotes` |
| `thresholds` | Thresholds as stated (excerpts) | list |  | Verbatim excerpts; read the document for the full text. | `t.thresholds_stated` |
| `not_read` | Document not read | text |  |  | `t.not_read_note` |
| `source_url` | Document | url |  |  | `coalesce(CASE WHEN t.not_read_note IS NOT NULL THEN t.landing_url END, t.document_url)` |
| `landing_url` | Developer's page | url |  |  | `t.landing_url` |

Allowed values of **`date_basis`** (How the date is known):

| Code | Label | Definition |
|---|---|---|
| `stated_in_document` | Stated in the document |  |
| `developer_page` | Stated on the developer's page |  |
| `document_metadata` | From the document's metadata | The document states no publication date; the date is the PDF's own creation date, to the month. A person checks it. |
| `file_name` | From the file name | The document states no date; the developer's file name carries one. A person checks it. |

Allowed values of **`domains`** (Risk domains covered):

| Code | Label | Definition |
|---|---|---|
| `cbrn` | CBRN weapons | Uplift towards chemical, biological, radiological or nuclear weapons. |
| `cyber` | Cyber offence | Uplift towards cyberattacks or the exploitation of vulnerabilities. |
| `autonomy` | Autonomy & replication | Autonomous operation, self-replication or adaptation of a model. |
| `ai_rnd` | AI R&D | Automation or acceleration of AI research and development, including self-improvement. |
| `loss_of_control` | Loss of control | Undermining human control, misalignment, deceptive alignment or sabotage. |
| `manipulation` | Persuasion & manipulation | Persuasion or harmful manipulation of people at scale. |
| `other` | Other |  |

Allowed values of **`revision`** (Version):

| Code | Label | Definition |
|---|---|---|
| `first` | First version in the tracker |  |
| `revision` | Revision |  |

Allowed values of **`current`** (Latest in the tracker or earlier):

| Code | Label | Definition |
|---|---|---|
| `current` | Latest version in the tracker |  |
| `earlier` | Earlier version |  |

Columns shown: `framework`, `developer`, `date`, `domains`, `revision`. Filters: `developer` (values), `domains` (enum_list), `current` (enum). Sorts: Date (newest first); Developer (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Coverage, checked 1 December 2026: the developers that agreed to the Frontier AI Safety Commitments and those in METR's public list of frontier safety policies, each version whose document or the developer's own page states a date (Anthropic: every version on its policy page). "Latest" and "first" mean latest and first in the tracker.
- DRAFT — A framework is shown as its developer writes it. aipolicy does not assess whether it is adequate or followed, and never ranks frameworks.
- DRAFT — Risk domains are read from the document's own words by written keyword rules; a domain not coded is not necessarily absent from the document.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | int-obs-safety-framework-documents |
| Expected review load | 1–3 new versions a month; about 30 minutes a month |
| When a source breaks | A document that cannot be read, or whose words changed (usually a new version), is noted in the collection run and the admin's source health; a person adds the new version to frameworks.ts. The page states when the sources were last checked. |
| Maintained by | An analyst of the observatories (admin: AI Safety observatory → Approvals; Safety Frameworks → Records). |

<a id="tracker-research"></a>
### Tracker: Safety research (`research`)

DRAFT — Research publications on AI alignment, interpretability, robustness, evaluation, oversight and agentic risks: the papers of the Research Publications record type with one of these topics. The same records as the AI Research observatory — nothing is copied.

**Unit of observation:** one item = one record of `research-publications` (one publication), read from `rp_publications`. Field-level codebook of the underlying records: [research-publications.md](research-publications.md).

**View `link`:** the items are records of the database Research Publications (`research-publications`); the observatory never lists them, it shows counts and opens /research-publications/ with the filter `topics=alignment,safety_research,interpretability,robustness,evaluation_methods,model_evaluations,evaluations_and_audits,control_oversight,human_supervision,agentic_risks`.

**Scope rule.** Research Publications items with at least one safety topic (alignment, safety research, interpretability, robustness, evaluation methods, model evaluations, evaluations and audits, control and oversight, human supervision, agentic risks) by the written keyword rules of the topic taxonomy, AND a safety term in their own title (the written relevance rule shown in Sources & method).

SQL (over `o` = `obs_records`, `t` = the item table): `t.topics && ARRAY['alignment','safety_research','interpretability','robustness','evaluation_methods','model_evaluations','evaluations_and_audits','control_oversight','human_supervision','agentic_risks']::text[] AND o.title ~* '\m(AI safety|safety|alignment|aligned|misalign\w*|interpretab\w*|mechanistic|red[- ]?team\w*|jailbreak\w*|adversarial|oversight|deceptive|sabotage|reward hacking|dangerous capabilit\w*|guardrails?|harmful|unfaithful|activation patching|backdoor\w*|corrigib\w*|evals?|robustness)\M'`

**Inclusion criteria (verbatim from code):**

- DRAFT — A paper is in this view when the taxonomy's written keyword rules give it at least one of the safety topics; "responsible AI" alone is not enough.
- DRAFT — Relevance threshold: its own title also names a safety term (AI safety, alignment, misalignment, interpretability, mechanistic, red-teaming, jailbreak, adversarial, oversight, deceptive, sabotage, reward hacking, dangerous capabilities, guardrails, harmful, unfaithful, activation patching, backdoors, corrigibility, evals, robustness).

**Item title:** `o.title` · **Item date:** `CASE WHEN t.published_on ~ '^\d{4}-01-01$' AND t.openalex_id IS NOT NULL AND t.arxiv_id IS NULL THEN left(t.published_on, 4) ELSE t.published_on END`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `title` | Title | text |  |  | `o.title` |
| `authors` | Authors | list |  |  | `t.authors` |
| `venue` | Venue | text |  |  | `t.venue` |
| `date` | Published | date |  |  | `CASE WHEN t.published_on ~ '^\d{4}-01-01$' AND t.openalex_id IS NOT NULL AND t.arxiv_id IS NULL THEN left(t.published_on, 4) ELSE t.published_on END` |
| `type` | Type | enum | `research-publications`.`publication_type` |  | `t.publication_type` |
| `open_access` | Open access | enum | `research-publications`.`open_access` |  | `t.open_access` |
| `topics` | Safety topics | enum_list | topics of this observatory (taxonomy version 2) | By written keyword rules (or a person); see Sources & method. | `ARRAY(SELECT x FROM unnest(t.topics) x WHERE x = ANY(ARRAY['alignment','safety_research','interpretability','robustness','evaluation_methods','model_evaluations…` |
| `policy_topics` | AI-policy topics | enum_list | topics of this observatory (taxonomy version 2) | The topics that describe AI-policy research (the charts count these only); by written keyword rules or a person. | `ARRAY(SELECT x FROM unnest(t.topics) x WHERE x = ANY(ARRAY['ai_governance_regulation','privacy_copyright','alignment','safety_research','interpretability','eval…` |
| `affiliations` | Affiliations (as given) | list |  |  | `t.affiliations` |
| `doi` | DOI | text |  |  | `t.doi` |
| `arxiv` | arXiv | text |  |  | `t.arxiv_id` |
| `abstract` | Abstract (as published; only where its licence allows reuse) | text |  |  | `t.abstract` |
| `abstract_licence` | Licence of the abstract | text |  |  | `t.abstract_licence` |
| `institutions` | Institutions (by ROR identifier) | list |  |  | `ARRAY(SELECT e.name FROM ent_entities e WHERE e.id = ANY(t.institution_entity_ids) AND e.status <> 'rejected' ORDER BY e.name)` |
| `preprint` | Preprint or not | enum | own list |  | `CASE WHEN t.publication_type = 'preprint' THEN 'preprint' ELSE 'other' END` |
| `url` | Address | url |  |  | `coalesce(t.landing_url, CASE WHEN t.doi IS NOT NULL THEN 'https://doi.org/' \|\| t.doi END, CASE WHEN t.arxiv_id IS NOT NULL THEN 'https://arxiv.org/abs/' \|\| t.ar…` |

Allowed values of **`type`** (Type):

| Code | Label | Definition |
|---|---|---|
| `preprint` | Preprint | Posted to a preprint repository (e.g. arXiv). Not peer-reviewed as such. |
| `journal_article` | Journal article | Published in a journal, as its index states. |
| `conference_paper` | Conference paper | Published in conference proceedings, as its index states. |
| `report` | Report | A report of an institute, a public body or an organisation. |
| `working_paper` | Working paper |  |
| `book_chapter` | Book or chapter |  |
| `other` | Other |  |

Allowed values of **`open_access`** (Open access):

| Code | Label | Definition |
|---|---|---|
| `yes` | Open access (as its index states) |  |
| `no` | Not open access |  |
| `not_stated` | Not stated |  |

Allowed values of **`topics`** (Safety topics):

| Code | Label | Definition |
|---|---|---|
| `alignment` | AI alignment research | Research on making AI systems pursue intended goals and values. |
| `safety_research` | AI safety research | Research on preventing harm from AI systems. |
| `interpretability` | Interpretability | Research on understanding the internal workings of models. |
| `robustness` | Robustness | Behaviour under distribution shift, adversarial inputs and attacks. |
| `evaluation_methods` | Evaluation methodologies | How AI systems are tested, evaluated and red-teamed. |
| `control_oversight` | Control and oversight | Keeping AI systems under control and their use under oversight. |
| `human_supervision` | Human supervision | A person supervising, reviewing or able to override an AI system. |
| `agentic_risks` | Agentic AI risks | Risks of AI agents that plan and act autonomously. |
| `model_evaluations` | Model evaluations | Published evaluations of named AI models or systems. |
| `evaluations_and_audits` | Evaluations and audits of AI systems | Published evaluations, audits and peer reviews of AI and algorithmic systems of any kind. |
| `safety_frameworks` | Safety frameworks | Frameworks, policies and standards for developing and deploying AI safely. |
| `responsible_ai` | Responsible AI research | Research on fairness, accountability and transparency of AI. |

Allowed values of **`policy_topics`** (AI-policy topics):

| Code | Label | Definition |
|---|---|---|
| `alignment` | AI alignment research | Research on making AI systems pursue intended goals and values. |
| `safety_research` | AI safety research | Research on preventing harm from AI systems. |
| `interpretability` | Interpretability | Research on understanding the internal workings of models. |
| `robustness` | Robustness | Behaviour under distribution shift, adversarial inputs and attacks. |
| `evaluation_methods` | Evaluation methodologies | How AI systems are tested, evaluated and red-teamed. |
| `control_oversight` | Control and oversight | Keeping AI systems under control and their use under oversight. |
| `human_supervision` | Human supervision | A person supervising, reviewing or able to override an AI system. |
| `agentic_risks` | Agentic AI risks | Risks of AI agents that plan and act autonomously. |
| `model_evaluations` | Model evaluations | Published evaluations of named AI models or systems. |
| `evaluations_and_audits` | Evaluations and audits of AI systems | Published evaluations, audits and peer reviews of AI and algorithmic systems of any kind. |
| `safety_frameworks` | Safety frameworks | Frameworks, policies and standards for developing and deploying AI safely. |
| `responsible_ai` | Responsible AI research | Research on fairness, accountability and transparency of AI. |

Allowed values of **`preprint`** (Preprint or not):

| Code | Label | Definition |
|---|---|---|
| `preprint` | Preprints | Not peer-reviewed as such. |
| `other` | Other publications |  |

Columns shown: `title`, `authors`, `venue`, `date`, `type`, `topics`. Filters: `type` (enum), `topics` (enum_list). Sorts: Published (newest first); Title (A–Z); Venue (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — A view of the Research Publications record type: the same papers appear in the AI Research observatory. Inclusion follows written keyword rules; it says nothing about a paper's quality.
- DRAFT — A preprint is not peer-reviewed as such.

**Badges:** "Preprint" when `t.publication_type = 'preprint'` — Not peer-reviewed as such.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources | int-openalex-api, int-arxiv-rss |
| Expected review load | reviewed in Research Publications (no separate review); about 0 minutes a month |
| When a source breaks | As for Research Publications: the admin's source health shows a failed collection; the page states when the sources were last checked. |
| Maintained by | The Research Publications reviewers (admin: AI Research observatory → Approvals). |

## 3. Key questions, charts and headline figures

Each observatory answers a few key questions with charts and figures computed by written rules — no AI, no scores, no rankings. Rules and methods are DRAFT wording.

**DRAFT — Which developers' safety commitments have public evidence of delivery?** (`delivery`)

Method: DRAFT — The matrix that opens the page shows every developer and instrument. Each promise is matched to public evidence by a written rule (Seoul: the developer's framework version in force on 10 February 2025, from the Safety frameworks tracker) or by a person; the matrix shows the status the source supports. Counts, never scores. Charts: `commitments_by_status`; figures: `seoul_done`.

**DRAFT — Which risk domains do the developers' latest framework versions in the tracker name?** (`domains`)

Method: DRAFT — The latest version of each developer's framework in the tracker; a domain is marked when the document's quoted words match its written keyword rule. Charts: `domains_matrix`.

**DRAFT — How often are safety frameworks revised, and by whom?** (`revisions`)

Method: DRAFT — Every dated version is a dot at the date its document states; the first version in the tracker is marked apart from revisions. Charts: `framework_timeline`.

### Charts

| Chart | Label | Kind | Tracker | Rule |
|---|---|---|---|---|
| `commitments_matrix` | Commitments and the public evidence of delivery, by developer | matrix | commitments | DRAFT — One row per developer, one column per instrument; each cell shows the developer's promise under that instrument by its evidence of delivery (done; done after the stated date; partial; no public evidence found; not yet due; not yet assessed). Rows in alphabetical order. Not a score and not a ranking: a status says what a public source shows. |
| `commitments_by_status` | Commitments by instrument and evidence of delivery | bars | commitments | DRAFT — Number of promises in the tracker per instrument, split by the evidence of delivery. A count of what the tracker holds, not of every promise made. |
| `domains_matrix` | Risk domains named by each developer's latest framework version in the tracker | matrix | frameworks | DRAFT — One row per developer (its latest version in the tracker), one column per risk domain; a filled cell means the document's quoted words name the domain (written keyword rules). An empty cell is not proof that the document ignores the domain. Developers whose latest version could not be read, or names no domain in the quoted words, are left out. Never a score. |
| `domains_all_versions` | Risk domains across every framework version | bars | frameworks | DRAFT — Number of framework versions in the tracker whose quoted words name each risk domain, split into each developer's latest version and earlier versions. A count of documents, not of risk. |
| `framework_timeline` | Framework versions over time, by developer | dots | frameworks | DRAFT — Each published version is one dot at the date its document states, on its developer's row: the first version in the tracker, then each revision. Versions whose date is given only as a month sit at the middle of the month. |

### Headline figures

| Figure | Label | Kind | Tracker | Rule (basis) |
|---|---|---|---|---|
| `seoul_done` | Seoul signatories with a framework by the Paris summit | share | commitments | DRAFT — Of the organisations that agreed to the Frontier AI Safety Commitments (Seoul, 2024), those whose framework version in force on 10 February 2025 is in the tracker, with its date and words. |
| `commitments` | Promises tracked | count | commitments | DRAFT — Promises of the curated instruments, one per developer and instrument. |
| `developers` | Developers with a published framework | distinct | frameworks | DRAFT — Developers with at least one dated framework version in the tracker. |
| `versions` | Framework versions | count | frameworks | DRAFT — Dated versions, each with its document and words. |
| `papers` | Safety research papers | count | research | DRAFT — Research Publications items with a safety topic and a safety term in their title (a view; the same records as the AI Research observatory). |

Related databases (links and counts only, never their records): AI System Evaluation & Audit Database (`evaluations`); Standards Implementation Tracker (`standards-implementation`); Global AI Law & Standards Database (`law-and-standards`).

## 4. Status, verification and approval

Items are records of the datasets named above; their states, checklist and approval follow those datasets' codebooks and COMMON.md §6. The observatory publishes nothing of its own. The first release of the observatory trackers may be approved under the "aipolicy first release — AI-checked" account only for items that passed an independent AI check against the official source; every monthly update afterwards is approved by a person.

## 5. Update frequency

The observatory view itself has no collector (Target Registry kind `observatory_view`, collector derived from research-publications, safety-commitments, safety-frameworks); its figures are recomputed from the published items. Catalogue update frequency: `monthly`. Each tracker's upkeep is given above.

## 6. Licence

CC BY 4.0 for aipolicy's own work (tracker definitions, codes, counts and charts). Catalogue wording: "aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms." Quoted words of developers, governments and publishers stay under their own terms (COMMON.md §8).

## 7. Known limitations and coverage

- DRAFT — Topic classification follows written keyword rules or a person's decision; a research record is not an endorsement of its findings.
- DRAFT — A framework is shown as its developer writes it. aipolicy does not assess whether it is adequate or followed, and never ranks frameworks.

## 8. Citation

Template: AIPolicy ({year}). AI Safety & Alignment Observatory, {edition}. https://aipolicy.ai/observatories/ai-safety/ (accessed {accessed}).

Example: AIPolicy (2026). AI Safety & Alignment Observatory, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-safety/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). AI Safety & Alignment Observatory — tracker codebook, version 1.0.0. docs/codebooks/observatory-ai-safety.md.

## 9. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published tracker codebook, written from the tracker registry as it stands on this date. |
