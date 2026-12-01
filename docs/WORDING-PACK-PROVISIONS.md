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


## 1 Dec 2026 — listed, and the "Draft" line (DRAFT)

The page is listed in the Databases arm (Laws and rules) and indexable (`listing.listed: true`; owner: everything
ready). The wording of this pack stays DRAFT. `common.draft` was "Draft: in development. First batch of laws; wording and
coding are under review." (a public DRAFT / in-development marker, not allowed on public builds) → **"First batch of
laws. More laws are added as they are coded and checked."** (DRAFT)


## 1 Dec 2026 — Methodology page `/ai-law-provisions/methodology/` (DRAFT)

Owner decision of 1 Dec 2026 ("Detailed methodology everywhere"): the matrix gets a page that explains in detail how it is
made and how every figure is calculated. Content file: `site/src/content/law-provisions-method.json`; reviewer copy with the
code basis of each section and the list of points where code and documents disagree: `docs/LAW-PROVISION-MATRIX-METHOD.md`.
**Every string below is DRAFT, for the owner's approval; the page is not built yet (design engineers).**

Content rules checked: written from the code and the release files, nothing beyond them; "Information, not legal advice"
in the page head; plain language first in each of the ten sections (estimated school grade 3 to 6), technical detail in
expandable parts; the "independent check" is always described as a second run of the same AI model, blind only where
stated, with the agreement rate of each batch and of the blind check (91 %); first-release approval described as it is
(no person reads each answer; the engineering lead is an AI system — owner to confirm, see Appendix B of the reviewer
copy); no claim of completeness, outside review, or of being the only or first of its kind; no draft or in-development
marker in any visible string. `whenBuilt.*` is wording for the scope filter, which the public API and page do not have
yet: hidden until it operates (CLAUDE.md rule 1).

Not in this table because they are copied by program, never retyped: the 31 provision entries (`provisions`, from
`codebook.ts` version 3: label, question, definition, the definition's own sentences on "partly" / "not found" / coded
elsewhere, recorded fields, version 2 and version 3 additions) and the 30 law entries (`laws`, from
`release-1-v3.json`, `release-2.json`, `release-3.json`: short name, jurisdiction, kind, language, text version, official
address, source note with the amendment check). The text-version and source notes are public text once shown.

Older strings of this pack that the new page overtakes and that need a pass (not changed here): §1 `method.items[2]`
and `method.limits` (nine instruments; "implementing rules are not coded"), `states.empty` ("once a person has approved
them"), §2 ("codebook version 2"), §3 `/meta` `method`, §4 (nine law names), §5 (279 cells).

| Key | Text (DRAFT) |
|---|---|
| `page.pageTitle` | How the AI Law Provision Matrix is made — aipolicy |
| `page.description` | How aipolicy reads AI laws against 31 questions, what evidence each answer carries, how answers are checked and approved, and how every figure on the page is counted. Information, not legal advice. |
| `page.title` | How the matrix is made |
| `page.lede` | This page explains how each answer in the AI Law Provision Matrix is produced, how it is checked, and how every number on the matrix page is counted. Each section starts in plain words. Open the parts below a section for the full detail. |
| `page.notice` | Information, not legal advice. |
| `page.noticeLong` | Each answer records what the official text of a law says, as read on the coding date. It is not an assessment of how a law applies to any person, product or case. For a decision that matters, read the text and ask a lawyer. |
| `page.writtenLabel` | Method as of 1 December 2026 · codebook version 3 |
| `page.backLink` | Back to the matrix |
| `page.detailsLabel` | Full detail |
| `page.tocLabel` | On this page |
| `page.crumbs` | Databases › AI Law Provision Matrix › Method |
| `words.title` | Words used on this page |
| `words.items[0]` | Law: Short for any binding text in the matrix: an act, a regulation, a decree, a set of rules or a treaty. |
| `words.items[1]` | Question (provision): One of the 31 things the matrix looks for in every law, such as a duty to label AI-generated content. |
| `words.items[2]` | Answer (cell): What one law says on one question: a value, the article, the words of the law, and the date it was read. |
| `words.items[3]` | Codebook: The written list of the 31 questions, with the rule for each answer. |
| `words.items[4]` | Coding: Reading a law and writing down the answer to each question under the codebook. |
| `words.items[5]` | Coding date: The day the text was read. An answer is true for the text as it stood on that day. |
| `sections.what-it-is.title` | 1. What the matrix is, and what it is not |
| `sections.what-it-is.plain[0]` | The matrix is a table. Each column is a law about AI. Each row is one of 31 questions, such as "Must AI-generated content be marked?" |
| `sections.what-it-is.plain[1]` | Each answer says whether the text of the law has such a rule. With it you get the article, the exact words of the law, a link to the official text and the date we read it. So you can check any answer yourself. |
| `sections.what-it-is.plain[2]` | It is information, not legal advice. An answer tells you what the text says. It does not tell you how the law applies to you, your product or your case. For a decision that matters, read the text and ask a lawyer. |
| `sections.what-it-is.plain[3]` | The matrix does not score or rank laws. It does not say how a law works in practice, how it is enforced, or what courts have said about it. |
| `sections.what-it-is.one-answer.summary` | What one answer contains |
| `sections.what-it-is.one-answer.list[0]` | A value: Present, Partly, Not found, Not applicable or Unclear (section 3). |
| `sections.what-it-is.one-answer.list[1]` | The article or section cited. |
| `sections.what-it-is.one-answer.list[2]` | The exact words of the official text, at most 600 characters, in the language of the text. Where that language is not English, a working translation by aipolicy stands beside it, marked as not official. |
| `sections.what-it-is.one-answer.list[3]` | Recorded values where the question calls for them, such as a date, an amount with its currency, or a list (section 5). |
| `sections.what-it-is.one-answer.list[4]` | A coder note. For "Not found" and "Unclear" the note is required: it says what was looked for, or why the text is unclear. |
| `sections.what-it-is.one-answer.list[5]` | The address of the official text, the version of the text that was read, and the coding date. |
| `sections.what-it-is.one-answer.list[6]` | A version number of the answer, the date it was approved, and a mark when it is under re-check (section 7). |
| `sections.what-it-is.law-facts.summary` | Where the facts about the law itself come from |
| `sections.what-it-is.law-facts.paragraphs[0]` | The matrix does not keep its own copy of a law's title, status or dates. It reads them from the law's record in aipolicy's Law & Standards database each time the page loads. The matrix never creates a law record. |
| `sections.what-it-is.law-facts.paragraphs[1]` | A law is shown in the matrix only while its Law & Standards record is public. If the record is taken down, the law leaves the matrix at once. |
| `sections.which-laws.title` | 2. Which laws are included, and why |
| `sections.which-laws.plain[0]` | The list is a choice. It is not a full register of every AI law. Laws were picked in three batches. The first nine were chosen for their weight and for the contrast between them. Later batches added more adopted laws and two general laws. More are added as they are read and checked. |
| `sections.which-laws.plain[1]` | A text can be coded when three things hold. It is binding: an act, a regulation, a decree, a set of rules or a treaty. It has been adopted, so bills and lapsed drafts are left out. And its official text could be read from an official source. To be shown, it also needs a record in aipolicy's Law & Standards database. |
| `sections.which-laws.plain[2]` | Most of the laws are about AI as such. Two are general laws that matter for AI, because AI systems often process personal or biometric data: the EU data protection regulation (GDPR) and the Illinois biometric privacy act (BIPA). These two do not mention AI. Their answers say what the text states about personal or biometric data. They are marked as general laws so that nobody reads them as AI duties. |
| `sections.which-laws.plain[3]` | A law appears on the matrix page only when its record in Law & Standards is public and at least one of its answers has been approved. So the page can show fewer laws than the list below. |
| `sections.which-laws.two-kinds.summary` | AI-specific laws and general laws relevant to AI |
| `sections.which-laws.two-kinds.paragraphs[0]` | Every law in the matrix has one of two kinds. "AI-specific" means the text regulates AI, an AI system, a kind of AI service or automated decision-making as such. "General law relevant to AI" means a general law that does not mention AI but covers data that AI systems process. On 1 December 2026 two laws have the second kind: the GDPR and Illinois BIPA. |
| `sections.which-laws.two-kinds.paragraphs[1]` | Which general laws are coded is a short list decided by aipolicy, not a test that a law passes or fails. This keeps the matrix from growing into consumer, equality and labour law in general. |
| `sections.which-laws.two-kinds.paragraphs[2]` | For a general law, each answer is coded on what the text states for its own subject. Every coder note of these two laws starts with the words "General law, not AI-specific:" and says how far the rule reaches AI. A defined kind of automated processing, such as "profiling" in the GDPR, counts as "Partly" for the question on a definition of AI; a definition of data does not count. Rules on the security of data are coded under data governance. The question on general-purpose models is "Not found" unless the text names models. |
| `sections.which-laws.two-kinds.paragraphs[3]` | On the matrix page, AI-specific laws are listed before general laws. |
| `sections.which-laws.law-list.summary` | The laws coded so far, with the text that was read |
| `sections.which-laws.law-list.paragraphs[0]` | Thirty instruments have been coded: 28 AI-specific and 2 general laws. All were read on 1 December 2026. The table gives the version of the text that was read, in the words of the coding record. A law that takes effect later is included once it is adopted; the text version says when it is not yet in force. |
| `sections.which-laws.law-list.paragraphs[1]` | This table lists what has been coded. The matrix page shows a law only once its Law & Standards record is public and its answers are approved (section 7). |
| `sections.which-laws.law-list.table.caption` | Instruments coded as of 1 December 2026 |
| `sections.which-laws.law-list.table.columns` | Law · Jurisdiction · Kind · Language read · Text version read · Read on · Batch |
| `sections.which-laws.not-coded.summary` | Texts that were looked at and not coded |
| `sections.which-laws.not-coded.list[0]` | Colorado SB 24-205 (the Colorado AI Act): SB 26-189 repeals and re-enacts its provisions from 1 January 2027, and SB 26-189 is coded instead. The 2024 provisions stay in the statute until 31 December 2026; their duties applied from 30 June 2026. *(corrected 1 Dec 2026, C2; see "Standing corrections")* |
| `sections.which-laws.not-coded.list[1]` | Brazil Bill 2338/2023 and Canada's AIDA: a bill and a lapsed bill. Neither is law. |
| `sections.which-laws.not-coded.list[2]` | Peru's Law 31814: read and saved, and not coded on its own. It is a short promotion law; its Regulation states the duties and is coded. |
| `sections.which-laws.not-coded.list[3]` | Implementing rules, guidance and other laws of the same jurisdiction are outside an answer unless they are coded as their own column. Three implementing instruments are coded this way: Korea's Enforcement Decree, New York City's rules on automated employment decision tools, and Peru's Regulation. |
| `sections.which-laws.not-coded.list[4]` | A law whose official text could not be read from an official source is not coded. It is never coded from a summary. |
| `sections.questions.title` | 3. The 31 questions |
| `sections.questions.plain[0]` | Every law is read against the same list of 31 questions. The list is called the codebook. The questions fall into six themes: scope and definitions, risk approach, obligations, general-purpose and frontier models, rights and remedies, and governance and enforcement. |
| `sections.questions.plain[1]` | Each answer is one of five values. "Present" means the text has the rule. "Partly" means it covers the subject only in part. "Not found" means the rule is not in this text. "Not applicable" means the question cannot arise for this law. "Unclear" means the text is ambiguous and we did not choose. |
| `sections.questions.plain[2]` | "Partly" is its own value. It is never counted as half, and never counted as "Present". |
| `sections.questions.plain[3]` | Where two values could both be defended, a written rule in the codebook decides. These rules are called boundary sentences. They are added when a check finds a doubtful case, and they then apply to every law. |
| `sections.questions.plain[4]` | A released codebook version is never edited. A change of meaning makes a new version, and each answer keeps the number of the version it was coded under. |
| `sections.questions.values.summary` | The five values, and what each one needs |
| `sections.questions.values.table.columns` | Value shown · Value in the data · What it means · What the answer must carry |
| `sections.questions.values.table.rows[0]` | Present · present · The text has the rule as the codebook defines it, for the people the law regulates. · The article and an exact quotation. The database refuses the answer without them. |
| `sections.questions.values.table.rows[1]` | Partly · partial · The text deals with the subject only in part. This is the case when it sets a duty to try or a principle; when it binds a narrow group only; when it points to another law for the rule; or when it leaves the detail to later rules. Since version 3 it is also the case when the duty binds only the State and not operators, and when an implementing text only sets criteria or procedure for a duty that its parent act creates. · The article and an exact quotation, as for "Present". The note says which of these reasons applies. |
| `sections.questions.values.table.rows[2]` | Not found · absent · The rule was not found in this text on the coding date. It is a statement about the text that was read. It is not a view on the law in practice, and other laws of the same place may cover the subject. · A note that says what was looked for. A quotation is attached only where the text itself rules something out, for example "no private right of action". |
| `sections.questions.values.table.rows[3]` | Not applicable · not_applicable · The question cannot arise, because it depends on another question that is answered "Not found" for the same law. One question works this way today: the threshold for the most capable models depends on obligations for general-purpose models. · A note. The value is refused for any question that has no such link. |
| `sections.questions.values.table.rows[4]` | Unclear · unclear · The text is ambiguous on the point and the coder did not choose. It is never a guess. · A note that explains the ambiguity. |
| `sections.questions.provision-list.summary` | All 31 questions with their definitions |
| `sections.questions.provision-list.paragraphs[0]` | Each entry gives the key used in the data, the question in plain words, the full definition in codebook version 3, the sentences of that definition that say when an answer is "Partly" or "Not found", or belongs under another question, and the values recorded beside the answer. Where a definition names no special case, the general meaning of the five values applies. |
| `sections.questions.general-rules.summary` | Two rules that apply to every question (since version 3) |
| `sections.questions.general-rules.list[0]` | Who is bound. A duty addressed only to the State or government is coded "partly" with the note "binds the State, not operators"; where the State is bound as a deployer of AI systems, code the duty as for any deployer and note "applies to public bodies as deployers". |
| `sections.questions.general-rules.list[1]` | Implementing instruments. For a decree, regulation or other instrument made under a parent act, a provision is "present" only where the instrument itself states the duty; where it sets only criteria, methods or procedure for a duty created by the parent act, it is coded "partly" with the note "duty in the parent act". |
| `sections.questions.codebook-history.summary` | Codebook versions 1 to 3 |
| `sections.questions.codebook-history.paragraphs[0]` | All three versions carry the same date because the three batches were coded and checked on the same day. Answers of batch 1 stay under version 2, except five that were coded again under version 3. Batches 2 and 3 are under version 3. |
| `sections.questions.codebook-history.paragraphs[1]` | The database stores a fingerprint of each released version. If the text of a released version were edited, the system would refuse to load it. |
| `sections.questions.codebook-history.table.columns` | Version · Released · What changed |
| `sections.questions.codebook-history.table.rows[0]` | 1 · 1 December 2026 · The 31 questions in six themes, each with a question, a definition and, where needed, recorded values. |
| `sections.questions.codebook-history.table.rows[1]` | 2 · 1 December 2026 · Eight boundary sentences added after the check of batch 1: risk management, human oversight, conformity assessment, right to an explanation, redress, penalties, sandboxes, and retention periods (now a list). No definition of version 1 was taken away. |
| `sections.questions.codebook-history.table.rows[2]` | 3 · 1 December 2026 · Added after the check of batch 2: two general rules (who is bound; implementing instruments), six boundary sentences (prohibited practices, threshold, accuracy and security, risk management, impact assessment, penalties) and a users field for thresholds. No definition of version 2 was taken away. |
| `sections.questions.pending-rules.summary` | Rules decided on 1 December 2026 that are not yet in the published codebook |
| `sections.questions.pending-rules.paragraphs[0]` | After the checks of batch 3, aipolicy's lead decided four further rules. They were applied to the answers of batch 3. For batch 2 they change two answers: the penalties of the New York RAISE Act and the threshold of California SB 942. The second run confirmed both changes. The rules are not yet part of the published codebook text, which is version 3. They will enter it as a new version, because a released version is never edited. |
| `sections.questions.pending-rules.list[0]` | Penalties: the lowest amount is recorded only where the text states a minimum, for example "not less than". The ceiling of a lower tier, or a fixed amount per day, is not a lowest amount; it is named in the basis. |
| `sections.questions.pending-rules.list[1]` | Prohibited practices and accuracy: a duty to take reasonable measures against a named practice or technique is "Partly" under prohibited practices. A duty to take measures against named output content, such as self-harm content, is coded under accuracy, robustness and cybersecurity only. |
| `sections.questions.pending-rules.list[2]` | Threshold: a threshold stated in numbers of users is coded "Partly" with the users field filled. |
| `sections.questions.pending-rules.list[3]` | General laws: the convention in section 2. |
| `sections.questions.pending-rules.note` | Two more points of batch 2 are decided and not yet carried out in the data files: the threshold answer of China's Anthropomorphic AI Measures (still "Present" with a users figure; to become "Partly"), and the lowest penalty amount recorded for California SB 942 (a fixed amount, to be removed from that field). |
| `sections.reading.title` | 4. How a law is read |
| `sections.reading.plain[0]` | A law is read from its official text only: an official journal, a government gazette, a legislature's site or an official code. It is never coded from memory, from a summary or from a news report. If the official text cannot be read, the law is not coded. |
| `sections.reading.plain[1]` | For each law the matrix names the version of the text that was read and the day it was read. A copy of that text is saved on the same day, so that every quotation can be checked against it later. |
| `sections.reading.plain[2]` | The text is read in its original language. A quotation stays in that language. Where it is not English, an English version stands beside it. That version is a working translation by aipolicy. It is not official, and it is marked that way everywhere. |
| `sections.reading.plain[3]` | On the coding date we also look for later changes to the law. The note for each law says what was checked. Where the check could not be finished, the note says so. |
| `sections.reading.official-text.summary` | Official sources and saved copies |
| `sections.reading.official-text.paragraphs[0]` | Texts were taken from sources such as the Publications Office of the European Union, Korea's National Law Information Center, Japan's e-Gov Law Search, the Cyberspace Administration of China, the California Legislature's official bulk data, other state legislature sites, Normattiva (Italy), Taiwan's Laws & Regulations Database, Peru's government platform with the El Peruano publication, and India's Ministry of Electronics and Information Technology with the Gazette of India. The address is stored with every answer. |
| `sections.reading.official-text.paragraphs[1]` | Where an official site refused automated reading, the text was taken from another official channel where one exists, or the point was left for a person. The note says which. |
| `sections.reading.official-text.paragraphs[2]` | A consolidated text, such as the EU's, is a documentation tool. The authentic text is the one in the official journal. The text version says which was read. |
| `sections.reading.official-text.paragraphs[3]` | For batches 2 and 3, each saved text file is listed with its official address, the day it was fetched and a checksum of its content. Batch 1 texts are saved in the same place without such a list. |
| `sections.reading.languages.summary` | Languages and working translations |
| `sections.reading.languages.paragraphs[0]` | Of the 30 instruments, 19 were read in English, 6 in Chinese, 2 in Korean and one each in Japanese, Italian and Spanish. 207 answers carry a working translation. |
| `sections.reading.languages.paragraphs[1]` | The database refuses a quotation that is not in English unless a working translation is attached. The data and the download name the translation column "working_translation_not_official". |
| `sections.reading.languages.paragraphs[2]` | The working translations were made by the AI model that coded the law. In batch 1 a second run of the model read the Korean, Japanese and Chinese translations against the originals. In batch 2 it read them only where they were shown in the comparison. The Spanish translations of Peru's Regulation were not read by the first check of batch 3. No native speaker has checked any of them. |
| `sections.reading.amendments.summary` | Checks for later amendments |
| `sections.reading.amendments.paragraphs[0]` | The amendment check is written into each law's source note, which is shown with the law. Examples of a finished check: for the EU AI Act, the Publications Office database lists one amending act, Regulation (EU) 2026/1744, and no consolidated version later than 27 July 2026. For California SB 53, the official bulk data of 29 November 2026 shows the sections only as first added. |
| `sections.reading.amendments.paragraphs[1]` | For some laws the check could not be finished on the coding date, and the note says so. This is the case for Texas HB 149, the New York RAISE Act, New York City Local Law 144 and its rules, and Peru's Regulation. For the Chinese instruments the official page was read and the national register of rules was not searched. |
| `sections.reading.amendments.paragraphs[2]` | Changes that are adopted but apply later are named in the text version and are not coded until they apply. One example is California SB 243, which two 2026 statutes change from 1 January 2027. |
| `sections.reading.scope-of-answer.summary` | What an answer covers |
| `sections.reading.scope-of-answer.paragraphs[0]` | An answer covers the instrument itself. Decrees, guidance and other laws are outside it. Where that matters, the note says so. For example, Korea's AI Basic Act leaves a compute threshold to its decree, so the Act is coded "Partly" for the threshold and the figure is not recorded there. |
| `sections.evidence.title` | 5. Evidence for each answer |
| `sections.evidence.plain[0]` | An answer of "Present" or "Partly" must show its proof: the article, and the exact words of the law. The database refuses such an answer without both. A quotation is short on purpose, at most 600 characters. |
| `sections.evidence.plain[1]` | A program then tests each quotation. It looks up the article the answer cites in the saved copy of the law, and checks that the quoted words sit inside that article, word for word. An answer whose quotation fails this test is not taken in. |
| `sections.evidence.plain[2]` | An answer of "Not found", "Not applicable" or "Unclear" must carry a note instead. The note says what was looked for, or why the text is unclear. |
| `sections.evidence.plain[3]` | Some questions also record a fact in a fixed field, such as a date, an amount or a threshold. These are written as the law states them. Amounts keep the currency of the text and are never converted. |
| `sections.evidence.span-check.summary` | How the quotation check works |
| `sections.evidence.span-check.paragraphs[0]` | On 1 December 2026 all 483 quotations in the three release files passed. To show that the test can fail, each answer of batch 1 was once given its neighbour's citation: 116 of 152 then failed, and the rest cited the same article. |
| `sections.evidence.span-check.paragraphs[1]` | Limits of the test. The unit is the article or section, not the paragraph, so a quotation can pass while sitting in another paragraph of the same article. A few citations point at a whole document, such as a code history note. The test proves that the words are in the cited article of the saved copy. It does not prove that the words support the answer; that is the job of the second reading in section 6. |
| `sections.evidence.span-check.paragraphs[2]` | The test runs when a batch is loaded and again at first-release approval; both refuse an answer that fails. When a person later corrects an answer by hand, the program test is not run again: the person reads the quotation against the text. |
| `sections.evidence.span-check.paragraphs[3]` | The database keeps the official address and the coding date with each answer. It does not keep the time of retrieval or a checksum of the text per answer; for batches 2 and 3 those are kept in the file list of the saved texts. |
| `sections.evidence.span-check.list[0]` | Each saved text is cut into parts at its own headings: articles for the EU, the Council of Europe Convention, Korea, Japan, China, Italy, Taiwan and Peru; sections for United States laws; rules for India. A part runs from its heading to the next one. The program knows 21 heading patterns; 20 are in use. |
| `sections.evidence.span-check.list[1]` | The citation of the answer is read into the parts it names. A range such as "Articles 24–26" covers every article in between. Annexes, addenda and a few named places (a title page, a history note, an official page saved beside the text) can be cited too. |
| `sections.evidence.span-check.list[2]` | Only letters and digits are compared. Upper and lower case, spaces, line breaks and punctuation are ignored, because session laws print new text in capitals and files break lines in odd places. |
| `sections.evidence.span-check.list[3]` | The answer passes when the whole quotation occurs, in one piece, inside at least one of the cited parts. A quotation with words left out in the middle does not pass. |
| `sections.evidence.span-check.list[4]` | The answer fails when the citation cannot be read, when none of the cited parts exists in the saved text, or when the words are in the law but under another article. |
| `sections.evidence.recorded-values.summary` | Recorded values: dates, amounts, thresholds |
| `sections.evidence.recorded-values.list[0]` | A field can be filled only if the codebook defines it for that question. Any other field is refused. |
| `sections.evidence.recorded-values.list[1]` | Penalties. The highest amount is the highest figure stated anywhere in the text for any violation, including the breach of an order. The basis says which violation it belongs to. A share of turnover is recorded on its own. The currency is the one in the text. |
| `sections.evidence.recorded-values.list[2]` | Lowest amount. This field is filled only where the text states a minimum. A fixed amount per day, or the ceiling of a lower tier, is not a minimum and goes in the basis. (Rule of 1 December 2026; see "Rules decided … not yet in the published codebook" in section 3.) |
| `sections.evidence.recorded-values.list[3]` | Thresholds. Compute and revenue figures are recorded as written. A threshold in numbers of users goes in the users field, added in version 3. |
| `sections.evidence.recorded-values.list[4]` | Dates. Entry into force holds one date. Application dates hold a list: each date with the part of the law it concerns. |
| `sections.evidence.recorded-values.list[5]` | Retention periods are a list: each period with what it applies to. |
| `sections.evidence.recorded-values.list[6]` | Statutory damages that a private person can recover are coded under redress, not under penalties. |
| `sections.evidence.recorded-values.table.caption` | Fields recorded beside an answer (codebook version 3) |
| `sections.evidence.recorded-values.table.columns` | Question · Field · Key in the data · Kind |
| `sections.evidence.recorded-values.table.rows[0]` | Definition of AI · Term defined · term · text |
| `sections.evidence.recorded-values.table.rows[1]` | Territorial scope · Reaches actors outside the jurisdiction · extraterritorial · text |
| `sections.evidence.recorded-values.table.rows[2]` | Risk classification · Classes · tiers · list |
| `sections.evidence.recorded-values.table.rows[3]` | Prohibited practices · Practices banned · practices · list |
| `sections.evidence.recorded-values.table.rows[4]` | High-risk categories · Term used · term · text |
| `sections.evidence.recorded-values.table.rows[5]` | High-risk categories · Areas listed · areas · list |
| `sections.evidence.recorded-values.table.rows[6]` | Documentation and record-keeping · Retention periods · retention · list |
| `sections.evidence.recorded-values.table.rows[7]` | Registration or filing · Deadline · deadline · text |
| `sections.evidence.recorded-values.table.rows[8]` | Serious-incident reporting · Deadline · deadline · text |
| `sections.evidence.recorded-values.table.rows[9]` | Serious-incident reporting · Reported to · recipient · text |
| `sections.evidence.recorded-values.table.rows[10]` | Threshold for the most capable models · Compute · compute · text |
| `sections.evidence.recorded-values.table.rows[11]` | Threshold for the most capable models · Revenue · revenue · text |
| `sections.evidence.recorded-values.table.rows[12]` | Threshold for the most capable models · Users · users · text |
| `sections.evidence.recorded-values.table.rows[13]` | Right to an explanation · Deadline · deadline · text |
| `sections.evidence.recorded-values.table.rows[14]` | Redress · Private right of action · private_right_of_action · text |
| `sections.evidence.recorded-values.table.rows[15]` | Enforcement authority · Authority · authority · text |
| `sections.evidence.recorded-values.table.rows[16]` | Penalties · Highest amount · max_amount · number |
| `sections.evidence.recorded-values.table.rows[17]` | Penalties · Lowest amount · min_amount · number |
| `sections.evidence.recorded-values.table.rows[18]` | Penalties · Currency · currency · text |
| `sections.evidence.recorded-values.table.rows[19]` | Penalties · Share of turnover (%) · turnover_percent · number |
| `sections.evidence.recorded-values.table.rows[20]` | Penalties · Basis · basis · text |
| `sections.evidence.recorded-values.table.rows[21]` | Penalties · Kind of sanction · type · text |
| `sections.evidence.recorded-values.table.rows[22]` | Entry into force · Date · date · date |
| `sections.evidence.recorded-values.table.rows[23]` | Application dates by provision · Dates · dates · list of dates |
| `sections.checks.title` | 6. How answers are checked |
| `sections.checks.plain[0]` | Each law goes through four steps before any answer can be shown. |
| `sections.checks.plain[1]` | Step 1. An AI model, Claude Fable 5.2, reads the official text and answers the 31 questions. It then goes over every answer a second time, against its quotation and against the answers for other laws. |
| `sections.checks.plain[2]` | Step 2. A program tests that every quotation sits inside the article it cites (section 5). |
| `sections.checks.plain[3]` | Step 3. A second, separate run of the same AI model answers the questions again from the saved text. Then the two sets of answers are compared, one by one. For most laws the second run gave its own answers before it saw the first ones. We call that a blind check, and we say below where the check was not blind. |
| `sections.checks.plain[4]` | Step 4. Where the two runs disagree, or the second run is unsure, the answer is held. aipolicy's lead settles the point with a written rule, and the rule goes into the codebook for all laws. Changed answers are checked again. Answers that are still in doubt wait for a person. |
| `sections.checks.plain[5]` | What "AI-checked" means here: two separate readings by the same AI model agreed, and a program confirmed the quotation. It does not mean that a person has reviewed the answer. The same model can make the same mistake twice. No lawyer and no native speaker has read each answer. This is why every answer shows its article, its words and its link. |
| `sections.checks.batches.summary` | Results of the checks, batch by batch |
| `sections.checks.batches.paragraphs[0]` | "Same value" means the two runs chose the same one of the five values. "Confirmed" is stricter: the second run accepted the value, the article, the quotation and the recorded fields. An answer can have the same value and still be held, for example when an amount was put in the wrong field. |
| `sections.checks.batches.paragraphs[1]` | The second pass is by the same coder, so it shows consistency and nothing more. |
| `sections.checks.batches.paragraphs[2]` | Batch 1. The nine held answers were decided by the eight boundary sentences of codebook version 2. Eleven answers changed, and the second run confirmed all eleven. One other answer became doubtful under a new sentence. Five answers were later coded again under version 3 and re-checked. |
| `sections.checks.batches.paragraphs[3]` | Batch 2. After the comparison the lead decided the open points under codebook version 3. Fifty-seven answers changed, and the second run read each of them again. |
| `sections.checks.batches.paragraphs[4]` | Batch 3. After the first comparison, four laws that had not been checked blind went through a second, blind check (next part). Sixty-two answers changed in all. Fifty-nine changed after the first comparison: 58 were confirmed on a new reading and one waits for a person. Three more changed after the blind check, and all three were confirmed. |
| `sections.checks.batches.paragraphs[5]` | In all, 930 answers were coded and 925 stand confirmed by the second run. Five wait for a person. The counts in the last column for batch 3 are our own sum of the two check reports. |
| `sections.checks.batches.table.caption` | Checks of 1 December 2026 |
| `sections.checks.batches.table.columns` | Batch · Size · Coder's second pass · Same value in the second run · After the first comparison · After rules and re-checks |
| `sections.checks.batches.table.rows[0]` | 1 · 9 laws, 279 answers · 277 of 279 unchanged · 273 of 279 (97.8 %) · 270 confirmed, 9 held · 277 confirmed; 2 wait for a person |
| `sections.checks.batches.table.rows[1]` | 2 · 11 instruments, 341 answers · 337 of 341 unchanged · 337 of 341 (98.8 %) · 335 confirmed, 6 held · 340 confirmed; 1 waits for a person |
| `sections.checks.batches.table.rows[2]` | 3 · 10 instruments, 310 answers · 308 of 310 unchanged · 307 of 310 (99.0 %) · 304 confirmed, 6 held · 308 confirmed; 2 wait for a person |
| `sections.checks.blind.summary` | Where the second run was blind, and where it was not |
| `sections.checks.blind.paragraphs[0]` | The blind check of four laws gave a lower rate (91 %) than the checks in which the second run could see the first answers or relied on memory (97.8 % to 99.0 %). The blind figure is the more cautious guide to how often two careful readings of a law choose the same value. |
| `sections.checks.blind.list[0]` | Batch 1. Blind for seven laws: Korea, Japan, China's Deep Synthesis Provisions, California, Colorado, Texas and Utah. The text was read in full in its original language and the 31 values were set before the first answers were opened. Not blind for China's Algorithmic Recommendation Provisions: the first answers were on screen while the text was read. For the EU AI Act the values were first set from the model's knowledge of the Regulation, and then every cited article was read again in the consolidated text; that text, about 390,000 characters, was not read from end to end. |
| `sections.checks.blind.list[1]` | Batch 2. Blind for all eleven instruments, with limits. Parts of Korea's Decree were read by headings only. Long paragraphs of the Italian law were cut and the passages behind each answer read again. Of California's privacy regulations, the articles on risk assessments and on automated decision-making were read in full and most of the rest was not; every quotation was then checked against the published text. For the Council of Europe Convention the entry into force could not be checked, because the Treaty Office refused automated requests. |
| `sections.checks.blind.list[2]` | Batch 3, first check. Blind for six laws: Illinois HB 3773, New York City Local Law 144, Washington HB 2225, California SB 1119, Illinois BIPA and Illinois SB 315 (reprinted sections of other acts were read in part or not at all). Not blind for the GDPR, Peru's Regulation, India's IT Rules amendment and the New York City rules. |
| `sections.checks.blind.list[3]` | Batch 3, second check. Those four laws, 124 answers, were then coded blind by a further run, from the saved texts, before the release file was opened. The two runs chose the same value for 113 of 124 answers (91 %). In nine of the eleven differences the second run judged both values defensible under the codebook and kept the first. After three answers were changed and read again, 122 of the 124 stand confirmed and two wait for a person. |
| `sections.checks.held.summary` | Answers that wait for a person |
| `sections.checks.held.paragraphs[0]` | These answers are not approved under the first-release rule. They stay out of the matrix until a person decides them. |
| `sections.checks.held.table.columns` | Law · Question · Why it is held |
| `sections.checks.held.table.rows[0]` | Japan AI Promotion Act · Risk management · Two readings are possible under the rule on who is bound; the note gives both. |
| `sections.checks.held.table.rows[1]` | China Deep Synthesis Provisions · Conformity or prior assessment · "Present" or "Partly" under the version 2 sentence on assessments with no before-launch element. |
| `sections.checks.held.table.rows[2]` | Council of Europe Framework Convention · Entry into force · The status and the date could not be read from the Treaty Office. |
| `sections.checks.held.table.rows[3]` | New York City rules on automated employment decision tools · Entry into force · The notice read carries no effective date; the date recorded is the start of enforcement stated on the Department's page. |
| `sections.checks.held.table.rows[4]` | Peru, Regulation of the AI Law · Entry into force · The value is confirmed; the exact day rests on a count of 90 working days and is not proven. |
| `sections.checks.who.summary` | Who did what |
| `sections.checks.who.list[0]` | Coder: Claude Fable 5.2, an AI model, in two passes. The owner of aipolicy chose this model for the job on 1 December 2026. |
| `sections.checks.who.list[1]` | Program check: code written for the matrix (section 5). |
| `sections.checks.who.list[2]` | Second reading: separate runs of Claude Fable 5.2, set up as independent of the coder. Their reports state what each run read and what it did not. |
| `sections.checks.who.list[3]` | Rules for disputed points: decided by aipolicy's engineering lead and written into the codebook. The engineering lead is itself an AI system (Claude) working under the owner's decisions. |
| `sections.checks.who.list[4]` | People: a person approves every later change (section 7) and decides the answers that are held. |
| `sections.approval.title` | 7. Approval and updates |
| `sections.approval.plain[0]` | Nothing is shown without an approval recorded in the database. There are two kinds of approval. |
| `sections.approval.plain[1]` | First release of a law. When a law enters the matrix for the first time, an answer is approved on the AI check, and only if the check confirmed it. This follows a decision of aipolicy's owner of 1 December 2026. No person reads each answer at this stage. The approval is recorded under an account named "aipolicy first release — AI-checked", so the record always shows what kind of approval it was. |
| `sections.approval.plain[2]` | Every later change. After a law's first release, each new or changed answer is approved by a person at aipolicy, who reads it against the official text. |
| `sections.approval.plain[3]` | When a law's record changes in Law & Standards, for example through an amendment or a new date, the answers that may be affected are marked "under re-check". They stay visible with that mark until a person has read them against the text again. |
| `sections.approval.plain[4]` | An answer that is more than 365 days old is listed for a routine re-check by a person. Nothing changes by itself. |
| `sections.approval.first-release.summary` | The conditions for a first-release approval |
| `sections.approval.first-release.paragraphs[0]` | A program approves an answer under the first-release rule only when all of these hold. Anything else stays in review for a person. |
| `sections.approval.first-release.list[0]` | The second run lists the answer as confirmed, with the same value. |
| `sections.approval.first-release.list[1]` | The answer is still exactly as it was loaded: nobody has changed it since. |
| `sections.approval.first-release.list[2]` | Its quotation passes the program test against the saved text. |
| `sections.approval.first-release.list[3]` | If the answer was changed after the second run first saw it, the second run has read it again. |
| `sections.approval.first-release.list[4]` | The law's first release is still open. It closes after the law's first approval run and cannot be reopened. |
| `sections.approval.first-release.list[5]` | The answer has never been published before, and it did not come in with a monthly update. |
| `sections.approval.first-release.note` | The database itself enforces the last two points, and it refuses an answer that was changed after loading. The first-release account cannot sign in and can do nothing except this kind of approval. Each approval names the check results it rests on, and it can be reversed by a person in the admin. |
| `sections.approval.person.summary` | What a person can do with an answer |
| `sections.approval.person.paragraphs[0]` | Every change is kept in the history of the answer: who made it, when, which fields changed and how the answer stood. The history and the names of reviewers are not part of the public data. |
| `sections.approval.person.list[0]` | Approve it, after reading it against the official text. |
| `sections.approval.person.list[1]` | Reject it, with a reason. |
| `sections.approval.person.list[2]` | Correct it. The same evidence rules are applied, the version number of the answer goes up, and the change is written to its history. A published answer that is corrected stays published under the name of the person who corrected it. |
| `sections.approval.person.list[3]` | Unpublish it, with a reason, or reopen it. |
| `sections.approval.person.list[4]` | Confirm a re-check: "still correct". |
| `sections.approval.recheck.summary` | What starts a re-check |
| `sections.approval.recheck.paragraphs[0]` | The mark is set by the database itself, with the reason. It changes no value and unpublishes nothing. A person clears it by reading the answer against the current text and either confirming or correcting it. When no marked answer is left for a law, the record's current fields become the new starting point. |
| `sections.approval.recheck.paragraphs[1]` | The monthly update of Law & Standards is what finds amendments and new dates. The matrix has no separate collector. |
| `sections.approval.recheck.table.columns` | Change in the law's Law & Standards record · Answers marked |
| `sections.approval.recheck.table.rows[0]` | A date changes: in force, applicable, enforcement or end date · The two date answers: entry into force and application dates |
| `sections.approval.recheck.table.rows[1]` | The title, status, binding nature, adoption date, publication date, official address or gazette reference changes · Every answer of the law |
| `sections.approval.recheck.table.rows[2]` | The record is unpublished, merged or deleted · Every answer of the law |
| `sections.approval.recheck.table.rows[3]` | Another record is linked as one that amends, replaces, supersedes or updates the law (or the other way round) · Every answer of the law |
| `sections.approval.routine.summary` | The routine re-check after 365 days |
| `sections.approval.routine.paragraphs[0]` | The 365 days are counted from the coding date of a published answer. Such an answer is listed as "routine re-check due" for reviewers. It keeps its value and stays public. The matrix page does not show this listing; it shows the coding date on every answer. |
| `sections.approval.switch.summary` | What is public, and the off switch |
| `sections.approval.switch.paragraphs[0]` | The public page and the public data hold approved answers only, and only for laws whose Law & Standards record is public. Answers in review, rejected answers and unpublished answers are never sent. aipolicy can switch the public data of the matrix off as a whole; the page then says the matrix is not published. |
| `sections.figures.title` | 8. How every figure is counted |
| `sections.figures.plain[0]` | Every number on the matrix page is a plain count of approved answers. There are no scores, no weights and no percentages. |
| `sections.figures.plain[1]` | An answer counts only if it is approved and its law's record is public. Answers that wait for a person, rejected answers and unpublished answers are left out of every figure. So are laws that have been coded but are not yet shown. |
| `sections.figures.plain[2]` | "Partly" is always counted as "Partly". It is never added to "Present", and never counted as half. |
| `sections.figures.plain[3]` | In Compare, a row "differs" when the laws you chose do not all have the same value for that question. Only the value is compared, not the article, the words or the amounts. |
| `sections.figures.plain[4]` | The figures are worked out from the live data each time. They can trail a new approval by up to five minutes. |
| `sections.figures.figure-list.summary` | Each figure and its rule |
| `sections.figures.figure-list.table.columns` | Figure · Where · How it is counted |
| `sections.figures.figure-list.table.rows[0]` | Laws coded · Summary line · The number of laws that have a public Law & Standards record and at least one approved answer. |
| `sections.figures.figure-list.table.rows[1]` | Provisions per law · Summary line · The number of questions in the current codebook: 31. It is not a count of the answers a law has. |
| `sections.figures.figure-list.table.rows[2]` | Cells published · Summary line · The number of approved answers of the laws shown. The most it can be is laws × 31. It is lower when answers are still held or in review. |
| `sections.figures.figure-list.table.rows[3]` | With a quotation · Summary line · The approved answers whose quotation field is not empty. That is every "Present" and "Partly" answer, plus the few "Not found" answers that quote words which rule something out. |
| `sections.figures.figure-list.table.rows[4]` | Coded {from} to {to} · Summary line · The earliest and the latest coding date among the approved answers shown. |
| `sections.figures.figure-list.table.rows[5]` | Codebook version · Summary line · The number of the current codebook. Some answers were coded under an earlier version; the download gives the version of each answer. |
| `sections.figures.figure-list.table.rows[6]` | {n} under re-check · Summary line · The approved answers that carry the re-check mark. Shown only when there is at least one. |
| `sections.figures.figure-list.table.rows[7]` | Counts per value · Public data (/meta, "by_value") · For each of the five values, the number of approved answers with that value. The five counts add up to "cells published". "Partly" is counted in its own class. |
| `sections.figures.figure-list.table.rows[8]` | Counts per law · Public data ("cells_published") · The number of approved answers of that law, from 1 to 31. |
| `sections.figures.figure-list.table.rows[9]` | {n} of {total} provisions differ · Compare laws · See "How Compare counts differences" below. |
| `sections.figures.compare.summary` | How Compare counts differences |
| `sections.figures.compare.list[0]` | You choose two to four laws. If you choose none, the first three laws in the page order are shown. |
| `sections.figures.compare.list[1]` | For each question, the page takes the value of each chosen law. A question "differs" when these values are not all the same. |
| `sections.figures.compare.list[2]` | "Present" against "Partly" is a difference. So is "Not found" against "Not applicable". |
| `sections.figures.compare.list[3]` | Where a law has no approved answer for a question, the page treats that as its own value, "Not published". It differs from any real value, and two laws that both lack the answer are the same on that question. A difference can therefore come from an answer that is still held, and not from the laws themselves. |
| `sections.figures.compare.list[4]` | Only the value is compared. Two laws that are both "Present" count as the same, even if their articles, amounts or dates are far apart. |
| `sections.figures.compare.list[5]` | In "{n} of {total} provisions differ", the total is the number of questions in view: 31, or the number in the theme you picked. |
| `sections.figures.compare.list[6]` | "Show differences only" hides the questions on which the chosen laws have the same value. It does not change the count. |
| `sections.figures.not-counted.summary` | What the totals leave out |
| `sections.figures.not-counted.paragraphs[0]` | Because held answers are left out, counts per value describe the approved answers, not the laws as a whole. A law with 29 approved answers shows 29, not 31. |
| `sections.figures.not-counted.paragraphs[1]` | Counts taken across laws mix AI-specific and general laws when both are shown. Penalty amounts and thresholds of a general law, such as the GDPR's, are not AI-law figures and should not be listed among them without saying so. |
| `sections.figures.not-counted.paragraphs[2]` | The matrix page and the public data do not give counts per question. Anyone can make them from the download by counting rows per question and value; the same rules apply. |
| `sections.figures.not-counted.list[0]` | Answers awaiting review, including those held for a person (section 6). |
| `sections.figures.not-counted.list[1]` | Rejected and unpublished answers. |
| `sections.figures.not-counted.list[2]` | Laws that are coded but have no public Law & Standards record, or no approved answer yet. |
| `sections.figures.not-counted.list[3]` | Empty places in the grid. An empty place is shown as "Not published"; it is not counted as "Not found". |
| `sections.figures.order.summary` | The order of laws and questions |
| `sections.figures.order.paragraphs[0]` | AI-specific laws come first, then general laws. Within each group, laws are ordered by their place in the batch they came in, and then by their key. Questions follow the codebook order, grouped by theme. |
| `sections.limits.title` | 9. Limits |
| `sections.limits.plain[0]` | It is not legal advice. The matrix tells you what a text says. It cannot tell you what the law means for your case. |
| `sections.limits.plain[1]` | "Not found" means not found in this text on the coding date. Another law of the same place may cover the subject. So may a decree or a guidance paper that the matrix does not read. |
| `sections.limits.plain[2]` | Implementing rules are not coded, unless they are listed as a column of their own. |
| `sections.limits.plain[3]` | Translations are working translations. They are not official and no native speaker has checked them. The original words are always shown, and they are what counts. |
| `sections.limits.plain[4]` | The check is by an AI model, not by a person. Two runs of the same model can share a blind spot. A first-release answer has not been read by a lawyer. |
| `sections.limits.plain[5]` | The list of laws is a choice and is far from complete. The matrix does not show how a law is applied or enforced. |
| `sections.limits.limits-more.summary` | More limits, in detail |
| `sections.limits.limits-more.list[0]` | Coding date. Every answer is true for the text version named, as read on its coding date. A later amendment is picked up only when the law's record in Law & Standards changes, or at the routine re-check. |
| `sections.limits.limits-more.list[1]` | Amendment checks. For some laws the search for later amendments could not be finished on the coding date; the law's note says so (section 4). |
| `sections.limits.limits-more.list[2]` | Laws not yet in force. Several coded laws take effect later, for example on 1 January 2027. They are coded as adopted, and the text version says so. |
| `sections.limits.limits-more.list[3]` | The quotation test works at the level of the article or section, not the paragraph, and it proves where the words are, not what they mean (section 5). |
| `sections.limits.limits-more.list[4]` | Reading in full. For very long texts the second run did not read the whole text. It read the cited articles and the parts each answer relies on (section 6). |
| `sections.limits.limits-more.list[5]` | One answer per law and question. A law that treats a subject in several ways still gets one value; the note carries the detail. |
| `sections.limits.limits-more.list[6]` | Judgement. Some answers sit near the line between two values. The blind check of four laws chose the same value in 91 % of answers (section 6). Boundary sentences reduce such cases but cannot remove them. |
| `sections.limits.limits-more.list[7]` | General laws. The GDPR and Illinois BIPA do not mention AI. Their answers apply to AI only where personal or biometric data are processed. |
| `sections.limits.limits-more.list[8]` | Timing. The codebook, the three batches and all checks carry the date 1 December 2026. The method has not yet been through a cycle of monthly updates. |
| `sections.limits.limits-more.list[9]` | No outside review. The method and the answers have not been reviewed by people outside aipolicy. |
| `sections.versions.title` | 10. Versions, citing and downloads |
| `sections.versions.plain[0]` | You can download the whole matrix, or the laws you are comparing, as a CSV file. You can also read it as JSON. You do not need an account. |
| `sections.versions.plain[1]` | aipolicy's own work in the matrix — the values, the recorded fields, the notes and the codebook — may be reused under the CC BY 4.0 licence, with credit to aipolicy. The quoted words of a law stay under the terms of its official source. |
| `sections.versions.plain[2]` | When you cite an answer, give the law, the question, the coding date and the codebook version. The answer can change later, and these four things say exactly what you saw. |
| `sections.versions.plain[3]` | Each answer has its own version number. The codebook has version numbers too. A correction to an answer raises the answer's number; a change of meaning in the codebook makes a new codebook version. |
| `sections.versions.downloads.summary` | Files and addresses |
| `sections.versions.downloads.paragraphs[0]` | CSV columns: law, law_title, jurisdiction, theme, provision, provision_label, value, articles, quote, quote_language, working_translation_not_official, structured_values, coder_note, source_url, text_version, coded_on, codebook_version, under_recheck. |
| `sections.versions.downloads.paragraphs[1]` | In the data the values are written present, partial, absent, not_applicable and unclear. "partial" is shown as "Partly" and "absent" as "Not found". |
| `sections.versions.downloads.paragraphs[2]` | The CSV is in UTF-8. A field that starts with =, +, - or @ is given a leading apostrophe, so that a spreadsheet does not run it as a formula. |
| `sections.versions.downloads.paragraphs[3]` | The CSV gives the codebook version of each answer. The JSON gives the current codebook version once, at the top. |
| `sections.versions.downloads.paragraphs[4]` | There is a limit of 240 requests in ten minutes per reader. Answers are cached for five minutes. |
| `sections.versions.downloads.table.columns` | What · Address · Notes |
| `sections.versions.downloads.table.rows[0]` | CSV, all approved answers · /v1/law-provisions/matrix.csv · One row per answer. The first line is the notice "Information, not legal advice…"; the column names are on the second line. Add ?laws=, ?provisions= or ?theme= to narrow it. |
| `sections.versions.downloads.table.rows[1]` | JSON, the matrix · /v1/law-provisions/matrix · Laws, questions and answers, with the same filters. |
| `sections.versions.downloads.table.rows[2]` | JSON, summary · /v1/law-provisions/meta · Laws shown, counts per value, coding dates, codebook version. |
| `sections.versions.downloads.table.rows[3]` | JSON, codebook · /v1/law-provisions/codebook · Themes, values with their definitions, and the 31 questions with definitions and fields (current version). |
| `sections.versions.downloads.table.rows[4]` | JSON, one law · /v1/law-provisions/laws/{id}/provisions · By matrix key, Law & Standards record id or public key. |
| `sections.versions.downloads.table.rows[5]` | JSON, one question · /v1/law-provisions/provisions/{key} · One question across every law shown. |
| `sections.versions.cite.summary` | How to cite |
| `sections.versions.cite.paragraphs[0]` | The whole matrix: aipolicy (2026). AI Law Provision Matrix, codebook version 3. https://aipolicy.ai/ai-law-provisions/ (accessed [date]). |
| `sections.versions.cite.paragraphs[1]` | One answer: aipolicy (2026). AI Law Provision Matrix: [law], [question], coded on [coding date], codebook version [n], version [n] of the answer. https://aipolicy.ai/ai-law-provisions/ (accessed [date]). |
| `sections.versions.cite.paragraphs[2]` | For the wording of a law, cite the law itself. The matrix gives the article and the official address for that purpose. |
| `sections.versions.changelog.summary` | Change log of the method and the data |
| `sections.versions.changelog.paragraphs[0]` | Each answer also shows its own version number and its coding date. |
| `sections.versions.changelog.table.columns` | Date · Change |
| `sections.versions.changelog.table.rows[0]` | 1 December 2026 · Codebook version 1: 31 questions in six themes. |
| `sections.versions.changelog.table.rows[1]` | 1 December 2026 · Batch 1 coded: 9 laws, 279 answers. Second reading by a separate AI run. |
| `sections.versions.changelog.table.rows[2]` | 1 December 2026 · Codebook version 2: eight boundary sentences. Eleven answers of batch 1 changed and read again. |
| `sections.versions.changelog.table.rows[3]` | 1 December 2026 · Batch 2 coded: 11 instruments, 341 answers. Second reading, blind. |
| `sections.versions.changelog.table.rows[4]` | 1 December 2026 · Codebook version 3: two general rules, six boundary sentences, a users field. Five answers of batch 1 and 57 of batch 2 changed and read again. |
| `sections.versions.changelog.table.rows[5]` | 1 December 2026 · Batch 3 coded: 10 instruments, 310 answers, among them two general laws relevant to AI. Two second readings; 62 answers changed and read again. |
| `sections.versions.changelog.table.rows[6]` | 1 December 2026 · Rules on the lowest penalty amount, on measures against named practices and named content, on user-number thresholds and on general laws decided; to enter the codebook as a new version. |
| `sections.versions.changelog.table.rows[7]` | 1 December 2026 · This method page written. |
| `provisionLabels.key` | Key in the data |
| `provisionLabels.question` | The question |
| `provisionLabels.definition` | Definition (codebook version 3) |
| `provisionLabels.partly` | Coded "Partly" when |
| `provisionLabels.notFound` | Coded "Not found" when |
| `provisionLabels.present` | Coded "Present" when |
| `provisionLabels.elsewhere` | Coded under another question, or not counted |
| `provisionLabels.notApplicable` | Not applicable |
| `provisionLabels.fields` | Values recorded |
| `provisionLabels.noFields` | None |
| `provisionLabels.addedV2` | Added in version 2 |
| `provisionLabels.addedV3` | Added in version 3 |
| `provisionLabels.generalRule` | No special case is named: the general meaning of the five values applies. |
| `lawLabels.kindAi` | AI-specific |
| `lawLabels.kindGeneral` | General law relevant to AI |
| `lawLabels.generalLine` | General law: these rules apply to personal or biometric data, not to AI as such. |
| `lawLabels.textVersion` | Text version read |
| `lawLabels.language` | Language read |
| `lawLabels.languageNote` | Language note |
| `lawLabels.source` | Official text |
| `lawLabels.sourceNote` | Source and amendment check |
| `lawLabels.readOn` | Read on |
| `lawLabels.batch` | Batch |
| `whenBuilt.scopeFilter (hidden until the feature operates)` | You can show AI-specific laws, general laws, or both. When you filter, every figure on the page is counted for the laws in view. |
| `whenBuilt.scopeColumn (hidden until the feature operates)` | The download has a scope_type column: ai_specific or general_law_ai_relevant. |

## Proposed changes after the methodology audit (DRAFT, 1 Dec 2026 — not applied; for the owner's approval)

The data and the API now support these; the page strings were not changed (CLAUDE.md: no copy change without the owner).

| Key | Now | Proposed (DRAFT) | Why |
|---|---|---|---|
| `states.empty` (`site/src/content/law-provisions.json`) | No cell has been published yet. Cells appear here once a person has approved them. | No answer has been published yet. Answers appear here once they are approved: the first release of each law on the independent AI check, every later change by a person. | Audit A5: at a law's first release no person approves each answer. |
| `compare.diffNote` | {n} of {total} provisions differ between the laws chosen. | {n} of {total} provisions differ between the laws chosen. A provision where a law has no published answer is shown as "Not published" and is not counted as a difference. | Audit A7: the page now counts this way. |
| `method.limits` | Limits: nine instruments in this first batch; implementing rules are not coded; … | Limits: the laws shown are those coded so far, in three batches, including some implementing rules and two general laws relevant to AI (marked as such); the first release of each law was checked by program and by an independent AI check, not by a person answer by answer or by a native speaker of each language. | Audit A15: batches 2 and 3 coded implementing instruments and general laws. |
| `whenBuilt.scopeColumn` | (hidden) | Can be shown: the CSV now has the `scope_type` column and the API accepts `scope_type=`. | R2 operates. |
| `whenBuilt.scopeFilter` | (hidden) | Stays hidden until the page has the filter and divider (R3, site work). | CLAUDE.md rule 1. |
| `/meta` `method` (API string) | … every cell was coded again by an independent AI check, and only cells on which both agreed were approved … | Each answer was coded from the official text named for its law. First release of each law: every quotation was checked by program to sit inside the article cited, every answer was coded again by a separate run of the same AI model, and only answers confirmed by that check, unchanged since, were approved on that basis; every later change is approved by a person. "Not found" means not found in that text on the coding date. | Audit A17. |

---

## Standing corrections (1 Dec 2026)

*DRAFT, for the owner's approval (CLAUDE.md: no copy change without the owner; rule 7: Changelog v1.16.4, DRAFT). Source of every correction: `api/data/law-provisions/text-versions/wave-a-blind/STANDING.md` (official texts and records read on 1 Dec 2026), adopted by the matrix lead on 1 Dec 2026. The sealed release files keep their wording; the database is corrected by the data-release step `standing-corrections` (`api/data/releases/2026-12-01/standing-corrections/corrections.json`, sha256 in the manifest). Nothing is deleted.*

| # | Where | Old | New (DRAFT) | Source |
|---|---|---|---|---|
| C1 | Source note of `us-co-sb26-189`: method page `laws[us-co-sb26-189].sourceNote` (`site/src/content/law-provisions-method.json`); `docs/LAW-PROVISION-MATRIX-METHOD.md`; text-versions `seed.json`; database `lpm_laws.source_note` (release step) | The earlier Colorado AI Act (SB 24-205) is not coded: this Act repealed and re-enacted its provisions before they applied. | The earlier Colorado AI Act (SB 24-205) is not coded: this Act repeals and re-enacts its provisions with effect from 1 January 2027 (Section 5(1)). Until then the 2024 provisions remain the text of the statute. Their duties applied by their terms from 30 June 2026 (SB 25B-004). | SB 26-189, Section 5; SB 25B-004, Section 1 |
| C1 (answer) | Note of the answer "entry into force" of `us-co-sb26-189` (database, release step; recorded as a correction) | Not yet in force on the coding date. | Not in force on the coding date: the Act takes effect on 1 January 2027 (Section 5(1)). Until then the 2024 Part 17 (SB 24-205) remains the text of the statute; its duties applied by their terms from 30 June 2026 (SB 25B-004). | as C1 |
| Court order | Note of the answer "enforcement authority" of `us-co-sb26-189` (database, release step; recorded as a correction) | … where the attorney general considers a cure possible (§ 6-1-1706(3)). | … where the attorney general considers a cure possible (§ 6-1-1706(3)). Not in the Act: the Final Fiscal Note of this Act (Legislative Council Staff, 8 September 2026) reports a federal court order: "On April 27, 2026, the Attorney General was ordered by U.S. District Court to not initiate enforcement of SB 24-205 or any legislation amending SB 24-205 until the Attorney General completes rulemaking for AI enforcement and the court issues a ruling on "X. AI LLC v. Weiser."" As reported there; the order itself was not read. | Final Fiscal Note of SB 26-189, "Legal Proceedings" (fetched again 1 Dec 2026, sha256 596d3807…7723) |
| C2 | `sections.which-laws.not-coded.list[0]` (method page); `docs/LAW-PROVISION-MATRIX-METHOD.md` | Colorado SB 24-205 (the Colorado AI Act): its record is "repealed". SB 26-189 repealed and re-enacted its provisions before they applied, and SB 26-189 is coded instead. | Colorado SB 24-205 (the Colorado AI Act): SB 26-189 repeals and re-enacts its provisions from 1 January 2027, and SB 26-189 is coded instead. The 2024 provisions stay in the statute until 31 December 2026; their duties applied from 30 June 2026. | SB 26-189, Section 5; SB 25B-004 |
| C3 | Law & Standards record "Colorado Artificial Intelligence Act (SB 24-205)": summary (public record page) | First comprehensive US state law on high-risk AI and algorithmic discrimination (developer and deployer duties of care). Delayed to 30 June 2026 by SB 25B-004, then repealed and re-enacted in narrower form by SB 26-189 before applying. | First comprehensive US state law on high-risk AI and algorithmic discrimination (developer and deployer duties of care). In force since 17 May 2024; its duties, first due from 1 February 2026, were moved to 30 June 2026 by SB 25B-004 and applied by their terms from that date. SB 26-189 (signed 14 May 2026) repeals and re-enacts it with effect from 1 January 2027, so this text is in force until 31 December 2026. A U.S. District Court order of 27 April 2026 (X.AI LLC v. Weiser) bars the Attorney General from starting enforcement of SB 24-205, as reported in the Legislative Council Staff's Final Fiscal Note of SB 26-189 (8 September 2026); the order itself was not read. | SB 26-189, Section 5; Final Fiscal Note of 8 September 2026 |
| C3 (snapshot) | November snapshot `application_milestones` (admin intake view only; the snapshot file is kept as read) | Original effective date 2026-02-01; delayed to 2026-06-30 (SB 25B-004, signed 2025-08-28); repealed and replaced by SB 26-189 (signed 2026-05-14). Never became operative. | Superseded by the corrected record above (wording in `corrections.json`, `replaces_snapshot_text`). | as C3 |
| C4 | Same record: status and dates | Status "Repealed"; in force: not recorded | Status "In force" since 17 May 2024; applicable 30 June 2026; ends 31 December 2026 (page: "In force since 17 May 2024", dates "Ends 31 December 2026"). From 1 January 2027: "Repealed". Two sources added with their quotations: the Final Fiscal Note and Section 5(1) of the session law. | Bill page SB 24-205 ("EFFECTIVE May 17, 2024"); SB 26-189, Section 5 |
| C5 | `docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md`, A3 | `enacted_never_applied` (to confirm) | `law`, effective 2024-05-17 (duties from 2026-06-30), effective_to 2026-12-31 | as C1 |
| N1 | Text version of `us-ny-raise`: method page (`sections.which-laws` table and `laws[us-ny-raise].textVersion`); `docs/LAW-PROVISION-MATRIX-METHOD.md` (two places); database `lpm_laws.text_version` (release step) | … (S.6953-B/A.6453-B, signed 19 December 2025) before that article took effect, adds a new Article 44-B, and sets the effective date at 1 January 2027. | … (S.6953-B/A.6453-B, signed 19 December 2025), adds a new Article 44-B, and sets the effective date at 1 January 2027. By its own terms Chapter 699 took effect on the ninetieth day after it became a law (19 March 2026), eight days before Chapter 96 was signed. Whether the 2025 article had effect after 27 March 2026 was not settled from the texts read. | Ch. 699 § 3; ch. 96 §§ 2, 3, 5; Assembly bill records |
| N1 (answer) | Note of the answer "entry into force" of `us-ny-raise` (database, release step; recorded as a correction) | The 2025 chapter would have taken effect on the ninetieth day after becoming law; the chapter amendment replaced that with 1 January 2027. | The 2025 chapter took effect by its own terms on the ninetieth day after it became a law (19 March 2026); the chapter amendment, signed on 27 March 2026, replaced that date with 1 January 2027. | as N1; General Construction Law § 20 |
| N2 | Note of the answer "prohibited practices" of `us-ny-raise` (database, release step; recorded as a correction) | (The 2025 text, replaced before it took effect, forbade … | (The 2025 text, replaced by Chapter 96 of 2026, forbade … | as N1 |
| N3 | Header of `api/data/law-provisions/texts/ny-raise-ch699.txt` and the two source lists | Superseded before taking effect by Chapter 96 of the Laws of 2026 | Header left unchanged so that its sha256 stays valid; each source list carries `header_correction`: replaced by Chapter 96 of the Laws of 2026 (signed 27 March 2026, after the ninetieth day). | as N1 |
| N4 | `docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md`, A4 | `enacted_never_applied` | `law`, effective_from 2026-03-19, effective_to open (needs a lawyer) | as N1 |
| N5 | Wave A answer "entry into force" of `us-ny-raise@2025-ch699` (`wave-a-final/`) and the seed | date empty | 2026-03-19 (computed from Section 3 and the date of signing) | Ch. 699 § 3; General Construction Law § 20; Assembly bill record |

Not changed (outside this pack, for the lead): `docs/caidp-coverage-2026-12/coverage.md` line 72 still says "REPEALED before applying"; `design/design-pass/src/matrix.json` (a design prototype) copies the old release wording.

## Changes over time (S2) — DRAFT (1 Dec 2026)

Packages P5 and P13 (S2 part) of `docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md`. Every string below is DRAFT, for
the owner's approval (working rule in CLAUDE.md: no site copy changes without the owner). The wording of section 7 of the
design is used as written; the strings marked **new** are not in section 7 and were written for the screens.

Where it is shown: only while the feature `provisionHistory` is on (`site/src/content/features.json`, onWhenData
`law-provisions-history-live.json`, written by the data-release step `text-versions-import` from the database while
`lpm_settings.public_api_history` is on). Content rule 1: while it is off, no strip, no mark, no page, no method section.

**Files.** `site/src/content/law-provisions-changes.json` (all labels), `site/src/content/law-provisions-method.json`
(section 11 "Changes over time", `liveWhen: provisionHistory`), components `HistoryStrip.jsx`, `TextChanges.jsx`, page
`/ai-law-provisions/changes/`. A word of direction fails the site build (`site/scripts/check-direction-words.mjs`) and the
API tests (`api/test/law-no-direction-words.test.ts`).

### From design section 7 (as written)

- Stage labels: "Proposal" · "Adopted text" · "Amended text" · "Official consolidated version (a documentation tool; the official journal text is authentic)".
- Standing labels: "Earlier draft of a law that was adopted later" · "Vetoed on [date]. Never law." · "Rejected on [date]. Never law." · "Lapsed on [date]. Never law." · "Withdrawn on [date]. Never law." · "Enacted on [date]; repealed before it applied." · "Bill under consideration. Not law." (No published text uses a "Never law" or "repealed before it applied" label today; Colorado SB 24-205 is standing `law`, decision of 1 Dec 2026.)
- Change marks: "New text" · "Corrected by aipolicy on [date]: [reason]" · "Question redefined (codebook version [n])".
- Page title "What changed in the text"; lead "This page compares what two official texts of the same law say, question by question. It shows both answers and both quotations."
- Under every comparison and under the strip: "aipolicy records what each text says. It does not rate a change. Read both quotations to judge." (The API carries the shorter note "aipolicy shows what each text says. It does not rate a change.")
- Classes: "The answer differs" · "The recorded dates, amounts or lists differ" · "Same answer, different article or words" · "No change found" · "Cannot be compared".
- Corrections block: "Corrections by aipolicy. These are changes to our reading of the same text. The law did not change."
- Linked laws: "This law replaced [law]." / "aipolicy shows these two together because they deal with the same subject in the same legislature. No official document links them." (No link is published yet.)
- While a new text is coded: "A newer text of this law exists. It is being coded. The answers shown are for [text version]." (in the wording file; not drawn yet, see open points)
- Method sentence on approval: "The first answers for each text were checked by a program and by a second, independent AI reading, under a decision of aipolicy's owner. Every later change is approved by a person at aipolicy." True on 1 Dec 2026 for the published texts: Wave A earlier texts approved `first_release_ai_checked` (D1, blind verdicts), the current texts under the per-law first release; every later change is a person's (database guard).

### New strings (screens)

- Strip: key "Changes over time"; title "This answer across the texts of the law"; "Show the words"; "What changed in the text of this law →"; "Current text"; "Before the correction:"; list label "The answer for each text, oldest first".
- Matrix: the mark's label "This answer has a history across texts" (legend line, cell tooltip and the cell's spoken label).
- Page: "Choose a law" / "These laws have answers for more than one official text." / "This law has one text with published answers. There is nothing to compare yet." / "This law has no published history." / "The texts of this law" / "Compare … with …" / "Text of [date]" / "In effect from [date]" / "Official text ↗" / "Show the [n] questions with no change found" / "No published answer for this text" / "[n] of [total] questions" / "corrected on [date]" / "No correction has been made to the answers of this law." / "All corrections (corrections log)" / "This law with its history (CSV)" / "All answers with history (CSV)" / "How changes over time are kept →" / "Back to the matrix".
- Approval basis, per answer (basis and date only, decision D5): "Approved by a person at aipolicy" · "First answers for this text: checked by a program and by an independent AI reading" · "Approved by a decision of aipolicy's owner" · "Approved before the history was kept; carried over".

### Method page, section 11 "Changes over time" (new, P13)

Plain words (four paragraphs): what a text version is; that answers for an old text are kept; the three reasons an answer
changes and that a correction is never shown as a change of the law; the standing sentence. Expandable parts: "Text
versions" (stage, standing, one current text, only the current text counted, the saved copy with its sha256); "The three
kinds of change" (table, and the database rule); "How the monthly update creates new versions" (the six steps of the
monthly text watch and review, as built in `signals.ts`, `law-text-version-import.ts`, `versions.ts`; the review screen's
five answers drawn at random; the method sentence on approval); "How to read and use the history" (the ring mark, the
strip, the five classes, "no names", how to cite: law, text version, question, version number; the history files and
`?as_of=`). Every sentence was checked against the code of 1 Dec 2026.

## Duties on the state (S3) — DRAFT (1 Dec 2026)

New public wording of the duties on the state (design `docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md` §3.7, §3.10,
§7; lead decisions in `api/data/state-duties/release-1/LEAD-DECISIONS.md`). Nothing here is approved; the pages are shown
only while the public API of the duties on the state is on (`site/src/content/features.json` `stateDuties`, switch file
`site/src/content/state-duties-live.json`, written by the data-release step `state-duties-first-release`).

| Where | Text (DRAFT) |
|---|---|
| Page `/ai-law-provisions/state-duties/` | Title "Deadlines for governments". Lead "What AI laws require the government itself to do, by when, and what official sources show. Each row has the law's words, the deadline and the official source or the list of places searched." Tabs "Due in the next 90 days" · "Deadline passed" · "Done"; counts "Units by status" with the note on units, no scores, no rankings |
| Page `/ai-law-provisions/state-duties/law/?law=` | Title "Duties on the state". Lead "What this law requires the government itself to do, by when, and what official sources show." |
| Status sentences (one builder: `site/src/components/state-duties/StatusLine.jsx`) | "Done on [date]" · "Done (date not established)" · "Done on [date], after the deadline of [date]" · "Partly done: [which part]" · "As reported by the European Commission on [date]" (or "(page read on [date])" when the Commission's page has no date) · "No official notice found as of [date]." · "The deadline of [date] has passed. No official notice found as of [date]." · "Not yet due ([deadline])" · "Every year; no due date stated" · "No due date stated in the text" · "Not yet checked by aipolicy." · "This status was last established on [date]; it may have changed since." |
| Deadlines | "[rule as written]. Date computed by aipolicy: [date]." · "[date], then every [period]" · "No deadline stated" |
| Places searched | "Places searched: [n] — show list"; per place "nothing found" · "a passage to read, not a notice of the act" · "could not be read" |
| Correction route | "Are you the responsible authority? Send us the official notice." and "An official address is a lead: the status changes once a person at aipolicy has read the official source. We read every submission within the next monthly update, usually sooner." The corrections form gains the subject "Duties on the state (AI Law Provision Matrix)" (only while public) and opens with "Send my organisation's response" chosen when the link carries `kind=organisation_response`. |
| Strip (matrix law view; Law & Standards record page) | "Duties on the state under this law" · "[n] duties the law places on the government itself." · "Units: [n] done · [n] deadline passed · [n] due in the next 90 days · [n] not yet checked by aipolicy." · "See each duty, its deadline and its source →" |
| Databases page, matrix card | Extra link "Deadlines for governments →" (a part of the matrix, lead decision D4; no catalogue entry of its own) |
| Calendar (`/v1/state-duties/deadlines.ics`) | Every event "Duty on the government: [what] ([body])"; category "Duty on the government" |
| Method page `/ai-law-provisions/state-duties/methodology/` | `site/src/content/state-duties-method.json`, the same text as the reviewer copy `docs/STATE-DUTIES-METHOD.md`, in the Assay method-page design of the matrix's method page. Changes from the note as first drafted: (1) the statuses table gains "Done (date not established)" and "As reported by the European Commission on [date]" (lead decisions 1–3); (2) the sentence that listed the judging words is now "aipolicy never uses a word that judges a government …" (the words themselves are not written on a public page); (3) the journalists' line ends "a stronger word would claim more than aipolicy knows"; (4) limit 1 reads "\"No official notice found as of [date]\" means …" (the phrase is always dated); (5) a section "Approval" states the first-release basis truthfully; (6) section 10 gives the counts of release 1 as published: 6 laws, 91 duties coded, 87 published, 2 excluded, 2 waiting for a person; 399 units (129 checked by aipolicy); units by status: done 31, done after the deadline 8, partly 13, as reported by the European Commission 14, no official notice found 8, not yet due 12, not yet checked 313. |
| API text | Notice "Information, not legal advice. aipolicy records what the text of a law requires of a government and what official sources show; it does not judge." The ten limits (as on the method page). |

Never written (test `api/test/state-duties-wording.test.ts`): the words that judge a government listed in design §3.11,
on any page, component, content file or in the API's own text; "No official notice found" without its date.
