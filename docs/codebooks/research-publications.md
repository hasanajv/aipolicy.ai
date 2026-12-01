# Research Publications — codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · dataset id `research-publications` · record id `RP-` followed by 8–12 hexadecimal characters · public API `/v1/research-publications` · catalogue status `in_development`, not yet listed in the public catalogue (the owner lists it when its wording is approved) · public wording of the rules: **DRAFT**.

Machine-readable data dictionary: [`json/research-publications.json`](json/research-publications.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).

Sources of truth: `api/src/modules/datasets/research-publications/definition.ts` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.

## 1. Purpose and scope

DRAFT — wording for the owner's approval. Research publications on AI with their bibliographic metadata as published (title, authors, venue, date, DOI or arXiv identifier, abstract where its licence allows) and a topic classification by written rules or by a person.

Coverage, as the catalogue states it: DRAFT — Publications found through free bibliographic sources (OpenAlex, arXiv) by written topic queries. Not a complete bibliography.

Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is an **observatory record type** — observatories "watch AI itself and its effects". Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.

### Rules stated in the definition file (verbatim code comment)

```text
Research Publications (aipolicy 2.0, Phase 3, WP3.1; docs/OBSERVATORIES.md §2.2; migration 290) — the second record type
 the intelligence observatories need. Built on the shared scaffold. Configuration only.

 THE RULES (Part VIII "preserve bibliographic metadata", "avoid fabricated citations"; enforced by migration 290):
   * Bibliographic metadata is kept AS PUBLISHED: the title as published (the record's title), authors in the published
     order, affiliations as given, venue, date, DOI / arXiv / OpenAlex identifiers. At least one identifier or the landing
     address (rp_identified). Nothing is completed from memory or by AI.
   * The abstract is the published abstract, never rewritten, and only where its licence allows reuse — with its source
     and licence (rp_abstract_with_source).
   * Topics are assigned by the source's own category, by a written keyword rule (modules/observatories/taxonomy.ts) or by
     a person, and the record says which (rp_topics_with_basis). Inclusion is not a judgement of quality.
   * A preprint is not peer-reviewed: the publication type says what the source states.
```

### Inclusion criteria (verbatim from code)

Methodology rules served with the dataset (`methodology.rules`):

- `as_published` — DRAFT — Bibliographic metadata is kept as published: title, authors in the published order, affiliations, venue, date and identifiers (DOI, arXiv, OpenAlex). Nothing is completed from memory or by AI.
- `abstract` — DRAFT — The abstract is the published abstract, unchanged, and is shown only where its licence allows reuse.
- `topics` — DRAFT — Topics are assigned by the source's own category, by written keyword rules or by a person; each record says which.
- `inclusion` — DRAFT — Inclusion rule (AI-policy relevance v2, relevance.ts): a paper in English that names AI in its title or abstract and is about AI policy — a policy term in its title, or at least two different policy terms in the abstract of a paper whose title names AI. Words with technical meanings (risk, bias, policy, safety, transparent, explainable) do not count on their own. Papers in other languages wait for a person.
- `not_quality` — DRAFT — Inclusion follows written topic queries and the relevance rule. It is not a judgement of a publication's quality or importance, and a preprint is not peer-reviewed.
- `review` — DRAFT — Every record is checked by a person before it is published.

Inclusion criteria of the tracker **Research Publications (database)** (ai-research observatory; `trackers/*.ts` `inclusion`):

- DRAFT — AI-policy relevance rule v2: a paper in English that names AI (in its title or abstract) and is about AI policy — a policy term in its title, or at least two different policy terms in the abstract of a paper whose title names AI. Words with technical meanings (risk, bias, policy, safety, transparent, explainable) do not count on their own.
- DRAFT — Found by written OpenAlex queries and the arXiv listings of cs.AI, cs.CL, cs.CY, cs.LG; a person confirms each paper. Papers in other languages wait for a person (the rules are written in English).

Scope of that tracker, in words: Every Research Publications record (found through OpenAlex and the arXiv listings by written topic queries and keyword rules).

Inclusion criteria of the tracker **Safety research** (ai-safety observatory; `trackers/*.ts` `inclusion`):

- DRAFT — A paper is in this view when the taxonomy's written keyword rules give it at least one of the safety topics; "responsible AI" alone is not enough.
- DRAFT — Relevance threshold: its own title also names a safety term (AI safety, alignment, misalignment, interpretability, mechanistic, red-teaming, jailbreak, adversarial, oversight, deceptive, sabotage, reward hacking, dangerous capabilities, guardrails, harmful, unfaithful, activation patching, backdoors, corrigibility, evals, robustness).

Scope of that tracker, in words: Research Publications items with at least one safety topic (alignment, safety research, interpretability, robustness, evaluation methods, model evaluations, evaluations and audits, control and oversight, human supervision, agentic risks) by the written keyword rules of the topic taxonomy, AND a safety term in their own title (the written relevance rule shown in Sources & method). (SQL: `t.topics && ARRAY['alignment','safety_research','interpretability','robustness','evaluation_methods','model_evaluations','evaluations_and_audits','control_oversight','human_supervision','agentic_risks']::text[] AND o.title ~* '\m(AI safety|safety|alignment|aligned|misalign\w*|interpretab\w*|mechanistic|red[- ]?team\w*|jailbreak\w*|adversarial|oversight|deceptive|sabotage|reward hacking|dangerous capabilit\w*|guardrails?|harmful|unfaithful|activation patching|backdoor\w*|corrigib\w*|evals?|robustness)\M'`)

Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): "artificial intelligence", "machine learning", "language model", "AI".

A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).

### Out of scope, and what the dataset does not claim

- DRAFT — Not a complete bibliography: it holds publications found through the registered free sources by written topic queries.
- DRAFT — The keyword rules are written in English; papers in other languages are not admitted by rule.

## 2. Unit of observation

One row = one **publication** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `rp_publications` (the dataset's own columns) on `id`. The id is permanent: it is derived from the record's origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).

## 3. Fields

"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.

| Field | Label | Type | Required | Public | Values | Meaning (from code) |
|---|---|---|---|---|---|---|
| `title` | Title (as published) | text (text), max 600 chars | yes | yes |  |  |
| `summary` | Note (our words, optional) | long text (text), max 2000 chars | no | yes |  | Optional. The abstract is the published one, below. |
| `country` | Country (of the first affiliation, where stated) | country code (text) | no | yes |  | (schema note: ISO 3166-1 alpha-2, EU or INT) |
| `date_key` | Main date | partial date (text) | no | yes |  | Set from the publication date. (schema note: the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)) |
| `authors` | Authors (in the published order) | list of text values (text[]) | yes | yes |  | (schema note: in the published order, as given) |
| `affiliations` | Affiliations (as given) | list of text values (text[]) | no | yes |  | (schema note: institutions as the publication or its index gives them) |
| `institution_entity_ids` | Institutions (entities) | list of text values (text[]) | no | no (internal) |  | (schema note: canonical entities (ent_entities) of those institutions, where matched by an identifier) |
| `venue` | Venue | text (text), max 400 chars | no | yes |  | (schema note: journal, conference, repository or publisher as given) |
| `publication_type` | Type of publication | code (one value) (text) | yes | yes | see §3.1 `publication_type` |  |
| `published_on` | Published | partial date (text) | yes | yes |  | (schema note: YYYY, YYYY-MM or YYYY-MM-DD as the source gives it) |
| `doi` | DOI | text (text), max 300 chars | no | yes |  |  |
| `arxiv_id` | arXiv identifier | text (text), max 60 chars | no | yes |  |  |
| `openalex_id` | OpenAlex identifier | text (text), max 30 chars | no | yes |  |  |
| `landing_url` | Address of the publication | web address (text) | no | yes |  |  |
| `abstract` | Abstract (as published) | long text (text), max 12000 chars | no | yes |  | (schema note: as published, never rewritten; only where its licence allows reuse) |
| `abstract_source_url` | Source of the abstract | web address (text) | no | yes |  |  |
| `abstract_licence` | Licence of the abstract | text (text), max 200 chars | no | yes |  |  |
| `source_categories` | Subject categories (the source's own) | list of text values (text[]) | no | yes |  | (schema note: the source's own subject categories (arXiv categories, OpenAlex topics), verbatim) |
| `topics` | Topics (observatories) | list of text values (text[]) | no | yes | codes, see §3.1 `topics` | Topic codes of the observatories' taxonomy (docs/OBSERVATORIES.md §3). (schema note: the observatories' topic codes (docs/OBSERVATORIES.md §3)) |
| `topics_basis` | Topics assigned by | code (one value) (text) | no | yes | see §3.1 `topics_basis` |  |
| `open_access` | Open access | code (one value) (text) | no | yes | see §3.1 `open_access` |  |
| `language` | Language | text (text), max 20 chars | no | yes |  | Format (code or name) not defined in code (GAPS.md #3). |
| `selection_basis` | Selection basis (internal) | text (text) | no | no (internal) |  | (schema note: internal: which query or rule created a candidate) |

Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), `sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy's work), `source_licence` (licence of the source content, from the source registry), `published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).

### 3.1 Allowed values

**`publication_type`** — Type of publication

| Code | Label | Definition |
|---|---|---|
| `preprint` | Preprint | Posted to a preprint repository (e.g. arXiv). Not peer-reviewed as such. |
| `journal_article` | Journal article | Published in a journal, as its index states. |
| `conference_paper` | Conference paper | Published in conference proceedings, as its index states. |
| `report` | Report | A report of an institute, a public body or an organisation. |
| `working_paper` | Working paper |  |
| `book_chapter` | Book or chapter |  |
| `other` | Other |  |

**`topics_basis`** — Topics assigned by

| Code | Label | Definition |
|---|---|---|
| `source_category` | The source's own category |  |
| `keyword_rule` | Written keyword rule (no AI) |  |
| `person` | A person |  |

**`open_access`** — Open access

| Code | Label | Definition |
|---|---|---|
| `yes` | Open access (as its index states) |  |
| `no` | Not open access |  |
| `not_stated` | Not stated |  |

**`topics`** — Topics (observatories) (list; each value is a code of `TOPICS`)

| Code | Label | Definition |
|---|---|---|
| `frontier_models` | Frontier AI models (frontier-ai) | General-purpose models at or near the most capable published level, as their developers describe them. |
| `model_releases` | Model releases (frontier-ai) | The announcement or release of a model by its developer. |
| `capabilities` | Technical capabilities (frontier-ai) | What a model can do, as a source states it. |
| `benchmarks` | Performance benchmarks (frontier-ai) | Benchmark results and benchmark design, reported as stated. |
| `open_weight_models` | Open-source and open-weight developments (frontier-ai) | Models whose weights are published, and open-source AI. |
| `multimodal` | Multimodal systems (frontier-ai) | Models working across text, images, audio or video. |
| `ai_infrastructure` | AI infrastructure (frontier-ai) | Data centres, chips and the infrastructure that trains and serves models. |
| `compute` | Compute developments (frontier-ai) | The compute used to train and run models. |
| `technical_advances` | Significant technical advances (frontier-ai) | New architectures and methods a source presents as a technical advance. |
| `alignment` | AI alignment research (ai-safety) | Research on making AI systems pursue intended goals and values. |
| `safety_research` | AI safety research (ai-safety) | Research on preventing harm from AI systems. |
| `interpretability` | Interpretability (ai-safety) | Research on understanding the internal workings of models. |
| `robustness` | Robustness (ai-safety) | Behaviour under distribution shift, adversarial inputs and attacks. |
| `evaluation_methods` | Evaluation methodologies (ai-safety) | How AI systems are tested, evaluated and red-teamed. |
| `control_oversight` | Control and oversight (ai-safety) | Keeping AI systems under control and their use under oversight. |
| `human_supervision` | Human supervision (ai-safety) | A person supervising, reviewing or able to override an AI system. |
| `agentic_risks` | Agentic AI risks (ai-safety) | Risks of AI agents that plan and act autonomously. |
| `model_evaluations` | Model evaluations (ai-safety) | Published evaluations of named AI models or systems. |
| `evaluations_and_audits` | Evaluations and audits of AI systems (ai-safety) | Published evaluations, audits and peer reviews of AI and algorithmic systems of any kind. |
| `safety_frameworks` | Safety frameworks (ai-safety) | Frameworks, policies and standards for developing and deploying AI safely. |
| `responsible_ai` | Responsible AI research (ai-safety) | Research on fairness, accountability and transparency of AI. |
| `systemic_risk` | AI-related systemic risks (ai-risk) | Risks to systems as a whole (financial, social, political) from AI. |
| `cyber_risk` | Cybersecurity risks (ai-risk) | AI used in or against cybersecurity; attacks on AI systems. |
| `bio_chem_misuse` | Biological and chemical misuse risks (ai-risk) | AI that could help create biological or chemical weapons. |
| `autonomous_systems_risk` | Autonomous system risks (ai-risk) | Risks of autonomous vehicles, weapons and agents acting without a person. |
| `misinformation_manipulation` | Misinformation and manipulation (ai-risk) | AI-generated or AI-spread false content, deepfakes and manipulation. |
| `algorithmic_discrimination` | Algorithmic discrimination (ai-risk) | Unequal treatment of people or groups by AI systems. |
| `power_concentration` | Concentration of AI power (ai-risk) | Concentration of AI capability, compute or markets in few hands. |
| `critical_infrastructure` | Critical infrastructure risks (ai-risk) | AI in or against energy, water, transport, health or financial infrastructure. |
| `incidents_failures` | AI incidents and failures (ai-risk) | Documented cases in which an AI system failed or caused harm. |
| `us_china_competition` | US–China AI competition (ai-geopolitics) | Competition between the United States and China in AI, as the records state it. |
| `european_strategy` | European AI strategy (ai-geopolitics) | The AI strategy and policy of the European Union and its member states. |
| `other_major_economies` | AI in other major economies (ai-geopolitics) | National AI strategies and policy of other G20 economies. |
| `ai_diplomacy` | International AI diplomacy (ai-geopolitics) | Summits, declarations and negotiations between states on AI. |
| `export_controls` | AI export controls (ai-geopolitics) | Controls on exports of AI chips, models and technology. |
| `semiconductors_compute_policy` | Semiconductor and compute policy (ai-geopolitics) | Public policy on chips, semiconductors and compute. |
| `industrial_policy` | AI industrial policy (ai-geopolitics) | Public measures to build national AI industries. |
| `strategic_investment` | Strategic AI investments (ai-geopolitics) | Public or strategic investment programmes in AI. |
| `international_cooperation` | International cooperation (ai-geopolitics) | Treaties, partnerships and cooperation between states on AI. |
| `national_strategies` | National AI strategies (ai-geopolitics) | National AI strategies and action plans. |
| `employment` | AI and employment (ai-socioeconomic) | Effects of AI on jobs and employment. |
| `productivity` | Productivity (ai-socioeconomic) | Effects of AI on productivity. |
| `inequality` | Inequality (ai-socioeconomic) | Effects of AI on income, wealth and other inequalities. |
| `education` | Education (ai-socioeconomic) | AI in education and the effects of AI on learning. |
| `welfare_state` | Welfare states (ai-socioeconomic) | AI in welfare systems and benefits administration. |
| `public_administration` | Public administration (ai-socioeconomic) | AI used by public authorities to administer. |
| `labour_markets` | Labour markets (ai-socioeconomic) | AI in hiring, work management and labour markets. |
| `economic_growth` | Economic growth (ai-socioeconomic) | Effects of AI on economic growth. |
| `public_services` | Public services (ai-socioeconomic) | AI in health, transport and other public services. |
| `social_protection` | Social protection (ai-socioeconomic) | AI in social protection, pensions and assistance. |
| `political_societal` | Political and societal consequences (ai-socioeconomic) | Political and societal effects of AI (elections, democracy, trust). |
| `academic_publications` | Academic publications (ai-research) | Peer-reviewed journal articles and conference papers. |
| `working_papers` | Working papers and preprints (ai-research) | Working papers and preprints (not peer-reviewed). |
| `research_reports` | Research reports (ai-research) | Reports of research institutes and public bodies. |
| `scientific_conferences` | Scientific conferences (ai-research) | Papers presented at scientific conferences. |
| `institutional_research` | Institutional research (ai-research) | Research published by an institution under its own name. |
| `research_methods` | New research methodologies (ai-research) | Publications that present a new method or dataset for AI research. |
| `research_debates` | Major research debates (ai-research) | Publications that are positions, critiques or surveys of a debate. |
| `emerging_topics` | Emerging academic topics (ai-research) | Topics a person marks as emerging; never assigned by a rule. |
| `ai_governance_regulation` | AI governance and regulation (ai-research) | Research on how AI is governed: law, regulation, public policy, standards and accountability of AI. |
| `privacy_copyright` | Privacy, data protection and copyright (ai-research) | Research on personal data, privacy and intellectual property in AI. |

### 3.2 Date fields: precision and basis

Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). **Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.

| Field | Label | What the date is (from code) | Basis recorded in |
|---|---|---|---|
| `date_key` | Main date | Set from the publication date. | not stored |
| `published_on` | Published | YYYY, YYYY-MM or YYYY-MM-DD as the source gives it | not stored |

How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):

```ts
function normalise(r: Record<string, any>): Record<string, any> {
  return r.published_on ? { date_key: r.published_on } : {};
}
```

## 4. Sources, events and links of a record

Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset's vocabulary:

| Code | Label | Definition |
|---|---|---|
| `repository_record` | Repository record (e.g. the arXiv abstract page) |  |
| `publisher_record` | Publisher's record (DOI landing page) |  |
| `bibliographic_index` | Bibliographic index (e.g. OpenAlex) |  |
| `institution_page` | Page of the publishing institution |  |
| `other` | Other |  |

Official source types (at least one source of these types is required to publish): `repository_record`, `publisher_record`, `institution_page`.

This dataset defines no event types.

Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).

## 5. Status vocabulary

Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.

The dataset's own status field is **`publication_type`** (Type of publication): a change of it is listed publicly as "status changed". Its values are in §3.1.

## 6. Verification and approval

Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.

Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), `official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), plus a short-quotation check for every field with a quotation limit.

Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):

| Check | Kind | Text |
|---|---|---|
| `identified` | blocking | The publication has a DOI, an arXiv or OpenAlex identifier, or its address |
| `topics_known` | blocking | Unknown topic codes: … / Topics use the observatories' taxonomy |
| `authors_as_published` | note | Authors are listed in the published order, as the source gives them |
| `preprint` | note | Shown publicly with the note: "Preprint: not peer-reviewed as such." |
| `abstract_licence` | blocking | The abstract has no licence recorded |

Rules enforced by the database on `rp_publications` (CHECK constraints, verbatim):

- `rp_abstract_with_source`: `CHECK (((abstract IS NULL) OR ((abstract_source_url IS NOT NULL) AND (abstract_licence IS NOT NULL))))`
- `rp_publications_arxiv_id_check`: `CHECK (((arxiv_id IS NULL) OR (arxiv_id ~ '^(\d{4}\.\d{4,5}|[a-z-]+(\.[A-Z]{2})?/\d{7})(v\d+)?$'::text)))`
- `rp_publications_doi_check`: `CHECK (((doi IS NULL) OR (doi ~ '^10\.\d{4,9}/\S+$'::text)))`
- `rp_publications_open_access_check`: `CHECK ((open_access = ANY (ARRAY['yes'::text, 'no'::text, 'not_stated'::text])))`
- `rp_publications_openalex_id_check`: `CHECK (((openalex_id IS NULL) OR (openalex_id ~ '^W\d{4,12}$'::text)))`
- `rp_publications_publication_type_check`: `CHECK ((publication_type = ANY (ARRAY['preprint'::text, 'journal_article'::text, 'conference_paper'::text, 'report'::text, 'working_paper'::text, 'book_chapter'::text, 'other'::text])))`
- `rp_publications_topics_basis_check`: `CHECK ((topics_basis = ANY (ARRAY['source_category'::text, 'keyword_rule'::text, 'person'::text])))`
- `rp_topics_with_basis`: `CHECK (((cardinality(topics) = 0) OR (topics_basis IS NOT NULL)))`

Database triggers on `rp_publications`: `rp_identified` (`rp_identified`).

**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).

Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.

## 7. Update frequency and upkeep

| Setting (Target Registry) | Value |
|---|---|
| Kind | tracker |
| How items arrive | collector jobs `research_publications_collect_source` worked by the monthly-run step `observatory-datasets-collect` |
| Default frequency | monthly |
| Monthly run can be started (`run`) | yes |
| Run items wait for the owner's approval of the run (`gated`) | yes |
| Stale after (frequency + grace) | 10 days of grace |
| Minimum precision of a verification campaign | 0.95 |
| First release still open (`firstReleaseOpen`, seed value) | yes |
| Catalogue update frequency (`ds_datasets.update_frequency`) | monthly |
| A published record is "outdated" when its last check is older than | 3650 days (`staleAfterDays`) |

Update policy, as the catalogue states it: DRAFT — Collected once a month inside the monthly update; every candidate is checked by a person before publication.

Upkeep of the tracker **Research Publications (database)** (ai-research):

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources (registry ids) | int-openalex-api, int-arxiv-rss |
| Expected review load | about 60–120 candidates a month after the relevance rule; about 90 minutes a month |
| When a source breaks | OpenAlex answers "too many requests" with a wait and one retry; the queries already answered are kept. A failed source shows in the admin's source health; the page states the date of the last collection. |
| Maintained by | AI Research reviewer — admin: Observatories › AI Research Intelligence › Trackers (review list) |

Upkeep of the tracker **Safety research** (ai-safety):

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources (registry ids) | int-openalex-api, int-arxiv-rss |
| Expected review load | reviewed in Research Publications (no separate review); about 0 minutes a month |
| When a source breaks | As for Research Publications: the admin's source health shows a failed collection; the page states when the sources were last checked. |
| Maintained by | The Research Publications reviewers (admin: AI Research observatory → Approvals). |

## 8. Licence

aipolicy's own work in this dataset is licensed **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, https://creativecommons.org/licenses/by/4.0/. Catalogue wording: "aipolicy's own work in this dataset (topic classification, structure and codebook) is available under CC BY 4.0. Bibliographic metadata from arXiv and OpenAlex is CC0; abstracts and full texts keep their authors' licences."

Third-party text (quotations, source titles, abstracts, the source's own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.

## 9. Known limitations and coverage

- DRAFT — Not a complete bibliography: it holds publications found through the registered free sources by written topic queries.
- DRAFT — The keyword rules are written in English; papers in other languages are not admitted by rule.
- DRAFT — Inclusion follows written topic queries; it is not a measure of a publication's quality or importance.
- DRAFT — A preprint is not peer-reviewed; the publication type says what the source states.

Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):

- rp_publications.published_on: missing published_on_precision, published_on_basis
- rp_publications: no BEFORE DELETE guard
- rp_publications.topics_basis: text, not aip_date_basis
- rp_publications: history written by application code, not by a shared trigger
- obs_records.date_key: missing date_key_precision, date_key_basis

## 10. Citation

Template (`ds_datasets.citation`; `{edition}` is "version …, data as of …" or "data as of …", `{accessed}` the day of access):

> aipolicy ({year}). Research Publications, {edition}. https://aipolicy.ai/observatories/ (accessed {accessed}).

Example: aipolicy (2026). Research Publications, data as of 2026-12-01. https://aipolicy.ai/observatories/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). Research Publications — codebook, version 1.0.0. docs/codebooks/research-publications.md.

## 11. Trackers that read this dataset

- **Research Publications (database)** (ai-research observatory, view `link`) — codebook: [observatory-ai-research.md](observatory-ai-research.md#tracker-papers)

- **Safety research** (ai-safety observatory, view `link`) — codebook: [observatory-ai-safety.md](observatory-ai-safety.md#tracker-research)


## 12. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date. |

A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset's tables:

- `290_observatory_records.sql` — aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
- `362_record_contract_warn.sql` — The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
