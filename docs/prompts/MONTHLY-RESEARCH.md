# Monthly research run (one month, self-contained)

Written 7 Dec 2026 (Monday prompt, Phase 4 item 3). A short version of Phase 3 for one month. Start a fresh session with
this file. **Schedule (owner decision 9, 8 Dec 2026: approved):** a scheduled task runs every Monday at 05:17 Zurich time
(Europe/Zurich) and does the work only on the first Monday of the month; on any other Monday it stops at once. The main
session creates this scheduled task (sub-agents do not create it); until it exists, the run is started by hand from this
file. Its prompt: "Start the monthly research run from docs/prompts/MONTHLY-RESEARCH.md if today is the first Monday of
the month (Europe/Zurich); otherwise do nothing." 

> **Start from `docs/prompts/DO-THE-UPDATE.md` (8 Dec 2026).** Where this file differs, that one wins: Opus 5.5 only
> (no Fable or Haiku), save-as-you-go and the 15-minute autosave, other trackers as leads only, 100% checking, and
> records not published by the checker go to two judges and a tie-break instead of waiting for the owner
> (owner decision 17). From January 2027 each run covers the new month; the back-fill to 31 Dec 2026 is the baseline.

## 0. Rules for the whole run
- **Platform AI stays off.** You (Claude Code) research and write; the platform's own AI switch is never turned on.
- **Public primary sources only.** No record from a search snippet: open and read the source. No secrets in files. The
  owner's name and e-mail are never sent to outside services.
- **Never delete a record.** Wrong records are unpublished with a reason; a substantive public change gets a dated entry
  on the Corrections page.
- **Never guess.** A field without support is "not stated" / "not recorded"; a promise without evidence is "not yet assessed".
- **Token rules.** At the start read only CLAUDE.md, the last 40 entries of docs/architecture/DECISIONS.md, this file and
  docs/prompts/MONDAY-PROGRESS.md. Read a dataset's spec only when you work on it; grep before opening. Never paste whole
  files or long logs. Fable 5.2 only for finding/reading sources, checking research and hard judgement calls; Haiku for
  link, format and duplicate pre-checks; the normal model for code and publishing. Helpers write JSON-lines files under
  `api/data/research-<yyyy-mm>/<dataset>/` and report in at most 15 lines. At most 10 agents per workflow. Export the
  dataset's existing records (id, title, source URL) first and give helpers that file.
- **Usage guard.** If remaining usage looks under about 15%: finish the current dataset, commit and push, write the exact
  next step and every item not yet done in MONDAY-PROGRESS.md, and stop with "Continue from docs/prompts/MONDAY-PROGRESS.md".
  Never leave work half-imported.
- **For the live server (8 Dec 2026).** The session never connects to the live database. When a month's batches have
  passed their check, copy each batch with its check files into `api/data/monthly/<yyyy-mm>/` and list them in that
  folder's `manifest.json` (format: `api/data/monthly/README.md`), then commit and push. The owner's
  `bash deploy/update.sh` loads each file once (`deploy/monthly-import.sh`; docs/HOW-MONTHLY-UPDATES-WORK.md).
  Test the manifest first on a preview copy: `cd api && npm run monthly:import -- --dry-run`.
- **Decision P.** Records that pass the independent check are published with the label "not yet reviewed by a person" and
  appear in admin → Settings → Monthly update → "Published, awaiting your review". **Held, never auto-published:** records
  naming a private individual; a commitment status "not kept"; procurement "bought but not registered" leads; records the
  checker marked uncertain; every record of a batch that failed the 10% gate; anything in the Bias Registry.

## 1. Run the monthly update
Admin → Settings → Monthly update → **Run monthly update** (or `npm run monthly:update -- start` in api/). It collects from
every source in the registry (incl. the Phase 2 pages registered by the step "new-dataset-sources"), runs change
detection, checks, deduplication, coverage, snapshots and the monthly series (step "time-series"). Read its report: failed
sources and the "next round" scope per dataset (page section "The 14 datasets and their sources").

## 2. Research, per dataset (newest first)
Scope per dataset = **everything new since the last run**, then the **next-round backlog**, continuing backwards in time
(last 3 months, rest of the year, previous year, then one year at a time) until the sources run out; then the dataset says
"complete back to <date>". First regardless of age: laws still in force, landmark decisions later records cite, anything
with a date in the next 60 days. Status datasets (Rules in Practice, Commitments, bills): items that can still change first.
For the procurement portals use the written search rules (`ppr_search_rules`: UK-1/UK-2, EU-1, US-1) and record coverage.

For each dataset: **Scan** (one helper, 10-line plan) → **Research** (at most 6 helpers; quote for every non-trivial field)
→ **Check** (one independent checker: 100% of records with money, a legal outcome, a named person or "not kept"; 20% of the
rest; batch fails above 10%) → **Clean** (Haiku: links, dates, duplicate pre-check; then the platform's deduplication) →
**Import under decision P** → **Register** every new source and search rule in the source registry → **Log** in
MONDAY-PROGRESS.md: scope done; before → published (awaiting review) → held → dropped (reasons); unreachable sources;
next-round scope.

### Phase 10 (debates, bills, comparisons, key texts, promises with a check-by date)
- **Commitments first:** start with the Commitments Tracker's "Due soon" list (admin → Commitments Tracker → Review queue
  and due soon: check-by date in the next 60 days, and overdue promises not yet assessed). Look for the organisation's own
  report or decision for each; "extended" only when the organisation itself announced a later date (both dates, the
  announcement linked); "not kept" only with a primary source, and it is held for the owner. Same rules for every
  company; the checker re-opens 100% of Anthropic records (our research tools include Claude, made by Anthropic).
- **Bills (B):** the monthly update re-checks the stage of every unfinished bill from its official status file (step
  `bill-stages`). The research run adds new bills (official status only: congress.gov and its status files, the
  legislature's own page, the EU's procedure file) and the steps the status files cannot show (EU, UK). A draft never
  introduced is not a bill: it goes on a debate page labelled "draft, not introduced".
- **Compare proposals (C):** fill "not researched" cells from the text itself (quote and link); never write "Not
  addressed" for a part not read. New rows by date. The checker re-opens 100% of cells. No score, no rank.
- **Debates (D):** add new events (laws, votes, court rulings, official actions) and positions on record (named
  organisations and office-holders only, their own statement, at most two sentences, dated and linked; never a press
  paraphrase or a private individual). Positions are versioned, never edited silently. Then the balance check (Fable: loaded
  words, one-sidedness, order by preference) for each changed page; record it in admin (Bills, compare proposals, debates →
  Record balance check). The pages appear once 4 are complete and passed.
- **Key texts (E):** a card for each new key text a debate or bill page links to; the checker checks 100% of sentences.
- Files: `api/data/research-2026-12/phase10/` (or the month's folder) in the same field names; then
  `cd api && npm run debates:import` and `npm run debates:live`, and rebuild the site.

### Risk profiles, chart embeds and key-text cards (Phase 8 A2, Phase 9 B, Phase 10 E; added in Phase 5)
- **Risk-profile link checks** (`docs/IN-NUMBERS.md` §4): every month new records are linked to the nine risks by the
  written rules, and new links are unchecked. From `api/`: `npm run risk-profiles -- status` (links, checked, error rate,
  live or why not); `npm run risk-profiles -- sample <file.jsonl>` writes the checker's sample (at least 20% of each risk's
  unchecked links, spread over the chain steps, plus every link behind a gap figure); one independent Fable checker
  reads each record against the risk's definition (ok / wrong / unclear; unclear is left out, never guessed); then
  `npm run risk-profiles -- import <file.jsonl> "<checker>"` and `npm run risk-profiles -- live`. A risk page stays or
  goes off by itself when its error rate is 10% or more; rebuild the site after `live`.
- **Chart embeds** (`docs/CHART-EMBEDS.md`): "always latest" embeds read the series as it is now, so they refresh by
  themselves once the monthly update is approved; nothing to run. Check admin → Global Algorithm Register → "Public
  offices and chart embeds" → chart embed loads: a chart whose series is no longer published (database hidden, fewer than 3
  points) shows "This chart is no longer published" on the sites that embed it; note any such chart in the progress file.
  "Fixed at this edition" embeds never change (kind b months are frozen).
- **Key-text cards** (E): a card for each key text a new or changed bill, comparison row or debate links to; when a key
  text itself changes (a new version, a corrected date), write the next version of its card, never edit the old one. The
  checker checks 100% of the card's sentences against the text; import with `npm run debates:import`.

## 3. End of the run
1. **AI Accountability Index** (`docs/ACCOUNTABILITY-INDEX.md`): recompute the edition and save it as a dated edition
   (`cd api && npm run accountability-index:compute`; the approved monthly update does this by itself and, after the
   owner's OK of the first edition, publishes it with its scores in `ts_points`). Then research the indicators that keep
   jurisdictions "not yet scored", closest to the threshold first (admin → Research → AI Accountability Index lists the
   missing indicators per pillar; "sources not used" names the databases still hidden). Never lower the threshold.
2. **Update articles** (AIPolicy News, label "aipolicy update"; `docs/AIPOLICY-NEWS.md` §11.2). From `api/`:
   - after the owner approves the update, the round-up is written automatically; by hand: `npm run news:update-article -- roundup [YYYY-MM]`;
   - a launch, a new Index edition, a promise status (kept, extended), a bill stage, a correction of a figure or date:
     `npm run news:update-article -- <kind> <subject_key> <facts.json>` (`templates` lists the kinds). For the live server,
     commit each as a file in `api/data/monthly/<YYYY-MM>/update-articles/` with a manifest step (importer `update-article`,
     optional `publish_at` to spread several over the weeks, optional `hold` reason); see `api/data/monthly/README.md`.
   Every figure is checked against the facts, 120-250 words, links to aipolicy pages only, no "first/biggest" claims.
   Limits: one round-up a month, one per launch, other kinds at most 3 in 7 days. "Not kept", a named private individual
   or anything held waits for the owner (admin → AIPolicy News → aipolicy updates).
3. **Look up a public office** (`docs/OFFICE-LOOKUP.md`, from `api/`): after the register refresh, `npm run office-lookup -- build`
   and `check`; export the new automatic name merges (`merges-export`) for Fable to check and import the verdicts
   (`merges-import`); research coverage notes and Where to turn routes for countries closest to the 10-country threshold;
   template texts changed or flagged "being re-checked" go to Fable (law 100% of sentences, translations). Then
   `npm run office-lookup:live` (writes the switch file; it stays empty until the threshold is met).
4. Commit, push (only the working branch), update MONDAY-PROGRESS.md with counts and the owner's review estimate:
   (published awaiting review + held) / about 30 per hour.
