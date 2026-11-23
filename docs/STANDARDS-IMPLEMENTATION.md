# Standards Implementation Tracker (dataset 11; M3.17–M3.20)

## In plain words (for the owner)

A record of what happens to AI-related standards **after** they are published: a harmonised-standard reference published
in the EU Official Journal, a reference in a law, an adoption by another standards body, official guidance, a public body
stating in its algorithm register that it uses a standard for a system, and certifications or declarations of conformity
that a named body states. One record is one piece of evidence about one version of one standard. It complements the
Global AI Law & Standards Database (dataset 3), which describes the standards themselves; it does not repeat them. It is the
fifth observatory on the shared scaffold (`docs/OBSERVATORY-SCAFFOLD.md`), built exactly like Evaluations and Impact
Assessments: one definition plus one record table (`std_adoptions`) and a small catalogue of standard versions
(`std_standards`), migration 135.

Six rules are built into the code, the screens and the database:

- **A standard's publication is not its adoption.** A claim needs evidence other than the publication, and the body that
  publishes a standard is never recorded as adopting or applying it by publishing it (constraint
  `std_publication_is_not_adoption`; blocking item).
- **A claim only with a source that names the adopting body.** Referenced, required, adopted, recommended, use stated,
  certified, conformity declared, planned, withdrawn — each needs the body a source names, that source, and the source's
  own words quoted (`std_claim_names_its_adopter`, `std_adopter_has_its_source`). The seed and the collector never fill a
  body or a claim; a candidate starts as "no claim recorded yet".
- **Never inferred that an organisation complies with or implements a standard.** Our words may not report an adoption,
  use or certification that is not recorded as stated by a source (blocking item); "complies / compliant / conforms / in
  conformity with / meets the requirements of" are refused in our title and summary (trigger `std_never_says_complies`;
  "presumption of conformity" and "declaration of conformity", names of legal mechanisms, are allowed).
- **Harmonised or referenced in law only with the official reference** — the act, its address and the source that shows it
  (`std_recognition_with_official_reference`). The link to the Law & Standards record of that law is **proposed** (two
  signals) and confirmed by a person.
- **Versions are separate.** The catalogue has one row per version; a record states the version its source names (with the
  source) or says "not stated" and is then linked to no catalogue row (`std_version_stated_with_source`, trigger
  `std_versions_separate`).
- **No standard text.** The catalogue has no text column; a quotation is a short passage (≤ 1,500 characters) of the
  evidence — a law, an official act, a register entry — with its source (`std_quote_is_short`); a quotation from a standards
  store's site is a warning. Standards texts are sold and stay "not collected: paid access".

**Nothing is public without a person.** Every candidate is checked, completed and published by a person. AI is off and not
used: candidates are selected by written rules.

## 1. Record structure (brief §4.11)

Common columns (`obs_records`): id `ST-` + 8 hex, title, summary (our words), country (of the body or law; `EU` for Union
acts), jurisdiction, main date (the date the source gives, else the standard's publication date), editorial state,
provenance, reviewer, last checked, versions, approval and publication by a person. Specific columns (`std_adoptions`):

| Brief field | Column(s) | Rule |
|---|---|---|
| Standard | `standard_reference` (as the source writes it, required), `standard_id` → `std_standards` (one version), `standard_title`, `standard_kind`, `standard_scope` (AI-specific / general standard applied to an AI system) | free metadata only |
| Body | `standard_body` (the body that publishes it, required) | never the adopter by publishing |
| Version | `version_status` (stated / not stated, required), `standard_version`, `version_source` | separate versions |
| Publication date | `standard_published_on` | a publication is not an adoption |
| (text) | `text_access` (sold / free / not stated) | text never reproduced |
| Jurisdiction | `country`, `jurisdiction` (common) | |
| Legal recognition, referencing legislation | `recognition_kind` (harmonised reference published, referenced in law, mandatory, presumption or defence, recommended in official guidance), `official_reference`, `official_reference_url`, `official_reference_source`; link `REFERENCED_IN_LAW` → Law & Standards record | only with the official reference |
| Adoption status | `adoption_status` (10 values, default "no claim recorded yet"), `evidence_type` (recognition in law, adoption by another standards body, use stated by a public body, policy reference, official implementation guidance, certification or accreditation scheme, certification stated, declaration stated, other), `evidence_basis` | only as stated |
| (who) | `adopting_body_name`, `adopting_body_entity_id`, `adopting_body_kind`, `adopter_source`, `adopter_basis` | named by a source |
| Implementation evidence | `evidence_text` (the source's words), `evidence_source` | short passage, with source |
| Certification / conformity references | `certification_body_name`, `certificate_reference`, `certification_source` | with the certifier |
| Public-sector application | `evidence_type = public_sector_application`, `organisation_name` / `_entity_id`, `system_name` / `_entity_id`, `sector` | the organisation concerned is not an adopter by itself |
| Implementation guidance | `evidence_type = implementation_guidance` | |
| (date) | `effective_on`, `effective_source` | with its source |
| Source, verification | `obs_sources` → `doc_documents`; `ev_verification` (8 dimensions); `ev_claims` | an official source "establishes the status" |
| (internal) | `selection_basis` | never public |

The migration plan's `std_standards` is the catalogue of versions and `std_adoptions` the record table (it holds every kind of
implementation evidence, not only adoptions).

**Catalogue** (`catalogue.ts`, upserted by the prepare step; 17 versions): ISO/IEC 42001:2023, 23894:2023, 22989:2022,
23053:2022, 42005:2025, 42006:2025; EN 18286:2026 (reference and title as the Annex of Commission Implementing Decision (EU)
2026/2274 lists them); NIST AI 100-1 (AI RMF 1.0) and NIST AI 600-1 (2024); IEEE 7000-2021 (IEEE SA page: published
2021-09-15, free through the IEEE GET Program); GB 45438-2025; and general standards that registers name for AI and
algorithmic systems: WCAG 2.1 and 2.2 (W3C), ISO/IEC 27001:2022, ISO 31000:2018, ISO 14971:2019, ISO/IEC 19794-5:2011. iso.org
answered a challenge page to automated requests, so ISO rows carry the reference and year only and no address (a person
adds it). Each family has a written match rule that reads the version only where the text states it with the reference.

## 2. Checklist items (besides the scaffold's)

Blocking: no "complies / conforms" in our words; a claim recorded (or the candidate rejected); no adoption, use or
certification in our words without a recorded claim; publication is not adoption (the publishing body is not the
adopter; a claim has its kind of evidence); the adopting body with its source on the record; the source's words quoted
from a source on the record; recognition in law with the official reference among the sources; a stated version with its
source; a certification with its source; an official source "establishes the status". Warnings: a quotation from a
standards body's store; the kind of evidence by keyword rule; an adoption or use in our summary without saying who states
it; a plan (shown as a plan, never as an adoption). Information: "Shown publicly with the note: This record shows what
<body> states about <standard> (version …), with its source. A standard's publication is not its adoption, and this record
does not show that anyone complies with the standard."

Normalisation: the main date; `adoption_status` defaults to "no claim recorded yet", `text_access` to "not stated". Nothing
else is filled.

## 3. Sources (M3.18) — free public sources only

Checked on 23 Nov 2026 with one request each through the session's proxy (not from the server):

| Source | Access | How | Licence |
|---|---|---|---|
| European Commission, Standardisation of the AI Act (`eu-ec-ai-act-standardisation`) | public (HTTP 200; robots.txt allows `/en/policies/`) | **collected monthly**, generic `html_listing`, `any_host`, link pattern = EUR-Lex ELI or OJ L addresses | CC BY 4.0 (Commission legal notice) |
| EU Official Journal: implementing decisions on harmonised standards for AI (`eu-oj-harmonised-standards-ai`) | public, but EUR-Lex answered an automated request with an empty challenge response (HTTP 202) | read through the documents already retrieved for Law & Standards records (seed) and by a person | reuse free with acknowledgement (Decision 2011/833/EU) |
| EUR-Lex RSS (`eu-eurlex-rss`) and web service (`eu-eurlex-webservice`) | already registered (off; the web service needs the free account the owner creates) | linked, not collected | as registered |
| Algorithm registers (`nl-algoritmeregister`, `uk-atrs`, `us-federal-ai-inventory-2025`, `us-sf-ai-use-inventory`, `gb-sct-ai-register`, `es-pv-catalogo-algoritmos`, `fi-helsinki-ai-register`, `au-nsw-ombudsman-adm-compendium`, `eu-jrc-pstw`) | public (already registered) | read through the seed (§4) | as registered |
| CEN-CENELEC AI (JTC 21) topic page (`eu-cen-cenelec-ai-topic`) | public (HTTP 200; robots.txt answers "page not found") | read by a person | no licence stated (the legal-notice address is "page not found"): link only |
| CEN-CENELEC standards search (`eu-cen-cenelec-catalogue`) | **not collected: robots** (`Disallow: /` for every agent) | a person may look up a reference | |
| ISO catalogue and ISO Open Data (`int-iso-catalogue`) | **not collected: refused** (challenge page, HTTP 403, for robots.txt and the open-data page) | a person may read the free entries | |
| ETSI TC SAI (`int-etsi-sai`) | public (HTTP 200; robots.txt allows) | read by a person, metadata only | deliverables free to download; reproduction needs an ETSI licence |
| IEEE SA standard pages (`int-ieee-sa-standards`) | public (HTTP 200; robots.txt allows general agents) | read by a person, metadata only | |
| NIST AI RMF pages (`us-nist-ai-rmf`) | public (HTTP 200) | read by a person | NIST public information |
| ISO, IEC, CEN-CENELEC full texts (`int-iso-standards-texts`, `int-iec-standards-texts`, `eu-cen-cenelec-standards-texts`, registered in M1.5) | **not collected: paid access** | never | |

Catalogue addresses checked the same day: W3C WCAG 2.1 and 2.2 (HTTP 200), IEEE 7000 page (200), NIST AI RMF (200), the
Commission legal notice (200). The Cellar SPARQL endpoint (publications.europa.eu) answered 200 but holds no result yet for
the 2026 act. National standards bodies' free news pages are not registered yet (deferred, §10).

## 4. Selection rules (deterministic, no AI) — `seed.ts`, `collect.ts`

**Official Journal seed.** Documents already in the document store (retrieved for Law & Standards records by the
verification) whose address is a EUR-Lex act, whose text says that "the reference of the harmonised standard … is hereby
published in the Official Journal", whose title passage is the act's own title, and whose Annex passages list a European
standard reference with its year. One candidate per act and standard (key `official-journal:oj:YYYY/N:<reference>`). Filled,
all from the act, with the act as the source: the reference and the title of the standard as the Annex lists them, the
version (the year of the reference), "recognition in law — harmonised-standard reference published", the official
reference (the act's own title), the European Commission as the body that issues the act (its title names it), the
sentence quoted, the date the act states for itself as a step. Never a statement that anyone applies or complies.

**Algorithm Register seed.** Entries (not withdrawn, not hidden) whose own text (description, impact-assessment, oversight,
legal-basis and notes fields) names a catalogue standard. The entry's text is split into its sentences, list items and
lines; addresses are removed before matching (a link to `…/TR/WCAG22/` names nothing); a family named once with its
version and once without in the same entry gives one candidate (the versioned one). One candidate per entry, family and
stated version (key `algorithm-register:<entry>:<family>:<version|nv>`). Filled: the standard as the entry writes it; the
version only where the entry states it with the reference (then the catalogue version); the catalogue's body, kind, scope and
text access; the entry's sentence quoted (e-mail addresses removed); the organisation and system as the entry names them;
kind "use stated by a public body" by keyword rule (a warning); a proposed link to the entry (seed origin). **Never filled:**
the adopting body and the claim — an entry may report a supplier's statement ("Dscout states that … ISO 42001 …"), a
requirement, a plan or a legal list, so a person reads the entry and records who states what. Lines that list laws (for
example "Baseline Informatiebeveiliging Overheid") name no catalogue standard and give no candidate.

**Collection** (`collect.ts`): the generic connector's link pattern keeps the Official Journal links of the Commission's page;
the source's keywords must match the link text or address. One candidate per act (key `collected:<source>:oj:YYYY/N`), none
when an act is already cited by a record under any of its addresses (ELI or OJ L number, `ojActKey`). Filled: the link's
text as the title, "recognition in law" by keyword rule, the act's address as the official reference address, the act and
the page as sources. Never the standard, the version, the official reference, a body or a claim; the act itself is not
fetched.

## 5. Connector and collection (M3.19)

No new connector: one generic connector by configuration (`code-sources.ts`). `collectForStandards` refuses unlinked,
switched-off and non-free sources. Queue job `standards_collect_source` (one per source and day; transient failures
retried); worker job `standards-collect` daily 06:15 UTC queues sources whose last attempt is older than their frequency
(monthly). Admin: *Observatories → Standards Implementation → "Queue collection"* and *"Link sources, write the catalogue
of standard versions, create candidates from Official Journal acts and the Algorithm Register and propose related
records"*. Tests use a trimmed real copy of the Commission page (CC BY 4.0, trimming noted in the file) in
`api/test/fixtures/standards/`.

## 6. Relationships (M3.19) — `links.ts`

Proposed only, never confirmed automatically, stored on the tracker's record (new relations `CONCERNS_STANDARD` and
`REFERENCED_IN_LAW`, added to `obs_links_relation_check` by migration 135, which reads the list in both stored forms and
stops if it cannot read it):
- **record → Law & Standards record of the standard** (`CONCERNS_STANDARD`): the catalogue rule of the record's standard finds
  it in the Law & Standards title + the same version stated in that title, or a document both cite (the Law record's
  official address, evidence or source-check addresses).
- **record → Law & Standards record of the law** (`REFERENCED_IN_LAW`): the instrument number the official reference or the
  quoted text names ("Regulation (EU) 2024/1689") is in the Law record's title + the Law record's official address
  identifies the same instrument (ELI / OJ number).
- **record → Algorithm Register entry** (`RELATES_TO`): the same organisation + the record cites exactly the entry's page,
  and no other entry has that address (a compendium page listing several systems identifies none). Seed candidates carry
  this link with basis "seed origin".
One signal proposes nothing; more than 20 targets of one kind for a record = ambiguous, nothing proposed. Public pages show
only confirmed links to public records.

## 7. Public explorer and API — listed since 23 Nov 2026 (migration 136)

API `/v1/standards-implementation` (scaffold §6): list with filters and facets (kind of standard, AI-specific or general,
version stated, text access, kind of evidence, what the source states, recognition in law, kind of body, sector, country,
year), detail with labels and definitions, meta, methodology (`wording: "approved"`), changes, CSV / Excel / JSON behind the
reader-account gate.

Listed under the owner's instruction of 18 Nov 2026, evening (`docs/architecture/DECISIONS.md`, "Procurement decisions",
item 1: observatory databases listed on the website like the others, with downloads), exactly as the Evaluation & Audit
Observatory was (`docs/EVALUATIONS.md` §7, migration 130); Changelog v1.13.5. The draft texts in
`site/src/content/standards-implementation.json` are approved unchanged, apart from what listing needs: the draft banner
(`common.draftBanner`) removed, the panel labels added (`panel`: tag "S" — A, B, M, E, P, I and V are taken —, "Database ·
In development", "Records published", "Countries") and the shared record-page label "Licence of the source content"
(`record.licence`). The download line and the "Use the data" labels were already the other databases'.

- **Pages:** `/standards-implementation/` (explorer) and `/standards-implementation/methodology/` indexed and in the
  sitemap; `/standards-implementation/record/?id=ST-…` stays `noindex` and out of the sitemap (`astro.config.mjs` excludes
  `standards-implementation/record` only), like every record page. Hub breadcrumb ("Intelligence Hub / Standards
  Implementation Tracker", `StandardsShell.astro` `section`). Empty state: "No record has been published yet. Records
  appear here once a person has checked them against their sources."
- **Intelligence Hub entrance** (website and app): panel "S" after the Evaluation panel (`HubEntrance.jsx`
  `ObservatoryPanels`, same `Panel`, decorative ledger motif with its own pattern), "Records published" and "Countries" read
  live from `/v1/standards-implementation/meta` (published records only). **Explore menu** (header, mobile menu;
  `content/navigation.json` `exploreMenu`) and the app's More → Explore group (`content/app.json`, existing icon "layers")
  list it after the AI System Evaluation & Audit Observatory.
- **Downloads** ("Use the data", `components/observatory/UseData.jsx`): CSV, Excel and JSON of the published records with
  the current filters, through `DownloadLink` (free reader account, ticket, `reader_downloads`); two licence columns per
  record (aipolicy's work CC BY 4.0; the source content's own licence from the source registry). The record page now shows
  each source's licence.
- **API and dataset list:** migration 136 sets `ds_datasets.public = true` (listed by `/v1/datasets`, position 170: last,
  after enforcement), replaces the internal "Planned (brief §4.11)…" description by `explorer.description` and sets the
  coverage to `common.devNote` (both verbatim; `test/datasets.test.ts`); name and citation unchanged. Only a row still
  carrying the earlier values is changed.
- **Sources:** `/v1/sources` lists a source only for datasets with `public = true` (and the News / Weekly publications) since
  23 Nov 2026 (`docs/SOURCE-REGISTRY.md` §6); the tracker's sources are listed because the tracker is now listed.

## 8. Status on a copy of the preview database (23 Nov 2026)

Run on `scratchpad/p3e-pg` (fresh copy of `p3d-pg`; migrations 130 — another engineer's — and 135 applied): sources-sync 8
created; 22 sources linked (0 missing); catalogue 17 versions; **41 candidates**: 1 from the Official Journal act already in
the document store (EN 18286:2026, Commission Implementing Decision (EU) 2026/2274 — stated "referenced", with the official
reference), 40 from 37 Algorithm Register entries (NL 29, GB 5, US 3, ES 2, AU 1; WCAG 31 — of which 2.2: 16, 2.1: 4, 2.0: 1,
no version: 10 —, ISO/IEC 19794-5 2, ISO 14971 2, NIST AI RMF 2 (one with version 1.0), ISO/IEC 42001 1, ISO/IEC 27001 1, ISO
31000 1; 22 with a stated version; 37 general standards, 3 AI-specific), all "no claim recorded yet"; links proposed: 40
seed-origin to Register entries, 3 `CONCERNS_STANDARD` (EN 18286:2026 → the Law record on AI Act harmonised standards by a
shared document; NIST AI RMF 1.0 → the two Law records of the AI RMF by the same version), 1 `REFERENCED_IN_LAW` (→ the AI
Act record), 0 confirmed; live collection refused by the sandbox's fail-closed DNS (recorded in `src_attempts`); the saved
23 Nov response of the Commission page holds **1** address the rules select (the OJ act of 2026/2274), which the seed
candidate already cites; review, versions and search reconciliations passed; **0 published**. A first version proposed 5
links from one NSW Ombudsman compendium page to every system listed on that page; fixed before this run (an address shared
by several entries identifies none).

## 9. Rollback

`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'standards-implementation'` (a planned dataset may not
be public): every public route answers 404; records stay internal. To unlist the pages as well, remove the Hub panel, the
Explore entries (`content/navigation.json` `exploreMenu`, `content/app.json`) and exclude `standards-implementation` from
the sitemap again. Dropping the triggers `std_never_says_complies` and `std_versions_separate` restores plain writes.

## 10. Deferred

National standards bodies' free news and catalogue pages (DIN, BSI, AFNOR, NEN, SNV …) — not yet checked one by one;
EUR-Lex automated reading (challenge page) — through the free web-service account the owner creates, or the Cellar SPARQL
endpoint once it holds the act; laws that reference standards in their text (for example US state laws naming the NIST AI
RMF or ISO/IEC 42001 as a basis of a defence) — the Law & Standards texts on the copy do not state them, so a person records
them with the official text; ETSI deliverables in the catalogue (references and versions read by a person); public registers
of certificates and accreditations (none free and machine-readable checked yet); a "same standard, other versions" view
(each record keeps its own version); links to other observatories (impact assessments and evaluations that name a standard)
— two-signal rules to be written.
