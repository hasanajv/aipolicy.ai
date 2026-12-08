# "Do the update": the one place to start (owner, 8 Dec 2026)

When the owner says **"do the update"** (or "run the monthly update", "do the January update"), start from this file.
It ties together the detailed runbooks and replaces their outdated parts. Read these only when you reach the step
that needs them: `docs/prompts/MONTHLY-RESEARCH.md` (step-by-step commands), `docs/prompts/DEEP-RESEARCH-PLAN.md`
(credibility rules), `docs/MONTHLY-UPDATE.md` and `docs/HOW-MONTHLY-UPDATES-WORK.md` (the automatic part).

## The plan agreed with the owner (8 Dec 2026)

1. **Baseline: everything available up to 31 Dec 2026 is filled in.** Each dataset is researched backwards until the
   public sources run out (or the dataset's natural start date below) and then says "complete back to <date>".
   This is a one-time job, done in December 2026 and finished before the first monthly update.
2. **From January 2027, each monthly update covers that month.** "Do the January update" means: everything new from
   1 to 31 January 2027, plus changes to things already in the datasets (a bill moved a stage, a case was decided, a
   promise came due, a record was corrected or withdrawn). It is not a new back-fill.
3. If the baseline is not complete for a dataset by the time an update runs, the update first does the new month,
   then continues that dataset's back-fill from its "next round" scope, and the report says so.

## Step 0. Before anything (rules that always apply)

- **Opus 5.5 only** for every helper, check and judge (owner, 8 Dec 2026). Never set another model.
- **Save as you go:** every helper writes each record or decision to its file the moment it is done
  (one JSON line at a time) plus `<file>.progress.md`, and continues from that file after a restart. Start the
  15-minute autosave (commit and push of `api/data/research-<yyyy-mm>/`) before the first helper starts. Before
  stopping or restarting any job, save its work first. Nothing is deleted without the owner's agreement.
- **Public primary sources only.** Other trackers (OECD.AI, IAPP, AIAAIC, AI Incident Database, Stanford AI Index)
  are **leads only**: use them to find items, then open and cite the primary source and write in our own words. Never
  copy their text, summaries, classifications or data in bulk (their licences do not allow it).
- **Inclusion rules** per dataset (what is in scope, what is not) and the collection rules C1–C8
  (`docs/DATA-SCIENCE-REVIEW.md` part c) go into every research prompt; each batch passes `api/scripts/research-lint.mts`.
- **Checks:** an independent checker re-opens the source of every record (100%). A batch is held whole if more than
  5% fail. Records the checker does not publish go to two independent judges and a tie-break (owner decision 17): they
  publish or reject; rejected records are unpublished with a reason, never deleted. Private individuals are never named.
- Blocked official sites: proxy-source order in `DEEP-RESEARCH-PLAN.md`; the record keeps the official link.
- Platform AI stays off. Secrets never in files or chat.

## Step 1. The automatic part

Admin → Settings → Monthly update → Run monthly update (or `cd api && npm run monthly:update -- start`). It collects
every registered source, detects changes, re-checks bill stages, deduplicates, and writes the monthly series. Read
its report: failed sources and the scope per dataset.

## Step 2. Research, dataset by dataset (newest first)

For each dataset: scope → research (at most 6 helpers) → check (100%) → judges for the rest → clean and deduplicate
→ import under decision P (label "not yet reviewed by a person") → register new sources and search rules → log
before → after counts, unreachable sources and the next-round scope in `docs/prompts/MONDAY-PROGRESS.md`.
Commit and push after each dataset.

| # | Dataset | Search rules (sources to check each month) | Also re-check every month |
|---|---|---|---|
| 1 | AI Law & Standards | `p3-law-standards/SEARCH-RULES.md` | laws coming into force in the next 60 days; the Law-provision matrix |
| 2 | Rules in Practice | `p3-rules-in-practice/SEARCH-RULES.md` | duties whose status can still change |
| 3 | Global Algorithm Register | `p3-algorithm-register/SEARCH-RULES.md` | registers re-read; impact assessments |
| 4 | Evaluation & Audit | `p3-evaluation-audit/SEARCH-RULES.md` | technical reports behind new records |
| 5 | Incident Map | `p3-incidents/SEARCH-RULES.md` | follow-ups to open incidents |
| 6 | Enforcement & Litigation | `p3-enforcement/SEARCH-RULES.md` | open cases: decisions, appeals |
| 7 | Accountability & Remedy | `p3-remedy/SEARCH-RULES.md` | remedies now granted or refused |
| 8 | Where to turn, Commitments, Public Procurement | `MONTHLY-RESEARCH.md` §2 (`ppr_search_rules`) | Commitments "Due soon"; procurement coverage |
| 9–12 | The four observatories (Frontier AI & Commitments, AI Policy Pipeline, AI Safety & Risk, AI & Society) | `p3-observatories/SEARCH-RULES.md` | dates in the next 60 days |
| — | Bills, Compare proposals, Debates, Key texts | `MONTHLY-RESEARCH.md` "Phase 10" | every unfinished bill's stage |
| — | Bias Registry | never auto-published | — |

Search-rules files are under `api/data/research-2026-12/`. Copy them into the new month's folder
`api/data/research-<yyyy-mm>/` and add any new source found. The research is written to that folder.

## Step 3. End of the run

1. Risk-profile link checks, AI Accountability Index, update articles, office lookup: `MONTHLY-RESEARCH.md` §3.
2. Copy the checked batches into `api/data/monthly/<yyyy-mm>/` with `manifest.json` (dry run first:
   `cd api && npm run monthly:import -- --dry-run`). This is what the live server loads.
3. Run `api/scripts/section-bar.mts`: sections below the bar stay hidden (the Bias Registry and Remedy are kept).
4. Run the full tests. If they pass, merge to `main` and push (owner rule, until 31 Dec 2026).
5. Rebuild and republish the website, app and admin previews.
6. Tell the owner in plain words: per dataset, records before → after, what is new this month, what was
   unpublished and why, sources that could not be opened, and what is still missing.
