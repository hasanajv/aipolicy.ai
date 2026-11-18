# The Module 2 study in the platform — owner's guide

*"AI tools in welfare offices: which would you choose?"* — the paired conjoint survey experiment from the Word
document *Module 2: Cross-Country Conjoint Survey Experiment Design*. Written 17 Nov 2026; updated the same day for: six languages, a target of at least 1,500, “Publish”, and full freedom for admins.

## 1. What it is

The study is a prepared **draft** in the Research Lab (Admin → Research → Experiments). Nothing is launched. It contains,
word for word from the document:

| Part | What respondents see |
| --- | --- |
| Consent | The informed-consent text, then two buttons: *I agree to participate (Proceed to Survey)* / *I do not agree (Exit Survey)* |
| About you | 6 questions: age band, gender, country, sector, duties (only for Public or Semi-public sector), years of experience |
| Comparing tools | The scenario text, then 6 choices between **Tool A** and **Tool B**, each described by 5 features with 2 levels |
| Questions A–D | 9 questions: a case card with a five-position track, three option cards, three 1–7 scales, a grid of four characteristics rated 1–5, a frequency track with *Prefer not to answer* set apart, four "select all that apply" cards, one four-option question |
| Debriefing | The debriefing text, exactly as written |

- Public title: *AI tools in welfare offices: which would you choose?* Scientific title (admin and pre-registration page):
  *Artificial Intelligence and Bureaucrats: Examining Discrimination against Migrants in European Welfare Systems*.
- Who can take part: *For people aged 18 or over who work in public administration or welfare services.* Nobody is screened
  out: sector, duties and country are recorded and the analysis filters.
- Duration shown: *8 to 10 minutes*.
- **One questionnaire in six languages**: English (source), German, French, Italian, Swedish, Estonian. One study, one link,
  one set of question codes, one dataset — see section 9.
- **Target: at least 1,500 respondents.** The study does *not* close by itself at that number (section 4).
- The study as a file: `api/data/studies/module-2-conjoint.json` (a transcript of the Word document is next to it, and an
  automatic test checks every question, option, scale label and paragraph against that transcript).

**How the choices are drawn.** For every tool in every choice, each feature's level is drawn independently, 50/50. If the
two tools come out identical in all five features, Tool B is drawn again (the Lab's standing rule). The **order of the
features** is drawn once per respondent and stays the same in all six of their choices. For every choice the platform stores
both tools, the feature order, which tool was chosen and how long it took.

**What "illustrated" means here.** Only the look: simple line pictograms, cards, tracks and segmented scales in the site's
paper, ink and red. No faces, stars or colours that could suggest a "right" answer; the number of scale points and every
label are unchanged; nothing is pre-selected; there is no time pressure.

## 2. Getting it into your admin panel

It is not in the live database yet. Either:

- on the server: `cd api && npm run lab:import-study -- data/studies/module-2-conjoint.json --by "Your Name"` — creates the
  draft if it does not exist; run twice, the second time it says *already exists* and changes nothing. A draft imported
  before the translations existed (English only) is refreshed with `--update-draft` (only while it is still a draft with
  no responses; see RESEARCH-LAB.md); or
- in the admin: Research → Experiments → **New study** → *AI tools in welfare offices (Module 2 conjoint study)*.

## 3. Open, edit, preview

Open the study. You land on **Launch plan**: where the study stands, the plan, and the pre-launch checks.

- **Edit texts:** *Protocol* tab (title, description, consent, debriefing, research question, hypotheses, analysis plan) and
  *Design* tab (every question, option, scale label, the features and levels; the consent buttons are under *Format and
  settings*). A row of language buttons above both tabs switches to any translation.
- **As an admin you have full freedom at every stage** — draft, in review, approved, pilot, published, paused, closed.
  Nothing is locked and there is one ordinary *Save*. What the platform does silently after approval: each save is recorded
  as an **amendment** — the protocol version goes up, the fingerprint is recomputed (the old one is kept), and the History
  shows who, when, which fields, and the wording before and after. Every answer keeps the version it was given under, and
  Results can be filtered by version. If you change what respondents are asked after answers exist, the save bar says so
  (*“This changes what respondents see…”*); Save stays available. One technical limit: a question that already has answers
  cannot change its *type* (delete it and add a new one instead).
- People with the **analyst** role keep the stricter rules: drafts only, *Edit* with a public reason after approval, no
  self-approval, and the checklist must be ticked.
- **Preview:** *Preview on a computer* / *Preview on a phone* (on the Launch plan and Design tabs) open the study exactly as
  respondents see it. Preview answers are checked but never saved.
- **Before review you must write the hypotheses.** The document has none, so the field is empty and the panel will say
  *Missing: Hypotheses*. The research question and the analysis plan are filled with drafts (marked as such) for the
  project team to confirm or replace.

## 4. From draft to launch

1. **Send for review**, then **Approve**. As admin you may approve your own study; the panel then says *Recommended:
   have a second person review before publishing* and notes it in the History. Approval fingerprints the protocol.
2. **Plan** (Launch plan tab): planned soft-launch, full-launch and close dates; *Announce as upcoming*. **Dates are plans,
   not automation — nothing launches, pauses or closes by itself on a date.** The one automatic step: the study closes when
   the target is reached — and that is **switched off for this study**: its target is *at least 1,500*
   (*Close automatically when the target is reached* on the Launch plan; progress reads “x of at least 1,500”). You close it.
3. **Go through the five confirmations** under *Only you can confirm these* (section 8). Each tick records your name and
   the date. For an admin they advise and do not block: with boxes unticked the dialog warns and the button reads
   *Publish anyway* (recorded in the History). For analysts they still block.
4. **Soft launch…** → confirm. A pilot: only people who have the link (Preview & share → Main link) can take part; it is
   not listed anywhere. Pilot answers are marked and kept apart.
5. **Publish…** (from a pilot: **Publish to everyone…**) → confirm. “Publish” is the full launch. After publishing, the
   study appears on the website’s Research page and in the app’s Experiments tab, and anyone eligible can take part. The
   study page then shows *Published — visible on the website and in the app* with the public link. (In the demo panel a
   note explains that the demo’s website copy does not change.)
6. **Pause** (one click): the public pages say the study is paused and nobody can start; someone in the middle can finish
   after **Resume**. **Close** ends it (results and exports stay); an admin can **Reopen** a closed study — it comes
   back paused.

## 5. Progress and results

- **Progress** tab: started, completed, finish rate, refusals (a count only), median time (in rough bands — exact times are
  not stored), planned dates, **drop-off by screen**, responses **by country and sector**, pace per day, target, where
  respondents came from, and quality flags: *too fast*, *same answer everywhere* (the 1–5 grid), *same side in every choice*
  (Tool A or Tool B six times). Flagged answers are never deleted; Results can be shown with or without them.
- **Results** tab: for the choice tasks, the effect of each feature (AMCE, percentage points, 95% confidence intervals,
  standard errors clustered by respondent) with marginal means beside it — **shown only from 10 respondents on**
  (`REGISTRY_CELL_MIN`); below that the page says so. Distributions for every other question.
- **Exports** (Results tab): Excel (everything, with a codebook sheet) · *CSV: respondents* (one row each) · *CSV: choice
  tasks* (12 rows per respondent: 6 tasks × 2 tools, with levels, feature order, choice and time) · *Codebook*.

## 6. On the website and in the app

| Stage | Research page (`/research/`) · Experiments page · app Experiments tab |
| --- | --- |
| Draft / approved, not announced | Nothing. The line *No study is open at the moment.* |
| *Announce as upcoming* ticked | Listed under **Upcoming**: title, description, who can take part, duration, *Opens <planned full-launch date>*. No button. The questions are never sent to the browser. |
| Soft launch | Still link-only (and still "Upcoming" if announced). |
| Published (full launch) | Research page (`/research/`): under **Open now** with a **Participate** button. Experiments page (`/experiments/`) and the app’s **Experiments tab** (the centre tab): listed with *Take part*. The app’s own Research page shows the same block. It does **not** appear on the website or app home screens unless you tick the pop-up or the news item when publishing. The first screen is the language chooser, then consent; the debriefing comes last. |
| Paused | Listed as paused, no button; the study's link says it is paused. |

The top block of the Research page was made more compact (spacing and illustration size only; its text was not changed) so
the Experiments block is on the first screen. If someone reloads the page mid-study, they continue where they were (kept in
that browser tab only, cleared on submit).

## 7. Choices made where the document was open

- Item names such as *Black-Box Skepticism* or *Deservingness Criteria Ranking* are **not shown to respondents** (they
  would prime answers); they are the variable names in the codebook. Block titles are replaced by neutral labels
  (*Questions A* … *D*) in the progress indicator.
- Age uses the document's categories (18–29 … 60+), not a number field.
- The feature names are shown without the table's numbering ("1. Transparency" → "Transparency"), since their order is random.
- The scenario text is one screen; each choice repeats its last sentence (*For each pair, please indicate …*) as the instruction.
- *Select all that apply* may be left empty (the document offers no "none of these"); all other questions must be answered.
  Whether sensitive questions should be skippable is an ethics decision for the project team.
- The message after *I do not agree* is not in the document; it is plain and editable (Design → Format and settings).
- The 8-minute lower bound is used for the "too fast" flag (under a third of it: 160 seconds).

## 8. Before you launch — your responsibility

1. **Data-protection statements must be made true.** The debriefing says responses are *stored securely under the data
   governance rules of the University of Neuchâtel*; the consent promises anonymisation *in compliance with the GDPR and
   institutional data protection guidelines* and *open-access research repositories*. **This platform stores the answers
   on its own server.** Reconcile this with the University (an agreement, a transfer process) or amend the texts — before
   any real respondent, the pilot included.
2. **Ethics approval** (or a written statement that none is needed) for a study on this topic with public-sector staff.
3. **Prof. Dr. Anita Manatschal's consent** to be named as project leader and contact. No contact address is given in the
   document; consider whether one is needed.
4. **Hypotheses and analysis plan** — confirmed by the project team; the hypotheses are empty and the analysis plan is a draft. The target is at least 1,500 respondents.
5. **The five translations are machine translations that no native-speaking researcher has reviewed.** They are all
   switched on, as requested, and the pre-launch checks warn about each one. Forward–back translation or expert review is
   standard before fielding in several countries; un-reviewed wording differences between languages can look like country
   differences in the results. See section 9.
6. **Pilot first** (soft launch) and read the pilot answers and timings before the full launch.
7. A second reviewer is no longer required for an admin, but it is still recommended for a study of this weight.
8. The platform counts starts, refusals and screens reached anonymously and stores no IP address, but the consent says
   *completely anonymized*: check that the combination of country, sector, age band and experience in small offices is
   acceptable for publication in an open repository.

## 9. Languages

- **What respondents see.** The very first screen, before the consent text, is a language chooser: *English · Deutsch ·
  Français · Italiano · Svenska · Eesti*. The browser's language is preselected only if the study is offered in it; a link
  may carry `&lang=de` to preselect. The language can be changed on that screen and until the first answer is given — not
  afterwards. The runner's own words (Next, Back, “Choice 3 of 6”, error and pause messages, the preview banner) are
  translated too.
- **What is stored.** The same codes in every language; each response also records its language. *Progress* shows responses
  by language; *Results* can be filtered by language; the respondent file, the task file, the Excel export and the codebook
  carry a `language` column.
- **Languages panel** (Launch plan tab): per language — complete or how many texts are missing, the review status, *Offer
  to respondents* (on/off), *Mark as reviewed by <your name>* (recorded in the History). A language with gaps is never
  offered, whatever the switch says.
- **Editing.** Protocol and Design tabs → language buttons → source text on the left, translation on the right. If you
  change an English text, its translations are kept and marked *source changed — check translation*.
- **For reviewers without the admin:** `docs/STUDY-MODULE-2-TRANSLATIONS.md` has every text side by side in all six
  languages, the glossary and the list of terms to look at first. Regenerate it with `npm run lab:translations-doc` in `api/`.
- Translation edits are logged in the History but are not protocol versions; if a translation is corrected during
  fieldwork, note the date for the analysis.
