# AI Impact Assessment Registry (dataset 5; M3.9–M3.12)

## In plain words (for the owner)

A record of impact assessments of AI and algorithmic systems that public bodies publish or refer to: Canada's
Algorithmic Impact Assessments, fundamental-rights impact assessments (EU AI Act Art. 27, the Dutch IAMA), DPIAs and
privacy impact assessments about AI systems, equality and human-rights assessments, public-sector AI risk assessments,
conformity documentation, independent audits and accountability reports — who assessed which system, under which
framework, whether a source states it was completed, whether the document is published, and what it covers. It is the
third observatory on the shared scaffold (`docs/OBSERVATORY-SCAFFOLD.md`), built exactly like the Enforcement & Litigation
Tracker and the Procurement & Vendor Database: one definition plus one table (`ia_assessments`, migration 105).

Four rules are built into the code, the screens and the database:

- **An assessment is not proof.** It documents what an organisation examined; it does not show that a system is lawful,
  safe, fair or compliant. Our own title and summary may not say so (blocking checklist item and a database trigger);
  a document's own conclusion can only be quoted, with its source.
- **A level is never inferred.** A risk or impact level is stored only as the document states it, verbatim, with the
  document as its source. It is never computed from questionnaire answers. A level copied from the Algorithm Register's
  own extraction blocks publication until a person has checked it in the document.
- **Planned is not completed.** A planned or required assessment is not a completed one: an assessment date, a level and
  a conclusion exist only for a completed assessment, and every stated status has the source that states it.
- **Contents are quoted or "not stated".** Risks assessed, affected groups, consultation, mitigation, human oversight and
  monitoring: the text as published with its source, or "not stated in the document". Never inferred; the collectors
  never fill them.

Links to Algorithm Register entries and to procurement records are **proposed** by rules that need **two signals** and
are shown only after a person confirms them (the scaffold refuses a system's confirmation; the database refuses a
confirmed link without a person).

**Nothing is public without a person.** Every candidate is checked, completed and published by a person. AI is off and
not used: candidates are selected by written rules.

Status (18 Nov 2026, on a copy of the preview database): see §8. Listed on the website and in the app since 18 Nov 2026
(§7; migration 125, Changelog v1.13.3); 0 records published.

## 1. Record structure (brief §4.5)

Common columns (`obs_records`): id `IA-` + 8 hex, title, summary (our words), country, other countries, jurisdiction, main
date (assessment date, else publication date), editorial state, provenance, reviewer, last checked, next review, record
and source version, approval and publication by a person. Specific columns (`ia_assessments`, migration 105):

| Brief field | Column(s) | Rule |
|---|---|---|
| ID | `obs_records.id` (`IA-…`) | stable |
| Related system | `ai_system_name`, `ai_system_entity_id` (SYS, MOD); link `ASSESSES` → Algorithm Register entry | link proposed, confirmed by a person |
| Authority / organisation | `authority_name`, `authority_entity_id` (AUTH, INST, DEPT, ORG, CO) | required |
| Country, jurisdiction | `country`, `jurisdiction` | country required |
| Type | `assessment_type` (13 kinds) + `type_basis` (stated by source / keyword rule / person) | keyword rule is a warning |
| Legal framework | `legal_framework` (EU AI Act Art. 27 / conformity, GDPR / UK GDPR Art. 35, Canada Directive on ADM, US OMB AI memo, US E-Government Act §208, UK equality duty, national guidance, other, none stated), `legal_framework_detail` | required |
| (completion) | `completion_status` (planned, required, in progress, completed, not stated) + `completion_basis` + `completion_source_url` | any stated status needs its source; results only when completed |
| Assessment date | `assessed_on` | only when completed |
| Publication date | `published_on` | |
| Author | `author_name`, `author_entity_id` | where the document names it |
| Independent reviewer | `reviewer_name`, `reviewer_entity_id`, `reviewer_source_url` | needs its own source |
| Risks assessed, affected groups, consultation, mitigation, human oversight, monitoring | `{risks,affected_groups,consultation,mitigation,oversight,monitoring}_status` / `_text` / `_source` | status required; text only when stated, with source |
| Public availability | `document_availability` (published, summary published, referred to not published, on request, not published, not stated) | "published" only with the address, an address only when published |
| Document URL | `document_url`, `document_title`, `document_language` | must be one of the record's sources |
| (level) | `risk_level_stated` (verbatim), `risk_level_scheme`, `risk_level_source`, `risk_level_basis` (checked in document / register extract) | never inferred; register extract blocks publication |
| (conclusion) | `conclusion_stated` (quoted), `conclusion_source` | both or neither |
| (sector) | `sector` | required |
| Source / evidence | `obs_sources` → `doc_documents` | an official source; one marked "establishes the status" |
| Verification | `ev_verification` (8 dimensions), `ev_claims` | |
| Last checked | `obs_records.last_checked_at`, `status_as_of` | |
| (internal) | `selection_basis` | the rule that created a candidate; never public |

Database constraints (migration 105): `ia_planned_is_not_completed`, `ia_status_has_its_source`,
`ia_risk_level_never_inferred`, `ia_conclusion_quoted_with_source`, `ia_document_with_address`,
`ia_reviewer_has_its_source`, `ia_contents_never_inferred`, and the trigger `ia_documents_never_certifies` on
`obs_records` (only rows of this dataset; it refuses our own title or summary saying a system "is/was/deemed/found/
certified … lawful/legal/compliant/safe/fair/trustworthy/non-discriminatory"; "found not lawful" is allowed). The admin
API returns each as 400 with the rule in words. A new relation `ASSESSES` was added to `obs_links` (read from its
constraint and extended).

## 2. Checklist items (besides the scaffold's)

Blocking: no certifying words in our title or summary; no results (date, level, conclusion) before completion; the
status has its source (an assessment document, summary, register entry, official publication, audit or peer review
marked "establishes the status"); a stated completion status has its source cited on the record; a level only "as
stated in the document" with the document cited (a level copied from the Register blocks); a quoted conclusion, a
document address, an independent reviewer and each stated content item with a source cited on the record; the
conditional required fields. Warnings: the kind was assigned by a keyword rule; "completed" while the summary speaks of
a planned or ongoing assessment; the summary says "was carried out" while completion is not stated. Information: "Shown
publicly with the notes: An assessment documents what an organisation examined; it does not show that the system is
lawful, safe or fair. (Not stated as completed.)"

## 3. Sources (M3.10) — free public sources only

Checked on 18 Nov 2026 with one request each through the session's proxy (not from the server):

| Source | Access | How | Licence |
|---|---|---|---|
| Canada Open Government Portal, collection "aia" (`ca-open-government-aia-ckan`) | public, **no key** (CKAN `package_search?fq=collection:aia`, HTTP 200, 40 datasets; robots.txt allows `/data/api`, crawl-delay 20 s) | **collected weekly** by the registry's connector; catalogue metadata only | Open Government Licence – Canada (stated on each dataset) |
| Algorithm Register sources that state assessments: `ca-aia-open-government` (39 entries), `nl-algoritmeregister` (514 "yes"), `uk-atrs` (108), `us-federal-ai-inventory-2025` (162), `us-ct-ai-inventory` (28), `ca-toronto-ai-register` (3), `fr-odap-inventaire` (6) | public (already registered) | read through the Register's impact-assessment field → candidates by the seed (§4) | as registered (OGL-Canada, NL reuse statement, OGL v3.0, US public domain, CC0 …; Toronto not stated — flagged in the Register) |
| EU AI Act database (`eu-ai-act-database`) | not available yet (already registered, `not_collected_technical`) | will hold summaries of public deployers' FRIAs (Art. 49, Annex VIII C) | — |
| Netherlands, central-government DPIAs (`nl-rijksoverheid-dpia`) | public (HTTP 200; robots.txt allows) | registered, **read by a person** (no machine-readable listing) | CC0 1.0 ("Voor deze website geldt de Creative Commons zero-verklaring") |
| US DHS privacy impact assessments (`us-dhs-privacy-impact-assessments`) | **not collected: refused** (HTTP 403 to the automated request) | a person may read it; PIA links in the federal inventory reach the registry through the seed | public domain |
| Commercial AI risk/audit/assessment databases (`int-commercial-ai-assessment-databases`) | **not collected: paid access** | never | |

What the Canadian connector reads: the catalogue entry (title, institution, dates, licence, description, file list).
The assessment documents are linked, not downloaded; the JSON questionnaire files are **never read** (they hold the
answers, the respondent's name and job title, and no stated level — computing a level from the answers would be
inference). Catalogue contact e-mails are never read into a record. No EU or member-state FRIA register exists as a
free public source today; FRIAs are recorded when an organisation publishes one (a person adds it) or when the EU
database opens.

## 4. Selection rules (deterministic, no AI)

**Algorithm Register seed** (`seed.ts`): register entries (not withdrawn, not hidden) whose source states an assessment
(`impact_assessment = 'yes'`) give candidates in two cases only:

1. **Addresses** in the entry's impact-assessment field. An address the source **labels** as the document ("results
   document:", "PIA link:", "AIPD publique :") is one candidate with that document ("published"). The entry's other
   addresses (privacy notices, blog posts, guidance pages such as a DPA's DPIA explainer) are only cited — on the
   labelled candidate, or together on one candidate of the entry for a person to check. An address in a sentence about a
   planned or pending assessment ("to be posted … pending", "will be carried out", "voert … uit") is never the document.
2. **Structured completion statements** of the source's own field: US federal inventory "AI impact assessment completed:
   Yes"; Connecticut "Impact Assessed: Yes"; French ODAP "AIPD publique : Non (mais réalisée)" (a DPIA carried out, not
   published). Completion is then "completed, stated by the source", with the entry as its source.

Entries that only name an assessment in free text, without an address, are counted (`no_address`) and left for a person:
a register sentence such as "a DPIA will be carried out" is not an assessment record.

The kind is read by written keyword rules in a fixed order (AIA / évaluation de l'incidence algorithmique; FRIA / IAMA;
PIA; DPIA / GEB / AIPD; HRIA; equality impact assessment / EqIA / PSED; "AI impact assessment"; DEDA / ethics
assessment) and marked "keyword rule" unless the source's own label names it. Completion is set only where the source
states it (rule 2) and for Canadian published AIA results (the Directive on Automated Decision-Making requires the final
results to be released once the assessment is complete). A level is copied only from the Register's own extraction of a
Canadian results document ("Impact Level: N"), with the basis "copied from the Algorithm Register's extraction" — a
blocking checklist item until a person checks it in the document. Nothing else is filled: no conclusion, no contents, no
legal framework except Canada's (named by the source), no reviewer (the US inventory's "Independent review: CAIO
Review" describes an internal review: noted for the person, not recorded as an independent reviewer). E-mail addresses
in register text are removed from review notes.

**Canada collection** (`collect.ts`): every dataset of the portal's "aia" collection becomes a candidate (kind and
framework stated by the source), except the AIA questionnaire itself (title "Algorithmic Impact Assessment", rule
`excluded`) and datasets whose page or document is already cited by a record of the registry (a candidate from the
Register seed): the same assessment never makes two candidates. Completion is left "not stated" and the level empty: a
person reads both in the document.

## 5. Connector and collection (M3.11)

`connectors.ts`: one dataset connector on the shared interface, claimed by `connector_config.adapter = 'ckan-aia'`,
through the one HTTP client (robots.txt, politeness, SSRF guard), paging with `start`/`rows` up to `max_pages`. It returns
the API responses as documents (stored by licence, M4.4) and one item per dataset. `collect.ts`: `collectForAssessments`
(refuses unlinked, switched-off and non-free sources), one candidate per dataset (key `collected:<source>:ckan:<id>`),
review note naming the rule and what a person must read in the document; entities matched only by exact name (none
created). Queue job `impact_assessment_collect_source` (one per source and day; transient failures retried); worker job
`impact-assessments-collect` daily 05:55 UTC queues sources whose last attempt is older than their frequency (weekly).
Admin: *Observatories → Impact Assessments → "Queue collection"* and *"Link sources, create candidates from the Algorithm
Register and propose related records"*.

Tests use a saved real response committed as a fixture (`api/test/fixtures/impact-assessments/ckan-aia.json`: 4 of the
40 datasets, trimmed, catalogue contact e-mails and user ids removed, licence in the file).

## 6. Relationships (M3.12) — `links.ts`

Proposed only, never confirmed automatically:
- **assessment → Algorithm Register entry** (`ASSESSES`): signal 1, the same organisation (the record's organisation
  entity is the entry's public-body entity or that department's parent, or the same folded name in the same country);
  signal 2, the same document (an address the record cites is exactly the entry's page — inventories address rows as
  `file#row`, so the fragment counts — or the record's assessment document appears in the entry's impact-assessment
  field, e.g. one PIA covering several systems) or the same system name. Other addresses (guidance pages, privacy
  notices) are never a signal. One signal alone proposes nothing; a record matching more than 20 entries is ambiguous and
  gets none. Seeded candidates carry the link to their own entry
  (basis "seed origin": the entry itself states the assessment and names the same public body).
- **procurement → assessment** (`HAS_ASSESSMENT`, on the procurement record): the Procurement database's own rule
  (`procurement/links.ts`, same authority entity + a shared document or the same AI system entity), run by its
  "prepare" action; this registry writes the mentions it reads (roles `authority`, `ai_system`). Tested end to end.
Public pages show only confirmed links to public records.

## 7. Public explorer and API — listed since 18 Nov 2026 (migration 125)

API `/v1/impact-assessments` (scaffold §6): list with filters and facets (kind, framework, completion, availability, six
contents, sector, country, year), detail with labels and definitions, meta, methodology, changes, CSV/Excel/JSON behind
the reader-account gate.

Listed under the owner's instruction of 18 Nov 2026, evening (`docs/architecture/DECISIONS.md`, "Procurement decisions",
item 1: observatory databases listed on the website like the others, with downloads), exactly as Enforcement and
Procurement were (`docs/ENFORCEMENT.md` §5; Changelog v1.13.3). The draft texts in `site/src/content/impact-assessments.json`
are approved unchanged, apart from what listing needs: the draft banner removed, the panel labels added ("I", "Database ·
In development", "Records published", "Countries"), the download line "Download (CSV, Excel, JSON) — free reader account"
(JSON added) and the shared labels of the other two databases ("Use the data", "Download as CSV/Excel/JSON", the
licence-columns sentence, "Licence of the source content").

- **Pages:** `/impact-assessments/` (explorer) and `/impact-assessments/methodology/` indexed and in the sitemap;
  `/impact-assessments/record/?id=IA-…` stays `noindex` and out of the sitemap, like every record page. Hub breadcrumb
  ("Intelligence Hub / AI Impact Assessment Registry"). Empty state: "No assessment has been published yet. Records
  appear here once a person has checked them against their sources."
- **Intelligence Hub entrance** (website and app): panel "I" after the Enforcement and Procurement panels
  (`HubEntrance.jsx` `ObservatoryPanels`), "Records published" and "Countries" read live from
  `/v1/impact-assessments/meta` (published records only). **Explore menu** (header, mobile menu) and the app's More →
  Explore group list it.
- **Downloads** ("Use the data", `components/observatory/UseData.jsx`): CSV, Excel and JSON of the published records with
  the current filters, through `DownloadLink` (free reader account, ticket, `reader_downloads`); two licence columns per
  record (aipolicy's work CC BY 4.0; the source content's own licence from the source registry). The record page shows
  each source's licence.
- **API and dataset list:** migration 125 sets `ds_datasets.public = true` (listed by `/v1/datasets`), replaces the
  internal "Planned (brief §4.5)…" description by `explorer.description` and sets the coverage to `common.devNote`
  (both verbatim; `test/datasets.test.ts`); name and citation unchanged. `methodology.wording` is `approved`.

## 8. Status on a copy of the preview database (18 Nov 2026)

Run on `scratchpad/p3c-pg` (copy of `p3b-pg`; migrations 095–105, 110, 115 applied):

| | |
|---|---|
| Sources linked | 12 (1 collected, 7 via the Register, 1 read by a person, 1 not yet available, 1 refused, 1 paid) |
| Register entries stating an assessment | 860 (not withdrawn, not hidden) |
| Candidates created | **273** — 96 with a labelled document, 77 with addresses to check, 100 structured completion statements; US 167, NL 57, CA 39, GB 6, FR 4 |
| By kind | algorithmic/AI impact 140, PIA 70, DPIA 54, FRIA 1, not read 8 |
| Not seeded | 564 without an address (left for a person); 46 sharing a document already cited by another candidate |
| Levels | 39 copied from the Register (Impact Level 2: 23, Level 1: 16), all "register extract" → blocking until checked |
| Links | 273 seed-origin + 31 shared-document + 3 same-name, all **proposed**; 0 confirmed; procurement → assessment 0 |
| Collection | `ca-open-government-aia-ckan` refused by the sandbox's fail-closed DNS (recorded); the first live run happens on the server |
| Published | **0** |

Review, versions and search reconciliations passed.

## 9. Rollback

`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'impact-assessments'` (a planned dataset may not be
public): every public route answers 404; records stay internal. To unlist the pages as well, remove the Hub panel, the
Explore entries (`content/navigation.json` `exploreMenu`, `content/app.json`) and add the pages back to the sitemap
exclusion. Dropping the trigger `ia_documents_never_certifies` restores plain writes to `obs_records`.

## 10. Deferred

A reader for the assessment documents themselves (PDF text → the six contents as **suggestions** for a person, never
filled automatically; class B once AI is allowed, or fixed-rule extraction of the Canadian results template); a FRIA
source once the EU database opens (Art. 49/71); DPIA listings of further governments and DPAs (read by a person until a
machine-readable listing exists); a candidate step for register entries that name an assessment without an address
(about 640 today: kept out to avoid a review queue of sentences — owner decision B8, 24 Nov 2026: **no**, a person adds one when the document is found); ~~raw storage of the CKAN responses keeps the catalogue's
functional contact e-mails~~ — owner decision B6 (24 Nov 2026): metadata only; the connector marks every response
`metadataOnly` and the runner stores metadata and checksum only (copies stored before that date are not deleted by the
code; see implementation-status §9 of 24 Nov 2026);
public pages per organisation and statistics on assessment disclosure ([COPY]).
