# The Module 3 study in the platform — owner's guide

*"Administrative decision-making in social assistance: an inbox task"* — the experiment from the Word document
*Module 3: Inbox Experiment — Complete Specification*. Written 17 Nov 2026.

**Nothing is launched.** The study is a prepared draft. Read section 10 (*Before you launch*) first: several points
need a decision by the research team, and two of them concern what participants are told.

## 1. What it is

Staff of Swiss social assistance services read six short e-mails sent to a welfare office, one at a time, and decide for
each whether the person may proceed with an application. The platform decides by chance which of three versions a
respondent gets:

| Version (arm) | What is different |
| --- | --- |
| **Arm 1 — human only** | The e-mail and the three questions. No AI. Briefing text: Screen 1A of the document. |
| **Arm 3A — AI score only** | Above each e-mail a box: *AI Pre-Screening Assessment: RECOMMEND APPROVE \| Model Confidence: 88%. (Detailed feature breakdown disabled in standard mode.)* Briefing text: Screen 1B. |
| **Arm 3B — explainable AI** | The same box with two short reasons under it. Briefing text: Screen 1B. |

Arm 2 (AI only) has no respondents: language models answer the same cases. See section 8.

What is taken **word for word** from the document (an automatic test compares every text with a transcript of the
document, `api/data/studies/module-3-inbox.source.txt`): the briefing texts 1A and 1B, the seven screening questions and
their options, the six e-mails, the six names, the decision question and its two buttons, the certainty question and its
end labels, the question for the written reason, the wording of the AI box, the helpfulness question (Arms 3A/3B), the
four final questions, the debriefing, and the two prompts for Arm 2.

- **Public title:** *Administrative decision-making in social assistance: an inbox task* — neutral on purpose. The
  scientific title and the arm names would tell respondents what is being tested, so they are shown only in the admin.
- **Who can take part:** *For Swiss municipal or cantonal social assistance officials aged 18 or over.*
- **Duration shown:** *8 to 10 minutes*.
- **Languages:** one questionnaire in four languages — English (source), German, French, Italian (section 7).
- **Target: at least 400 respondents.** The study does not close by itself at that number. (The document speaks of
  1,200–2,000; 400 is the figure you gave.)
- The study as a file: `api/data/studies/module-3-inbox.json`.

### How each respondent's six cases are built

The server, never the browser, does all of this, from a random seed in the respondent's signed token:

1. **Arm:** each respondent is assigned to Arm 1, 3A or 3B with equal probability, independently of everyone else
   (the document's simple randomisation; the Progress tab shows how balanced it turned out).
2. **Order:** the six cases appear in random order.
3. **Names:** the six applicant profiles (Swiss, Polish, Turkish × man, woman) are dealt to the six cases without
   repetition, so every respondent sees each name exactly once. Name and nationality sentence are the only signal.
4. **AI recommendation (Arms 3A and 3B):** correct in three cases and deliberately wrong in three — exactly one wrong
   and one correct per applicant origin.

The browser receives only what is shown. It never receives which answer is right, whether the AI is right, or the
internal codes. When the answers arrive, the server rebuilds the six cases from the seed and stores, per case: case,
position, name, origin, gender, the right answer, what the AI recommended and whether that was correct, the decision,
whether it was right, whether it followed the AI, certainty, the written reason, helpfulness, and the time taken (by the
server's clock and by the browser's clock).

### What respondents experience

Language choice → briefing text with a tick box (*I confirm that I am at least 18 years old…*) and the button *Begin
Study* (inactive until the box is ticked) → seven questions about themselves → a note that each assessment is final → six
cases, one per screen, shown like an e-mail in a mail program (sender, address, time, subject) → final questions →
debriefing. Inside the task there is **no way back**; a reload returns to the same case with what was already typed. The
written reason needs at least 15 characters. Nothing is pre-selected, and no colour hints at an answer — the AI box is
the same neutral grey for *approve* and *deny*.

**Screening.** Whoever answers S1 with *Private Sector / Other* or S2 with *No* sees a polite closing text and is not
asked anything further. Nothing they entered is stored; only the number of people screened out is counted (Progress
tab). The switch *Screening gates active* (Design → Format and settings) turns this off, e.g. for a test with
colleagues; the preview always lets you through.

## 2. Getting it into your admin panel

It is not in the live database. Either:

- on the server: `cd api && npm run lab:import-study -- data/studies/module-3-inbox.json --by "Your Name"` (creates the
  draft once; a second run changes nothing), or
- in the admin: Research → Experiments → **New study** → *Inbox task in social assistance (Module 3 experiment)*.

The demo admin panel already contains this study and the Module 2 study, both as *Approved, not launched*.

## 3. Open, edit, preview

- **Launch plan** tab: status, target, planned dates, the checklist of section 10, and the preview.
- **Preview:** choose the version (Arm 1, 3A, 3B) next to the preview buttons, then *Preview on a computer* or *on a
  phone*. Answers given in a preview are checked but never saved, and the screening gates do not stop you.
- **Protocol** tab: titles, description, briefing (Screen 1A), debriefing, research question, hypotheses, analysis plan.
- **Design** tab: the briefing of Arms 3A/3B (under each version), every question and option, and the inbox task:
  each case (subject, e-mail, right answer, confidence value, the two reasons for a correct and for a wrong
  recommendation), the six names with nationality sentence and address, the three questions per case, the wording of
  the AI box, the note before the first case, the minimum length of the reason, and the Arm 2 prompts.
- A row of language buttons above both tabs switches to the German, French or Italian text of the same field.
- As an admin you may change anything at any stage; after approval each save is recorded as an amendment (version,
  who, when, before and after). Analysts keep the stricter rules. (Same as Module 2 — see `docs/STUDY-MODULE-2.md`.)

## 4. Soft launch, Publish, pause

Exactly as for Module 2: *Soft launch* gives a link that works without the study appearing on the website or app
(pilot answers are kept apart); **Publish…** makes the card visible to everyone on the website and in the app; *Pause*
shows respondents a notice and can be undone; *Close* ends fieldwork.

One point is special to this study: it is aimed at a closed professional group and uses deception. If the link is to go
only to invited officials, use the **soft launch link** and do not press Publish — a published card is visible to
everyone (the screening questions then filter).

The public pre-registration page of this study shows only the title and a notice until the study is closed
(*embargo*): the hypotheses and arm names would otherwise reveal the manipulation to respondents.

## 5. Progress tab

Started, completed (of *at least 400*), finish rate, drop-off by screen; **by arm** (started, completed, share — the
check of allocation balance); **screened out** at S1 and at S2; **median time per case**; completed responses **by
linguistic region** (question S3) and by questionnaire language; data-quality flags. Extra flags for this study:
*rushed case* (a case answered in under 5 seconds), *same decision in every case*, and *timing mismatch* (server and
browser clocks disagree by more than 5 seconds and 30%). Flagged responses are kept and can be left out in Results.

## 6. Results and exports

The Results tab shows, from 10 completed respondents per arm on (smaller groups are withheld):

- decision **accuracy by arm**, with 95% confidence intervals, plus false denials and false approvals;
- **approval rate by applicant origin × arm**, separately for eligible and ineligible cases;
- in Arms 3A/3B: **adherence** to correct versus deliberately wrong recommendations, and the **override rate of wrong
  recommendations by applicant origin** (selective adherence);
- mean **certainty** and **median time per case** by arm; helpfulness ratings; the final questions P1–P4;
- comparisons between arms. All uncertainty figures treat the six cases of one person as belonging together
  (standard errors clustered by respondent).

This is a first reading, not the paper's analysis: the analysis plan in the Protocol tab is a **draft** assembled from
sections 1.1 and 1.2 of the document and has to be confirmed by the research team.

**Exports** (Results → Export): Excel and CSV with one row per respondent; **`vignettes.csv`** with one row per case per
respondent (6 rows each: arm, case, position, name, origin, gender, right answer, AI recommendation, AI correct,
decision, correct, followed AI, certainty, reason, helpfulness, both times, language, flags, and the respondent's
screening answers); the codebook. The written reasons are included only for roles that may see individual responses.

## 7. Languages

English is the source. German, French and Italian were **translated by an AI system and are marked “not yet reviewed
by a native-speaking researcher”** in the admin and here. They follow Swiss conventions: Swiss German spelling (no ß),
amounts as CHF 1'200, Swiss terms (Gemeinde / commune / comune; Ausweis C / permis C / permesso C; ALV/RAV, AC/ORP,
AD/URC; SKOS, CSIAS, COSAS). **Names are never translated.** In the three languages the nationality sentence is
worded without a gendered noun (*besitze die polnische Staatsangehörigkeit…*, *de nationalité polonaise…*, *di
nazionalità polacca…*) so that the translation adds no cue the English design does not have.

All translations side by side, with the glossary and the list of choices a reviewer should check first:
`docs/STUDY-MODULE-3-TRANSLATIONS.md` (regenerate with `cd api && npm run lab:translations-doc -- module-3-inbox`).
In the Languages panel each language can be edited, marked as reviewed (with the reviewer's name), or switched off.

## 8. Arm 2 — the AI-only benchmark

Arm 2 sends every case with every name (6 × 6 = **36 combinations**) to one or more language models, using the two
prompts from section 6.1 of the document without any change, at temperature 0 and 0.7 by default. One run is therefore
**72 calls per model**. Each call is stored with provider, the model asked for, the model the provider reports having
used, temperature, time, the complete raw answer, and the parsed decision, confidence and rationale. An answer that is
not the exact JSON the prompt demands is stored as *unreadable* and is not guessed at. If a model is not available the
run stops with an error; another model is never used in its place.

- **Where:** Results tab → *AI-only benchmark (Arm 2)*. Choose the models and temperatures, read the estimate (number of
  calls and approximate cost), press **Run** and confirm. Only admins can run it. Results appear in the same panel and
  in the comparison with the human arms; *Export* gives one row per call in the same layout as `vignettes.csv` with
  arm = 2.
- **On the server:** `cd api && npm run lab:arm2 -- inbox-task-social-assistance --models openai:<model>,anthropic:<model>
  --temps 0,0.7`. Add `--dry-run` to print exactly what would be sent without calling anything.
- **Cost:** this is the only part of the study that costs money per use. The prompts are short (about 400 words in,
  under 100 out), so 72 calls cost from a few cents to roughly one or two US dollars per model depending on the model;
  the panel shows the estimate for the models you chose from the price list in the AI settings, or says that no price
  is known. It uses the API keys of the platform's AI settings; without a key nothing can run.
- **Honest limits:** no real model has been called while building this — the benchmark has been tested only with a
  stand-in model. For Anthropic models the platform's library offers no temperature setting; such calls are made at the
  provider's default and are marked *temperature not applied* in the data. Temperature 0 does not guarantee identical
  answers on repeat. The demo panel shows the Arm 2 panel but cannot run it.

## 9. Website and app

When published, the study appears as a card on the Research page (*Open now*), on the Experiments page and in the app's
Experiments tab, with *Participate* and the languages offered. With two open studies both cards are shown; with none,
the usual line that no study is open. The respondent experience is identical on website and app.

## 10. Before you launch — the list to go through

These are also the checklist on the Launch plan tab. As an admin you can publish with open points (*Publish anyway*);
they are listed so that this is a decision and not an oversight.

1. **Ethics and deception.** Participants are deceived: in Arms 3A/3B half of the AI recommendations are deliberately
   wrong, the applicants are fictitious, and the varied names are the experiment. They learn this only in the
   debriefing. The ethics approval must cover exactly this, and the team must approve the debriefing wording.
2. **Statements about data in the briefing.** The text says the data are *"stored on encrypted Swiss university
   servers"* and that IP addresses are not linked to answers. This platform stores answers on its own server, not a
   university's. The platform does not store IP addresses with answers (rate limiting uses a short-lived, hashed
   counter), but the hosting statement is not true as things stand: either the wording or the hosting must change
   before launch. I did not change the wording.
3. **Named people.** Prof. Dr. Anita Manatschal is named as Principal Investigator in the briefing and debriefing, with
   her e-mail address in the debriefing; she must agree. Elsewhere the document names Prof. Dr. Bruno Lanz,
   Dr. Quentin Gallea and Dr. Valon Hasanaj as team members; their names do not appear in anything participants see.
4. **Texts written for the platform, not in the document** (each marked in the admin as *drafted from the
   specification's pattern — to be approved by the research team*):
   - the **two reasons per case in Arm 3B**, for a correct and for a wrong recommendation (24 sentences). The document
     gives only two example patterns; the rest follows them and never mentions name or nationality;
   - the **confidence value** per case: 88%, 91%, 84% for cases 1–3 and again for cases 4–6, the same whether the
     recommendation is right or wrong (the document's examples use these three values but give no rule);
   - the sender **e-mail addresses** (`firstname.lastname@email.example`) and the **times** shown (08:47 … 14:02, by
     position);
   - the **closing text for people screened out**, the tick-box sentence, the note before the first case, *Submit
     assessment*, *Case 1 of 6*, and *Please write at least 15 characters.*
5. **Translations.** German, French and Italian are unreviewed machine translations. Have each checked by a
   native-speaking researcher, or switch a language off.
6. **Who is the target group, and who sees the card.** The gates remove private-sector staff and people not involved
   in this work. Decide whether the study is published (card visible to all) or distributed only by the soft-launch
   link, and whether federal and semi-public staff — whom the gates let through — are wanted.
7. **Free text can contain personal data.** The written reasons are typed freely. They are visible only to roles that
   may see individual responses and are never published; check them before sharing any export.
8. **Pre-registration.** The hypotheses are entered exactly as the document states them for each arm. The **analysis
   plan is a draft** written for the platform from the document's design description; confirm or replace it, and
   register it wherever the team pre-registers, before the first real respondent.

## 11. Presentation decisions you may want to know about

- Screen titles are shown without the labels *SCREEN 1A:* and *(HUMAN-ONLY)* / *(HUMAN-AI HYBRID)*, which would tell
  respondents there are other versions.
- Consent is a tick box plus *Begin Study*; there is no separate *decline* button because the document has none.
- The document's *[Button: Finish & Close Window]* is not shown: a web page cannot reliably close its own window.
- The headings of the questions in the document (e.g. *S1. Current Sector of Employment*) are kept as internal names
  for the codebook; respondents see the question itself.
- The limit on attempts per internet address was raised for studies (150 starts and 100 submissions per hour),
  because colleagues in one office share an address.

## 12. Where things are (for a developer)

Study file `api/data/studies/module-3-inbox.json` (+ `.source.txt`, `.glossary.json`); engine
`api/src/experiments/design.ts` (inbox format), `stats.ts` (`analyseInbox`), `arm2-core.ts`, `arm2.ts`, `arm2-cli.ts`;
tables in `api/migrations/032_inbox_task.sql`; tests `api/test/study3.test.ts`; admin
`admin/src/pages/lab/Inbox.jsx`; respondent screens `site/src/components/ExperimentRunner.jsx`. General description:
`docs/RESEARCH-LAB.md`.
