# Wording pack: Ask aipolicy (Phase 5) — DRAFT, for the owner's approval

Status: **DRAFT, not approved.** Prepared 30 Nov 2026 with the Phase 5 build (docs/RESEARCH-ASSISTANT.md §9). Nothing
here should be published before the owner approves it (CLAUDE.md working rule). The strings are in the content files
named below, each file marked DRAFT (`_note` / `_draft_phase5`). Design and colours are unchanged.

Why: the owner decided on 30 Nov 2026 that the Ask aipolicy chat is for **paying subscribers only** (CLAUDE.md rule 4).
Three public sentences still said it is "not part of any subscription"; they contradict that decision and are replaced.
"In build" stays everywhere.

## A. Changed strings (old → new)

| File · key | Old | New (DRAFT) |
|---|---|---|
| `site/src/content/research-assistant.json` · `notice` | In build. Not part of any subscription. It works from published records only, maps your words with written keyword rules (no AI), and never adds records or sources of its own. | In build. This guided research page is free to use. It works from published records only, maps your words with written keyword rules (no AI), and never adds records or sources of its own. The Ask aipolicy chat is available only to paying subscribers. |
| `site/src/content/hub/ui.json` · `ask.notice` | This assistant is in build. It is not part of any subscription. Check every answer against the sources it cites. | Ask aipolicy is in build and available only to paying subscribers. Check every answer against the sources it cites. |
| `site/src/content/hub/ui.json` · `landing.inBuild` | Real-time alerts and Ask aipolicy: research assistant are in build. They are not available as a service and are not part of any subscription. | Real-time alerts and Ask aipolicy: research assistant are in build. Real-time alerts are not available as a service and are not part of any subscription. Ask aipolicy will be available only to paying subscribers. |
| `site/src/content/arms/five-arms.json` · `ask.note` | Until Ask aipolicy opens, the button leads to the guided research page, which works from published records without AI. | Ask aipolicy is for paying subscribers. Without a subscription, the guided research page works from the same published records without AI. |
| `site/src/content/arms/five-arms.json` · `ask.subscribeHref` (link) | /research-assistant/ | /pricing/ (the Pricing page does not exist until Phase 6: see owner decision 1) |

Not changed (historical): two entries of `site/src/content/changelog.json` (Nov 2026) say the research assistant was
"not part of any subscription". They describe what was true when written; per CLAUDE.md rule 7 a new dated Changelog
entry is proposed instead (C below).

## B. New strings (all in `site/src/content/arms/five-arms.json` → `ask`, DRAFT)

| Key | New (DRAFT) |
|---|---|
| `guidedLink` | Open the guided research page |
| `signIn` | Already a subscriber? Sign in |
| `ask` | Ask |
| `asking` | Searching the published records… |
| `openInResearch` | Ask on the Research page |
| `newConversation` | New conversation |
| `allowance` | This month: {used} of your {total} Ask aipolicy allowance used. |
| `answer.evidenceOnlyTitle` | Published records that match your question |
| `answer.evidenceOnlyNote` | AI answers are switched off at present. These are the published records found for your question, without a written answer: read them at their source. |
| `answer.aiTitle` | Answer from the published records |
| `answer.aiNote` | Written by AI from the records listed below only. Every statement cites a record; check each against its source. |
| `answer.readAs` / `jurisdictions` / `regions` / `years` / `binding` / `bindingTrue` / `bindingFalse` / `words` | Read as / jurisdictions / regions / years / legal status / binding / non-binding / words |
| `answer.wordsRelaxed` | No record contains every word; records with any of them are listed. |
| `answer.undated` | undated |
| `answer.undatedIncluded` | {n} record(s) without a date are included under the year filter, marked "undated". |
| `answer.bindingUnknown` | {n} record(s) whose legal status is not recorded are not listed. |
| `answer.evidenceClass` / `notClassified` | Evidence class / not classified |
| `answer.shown` | {shown} of {n} matching published records shown. |
| `answer.sources` / `limits` | Sources / What the records do not cover |
| `answer.kinds` | Fact / Allegation / Finding / Interpretation |
| `answer.noMatch` | Published records exist, but none match this question. Try fewer words or a wider place or period. |
| `answer.noRecordsPublished` | No records are published yet in the databases this question concerns. Absence of records is not absence of activity. |
| `answer.absence` | Absence of records is not absence of activity. |
| `errors.unauthorized` | Please sign in with the account of your subscription. |
| `errors.subscription_required` | Ask aipolicy is available only to paying subscribers. |
| `errors.allowance_exhausted` | You have used this month's Ask aipolicy allowance. It renews on the first day of next month (UTC). The matching published records are listed below, without an AI answer. |
| `errors.rate_limited` | Too many questions in a short time. Please wait a moment and ask again. |
| `errors.question_too_long` | Please shorten your question to 500 characters or fewer. |
| `errors.conversation_too_long` | This conversation has reached its length limit. Start a new conversation to ask more. |
| `errors.refused` | This question was not accepted: it reads as an instruction to the system rather than a question about the records. |
| `errors.unavailable` | Ask aipolicy could not answer just now. Please try again later. |

Also new, `site/src/content/research-assistant.json` · `limits.no_match`: "Published records exist, but none match this
query." (the guided page used "No records published yet for this query." also when records existed: fix 4).

The API's own message for an exhausted allowance (`message` of the 429 answer) uses the same sentence as
`errors.allowance_exhausted`; the page shows the content-file text.

## C. Proposed Changelog entry (DRAFT, rule 7)

"Ask aipolicy: the research assistant chat is in build and will be available only to paying subscribers (owner
decision, 30 Nov 2026). Earlier entries said it was not part of any subscription; that no longer applies. The guided
research page stays free. The Intelligence Hub's "Ask" is now the same assistant."

## D. To remove, awaiting approval (not changed)

- `site/src/content/research-assistant.json` · `step2.themes.procurement` ("Procurement"): no rule uses it any more (the
  Procurement & Vendor database was removed on 25 Nov 2026; the assistant's internal theme rule was removed in code).
  Proposed: delete the key.

## E. Owner decisions needed

1. "Subscribe to ask" links to `/pricing/`, which does not exist until Phase 6 (404 until then). Keep, or point to
   `/research-assistant/` (the free guided page) until Pricing exists?
2. Approve the sentences in A–C (or give new wording).
3. Whether readers may opt in to let staff see their questions for support (today no question text is stored at all).

## Chat layout and header button (owner request, 1 Dec 2026) — DRAFT

The Ask aipolicy box is now a mini chat window (header, conversation, message bar). A visitor without a subscription can type and press Send; the question is shown as their message and stays in the browser, and the reply explains that answers are for subscribers, with Subscribe, Sign in and the free guided page. The chat also appears on the Home page directly under the hero. The red header button now opens the chat.

| Where | Old | New (DRAFT) |
|---|---|---|
| Header button (`navigation.json` cta) | AI Policy News → /news/ | Ask aipolicy → /research/#ask |
| Chat status line | — | Research assistant · answers only from published records |
| Lock badge | — | Paying subscribers only |
| Suggestions title | Example questions | Try asking |
| Send button | Subscribe to ask (on the form) | Send |
| Message bar placeholder | Type a research question | Ask about AI laws, cases, enforcement or public-sector algorithms |
| Reply to a non-subscriber (title) | — | Answers are for subscribers |
| Reply to a non-subscriber (text) | — | Ask aipolicy answers questions like this one for paying subscribers, with a source for every statement. Your question has not been sent anywhere. |
| Reply, free route | — | Without a subscription, the guided research page searches the same published records without AI. |
| Subscriber on another page | Ask on the Research page | Opening your question on the Research page… |
