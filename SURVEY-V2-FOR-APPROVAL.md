# Report AI Bias — survey v2: wording for your approval

> **Superseded on 16 Nov 2026.** The final form (codebook 3.0.0) is live; its wording is listed in `REGISTRY-WORDING.md`. The survey section below is kept for the record.

Preview: open the Report AI Bias page in the preview and use the dark button at the bottom right ("open draft survey v2"). Every new piece of wording is marked **NEW** on that page.

Nothing below is on the live form yet. The live form keeps its current wording until you approve. If you approve, I will switch the page over and add a dated Changelog entry (rule 7).

## What stays exactly as it is

All existing questions, options, intros, the whistleblower note, the three existing consent sentences and the confirmation screen are kept word for word.

## New questions

### Step 1 — How did you deal with the organisation?

Options: Online form, website or app · Chatbot or automated phone line · In person or by phone with staff · By post or email · Not at all — it happened without my involvement · Don't recall

*Why:* Separates fully automated channels from human-in-the-loop ones; needed to test whether harm concentrates in no-contact processes.

### Step 2 — Were you told that an automated system was used?

Options: Yes — before the decision · Yes — but only afterwards · Only after I asked · No · Don't know

*Why:* Measures compliance with transparency duties (EU AI Act Art. 50 and 86, GDPR Art. 13–15 and 22). Today the form only asks how the person *suspects* AI.

### Step 2 — Were you given reasons for the decision?

Options: Yes — specific reasons about my case · Yes — but only a generic or standard reply · No reasons were given · I asked, and was refused · I didn't ask

*Why:* The right to an explanation (AI Act Art. 86, GDPR Art. 22(3)) is the core recourse question regulators ask about.

### Step 4 — What did the system do, as far as you can tell?

Options: Scored, ranked or rated me · Checked my identity, face or voice · Flagged me as a fraud or risk · Filtered or moderated content · Generated text, images or answers · Don't know

*Why:* Lets analysts group reports by technique (scoring, biometrics, generative) as well as sector — the unit regulators actually regulate.

### Step 5 — Do you share the characteristic(s) you selected?

Options: Yes · No — I was treated as if I did · Not applicable — I'm reporting for someone else · Prefer not to say

*Why:* Distinguishes direct discrimination from discrimination by perception or association — a distinction made in EU equality law.

### Step 5 — What kind of harm was it?

Options: Money lost or extra cost · Lost job, income or opportunity · Lost access to a service or benefit · Health or safety · Stress or emotional harm · Reputation · Legal trouble · Privacy intrusion · None of these

*Why:* Severity alone mixes very different harms; a typology makes the 1–5 score interpretable and comparable across sectors.

### Step 6 — Did you challenge or appeal the decision?

Options: No · I tried, but couldn't find how · Yes — still waiting · Yes — the decision was changed · Yes — the decision stood

*Why:* Recourse outcome (no route / pending / overturned / upheld) is the single most useful indicator of whether redress mechanisms work.

### Step 7 — Do you know of someone in a similar situation who got a different result?

Options: Yes · No · Don't know

*Why:* A comparator is the classic evidence for unequal treatment; it flags the strongest cases for verification.

## New consent options

- aipolicy may share a coded, de-identified version of my answers — never my story or contact details — with vetted university researchers under a data-use agreement.
- aipolicy may quote short passages from my story, with anything identifying removed.

*Why:* the existing research consent covers storing the report. Sharing a coded dataset with university researchers, or quoting the story, are separate purposes under GDPR and need separate, specific consent.

## New interface wording

- draftBanner: “Draft survey v2 — preview for approval. Submissions from this page are test data.”
- contactLabel: “Email address for follow-up”
- contactHint: “Used only for the purposes you tick on this step. Stored encrypted and kept apart from your report.”
- minorNotice: “Because you are under 18, we won't contact you or quote your story. If you can, ask a parent, guardian or adult you trust to help you file.”
- reviewIntro: “Check your answers before you send. Nothing has been sent yet.”
- edit: “Edit”
- notAnswered: “—”
- copy: “Copy reference ID”
- copied: “Copied”
- requiredMark: “*”
- optional: “(optional)”
- stepError: “Some answers on this step need attention:”
- errors.required: “This question needs an answer.”
- errors.storyShort: “Please write at least a sentence or two.”
- errors.email: “Please enter a valid email address, or tick "Submit anonymously".”
- errors.contactNeeded: “To be contacted, add an email address — or untick the options that need contact.”
- review: “Review answers →”

## Other changes (no new wording)

- A 9th step, **Review**, shows all answers with Edit links before sending.
- If you choose to be contacted, an email field appears (it was missing, so contact consent could not work).
- Under-18s cannot be contacted or quoted, and see a short notice.
- Errors appear next to the question after pressing Next, instead of a greyed-out button.
- The order of the “What do you think this was about?” options is shuffled for each person (Unsure stays last), and the order shown is recorded, so the data is not biased towards the first options.

## How the data can be used

Every answer is stored as a stable code (for example `bias_basis = age`), not as text, so wording can change later without breaking the data. Researchers get a de-identified spreadsheet export:

- one row per report, with no story, organisation, contact details, reference ID or exact date (month only);
- small groups (country × age × gender under 5 people) are automatically coarsened;
- university researchers only receive reports whose author ticked the new sharing consent, and every export is logged with its purpose.

The full codebook (data dictionary) is in `api/docs/RESEARCH-DATA.md`.

---

# Website changes for approval

- Header button (top right): “Report AI Bias” → **“AI Policy News”**, opening the new newsroom at /newsroom/. “Report AI Bias — 3 minutes” stays as the main hero button.
- Footer, Resources column: new link “AI Policy News”.
- Hero: the “AIPOLICY ENGINE” panel is now a live phone. It switches between the bias scan and the regulatory scan and still carries “Illustrative preview — not live production data.”
- Download card next to the phone: “The aipolicy app”, “Download the app for free”, “Get up-to-date information for free”, QR code. Download and QR go to aipolicy.ai/get-app/, which sends each phone to its store once the store links are filled in (`iosUrl`, `androidUrl` in app-promo.json).

## Newsroom wording (`site/src/content/newsroom.json`)

- eyebrow: “Newsroom”
- title: “AI Policy News”
- lede: “The latest AI policy developments from official sources — legislation, enforcement, guidance and standards — collected continuously and linked to the original.”
- method: “Headlines are collected automatically from official feeds and link to the original publisher. aipolicy does not edit or endorse them; inclusion is not analysis.”
- specimen: “Specimen layout — not live news. Headlines appear here as soon as the newsroom feed is connected.”
- empty: “No headlines match these filters yet.”
- error: “We could not load the news right now. Please try again shortly.”
- Filter labels: EU · UK · US · Switzerland · International | Legislation · Enforcement · Guidance · Standards · Rights & fairness

No headlines are invented. Until the news collector is connected, the newsroom shows a specimen layout with grey placeholder bars, labelled “Specimen”.

# App wording for approval

- Tabs: Home · AI Bias · AI News · AI Hub · More (centre button = aipolicy mark → AI News)
- Screen titles: “AI Bias”, “AI News”, “AI Hub”, “Experiments”, “More”
- AI News, experiment card: “Experiments” / “Take part as a respondent” / “Short games and surveys on how people experience automated decisions. Your answers help research on fair AI.” / “Participate” (opens the Experiments screen, which is empty until the experiments are designed)
- More screen group titles: “The institute” · “Resources” · “Privacy & legal”
- Offline notice: “You're offline. Pages you've opened are still available; reports can't be sent until you're back online.”

**Accounts:** the app shows a sign-in icon and Login / Sign up. Reporting AI bias stays possible without an account, as the form promises. Tell me which features should require an account.

Once approved, the new website wording gets a dated Changelog entry (rule 7).


---

# Final round: changes made on your instruction

- **Vienna removed everywhere** (footer, About, Contact, Imprint, Privacy, press boilerplate, sharing images). Recorded in the Changelog as v1.5.0, dated 14 Nov 2026 (rule 7).
- **Claims fixes** (also in v1.5.0): home intro now says "across the jurisdictions in scope" (rule 2); footer, press boilerplate and home description call the incident registry "in development" (rule 1).
- **Intelligence Hub charts** (website page and the app's AI Hub tab). New wording: “Trends”, “What the corpus shows”, “Sample”, “Sample shapes, not live data. The charts are drawn from the sample documents below and will follow the full corpus as it is published.”, “Documents by year”, “By stage”, “By document type”, “View the numbers as a table”. The charts are drawn from the sample documents and are labelled as sample shapes (rule 5).
- **App**: AI Hub tab opens the Intelligence Hub. The app home is minimal (title, stats, live engine, "Three ways in", the four arms) and no longer has the Report AI Bias button; reporting stays one tap away on the AI Bias tab.


# Business story (v1.5.1, on your instruction)

The four arms are now described as one line of evidence, on the home page, Services, About, the arm pages and in the app: the Registry records what happens to people; Research tests why, with experiments across the jurisdictions in scope; the Intelligence Hub tracks what the law requires; Advisory applies all three for clients, drawing only on what the other arms publish (firewall, rule 8). All wording keeps the pre-launch tense (rule 1) and "jurisdictions in scope" (rule 2). Recorded in the Changelog.
