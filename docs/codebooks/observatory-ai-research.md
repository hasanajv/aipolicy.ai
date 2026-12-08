# AI Research Intelligence Observatory — tracker codebook

**Codebook version 1.0.0** · written 2026-12-01 from the code · observatory key `ai-research` · catalogue id `ai-research-observatory` (status `in_development`, not yet listed in the public catalogue) · stage `active`.

Machine-readable: [`json/observatory-ai-research.json`](json/observatory-ai-research.json). Source of truth: `api/src/modules/observatories/trackers/` (`registry.ts`, `safety-geopolitics.ts`, `risk-socioeconomic.ts`, `types.ts`, `query.ts`). Shared conventions: [COMMON.md](COMMON.md).

## 1. Purpose and scope

DRAFT — What AI research is being published, where, by whom and on which topics — and when the field meets.

An observatory is a monitoring service with its own sources and trackers ("what is changing, what does it mean"); it is not a database. Under the dividing rule (owner decision of 1 Dec 2026), a legal or official governance instrument lives in a database once; an observatory shows it only as a view that links back. A tracker is **defined, not programmed**: it reads one record type of the shared scaffold (or, for a database view, an SQL view), with a written scope rule, fields with codebooks, filters, sorts, charts and notes. No AI is used anywhere in a tracker; ordering is never a ranking (`trackers/types.ts`).

Datasets this observatory shows (Target Registry): [`research-publications`](research-publications.md), [`observatory-developments`](observatory-developments.md).

## 2. Trackers

| Tracker | Reads | View | Scope (in words) |
|---|---|---|---|
| [Research Publications (database)](#tracker-papers) | `research-publications` / `rp_publications` | link | Every Research Publications record (found through OpenAlex and the arXiv listings by written topic queries and keyword rules). |
| [Conference calendar](#tracker-conferences) | `observatory-developments` / `obd_developments` | calendar | Developments of the AI Research observatory of the kind "conference" (the curated list). |

<a id="tracker-papers"></a>
### Tracker: Research Publications (database) (`papers`)

DRAFT — The papers are records of the Research Publications database. The observatory counts them by topic, institution and month and opens the database with the same filter; it does not list them.

**Unit of observation:** one item = one record of `research-publications` (one publication), read from `rp_publications`. Field-level codebook of the underlying records: [research-publications.md](research-publications.md).

**View `link`:** the items are records of the database Research Publications (`research-publications`); the observatory never lists them, it shows counts and opens /research-publications/.

**Scope rule.** Every Research Publications record (found through OpenAlex and the arXiv listings by written topic queries and keyword rules).

**Inclusion criteria (verbatim from code):**

- DRAFT — AI-policy relevance rule v2: a paper in English that names AI (in its title or abstract) and is about AI policy — a policy term in its title, or at least two different policy terms in the abstract of a paper whose title names AI. Words with technical meanings (risk, bias, policy, safety, transparent, explainable) do not count on their own.
- DRAFT — Found by written OpenAlex queries and the arXiv listings of cs.AI, cs.CL, cs.CY, cs.LG; a person confirms each paper. Papers in other languages wait for a person (the rules are written in English).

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
| `topics` | Topics | enum_list | topics of this observatory (taxonomy version 2) | By written keyword rules (or a person); see Sources & method. | `t.topics` |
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

Allowed values of **`topics`** (Topics):

| Code | Label | Definition |
|---|---|---|
| `academic_publications` | Academic publications | Peer-reviewed journal articles and conference papers. |
| `working_papers` | Working papers and preprints | Working papers and preprints (not peer-reviewed). |
| `research_reports` | Research reports | Reports of research institutes and public bodies. |
| `scientific_conferences` | Scientific conferences | Papers presented at scientific conferences. |
| `institutional_research` | Institutional research | Research published by an institution under its own name. |
| `research_methods` | New research methodologies | Publications that present a new method or dataset for AI research. |
| `research_debates` | Major research debates | Publications that are positions, critiques or surveys of a debate. |
| `emerging_topics` | Emerging academic topics | Topics a person marks as emerging; never assigned by a rule. |
| `ai_governance_regulation` | AI governance and regulation | Research on how AI is governed: law, regulation, public policy, standards and accountability of AI. |
| `privacy_copyright` | Privacy, data protection and copyright | Research on personal data, privacy and intellectual property in AI. |

Allowed values of **`policy_topics`** (AI-policy topics):

| Code | Label | Definition |
|---|---|---|
| `academic_publications` | Academic publications | Peer-reviewed journal articles and conference papers. |
| `working_papers` | Working papers and preprints | Working papers and preprints (not peer-reviewed). |
| `research_reports` | Research reports | Reports of research institutes and public bodies. |
| `scientific_conferences` | Scientific conferences | Papers presented at scientific conferences. |
| `institutional_research` | Institutional research | Research published by an institution under its own name. |
| `research_methods` | New research methodologies | Publications that present a new method or dataset for AI research. |
| `research_debates` | Major research debates | Publications that are positions, critiques or surveys of a debate. |
| `emerging_topics` | Emerging academic topics | Topics a person marks as emerging; never assigned by a rule. |
| `ai_governance_regulation` | AI governance and regulation | Research on how AI is governed: law, regulation, public policy, standards and accountability of AI. |
| `privacy_copyright` | Privacy, data protection and copyright | Research on personal data, privacy and intellectual property in AI. |

Allowed values of **`preprint`** (Preprint or not):

| Code | Label | Definition |
|---|---|---|
| `preprint` | Preprints | Not peer-reviewed as such. |
| `other` | Other publications |  |

Columns shown: `title`, `authors`, `venue`, `date`, `type`, `topics`. Filters: `type` (enum), `open_access` (enum), `topics` (enum_list). Sorts: Published (newest first); Title (A–Z); Venue (A–Z) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Inclusion follows written topic queries; it says nothing about a paper's quality or importance. No citation counts.
- DRAFT — A preprint is not peer-reviewed as such.

**Badges:** "Preprint" when `t.publication_type = 'preprint'` — Not peer-reviewed as such.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | monthly_collector |
| Sources | int-openalex-api, int-arxiv-rss |
| Expected review load | about 60–120 candidates a month after the relevance rule; about 90 minutes a month |
| When a source breaks | OpenAlex answers "too many requests" with a wait and one retry; the queries already answered are kept. A failed source shows in the admin's source health; the page states the date of the last collection. |
| Maintained by | AI Research reviewer — admin: Observatories › AI Research Intelligence › Trackers (review list) |

<a id="tracker-conferences"></a>
### Tracker: Conference calendar (`conferences`)

DRAFT — Major AI and AI-policy conferences from a small curated list, with the dates and place their official page states. Checked against the official page every month.

**Unit of observation:** one item = one record of `observatory-developments` (one development), read from `obd_developments`. Field-level codebook of the underlying records: [observatory-developments.md](observatory-developments.md).

**Scope rule.** Developments of the AI Research observatory of the kind "conference" (the curated list).

SQL (over `o` = `obs_records`, `t` = the item table): `t.observatory = 'ai-research' AND t.kind = 'conference'`

**Inclusion criteria (verbatim from code):**

- DRAFT — A curated list of major AI and AI-policy conferences (conferences.ts); a conference is listed when its official page states its dates.

**Item title:** `o.title` · **Item date:** `t.event_date`

The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).

**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):

| Key | Label | Kind | Codebook | Note shown with the value | Value (SQL) |
|---|---|---|---|---|---|
| `name` | Conference | text |  |  | `o.title` |
| `date` | Starts | date |  |  | `t.event_date` |
| `end_date` | Ends | date |  |  | `t.end_date` |
| `location` | Place | text |  |  | `t.location` |
| `organiser` | Organiser | text |  |  | `array_to_string(t.actors, '; ')` |
| `quote` | Official page says | text |  | The dates line as the official page shows it. | `t.source_quote` |
| `official_url` | Official page | url |  |  | `coalesce(t.official_url, t.source_url)` |
| `evidence_status` | Evidence status | enum | `observatory-developments`.`evidence_status` |  | `t.evidence_status` |

Allowed values of **`evidence_status`** (Evidence status):

| Code | Label | Definition |
|---|---|---|
| `announced_by_actor` | Announced by the actor | The organisation that did it says so itself (its newsroom, blog or official account). Not independently verified. |
| `official_record` | Official record | A public body's own record (a register, a gazette, an official decision). |
| `reported_by_third_party` | Reported by a third party | Reported by a source other than the actor (press, research, an evaluator). |
| `scheduled_by_organiser` | Scheduled by its organiser | An upcoming event as its organiser's official page states it; dates can change. |

Columns shown: `name`, `date`, `end_date`, `location`, `quote`. Filters: none. Sorts: Date (soonest first) (default `date`). Sorts are by date, name or title — never by a benchmark, a count or a score.

**Notes shown beside the tracker:**

- DRAFT — Dates and place as the organiser's official page states them; dates can change. A small curated list, not every conference.

**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).

**Upkeep:**

| Upkeep | Value |
|---|---|
| Path | collector_and_manual |
| Sources | int-observatory-conference-pages (each conference's official page) |
| Expected review load | about 1–3 a month; about 15 minutes a month |
| When a source breaks | When the dates line is no longer on the official page word for word, the collection notes it and a person updates the entry (conferences.ts); nothing is guessed. |
| Maintained by | AI Research reviewer — the curated list in the code (conferences.ts), approvals in the admin |

## 3. Key questions, charts and headline figures

Each observatory answers a few key questions with charts and figures computed by written rules — no AI, no scores, no rankings. Rules and methods are DRAFT wording.

**DRAFT — Which AI-policy research topics are growing?** (`growing_topics`)

Method: DRAFT — Papers per month for each AI-policy topic on one shared scale; the figure compares two three-month counts. Counts of what the written queries found, not of all research. Charts: `topic_trends`; figures: `rising_topics`.

**DRAFT — Which institutions publish on which topics?** (`institutions_topics`)

Method: DRAFT — Institutions are identified by their ROR identifier only; a paper counts for every institution in its affiliations and every topic it has. Charts: `institutions_by_topic`; figures: `institutions_on_topics`.

**DRAFT — How much of this research is peer-reviewed?** (`peer_review`)

Method: DRAFT — The publication type as the source states it; a preprint is not peer-reviewed as such. It says nothing about a paper's quality. Charts: `preprints_by_month`; figures: `preprints`.

**DRAFT — When does the field meet next?** (`when_field_meets`)

Method: DRAFT — The curated conference calendar, dates and place as each official page states them; checked again every month. Charts: ; figures: `next_conference`, `upcoming_conferences`.

### Charts

| Chart | Label | Kind | Tracker | Rule |
|---|---|---|---|---|
| `papers_by_topic` | AI-policy research in the tracker, by topic | bars | papers | DRAFT — Number of papers per AI-policy topic (a paper can have several; by written keyword rules), split into preprints and other publications. Counts of what the tracker holds — not citations, not importance. |
| `topic_trends` | Topic trends: papers per month, by AI-policy topic | multiples | papers | DRAFT — Number of papers in the tracker per month of publication, for each AI-policy topic (a paper can have several topics). One shared scale. A count of what the tracker holds; not citations, not importance. |
| `institutions_by_topic` | Which institutions publish on which topics | matrix | papers | DRAFT — For the 12 institutions (matched by ROR identifier) named in the most papers' affiliations, the number of their papers on each of the 8 AI-policy topics with most papers (every topic can be opened in Research Publications). A count of what our written queries found — not a measure of an institution's output or quality. |
| `preprints_by_month` | Papers per month: preprints and other publications | stacked | papers | DRAFT — Number of papers in the tracker per month of publication, split into preprints (not peer-reviewed as such) and every other type of publication. |
| `open_access_by_month` | Papers per month, by open access | stacked | papers | DRAFT — Number of papers in the tracker per month of publication, split by whether the publication is open access as its index states it. |

### Headline figures

| Figure | Label | Kind | Tracker | Rule (basis) |
|---|---|---|---|---|
| `papers` | Papers counted (Research Publications) | count | papers | DRAFT — Records of the Research Publications database (its inclusion rule: AI-policy relevance v2); the papers are listed in the database, not here. |
| `institutions` | Institutions (by ROR identifier) | distinct | papers | DRAFT — Distinct research institutions named in the papers' affiliations, matched by ROR identifier only. |
| `top_topic` | Most frequent AI-policy topic | top | papers | DRAFT — The AI-policy topic with the most papers in the tracker (written keyword rules); a count, not importance. |
| `next_conference` | Next conference | next | conferences | DRAFT — From the curated calendar, dates as the official page states them. |
| `preprints` | Preprints | share | papers | DRAFT — Not peer-reviewed as such. |
| `rising_topics` | Topics with more papers in the last three months than in the three before | rising | papers | DRAFT — For each AI-policy topic, the papers of the last three full months against the three months before (at least two papers in the later period). Two counts compared, in name order — not a growth rate, not a ranking. |
| `institutions_on_topics` | Institutions with at least one AI-policy paper | distinct | papers | DRAFT — Distinct institutions (ROR) named in papers with at least one topic by the keyword rules. |
| `upcoming_conferences` | Conferences in the calendar from today | count | conferences | DRAFT — Conferences of the curated list whose official page states dates from today on. |

Related databases (links and counts only, never their records): Research Publications (`research-publications`); AI System Evaluation & Audit Database (`evaluations`); Global AI Law & Standards Database (`law-and-standards`).

## 4. Status, verification and approval

Items are records of the datasets named above; their states, checklist and approval follow those datasets' codebooks and COMMON.md §6. The observatory publishes nothing of its own. The first release of the observatory trackers may be approved under the "aipolicy first release — AI-checked" account only for items that passed an independent AI check against the official source; every monthly update afterwards is approved by a person.

## 5. Update frequency

The observatory view itself has no collector (Target Registry kind `observatory_view`, collector derived from research-publications, observatory-developments); its figures are recomputed from the published items. Catalogue update frequency: `monthly`. Each tracker's upkeep is given above.

## 6. Licence

CC BY 4.0 for aipolicy's own work (tracker definitions, codes, counts and charts). Catalogue wording: "aipolicy's own work (topic classification, tables). Bibliographic metadata keeps its source's terms (arXiv and OpenAlex metadata: CC0)." Quoted words of developers, governments and publishers stay under their own terms (COMMON.md §8).

## 7. Known limitations and coverage

- DRAFT — Trends are counts of publications we hold per topic and month; they are not citation counts or measures of importance.

## 8. Citation

Template: AIPolicy ({year}). AI Research Intelligence Observatory, {edition}. https://aipolicy.ai/observatories/ai-research/ (accessed {accessed}).

Example: AIPolicy (2026). AI Research Intelligence Observatory, data as of 2026-12-01. https://aipolicy.ai/observatories/ai-research/ (accessed 2026-12-01).

Cite this codebook as: AIPolicy (2026). AI Research Intelligence Observatory — tracker codebook, version 1.0.0. docs/codebooks/observatory-ai-research.md.

## 9. Version and changelog

| Version | Date | Change |
|---|---|---|
| 1.0.0 | 2026-12-01 | First published tracker codebook, written from the tracker registry as it stands on this date. |
