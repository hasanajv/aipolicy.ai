# Wording pack: glossary and "In plain words" boxes — DRAFT, for the owner's approval

Prepared 1 Dec 2026 for usability review fix 21 (docs/USABILITY-REVIEW-2026-12-01.md: "glossary / plain language — tap-to-define, 'In plain words' boxes, grade ≤ 8 on gateway pages"). Nothing here is published before the owner approves it (CLAUDE.md working rule). The site copy itself is not changed: two new content files hold the drafts.

| File | What it holds |
|---|---|
| `site/src/content/glossary.json` | 149 terms in 12 topics: term, plain definition (≤ 30 words, grade ≤ 8), optional longer note, related terms, pages where it appears, and the code or content it was checked against (`basis`). Plus the glossary page's own UI lines. |
| `site/src/content/plain-words.json` | 40 "In plain words" boxes, one per database, observatory, arm and tool page: what this is, what you can do here, what it does not tell you; the glossary terms to mark on that page. |
| `docs/PLAIN-LANGUAGE-AUDIT.md` | Reading grade of the 15 gateway pages and proposed rewrites of their hardest sentences (proposals only). |

## How the drafts were checked

- **Accuracy.** Every definition was written from the code or approved content named in its `basis`: the dataset definitions (`api/src/modules/datasets/*/definition.ts`), the observatory registry (`api/src/modules/observatories/definitions.ts`, `trackers/registry.ts`), the AI Law Provision Matrix codebook (`api/src/modules/datasets/law-provisions/codebook.ts`, version 3), the evidence-class rule (`api/src/modules/knowledge/records.ts`), the law-status rules (`api/src/intel/classify.ts`, `api/src/routes/intel.ts`) and the content JSON. No figure, date or claim was added that the code or content does not state.
- **23 terms go beyond aipolicy's code** (the code has only a label, or the definition adds common meaning to it); their `basis` says "general meaning". Please check these in particular: Algorithm, CC BY 4.0, Data poisoning, Data protection impact assessment (DPIA), Deepfake, DOI, DSAR (data subject access request), Export control, FLOP, Frontier model, Fundamental-rights impact assessment (FRIA), General-purpose AI model, Harmonised standard, Jailbreak, Model card, Ombuds, Peer review, Personal data, Preprint, Prompt injection, Red-teaming, Regulatory sandbox, Standard.
- **Reading level.** Each definition and box was measured with Flesch-Kincaid (same counter as the audit). All definitions: ≤ 30 words and grade ≤ 8 (mean 5.4). All boxes: 2–4 sentences and grade ≤ 8 (mean 5.9). The measured values are stored in `_check` (not shown).
- **Content rules.** No status other than Live is implied; no "in build", "in development" or "planned"; "jurisdictions in scope" (rule 2); "peer-reviewed" only about other people's papers and as intent for aipolicy's own work (rule 3); Ask aipolicy, alerts, subscriptions and AI-written outputs are not mentioned (rules 1, 4); the Bias Registry box carries `showOnlyWhen` (rule 1); nothing implies certification (rule 8).

## Decisions for the owner

1. **Voice.** Definitions and boxes say "we" for aipolicy where that keeps a sentence short (GDS style); some longer notes still say "aipolicy". Approve "we", or ask for "aipolicy" throughout (it adds about one grade level: the brand name counts as four syllables).
2. **"Place" for "jurisdiction".** Boxes say "place" or "country" in running text and keep "jurisdiction" as a glossary term. Approve, or keep "jurisdiction" everywhere.
3. **Tap-to-define behaviour (proposal for the build):** the first use of a glossary term (term or alias) on a page gets a dotted underline and is a button (`aria-expanded`, opens a small popover with the plain definition and "Open in the glossary"; Esc closes; focus returns). Without JavaScript it is a link to `/glossary/#<id>`. Only terms listed in the page's `terms` in plain-words.json are marked, to avoid a page full of underlines. A `/glossary/` page lists all terms by topic with search.
4. **"In plain words" box placement (proposal):** directly under the page title and lede, above filters and charts, collapsed to the first sentence on phones with "Read more". Left-aligned, no hyphenation (fix 22).
5. **Changelog.** These are new explanatory lines, not changes to a claim; a Changelog entry is proposed only if the owner wants the glossary launch recorded (rule 7).
6. **Bias Registry box** is ready but stays hidden until its statistics are published and the registry is Live.

## Glossary page lines (DRAFT)

| Key | Text |
|---|---|
| `pageTitle` | Glossary — aipolicy |
| `description` | Plain-language meanings of the words used on aipolicy's databases, observatories and tools. |
| `title` | Glossary |
| `lede` | What the words on this site mean, in plain language. Where a word has a set meaning in our databases, the definition follows it. |
| `searchLabel` | Find a word |
| `searchPlaceholder` | e.g. binding, settlement, open weights |
| `noMatch` | No word matches. Try a shorter word. |
| `categoryAll` | All topics |
| `related` | Related words |
| `appearsOn` | Where you see it |
| `more` | More detail |
| `tapHint` | Words with a dotted line have a short meaning. Tap or select one to read it. |
| `popoverClose` | Close |
| `popoverOpen` | Open in the glossary |
| `notAdvice` | These meanings help you read the site. They are not legal advice. |

## Glossary terms (DRAFT)

Grade = Flesch-Kincaid grade of the plain definition. Pages are the keys of plain-words.json (plus home, about, methodology).

### How aipolicy is organised

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **Database** | A collection of records of one kind, such as AI laws or court cases. Each record shows where its facts come from. | At aipolicy, databases are the record of how AI is governed. They answer the question "what exists?" Anything that is a law or an official act lives in a database, once. | 22 / 2.6 | docs/architecture/DECISIONS.md, 1 Dec 2026 (databases vs observatories); arms/observatories.json difference.databases |
| **Development** | A dated event in a field of AI, such as a model release or a new safety framework. It comes with the source and the source's own words. |  | 28 / 4.6 | api/src/modules/datasets/observatory-developments/definition.ts |
| **Inclusion rule** | The written rule that says what goes into a database or tracker. Being in it is not a mark of quality. |  | 21 / 4.8 | research-publications.json explorer.standingNote; DECISIONS.md 1 Dec 2026 (written inclusion criteria) |
| **Living database** | A database that is updated every month. Records can be added, corrected or withdrawn, so give the date of the data when you cite it. |  | 25 / 5.3 | hub/ui-register.json entrance.living.text |
| **Monthly update** | The regular round in which sources are read again and new items are prepared. A person approves the new items before they are published. |  | 24 / 5.8 | docs/architecture/DECISIONS.md, 1 Dec 2026 (structured periodic updates; monthly updates approved by a person) |
| **Not a ranking** | aipolicy counts and lists; it does not score, rate or rank countries, companies or systems. A bigger count means more has been recorded. |  | 23 / 5.3 | arms/analysis.json compare; governance-implementation.json common.standingNote |
| **Observatory** | A page that watches one field of AI as it changes, such as new models or AI risks. It shows what is new each month, with sources. | Observatories watch how AI itself, and its effects, are changing. They may show a law or a case only as a link back to the database where it lives; they never store it again. | 27 / 1.9 | docs/architecture/DECISIONS.md, 1 Dec 2026; api/src/modules/observatories/definitions.ts |
| **Published** | Checked against its sources and approved for the public. Drafts and items still waiting for review are never shown or counted. |  | 21 / 4.2 | arms/analysis.json method ("Published records only"); observatory-developments definition (a person publishes) |
| **Record** | One entry in a database, such as one law, one court case or one public-sector system. It lists its facts and the sources behind them. |  | 25 / 4.9 | api/src/modules/knowledge/records.ts (common record layer) |
| **Tracker** | A table inside an observatory that follows one kind of item, such as model releases or safety promises. You can filter, sort and search it. | Nothing in a tracker is ranked. Each tracker states what it includes, how it stays current and what happens if a source fails. | 25 / 7.7 | arms/observatories.json trackers.intro; api/src/modules/observatories/trackers/registry.ts |
| **Written rule** | A fixed rule, set down in words, that a program follows to sort or count items. No AI and no personal judgement is used. |  | 24 / 4.8 | api/src/modules/observatories/definitions.ts header comment ("never by AI, never by a score") |

### Sources and evidence

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **Announced by the actor** | The company or body says so itself, for example on its blog. We have not checked it on our own. |  | 20 / 3.7 | observatory-developments EVIDENCE_STATUS.announced_by_actor |
| **Checked against its source** | The source was opened and found to say what the record says. Every record is checked this way before it is published. |  | 22 / 4.3 | Owner sentence (DECISIONS.md 1 Dec 2026): "Every record is checked against its source before publication." |
| **Coverage** | How much aipolicy has collected for a place or a topic so far. A gap in coverage is a gap in our collection, not a lack of activity. | Coverage is not prevalence: more records can mean more has been collected, not that more has happened. Earlier years often hold fewer records for this reason. | 28 / 6.7 | hub/coverage.json note |
| **Documented event** | The source says the harm or misuse has really happened. An example is a reported incident. |  | 16 / 5.2 | api/src/modules/datasets/ai-risk/definition.ts evidence levels |
| **Evidence class** | A label that says what kind of evidence stands behind a record, for example an official source or a research study. It is not a measure of importance. | aipolicy sets the class with one fixed rule from facts it already keeps: who published the source, whether a person reviewed the record and whether the source supports the claim. Six classes: verified; official, not independently verified; secondary reporting; research finding; AI-generated interpretation; unverified submission. | 28 / 7.6 | api/src/modules/knowledge/records.ts EVIDENCE_CLASSES and evidenceClassOf; dbviz.json summary.evidenceNote |
| **Evidence grade (A, B, C)** | How strong the sources of an Incident Map case are. A: an official paper was read. B: other sources or a study confirm it. C: news or NGO reports only. | Grade C needs at least two independent outlets, or one in-depth investigation. The legal status shown for a grade C case is as those sources report it. | 30 / 3.1 | incident-map.json definitions.evidence_grade and gradeShort |
| **Official source** | A source put out by a public body, such as a government, a court or a regulator. An example is a court's own website. |  | 24 / 5.8 | records.ts OFFICIAL tiers (tier1_official_primary, tier2_igo) |
| **Official, not independently verified** | The record comes from an official source, but a person has not yet checked this record on its own. |  | 19 / 6.7 | records.ts evidenceBasis("official_unverified") |
| **Potential risk** | The source says AI can or could cause this, based on tests or lab results, but does not report that it has happened in real life. |  | 26 / 7.7 | ai-risk/definition.ts evidence levels |
| **Primary source** | The original document, such as the text of a law or a court ruling. It is not a report about it. |  | 21 / 4.8 | hub/ui.json common.devNote; incident-map.json definitions.evidence_grade.A |
| **Quotation (exact words)** | The source's own words, copied exactly. We never change them, and we check that they are really in the source. |  | 20 / 3.1 | law-provisions/codebook.ts; observatory-developments rules (obd_quoted) |
| **Research finding (evidence class)** | The record rests on research papers, not on an official source. |  | 11 / 5.9 | records.ts evidenceBasis("research_finding") |
| **Secondary reporting (evidence class)** | The record rests on reports by others, such as the press, and a person has not yet checked it on its own. |  | 22 / 6.9 | records.ts evidenceBasis("secondary_reporting") |
| **Self-reported** | Said by a company about itself, for example a developer that tested its own model. It is not an independent check. |  | 21 / 7.6 | api/src/modules/datasets/evaluations/definition.ts INDEPENDENCE.self_reported_by_developer |
| **Source** | The document or page a fact comes from, such as a law, a court ruling or a news report. Every record links to its sources. |  | 25 / 4.4 | api/src/modules/knowledge/records.ts |
| **Speculative scenario** | The source talks about a possible future, or says experts disagree. We never show it as a fact. |  | 18 / 5.0 | ai-risk/definition.ts evidence levels |
| **Verified (evidence class)** | A person reviewed this record on its own and found that its source supports it. |  | 15 / 5.2 | records.ts evidenceBasis("verified") |
| **Working translation** | aipolicy's own translation of a text that is not in English. It is not official; the original-language text is the one that counts. |  | 23 / 7.4 | law-provisions.json cell.translation; method item 6 |

### Places and scope

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **Jurisdiction** | A place with its own laws, such as a country, a US state or the European Union. |  | 17 / 5.6 | hub/intelligence.json index.scope; strategic-measures jurisdiction field (ISO code or EU) |
| **Jurisdictions in scope** | The places aipolicy aims to cover. Being in scope does not mean a place is already covered. | The scope includes countries, the European Union and international instruments. A place in scope may have few or no records yet. | 17 / 4.4 | CLAUDE.md rule 2; hub/intelligence.json index.scope |

### Laws and rules

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **Adopted** | Formally approved by the body that makes the law. A law can be adopted but not yet in force. |  | 19 / 3.0 | routes/intel.ts definitions.adopted_not_in_force |
| **Application date** | The date from which a part of a law must be followed. Different parts of one law can apply on different dates. |  | 22 / 3.7 | law-provisions/codebook.ts application_dates |
| **Binding** | Legally required: people or companies must follow it, and it can be enforced. A law in force is binding. | aipolicy marks a draft as "binding if adopted": a proposal does not bind anyone until it is adopted. | 19 / 5.5 | api/src/intel/classify.ts publicBinding, LAW_IN_FORCE |
| **Code of practice** | A written set of good practices for a sector. Companies may sign up to one; whether it is binding depends on the law behind it. |  | 25 / 5.3 | intel/verify.ts (guideline type); safety-commitments INSTRUMENT_VOCAB.eu_gpai_code_2025 |
| **Draft or bill** | A proposed law that has not been adopted yet. A draft is not law. |  | 14 / 0.6 | api/src/routes/intel.ts definitions.drafts |
| **Entry into force** | The date a law starts to have legal effect. |  | 9 / 2.3 | law-provisions/codebook.ts entry_into_force |
| **Guidance** | Advice from a public body on how to read or apply a rule. It is usually not binding. |  | 18 / 5.0 | strategic-measures MEASURE_STATUS.guidance ("Guidance (not binding)") |
| **Harmonised standard** | In the EU, a standard whose reference is published in the EU Official Journal. Following it can help show that a product meets the law. | aipolicy records a harmonised status only with the official reference. What follows from it in law is decided by the law and the courts. | 25 / 5.8 | standards-implementation/definition.ts (harmonised reference in the EU Official Journal) + general meaning (wording beyond the code; please check) |
| **Implementation** | What happens after a law is passed: guidance, new bodies, staff, sandboxes and enforcement. Passing a law is not the same as putting it to work. |  | 26 / 5.8 | hub/ui.json implementation.lede |
| **Implementing rules** | Detailed rules made under a main law to explain how it works in practice, such as a decree. | In the AI Law Provision Matrix, implementing rules are not coded in the first batch. | 18 / 7.2 | law-provisions/codebook.ts RULES_V3 (implementing instruments) |
| **In force** | A law that has legal effect now. Some parts may still apply only from later dates. |  | 16 / 3.0 | intel/classify.ts LAW_IN_FORCE |
| **International agreement** | An agreement between countries, such as a treaty or a joint statement. Only some, like treaties, bind the countries that join. | A treaty binds the countries that join it under international law. A declaration is a joint statement of shared aims and is usually not binding. | 21 / 5.9 | observatories/definitions.ts (Law & Standards records of kind agreement) |
| **Law** | A rule made by a parliament or a government that people and firms must follow. We record each law with its official text. |  | 23 / 5.8 | api/src/intel/classify.ts |
| **National AI strategy** | A government's plan for AI: its goals, money and actions. It is a policy, not binding law. |  | 17 / 4.4 | governance-implementation/codebook.ts ("a policy instrument, not binding law") |
| **Non-binding** | Not required by law. Strategies, guidance and many codes of practice say what should happen. But they cannot be enforced like a law. |  | 23 / 3.8 | api/src/routes/intel.ts definitions.guidance; intel/verify.ts |
| **Soft law** | Rules that are not legally binding, such as guidelines, declarations and codes of practice. They can still shape what governments and companies do. |  | 23 / 7.9 | api/src/modules/research-assistant/evidence.ts (soft law = non-binding) |
| **Standard** | A technical paper from a standards body. It sets out an agreed way to do something. Using it is often a choice, unless a law requires it. | Publishing a standard is not the same as adopting it. aipolicy never reproduces the text of a standard, and never says that anyone complies with one. | 27 / 5.0 | standards-implementation/definition.ts header + general meaning (wording beyond the code; please check) |

### AI Law Provision Matrix

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **AI Law Provision Matrix** | A table of major AI laws read clause by clause against the same list of questions. Each answer gives the article and the law's exact words. | First release: cells were coded by an AI model in two passes, a program checked every quotation word for word, and a second independent AI run coded every cell again; cells where both agreed were approved by aipolicy's lead engineer, the rest wait for a person. Later updates are approved by a person, cell by cell. | 26 / 4.9 | law-provisions.json page; api/src/modules/datasets/law-provisions/codebook.ts |
| **Cell** | One answer in the Matrix: one law and one question. It gives the value, the article, the exact words and the coding date. |  | 23 / 4.8 | law-provisions.json cell |
| **Certification** | A formal statement by a named body that something meets a standard. We record it only as a source states it. | A certification test records a procedure. It is not a finding by aipolicy that a system is safe or lawful. | 21 / 5.4 | standards-implementation rules; evaluations TYPE.conformity_test |
| **Codebook** | The written list of questions or categories, with what counts for each. Everyone who codes uses the same codebook, so results can be compared. | A released codebook is never edited. A change of meaning becomes a new version, and each cell keeps the version it was coded under. The Matrix codebook is at version 3. | 24 / 6.3 | law-provisions/codebook.ts; governance-implementation.json codebook.lede |
| **Coding date** | The day the text was read and the answer recorded. Laws change, so an answer is true for the text as it stood that day. |  | 25 / 2.5 | law-provisions.json cell.coded |
| **Conformity assessment** | A check, before an AI system is sold or used, that it meets the law's requirements. The provider or an outside body can carry it out. |  | 26 / 5.8 | law-provisions/codebook.ts conformity_assessment |
| **Enforcement authority** | The public body a law puts in charge of checking that its rules are followed and acting when they are not. |  | 21 / 7.8 | law-provisions/codebook.ts enforcement_authority |
| **Exemption** | A part of a law that says its rules do not apply to some uses. Examples are defence, research or open-source AI. |  | 22 / 4.8 | law-provisions/codebook.ts exempt_defence, exempt_research, exempt_open_source |
| **High-risk AI system** | AI used in areas a law lists as high-risk or high-impact. These uses must meet stricter rules. Each law sets its own list. | The Matrix records the exact term each law uses (for example "high-risk", "high-impact" or "consequential") and the areas it lists. | 23 / 2.3 | law-provisions/codebook.ts high_risk_categories |
| **Human oversight** | A duty to make sure a person can watch over an AI system and step in or stop it while it runs. |  | 22 / 7.5 | law-provisions/codebook.ts human_oversight |
| **Labelling of AI content** | A duty to mark text, images, sound or video made or changed by AI. This can be a label or a watermark. |  | 22 / 3.7 | law-provisions/codebook.ts content_labelling |
| **Not applicable** | The question cannot come up, because it depends on another rule that is not in this text. |  | 17 / 7.7 | law-provisions/codebook.ts VALUES.not_applicable |
| **Not found** | The rule was not found in this text on the coding date. Other laws of the same place may still cover it. | "Not found" is a statement about the text that was read. It is never a judgement about the law in practice. | 22 / 2.6 | law-provisions/codebook.ts VALUES.absent |
| **Partly** | The text covers the subject only in part, for example as a principle, for a small group, or with details left to later rules. The note says which. |  | 28 / 5.9 | law-provisions/codebook.ts VALUES.partial |
| **Penalties** | The fines or other punishments a law sets for breaking it. We record amounts as written, in the law's own money. |  | 21 / 4.8 | law-provisions/codebook.ts penalties |
| **Present** | The law's text contains this rule. The cell gives the article and a quotation. |  | 14 / 4.0 | law-provisions/codebook.ts VALUES.present |
| **Prohibited practice** | An AI use that a law bans outright. |  | 8 / 0.8 | law-provisions/codebook.ts prohibited_practices |
| **Provision** | One part of a law that sets a rule, such as a duty to label AI content. In the Matrix, it is one of 31 questions. |  | 26 / 3.5 | law-provisions/codebook.ts (31 provisions in six themes) |
| **Regulatory sandbox** | A space where firms can test AI under lighter rules, with a regulator watching. |  | 14 / 7.6 | law-provisions/codebook.ts sandboxes + general meaning (wording beyond the code; please check) |
| **Risk classification** | Sorting AI into classes, for example by how much harm it could do, with different rules for each class. |  | 19 / 8.0 | law-provisions/codebook.ts risk_tiers |
| **Risk management** | A duty to keep finding, judging and reducing the risks of an AI system. |  | 14 / 6.7 | law-provisions/codebook.ts risk_management |
| **Serious-incident reporting** | A duty to tell an authority when an AI system is part of a serious incident. There is often a deadline. |  | 21 / 6.5 | law-provisions/codebook.ts incident_reporting |
| **Territorial scope** | Where, or to whom by place, a law applies. Some laws also reach companies based abroad that sell or have effects in the place. |  | 24 / 3.8 | law-provisions/codebook.ts territorial_scope |
| **Transparency to users** | A duty to tell people they are dealing with AI, or that AI is used in a decision about them. |  | 20 / 7.6 | law-provisions/codebook.ts transparency_users |
| **Unclear** | The text can be read more than one way on this point, and the coder did not choose. The note explains why. |  | 22 / 1.6 | law-provisions/codebook.ts VALUES.unclear |
| **Under re-check** | The law's record changed after the cell was coded, for example by an amendment. The cell is being read against the text again. |  | 23 / 4.8 | law-provisions.json legend.recheckDef |

### AI models and systems

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **AI model** | The trained core of an AI system, such as a large language model. Products are built on top of models. |  | 20 / 3.1 | evaluations SYSTEM_KIND.ai_model |
| **AI system** | A product or tool that uses AI to do a task, such as a chatbot, a hiring tool or a fraud checker. | Laws define AI in different ways. The Matrix records the exact term each law defines. | 22 / 6.9 | evaluations SYSTEM_KIND; law-provisions ai_definition |
| **Algorithm** | A set of steps a computer follows to reach a result. In public services it may score, sort or flag cases. |  | 21 / 3.7 | General meaning; Global Algorithm Register scope |
| **Automated decision** | A decision about a person made by a computer, or with its help. Examples are a benefit or a loan. |  | 20 / 6.0 | law-provisions ai_definition example ("automated decision-making technology"); accountability lede |
| **Benchmark** | A standard test used to measure what an AI model can do. Results under different settings cannot be compared. | aipolicy shows benchmark results exactly as stated, with the source. It never combines them into a score or ranks models. | 19 / 6.1 | trackers/registry.ts benchmarks note; evaluations TYPE.benchmark_study |
| **Compute threshold** | A number in a law, often an amount of computing used for training. Above it, a model or its maker has extra duties. | aipolicy records the figure exactly as the law writes it. Some laws use other thresholds, such as revenue or number of users. | 23 / 6.3 | strategic-measures THRESHOLD track; law-provisions systemic_risk_threshold |
| **Export control** | A government rule that limits selling some goods abroad. Examples are advanced AI chips, or the machines that make them. |  | 20 / 6.0 | strategic-measures TRACK.export_control + general meaning (wording beyond the code; please check) |
| **FLOP** <br>*also: FLOPs* | Short for floating-point operations: single calculations a computer does. Some laws count the total used to train a model as a measure of its size. | Training compute is the total number of operations used to train a model. aipolicy records it only as the developer or the law states it. | 25 / 7.7 | strategic-measures/definition.ts training_operations ("Integer or floating-point operations used to train a model") + general meaning (wording beyond the code; please check) |
| **Frontier model** | One of the most capable AI models of its time. Laws and companies define the term in different ways. |  | 19 / 4.9 | law-provisions/codebook.ts gpai_obligations; observatories/definitions.ts + general meaning (wording beyond the code; please check) |
| **General-purpose AI model** <br>*also: GPAI* | An AI model that can do many different tasks, not just one, and that others can build products on. | Laws use different words for this: general-purpose, foundation, frontier or generative models. The Matrix records duties placed on the makers of such models. | 19 / 7.3 | law-provisions/codebook.ts theme gpai and gpai_obligations + general meaning (wording beyond the code; please check) |
| **Generative AI** | AI that makes new text, images, sound or video in answer to a request. |  | 14 / 5.0 | law-provisions/codebook.ts gpai_obligations |
| **Model card** <br>*also: system card* | A document a developer publishes about a model: what it is for, how it was tested and its limits. A self-report, not an independent check. | A system card is the same kind of document for a whole AI product or a released model with its safety measures. | 25 / 7.7 | evaluations SOURCE_TYPES.developer_publication ("model card, system card, technical report": a self-report) + general meaning (wording beyond the code; please check) |
| **Open weights** <br>*also: open-weight* | The developer shares the model's weights, the numbers it learned in training. Anyone can then download and run it, under the stated licence. | Open weights is not always the same as open source: the licence may set limits. The opposite is closed weights: the model is offered only through the developer's own products or API. | 23 / 5.8 | api/src/modules/datasets/ai-models/definition.ts WEIGHTS.open_weights |

### Safety, testing and risk

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **AI incident** | An event in which an AI or automated system harmed people, or is alleged in court to have. The AI Incident Map records such cases with sources. |  | 27 / 5.4 | incident-map.json dash.lede |
| **Algorithmic discrimination** | Unfair or unequal treatment of people that an AI system produces or makes worse. |  | 14 / 7.6 | ai-risk/definition.ts category definition |
| **Alignment** | Whether an AI system does what it was meant to do. We look at the gap between what a system was approved to do and what it does to people. |  | 30 / 4.4 | about.json alignment.text |
| **Audit** | A formal check of a system, or of how it is used. It can be done by an auditor, a regulator or an audit firm. |  | 25 / 4.9 | evaluations TYPE.audit |
| **Bias (in AI)** | When an AI system gives worse or unfair results for some groups of people. There is no single correct test for fairness. |  | 22 / 4.3 | methodology.json limits ("no single correct definition of fairness") |
| **Data poisoning** | Slipping bad or false data into what an AI learns from, so that it later behaves wrongly. |  | 17 / 7.0 | ai-risk/definition.ts TECHNIQUES.data_poisoning (label; general meaning) |
| **Deepfake** | Fake video, images or audio made with AI to look or sound like a real person. |  | 16 / 5.4 | ai-risk/definition.ts harmful_content_fraud; TECHNIQUES.deepfake_impersonation + general meaning (wording beyond the code; please check) |
| **Evaluation** | A test of an AI system or model to see how it performs or behaves. A result applies only to the version, setup and date tested. |  | 26 / 5.4 | evaluations/definition.ts rules |
| **Independent evaluation** | A test by someone apart from the maker and the user of the system, as a source says. We never assume it. |  | 22 / 4.3 | evaluations INDEPENDENCE.independent_stated and not_stated |
| **Jailbreak** | A trick that gets an AI model to ignore its safety rules. It then gives answers it should refuse. |  | 19 / 4.3 | ai-risk/definition.ts TECHNIQUES.jailbreak (label; general meaning) |
| **Prompt injection** | Hidden orders placed in text an AI reads, such as a web page or an email. They make it do things its user did not want. |  | 26 / 3.1 | ai-risk/definition.ts TECHNIQUES.prompt_injection (label; general meaning) |
| **Red-teaming** | Testing an AI system by trying hard to make it fail or misbehave, as an attacker would. The aim is to find problems first. |  | 24 / 4.3 | evaluations TYPE.red_teaming (label only; general meaning) |
| **Safety commitment** | A public promise by an AI developer about safety. We record the promise and any public proof that it was kept. | "No public evidence found" means a person looked in the places named in the method and found none. It does not mean nothing was done. | 21 / 6.5 | api/src/modules/datasets/safety-commitments/definition.ts |
| **Safety framework** | A developer's own plan for checking its strongest models for serious risks. It says which risk levels lead to extra steps. | aipolicy records each published version separately, with the risk areas it covers and its threshold wording quoted exactly. | 21 / 5.9 | api/src/modules/datasets/safety-frameworks/definition.ts |

### Public-sector AI and assessments

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **Algorithm register** | An official list where a public body says which algorithms or AI systems it uses. The Global Algorithm Register brings these lists together. |  | 23 / 7.9 | hub/ui-register.json kinds.official_register; methodology |
| **Data protection impact assessment (DPIA)** <br>*also: DPIA* | A review of the risks to people when their personal data is used. Article 35 of the GDPR asks for one in some cases. |  | 24 / 3.8 | impact-assessments/definition.ts KIND.dpia + general meaning (wording beyond the code; please check) |
| **Declared** | Listed by the public body itself in an official register. Bodies that do not have to declare, for example in defence, are missing. |  | 23 / 7.4 | hub/ui-register.json dash.caveat |
| **Deployer** | The organisation that uses an AI system. An example is a city council using a tool it bought. |  | 18 / 6.3 | evaluations deployer_name ("Organisation using the system") |
| **Fundamental-rights impact assessment (FRIA)** <br>*also: FRIA, IAMA* | A review of how an AI system may affect people's basic rights. Article 27 of the EU AI Act asks for one in some cases. |  | 25 / 3.9 | impact-assessments/definition.ts KIND.fundamental_rights + general meaning (wording beyond the code; please check) |
| **Impact assessment** | A written review of how an AI system may affect people or their rights, done before or during use. | An assessment documents what an organisation examined. It does not show that a system is lawful, safe, fair or compliant. A planned assessment is not a completed one. | 19 / 8.0 | law-provisions/codebook.ts impact_assessment; impact-assessments/definition.ts |
| **Provider or developer** | The company or body that makes an AI system or model and offers it to others. |  | 16 / 7.6 | law-provisions gpai_obligations; evaluations developer_name |

### Enforcement and remedies

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **Accountability mechanism** | A route people can use when AI affects them. It can be an explanation, a human review, a complaint, an appeal or a remedy. |  | 24 / 6.3 | accountability.json explorer.lede |
| **Allegation** | A claim that has not been proven. Pending cases and settlements stay allegations. |  | 13 / 5.1 | incident-map.json banner.tones.alleged_or_pending |
| **Appeal** | Asking a higher court or body to change a decision. A decision under appeal is not final. |  | 17 / 6.5 | enforcement STATUS (decision under appeal) |
| **Complaint or lawsuit** | Someone has raised a case with an authority or a court. Its claims are allegations that have not been proven. |  | 20 / 4.8 | enforcement STATUS (complaint or lawsuit filed) |
| **Data protection authority** <br>*also: DPA* | The public body that enforces the rules on personal data in a country. It also takes complaints. |  | 17 / 6.5 | accountability INSTITUTION types |
| **Decision or judgment** | An authority or a court has decided the matter. It may still be appealed. |  | 14 / 4.0 | enforcement STATUS (decision or judgment) |
| **Enforcement action** | A step by a regulator or a court about a broken rule. Examples are an investigation, a fine or a court ruling. |  | 22 / 7.5 | api/src/modules/datasets/enforcement/definition.ts |
| **Finding** | What a deciding body concluded: that a rule was broken, or not. When nobody has decided, there is no finding. |  | 20 / 6.0 | enforcement FINDING vocabulary |
| **Human review** | A right to have a person look again at a decision made by or with an automated system. |  | 18 / 7.8 | accountability MECHANISM ("Human review or intervention") |
| **Investigation** | An authority is looking into a matter. Nothing has been decided. An investigation is not a finding of wrongdoing. |  | 19 / 7.4 | enforcement STATUS (investigation opened) |
| **Legal basis** | The law or rule that creates a right or a duty. We quote it from the official text where we can. |  | 21 / 2.6 | accountability LEGAL_BASIS vocabulary |
| **Ombuds** <br>*also: ombudsman* | An office that is not part of the government. It looks into complaints about how public bodies treated people. |  | 19 / 5.5 | accountability MECHANISM ("Complaint to an ombuds") + general meaning (wording beyond the code; please check) |
| **Overturned or annulled** | An earlier decision was cancelled by a court or higher body, and no later ruling restored it. It no longer stands. |  | 21 / 5.9 | enforcement STATUS (overturned); incident-map decision_annulled |
| **Practical availability** | Whether a right can really be used: a documented procedure, or evidence that people have used it. A right in law does not prove this. |  | 25 / 5.3 | accountability/definition.ts rules; PRACTICE vocabulary |
| **Preliminary finding** | An authority's first view that a rule was broken. It is not final, and the other side can answer. |  | 19 / 4.9 | enforcement STATUS / FINDING (preliminary) |
| **Private right of action** | A right for a person, not just the state, to take a company or body to court under a law. |  | 20 / 7.0 | law-provisions/codebook.ts redress structured field |
| **Procedural status** | How far a legal matter has got: opened, decided, appealed, settled or closed. |  | 13 / 5.8 | enforcement/definition.ts header rule |
| **Regulator** | A public body that watches over a sector and can act when its rules are broken. Data protection and consumer bodies are examples. |  | 23 / 7.9 | enforcement KIND.regulatory ("a regulator, a data protection authority, an equality body, a competition or consumer authority") |
| **Remedy** <br>*also: redress* | A way to put a wrong right. Examples are a new look at a decision, a change to it, or money paid as compensation. |  | 24 / 4.8 | accountability REMEDIES vocabulary |
| **Right to an explanation** | A right to be told how a decision about you was made. It may include the part a computer system played. |  | 21 / 4.2 | accountability MECHANISM; law-provisions right_explanation |
| **Sanction** | A penalty or order from an authority or a court, such as a fine. We show an amount only once it is decided or paid. |  | 25 / 5.3 | enforcement rules (amount shown only where decided or a settlement was paid) |
| **Settlement** | The two sides agreed to end the case. A settlement is not a finding of wrongdoing, and the claims stay unproven. |  | 21 / 4.2 | enforcement STATUS (settled); incident-map settlement_no_admission |

### Research methods

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **DOI** <br>*also: Digital Object Identifier* | Digital Object Identifier: a lasting code for a paper or a dataset. It means the item can always be found and cited. |  | 22 / 6.9 | research-publications/definition.ts identifiers (DOI / arXiv / OpenAlex) + general meaning (wording beyond the code; please check) |
| **Empirical study** | A study that measures what happens in real life. It is not an opinion or a review of other work. | The Socioeconomic observatory codes only empirical studies whose abstract states a method: a randomised trial, a quasi-experiment, a survey, administrative data (records kept by governments or firms) or modelling (estimates, not observed results). | 20 / 4.2 | socioeconomic/definition.ts (only empirical studies) |
| **Indicator** | A defined measure, such as whether a government has a national AI strategy, recorded for each place with its source. Each indicator is shown on its own. | An indicator is used only after a researcher approves it. A missing value is shown as its state (not collected, not applicable, or no evidence found), never as 0 or "no". | 27 / 7.2 | governance-implementation.json common.standingNote |
| **Official statistic** | A figure from a national or international statistics office. We show the values just as the office published them. |  | 19 / 8.0 | socioeconomic/definition.ts (Socioeconomic Indicators) |
| **Peer review** | When independent experts check a study before a journal publishes it. A preprint has not been peer-reviewed as such. | aipolicy's own research is built for peer review; none of it is externally peer-reviewed yet. | 19 / 6.7 | research-publications.json; CLAUDE.md rule 3 + general meaning (wording beyond the code; please check) |
| **Preprint** | A research paper shared in public before other experts have reviewed it. |  | 12 / 7.8 | research-publications/definition.ts rules + general meaning (wording beyond the code; please check) |
| **Public opinion survey** | A poll of what people think about AI. We show each result exactly as published. We never set two surveys against each other. |  | 23 / 4.3 | socioeconomic/definition.ts (Public Opinion on AI) |
| **Quasi-experiment** | A study that compares groups not picked at random. It uses a natural change, such as a new rule, to estimate the effect of AI. | Examples include difference-in-differences, regression discontinuity, event studies and staggered introductions. | 25 / 5.3 | socioeconomic/definition.ts METHOD.quasi_experiment |
| **Randomised controlled trial (RCT)** <br>*also: RCT* | A study where people are picked at random to use AI or not, so the two groups can be fairly compared. |  | 21 / 7.2 | socioeconomic/definition.ts METHOD.rct |
| **Signal** | A development flagged because it meets a written rule, such as a binding law entering into force. A signal does not say it is good, bad or more important. |  | 29 / 7.2 | arms/analysis.json signals.lede and notJudgement |
| **Survey** | Answers collected from workers, firms or the public. On its own, a survey shows patterns, not cause and effect. |  | 19 / 4.3 | socioeconomic/definition.ts METHOD.survey |

### Using the data

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **API** <br>*also: Application Programming Interface* | A way for computer programs to read our published data straight from us. No one has to use the website. |  | 20 / 3.7 | law-provisions.json download.api; api-docs |
| **CC BY 4.0** <br>*also: CC BY, Creative Commons Attribution* | A free licence. You may reuse and share the material, even for profit, if you name the source. Our own work in the databases uses it. | Texts and data from other sources keep their own terms. In many databases each row names both licences. | 26 / 2.8 | hub/ui.json dash.licence; about.json principles + general meaning (wording beyond the code; please check) |
| **Correction** | A public fix to something we published. Every real change to a claim gets a dated entry in the Changelog. | Corrections are listed on the Corrections page, and the Changelog keeps a dated list of changes to the site. | 20 / 5.4 | CLAUDE.md rule 7; corrections pages |
| **How to cite** | What to give when you use our data: the database, the record, the date of the data and the licence. |  | 20 / 7.6 | hub/ui-register.json entrance.living.text; observatories method.cite |
| **Open data** | Data you can download and reuse under an open licence, with its sources and method. |  | 15 / 6.8 | arms/observatories.json trackers.openData |

### Your data and privacy

| Term | Plain definition (DRAFT) | Longer note (DRAFT) | Words / grade | Checked against |
|---|---|---|---|---|
| **Aggregate statistics** | Totals and shares across many reports, never one person's report. Small counts are held back so no one can be identified. |  | 21 / 5.9 | arms/databases.json summaries.rule and method |
| **DSAR (data subject access request)** <br>*also: DSAR, subject access request* | A request you send to a firm or a body to see, fix or delete the data it holds on you. |  | 21 / 6.6 | data-request.json rights; navigation.json footer ("Data request (DSAR)") + general meaning (wording beyond the code; please check) |
| **Personal data** | Any facts about a person who can be identified. Examples are a name, an email address or a case number linked to them. |  | 23 / 5.8 | General meaning (data protection law) |

## "In plain words" boxes (DRAFT)

UI lines: title "In plain words"; part labels "What this is", "What you can do here", "What it does not tell you".

### Arms and hubs

| Page | What this is | What you can do here | What it does not tell you | Grade |
|---|---|---|---|---|
| **Databases** <br>`databases` /databases/ | These databases are the record of how AI is governed. They cover laws, court and regulator cases, harm cases, public-sector AI and routes to remedy. | Pick a database, search its records and open the source behind each fact. | No database is a full list, and coverage differs from country to country. | 7.0 |
| **Observatories** <br>`observatories` /observatories/ | Observatories watch how AI itself, and its effects, are changing. There are six, each on one field, such as new models or AI risks. | Open one to see what is new each month and browse its trackers, with a source for every item. | Laws and court cases are kept in the databases, not here, and nothing is scored or ranked. | 5.2 |
| **Research & Analysis** <br>`research` /research/ | Tools that count and compare what the aipolicy databases and observatories have published. | Compare places side by side, follow events on a timeline, see trends by year and notable changes by month. | A count shows how much has been recorded so far. It does not show how well a place governs AI. | 5.8 |
| **Intelligence Hub** <br>`intelligence-hub` /intelligence-hub/ | Databases on AI rules and how they are used. They cover laws and standards, enforcement, public-sector AI, impact assessments and implementation. | Open a database, or start from a country, and check each record against its source. | Coverage is still being built, so a gap means nothing is recorded yet. | 7.7 |
| **AI Bias** <br>`ai-bias` /registry/ | Databases on what happens to people when AI is used: cases of harm, tests of AI systems and routes to remedy. | Find documented cases, see how AI systems were tested, and look up ways to complain or appeal. | It is not legal advice, and no database here is a full count of harm. | 6.7 |

### Databases

| Page | What this is | What you can do here | What it does not tell you | Grade |
|---|---|---|---|---|
| **AI Incident Map** <br>`incident-map` /registry/incident-map/ | Cases where an AI or automated system harmed people, or is alleged in court to have done so. | Filter by status, sector or type of harm, and open a case to read its sources and see how far it has got. | It is a selection of cases, not a count of all harm. A pending case or a settlement is not a finding. | 5.2 |
| **AI System Evaluation & Audit Database** <br>`evaluations` /evaluations/ | Published tests and audits of AI systems and models, and who carried them out. | See which version was tested, when and how, and whether a source says the tester was independent. | A result holds only for the version and date tested. It does not show that a system is safe, fair or lawful. | 4.9 |
| **AI Accountability & Remedy Database** <br>`accountability` /accountability/ | Ways to get an explanation or a human review, to complain, or to appeal when AI is used in a decision about people. | Look up routes by country and body, with the law behind each one and what sources say about how it works in practice. | This is not legal advice. A right in law may not work in practice; for your own case, ask the body named on the record. | 6.6 |
| **aipolicy Bias Registry** <br>`bias-registry` /registry/<br>*Show only when: Only once aggregate statistics are published and the Bias Registry is Live (CLAUDE.md rule 1; intake is hidden until it can operate).* | Totals from people's own private reports of unfair treatment by AI. | See totals and trends from reports whose authors agreed to an anonymous summary. | Single reports are never shown, and small counts are held back. The totals do not show how common AI bias is. | 5.8 |
| **Global AI Law & Standards Database** <br>`law-and-standards` /intelligence-hub/law-and-standards/ | AI laws, rules, strategies and the bodies in charge of them, around the world. | Find a law, see its status and key dates, and check its sources and how far it has been verified. | Few records for a country may just mean little is recorded yet. A draft is not law. | 4.0 |
| **AI Enforcement & Litigation Tracker** <br>`enforcement` /enforcement/ | Investigations, complaints, fines, court cases and appeals about AI systems, each with its official source. | See how far each matter has got, and open the official decision or filing. | An investigation or a complaint is not a finding of wrongdoing. It is not a full list. | 6.9 |
| **Global Algorithm Register** <br>`algorithm-register` /intelligence-hub/algorithm-register/ | AI and computer systems that public bodies have listed in their own official registers. | See where systems are declared and what they are used for, and open the official entry, in its own language. | It shows only what bodies chose or had to declare. More entries means more is published, not more use. | 6.1 |
| **AI Impact Assessment Registry** <br>`impact-assessments` /impact-assessments/ | Published reviews of how an AI system may affect people, such as rights, privacy or equality reviews. | See who assessed which system, under which framework, and whether it was finished and published. | An assessment does not prove that a system is lawful, safe or fair. Most assessments are never published. | 7.5 |
| **Standards Implementation Tracker** <br>`standards-implementation` /standards-implementation/ | Proof of what happens to AI standards after they come out: use in law, uptake by other bodies, and use that named bodies state. | See which law or body refers to which version of a standard, with the source. | Publishing a standard is not adopting it, and no record shows that anyone meets a standard. The standard's text is not here. | 6.0 |
| **AI Governance Implementation Database** <br>`governance-implementation` /governance-implementation/ | Measures of how each place puts AI rules into practice: in law, in public bodies and in what they do. | Pick a measure or a place and see each value with its source. | It is not a ranking and has no total score. A gap means nothing is collected yet, never "no". | 4.2 |
| **AI Law Provision Matrix** <br>`ai-law-provisions` /ai-law-provisions/ | Major AI laws read clause by clause against the same 31 questions. | Pick a question and a law to see the article and the law's exact words, or compare laws side by side. | This is not legal advice. "Not found" means not in that text on that date; other laws may cover it. | 3.8 |
| **Research Publications** <br>`research-publications` /research-publications/ | Research papers, reports and preprints on AI policy, with authors, venue and date as published. | Search and filter by topic or type, then open the paper. | Being listed is not a mark of quality. A preprint has not been peer-reviewed as such. | 5.4 |

### Observatories

| Page | What this is | What you can do here | What it does not tell you | Grade |
|---|---|---|---|---|
| **Frontier AI & Models Observatory** <br>`obs-frontier-ai` /observatories/frontier-ai/ | Follows new AI models: who released them, what the developer says they can do, whether the weights are open, and news on computing power. | Compare models side by side as stated, and see what each developer discloses, such as model cards and test results. | Claims come from the developers; we have not checked them. Nothing is scored or ranked. | 6.6 |
| **AI Safety & Alignment Observatory** <br>`obs-ai-safety` /observatories/ai-safety/ | Follows the safety promises AI developers have made, the public proof that they kept them, and how their safety frameworks change. | Read each promise in its own words, and the proof found, with sources. | "No public evidence found" means none was found where we looked. It does not mean nothing was done. | 5.1 |
| **AI Risk Intelligence Observatory** <br>`obs-ai-risk` /observatories/ai-risk/ | Tracks AI risks as official sources describe them, and keeps real harm apart from possible and speculative risks. | See each risk type, how official sources define it, and attacks on or with AI as sources report them. | Counts do not show how likely or how serious a risk is. A speculative scenario is never shown as fact. | 6.7 |
| **AI Geopolitics & Strategy Observatory** <br>`obs-ai-geopolitics` /observatories/ai-geopolitics/ | How states compete and work together on AI: limits written in law, such as for computing power, and export controls and chip policy. | See each measure with its legal text, status and date. | Strategies and treaties are kept in the Law & Standards database; this page only links to them. | 7.9 |
| **AI Socioeconomic Impact Observatory** <br>`obs-ai-socioeconomic` /observatories/ai-socioeconomic/ | What studies, official figures and polls say about how AI affects jobs, pay, schools and public services. | See how each study was done and what it found, and read figures and poll results just as they were published. | We never add up the results of different studies. We never set one poll against another. | 6.1 |
| **AI Research Intelligence Observatory** <br>`obs-ai-research` /observatories/ai-research/ | What AI research is published, where, by whom and on which topics, and when the main conferences meet. | Follow topics month by month and open each paper in Research Publications. | A count of papers is not a mark of quality or importance. | 6.7 |

### Tools

| Page | What this is | What you can do here | What it does not tell you | Grade |
|---|---|---|---|---|
| **Compare jurisdictions** <br>`research-compare` /research/compare/ | Two to four places side by side, counted from published records. | Pick places, then open the records behind each count. | A bigger number means more has been recorded, not better or stricter rules. There is no score and no ranking. | 3.7 |
| **Timeline** <br>`research-timeline` /research/timeline/ | Dated events from the databases and observatories, newest first. | Filter by place, kind of event, words or dates, and open each record and its source. | An event that is missing may simply not be recorded yet. | 6.1 |
| **Trends** <br>`research-trends` /research/trends/ | Published records per year, with one chart for each kind of record. | Show all places, up to four, or a group of countries. | A rise may reflect more collecting, not more activity. Earlier years hold fewer records, and this year is not over. | 4.2 |
| **Signals** <br>`research-signals` /research/signals/ | Notable changes month by month, picked by written rules, not by judgement or AI. | Filter by month, rule or place, and open each record and its source. | A signal does not say a change is good, bad or more important. A decision under appeal is not final. | 5.3 |
| **How the analysis works** <br>`research-method` /research/method/ | The rules behind every count in Research & Analysis, in plain words. | Read the rule behind any number before you use it. | It explains how we count. It does not judge any law or place. | 4.0 |
| **Country profiles** <br>`hub-countries` /intelligence-hub/countries/ | A page for every place in scope, with its AI laws, strategies, public bodies and recent changes. | Open a country to see its records, each with its source and how far it was checked. | A profile with few records means little is recorded so far, not that the country does little. | 6.8 |
| **Profiles and comparisons** <br>`hub-profiles` /intelligence-hub/profiles/ | What the databases hold for each place, organisation and sector, counted from published records. | Pick a place, an organisation or a sector and follow the links to the records. | Being in scope does not mean a place is covered yet. | 6.4 |
| **Atlas** <br>`hub-atlas` /intelligence-hub/atlas/ | A world map that shows one measure at a time, such as whether a country has a national AI strategy. | Choose what the colours show, and read the same values as a list. | There is no combined score and no ranking. | 4.7 |
| **Calendar** <br>`hub-calendar` /intelligence-hub/calendar/ | Coming dates from the published records: deadlines, dates when laws start, consultations, votes and reviews. | Look ahead by date and open the record behind each date. | Only recorded dates appear, and dates can change. Check the official source before you rely on one. | 5.6 |
| **Coverage** <br>`hub-coverage` /intelligence-hub/coverage/ | For each place and each database: how many records are published, and whether an official source is covered. | See where our collection is strong and where it has gaps. | A gap is a gap in our collection, not a lack of activity in that place. | 6.3 |
| **Developments** <br>`hub-developments` /intelligence-hub/developments/ | A dated feed of AI rule changes: new bills and laws, guidance, enforcement, court decisions, strategies and agreements. | By default you see only items whose record is verified. You can choose to see all recorded items, each with its label. | Items not yet verified should be treated as under review. | 7.0 |
| **Implementation** <br>`hub-implementation` /intelligence-hub/implementation/ | For each AI law that has been passed: what has happened since, such as guidance, new bodies, sandboxes and enforcement. | Follow a law from its adoption to the steps that put it to work. | Passing a law is not the same as putting it to work. A date that passed without proof is marked as such. | 4.4 |
| **International agreements** <br>`hub-international` /intelligence-hub/international/ | International AI agreements, and each country's role in them, such as signatory, party, member or observer. | Open an agreement to see who takes part and in what role. | It lists roles as recorded. It does not judge how a country applies an agreement. | 7.3 |
| **Institutions** <br>`hub-institutions` /intelligence-hub/institutions/ | Ministries, regulators, AI offices and other bodies with a recorded role in AI rules, by country. | Sort the list and see which published laws name each body. | A body's role is shown only as a published instrument records it. | 7.6 |
| **What changed** <br>`hub-changes` /intelligence-hub/changes/ | New, changed, newly verified and removed records from the latest monthly update. | See what changed in the last update, and open each record. | Records taken out of publication are no longer shown. | 6.6 |
| **Indicator codebook** <br>`governance-codebook` /governance-implementation/codebook/ | Each measure used in the governance database, with what it means, its unit, its source and its rules. | Read exactly how a value is decided before you use it. | A measure is a draft until a researcher approves it, and drafts are not used. | 6.5 |
| **Search** <br>`search` /search/ | One search across everything published so far, including the records of every database. | Type a word and narrow the results by type. | Results cover only what is published today. Private reports to the Bias Registry are never shown. | 7.4 |

## Points found while checking definitions against the code

- **Five different evidence scales** appear on public pages, and a reader can confuse them: evidence class (Knowledge Engine, six classes), evidence grade A/B/C (Incident Map), evidence status (observatory developments), evidence level documented / potential / speculative (AI Risk observatory), and the four report levels on /methodology/ (Self-reported → Independently confirmed, Bias Registry). The glossary defines each separately; proposal: one line on each page naming which scale it uses.
- **Compute thresholds** are still stored as an observatory item (`strategic-measures`, track `threshold`) although the 1 Dec 2026 rule moves them to Law & Standards / the Provision Matrix, shown in the Geopolitics observatory only as a view. The glossary and the Geopolitics box are worded to be true either way.
- **"Ten open databases"** (Databases page) counts the Bias Registry, which is hidden from public pages until it operates; the Databases box therefore gives no number.
- **Open data and downloads:** several pages say downloads need a free account, while the licence is CC BY (usability problem 9). The `open-data` definition says "data you can download" and does not promise no-login access.
- **Public-investment track** of the Geopolitics observatory is shown "once enough official sources are read"; the Geopolitics box does not mention investments.
