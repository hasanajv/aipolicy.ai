# Intelligence Hub: the monthly run, the archive and the workbook

> **Since 24 November 2026 the datasets are updated through the owner's "Run monthly update"** (Settings → Monthly
> update; `docs/MONTHLY-UPDATE.md`): one run of every collector of the eleven datasets, change detection, verification,
> deduplication, coverage and the other steps, with a report for review. With the configuration-centre switch *Run
> collectors only through the monthly update* on (the default), the **scheduled start** of the run described below is
> held; it can still be started by hand (Intelligence Hub → Monthly run → Start now) and a started run is still advanced.
> This page remains the description of the Law & Standards country cycle, its archive and its workbook.

Status: built and tested locally (unit tests and one trial against real sources for three countries). **The automatic
monthly schedule has not been exercised in production.** Until someone has watched it fire on the live server, treat
the first of the month as a date to check, not as a guarantee.

Code: `api/src/intel/monthly.ts` (run), `api/src/intel/archive.ts` (files), `api/src/intel/export-workbook.ts`
(workbook and CSV), `api/src/admin/intel-monthly.ts` (admin API), `api/src/routes/hub-dataset.ts` (public metadata),
`admin/src/pages/intel/Monthly.jsx` and `Archive.jsx`. Tests: `api/test/monthly.test.ts`.

## What a monthly run is

One row in `intel_verification_runs` with `kind = 'monthly'` and `period = 'YYYY-MM'`. A unique index allows one run
per month; starting a second one returns the first. The run started on 1 December covers the monitoring period
`2026-11` (the month that just ended).

For every jurisdiction, in this order:

1. **Discovery.** Queues the existing `discover_sources` job for the country (Wikidata institutions and press).
2. **Crawl.** Queues a crawl of each of the country's Hub sources with the existing queue function and waits for the
   jobs through the queue, then for first-time processing of the documents they found.
3. **Verification.** A separate stage: asks the verification engine (`api/src/intel/verify.ts`) for a `recheck` run
   scoped to the country's published records, published institutions and pending candidates. If the engine is not
   installed, the run says so in the country's row and queues the existing "re-read official pages" job instead; no
   source checks are claimed.
4. **Collect.** Counts what entered the database during the run: new candidates, changed documents, record and status
   changes, sources that failed.

What it never does: it does not crawl or extract with code of its own, and **it publishes nothing**. Candidates stay
proposals under Verify. The only way a candidate becomes public during a run is the Hub's existing automatic
publication rule, which is off unless an admin switched it on, and which the run does not touch.

Failures: a source that fails is listed and the country goes on. A country fails when none of its sources could be
read, when its verification run failed, when an error occurred, or when it waited longer than the timeout (12 hours by
default). A failed country never stops the run. Final status: `completed` (no country failed), `partial` (some failed;
the list is in the run and in the report), `failed` (all failed). A crawl or processing job that failed and is waiting
for its retry does not hold a country back; the source is listed as failed with "retry pending".

## What must be running for the schedule to fire

The schedule is **not a system cron**. It is the job `hub-monthly` inside the **worker** process
(`api/src/worker.ts`, docker service `worker` in `deploy/docker-compose.yml`). The worker wakes every minute; the job

- starts the run for the previous month when the configured moment has come (settings key `intel.monthly`:
  `{ enabled, day, hour }`, default enabled, day 1, 00:00 UTC; editable by admins on the Monthly run page), and
- advances any running monthly run by one step.

So, for a run to start on the first of the month and to finish:

| Needed | Why |
|---|---|
| `worker` container running | It holds the schedule. If it is stopped at 00:00 on the 1st, nothing starts then. |
| `hub-monthly` not paused (AI & automation page) | A paused job neither starts nor advances a run. |
| `hub` job not paused, crawler not paused | The run only queues work; the `hub` job (every 5 minutes) does the crawling and processing. |
| Outbound network from the worker | Sources, Wikidata, GDELT. |
| An AI key (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY`) | Without one, documents are fetched but no candidates are extracted, and verification retrieves sources without assessing them. The run still finishes and says so. |
| Writable storage volume (`hub_storage`) | The archive is written at the end. If it cannot be written the run ends `partial` and the files can be generated again from the panel. |

If the worker was down at the scheduled moment, the run starts when the worker is back, for up to 3 days
(`catchupDays`). After that it is not started automatically: start it by hand. A worker deployed for the first time in
the middle of a month therefore does not start a run on its own.

A run is not one long process. Each tick reads the queue, moves each country one step if it can, saves and returns, so
a restart of the worker loses nothing: the next tick continues from the run row. Up to 6 countries are worked at a
time (`concurrency`). A full run takes many hours to days, depending on the queue.

Check it: the Monthly run page shows the next scheduled date, when the worker last ticked (with a warning if that was
more than five minutes ago), and the state of every country. On the server:
`docker compose -f deploy/docker-compose.yml logs worker --tail=50`.

## Starting it by hand

- Admin panel: Intelligence Hub → Monthly run → **Start now** (starts the run for the previous month).
- On the server: `docker compose -f deploy/docker-compose.yml exec worker node dist/worker.js hub-monthly`
  (locally: `npm run job -- hub-monthly`). Started by hand, the job starts the run for the previous month if it does
  not exist yet, whatever the schedule says, and advances it one step. The running worker does the rest.
- For a trial on one machine: `npm run hub:monthly -- drive 45 2026-10 --countries=AL,EE,NZ --sync-sources` starts a run
  limited to those countries and works the queue in the same process until the run finishes (or 45 minutes pass).
  `npm run hub:monthly -- status` prints the settings, the next date and the latest runs.

Other controls on the page: pause, resume, cancel (the run stays as the record of the month), retry failed countries,
recheck selected countries (they go through the cycle again inside the same run), generate report, generate Excel.
Every action is written to the audit trail.

## What is proven about the schedule, and what is not

Proven by tests with an injected clock (`api/test/monthly.test.ts`, no real waiting): nothing starts before the
configured day and hour; the run starts at that moment for the previous month; later ticks that day, and for the rest
of the month, start nothing; a cancelled run still holds its month; a changed day and hour are respected; a disabled
schedule starts nothing; the worker's scheduler includes the job; the job lock keeps two ticks apart.

Not proven: that the worker container on the live server is up at 00:00 UTC on the 1st, that it has network access
and keys at that time, and how long a full run over all jurisdictions takes. No full run has been made; the trial
covered three countries.

## Change monitoring between runs (M2.7, 18 Nov 2026)

The monthly run is the reconciliation; the official sources are now also watched in between
(`docs/CHANGE-DETECTION.md`). Worker `law-monitor` (every 6 hours) re-reads, weekly per address, the official address
of every published record, the website of every published institution and the official primary sources their claims
rest on, and reads each official legislative listing (gazettes, parliaments) once a week (`law_listing` jobs). Worker
`change-detect` (daily 03:25 UTC) also picks up the pages the weekly `hub-recheck` re-read: with AI off,
`process_document` versions the changed text and stops, and the change is now compared and turned into proposals by
fixed rules instead of waiting for AI extraction. Every detection is a proposal under Verify (or a review task when
there is no value to propose); nothing is overwritten; a page that answers 404/410 opens a "source unavailable" task and
changes nothing. The proposals of a month are counted in the run's "proposed updates" as before (they are
`intel_proposals` rows with `action = 'update'`). Each record and institution has a **legal timeline** in the admin.

## The archive

Storage root: `HUB_STORAGE_DIR` (default `api/storage/`, git-ignored). In Docker it is `/app/storage` on the named
volume `hub_storage`, mounted in **both** the `api` and the `worker` service: the worker writes the files, the API
serves them. Layout:

```
archive/<period>/internal/   internal workbook, internal CSVs, monthly report, run log
archive/<period>/public/     public workbook and CSVs (published records only)
archive/original/            the research snapshot the database started from: workbook v1.0.0, SPEC.md, codebook.json
evidence/                    text of retrieved sources (written by the verification engine)
```

Every file has a row in `intel_archives` (kind, filename, size, SHA-256, dataset version, record count, verification
coverage, internal flag). The dataset version is `<period>-r<n>`; `n` goes up each time the files of a run are written
again. The original artefacts are registered once.

Downloads go through the signed-in admin API only (`/admin/api/intel/monthly/archive/:id/download`), by archive id.
The path is resolved under the storage root and refused if it leaves it. The public API serves only the public
workbook and public CSVs of a finished run (`GET /v1/intel/dataset`, `GET /v1/intel/dataset/download?period=&format=xlsx|csv`),
is rate-limited, and never looks at a file marked internal or stored outside `archive/<period>/public/`.

"Compare two monthly versions" on the Archive page counts added, changed and removed rows between two runs from the
record ids and content checksums stored with each run; it does not open the Excel files.

## The workbook

An export of the database, never edited by hand: ids match the database, vocabulary is the Hub taxonomy, and the
variables of the original research snapshot are kept in "Methodology and Codebook". Sheets: Cover, Country Overview,
Policy and Regulatory Records, AI Strategies, Legislation and Regulations, Draft Legislation, Institutional
Developments, Implementation Progress, Source Registry, Verification Results, Monthly Changes, Unverified Records,
Methodology and Codebook, Data Dictionary.

- **Public** scope: published records only.
- **Internal** scope: also unpublished records and candidates, each flagged "awaiting verification", with review reasons
  and reviewer notes.
- A record without a verification decision says "not yet verified". Coverage is always given with its denominator.
- An instrument without implementation rows says "Not assessed". Implementation is never a percentage.

## Restoring an earlier version

There is deliberately no "restore the database to month X" button: it would overwrite verified work.

- **The whole database:** restore a database backup. Supabase's own backups, or the nightly dump in the `backups`
  volume: `docker compose -f deploy/docker-compose.yml exec backup sh -c 'pg_restore --no-owner -d "$DATABASE_URL" /backups/aipolicy-YYYY-MM-DD.dump'`
  (see `deploy/README.md`). Restore the `hub_storage` volume from the copy of the same day, so archive rows and files match.
- **One record:** Intelligence Hub → Records → the record → version history → restore. The restore is written as a new
  version with a reason.
- The archived workbooks show what the database held at the end of each run. They are a record, not a restore point.

## Backups

The database backup does **not** contain the files. Back up the `hub_storage` volume as well, for example nightly:

```
docker run --rm -v aipolicy_hub_storage:/data:ro -v /root/hub-storage-backups:/out alpine \
  tar czf /out/hub-storage-$(date -u +%F).tar.gz -C /data .
```

and copy the result off the server with the database dumps. A lost volume does not lose records (they are in the
database) but loses the archived files and the retrieved source texts; the archive page then shows "File missing"
for those rows, and a run's files can be generated again from the database as it is now, not as it was.

## Not done

- No full run over all jurisdictions has been made, and the schedule has not fired on a live server.
- CSV files are stored one by one; the API has no zip helper and none was added.
- Source failures do not change a run's status on their own (a run with every country done is `completed` even when
  some sources failed); they are listed in the run, the report and the log.
- Deleting old archive files is not automated.
