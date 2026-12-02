# Admin panel: usability review, 2 December 2026

A review of the admin panel (the Preact app in `admin/`) from the owner's point of view: someone who runs the platform
through the panel every day, is not an engineer, and sometimes approves things from a phone. The demo build was walked at
1440 and 1366 pixels wide (laptop) and at 390 (phone). Every screen in the menu, with every tab and tool, was opened by a
script: 342 screens at 1366 and the same set at 390. The website and app (`site/`) were not touched.

Admin labels are internal, so this note lists the main wording changes rather than marking them DRAFT.

## What we found

**The first page did not answer the first questions.** "Today" listed what waits for you, but not the things the owner
checks first: how many approvals are waiting, how many matrix answers and duties need a person, what AI has cost this
month, whether AI is switched on, and how many free Ask aipolicy questions were used today. You had to open four
different screens to find out. The urgent list also ran to eleven rows before the figures.

**Some screens looked unfinished because their styles were missing.** Several screens used CSS classes that nothing
styled:

- tables written as `class="table"`, used on Duties on the state, the Provision Matrix and Corrections. They had no
  padding, no header row and squeezed columns;
- the blue explanation boxes (`.note`);
- card bodies (`.card__body`), which left text against the card edge in AI & automation, the Monthly cycle and Schedules;
- sub-headings (`.h2`);
- plain inputs, which appeared as browser-default boxes on Ask aipolicy usage and the AI switch.

**Jargon on the review screens.** For example:

- Provision Matrix history: "Text watch", "Differs / Carried forward / Back-coding", "Open the diff view";
- Duties on the state: "Leads", "As-of renewals", "Load the coded release", "Public API: on", and "Precision 0.966";
- Ask aipolicy usage: "Allocation (the lower of the two)", "in flight", and "operational ledger, share manual";
- Update approvals: raw states such as "candidate" and "pending".

**Important actions without a confirmation, or with a poor one:**

- **Switching AI on** used the browser's own prompt box, and **pausing AI** happened on a single click.
- **Changing a team member's role** applied as soon as you picked from the list, and signed that person out.
- **Duties on the state:**
  - "Approve all after reading a sample" approved every renewal at once, with no check that a sample had been read;
  - "Reject" on a status change rejected straight away, with a fixed reason;
  - "Load the coded release" ran with no explanation.
- **The daily cap on free Ask questions** saved on Enter, with no summary of the change.
- **The Provision Matrix public history** showed two buttons ("switch on" and "switch off") and did not say which state
  it was in.

**A real bug in the Provision Matrix review queue.** Before you can approve the "carried over" answers all at once, you
must open five answers drawn at random. Opening one switched to the Compare tab. That reset the list of answers already
opened, so the "Approve all" button could never unlock.

**Broken or empty screens in the demo:**

- **Crashes.** AI Models and Research Publications showed "This page could not be shown": the sample field lists were
  in a different shape from the real API's.
- **"Could not load".** Ten observatory tracker databases answered "could not load" on their Approvals, Updates and
  Rejected tabs, and their Overview said "not part of your role, or the dataset does not exist". Examples are Safety
  Commitments, AI Risk Register and Public Opinion on AI.
- **Empty Sources tabs.** Most databases showed "No source matches".
- **Misleading empty state.** A database with no records yet said "No records match", which suggests a filter problem.

**Phones:**

- **Section bar.** "More tools" under Law & Standards listed 19 links and filled the whole first screen before the page
  itself.
- **Small tap targets.** Buttons and filter chips were 32 pixels high.
- **Pages that scrolled sideways.** Two pages did: the OECD index (a long label) and Database refreshes (a table without
  a scroll wrapper).
- **Squeezed queue tables.** The review-queue tables were squeezed into narrow columns.

**Feedback and navigation:**

- **Toasts.** Confirmation messages disappeared after 3.8 seconds, error messages included, and could not be closed.
- **Breadcrumbs.** The Provision Matrix history had no crumb of its own.
- **Tab bars.** They could not be used with the arrow keys.

## What we changed

### Today (the overview)

A new **"Today at a glance"** strip at the top. Each tile shows a number, one plain sentence, and a link that opens its
list:

| Tile | Opens |
|---|---|
| Approvals waiting (with the age of the oldest) | Update approvals |
| Matrix answers to review | Provision Matrix history, on its review list |
| Duties on the state to review | Duties on the state, on its review queue |
| News desk: stories waiting for an editor | Story ideas |
| Bias Registry: new reports and unread messages | The case files |
| AI cost this month against the US$40 limit | Cost Control Centre |
| AI switch: On or Off, and what that means | AI & automation |
| Ask aipolicy: free questions today against the daily cap | Ask aipolicy usage |

A tile has a red top when something waits, green when all is clear, amber near a limit and dark when switched off. Each
tile reads the same data as the screen it opens, so the two always agree, and a tile appears only if your role can open
that screen. The urgent list now shows the five most urgent, with "Show all". "At a glance" further down is renamed
"Each area in numbers".

### Plain language and "How this works" boxes

A short "How this works" box now sits at the top of the main review screens: Duties on the state, Provision Matrix
history, Update approvals and Cost Control Centre. It says what the screen is for and what each button does. You can fold
it away, and the panel remembers that in your browser.

Main wording changes:

| Where | Before | Now |
|---|---|---|
| Provision Matrix history, tabs | Text watch · Text versions · Review queue · Diff | Law texts to re-read · Versions of each law · Answers to review (with a count) · Compare |
| Provision Matrix history, kinds of change | Differs · Carried forward · Correction · Back-coding | Answer changed · Unchanged, carried over · Our corrections · Earlier texts (each with one explaining sentence) |
| Provision Matrix history, buttons | No text change… · Register new text version… · Open the diff view | The law's words did not change… · Record a new text of the law… · Compare old and new answers |
| Provision Matrix history, list | `prohibited_practices`, `sample-act-a@2026-amended` | Prohibited practices; Sample AI Act A · text "2026-amended" |
| Duties on the state, review queue | Leads · As-of renewals · Other changes waiting | Possible notices found · Nothing new found: renew the date · Status changes waiting (each with what to do) |
| Duties on the state | Search places · Diff · Candidate | Where we search · Compare · Proposed |
| Duties on the state, overview | Load the coded release · Public API: on · Precision 0.966 · Recommended for a person's read | Add newly coded duties… · Public pages and data: On / Switch off… · Agreement 96.6 % · Worth a person's reading |
| Ask aipolicy usage | Ledger · Allocation (the lower of the two) · Spent / reserved · in flight · Evidence-only answers · Usage per account (pseudonymous) · Requests and refusals | Money for AI answers · Available for AI this month · Spent so far (held for answers being written) · Answers from records · Use per account · Questions not answered, and why |
| Ask aipolicy usage | Derived cap from the budget (with the full arithmetic on screen) | Suggested daily cap, with "How the suggested cap is worked out" folded below |
| News: story ideas | "Candidate stories with the rule-based pre-score…" · Pre · Below pre-score | What the two numbers mean (importance score, confidence in the facts) · First check · Weak items (below the first check) |
| Update approvals | State: candidate / pending / … | Where it stands: new, not yet public / waiting to be checked / … ; "Open" is now a button |
| Toasts after a decision | "1 done", "2 answer version(s): approve" | "1 decision saved", "2 answers approved and published" |

### Confirmations

- **AI switch.** "Switch AI on…" opens a dialog that explains what will start and the spending limits that apply.
  You type "switch AI on" to confirm (as before, the server checks it), and Esc or Cancel closes it. "Pause all AI…"
  asks first and says what keeps working.
- **Team.** Changing a role asks first ("From Editor to Researcher. They are signed out everywhere…"). The list stays
  unchanged until you confirm.
- **Duties on the state:**
  - "Approve all N…" (renewing the date) asks first;
  - rejecting a status change asks for a reason;
  - adding newly coded duties explains that nothing is published;
  - "Unpublish" is shown as a red action.
- **Provision Matrix history.** The public history shows its current state (On or Off) with one switch button and a
  confirmation in plain words.
- **Ask aipolicy.** Changing the daily cap shows "Change the daily cap from 13 to 20?". It warns when the new cap is
  above what the budget suggests, and confirms with a message.

### Bugs fixed

- **Provision Matrix sample.** The five sample answers you have opened are now remembered when you visit Compare and
  come back, so "Approve all carried over" unlocks once all five are read. There is also a "Back to the answers to
  review" link on Compare.
- **Opening a screen on the right tab.** Duties on the state and the Provision Matrix history now open on the tab named
  in the link (for example `#/state-duties?tab=queue`), so a Today tile lands on the review list.
- **Breadcrumb.** The Provision Matrix history now has one: Home › Intelligence Hub › Law & Standards › Provision Matrix ›
  Answer history.

### Look and feel

These keep the public site's drawing language: mono labels, a red rule on figures, paper and ink colours.

- **Missing styles.** Tables, explanation boxes, card bodies, headings, plain inputs and amber pills are now styled like
  the rest of the panel.
- **Ask aipolicy figures.** They use the same figure cards as the Today page.
- **Update approvals.** The selection bar ("N selected · Approve selected · Reject selected") stays in view while you
  scroll.
- **Tables wider than the screen** show a soft shadow at the edge that has more to see.
- **Toasts** stay longer when the message is long or reports an error (4 to 12 seconds), have a close button, and can
  carry one action such as Undo.
- **Tab bars** work with the arrow keys, Home and End.

### Phones

- **"More tools"** folds into one line ("More tools (19) · Duties on the state"). It is open on wide screens and closed
  on phones.
- **Tap targets.** On touch screens, buttons, chips, tabs, tool links and table checkboxes are at least 40 pixels high.
- **Review-queue tables** on Duties on the state become one card per item on a phone: the record, its facts with their
  labels, then the buttons.
- **The two pages that scrolled sideways** are fixed. Long labels now wrap on phones, and the downloads table has a
  scroll wrapper.

### Demo data

The demo build is the sample-data version of the panel; nothing in it is real.

- **Observatory tracker databases.** The ten have demo entries, so their Overview, Approvals, Updates and Rejected tabs
  open with sample items. They are Field Developments, Safety Commitments, Safety Frameworks, Strategic Measures,
  AI Risk Register, AI Security Incidents, AI Risk Assessments, Socioeconomic Evidence, Socioeconomic Indicators and
  Public Opinion on AI. AI Models and Research Publications also have Overview entries.
- **The two crashing screens** (AI Models and Research Publications records) open again.
- **Sources.** Five sample sources cover every database, so no Sources tab is empty.
- **No records yet.** A database with no records now says "No records yet" and explains where records come from, instead
  of "No records match".

After these changes no screen fails, crashes or scrolls sideways at 1366 or at 390.

### One small API change

So that the Provision Matrix history can show whether its public history is on, `GET
/admin/api/law-provisions/versions/signals` now also returns `public_history` (true or false). Nothing else changed:

- the existing test (`api/test/law-versions.test.ts`) now checks the value is false by default and true after the Super
  Administrator switches it on;
- the demo backend sends the same field.

## Checks

- `npm run build` and `npm run build:demo` in `admin/` pass; the built JavaScript is ASCII-only.
- `npx vitest run test/law-versions.test.ts --maxWorkers=2` in `api/`: 5 tests passed.
- `tsc` for the API source and for the tests: no errors. `npm run check:boundaries`: OK.
- The scripted walk of every screen at 1366 and 390: no load failures, no page errors, and no sideways scroll after the
  fixes.
- A scripted run of the new dialogs and keyboard behaviour passed:
  - the AI switch stays disabled until the words are typed, and Esc closes it;
  - a role change asks first and leaves the list unchanged;
  - the renew-all confirmation appears, and a reject needs a reason;
  - the arrow keys move between tabs and focus follows;
  - "Approve all carried over" unlocks after the five samples are read;
  - the cap-change confirmation appears and a message confirms the save.

## What is left

- **Older native dialogs.** Some secondary screens still use the browser's own confirm box. They do ask first, but they
  do not look like the rest of the panel:
  - removing a stored secret (Configuration);
  - removing a file or restoring a version of a research draft;
  - taking study results offline and switching a preview link off (Research Lab);
  - removing a source or a link from a Hub record;
  - rejecting a link in the research library, which uses the prompt box.
- **Undo.** Toasts can now carry an Undo button, but no screen offers one yet. Undo needs the API to support reversing
  each action (most decisions are recorded and published at once), so it is left for a later round, screen by screen.
- **Sorting and filters.** Most long lists already have them (Update approvals groups by update or by database instead): the review list, story ideas, sources and
  records. The Duties on the state tables and the Ask aipolicy tables are short in practice and have neither.
- **Empty lists in the demo.** A few lists stay empty because, in the demo, nothing is waiting: "Nothing to check" on
  Register codes, "Nothing waiting" on some observatory trackers, "No API keys issued", and "No AI output" on AI tasks
  (AI is off). These say so in plain words; they are not errors. The newer observatories have no sample records, by an
  earlier decision (real records arrive as candidates from the monthly update).
- **Tabs on phones.** On narrow screens a tab bar can hide the selected tab off to the right. It can be scrolled, but the
  bar does not scroll it into view by itself.
- **The Bias Registry case files, the newsletter, Commerce and the Research Lab** were walked and work, but their
  wording was not rewritten in this round.

## Files changed

- `admin/src`: `styles.css`, `ui.jsx`, `sections.jsx`, and these pages:
  - `pages/Dashboard.jsx`, `pages/Automation.jsx`, `pages/Team.jsx`, `pages/Databases.jsx`;
  - `pages/core/StateDuties.jsx`, `pages/core/ProvisionHistory.jsx`, `pages/core/CostControl.jsx`;
  - `pages/ask/AskUsage.jsx`, `pages/approvals/UpdateApprovals.jsx`, `pages/news/Candidates.jsx`,
    `pages/observatory/index.jsx`;
  - demo data: `demo-owner.js`, `demo-workspaces.js`, `demo-observatory.js`, `demo-provision-history.js`.
- `api`: `src/admin/law-provisions-versions.ts` and `test/law-versions.test.ts`.
