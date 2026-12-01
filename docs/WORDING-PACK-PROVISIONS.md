# Wording pack — AI Law Provision Matrix (DRAFT)

**Date:** 1 December 2026 (updated after the independent check) · **Status:** every string below is DRAFT, for the owner's approval. Nothing here is listed or indexed yet (`listing.listed: false`).

Content rules checked: pre-launch tense ("Draft: in development"); no claim of completeness or peer review; "Information, not legal advice" on the page, in every panel, in the API and in the CSV. **The method wording says what was actually done:** first release coded by an AI model, quotations checked by program, every cell coded again by an independent AI check, agreed cells approved by the lead engineer under the owner's decision of 1 Dec 2026; later updates approved by a person. It must be changed if the process changes.

## 1. Public page `/ai-law-provisions/` and the "Provisions coded" box (`site/src/content/law-provisions.json`)

| Key | Text |
|---|---|
| `common.name` | AI Law Provision Matrix |
| `common.titleSuffix` | aipolicy |
| `common.crumb` | Databases |
| `common.notice` | Information, not legal advice. |
| `common.noticeLong` | Each cell records what the official text of a law says, as read on the coding date. It is not an assessment of how a law applies to any person, product or case. For a decision that matters, read the text and ask a lawyer. |
| `common.draft` | Draft: in development. First batch of laws; wording and coding are under review. |
| `page.pageTitle` | AI Law Provision Matrix — aipolicy |
| `page.description` | Major AI laws compared provision by provision. Each cell gives the article and the exact words of the official text. Information, not legal advice. |
| `page.title` | AI Law Provision Matrix |
| `page.lede` | Major AI laws, read clause by clause against one list of questions. Each answer gives the article and the exact words of the official text, so you can check it yourself. |
| `page.plain` | How to read it: pick a row (a question, such as "Must AI-generated content be labelled?") and a column (a law). The cell says whether the text contains such a rule. Select a cell to see the article, the quotation and a link to the official text. |
| `summary.laws` | laws coded |
| `summary.provisions` | provisions per law |
| `summary.cells` | cells published |
| `summary.quoted` | with a quotation |
| `summary.coded` | Coded {from} to {to} |
| `summary.codedOne` | Coded on {from} |
| `summary.codebook` | Codebook version {v} |
| `summary.recheck` | {n} under re-check |
| `views.label` | View |
| `views.matrix` | Matrix |
| `views.law` | One law |
| `views.compare` | Compare laws |
| `views.provision` | One provision |
| `legend.title` | What the values mean |
| `legend.present` | Present |
| `legend.partial` | Partly |
| `legend.absent` | Not found |
| `legend.not_applicable` | Not applicable |
| `legend.unclear` | Unclear |
| `legend.none` | Not published |
| `legend.noneDef` | No approved cell yet for this law and provision. |
| `legend.recheck` | Under re-check |
| `legend.recheckDef` | The law's record changed after coding. The cell is being read against the text again. |
| `matrix.caption` | Laws in columns, provisions in rows, grouped by theme. Select a cell for the article and quotation. |
| `matrix.provision` | Provision |
| `matrix.open` | {law}, {provision}: {value}. Open the article and quotation. |
| `matrix.pickLaw` | Law |
| `matrix.showAll` | All themes |
| `matrix.theme` | Theme |
| `law.pick` | Law |
| `law.textCoded` | Text coded |
| `law.language` | Language coded |
| `law.official` | Official text |
| `law.record` | Law & Standards record |
| `law.status` | Status recorded |
| `law.inForce` | In force (recorded) |
| `law.openRecord` | Open the record |
| `compare.pick` | Choose two to four laws |
| `compare.need` | Choose at least two laws to compare. |
| `compare.max` | At most four laws can be compared at once. |
| `compare.diff` | Show differences only |
| `compare.diffNote` | {n} of {total} provisions differ between the laws chosen. |
| `compare.same` | The laws chosen have the same value for every provision shown. |
| `compare.more` | Article and quotation |
| `provision.pick` | Provision |
| `provision.question` | The question |
| `provision.definition` | What counts |
| `provision.across` | Across the coded laws |
| `cell.title` | {provision} in {law} |
| `cell.value` | Value |
| `cell.article` | Article or section |
| `cell.quote` | Words of the official text |
| `cell.translation` | Working translation by aipolicy, not official |
| `cell.structured` | Recorded values |
| `cell.note` | Coder note |
| `cell.source` | Open the official text |
| `cell.coded` | Coded on {date} · version {v} of this cell |
| `cell.textVersion` | Text read |
| `cell.absentNote` | "Not found" means not found in this text on the coding date. Other laws of the same jurisdiction may cover the subject. |
| `cell.recheck` | Under re-check: the law's record changed after this cell was coded. |
| `cell.close` | Close |
| `cell.record` | The law in Law & Standards |
| `cell.seeAll` | This provision in every coded law |
| `download.csv` | Download CSV |
| `download.csvNote` | One row per cell, with article, quotation and source address. |
| `download.api` | API |
| `method.title` | How the matrix is made |
| `method.items[0]` | One codebook of 31 provisions in six themes. Every law is read against the same questions. |
| `method.items[1]` | Cells are coded from the official text only (official journal, government gazette or legislature site), never from summaries. The text version and the language read are named for each law. |
| `method.items[2]` | First release: the cells were coded by an AI model (Claude Fable 5.2) in two passes. A program checked that each quotation occurs word for word inside the article cited. A second, independent run of the AI model then coded every cell again from the official texts. Cells on which the two agreed were approved for publication by aipolicy's lead engineer; the others wait for a person. |
| `method.items[3]` | Later updates and re-checks are approved by a person at aipolicy, cell by cell. |
| `method.items[4]` | "Not found" means not found in the text on the coding date. It is never a judgement about the law in practice, and it does not cover decrees, guidance or other laws. |
| `method.items[5]` | Where the official text is not in English, the quotation is given in the original language with a working translation by aipolicy, marked as not official. |
| `method.items[6]` | When a law's record changes (an amendment, a new date), the cells concerned are marked "under re-check" until a person has read them against the text again. |
| `method.limits` | Limits: nine instruments in this first batch; implementing rules are not coded; the first release was checked by program and by an independent AI check, not yet cell by cell by a person or by a native speaker of Korean, Japanese or Chinese. |
| `states.loading` | Loading the matrix… |
| `states.offline` | The matrix is read live from the aipolicy API, which is not connected in this preview. |
| `states.notPublished` | The matrix is not published at the moment. |
| `states.empty` | No cell has been published yet. Cells appear here once a person has approved them. |
| `states.error` | The matrix could not be loaded. Please try again. |
| `recordBox.title` | Provisions coded |
| `recordBox.text` | {n} provisions of this law are coded in the AI Law Provision Matrix, each with its article and the words of the official text. |
| `recordBox.link` | See the provisions |
| `recordBox.notice` | Information, not legal advice. |

## 2. Codebook labels, questions and definitions (API and page)

Source: `api/src/modules/datasets/law-provisions/codebook.ts` (codebook version 2). Served by `GET /v1/law-provisions/codebook`; a change of meaning after release is a new codebook version.

| Provision | Label | Question |
|---|---|---|
| `ai_definition` | Definition of AI | Does the text define artificial intelligence, an AI system or the technology it regulates? |
| `territorial_scope` | Territorial scope | Does the text say where, or to whom by place, it applies? |
| `exempt_defence` | Exemption: military, defence, national security | Does the text exclude military, defence or national security uses? |
| `exempt_research` | Exemption: research and development | Does the text exclude research, development or testing? |
| `exempt_open_source` | Exemption: open source | Does the text exclude or treat more lightly open-source AI? |
| `risk_tiers` | Risk classification | Does the text sort AI into classes with different legal consequences? |
| `prohibited_practices` | Prohibited practices | Does the text ban specified AI uses or practices outright? |
| `high_risk_categories` | High-risk categories | Does the text define a class of high-risk or high-impact AI by listed areas? |
| `risk_management` | Risk management | Must regulated persons run a process to identify, assess and reduce risks? |
| `impact_assessment` | Impact assessment | Must the effect on people or their rights be assessed? |
| `data_governance` | Data governance | Does the text set requirements for training or input data? |
| `transparency_users` | Transparency to users | Must people be told that they are dealing with AI? |
| `content_labelling` | Labelling of AI-generated content | Must AI-generated or manipulated content be marked? |
| `human_oversight` | Human oversight | Must a human be able to oversee or intervene in the operation of AI? |
| `accuracy_security` | Accuracy, robustness and cybersecurity | Does the text set requirements for accuracy, robustness, safety or cybersecurity? |
| `documentation_logging` | Documentation and record-keeping | Must documentation be drawn up, or records or logs kept? |
| `conformity_assessment` | Conformity or prior assessment | Must the AI be assessed against the requirements before it is offered or used? |
| `registration` | Registration or filing | Must the AI, its provider or its algorithm be registered or filed with an authority? |
| `post_market_monitoring` | Monitoring after deployment | Must the AI be monitored or reviewed after it is in use? |
| `incident_reporting` | Serious-incident reporting | Must serious incidents be reported to an authority? |
| `local_representative` | Local representative | Must operators from abroad appoint a representative in the jurisdiction? |
| `gpai_obligations` | Obligations for general-purpose models | Does the text place duties on developers or providers of general-purpose, foundation, frontier or generative models as such? |
| `systemic_risk_threshold` | Threshold for the most capable models | Is there a threshold that triggers further duties for the most capable models or the largest developers? |
| `right_explanation` | Right to an explanation | Can a person obtain an explanation of, or information about, a decision made with AI? |
| `complaint_mechanism` | Complaint mechanism | Is there a route to complain about a breach? |
| `redress` | Redress | What can an affected person obtain: review of a decision, a right of action, compensation? |
| `enforcement_authority` | Enforcement authority | Which body supervises and enforces the text? |
| `penalties` | Penalties | What sanctions does the text state? |
| `sandboxes` | Regulatory sandbox | Does the text provide for a regulatory sandbox or a comparable controlled regime? |
| `entry_into_force` | Entry into force | When does the text enter into force? |
| `application_dates` | Application dates by provision | Do parts of the text apply on other dates? |

Boundary sentences added in version 2 (shown at the end of each definition):

| Provision | Sentence |
|---|---|
| `risk_management` | Duties to keep information-security or management systems that are not framed as identifying, assessing and reducing risks are coded "partly". |
| `human_oversight` | A duty only to pass on instructions for human review to another operator is documentation, not oversight, and is coded "not found" here. |
| `conformity_assessment` | An assessment with no element of "before placing on the market, launch or deployment", or one imposed only by reference to other rules, is coded "partly". |
| `right_explanation` | An enforceable duty on the operator to explain to the person affected is coded "present" even where the text sets no request procedure. A duty only to adopt and carry out an explanation plan, with no duty towards the person in the individual case, is coded "partly". |
| `redress` | A collective redress route created by amending another act (for example adding the text to the list of a representative-actions law) is coded "partly". |
| `penalties` | The highest amount is the highest figure stated anywhere in the text for any violation, including breach of an order; the basis says which violation it belongs to. |
| `sandboxes` | A sandbox created in another act and supported or mandated by cross-reference is coded "partly". |
| `documentation_logging` | Each retention period is recorded with what it applies to. |

Value labels: Present · Partly · Not found · Not applicable · Unclear (definitions in the codebook file, shown in the page's legend).

## 3. API strings

| Where | Text |
|---|---|
| `notice` (every answer, first line of the CSV) | Information, not legal advice. Each cell records what the official text says, as read on the coding date; it is not an assessment of how a law applies to any person or case. |
| `/meta` `method` | Each cell was coded from the official text named for its law. First release: every quotation was checked by program to sit inside the article cited, every cell was coded again by an independent AI check, and only cells on which both agreed were approved; later updates and re-checks are approved by a person. "Not found" means not found in that text on the coding date. |
| cell `translation_status` | aipolicy working translation, not official |

## 4. Law names shown as column headings

EU AI Act · Korea AI Basic Act · Japan AI Promotion Act · China Deep Synthesis Provisions · China Algorithmic Recommendation Provisions · California SB 53 · Colorado SB 26-189 · Texas TRAIGA (HB 149) · Utah AI Policy Act. Full titles come from the Law & Standards records.

## 5. Coder notes, text-version and source notes

The coder notes of the 279 cells and the text-version and source notes of the nine laws (`api/data/law-provisions/release-1.json`) are public text once a cell is approved.

## 6. Name of the first-release account (shown in the admin trail only)

aipolicy first release — AI-checked

## 7. Admin wording

Admin labels (`admin/src/pages/core/ProvisionMatrix.jsx`) are internal and not part of this pack.

