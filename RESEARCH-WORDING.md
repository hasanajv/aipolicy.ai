# Research (Arm 2): new public wording, 16 Nov 2026

New or changed text on the website's experiments pages and the app's Experiments screen. It is all live in the build; tell me any line to change.
Each study's own title, description, consent, questions and thank-you text are written in the admin panel. The five templates come with drafts (`api/src/experiments/templates.ts`); they appear publicly only once a study is launched.

## Taking part (`site/src/content/experiment-runner.json`)

- liveEyebrow: “Open now”
- minutes: “About {n} min”
- takePart: “Take part”
- agree: “I agree — start”
- back: “Back”
- next: “Next”
- submit: “Submit my answers”
- required: “Please answer this question to continue.”
- optional: “optional”
- progress: “Question {i} of {n}”
- sending: “Sending…”
- thanks: “Thank you”
- again: “Back to experiments”
- error: “Your answers could not be sent. Please check your connection and try again.”
- closed: “This study has just closed. Thank you for your interest.”
- formats.survey: “Survey”
- formats.experiment: “Experiment”
- formats.conjoint: “Choice game”
- formats.cards: “Card game”
- formats.poll: “Quick poll”
- formats.mixed: “Study”
- taken: “{n} people have taken part”
- beFirst: “Be among the first to take part”
- resultsEyebrow: “Results”
- seeResults: “See the results from {n} people”
- full: “This study has all the answers it needs. Thank you for your interest.”
- sorry: “Sorry”
- moveSlider: “Please move the slider to give your answer.”
- notMoved: “not answered yet”
- rankHint: “Use the arrows to put the items in order, most important first.”
- moveUp: “Move {item} up”
- moveDown: “Move {item} down”
- profileA: “Person A”
- profileB: “Person B”
- choose: “Choose {x}”
- choiceOf: “Choice {i} of {n}”
- previousChoice: “← Previous choice”
- cardOf: “Card {i} of {n}”
- previousCard: “← Previous card”
- othersTitle: “How others answered”
- othersN: “{n} people”
- othersMean: “Average answer: {mean} (on a scale from {min} to {max})”
- share: “Share this study”
- copied: “Link copied”
- protocolLink: “Read how this study was planned”
- preregistered: “Pre-registered: the questions, hypotheses and analysis were fixed before the first answer.”
- protocolShort: “See the plan”
- progressLabel: “Progress”
- previewBanner: “Preview — your answers are checked but not saved.”
- previewVersion: “Try a version:”
- previewMissing: “This preview link is not valid, or it has been switched off.”
- previewDone: “Preview finished. In the real study these answers would now be saved.”
- previewFlags: “Quality flags this answer set would get: {flags}.”
- protocol.eyebrow: “Pre-registration”
- protocol.intro: “Before the first answer was collected, the research question, hypotheses and analysis plan were fixed and fingerprinted. Anyone can check that they were not changed afterwards.”
- protocol.question: “Research question”
- protocol.hypotheses: “Hypotheses”
- protocol.plan: “Analysis plan”
- protocol.target: “Planned number of respondents”
- protocol.approved: “Plan fixed on”
- protocol.launched: “Fieldwork started”
- protocol.closed: “Fieldwork ended”
- protocol.fingerprint: “Fingerprint of the plan (SHA-256)”
- protocol.versions: “Versions respondents could see”
- protocol.versionsLater: “What each version showed is published when fieldwork ends, so it cannot influence answers.”
- protocol.status.live: “Open now”
- protocol.status.paused: “Paused”
- protocol.status.closed: “Closed”
- protocol.takePart: “Take part”
- protocol.results: “See the results”
- protocol.notFound: “This pre-registration is not available.”
- results.eyebrow: “Results”
- results.respondents: “{n} respondents”
- results.excluded: “{n} answer sets left out for failing quality checks (speeding, identical answers, attention check).”
- results.suppressed: “Fewer than {k} answers: not shown”
- results.version: “Version”
- results.answered: “{n} answered”
- results.ci: “Bars show the share; lines show the 95% confidence interval.”
- results.meanOf: “Average on a scale from {min} to {max}”
- results.rank: “Average rank (1 = most important)”
- results.rankedFirst: “ranked first by {pct}%”
- results.conjointNote: “Share of profiles with each feature that people chose. 50% means the feature made no difference.”
- results.cardsNote: “Share of cards judged “{label}”, by feature.”
- results.sig: “The difference between versions is statistically significant (p {p}).”
- results.notSig: “The difference between versions is not statistically significant (p {p}).”
- results.protocol: “How this study was planned”
- results.sample: “Respondents chose to take part (a self-selected sample), so results describe them, not the whole population.”
- results.notFound: “These results are not published.”
- results.average: “Average”

---

# Lab v2: new public wording, 16 Nov 2026

All of this is in the build. Tell me any line to change.

## Announcing a new study (`site/src/content/experiment-runner.json` → `promo`)

Pop-up (website and app, once per visitor):
- popupEyebrow: “New study”
- popupBody: “About {n} min · anonymous”
- popupGo: “Take part”
- popupLater: “Not now”
- popupClose: “Close” (screen readers)

News section (website and app):
- newsEyebrow: “New study · aipolicy Research”
- newsGo: “Take part”

Research page block (replaces the “upcoming” card when at least one study is open):
- openEyebrow: “Open now”
- openTitle: “Take part in our research”
- openLede: “Studies you can join today. Each one is anonymous and takes a few minutes; its plan was fixed before the first answer.”
- resultsEyebrow: “Published results”
- seeAll: “All studies”

## New formats (same file)

- story.org / story.person: “Organisation” / “Person” (screen readers, before each chat bubble)
- story.next: “Continue”
- allocation.left: “{n} points left” · allocation.over: “{n} points too many” · allocation.done: “All {n} points shared”
- allocation.reset: “Start again” · allocation.hint: “Use + and − or type a number.”
- maxdiff.most / maxdiff.least: “Most” / “Least” · maxdiff.setOf: “Set {i} of {n}”
- maxdiff.needBoth: “Choose one as most and a different one as least.”
- sort.hint: “Choose a pile for each item.” · sort.placed: “{n} of {m} placed”
- faces (screen readers): “Very negative”, “Negative”, “Neutral”, “Positive”, “Very positive”
- timed: “Go with your first reaction.”

## Pre-registration page (same file → `protocol`)

- amendments: “Changes after approval”
- amendmentsNone: “No changes since the plan was fixed.”
- amendmentLine: “Version {v}, {date}: {reason}” (the reason is written by the team in the admin panel and is public)

## Stop study invitations page (`site/src/content/system-messages.json` → `unsubscribePage`)

- studiesTitle: “Study invitations”
- studiesWorking: “Updating your preferences…”
- studiesDone: “Done. You will no longer receive invitations to take part in studies. You still receive the Weekly Newsletter, and can unsubscribe from it from any issue.”

## Study invitation e-mail (`api/src/experiments/invitations.ts`)

- Subject: “Take part: {study title}”
- “aipolicy Research has opened {a new study / a new experiment / a short game …}: {title}.”
- {the study's public description}
- “It takes about {n} minutes and is anonymous: we do not ask for your name or e-mail address.”
- “Take part: {link}”
- “You receive this because you subscribe to the aipolicy Weekly Newsletter.”
- “Stop study invitations (keep the newsletter): {link}” · “Unsubscribe from everything: {link}”

## Changelog (`site/src/content/changelog.json`)

New entry v1.8.0 (16 Nov 2026), in pre-launch tense: see the file. Please approve or edit.

## ⚠ Your decision: consent for study invitations

Every confirmed newsletter subscriber currently receives study invitations unless they switch them off
(`subscriptions.study_invites` defaults to yes). The newsletter sign-up text does not mention study invitations yet.
Before the first invitation is sent, choose one:

1. **Add one line to the sign-up form and confirmation e-mail** (recommended), e.g. “Occasionally we also invite
   subscribers to take part in a study; you can switch this off in any e-mail.” — I have not changed the sign-up copy.
2. **Ask existing subscribers first**: change the default to *no* and add a “Send me study invitations too” tick box.

Nothing is sent until a study is fully launched with “E-mail study invitation” ticked.
