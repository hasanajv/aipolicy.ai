# Monthly versioned dataset releases with DOIs on Zenodo — steps and constraints

Checked against Zenodo's own documentation on 1 Dec 2026 (help.zenodo.org, about.zenodo.org/policies, developers.zenodo.org, zenodo.org/robots.txt). **No account was created and nothing was uploaded.** Items marked *(from knowledge)* were not re-read today.

## 1. What Zenodo gives, and its limits (verified)

| Point | Fact (source) |
|---|---|
| Cost | Free; operated by CERN. DOIs registered with DataCite: "Zenodo register DOIs with DataCite." |
| DOI | "Zenodo will automatically register a Digital Object Identifier (DOI) for a record once you publish it." A DOI can be **reserved before publishing** ("Get a DOI now!") so it can be written into the files themselves; via API `prereserve_doi`: "The DOI is not registered with DataCite until you publish". Prefix `10.5281` *(from knowledge)*; sandbox issues test DOIs with prefix `10.5072` |
| Size | "You can upload up to a 100 files and a total volume of 50GB" per record. One-off quota up to 200 GB on request. → ship one archive per format, not thousands of files |
| Versioning | A new version "is a completely new record with separate metadata, files and persistent identifier, but it is linked to all previous and future versions." Each version gets its own DOI; a **concept DOI** ("cite all versions") always resolves to the latest *(concept-DOI wording from knowledge; the mechanism is the standard Zenodo behaviour)*. "Import files from previous version" avoids duplicate storage |
| Immutability | After publication "Metadata CAN be modified"; files "can only be edited (added, modified or deleted) after publication by contacting support" → a wrong file means a new version, not a fix in place |
| Deletion | "Records on Zenodo can be deleted by their owner within 30 days after publication"; later only "in duly justified cases, such as copyright infringement or exposure of personal data"; a tombstone page stays and "The DOI and the URL of the original object are retained" |
| Licence | "Users must specify a license for all publicly available files." Record **metadata** is CC0 ("Metadata is licensed under CC0, except for email addresses") and harvestable by OAI-PMH |
| Preservation | Bit-level only: use open formats (CSV, JSON, Parquet), not proprietary ones |
| Communities | "shared areas on Zenodo where projects, institutions, domains, and conferences can curate and manage their research outputs" with members, review of submissions and curation |
| API | REST, token required; send a `User-Agent`; rate-limited (HTTP 429). "New version" action: only one unpublished new-version draft at a time; it must be called with **the id of the latest version**, not the concept id; the new draft is under `links.latest_draft` |
| Sandbox | `https://sandbox.zenodo.org` — separate registration and token; "can be cleaned at anytime" |
| robots.txt | `Disallow: /api` (with `Allow: /api/records/*/files`), `Crawl-delay: 10` — irrelevant for authenticated deposit, relevant if the site ever *reads* Zenodo anonymously: link to record pages, do not poll the API anonymously |

## 2. Decisions to take before the first release

1. **One record or several?** Recommended: **one concept record per database** (e.g. "aipolicy — AI Enforcement & Court Cases dataset"), plus one umbrella "aipolicy monthly release" record that lists the others as `hasPart`. Reason: researchers cite one database; each gets a stable concept DOI; a correction to one does not re-version all. Start with the 2–3 most mature databases, not all.
2. **Licence — and the third-party problem.** The dataset licence can only cover what aipolicy owns: its own coding, structure and summaries. Proposed: **CC BY 4.0** for aipolicy's fields; quoted official text stays under each source's licence (OGL v3, Licence Ouverte 2.0, US public domain, EUR-Lex reuse decision…), listed in a `SOURCES-LICENCES.csv` inside the release. **Hard rules:** (a) no field copied from share-alike or non-commercial sources (AIID, AIAAIC, GDPRhub, Digital Policy Alert) — ids and URLs only, or the whole file would need CC BY-SA; (b) if a crosswalk file derived from AIID/AIAAIC content is wanted, publish it as a **separate record under CC BY-SA 4.0**; (c) no personal data beyond what official sources publish about named officials or litigants — and consider dropping natural persons' names from the export altogether (deletion after 30 days is exceptional, a tombstone remains).
3. **Owner.** The Zenodo account that creates the record owns it. Use an **organisational account** (role mailbox, ORCID- or GitHub-linked) and add a second owner through a community — not a personal account. *This step needs a person; not done here.*
4. **Community.** Create one community (e.g. slug `aipolicy`) for all records: gives a single landing page and a curation step. Optional: also submit to an existing topical community if its curators accept.
5. **What "version" means.** Version string = `YYYY.MM` (e.g. `2027.01`), publication date = release date, data cut-off stated in the description. Never re-use a version string.

## 3. Release contents (per database record)

```
aipolicy-enforcement-2027.01/
  data/enforcement.csv            # UTF-8, RFC 4180, one row per record, stable ids
  data/enforcement.jsonl          # same records, nested fields intact
  data/sources.csv                # every source URL, date read, licence
  data/external_ids.csv           # ELI/CELEX/ECLI/docket + crosswalk ids (ids and URLs only)
  schema/datapackage.json         # Frictionless Table Schema: field names, types, codebooks
  CODEBOOK.md                     # definitions, inclusion rules, known limits
  CHANGELOG.md                    # added / changed / withdrawn since last release, with counts
  SOURCES-LICENCES.csv
  README.md                       # what, cut-off date, how to cite, contact
  CITATION.cff
  checksums.sha256
```

Zip into one or two archives (Zenodo previews but does not index inside archives; keep `README.md`, `CITATION.cff` and `CHANGELOG.md` also as loose files so they render on the record page).

## 4. Metadata (Zenodo deposit fields → DataCite)

| Field | Value |
|---|---|
| Resource type (`upload_type`) | `dataset` |
| Title | `aipolicy — AI Enforcement & Court Cases dataset` (no version in the title; version goes in `version`) |
| Creators | Organisation name as creator (with ROR if it has one) and/or named maintainers with ORCID |
| Description | What it is, coverage (jurisdictions, period), cut-off date, method link, limits, "not legal advice" |
| Version | `2027.01` |
| Publication date | release date |
| Licence | `cc-by-4.0` (see §2.2) |
| Keywords / subjects | artificial intelligence; AI governance; regulation; enforcement; … |
| Language | `eng` |
| Related identifiers | `isDocumentedBy` → methodology page URL; `isSupplementTo` → the site URL; `isDerivedFrom` → major source datasets with DOIs (if any); `hasPart`/`isPartOf` between umbrella and database records. (Zenodo adds `isVersionOf` → concept DOI itself.) "Supported identifiers include: DOI, Handle, ARK, PURL, … URNs and URLs." |
| Dates | `collected`: start/end of the collection window *(field availability in the new UI: check in sandbox)* |
| Funding / contributors | optional |
| Communities | `aipolicy` |

Export check: after the sandbox publish, open the record's **DataCite XML/JSON export** and confirm creators, version, rights and related identifiers are what DataCite will index.

## 5. CITATION.cff (in the repository root **and** in the release)

```yaml
cff-version: 1.2.0
message: "If you use this dataset, please cite it as below."
type: dataset
title: "aipolicy — AI Enforcement & Court Cases dataset"
version: "2027.01"
date-released: "2027-01-05"
doi: 10.5281/zenodo.XXXXXXX        # concept DOI = cite all versions; set after first publish
authors:
  - name: "aipolicy"                # entity author; or family-names/given-names + orcid
    website: "https://aipolicy.ai"
license: CC-BY-4.0
url: "https://aipolicy.ai/data"
repository-code: "https://github.com/<org>/<repo>"   # only if public
keywords: [artificial intelligence, AI governance, enforcement]
identifiers:
  - type: doi
    value: 10.5281/zenodo.YYYYYYY   # this version's DOI (reserve before publishing)
    description: "Version 2027.01"
```

Notes: CFF 1.2.0 supports `type: dataset`. If releases are ever made through Zenodo's GitHub integration, Zenodo reads `CITATION.cff` (or `.zenodo.json`, which takes precedence) for metadata *(from knowledge; the help page URL tried today returned 404)* — but the GitHub integration archives the **repository**, which is the wrong object here. Use the REST API to deposit the **data files**.

## 6. Monthly procedure (API; automate after two manual sandbox runs)

One-off (person): create organisational account → create community → create a personal access token with `deposit:write` and `deposit:actions` → store as a CI secret (never in the repo) → do the same on sandbox.

First release, per database:
1. Build the release directory from the published database at the cut-off; run schema validation and row-count checks against the public site counts.
2. `POST /api/deposit/depositions` (empty) → note `id` and `links.bucket`; reserve the DOI (`prereserve_doi: true`).
3. Write the reserved version DOI into `CITATION.cff`, `README.md` and `datapackage.json`; compute checksums.
4. `PUT {bucket}/{filename}` for each file.
5. `PUT /api/deposit/depositions/{id}` with the metadata of §4.
6. **Person reviews the draft** (preview link) — publishing is irreversible for files.
7. `POST …/actions/publish`. Record the version DOI and the **concept DOI** (`conceptdoi`) in the repo's release log.

Each following month:
1. `POST /api/deposit/depositions/{latest_id}/actions/newversion` (the id of the **latest** version) → read `links.latest_draft`.
2. Delete the inherited files that changed, upload the new ones; update `version`, `publication_date`, description, changelog.
3. Review → publish. Update the site: dataset page shows "Version 2027.02 · DOI (this version) · DOI (all versions)"; schema.org `Dataset` JSON-LD gets `identifier` (concept DOI), `version`, `distribution` → Zenodo file URLs, `license`, `dateModified`.
4. Skip a month honestly: if nothing changed, publish nothing and say so on the page (do not mint empty versions).

Guard rails for the job: dry-run against sandbox on every change to the script; refuse to publish if the row count drops by more than X % without a changelog entry; refuse if any field contains text from a share-alike source; back-off on HTTP 429; idempotency (if an unpublished new-version draft exists, reuse it — Zenodo allows only one).

## 7. Constraints and risks to state plainly

- **Irreversible:** files cannot be changed after publish; deletion only within 30 days by the owner, tombstone remains. Review step is mandatory.
- **Corrections become history:** a withdrawn or corrected record stays visible in older versions. The changelog must list withdrawals; the site's corrections policy should say that archived versions are not altered.
- **Personal data:** court and enforcement records name people. Decide the export policy before the first DOI.
- **Licence purity:** one copied share-alike field contaminates the release.
- **Twelve DOIs a year per database** is normal practice (OWID, Epoch); cite the **concept DOI** in "how to cite", the **version DOI** in papers that need reproducibility.
- **Not a live API:** Zenodo is the archive of record; the site/API stays the place for current data.
- **Dependence on one free service:** mirror each release (same files, same checksums) in the project's own storage; optionally also register the dataset in re3data / Google Dataset Search via the schema.org markup.
- **Discoverability:** DataCite metadata is indexed by DataCite Commons, OpenAIRE, Google Dataset Search — keywords and description matter more than the title.

## 8. Effort

Half a day for decisions (§2), one day for the export + validation + `datapackage.json`, half a day for the API script and two sandbox runs, then about 30 minutes of review per monthly release.
