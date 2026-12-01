# AI Socioeconomic Impact Observatory — tracker codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · observatory key `ai-socioeconomic` · catalogue id `ai-socioeconomic-observatory` (status `in_development`, not yet listed in the public catalogue) · stage `active`.

Machine-readable: [`json/observatory-ai-socioeconomic.json`](json/observatory-ai-socioeconomic.json). Source of truth: `api/src/modules/observatories/trackers/` (`registry.ts`, `safety-geopolitics.ts`, `risk-socioeconomic.ts`, `types.ts`, `query.ts`). Shared conventions: [COMMON.md](COMMON.md).

## 1. Purpose and scope

DRAFT — What the evidence says about AI and work, learning and public services, how fast AI is adopted, and what people think of it.

An observatory is a monitoring service with its own sources and trackers ("what is changing, what does it mean"); it is not a database. Under the dividing rule (owner decision of 1 Dec 2026), a legal or official governance instrument lives in a database once; an observatory shows it only as a view that links back. A tracker is **defined, not programmed**: it reads one record type of the shared scaffold (or, for a database view, an SQL view), with a written scope rule, fields with codebooks, filters, sorts, charts and notes. No AI is used anywhere in a tracker; ordering is never a ranking (`trackers/types.ts`).

Datasets this observatory shows (Target Registry): [`research-publications`](research-publications.md), [`socioeconomic-evidence`](socioeconomic-evidence.md), [`socioeconomic-indicators`](socioeconomic-indicators.md), [`public-opinion-ai`](public-opinion-ai.md).

## 2. Trackers

| Tracker | Reads | View | Scope (in words) |
|---|---|---|---|
| [Evidence tracker](#tracker-evidence) | `socioeconomic-evidence` / `sev_studies` | table | Every AI Socioeconomic Evidence item: curated key studies and Research Publications records that meet the written evidence rules (an empirical method stated in the abstract, a socioeconomic outcome, AI named). |
| [Official indicators](#tracker-indicators) | `socioeconomic-indicators` / `sei_series` | table | The latest approved release of each series of AI Socioeconomic Indicators (Eurostat isoc_eb_ai and isoc_ai_iaiu). |
| [Public opinion](#tracker-opinion) | `public-opinion-ai` / `spo_findings` | table | Every Public Opinion on AI item: results of the curated survey toplines, read table by table. |

<a id="tracker-evidence"></a>
### Tracker: Evidence tracker (`evidence`)

DRAFT — Empirical studies of AI and employment, productivity, wages, inequality, education, public services and welfare: method, outcomes, countries, sectors and sample, and the finding as the abstract states it (quoted only where its licence allows reuse). Each study is a Research Publications record, read from there.

**Unit of observation:** one item = one record of `socioeconomic-evidence` (one study), read from `sev_studies`. Field-level codebook of the underlying records: [socioeconomic-evidence.md](socioeconomic-evidence.md).

**Scope rule.** Every AI Socioeconomic Evidence item: curated key studies and Research Publications records that meet the written evidence rules (an empirical method stated in the abstract, a socioeconomic outcome, AI named).

**Inclusion criteria (verbatim from code):**

- DRAFT — An empirical study of AI's effects on employment, productivity, wages, inequality, education, public services or welfare, held as a Research Publications record.
- DRAFT — Admitted by the written rules only when its title or abstract names AI, its abstract states an empirical method (RCT, quasi-experiment, administrative data, survey, modelling) and an outcome appears in the title or in a sentence that names AI.
- DRAFT — Left out: reviews, commentaries and opinion pieces; studies of attitudes or perceptions (they belong to the public-opinion tracker); records without an abstract; self-deposited records without screening (Zenodo). At most 40 rule-coded candidates a month.
- DRAFT — Measured on 1 Dec 2026: of 515 publications screened by the rules (the Research Publications records and a sample of 200 OpenAlex works), 3 were admitted, and all 3 met the criteria on a manual check.

**Item title:** `o.title` · **Item date:** `coalesce(t.first_public_on, (SELECT CASE WHEN p.published_on ~ '^\d{4}-01-01$' AND p.openalex_id IS NOT NULL AND p.arxiv_id IS NULL THEN left(p.published_on, 4) ELSE p.published_on END FROM rp_publications p WHERE p.id = t.publication_id))` · **date basis:** `CASE WHEN t.first_public_on IS NOT NULL THEN 'first_public_release' ELSE 'publication' END`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `title` | Study | text |  |  | `o.title` |
| `authors` | Authors | list |  |  | `(SELECT p.authors FROM rp_publications p WHERE p.id = t.publication_id)` |
| `venue` | Venue | text |  |  | `(SELECT p.venue FROM rp_publications p WHERE p.id = t.publication_id)` |
| `date` | First public | date |  | The first public release (a working paper or preprint) where one is known; otherwise the publication date. | `coalesce(t.first_public_on, (SELECT CASE WHEN p.published_on ~ '^\d{4}-01-01$' AND p.openalex_id IS NOT NULL AND p.arxiv_id IS NULL THEN left(p.published_on, 4)…` |
| `first_basis` | How the first-release date is known | text |  |  | `t.first_public_basis` |
| `first_url` | First public release | url |  |  | `t.first_public_url` |
| `journal_date` | Published (journal or final version) | date |  |  | `(SELECT CASE WHEN p.published_on ~ '^\d{4}-01-01$' AND p.openalex_id IS NOT NULL AND p.arxiv_id IS NULL THEN left(p.published_on, 4) ELSE p.published_on END FRO…` |
| `method` | Method | enum | own list |  | `t.method` |
| `rigour` | Design | enum | own list |  | `CASE WHEN t.method IN ('rct','quasi_experiment') THEN 'causal' ELSE 'descriptive' END` |
| `outcomes` | Outcomes measured | enum_list | own list |  | `t.outcomes` |
| `countries` | Countries studied | enum_list | own list | As the abstract states them; a person adds those the paper names. | `CASE WHEN cardinality(t.study_countries) = 0 THEN ARRAY['not_stated']::text[] ELSE t.study_countries END` |
| `sectors` | Sectors or settings (as stated) | list |  |  | `t.sectors` |
| `sample` | Sample (as stated) | text |  |  | `t.sample_stated` |
| `finding` | Finding | text |  | Quoted from the abstract where its licence allows reuse; otherwise our description of the outcome measured — read the study for its results. | `t.finding` |
| `basis` | Basis of the finding | enum | own list |  | `t.finding_basis` |
| `type` | Type of publication | enum | `research-publications`.`publication_type` |  | `(SELECT p.publication_type FROM rp_publications p WHERE p.id = t.publication_id)` |
| `publication` | Research Publications record | text |  |  | `t.publication_id` |
| `evidence_status` | How the source knows | enum | `observatory-developments`.`evidence_status` |  | `'reported_by_third_party'` |
| `url` | Study (DOI or landing page) | url |  |  | `coalesce((SELECT p.landing_url FROM rp_publications p WHERE p.id = t.publication_id), 'https://doi.org/' \|\| (SELECT p.doi FROM rp_publications p WHERE p.id = t.…` |

Allowed values of **`method`** (Method):

| Code | Label | Definition |
|---|---|---|
| `rct` | Randomised controlled trial | Participants are randomly assigned to use AI or not (including field and online experiments). |
| `quasi_experiment` | Quasi-experiment | A natural experiment or a design such as difference-in-differences, regression discontinuity, an event study or a staggered introduction. |
| `survey` | Survey | Results of a survey (of workers, firms or the public), possibly linked to other data, without a causal design. |
| `administrative_data` | Administrative data | Records kept by governments or firms (registers, payroll, platform data), without a causal design. |
| `modelling` | Modelling | Estimates from a model or exposure measure (e.g. task-based or macroeconomic models), not observed outcomes. |

Allowed values of **`rigour`** (Design):

| Code | Label | Definition |
|---|---|---|
| `causal` | RCT or quasi-experiment | A design that compares those exposed to AI with those not exposed by random assignment or a natural experiment. |
| `descriptive` | Survey, administrative data or modelling |  |

Allowed values of **`outcomes`** (Outcomes measured):

| Code | Label | Definition |
|---|---|---|
| `employment` | Employment | Jobs, hours, hiring, unemployment, demand for work. |
| `productivity` | Productivity | Output, speed, quality or performance at work; firm performance; productivity growth. |
| `wages` | Wages and earnings |  |
| `inequality` | Inequality | Differences between groups of workers, firms or countries. |
| `education` | Education and skills | Learning outcomes, skills, students and teachers. |
| `public_services` | Public services | Public administration and public service delivery. |
| `welfare` | Welfare and social protection |  |

Allowed values of **`countries`** (Countries studied):

| Code | Label | Definition |
|---|---|---|
| `not_stated` | Not stated |  |
| `XX` | Cross-country |  |
| `US` | United States |  |
| `GB` | United Kingdom |  |
| `DE` | Germany |  |
| `FR` | France |  |
| `IT` | Italy |  |
| `ES` | Spain |  |
| `NL` | Netherlands |  |
| `DK` | Denmark |  |
| `SE` | Sweden |  |
| `NO` | Norway |  |
| `FI` | Finland |  |
| `PL` | Poland |  |
| `PT` | Portugal |  |
| `IE` | Ireland |  |
| `BE` | Belgium |  |
| `AT` | Austria |  |
| `CH` | Switzerland |  |
| `CA` | Canada |  |
| `MX` | Mexico |  |
| `BR` | Brazil |  |
| `CL` | Chile |  |
| `CO` | Colombia |  |
| `AR` | Argentina |  |
| `CN` | China |  |
| `JP` | Japan |  |
| `KR` | South Korea |  |
| `IN` | India |  |
| `ID` | Indonesia |  |
| `VN` | Vietnam |  |
| `PH` | Philippines |  |
| `TR` | Türkiye |  |
| `IL` | Israel |  |
| `NG` | Nigeria |  |
| `KE` | Kenya |  |
| `GH` | Ghana |  |
| `ZA` | South Africa |  |
| `EG` | Egypt |  |
| `AU` | Australia |  |
| `NZ` | New Zealand |  |
| `EE` | Estonia |  |
| `GR` | Greece |  |
| `HU` | Hungary |  |
| `CZ` | Czechia |  |
| `RO` | Romania |  |
| `SG` | Singapore |  |
| `TW` | Taiwan |  |
| `SA` | Saudi Arabia |  |
| `PK` | Pakistan |  |
| `BD` | Bangladesh |  |
| `PE` | Peru |  |
| `UY` | Uruguay |  |

Allowed values of **`basis`** (Basis of the finding):

| Code | Label | Definition |
|---|---|---|
| `abstract_quote` | Quoted from the abstract | The abstract's own words; quoted because its licence allows reuse (CC BY, CC BY-SA, CC0, public domain). |
| `outcome_description` | Outcome measured (our description) | The abstract's licence does not allow reuse: a short neutral description of what the study measures, never of its result. Read the study through its link. |

Allowed values of **`type`** (Type of publication):

| Code | Label | Definition |
|---|---|---|
| `preprint` | Preprint | Posted to a preprint repository (e.g. arXiv). Not peer-reviewed as such. |
| `journal_article` | Journal article | Published in a journal, as its index states. |
| `conference_paper` | Conference paper | Published in conference proceedings, as its index states. |
| `report` | Report | A report of an institute, a public body or an organisation. |
| `working_paper` | Working paper |  |
| `book_chapter` | Book or chapter |  |
| `other` | Other |  |

Allowed values of **`evidence_status`** (How the source knows):

| Code | Label | Definition |
|---|---|---|
| `announced_by_actor` | Announced by the actor | The organisation that did it says so itself (its newsroom, blog or official account). Not independently verified. |
| `official_record` | Official record | A public body's own record (a register, a gazette, an official decision). |
| `reported_by_third_party` | Reported by a third party | Reported by a source other than the actor (press, research, an evaluator). |
| `scheduled_by_organiser` | Scheduled by its organiser | An upcoming event as its organiser's official page states it; dates can change. |

Columns shown: `title`, `method`, `outcomes`, `countries`, `sample`, `date`. Filters: `method` (enum), `outcomes` (enum_list), `rigour` (enum), `basis` (enum). Sorts: First public (newest first); Title (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — A finding is the abstract's own words only where its licence allows reuse; otherwise we describe what the study measures, never its result. Studies are never scored, combined or ranked.
- DRAFT — A preprint or working paper is not peer-reviewed as such.

**Badges:** "Preprint or working paper" when `(SELECT p.publication_type FROM rp_publications p WHERE p.id = t.publication_id) IN ('preprint','working_paper')` — Not peer-reviewed as such.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources | int-socio-key-studies, int-openalex-api |
| Expected review load | 0–10 candidates a month (rule-coded from the Research Publications collected that month; cap 40); about 45 minutes a month |
| When a source breaks | If OpenAlex or the Research Publications collection fails, no study is coded that month; the run and the source health in the admin show it, and the page states the last collection. |
| Maintained by | An analyst of the observatories (admin: AI Socioeconomic Impact observatory → Approvals; AI Socioeconomic Evidence → Records), who checks the coding against the paper and adds key studies to socioeconomic/curated.ts. |

<a id="tracker-indicators"></a>
### Tracker: Official indicators (`indicators`)

DRAFT — Official statistics on AI adoption by enterprises and people, read from Eurostat's API and stored as published: values, unit, flags, release date and licence, one series per country.

**Unit of observation:** one item = one record of `socioeconomic-indicators` (one series), read from `sei_series`. Field-level codebook of the underlying records: [socioeconomic-indicators.md](socioeconomic-indicators.md).

**Scope rule.** The latest approved release of each series of AI Socioeconomic Indicators (Eurostat isoc_eb_ai and isoc_ai_iaiu).

SQL (over `o` = `obs_records`, `t` = the item table): `NOT EXISTS (SELECT 1 FROM sei_series t2 JOIN obs_records o2 ON o2.id = t2.id WHERE t2.series_key = t.series_key AND t2.release_date > t.release_date
  AND (o2.state = 'published' OR (o.state <> 'published' AND o2.state IN ('candidate','in_review'))))`

**Inclusion criteria (verbatim from code):**

- DRAFT — Free official statistics with an open licence, read from the producer's own API: Eurostat's enterprises using AI (10 or more persons employed) and individuals using generative AI tools, in total and for work.
- DRAFT — Every geography Eurostat publishes for these series, except the euro-area aggregates (the EU-27 aggregate is kept). A series with no published value is left out.

**Item title:** `o.title` · **Item date:** `t.release_date`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `geo` | Country or area | text |  |  | `t.geo_label` |
| `geo_code` | Code | text |  |  | `t.geo_code` |
| `series` | Indicator | enum | own list |  | `split_part(t.series_key, ':', 2)` |
| `indicator` | Indicator (as the producer labels it) | text |  |  | `t.indicator_label` |
| `latest` | Latest value (as published) | text |  |  | `(SELECT v FROM unnest(t.obs_values) WITH ORDINALITY AS x(v, i) WHERE v <> ':' ORDER BY i DESC LIMIT 1)` |
| `latest_period` | Latest period | text |  |  | `(SELECT t.periods[i] FROM unnest(t.obs_values) WITH ORDINALITY AS x(v, i) WHERE v <> ':' ORDER BY i DESC LIMIT 1)` |
| `unit` | Unit | text |  |  | `t.unit` |
| `periods` | Periods | list |  |  | `t.periods` |
| `values` | Values (as published) | list |  | ":" = not available, as the producer marks it. | `t.obs_values` |
| `flags` | Flags (as published) | list |  |  | `t.obs_flags` |
| `producer` | Producer | text |  |  | `t.producer` |
| `date` | Release | date |  |  | `t.release_date` |
| `licence` | Licence | text |  |  | `t.licence_stated` |
| `table_url` | The producer's table | url |  |  | `t.table_url` |
| `source_url` | Read from (API) | url |  |  | `t.source_url` |

Allowed values of **`series`** (Indicator):

| Code | Label | Definition |
|---|---|---|
| `enterprises-ai` | Enterprises using AI (10 or more persons employed) | Eurostat, dataset isoc_eb_ai |
| `individuals-genai` | Individuals who used generative AI tools in the last 3 months | Eurostat, dataset isoc_ai_iaiu |
| `individuals-genai-work` | Individuals who used generative AI tools for work | Eurostat, dataset isoc_ai_iaiu |

Columns shown: `geo`, `series`, `latest`, `latest_period`, `unit`, `date`. Filters: `series` (enum), `geo` (values). Sorts: Country (A–Z); Release (newest first) (default `geo`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Values, units, flags and labels are Eurostat's own, unchanged; nothing is estimated, filled or combined, and countries are in alphabetical order, never ranked.
- DRAFT — Eurostat data, CC BY 4.0. Definitions and breaks in series: the producer's metadata through the table link.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources | eu-eurostat-isoc-eb-ai |
| Expected review load | none most months; about 107 series once a year when Eurostat publishes a new release (June), approved as a batch; about 30 minutes a month |
| When a source breaks | If Eurostat's API fails or changes, the run records the error and the admin's source health shows it; the page keeps the last approved release and states its release date. |
| Maintained by | An analyst of the observatories (admin: AI Socioeconomic Impact observatory → Approvals; AI Socioeconomic Indicators → Records). New series are added to EUROSTAT_SERIES in socioeconomic/curated.ts. |

<a id="tracker-opinion"></a>
### Tracker: Public opinion (`opinion`)

DRAFT — Results of major public surveys on AI, recorded exactly as published: question wording, answer, country, fieldwork, sample and result, with the source.

**Unit of observation:** one item = one record of `public-opinion-ai` (one survey result), read from `spo_findings`. Field-level codebook of the underlying records: [public-opinion-ai.md](public-opinion-ai.md).

**Scope rule.** Every Public Opinion on AI item: results of the curated survey toplines, read table by table.

**Inclusion criteria (verbatim from code):**

- DRAFT — Major multi-country or national public surveys on AI by recognised survey organisations or official bodies, with a published topline or report that states the question wording, the country and the result.
- DRAFT — A result is proposed only when the published table reads cleanly (each country label paired with its row of values); the row is kept as the source's words.

**Item title:** `o.title` · **Item date:** `t.published_on`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `country` | Country | enum | own list |  | `o.country` |
| `question` | Question | enum | own list |  | `t.question_key` |
| `answer` | Answer | enum |  |  | `t.answer` |
| `result` | Result (as published) | text |  |  | `t.result_text` |
| `wording` | Question wording (as published) | text |  |  | `t.question_wording` |
| `survey` | Survey | text |  |  | `t.survey` |
| `organisation` | Organisation | text |  |  | `t.organisation` |
| `field_start` | Fieldwork from | date |  |  | `t.field_start` |
| `field_end` | Fieldwork to | date |  |  | `t.field_end` |
| `sample` | Sample (as stated) | text |  |  | `t.sample_stated` |
| `quote` | The row as published | text |  |  | `t.source_quote` |
| `date` | Published | date |  |  | `t.published_on` |
| `source_url` | Source | url |  |  | `t.source_url` |

Allowed values of **`country`** (Country):

| Code | Label | Definition |
|---|---|---|
| `US` | U.S. |  |
| `CA` | Canada |  |
| `FR` | France |  |
| `DE` | Germany |  |
| `GR` | Greece |  |
| `HU` | Hungary |  |
| `IT` | Italy |  |
| `NL` | Netherlands |  |
| `PL` | Poland |  |
| `ES` | Spain |  |
| `SE` | Sweden |  |
| `GB` | UK |  |
| `AU` | Australia |  |
| `IN` | India |  |
| `ID` | Indonesia |  |
| `JP` | Japan |  |
| `KR` | South Korea |  |
| `IL` | Israel |  |
| `TR` | Turkey |  |
| `KE` | Kenya |  |
| `NG` | Nigeria |  |
| `ZA` | South Africa |  |
| `AR` | Argentina |  |
| `BR` | Brazil |  |
| `MX` | Mexico |  |

Allowed values of **`question`** (Question):

| Code | Label | Definition |
|---|---|---|
| `pew25-heard-ai` | Heard or read a lot about AI (Pew Research Center, 2025) | Artificial intelligence, also known as AI, is designed to learn tasks that humans typically do, for instance recognizing speech or pictures. Have you heard or read a lot, a little, or nothing at all about artificial intelligence? |
| `pew25-feel-ai` | How the increased use of AI in daily life makes people feel (Pew Research Center, 2025) | Overall, how would you say the increased use of artificial intelligence in daily life makes you feel? |

Columns shown: `country`, `question`, `answer`, `result`, `date`. Filters: `question` (enum), `answer` (values), `country` (enum). Sorts: Country (A–Z); Published (newest first) (default `country`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Results exactly as the survey organisation published them. Countries are compared only within the same question of the same survey; results of different surveys are never set against each other.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | int-socio-survey-toplines |
| Expected review load | about 75 results when a survey is added (about twice a year); none otherwise; about 30 minutes a month |
| When a source breaks | A topline that cannot be read, or whose table no longer reads cleanly, is noted in the collection run and the admin's source health; nothing is proposed from it. |
| Maintained by | An analyst of the observatories (admin: AI Socioeconomic Impact observatory → Approvals; Public Opinion on AI → Records), who adds new surveys to socioeconomic/curated.ts. |
| Point-in-time collection | compiled 2026-12-01; stale after 240 days |

## 3. Key questions, charts and headline figures

Each observatory answers a few key questions with charts and figures computed by written rules — no AI, no scores, no rankings. Rules and methods are DRAFT wording.

**DRAFT — What does rigorous evidence (RCTs or quasi-experiments) say about AI and work, learning and public services — and where is it missing?** (`socio-rigorous-evidence`)

Method: DRAFT — Studies are coded by written rules from their abstracts (method, outcomes, countries) and checked by a person; the matrix counts studies by outcome and method, and empty cells show gaps. Findings are the abstracts' own words where their licence allows; studies are never scored or combined. Charts: `evidence_matrix`, `evidence_by_country`; figures: `studies`, `causal`.

**DRAFT — How fast are firms and people adopting AI, country by country?** (`socio-adoption`)

Method: DRAFT — Eurostat's published values for enterprises using AI and individuals using generative AI, read from its API each month and shown unchanged; a new release is approved by a person. Charts: `indicators_lines`; figures: `indicator_geos`.

**DRAFT — How do public attitudes to AI differ across countries?** (`socio-attitudes`)

Method: DRAFT — Survey results exactly as published, compared across countries only within one question of one survey. Charts: `opinion_points`; figures: `opinion_countries`.

### Charts

| Chart | Label | Kind | Tracker | Rule |
|---|---|---|---|---|
| `evidence_matrix` | Evidence by outcome and method | matrix | evidence | DRAFT — One row per outcome measured, one column per method: each cell counts the studies of the tracker (a study can measure several outcomes). A map of where evidence exists and of which kind — not a measure of what it finds, never a score. Empty cells are gaps in the tracker. |
| `evidence_by_country` | Where the evidence comes from | bars | evidence | DRAFT — Number of studies per country studied, as the abstract states it (a cross-country study counts once as "Cross-country"), split into RCTs or quasi-experiments and other designs. Studies whose abstract names no country are shown as "Not stated" — never inferred — until a person adds the countries from the paper. |
| `indicators_lines` | AI adoption, country by country (Eurostat) | lines | indicators | DRAFT — The values Eurostat publishes for each country and year, unchanged (percentages; ":" = not available is left as a gap). One panel per indicator; pick a country to follow it. Countries are never ranked. |
| `opinion_points` | Public attitudes to AI, by country | points | opinion | DRAFT — The share of respondents giving each answer, exactly as the survey published it, one row per country in alphabetical order. Compare countries only within one question of one survey. |

### Headline figures

| Figure | Label | Kind | Tracker | Rule (basis) |
|---|---|---|---|---|
| `studies` | Empirical studies | count | evidence | DRAFT — Studies of the evidence tracker (each a Research Publications record). |
| `causal` | RCTs or quasi-experiments | share | evidence | DRAFT — Studies whose design compares exposed and unexposed groups by random assignment or a natural experiment. |
| `indicator_geos` | Countries with official AI-adoption statistics | distinct | indicators | DRAFT — Countries with at least one Eurostat series in the tracker (the EU-27 aggregate not counted). |
| `opinion_countries` | Countries with survey results | distinct | opinion | DRAFT — Countries with at least one published survey result in the tracker. |

Related databases (links and counts only, never their records): Global Algorithm Register (`algorithm-register`); AI Impact Assessment Registry (`impact-assessments`); AI Governance Implementation Database (`governance-implementation`).

## 4. Status, verification and approval

Items are records of the datasets named above; their states, checklist and approval follow those datasets' codebooks and COMMON.md §6. The observatory publishes nothing of its own. The first release of the observatory trackers may be approved under the "aipolicy first release — AI-checked" account only for items that passed an independent AI check against the official source; every monthly update afterwards is approved by a person.

## 5. Update frequency

The observatory view itself has no collector (Target Registry kind `observatory_view`, collector derived from research-publications, socioeconomic-evidence, socioeconomic-indicators, public-opinion-ai); its figures are recomputed from the published items. Catalogue update frequency: `monthly`. Each tracker's upkeep is given above.

## 6. Licence

CC BY 4.0 for aipolicy's own work (tracker definitions, codes, counts and charts). Catalogue wording: "aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms." Quoted words of developers, governments and publishers stay under their own terms (COMMON.md §8).

## 7. Known limitations and coverage

- DRAFT — Cross-country comparisons compare the records we hold, which depend on what each country publishes; correlation is not causation.
- DRAFT — A finding is the abstract's own words only where its licence allows reuse; otherwise we describe what the study measures, never its result. Studies are never scored, combined or ranked.
- DRAFT — Values, units, flags and labels are Eurostat's own, unchanged; nothing is estimated, filled or combined, and countries are in alphabetical order, never ranked.
- DRAFT — Results exactly as the survey organisation published them. Countries are compared only within the same question of the same survey; results of different surveys are never set against each other.

## 8. Citation

Template: aipolicy ({year}). AI Socioeconomic Impact Observatory, {edition}. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed {accessed}).

Example: aipolicy (2026). AI Socioeconomic Impact Observatory, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed 2026-12-01).

Cite this codebook as: aipolicy (2026). AI Socioeconomic Impact Observatory — tracker codebook, version 1.0.0. docs/codebooks/observatory-ai-socioeconomic.md.

## 9. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published tracker codebook, written from the tracker registry as it stands on this date. |
