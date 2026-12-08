# AI Remedy Database (formerly the AI Accountability & Remedy Observatory; dataset `accountability`; M3.21–M3.24; listed, migration 141)

## Status on 8 Dec 2026 (corrected in the final clean-up; Changelog v1.22.9 and v1.24.0)

The sections below were written on 23 Nov 2026. What has changed since, and overrides them where they differ:

- **Name and place.** The dataset is shown as the **AI Remedy Database**, database 8 of the eight databases
  (`site/src/content/accountability.json` `name`; `site/src/content/arms/databases.json`). Its pages keep the address
  `/accountability/`. The breadcrumb reads "Databases / AI Remedy Database" (`AccountabilityShell.astro`, root
  `DB.bias.crumb` = "Databases"), not "Intelligence Hub / …" as §7 says.
- **Kept outside the publication bar.** Owner decision 16 (8 Dec 2026): the Remedy Database is kept whatever the bar of
  decision 14 says. Measured on 8 Dec: 109 published records, 53 independent sources, 25 jurisdictions
  (`api/data/research-2026-12/adjudication/section-bar-final.txt`); the public pages read their counts live.
- **Outcomes (owner decision 6, migration 391).** A record can now also say what people got back: `outcome_type` (one of
  compensation, settlement, refund, reinstatement, apology, policy_change, other) and `outcome_other_types`;
  `outcome_amount` with `outcome_currency` (ISO 4217) and `outcome_amount_note` (what the amount is; amounts are never
  converted or added together); `outcome_people_covered` with `outcome_people_note`; `outcome_date`; `outcome_status`
  (where it stands, as the sources read show it); `outcome_source_url`, `outcome_source_quote` and
  `outcome_quote_translation`. Database rules: an outcome only with its official source and a quotation
  (`acc_outcome_has_its_source`), no outcome value without a type, an amount only with its currency and never negative
  (`acc_outcome_amount_currency`). A route to a remedy keeps every outcome column empty. Rollback:
  `migrations/down/391_remedy_outcomes.down.sql`.
- **Published outcomes.** On the preview database on 8 Dec 2026 (final clean-up): 109 published records, 25 of them with an
  outcome and 84 routes. The first seven outcomes (Changelog v1.22.9) were published, each with its official source and a quotation
  (Netherlands DUO, two records; Sweden, Social Insurance Agency; United States, FTC DoNotPay, FTC Rite Aid proposed order,
  EEOC iTutorGroup; United Kingdom, ICO Serco Leisure). The Australian Robodebt settlement, held back in v1.22.9,
  was published later on 8 Dec by the independent judges (owner decision 17; AM-3FC049AE): the court's own site still
  refused automated access, and the order of 23 June 2026 and the judgment [2026] FCA 1029 were read in full as copies on
  the site of the court-appointed scheme administrator (adjudication/evals-remedy-final.jsonl). The deep research of 8 Dec (track B2, Europe and outside Europe) added the
  others (docs/prompts/MONDAY-PROGRESS.md).
- **Who publishes.** "Nothing is public without a person" (below) no longer describes all records: research records were
  published under owner decisions P and Q and by the independent judges (owner decision 17), each labelled "not yet
  reviewed by a person". AI stays off.

## In plain words (for the owner)

A record of the ways in which people affected by AI or automated decisions can obtain an explanation or a human review,
contest or object, complain, appeal or seek a remedy: rights to explanation and human review in law, complaint routes to
data protection authorities, ombuds institutions and equality bodies, administrative and judicial remedies, compensation,
access to information and transparency obligations — per country, with the institution that handles each one. It is the
sixth observatory on the shared scaffold (`docs/OBSERVATORY-SCAFFOLD.md`), built exactly like the Evaluation Observatory
and the Impact Assessment Registry: one definition plus one table (`acc_mechanisms`, migration 140). It is related to, but
separate from, the Enforcement tracker (`docs/ENFORCEMENT.md`): Enforcement records what authorities and courts DID; this
observatory records the ROUTES that exist and what is known about their use.

Five rules are built into the code, the screens and the database:

- **A right in law is not a remedy in practice.** Every record keeps the legal basis (the formal right: law, provision,
  its text quoted from the official text, status) and the practical availability (a procedure documented by the
  institution itself, evidence of use, or a report that it is not available) apart, each with its OWN source. The database
  refuses a practical availability whose source is the legal text, or one without the date it was checked; "use
  documented" needs evidence of use. Where nobody has checked the practice, the record says "practical availability not
  assessed".
- **Only as the sources state it.** Who may use a mechanism, the procedure, time limits, costs, human review, appeal
  rights, possible outcomes, languages and accessibility are each quoted with their source, or "not stated". The seeds
  never fill them. Remedy-type and language codes only for a stated item.
- **Evidence of use with its period.** Numbers of complaints, requests or decisions only with the source's own words, the
  source and the period (and what is counted).
- **Never legal advice.** Our own title and summary never address the reader ("you", "your"), never advise ("should file
  …", "we recommend"), never promise ("guaranteed", "is entitled to", "will get") — blocking checklist item and a database
  trigger on the dataset's own rows. Every public page carries a standing note that points to the official body.
- **Links proposed with two signals, confirmed by a person** — to the Law & Standards record of the legal basis, to
  Enforcement records and to Incident Map cases.

**Nothing is public without a person.** Every candidate is checked, completed and published by a person. AI is off and not
used: candidates are selected by written rules. The pages are **listed since 23 Nov 2026** (migration 141, §7), with the
wording approved by the owner's instruction of 18 Nov 2026, evening.

## 1. Record structure (brief §4.9)

Common columns (`obs_records`): id `AM-` + 8 hex, title, summary (our words), country (EU for an EU instrument), other
countries, jurisdiction (region), main date (= last verified), editorial state, provenance, reviewer, last checked, next
review, versions, approval and publication by a person. Specific columns (`acc_mechanisms`, migration 140):

| Brief field | Column(s) | Rule |
|---|---|---|
| ID | `obs_records.id` (`AM-…`) | stable |
| Country, jurisdiction | `obs_records.country`, `jurisdiction` | required |
| Type | `mechanism_type` (15 kinds + not stated) + `type_basis` (stated, keyword rule, page title, person), `other_types` | rule-assigned = warning |
| Institution | `institution_status` (named / kind of body only / not stated), `institution_name`, `institution_entity_id` (AUTH, INST, DEPT, ORG), `institution_kind` (10 kinds), `institution_source` | only as a source names it |
| Legal basis | `legal_basis_status` (quoted / named, not yet quoted / none stated / not checked), `legal_basis_instrument`, `legal_basis_provision`, `legal_basis_text`, `legal_basis_source`; `formal_status` (in force, adopted not yet applicable, proposed, repealed, not stated) + `formal_status_source` | quoted from the official text |
| (practical availability) | `practical_status` (documented procedure / use documented / reported unavailable / not assessed), `practical_text`, `practical_source`, `practical_checked_on` | own source, never the legal text |
| Public guidance | `guidance_url`, `guidance_language` | required for a documented procedure |
| Sectors | `sector_scope` (all / specific / not stated), `sectors` (codes), `sector_source` | as stated |
| Eligible persons, procedures, time limits, (costs), human review, appeal rights, remedy types, languages, accessibility | `{eligibility,procedure,time_limits,costs,human_review,appeal,remedies,languages,accessibility}_status` / `_text` / `_source`; `remedy_types`, `language_codes` | quoted with source or "not stated" |
| (evidence of use) | `use_status`, `use_text`, `use_count`, `use_unit`, `use_period_from`, `use_period_to`, `use_source` | only with source and period |
| Sources | `obs_sources` → `doc_documents`; `ev_verification` (8 dimensions); `ev_claims` | a primary source marked "establishes the status" |
| Last verified | `status_as_of` | required |
| (internal) | `selection_basis` | the rule that created a candidate; never public |

Database constraints (migration 140): `acc_institution_has_its_source`, `acc_legal_basis_has_its_source`,
`acc_formal_status_has_its_source`, `acc_practice_separate_from_law`, `acc_guidance_with_address`, `acc_sectors_as_stated`,
`acc_stated_never_inferred`, `acc_codes_only_when_stated`, `acc_use_with_source_and_period`, and the trigger
`acc_never_advises` on `obs_records` (only rows of this dataset). The "stated" tests use `IS NOT DISTINCT FROM`, so a NULL
status never lets a text through. The admin API returns each as 400 with the rule in words. Relation `HAS_LEGAL_BASIS`
added to `obs_links` (all five shared lists read from their constraints in BOTH stored forms — `IN (…)` and
`= ANY ('{…}'::text[])` —, every value kept, including migration 135's; the migration stops if a list cannot be read).

## 2. Checklist items (besides the scaffold's)

Blocking: no advice in our words (`not_advice`); no claim that the mechanism works or is available in practice without a
recorded practical availability (`law_not_practice`); the legal basis checked (quoted, named by a source, or none stated);
the legal basis, the practical availability (its own source, not the law), the evidence of use, the institution and the
formal status each with its source cited on the record; a primary source marked "establishes the status"; codes from the
lists; each stated item quoted with its source. Warnings: kind assigned by a rule; legal basis named but not quoted; our
words describe how well it works (with a practice source); a Law & Standards record marked as establishing the mechanism;
items not yet answered. Information: "Shown publicly with the note: A right in law is not evidence that it is available or
effective in practice (practical availability: …). This is not legal advice; for a specific situation, <institution / the
official body concerned> is the place to ask."

Normalisation: main date = last verified; institution, legal basis, formal status, practical availability, sectors and use
default to "not stated / not checked / not assessed". Nothing else is filled.

## 3. Sources (M3.22) — free public sources only

Checked on 23 Nov 2026 with one request each through the session's proxy (not from the server); a missing page was looked
up once from the institution's home page:

| Source | Answer | Licence / terms | Use |
|---|---|---|---|
| Publications Office of the EU, Cellar, by CELEX (`eu-publications-cellar-legal-texts`, new) | 303 → XHTML 200 (AI Act 1.26 MB, GDPR 0.81 MB) | EU reuse, Decision 2011/833/EU | **read by the legal-text step** (one request per act, when an administrator runs "prepare") |
| EUR-Lex ELI pages | 202, empty (challenge) | free reuse | cited as the Official Journal address; not read |
| ICO "Make a complaint" (`uk-ico`, registered) | 200 | OGL v3.0 (footer) | institution seed |
| CNIL "Plaintes" (`fr-cnil`, registered) | 200 | texts CC BY-ND 4.0 FR (legal notice) | institution seed |
| Garante privacy "Reclami" (`it-garante`, registered) | 200 | not stated: link and cite | institution seed |
| BfDI complaints guidance (`de-bfdi`, registered) | 200 (the first address tried redirected to a form that answered 404; the page was found from the citizens' page) | © BfDI | institution seed |
| ODPC Kenya "File a Complaint" (`ke-odpc`, registered) | 200 | all rights reserved | institution seed |
| Autoriteit Persoonsgegevens complaint page (`nl-ap-complaints`, new) | 200 | copyright; own use incl. copying on conditions | institution seed |
| European Ombudsman "Make a complaint" (`eu-ombudsman-complaints`, new) | 200, page rendered by a script | not checked | institution seed ("not assessed": text not read) |
| Parliamentary and Health Service Ombudsman (`gb-phso-complaints`, new) | 200 | all rights reserved | institution seed |
| Nationale ombudsman (`nl-nationale-ombudsman-complaints`, new) | 200 (redirect to `/klacht-indienen/uw-klacht`) | not stated (`/copyright` 404) | institution seed |
| Défenseur des droits "Demander de l'aide" (`fr-defenseur-des-droits`, new) | 200 (the address tried first answered 404) | public information freely reusable (legal notice) | institution seed |
| College voor de Rechten van de Mens reporting form (`nl-college-rechten-mens`, new) | 200 (`/oordeel-aanvragen` 404) | reuse permitted unless stated (copyright page) | institution seed |
| OPC Canada complaint page (`ca-opc`, registered) | no answer through the proxy | — | linked, read by a person |
| Irish DPC complaint page (`ie-dpc`, registered) | 404 at the address tried; no complaint page found from the individuals page | — | linked, read by a person |
| EDPS complaints (`edps`, registered) | 403 | — | linked, read by a person |
| Council of Europe Treaty Office, CETS 225 (`int-coe-treaty-office`, new) | 403 (page and text) | — | **not collected: refused automated access**; a person may read Art. 14–15 |
| AEPD Spain, Finnish Non-Discrimination Ombudsman and Tribunal | 503 / 403 / 404 | — | not registered this time (deferred) |
| Commercial legal databases (`int-commercial-legal-databases`, registered by the Enforcement tracker) | — | — | **not collected: paid access** (linked) |

8 new code sources (`code-sources.ts`, section "AI Accountability & Remedy Observatory"), 17 linked in all
(`modules/datasets/accountability/sources.ts`). The EASS (UK equality advisory service) answered 200 but was left out: it
is an advice line, not a complaint body, and listing it would misclassify it.

## 4. Selection rules (deterministic, no AI) — `seed.ts`, `legal-text.ts`

1. **Official legal texts** (`legal-text.ts`). A written list of provisions (`LEGAL_PROVISIONS`): AI Act Art. 85 (complaint
   to a market surveillance authority), Art. 86 (right to explanation), Art. 26(11) (deployers inform persons), Art. 50(1)
   (transparency); GDPR Art. 15(1) (access, including the logic involved), Art. 21(1) (object), Art. 22(1) and (3)
   (automated decisions; human intervention, contest), Art. 77(1) (complaint to a supervisory authority), Art. 78(1) and
   79(1) (judicial remedies), Art. 82(1) (compensation). Each act is read once from the Publications Office; the parser
   takes the article's heading and the listed paragraphs verbatim. Filled: the legal basis **quoted** (instrument,
   provision, text, the official text as source), the kind of body the text designates (e.g. "a supervisory authority" —
   never a named institution), the kind from the list ("keyword rule" until a person confirms). **Never filled:** whether
   or from when the article applies (`formal_status` stays "not stated"), the practical availability ("not assessed"),
   eligibility, time limits, costs, outcomes. A 202/empty answer or a page without articles is a refusal (recorded in
   `src_attempts`), never a candidate.
2. **Official institution pages** (`INSTITUTION_PAGES`, 11). Filled: the institution as its page names it (page as source;
   entity linked only where exactly one canonical entity has the same folded name), the kind read from the page title
   ("page title"), the **practical availability "procedure documented by the institution"** with the page as source and
   the check date — the institution's own description, not evidence that it works well. The European Ombudsman's page
   (script-rendered, not read) stays "not assessed". **Never filled:** the legal basis ("not checked"), contents, use.
3. **Law & Standards Database** (`seedFromLawRecords`). Published legal instruments (in force, adopted or partially
   applicable) with an official address whose summary names an explanation, human review or intervention, contest or
   objection, opt-out, access, a complaint, recourse or redress (`LAW_RULES`; "challenge" is deliberately not a rule — it
   matched an executive order directing challenges to state laws). One candidate per record and kind; the legal basis
   **named, not quoted**, with the official address as its source; our AI-assisted summary appears only in the review note;
   a proposed `HAS_LEGAL_BASIS` link to the record (seed origin + the same official address).

The Law & Standards institutions table holds no data protection authority, ombuds or equality body (its 149 institutions
are ministries and AI agencies), so it gives no candidate; the DPAs the platform holds are registered sources and
Enforcement authorities, which is why the institution list starts from them.

## 5. Connector and collection

No scheduled job: complaint pages change rarely and are read by the seed and by a person; the legal texts are read only
when an administrator runs *Observatories → Accountability & Remedy → "Link sources, create candidates from official
institution pages, the Law & Standards Database and official legal texts, and propose related records"*. One request per
act through the platform's HTTP client (robots, SSRF and politeness rules); an act whose provisions all exist is not
requested again. Tests use **trimmed real copies** of the two official texts (EU reuse) in
`api/test/fixtures/accountability/`.

## 6. Relationships (M3.23) — `links.ts`

Proposed only, never confirmed automatically, stored on the mechanism:
- **mechanism → Law & Standards record** (`HAS_LEGAL_BASIS`): the instrument number the legal basis names is in the
  record's title + the record's official address identifies the same instrument (ELI or CELEX). Law & Standards seed
  candidates carry the link from the seed (seed origin + same address).
- **mechanism → Enforcement record** (`RELATES_TO`, target `obs_records`): the Enforcement authority is one of the
  institution's names (folded, without a bracketed note or "via …") + the Enforcement record cites a document on the
  institution's website.
- **mechanism → Incident Map case** (`RELATES_TO`, `im_cases`): the case cites a document on the institution's website +
  its title, summary, outcome or legal status names the institution; same country only.
One signal proposes nothing; more than 20 targets of one kind = ambiguous, nothing proposed. A link is never evidence that
the mechanism was used in that case. Public pages show only confirmed links to public records.

## 7. Public explorer and API — listed since 23 Nov 2026 (migration 141)

API `/v1/accountability` (scaffold §6): list with filters and facets (kind, institution and its kind, legal basis, formal
status, practical availability, sectors, time limits / costs / languages / accessibility stated, evidence of use, country,
year), detail with labels and definitions, meta, methodology (`wording: "approved"`), changes, CSV / Excel / JSON behind the
reader-account gate.

Listed under the owner's instruction of 18 Nov 2026, evening (`docs/architecture/DECISIONS.md`, "Procurement decisions",
item 1: observatory databases listed on the website like the others, with downloads), exactly as the Standards
Implementation Tracker was (`docs/STANDARDS-IMPLEMENTATION.md` §7, migration 136); Changelog v1.13.6. The draft texts in
`site/src/content/accountability.json` are approved unchanged, apart from what listing needs: the draft banner
(`common.draftBanner`) removed, the panel labels added (`panel`: tag "R" — A, B, M, E, P, I, V and S are taken —,
"Database · In development", "Records published", "Countries") and the shared record-page label "Licence of the source
content" (`record.licence`). The download line and the "Use the data" labels were already the other databases'. The
**standing note** ("This observatory describes mechanisms as their sources state them. It is not legal advice …") stays in
the header of every page (explorer, methodology, record), directly under the lede, and again under the explorer's table.

The approved texts (verbatim): name "AI Accountability & Remedy Observatory"; lede "Ways to obtain an explanation, a human
review, to complain, appeal or seek a remedy when AI or automated systems are used — per country and institution, with the
legal basis and the practical availability each shown with its own source."; description (`/v1/datasets`) "Rights to
explanation and human review, complaint routes to data protection authorities, ombuds and equality bodies, appeals, judicial
remedies and transparency obligations, each with its legal basis and its practical availability as the sources state them.
In development."; standing note "This observatory describes mechanisms as their sources state them. It is not legal advice
and does not say what anyone is entitled to or should do. A right in law is not evidence that it is available or effective
in practice. For a specific situation, the official body named on the record is the place to ask."; record note "A right in
law is not evidence that it is available or effective in practice. The legal basis and the practical availability are shown
separately, each with its own source."; empty state "No mechanism has been published yet. Records appear here once a person
has checked them against their sources."; the ten methodology sections; the API's seven methodology rules and three
limitations (`definition.ts`).

- **Pages:** `/accountability/` (explorer) and `/accountability/methodology/` indexed and in the sitemap;
  `/accountability/record/?id=AM-…` stays `noindex` and out of the sitemap (`astro.config.mjs` excludes
  `accountability/record` only), like every record page. Hub breadcrumb ("Intelligence Hub / AI Accountability & Remedy
  Observatory", `AccountabilityShell.astro` `section`). *Corrected 8 Dec 2026: the breadcrumb now reads "Databases / AI Remedy
  Database".*
- **Intelligence Hub entrance** (website and app): panel "R" after the Standards panel (`HubEntrance.jsx`
  `ObservatoryPanels`, same `Panel`, decorative ledger motif with its own pattern), "Records published" and "Countries" read
  live from `/v1/accountability/meta` (published records only). **Explore menu** (header, mobile menu;
  `content/navigation.json` `exploreMenu`) and the app's More → Explore group (`content/app.json`, existing icon "chat")
  list it after the Standards Implementation Tracker.
- **Downloads** ("Use the data", `components/observatory/UseData.jsx`): CSV, Excel and JSON of the published records with
  the current filters, through `DownloadLink` (free reader account, ticket, `reader_downloads`); two licence columns per
  record (aipolicy's work CC BY 4.0; the source content's own licence from the source registry — "the source's own terms"
  where the registry records no licence, "licence not stated by the publisher" where it says so). The record page now shows
  each source's licence.
- **What the exports carry (licence check, 23 Nov 2026).** Several institution pages are not openly licensed: CNIL texts
  CC BY-ND 4.0 FR; ODPC Kenya and PHSO "all rights reserved"; BfDI ©; Autoriteit Persoonsgegevens copyright with own-use
  conditions; Garante and Nationale ombudsman no licence stated (§3). The records store, besides our own words (title,
  summary, classifications, codes, dates, numbers, names of institutions and laws) and source addresses: the legal-basis
  text (`legal_basis_text`, quoted from the official text of a law, which must be its source — on the copy the 11 AI Act and
  GDPR provisions from the Publications Office, EU reuse, 215–1,338 characters), the practical availability as the source
  states it (`practical_text`; on the copy only "Official page titled “…”." — the page title, 39–122 characters), the nine
  content texts and the evidence-of-use text (`*_text`, `use_text`; empty on the copy, entered by a person later, up to
  4,000 / 2,000 characters), and per source a quotation (`obs_sources.quote`; on the copy 11, the EU provisions, up to 1,000
  characters). Exports therefore: carry our own fields and the legal-basis text in full; carry `practical_text`, the nine
  content texts and `use_text` only as a **short quotation of at most 300 characters** (`EXPORT_QUOTE`; cut at a word and
  marked "…", scaffold option `FieldDef.exportQuote`, `modules/observatory/public.ts` `shortQuote`), each with its own
  source address column (`practical_source`, `<item>_source`, `use_source`) and the record page address; never carry the
  sources' quotations, titles or the internal fields (`selection_basis`, review note). Tested in
  `test/accountability.test.ts` (CSV, JSON and Excel). The record page shows the stated texts in full, as quotations next to
  their source and its licence. Since 23 Nov 2026 the same limit applies at entry (next item), so a record page shows no
  more of a non-open source than a download does.
- **Short quotations at entry (decision of 23 Nov 2026, migration 142).** `practical_text`, the nine content texts and
  `use_text` have at most **300 characters** when the source they cite (the address in `practical_source`, `<item>_source`,
  `use_source`, among the record's sources) is not openly licensed in the **source registry** (`src_sources.licence`). Open
  reuse licences are recognised by written rules (`modules/observatory/licence.ts` `isOpenReuseLicence`, the same rules as
  the SQL function `aip_open_reuse_licence`): EU reuse (Decision 2011/833/EU), OGL (UK, Canada, Ontario …), CC0, CC BY,
  public domain (incl. US government works, 17 U.S.C. 105), Licence Ouverte / Etalab, ODC-BY, PDDL, French public
  information. Restricted: anything with ND, NC or SA terms, ODbL, "all rights reserved", ©/copyright, own use only, "not
  stated", "not checked", "not verified", unknown — and a source the registry does not know or records no licence for. The
  legal-basis text (official text of a law) is not limited. Enforced four ways: **save** refused (400, field and message
  "Shorten this quotation to 300 characters: the source's licence does not allow longer reuse."; only for a text or
  source address that changes, so an existing longer text does not block other edits); a **blocking checklist item** per
  quoted field (`quote_<field>`, with the source's licence in the hint); the **database** (deferred constraint trigger
  `acc_short_quotation` on `acc_mechanisms`: checks a text or source address written or changed after migration 142 against
  the sources at commit; existing rows are not changed or refused); a **live character counter** under each of these fields
  in the admin form ("n / 300 characters", the source's licence, the message when over). Generic scaffold option
  `FieldDef.quoteLimit: { max, source }` (admin meta `quote_limit`); records load each source's registry licence
  (`ObsSource.licence`, `licence_open`). On the preview copy (`scratchpad/p3i-pg`, copies of `p3f-pg` and `p3g-pg`): **no
  existing row exceeds** (33 records; practical texts 39–122 characters, no content or use texts yet). Of the 13 registry
  sources the observatory's records cite, only the EU Publications Office (EU reuse) and the Défenseur des droits (French
  public information) carry an open licence in the registry; the others (incl. the ICO, whose page states OGL v3.0 —
  `sources.ts`) have no licence recorded in the registry and are therefore treated as restricted until a person records it
  there. Tested in `test/accountability.test.ts` ("short quotations at entry"). **Update 23 Nov 2026 (later):** the checked licences are now recorded in
  the registry by the sources sync (`docs/SOURCE-REGISTRY.md` §11, migration 160): the ICO is OGL v3.0 there, so 3 of the 13
  cited sources are open; CNIL, BfDI, ODPC, AP, PHSO and the College carry their (restricted) statements, Garante and the
  Nationale ombudsman stay without a licence.
- **API and dataset list:** migration 141 sets `ds_datasets.public = true` (listed by `/v1/datasets`, position 150: after
  enforcement, before standards-implementation), replaces the internal "Planned (brief §4.9)…" description by
  `explorer.description` and sets the coverage to `common.devNote` (both verbatim; `test/datasets.test.ts`); name and
  citation unchanged. Only a row still carrying the earlier values is changed. The limitation of migration 042 ("A right in
  law is not necessarily accessible in practice: formal rights, documented procedures and observed implementation are
  distinguished.") is unchanged and is now public with the dataset, as 136 left the tracker's.
- **Sources:** `/v1/sources` lists a source only for datasets with `public = true` (`docs/SOURCE-REGISTRY.md` §6); the
  observatory's 17 linked sources are listed from now on.

## 8. Status on a copy of the preview database (23 Nov 2026)

Run on `scratchpad/p3f-pg` (fresh copy of `p3d-pg`; migrations 130, 135, 136 of the other work and 140 applied):
sources-sync 16 created (8 of them this observatory's, 8 the Standards tracker's migration-136 sources not yet on the copy); 17 sources linked (0 missing); **33 candidates, 0 published**:
- institution pages: **11** (6 complaint routes to DPAs — ICO, CNIL, Garante, AP, BfDI, ODPC; 4 ombuds — European
  Ombudsman, PHSO, Nationale ombudsman, Défenseur des droits; 1 equality body — College voor de Rechten van de Mens);
  10 "procedure documented by the institution", 1 "not assessed"; 2 linked to an existing entity (ICO, AP);
- Law & Standards: **11** from 6 of 64 eligible records (Canada's Directive on Automated Decision-Making ×3, Quebec Law 25
  ×2, Colorado SB 26-189 ×2, the CCPA ADMT regulations ×2, China's algorithmic recommendation provisions ×1, Singapore's
  Online Safety (Relief and Accountability) Act ×1); legal basis named, not quoted;
- legal texts: **11** quoted provisions (AI Act 4, GDPR 7) — the live request was refused by the sandbox's fail-closed DNS
  (recorded in `src_attempts`, 2 failed attempts); the candidates come from the responses saved during the 23 Nov address
  check, served through a fake fetcher (2 successful attempts recorded);
- by country: EU 12, CA 5, US 4, NL 3, FR 2, GB 2, SG, DE, CN, IT, KE 1 each;
- links proposed (0 confirmed): **22 HAS_LEGAL_BASIS** (11 seed origin, 11 to the AI Act and GDPR records), **17 to
  Enforcement records** (Garante 8, AP 5, ICO 3, College 1), **18 to Incident Map cases** (Garante 9, AP 4, ICO 3,
  College 1, Défenseur des droits 1);
- review, versions and search reconciliations passed; quality report: 33 records, each missing the summary and the nine
  "stated / not stated" answers — the work for a person.

## 9. Rollback

`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'accountability'` (a planned dataset may not be
public): every public route answers 404; records stay internal. To unlist the pages as well, remove the Hub panel, the
Explore entries (`content/navigation.json` `exploreMenu`, `content/app.json`) and exclude `accountability` from the sitemap
again. Dropping the trigger `acc_never_advises` restores plain writes to `obs_records`.

## 10. Deferred

A reader for annual reports (evidence of use with its period: a person enters it today); more institutions (AEPD, Irish
DPC, OPC Canada, EDPS, Finnish non-discrimination bodies — the addresses did not answer or were not found this time;
equality bodies of other EU states from Equinet's members list; national ombuds of the IOI membership); the Council of
Europe Framework Convention (Art. 14–15) and the Law Enforcement Directive (Art. 11) — the first refused automated access,
the second is not yet in the written list; national implementing laws for GDPR Art. 22 (exceptions); per-sector
mechanisms (e.g. credit, employment) once a person has read the laws; watching the complaint pages for changes with the
change-detection engine (M4.8); public profiles per country (Phase 5); recording in the source registry the licences
checked on 23 Nov 2026 for the institution pages (§3; until then they count as restricted, §7).
