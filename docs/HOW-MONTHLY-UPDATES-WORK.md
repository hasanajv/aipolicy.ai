# How the monthly updates work

One page, plain words (7 Dec 2026).

## What runs by itself
- **The monthly update** (admin → Settings → Monthly update → "Run monthly update"): reads every official source in the
  source registry for all 14 datasets (the 8 databases, Where to turn, the Public AI Procurement Database and the 4
  observatories), checks pages for changes, re-checks published records, finds possible duplicates, counts coverage, takes
  a dated snapshot of each dataset and counts the monthly series ("Over time"). It publishes nothing by itself.
- **The research run** (docs/prompts/MONTHLY-RESEARCH.md): a Claude Code session researches what is new since last month,
  then older material, newest first. Records that pass the independent check are published with the label "not yet
  reviewed by a person" (decision P). Sensitive kinds are held for you, never published.
- **After you approve a dataset**: a dated snapshot of every dataset is taken, the monthly series are recounted and, once
  every dataset is decided, a short "New in our records this month" article is written for AIPolicy News.
- **"Over time" charts** appear on a database page by themselves once a series has 3 monthly points.
- **Look up a public office** (step "office-lookup", after the register refresh): rebuilds the office index from the
  published register, checks the offices' links, flags letter templates whose law page changed (they wait for a re-check)
  and counts offices and systems per month. The public tool stays off until 10 countries qualify (docs/OFFICE-LOOKUP.md).

- **Bills step by step** (step "bill-stages"; removed on 9 Dec 2026 with the rest of that part's code, owner decision 15: the step no longer runs): re-checked the stage of every bill not yet finished from its official status
  file; a bill that moved on gets a new version with the step, its date and the official link, and a dated entry in its
  history. It counts "bills by stage" (each month) and "stage dates" (when it happened). Bills whose status file cannot be
  read by a program (EU, UK) are re-checked by the research run. The Commitments Tracker's "Due soon" promises are
  researched first in each research run (docs/DEBATES.md).

- **Risk profiles** (behind their switch): new records are linked to the nine risks by written rules each month. The
  research run has an independent checker check at least 20% of each risk's new links (and every link behind a gap
  figure); a risk page is shown only while fewer than 10% of its checked links are wrong, and goes off by itself otherwise
  (`npm run risk-profiles -- status` shows why).
- **Embedded charts**: "always latest" embeds update by themselves after you approve the monthly update; "fixed at this
  edition" embeds never change. A chart that is no longer published says so on the sites that embed it, with no old
  numbers. Loads per chart and site are in admin → Global Algorithm Register → "Public offices and chart embeds".
- **Key-text cards** (the "Key text explained" cards on bill, comparison and debate pages): written by the research run
  for each new key text, every sentence checked; a changed text gets a new version of its card, the old one is kept.

## How a month's research reaches the live server (one command)

Added 8 Dec 2026 (Monday prompt, Phase 5 step 3a).

1. The research session writes its checked records as **files** (`api/data/monthly/<YYYY-MM>/`, one folder per month,
   with a `manifest.json` listing the files in the order they load; format in `api/data/monthly/README.md`) and commits
   them to GitHub. It never connects to the live database and never needs a database password.
2. On the server you run, as for any update: **`bash deploy/update.sh`**. After the server is updated and healthy it runs
   `bash deploy/monthly-import.sh`, which loads every monthly file **not loaded before**, under decision P (checked
   records published as "not yet reviewed by a person" and in your review list; uncertain or sensitive ones held; ones
   the checker contradicted dropped and reported). It switches no feature on, calls no AI and sends no e-mail.
3. Each file is loaded **once**. The server keeps a ledger (in the database, settings key `monthly_import.ledger`: month,
   file, its fingerprint, when, and the counts). Running it again changes nothing. A file corrected after it was loaded
   is run again, and only its new lines arrive (every record line has a stable key).
4. To see what would load without loading it: `bash deploy/monthly-import.sh --dry-run`.
5. If a file fails, the import stops at that file, nothing of it is recorded, and the next run tries it again. The server
   itself keeps running; `update.sh` says so in its last line.

Tested on 8 Dec 2026 on a copy of the preview data in an empty scratch PostgreSQL: the first run loaded three test files
(16 enforcement and 17 register records, all held because those files had no check yet; 147 Commitments lines already
held were recognised and skipped); the second run changed nothing in any of the 367 tables (docs/checks/PHASE5-TESTS.md).

**A new server** gets everything the previews show in one step: `bash deploy/first-data.sh` loads the data baseline
(`api/data/baseline/<date>/`, exported from the preview database with `npm run data:bundle -- export <dir>`), checks
every table's count against it, then loads the monthly files committed since. To refresh the baseline before going live
(for example after more review work in the previews), export it again from the preview database into a new dated folder
and commit it; `first-data.sh` always takes the newest.

## What you do each month
1. Approve or decline each dataset's changes (Monthly update page, "Your approval, database by database").
2. Work through **"Published, awaiting your review"** on the same page: Accept (it may then show as Verified), Reject (it is
   unpublished and kept, with your reason) or Fix (correct, then it is accepted). Highest risk first: money and legal outcomes.
   The counter shows how many are left; nothing expires, so this can be spread over several months.
3. Decide the **held** records in each dataset's review list (private individuals, "not kept", procurement leads,
   uncertain records, failed batches, the Bias Registry).
4. Look at **Bills, compare proposals, debates** (admin → AI Law & Standards Database): Accept, Unpublish with a reason,
   Publish a held item after your review; the debate pages' balance check and switch (4 complete pages).
5. Look at **AIPolicy News → aipolicy updates**: accept, edit or unpublish the update articles; held ones wait for you.

## Expected review time
About 30 records an hour. The Monthly update page shows the count; e.g. 60 published and 15 held is about 2.5 hours. The
first months, after the large first batches, take longer; a normal month should take 1-3 hours.

## How to pause or stop
- **Pause one update:** "Cancel the update" on its page (nothing collected is removed).
- **Pause all automatic collection:** admin → AI & automation → pause the job "monthly-update".
- **Pause the research run:** once its schedule exists, pause or delete the scheduled task in claude.ai (Scheduled tasks);
  until you say yes, no schedule exists.
- **Stop update articles:** unpublish any article; a round-up is only written after you approve.
