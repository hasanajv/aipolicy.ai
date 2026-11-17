# The Module 2 study in the platform — owner's guide

*"AI tools in welfare offices: which would you choose?"* — the paired conjoint survey experiment from the Word
document *Module 2: Cross-Country Conjoint Survey Experiment Design*. Written 17 Nov 2026.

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
- Duration shown: *8 to 10 minutes*. Language: English only.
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
  draft if it does not exist; run twice, the second time it says *already exists* and changes nothing; or
- in the admin: Research → Experiments → **New study** → *AI tools in welfare offices (Module 2 conjoint study)*.

## 3. Open, edit, preview

Open the study. You land on **Launch plan**: where the study stands, the plan, and the pre-launch checks.

- **Edit texts:** *Protocol* tab (title, description, consent, debriefing, research question, hypotheses, analysis plan) and
  *Design* tab (every question, option, scale label, the features and levels; the consent buttons are under *Format and
  settings*). Free while it is a draft. **After approval any edit is an amendment**: press *Edit*, give a reason, and it is
  saved as a new protocol version that is public on the pre-registration page.
- **Preview:** *Preview on a computer* / *Preview on a phone* (on the Launch plan and Design tabs) open the study exactly as
  respondents see it. Preview answers are checked but never saved.
- **Before review you must write the hypotheses.** The document has none, so the field is empty and the panel will say
  *Missing: Hypotheses*. The research question and the analysis plan are filled with drafts (marked as such) for the
  project team to confirm or replace.

## 4. From draft to launch

1. **Send for review.** A **second person** approves it (the person who sent it cannot). Approval locks and fingerprints
   the protocol.
2. **Plan** (Launch plan tab): planned soft-launch, full-launch and close dates; *Announce as upcoming*. **Dates are plans,
   not automation — nothing launches, pauses or closes by itself on a date.** The one automatic step: the study closes when
   the target number of responses is reached (400 is a placeholder; change it before review).
3. **Tick the five confirmations** under *Only you can confirm these* (section 8). Until all are ticked the platform
   refuses any launch, pilot included. Each tick records your name and the date.
4. **Soft launch…** → confirm. A pilot: only people who have the link (Preview & share → Main link) can take part; it is
   not listed anywhere. Pilot answers are marked and kept apart.
5. **Go to full launch…** → confirm (choose whether to keep or delete the pilot answers, and any announcements). The
   study is now listed on the website and in the app, and *Participate* leads to it.
6. **Pause** (one click): the public pages say the study is paused and nobody can start; someone in the middle can finish
   after **Resume**. **Close** ends it for good (results and exports stay).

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
| Full launch | Under **Open now** with a **Participate** button that opens the study: consent first, debriefing last. |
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
4. **Hypotheses, analysis plan, target sample size** — confirmed by the project team; the first is empty, the other two are drafts/placeholders.
5. **Translations do not exist.** The study targets Switzerland, Austria, Sweden and Estonia and is in English only.
   Nothing was machine-translated. The platform currently has one language per study.
6. **Pilot first** (soft launch) and read the pilot answers and timings before the full launch.
7. A **second person** with an admin or analyst account is needed for approval.
8. The platform counts starts, refusals and screens reached anonymously and stores no IP address, but the consent says
   *completely anonymized*: check that the combination of country, sector, age band and experience in small offices is
   acceptable for publication in an open repository.
