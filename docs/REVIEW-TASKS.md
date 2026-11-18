# Unified review tasks (read view)

Milestone M1.12 of `docs/architecture/migration-plan.md`. Brief §14.5 (unified review workspace), §18 (automation
classes); `docs/architecture/data-architecture.md` §8.2. Migration `053_review_tasks.sql`; code
`api/src/modules/review/*`; job `review-sync`; admin page **Review** (menu, under Home).

## In plain words

Work waiting for a person used to sit in eleven different places. The **Review** page now lists all of it in one place,
grouped and filtered by dataset, priority, risk, automation class, age, reviewer, source authority and claim support.
Each task links to the screen where the decision is taken — that screen and its rules are unchanged. Nothing can be
approved or rejected on the Review page yet (that is M6.2, which will call each module's own decision function).

Each person sees only the tasks of the areas their role opens. Advisors see Advisory approvals only — nothing of the
Bias Registry, research, the Hub or entities. Advisory independence holds are shown to administrators only (as on
Home). The Bias Registry appears as **one count with a link**: no report content, reference, date or category is ever
copied into the review list.

## Queues mirrored

| Queue | Native source (open items) | Area | Class | Link |
|---|---|---|---|---|
| Law & Standards proposals | `intel_proposals` pending / needs research (→ "needs evidence") | hub | B; risk high for a new legal instrument, a change of status or legal dates, disagreeing sources, high impact | `#/hub/verify/<id>` |
| Law & Standards primary-source review (M2.6) | `law_review_worklist` not yet reviewed (bulk-published records; priority 3–7 by the brief's order) | hub | C (an editor's review) | `#/hub/law-review/<id>` |
| Suggested sources | `intel_source_suggestions` pending | hub | C (trusting a source) | `#/hub/sources?tab=suggestions` |
| Incident Map cases | `im_cases` candidate / in review; held → priority 2, risk high | reports | C (new incidents) | `#/incident-map/case/<id>` |
| Incident Map intake | `im_candidates` new | reports | B | `#/incident-map/candidates` |
| Entity duplicates | `ent_match_candidates` open / deferred | sources | B (organisation matching) | `#/entity-review` |
| Bias Registry | `reports` received / screening / triage — **count only** | reports | C | `#/reports` |
| Advisory approvals | `engagements` at the approval stage (service shown, never the client) | advisory | C | `#/engagements/<id>` |
| Advisory independence holds | `engagements` with independence held — administrators only | advisory | C | `#/engagements/<id>` |
| Research Lab approvals | `experiments` in review (four-eyes approval) | experiments | C | `#/experiments/<id>` |
| News drafts | `news_stories` awaiting verification | news | B | `#/aipolicy-news/articles/<id>` |
| Weekly editions | `newsletter_editions` awaiting approval or blocked | newsletter | B | `#/newsletter/<id>` |

The Algorithm Register has no request queue for hiding entries (hiding is an immediate admin action with a reason), so
there is nothing to mirror. Automation classes (brief §18): A fully automatable, B AI-assisted and approved by a
person, C decided by a person.

## The sync

`review-sync` (worker, every 10 minutes; CLI `npm run review:sync`; "Refresh the list" on the page) in one
transaction: an open item gets or keeps its task (`legacy_table`, `legacy_id`), a changed item updates it, an item that
left its queue is marked `resolved`, and reopened if it comes back. Reconciliation per queue: open items mirrored =
native open items (for the Registry, the count carried by the task = the native count); a mismatch rolls the run back.
A second run changes nothing.

## Backfill on a copy of the preview database (18 Nov 2026)

`scratchpad/p1b-pg`: 643 open tasks — Law & Standards proposals 23 (13 high risk), Incident Map case 1 (held, high),
entity duplicates 619; every other queue is empty in that copy. All 11 reconciliation checks passed; a second run
changed nothing.

## Not done yet

* Decisions from the Review page (approve, reject, request evidence, assign, defer, merge, escalate; batch only for
  low-risk changes): M6.2, through each module's own functions; `rev_decisions` comes with it.
* Assignment exists only where the native queue records one (Advisory engagement owner).
* Law DB ambiguous legal statuses become review tasks with M2.5.
