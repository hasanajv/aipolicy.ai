# AI Law Provision Matrix

**Date:** 1 December 2026 · **Owner decision:** `docs/architecture/DECISIONS.md`, 1 Dec 2026 ("Original aipolicy products", item 1;
"Unique user tools: foundation first"). **Status:** built; release 1 coded, checked independently and ready for first-release approval (§4a); public wording DRAFT
(`docs/WORDING-PACK-PROVISIONS.md`); the public page is unlisted and noindex until the owner approves it.

## In plain words (for the owner)

- Major AI laws are read **clause by clause against one list of 31 questions** (the codebook). Each answer (a "cell") gives
  the value, the article, the **exact words of the official text**, the address and the date it was coded.
- The matrix **attaches to Law & Standards records**. It never repeats a law record: title, status, dates and the official
  address are read live from Law & Standards.
- **Nothing is public without an approval recorded in the database.** The first coding was done by an AI model (Claude
  Fable 5.2, the owner's model choice of 1 Dec 2026) in two passes. A program checks that each quotation sits inside the
  article it cites. An independent run of the same model then coded all 279 cells again from the official texts.
- **First release (owner decision of 1 Dec 2026):** the lead engineer approves only the cells the independent check
  confirmed, under a dedicated account named "aipolicy first release — AI-checked"; everything disputed or changed since
  waits for a person. **Every later update or re-check is approved by a person** in the admin
  (*Law & Standards → Provision Matrix*).
- "**Not found**" always means *not found in the text that was read, on the coding date*. It is never an interpretation.
- When a law's record changes (an amendment, a new date), the cells concerned are **flagged "re-check" automatically**.
- It is **information, not legal advice**: every page, API answer and CSV says so, with the coding date.
- It is the foundation for the later tools: Compliance Navigator, Law Comparison Workbench, Provision Library, Deadlines
  Calendar (§9).

## 1. Codebook (version 2)

One source: `api/src/modules/datasets/law-provisions/codebook.ts` (`CODEBOOKS`). It is written to `lpm_codebooks` /
`lpm_provisions` with a content hash; **a released version is never edited** (the sync refuses a silent change): a change of
meaning is a new version, and cells keep the version they were coded under. Served at `GET /v1/law-provisions/codebook`.

**Values**

| Value | Meaning |
|---|---|
| present | The text contains the provision as defined. Article and quotation required. |
| partial ("Partly") | Addressed only in part: a duty to endeavour or a principle, a narrow group of actors only, by cross-reference to another act, or detail left to later rules. Article and quotation required; the note says which. |
| absent ("Not found") | Not found in the text as coded on the coding date. A note says what was looked for. A quotation may be attached where the text expressly excludes something (e.g. "no private right of action"). |
| not_applicable | Only for a provision that depends on another one coded "absent" (today: the model threshold, which depends on obligations for general-purpose models). |
| unclear | The text is ambiguous and the coder did not choose. A note explains. Never a guess. |

**Provisions (31, six themes)**

| Theme | Provisions (key) |
|---|---|
| Scope and definitions | Definition of AI (`ai_definition`), territorial scope (`territorial_scope`), exemptions: military/defence/national security (`exempt_defence`), research and development (`exempt_research`), open source (`exempt_open_source`) |
| Risk approach | Risk classification (`risk_tiers`), prohibited practices (`prohibited_practices`), high-risk categories (`high_risk_categories`) |
| Obligations | Risk management (`risk_management`), impact assessment (`impact_assessment`), data governance (`data_governance`), transparency to users (`transparency_users`), labelling of AI-generated content (`content_labelling`), human oversight (`human_oversight`), accuracy/robustness/cybersecurity (`accuracy_security`), documentation and record-keeping (`documentation_logging`), conformity or prior assessment (`conformity_assessment`), registration or filing (`registration`), monitoring after deployment (`post_market_monitoring`), serious-incident reporting (`incident_reporting`), local representative (`local_representative`) |
| General-purpose and frontier models | Obligations (`gpai_obligations`), threshold for the most capable models (`systemic_risk_threshold`: compute, revenue) |
| Rights and remedies | Right to an explanation (`right_explanation`), complaint mechanism (`complaint_mechanism`), redress (`redress`: incl. private right of action as written) |
| Governance and enforcement | Enforcement authority (`enforcement_authority`), penalties (`penalties`: highest amount as stated, **currency kept, never converted**, share of turnover), regulatory sandbox (`sandboxes`), entry into force (`entry_into_force`), application dates by provision (`application_dates`: a list of dated parts) |

**Version 2 (1 Dec 2026)** keeps every definition of version 1 and adds eight boundary sentences, decided by the lead after
the independent check and applied to all nine laws:

| Provision | Rule |
|---|---|
| `risk_management` | Information-security or management-system duties not framed as identifying, assessing and reducing risks = partly. |
| `human_oversight` | A duty only to pass on instructions for human review is documentation, not oversight = not found here. |
| `conformity_assessment` | An assessment with no "before placing on the market, launch or deployment" element, or imposed only by reference to other rules = partly. |
| `right_explanation` | An enforceable duty on the operator to explain to the person affected = present even without a request procedure; a duty only to adopt and carry out an explanation plan = partly. (No cell changed: China Art. 17(3) stays present, Korea stays partly.) |
| `redress` | A collective redress route created by amending another act = partly. |
| `penalties` | The highest amount is the highest figure stated anywhere in the text for any violation, including breach of an order. |
| `sandboxes` | A sandbox created in another act and supported or mandated by cross-reference = partly. |
| `documentation_logging` | The retention field is a list: each period with what it applies to. |

Each provision has a question, a definition with its boundary rules (what is coded elsewhere) and, where relevant,
structured fields (term, tiers, areas, deadline, amounts, dates). Two additions to the brief's list, both frequent points of
comparison: **impact assessment** and **local representative**.

**Coding rules**

1. Code from the **official text** only (official journal, gazette, legislature site, official code). Never from memory or
   summaries. Name the text version and the language read.
2. The cell covers **the instrument itself**. Decrees, guidance and other laws are outside the cell; the note says so where
   it matters (e.g. Korea's compute threshold is set by decree: coded "partly", figure not recorded).
3. A quotation is **exact**, short (at most 600 characters) and has its article. A non-English quotation stays in the
   original language with a **working translation marked as not official**.
4. Borderline cases follow the codebook's boundary sentences; where the text itself is ambiguous, code **unclear**.
5. Two passes. The second pass re-reads every cell against its quotation and across laws for consistency; a cell changed on
   the second pass is marked (`second_pass = 'changed'`).

## 2. Release 1: the laws

Nine binding AI-specific instruments, all with a published Law & Standards record and an official text that could be
retrieved. Chosen for weight (the reference instruments others are compared with) and for contrast of approach.

| Law (matrix key) | Why | Text coded |
|---|---|---|
| EU AI Act (`eu-ai-act`) | The reference instrument | Consolidated version of 27 July 2026 (as amended by Regulation (EU) 2026/1744), checked against both Official Journal texts; English |
| Korea AI Basic Act (`kr-ai-basic-act`) | First comprehensive Asian framework law | Official current-law page of 1 Dec 2026: in force as amended by Act No. 21311 (20 Jan 2026), already showing Act No. 22076 of 20 Oct 2026 (Articles 15, 15-2; applies 21 Apr 2027); Korean, working translations |
| Japan AI Promotion Act (`jp-ai-promotion`) | The promotion-type contrast (almost no duties) | e-Gov current revision; Japanese, working translations |
| China Deep Synthesis Provisions (`cn-deep-synthesis`) | Generative content and labelling rules | CAC official page; Chinese, working translations |
| China Algorithmic Recommendation Provisions (`cn-algorithm-recommendation`) | Algorithm filing and user rights | CAC official page; Chinese, working translations |
| California SB 53 (`us-ca-sb53`) | Frontier-model law with a compute threshold | Chaptered text (Stats. 2025, ch. 138), from the Legislature's official bulk data |
| Colorado SB 26-189 (`us-co-sb26-189`) | The automated-decision law that replaced the Colorado AI Act | Session Laws 2026, ch. 131 (takes effect 1 Jan 2027) |
| Texas TRAIGA (`us-tx-hb149`) | Prohibition-based state law with a sandbox | Enrolled H.B. 149 |
| Utah AI Policy Act (`us-ut-aipa`) | Disclosure law and learning laboratory | Utah Code Title 13 ch. 72 and ch. 77 as currently published |

**Not coded, and why**

- **Colorado SB 24-205**: the Law & Standards record is "repealed"; SB 26-189 repealed and re-enacted its provisions before
  they applied. Coded instead: SB 26-189.
- **China's Interim Measures for Generative AI Services**: no Law & Standards record exists (the matrix never creates one).
  Add the record first; the official text is at cac.gov.cn.
- **Brazil Bill 2338/2023**: a bill ("drafted"), pipeline only. **Canada AIDA**: lapsed bill. Neither is law.
- Candidates for release 2 (records exist): Vietnam AI Law, Kazakhstan AI Law, Italy Law 132/2025, Taiwan AI Basic Act,
  New York RAISE Act, China Labelling Measures, Korea Enforcement Decree, EU national implementing acts.

**Figures of release 1** (`api/data/law-provisions/release-1.json`, codebook version 2): 9 laws × 31 provisions =
**279 cells**: 114 present, 37 partly, 123 not found, 5 not applicable, 0 unclear. **152 cells carry a quotation** (every
present/partly cell, plus one "not found" where the text expressly excludes a private right of action).

**Program check of the quotations.** The official texts read are saved in `api/data/law-provisions/texts/` (692 KB). Each
text is cut into articles or sections by its own heading pattern, each citation is read into the parts it names, and a
quotation must occur word for word **inside a cited part** (`quote-check.ts`; letters and digits compared; case, spacing and
punctuation ignored, because session laws print new text in capitals and PDFs break lines). All 152 pass. The check has
teeth: when every cell is given its neighbour's citation, 116 of 152 fail (the rest cite the same article). A citation that
cannot be read, or names a part the text does not have, fails. Limits: the unit is the article or section, not the
paragraph; two citations point at a whole document (California's Code history note, Utah's effective-date line). The
import refuses a cell that fails, and so does the first-release approval.

**Coder's second pass.** 277 of 279 unchanged (99.3 %); same coder, so consistency only.

**Independent check** (a separate run of Claude Fable 5.2, 1 Dec 2026; full report kept with the release notes): all 279
cells coded again from the saved official texts. **Value agreement 273/279 (97.8 %); 270 confirmed, 9 held.** The lead
decided the nine by the codebook rules above:

| Cell | Before | After | Why |
|---|---|---|---|
| Korea / sandboxes | not found | **partly** (Art. 19(3)) | support for temporary permits and demonstration exceptions of another act |
| Colorado / human oversight | partly | **not found** | instructions for human review are documentation |
| China Deep Synthesis / risk management | present | **partly** | management systems, not a risk process |
| China Algorithmic Recommendation / risk management | present | **partly** | same rule |
| China Algorithmic Recommendation / conformity assessment | present | **partly** | one group, by cross-reference, no "before launch" |
| EU / redress | not found | **partly** (Art. 110) | collective route through the Representative Actions Directive |
| Utah / penalties | present, USD 2,500 | present, **USD 5,000** | highest figure anywhere in the text (§ 13-77-105(7)(a)); quotation changed to that sentence |
| EU / documentation | present | present; **Art. 18(1) 10 years** and Art. 26(6) added to the retention list | |
| Korea / application dates | present | present; **21 April 2027** added (Act No. 22076) | |

Two confirmed cells also changed in a field when the retention list was applied to every law: California / documentation
(five years, § 22757.12(f)(2)) and Colorado / documentation (three years, as a list). **These 11 cells are listed in the
release file (`changed_since_independent_check`) and are not approved until the independent check has seen them again.**

**Texts and amendment checks (1 Dec 2026)**

| Law | What was checked | Result |
|---|---|---|
| EU | Publications Office database: acts amending 32024R1689; later consolidated versions | only Regulation (EU) 2026/1744; no consolidated version after 27 July 2026 |
| Korea | law.go.kr list of versions (saved: `texts/kr-search.txt`) | Act No. 22076 of 20 Oct 2026 (applies 21 Apr 2027) found and recorded; its addendum could not be retrieved |
| Japan | e-Gov leaves out Supplementary Provisions Arts. 3–4 | saved from the House of Representatives' enacted text (`texts/jp-shugiin.txt`); no cell depends on them |
| California | official bulk data of 29 Nov 2026; 2026 chaptered AI bills SB 1159 and AB 1405 read | §§ 22757.10–22757.16 unamended |
| Colorado | General Assembly session list | no 2026 extraordinary session after the Act; later bills not otherwise searched |
| Texas | official statutes site | **not completed** (the site cannot be read by program); next regular session January 2027 |
| China (both) | official publication pages | as promulgated, no amendment notice; the national register of rules was not searched |
| Utah | current-version markers on le.utah.gov | chapters 72, 77 and § 63I-2-213 current |

**Points a person should still look at**

- Korea, Japan and China were coded from the original language; the working translations were read by two AI runs, not by a
  native speaker.
- Korea `systemic_risk_threshold` ("partly"): the figure is in the Enforcement Decree, not coded.
- California `entry_into_force`: the date comes from the official Code history note, not from the bill text.
- Utah: the Law & Standards record is "SB 149 (2024)"; the cells follow the *current* Utah Code (chapters 72 and 77).
- Texas: the amendment check is open.
- The independent check read the EU consolidated text article by article for the cells, not end to end, and saw the coder's
  cells while reading China's Algorithmic Recommendation Provisions.

## 3. Data model (migrations 341, 342)

Migration number 340 was already taken by another change (`340_news_daily_digest.sql`), so the matrix uses 341 and 342;
343 and 344 are unused (the first-release account is created by the approval command, not by a migration, so no staff row
appears in databases where the command never ran).

| Table | What |
|---|---|
| `lpm_settings` | one row: the public API switch (rollback: `public_api = false`) |
| `lpm_codebooks`, `lpm_provisions` | codebook versions with content hash; provisions per version |
| `lpm_laws` | a coded law: `record_id` → `intel_records.id` (unique), short name, jurisdiction label, text version, language, source address and note, codebook version, coding date, coder, the record's fingerprint at coding, re-check reason |
| `lpm_cells` | law × provision (unique): value, structured values, articles, quotation, language, working translation, address, coding date, coder, note, second-pass result; state (candidate, published, rejected, unpublished); approver; re-check flag and reason; version |
| `lpm_cell_history` | every change: who (person or system), action, fields before/after, the cell as it stood |

Rules kept by the database: `lpm_evidence_required` (present/partly need article and quotation), `lpm_quote_has_article`,
`lpm_note_required`, `lpm_quote_short` (600), `lpm_translation_marked`, `lpm_published_by_a_person` (a published cell needs a
staff account and the time), `lpm_rejected_with_reason`.

**Why not `obs_records`.** The matrix follows the observatory scaffold's rules (candidates only from system steps, a person
publishes, history and versions, the database enforces it) but keeps its own tables: a cell is not a record (no title,
country or source list of its own), and hundreds of cells in the shared record table would flood search, the duplicate
engine, the Knowledge Engine and the dataset counts (quality rule "no garbage"). Hand-offs in §9.

## 4. Review (admin)

*Law & Standards → Provision Matrix* (`#/provision-matrix`, area `hub`: editors and administrators; advisors refused):
codebook with definitions, laws with coverage (published / awaiting review / rejected / re-check / missing), totals.
A law opens its review screen: cells by theme with article, quotation, working translation, structured values and note;
**Approve**, **Reject** (reason required), **Correct** (the rules are checked; version and trail written), **Unpublish**
(reason), **Reopen**, **Re-checked: still correct**, **History**. Bulk approval of the cells shown asks the reviewer to
confirm that each was read against the official text. Administrators load a release ("Load the coded release" or
`npm run provisions:import`); the import is always a system step, so imported cells are candidates. The Super Administrator
holds the public API switch.

API: `/admin/api/law-provisions` (`api/src/admin/law-provisions.ts`). Every decision is written to the activity log.

## 4a. First-release approval

Owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"): for the first release only, the
lead engineer approves cells that passed an independent Fable 5.2 check; anything disputed stays for a person; every
monthly update or re-check afterwards is approved by a person in the admin.

`npm run provisions:approve-first-release -- --release <release.json> --confirmed <cells.json> [--confirm]`
(`api/src/jobs/law-provisions-approve-first-release.ts`). A cell is approved only if **all** hold: the check file lists it
with `agree: true` and the same value; it is a candidate and still exactly as the release file has it; its quotation passes
the program check; and, if the release lists it as changed after the check, the check file says `rechecked: true`.
Without `--confirm` it only prints what it would do. The approval is recorded under a staff account created by the
command, **"aipolicy first release — AI-checked"** (`first-release@aipolicy.invalid`, read-only role, inactive, no usable
password: it cannot sign in), in each cell's trail, and as one activity-log entry per law listing what was left in review.
Running it again approves nothing more.

Demonstrated on the scratch copy only (never on a real database): 268 cells approved, 11 left in review (the 9 held cells
and the 2 confirmed cells whose retention field changed).

## 5. Public API (`/v1/law-provisions`, OpenAPI 1.16.0, `docs/API.md`)

`GET /meta`, `/codebook`, `/matrix` (`laws`, `provisions`, `theme`), `/matrix.csv`, `/laws/{id}/provisions` (matrix key,
Law & Standards record id or public key), `/provisions/{key}` (one provision across all laws: the future Provision
Library). Approved cells only, and only for laws whose Law & Standards record is public: unpublishing the record hides the
law at once. Every answer carries `wording: "draft"`, the notice, the codebook version and the coding dates; a cell carries
`under_recheck`. Nothing internal (reviewer, review notes) is returned.

## 6. Keeping it current

| What | How | Load |
|---|---|---|
| A coded law's record changes in Law & Standards | Trigger `lpm_record_changed`: a date change flags the two date provisions; a change of title, status, bindingness, adoption/publication date, official address, gazette reference, publication state, merge or deletion flags every cell of the law. Trigger `lpm_relationship_added`: a linked "amends / replaces / supersedes / updates" record flags every cell. | automatic |
| Clearing a flag | A person reads the cell against the current text, corrects it if needed, and confirms. When no flagged cell is left, the record's current fields become the new baseline. Public cells stay visible meanwhile, marked "under re-check". | date change: ~15 min per law; amendment: 1–2 h per law |
| Monthly check | The monthly update of Law & Standards is the detector: it records amendments and new dates, which raise the flags. No separate collector. | none beyond Law & Standards |
| Routine re-check | A published cell older than 365 days is listed as "routine re-check due" in the admin (nothing changes by itself). | ~2 h per law per year |
| New law | Code from the official text (codebook rules), verify quotations by program, second pass, import as candidates, human review. | ~half a day coding + 2–3 h review per law |
| Source failure | The official address of each cell is stored; if a text cannot be retrieved, the law is not coded (never from a summary). A cell whose official page moved is corrected through "Correct". | as it occurs |

**Expected monthly load for nine laws: about 3–4 hours of a reviewer's time** (re-checks after record changes; more in a
month with a major amendment such as the EU omnibus). "Last updated" is the coding date shown on every cell and page.

## 7. Public page

`/ai-law-provisions/` (top-level, like the other databases' pages; `site/src/pages/ai-law-provisions/index.astro`,
`components/provisions/ProvisionMatrix.jsx`, `styles/provisions.css`, wording `content/law-provisions.json`). Four views of
the same cells: **Matrix** (laws in columns, provisions in rows by theme), **One law**, **Compare laws** (two to four,
"show differences only"), **One provision** (across all laws). A cell opens a panel with the article, the quotation (in its
language, with the working translation marked), recorded values, coder note, the official link, the text version and the
coding date. Values are a mark and a word (● Present, ◐ Partly, ○ Not found, – Not applicable, ? Unclear), never colour
alone; colours are the database pages' validated palette. CSV download. On a phone the matrix becomes stacked rows per law.
The state is in the address (`?view=compare&laws=…&diff=1`, `?law=…`, `?view=provision&p=…`), so views can be linked.
**Unlisted and noindex** until `listing.listed` is set to `true` in `content/law-provisions.json`.

A Law & Standards record page shows a small **"Provisions coded"** box when its law is in the matrix
(`components/provisions/ProvisionsBox.jsx`, two added lines in `pages/intelligence-hub/record.astro`).

## 8. Tests

`api/test/law-provisions.test.ts`: codebook integrity and the refusal of a silent change; the release file (one cell per
provision per law, every claim with article and quotation, "not applicable" only by the dependency rule); evidence required
(import and database constraints); the import never creates a law record and never overwrites a cell; the approval gate
(system actor refused, database refuses, advisor 403, reason required); the public API (approved cells of public laws only,
filters, three ways to name a law, CSV, nothing internal, the owner's switch); corrections with version and trail; the
re-check flag (dates, status, linked amendment, clearing).

Also: every quotation of the release sits inside its cited article of the saved text (and a wrong article, a paraphrase, an
unreadable citation and a missing part each fail); version 2 of the codebook only adds sentences to version 1; first-release
approval (confirmed cells only, changed cells need a re-check, a cell edited since the import is left alone, dry run writes
nothing, the account cannot sign in, trail and activity log written).

## 9. Hand-offs and owner decisions

1. **First-release approval**: have the independent check re-verify the 11 changed cells (§2), then run the approval
   command on the real database with the updated check file. Cells still not confirmed wait for a person.
2. **Approve the wording** (`docs/WORDING-PACK-PROVISIONS.md`), then list the page: `listing.listed`, a card in the
   Databases arm (`content/arms/databases.json`, owned by the database-pages work), a Changelog entry.
3. **How the method is described publicly**: the page now says what was done (AI coding, program check, independent AI
   check, lead engineer's approval for the first release; a person for later updates). Confirm the wording.
4. **Native-language check** of the Korean, Japanese and Chinese cells; or retrieve the official English translations
   (KLRI for Korea) and attach them.
5. **CSV without a reader account?** `/matrix.csv` is open, like the Compare CSV; the other bulk downloads need a reader
   account. Decide whether to gate it.
6. **Register as a dataset** (`ds_datasets`: licence, citation, snapshot, data dictionary, search) once the wording is
   approved; and whether pending cells should also appear in the central Review list (`registerQueue`).
7. **Compare tool (Research & Analysis)**: not wired in this change. A "provisions" row would take
   `GET /v1/law-provisions/matrix?laws=…` per jurisdiction, but Compare is keyed by jurisdiction and the matrix by law
   (a jurisdiction can have several coded laws, and US state laws sit under "US"). Recommended: a link from Compare to
   `/ai-law-provisions/?view=compare&laws=…` for the jurisdictions chosen, rather than a row.
8. **Add Law & Standards records** for China's Interim Measures for Generative AI Services, then code it.
9. **Later tools**: Provision Library = `/provisions/{key}`; Deadlines Calendar = the `application_dates` and
   `entry_into_force` structured dates (e.g. EU: 2 Dec 2026, 2 Aug 2027, 2 Dec 2027, 2 Aug 2028); Compliance Navigator =
   filters over obligations by `high_risk_categories` areas (information, not legal advice).

## 11. Threshold values (migration 355; the dividing rule of 1 Dec 2026)

The provision **Threshold for the most capable models** (`systemic_risk_threshold`) keeps one cell per law; the figures behind
it are now **threshold values** (`lpm_threshold_values`, `api/src/modules/datasets/law-provisions/thresholds.ts`): value as
written, power of ten (`value_log10`), unit (training operations, operations per second, business users, revenue, other), what
it triggers, article, the instrument's or its authority's exact words, status with the words and address that state it
(revoked/rescinded must be quoted), dates, and the verification carried across. A value is attached to the instrument's Law &
Standards record (and its matrix law where coded) — or, while the instrument is still a candidate in the Law & Standards
intake, to that candidate; it follows the candidate to its record when a person approves it (`resolveProposals`). Values are
reviewed in *Law & Standards → Provision Matrix → Threshold values* (`/admin/api/law-provisions/thresholds`): a person approves
a value only once its instrument is a record. They came from the AI Geopolitics observatory (6 values: EU AI Act 10^25 FLOP
and the Commission's 10^23 criterion; EO 14110's three reporting thresholds, revoked; the AI Diffusion rule's 10^26 licence
threshold, rescinded), which now shows them as a view. A law with several thresholds keeps them all as values of its one cell.
