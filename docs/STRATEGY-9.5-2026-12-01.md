# From 8 to 9.5: strategy memo

1 December 2026. Advice only; nothing in the repository was changed apart from adding this file. Read before writing: the research-grade roadmap, integration checklist (overview and section G), competitor check, CAIDP coverage check, usability and IA reviews, the matrix method and codebooks, the framing pack, CLAUDE.md, and the content and module folders. Claims about other platforms come from the competitor check of 1 December or from my own knowledge of the field; where I am unsure I say so.

## The diagnosis in three sentences

The roadmap (waves 1–4) makes aipolicy wider, better linked and easier to cite. It does not remove the sentence a serious reviewer will quote against you, which is in your own method page: the check is by an AI model, two runs of the same model can share a blind spot, and nobody outside aipolicy has reviewed the answers. Until that changes, more laws and more tools add volume to a dataset whose error rate is unknown, and experts grade on the error rate.

So the route to 9.5 is four moves: prove accuracy, add time, measure governments by the same yardstick as companies, and let outsiders test you.

## Move 1: A published human accuracy study, and named jurisdiction editors

**What a user sees.** On the matrix: "Accuracy: in a blind check of 200 answers by two named legal scholars, N % matched; per-question results here." On each checked answer: "Read by [name], [university], [date]", linked to the reviewer's ORCID (the free researcher ID). A public page lists every disagreement and what was corrected.

**How.** Draw about 200 cells, spread across all 31 questions and weighted towards non-English laws. Two outside lawyers code them blind from the official text. Publish raw agreement and kappa (agreement corrected for chance) per question, then correct the matrix. Afterwards, recruit one named editor per jurisdiction who reads new cells in the original language.

**Why experts value it.** Every respected coded-law dataset (the Comparative Constitutions Project is the model) publishes coder reliability. I know of no AI-law tracker that publishes a per-question error rate for machine-coded law; regulations.ai states that no entry claims human review. I am not certain about CLaiRK, whose provision data sits behind a login.

**Why you.** The cells already carry article, quotation and text version, so a reviewer needs about ten minutes per cell rather than an hour. The verification store and the corrections log already exist.

**Different from the roadmap.** B4 plans volunteer native-language reviewers "tracked in the admin". That is invisible and unmeasured. Make it a measured study with named people.

**Feasibility.** No AI cost. About 35 hours per reviewer. The currency academics accept is co-authorship on the dataset paper (see Signature), or a modest fee. This is the one move that needs people from outside.

**Effort:** M. **Credibility risk:** the numbers may be unflattering for some questions (the internal blind check already found 91 % on four laws). Publish them anyway; a known 91 % beats an unknown 98 %. Never write "peer-reviewed" for this (content rule 3); write "checked by".

## Move 2: Add time, by coding earlier versions of the same laws

**What a user sees.** Every cell gets a history strip: draft, adopted text, amended text, each with its own quotation. Example: EU AI Act serious-incident reporting in the 2021 proposal, the 2024 Regulation, and after amending Regulation (EU) 2026/1744. A "What changed in the text" view per law shows the questions whose answer moved (for example "Present" to "Partly"). Colorado SB 24-205 and its narrower 2026 successor, and California SB 1047 (vetoed) next to what followed, are obvious first cases.

**Why experts value it.** The live question of 2025–26 is whether AI rules are being narrowed before they apply. Today people answer it with anecdotes. Text-comparison tools exist (the FLI AI Act explorer; CLaiRK compares documents), but none that I know of holds versions against one fixed question list across jurisdictions, which is what makes change countable.

**Why you.** The pipeline (code, quote check, re-code) and saved official texts exist; earlier versions are public. Roadmap B2 covers application dates only, not earlier texts.

**Feasibility.** One-off back-coding of roughly 40–60 texts, then only when a law is amended. Coding cost per text looked small in the batch reports, but I could not verify a per-text figure. Review load is the real limit: add about 2 hours per month.

**Effort:** M to L. **Credibility risk:** never label a change "weakened" or "strengthened"; show the two values and the two quotations and let the reader judge. Bills that failed must be marked as never law.

## Move 3: Duties on the state: did governments meet their own deadlines?

**What a user sees.** A table per law of the duties the law places on government itself, each with its deadline and status: authority designated, guidance issued, sandbox opened, register published, implementing rules adopted. Status reads "Done on [date], source" or "No official notice found as of [date]". This is your Commitments vs Delivery method applied to governments.

**Why experts value it.** It is the missing "so what": a law whose regulator was never named is paper. Many EU Member States missed the 2 August 2025 date for designating AI Act authorities. Partial lists exist for the EU (FLI's national implementation page, IAPP's directory, the Commission's own pages); I know of nothing comparable across the EU, US states, Korea, Japan and China.

**Different from the roadmap.** A3's gap view counts duties with no enforcer. This adds deadlines and dated evidence of delivery, so it becomes a time series, and it treats states and companies with the same yardstick, which protects your neutrality.

**Feasibility.** Needs about six new codebook questions ("duty on the state, with deadline"), coded from texts you already hold, plus a monthly look at official gazettes. About 1–2 hours of review per month.

**Effort:** M. **Credibility risk:** absence is hard to prove. Use only "no official notice found", list where you looked, and offer governments a visible correction route. Check each deadline against the consolidated text; the 2026 EU amendment may have moved some, and I have not verified which.

## Move 4: Publish the matrix as an open test set, and invite people to break it

**What a user sees.** A "Test the matrix" page: the official texts, the questions, and the human-checked answers from Move 1 as a download, with a standing invitation to report any answer that is wrong. Each accepted challenge is credited by name in the corrections log. Add a comparison against a human-coded outside source: AGORA documents that overlap with yours, with the agreement rate shown.

**Why experts value it.** Legal-AI researchers need test sets with quoted evidence in several languages (LegalBench and CUAD are the cited ones; both are English and mostly contracts). Every team that runs a model against your set is unpaid verification of your data. It also answers "independent check" honestly: the checkers are outsiders.

**Feasibility.** Almost free once Move 1 exists; no AI cost. Check AGORA's licence before publishing any of its content; report only agreement figures. **Effort:** S. **Credibility risk:** low, provided the set is the human-checked cells only. Publishing AI-only answers as a "gold standard" would be the opposite of credible.

## Grade impact

My estimates, not measurements. The roadmap alone plausibly gets you to about 8.7.

| Dimension | Now | After roadmap | With these moves | Driven by |
|---|---|---|---|---|
| Trust and verification | 7 | 7.5 | 9.5 | Move 1, Move 4 |
| Named expertise | 3 | 4 | 8.5 | Move 1 (editors, co-authors) |
| Longitudinal data | 4 | 5 | 9 | Move 2, Move 3 |
| Analytical depth ("so what") | 5 | 8 | 9 | Move 2, Move 3 |
| Non-English coverage | 5 | 6.5 | 8 | Move 1 (weighted sample, native editors) |
| Research usability and citation | 6 | 9 | 9.5 | Signature, Move 4 |
| Uniqueness | 7 | 9 | 9.5 | Moves 2 and 3 together |

If you can do only one, do Move 1. Without it, I would not grade the platform above 9 whatever else is built.

## What not to do

1. **Scores, indices or rankings**, including a "strictness" figure derived from the matrix. Publish the facts; let others build the index and cite you.
2. **A breadth race.** regulations.ai lists 1,186 instruments. Thirty laws with a known error rate outrank a thousand without one.
3. **An advisory board of names who do no reading.** Experts spot this at once. Name only people attached to specific checked cells.
4. **AI-written analysis presented as findings.** Data notes should stay rule-and-chart based with a person's name on them.
5. **aipolicy's own bias evaluations of models** (listed as "later" in the checklist). It turns a recorder into a judge and strains the firewall in content rule 8.
6. **Incident counts shown as trends.** They measure press attention. The IA review already calls such series artefacts; hold that line.
7. **Predicting which bills will pass, or real-time alerts.** Both fail visibly, and neither is where your edge lies.
8. **Translating the site into more languages before original-language legal review exists.** A German interface over unreviewed Korean law is the wrong order.
9. **Expanding Ask aipolicy beyond quoting cells.** A chat that answers from outside the checked records undoes the method.

## The signature idea: the AI Regulation Panel

Researchers do not cite websites; they cite a table they can put into a regression. The datasets that became references (V-Dem, the Comparative Constitutions Project, the Oxford COVID-19 Government Response Tracker) all have the same shape: place × time × fixed questions, open, versioned, with one paper describing them.

Build that: for each jurisdiction and each quarter since 2016, for each of the 31 questions, is there a binding rule in force, with article and quotation? Moves 1 and 2 supply the accuracy figure and the time dimension. The new step is going from "what this law says" to "what applies in this jurisdiction", which the matrix today explicitly does not claim. That requires listing every relevant instrument for a jurisdiction, so start with 15–20 where that list can be completed and defended (EU, UK, US federal and five states, China, Korea, Japan, Brazil, Canada, India, Singapore), and state the list publicly.

Release it yearly with a DOI and one data paper co-authored with the Move 1 reviewers. The nearest things are not close: the Stanford AI Index counts laws passed, OECD.AI lists policies reported by governments, AGORA codes documents rather than jurisdictions over time, and the Global Index on Responsible AI is a scored expert survey. A text-evidenced panel without scores is, as far as I know, an open gap.

**Effort:** L, mostly the jurisdiction completeness work. **Risk:** claiming a jurisdiction is complete when it is not. Publish the instrument list per jurisdiction and mark each cell "in the instruments listed".

## Order

Move 1 first (start recruiting reviewers now; it has the longest lead time). Move 2 alongside roadmap wave 2. Move 3 with wave 3, since it builds on the law-in-action links. Move 4 once Move 1 is published. The Panel as the first annual release after that.
