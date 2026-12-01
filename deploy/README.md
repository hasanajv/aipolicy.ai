# Going live: one Hetzner server, database included

Everything except the website runs on one Hetzner server: the database (PostgreSQL 17), the API and admin panel, the automation worker, HTTPS and the nightly backup. The website runs on Netlify and calls `https://api.aipolicy.ai`. The Netlify build stops unless `PUBLIC_FEATURE_PROFILE` (`prelaunch` or `launch`) is set in Netlify's environment variables (`docs/ACTIVATION-CHECKLIST.md`, "Deploy safety"); the scripts in this folder do not build the website. Owner decision of 30 November 2026 (`docs/architecture/DECISIONS.md`, option b): no Supabase; the backups are copied off the server, encrypted.

```
aipolicy.ai (Netlify) ──► api.aipolicy.ai (Hetzner: API + admin + worker + HTTPS + database + backup) ──► encrypted backups off the server
the app (the same website in app mode, installed from /get-app/) ─┘
```

The owner's step-by-step list is [`docs/LAUNCH-CHECKLIST.md`](../docs/LAUNCH-CHECKLIST.md). This page is the engineer's reference.

**Honest status (written 17 November 2026; database part rewritten 1 December 2026):** nothing here has run on a real server yet. `setup.sh`, `update.sh`, `restore.sh` and `first-data.sh` were checked with `bash -n` and shellcheck, and `docker-compose.yml` with `docker compose config`; the server image was not built and the database container was not started (no Docker where this was prepared). The first real `docker compose up` is therefore the first real test: see "First-day checks" below.

## 1. The database (nothing to do)

The database is the `db` service in `deploy/docker-compose.yml`: the official PostgreSQL 17 image, the same version the backup container uses. You do not create an account or copy a connection line: `setup.sh` does everything.

- **Passwords:** `setup.sh` makes two long random passwords on the server and writes them only into `deploy/.env` (never on the screen): one for the database owner `aipolicy` (`POSTGRES_PASSWORD`, also inside `MIGRATION_DATABASE_URL`), used for database updates, backups and restores; one for `aipolicy_app` (inside `DATABASE_URL`), the user the server works as. Do not change them by hand; if you ever do, change `POSTGRES_PASSWORD` and the one in `MIGRATION_DATABASE_URL` together, then run `bash deploy/update.sh` (it sets the owner's password to `POSTGRES_PASSWORD` on every run).
- **Not reachable from the internet:** the database has no open port. Only the `api`, `worker` and `backup` containers reach it, over a private Docker network with no route outside.
- **Where the data lives:** the Docker volume `aipolicy_pgdata`. Never delete it (`docker compose down -v` would). It is in every nightly backup (`db.dump` in the bundle, "Backups and restoring" below).
- **Sized for the small server** (2 vCPU, 4 GB, shared with everything else): 512 MB of shared buffers, at most 60 connections, the JIT compiler off (it made some pages 50 times slower), queries slower than 1 s written to its log without their values (`docker compose -f deploy/docker-compose.yml logs db --tail=50`). Data checksums are on, so damaged disk blocks are reported instead of read silently.
- **A database prompt, when the engineer needs one:** `docker compose -f deploy/docker-compose.yml exec db psql -U aipolicy -d aipolicy`.
- **Extensions:** the migrations add `pg_trgm` and `unaccent` themselves (both in the official image). Semantic search uses its built-in fallback (`real[]` embeddings ranked in the application) because the official image has no `pgvector`; that is fine up to tens of thousands of text pieces. To add it later, replace the image with `pgvector/pgvector:pg17` (the same PostgreSQL 17 with the extension; existing data stay) and run `bash deploy/update.sh`.
- **Upgrading PostgreSQL** to a new major version (18 and later) is not automatic: make a backup, then restore it into the new version (`docs/OPERATIONS.md` §9). Minor updates (17.x) come with `docker compose -f deploy/docker-compose.yml pull db` followed by `bash deploy/update.sh`.

**Optional: a managed database instead.** If the database should one day move to a hosted PostgreSQL service (Supabase or another provider), put its owner address into `MIGRATION_DATABASE_URL` and the `aipolicy_app` address into `DATABASE_URL` in `deploy/.env`, restore the newest backup there (`bash deploy/restore.sh live …` works with any address), and run `bash deploy/update.sh`. The server checks a hosted database's TLS certificate (`DATABASE_SSL_CA`; Supabase's root is bundled in `api/certs/`). The local `db` container then still runs, idle and empty.

## 2. Hetzner (about 15 minutes)

1. At hetzner.com/cloud, create a server:
   - Image **Ubuntu 24.04**, the small shared type with **2 vCPU and 4 GB memory** (called CX22 or CX23, depending on the year).
   - Location **Falkenstein** or **Nuremberg** (Germany).
   - Set a root password.
2. At your domain registrar, add a DNS record: type **A**, name **api**, value = the server's IP address.
   - Optional: another A record named **admin**, for `admin.aipolicy.ai`.
3. Log in to the server: `ssh root@<server IP>`.
4. Download the code and run the setup:
   ```bash
   git clone https://github.com/hasanajv/aipolicy.ai.git
   ```
   ```bash
   cd aipolicy.ai && bash deploy/setup.sh
   ```
   GitHub asks for a user name and a password: the password is a personal access token (GitHub → Settings → Developer settings → Fine-grained tokens, read-only access to this repository), not your account password. `update.sh` asks for it again each time.

The setup asks for:
- the website domain;
- the OpenAI key (optional at this point);
- your e-mail address and name, for the admin account.

It generates every secret itself (the database passwords too), writes `deploy/.env` and `deploy/Caddyfile`, opens only the web ports, builds and starts the database and then everything else, waits until the server answers, and prints a temporary admin password. Open `https://api.aipolicy.ai/admin`, sign in, choose your own password, and turn on two-step login under **My account**.

Both the API and the worker bring the database up to date when they start (the migrations in `api/migrations`, applied once each, under a database lock so the two never run them at the same time). There is no separate "migrate" step.

## 3. First data load (once)

A new database has the country list and the settings, but no Intelligence Hub entries and no studies. Load them once, after the setup:

```bash
bash deploy/first-data.sh
```

It runs these commands inside the `api` container, in this order (you can also run them one by one):

| Step | Command (prefix each with `docker compose -f deploy/docker-compose.yml exec api`) | What it does |
|---|---|---|
| 1 | `node dist/intel/snapshot.js` | Imports the research snapshot `api/data/snapshot-2026-11` as proposals (538). Nothing is public yet. |
| 2 | `node dist/intel/verify-export.js import` | Loads the stored source checks for that snapshot (3 runs, 1,033 source checks, 611 decisions) with their original dates. No web requests, no AI. |
| 3 | `node dist/intel/snapshot-publish.js` | Publishes the entries whose source check passed. The rest (23 at the time of writing) stay in the admin panel for an editor. |
| 4 | `node dist/algorithms/import.js` | Loads the Global Algorithm Register, the Hub's second database, from `api/data/algorithm-register/snapshot-2026-11` (9,821 systems, 77 sources of which 36 hold systems) and writes its Excel export to the storage volume. No web requests, no AI. |
| 5 | `node dist/incidents/import.js` | Loads the AI Incident Map of the Bias Registry from `api/data/incident-map/snapshot-2026-11`. Every case arrives **in review**; none is public until a person publishes it. No web requests, no AI. |
| 6 | `node dist/jobs/initial-collections-cli.js` | Loads the initial collections of the observatories (Enforcement & Litigation, Impact Assessments, Evaluations, Standards Implementation, Accountability & Remedy, Governance Implementation) from `api/data/snapshot-2026-11/verification/observatories-2026-11-24/` (the candidates and the verdicts of the independent source check of 24 November 2026), publishes what passed (owner decision of 24 November 2026), holds the rest for the Review list, applies the corrections of the accuracy audit of 26 November 2026, and brings the review list, coverage, the search index and the dataset snapshots in step. No web requests, no AI. In development: `npm run observatories:publish-initial` in `api/`. |
| 7 | `node dist/experiments/import-study-cli.js data/studies/module-2-conjoint.json --by "Your Name"` | Creates the study "AI tools in welfare offices" as a **draft**. |
| 7 | `node dist/experiments/import-study-cli.js data/studies/module-3-inbox.json --by "Your Name"` | Creates the study "Administrative decision-making in social assistance: an inbox task" as a **draft**. |

Every step can be repeated safely: what is already there is skipped. The studies are never launched from the command line. In the admin panel (Research → Experiments) each one needs its texts confirmed, a review by a second person and a launch. Module 2 has **no hypotheses** in its file: they must be written before it can be sent for review (`docs/STUDY-MODULE-2.md`).

The AI-only benchmark of the inbox study costs AI money and is started deliberately, never by the setup: `docker compose -f deploy/docker-compose.yml exec api node dist/experiments/arm2-cli.js inbox-task-social-assistance --dry-run` shows what would be sent (see `docs/STUDY-MODULE-3.md`).

## Later

| To… | Run on the server |
|---|---|
| Install the latest code from GitHub | `bash deploy/update.sh` |
| Change a setting (OpenAI key, e-mail service…) | `nano deploy/.env`, then `bash deploy/update.sh` |
| See what the server is doing | `docker compose -f deploy/docker-compose.yml logs -f --tail=50` |
| See whether all five parts run | `docker compose -f deploy/docker-compose.yml ps` (db, api, worker, caddy, backup) |
| Reset an admin password | `docker compose -f deploy/docker-compose.yml exec api node dist/admin/create-admin.js you@example.org "Your Name"` |
| Run one automation job now | `docker compose -f deploy/docker-compose.yml exec worker node dist/worker.js <job>` (names: `api/README.md`) |

Settings that `setup.sh` writes to `deploy/.env`: the database password and addresses (`POSTGRES_PASSWORD`, the owner's
password in the `db` container; `MIGRATION_DATABASE_URL`, the owner, used only for migrations, backups and restores;
`DATABASE_URL`, the runtime role `aipolicy_app` the server connects as), the domains, the allowed website origins, the generated secrets, `CAPTCHA_PROVIDER=none`, the e-mail sender, the AI keys and `OPENAI_MODEL`. Everything else has a default in the code; `api/.env.example` lists every setting with an explanation. Add a line to `deploy/.env` to change one.

## What runs by itself (the `worker` container)

| Job | When (UTC) | Where to see it |
|---|---|---|
| News collection and drafting (`news`) | every 10 minutes | Admin → AIPolicy News |
| Publishing scheduled articles (`news-publish`) | every minute | Admin → AIPolicy News |
| Daily Briefing (`news-daily`) | daily 19:40 | Admin → AIPolicy News |
| Intelligence Hub crawler and queue (`hub`, `hub-schedule`) | every 5 and 30 minutes | Admin → Intelligence Hub → Crawler |
| Hub re-check of published records (`hub-recheck`) | Sundays 04:15 | Admin → Intelligence Hub |
| **Hub monthly run** (`hub-monthly`) | day 1 of the month, 00:00 | Admin → Intelligence Hub → Monthly run |
| **Algorithm Register refresh** (`register-monthly`) | day 1 of the month, 00:00 (the Hub monthly run's schedule) | Admin → Intelligence Hub → Algorithm Register |
| aipolicy Monthly, the newsletter (job `weekly`: the job keeps its old name) | checked every minute: a **draft** edition is made after each finished monthly update run; an edition is sent **only after a person approved and published it** — nothing is sent by itself | Admin → News & Newsletter → aipolicy Monthly |
| Reader e-mail updates, study invitations | hourly / every minute | Admin → Audience |
| Registry pulse | every other Monday 06:00 | Admin → Bias Reports |
| Retention (deleting what must not be kept) | daily 03:30 | Admin → Settings → AI & automation |

Admin → Settings → **AI & automation** lists every job with its last run and lets an admin pause one. Nothing is published or e-mailed without a person's approval unless automatic publishing is switched on in the news settings (off by default).

### The monthly Intelligence Hub run

Once a month the Hub goes through every jurisdiction (sources, records, verification) and writes an archive. Full description: [`docs/HUB-MONTHLY.md`](../docs/HUB-MONTHLY.md). What matters on the server:

- **It is not a system cron.** The schedule lives in the `worker` container (job `hub-monthly`, checked every minute). Default: day 1 of the month, 00:00 UTC, for the month that just ended. Admins change it in the admin panel under Intelligence Hub → Monthly run.
- **The `worker` container must be running** at that time, with network access, and the jobs `hub-monthly` and `hub` must not be paused. If the worker was down, the run starts when it is back, for up to 3 days; after that, start it by hand.
- **To start it by hand:** the **Start now** button on the Monthly run page, or `docker compose -f deploy/docker-compose.yml exec worker node dist/worker.js hub-monthly`.
- **To check it:** the Monthly run page shows the next date, when the worker last ticked and every country's state; `docker compose -f deploy/docker-compose.yml logs worker --tail=50` shows the worker.
- **Files** (workbooks, CSVs, monthly report, run log, retrieved source texts) are stored in the named volume `hub_storage`, mounted at `/app/storage` in both the `api` and the `worker` container (`HUB_STORAGE_DIR`). They are downloaded through the admin panel only; the public site can fetch the public workbook through the API.
- **Not yet exercised in production:** the automatic start has been proven in tests with a simulated clock and in a three-country trial, not on this server. Check the Monthly run page on the first of the month.

## What protects the data

- **The database never leaves the server:** it has no open port and sits on a private Docker network that only the API, the worker and the backup can reach (no encryption is needed on that internal link). Its owner password and the server's own password are random, 64 characters, and only in `deploy/.env`. (With a managed database instead, the connection is encrypted and its certificate checked; on Supabase the server also locks Supabase's automatic web API on every start.)
- **Server firewall:** only SSH and HTTPS are open. The API is reachable only through HTTPS (Caddy, with automatic certificates).
- **Two database users:** the server, the worker and every command connect as `aipolicy_app`, which may read and write
  rows but cannot create, change or drop a table, a trigger or a function, cannot switch the activity log's protection off
  and cannot change or delete activity-log rows. Only migrations (applied automatically at start), the nightly backup and
  a restore use the owner (`MIGRATION_DATABASE_URL`, the database's administrator `aipolicy`). `setup.sh` creates the role; `update.sh` moves an older server over once (and keeps
  the previous `deploy/.env` as `deploy/.env.before-runtime-role`; if the role cannot be set up it puts the old file back).
  Check it at any time: `docker compose -f deploy/docker-compose.yml run --rm --no-deps -T api node dist/db-roles-cli.js check`
  (only `ok` / `FAIL` lines). Details: `docs/OPERATIONS.md` §5.4.
- **Request limits:** per visitor (forms, sign-in, search, lists, downloads), across all visitors together
  (`RATE_LIMIT_GLOBAL_RPS` 200 per second, `RATE_LIMIT_GLOBAL_BURST` 400, `RATE_LIMIT_GLOBAL_CONCURRENCY` 32 at once; the
  admin panel its own `RATE_LIMIT_ADMIN_RPS` 30 / `_BURST` 120; requests with an API key their own `RATE_LIMIT_KEYED_RPS`
  200 / `_BURST` 400 besides each key's limit; `/v1/health` and `/v1/ready` never limited), and at the
  edge in Caddy (below). Over a limit the answer is 429 "try again in a second".
- **Secrets:** all live in `deploy/.env`, readable only by root and never committed to GitHub. **Copy that file to a password manager once**: without `REPORT_ENCRYPTION_KEYS` the bias reports in any backup cannot be read, by anyone.

## Backups and restoring

Full description and the owner's step-by-step instructions: [`docs/OPERATIONS.md` §9](../docs/OPERATIONS.md) (WP7.2,
1 December 2026). In short:

- **Every night at 01:30 UTC** (`BACKUP_TIME`) the `backup` container (`deploy/backup/`) dumps the database (one
  snapshot, with the row count of every table in a manifest) and archives the stored files (`hub_storage`), encrypts the
  bundle with **age** to the owner's public key (`BACKUP_AGE_RECIPIENTS`; the private key is never on the server),
  copies it **off the server** with rclone (`BACKUP_REMOTE` + `RCLONE_CONFIG_*`, e.g. a Hetzner Storage Box or any
  S3-compatible bucket), checks the copy and applies the retention policy (7 daily, 4 weekly, 12 monthly; the newest 2
  stay on the server). Settings: `deploy/backup.env.example`; values only in `deploy/.env`.
- **`update.sh` makes a backup before every update** and stops, with nothing changed, if it fails.
- **Alerts:** after every attempt the container writes `backup-status.json` (volume `backup_status`); Admin → System
  health shows it and the alert job e-mails a failed backup, no backup for 26 hours, or backups kept on the server only.
- **See it:** `docker compose -f deploy/docker-compose.yml logs backup --tail=20`; `bash deploy/restore.sh list`.
- **Run one now:** `docker compose -f deploy/docker-compose.yml run --rm --no-deps -T backup backup.sh manual`.
- **Monthly restore drill** (scratch copy, every table's row count checked, a temporary API asked public questions, then
  deleted; the live site is not touched): `bash deploy/restore.sh drill`.
- **Disaster recovery:** `bash deploy/restore.sh live <backup name>` (asks for the private key and for `RESTORE`).
- **Rehearsed** on 1 December 2026 on a copy of the real data (293 tables, 288,548 rows, 610 files: all equal after the
  restore; backup 8 s, restore 42 s; `docs/OPERATIONS.md` §9.7). The Docker parts have not run on a real server yet.

Files of the older nightly backup (`aipolicy-YYYY-MM-DD.dump`, `hub-storage-YYYY-MM-DD.tar.gz`) are still deleted after
30 and 7 days; they can be restored by hand with `pg_restore` (see §9.7 for the three pitfalls the new restore script
handles).

## Limits at the edge (Caddy)

`setup.sh` writes these into `deploy/Caddyfile` (stock Caddy, no plugin): a request must send its headers within 10 s and
its body within 60 s (slow-sending clients cannot hold connections open), headers may be at most 16 KB, a body at most
11 MB (the largest upload, an ethics document, is 10 MB; the API itself refuses anything else above 64 KB), idle
connections close after 2 minutes. After changing the Caddyfile: `docker compose -f deploy/docker-compose.yml restart caddy`.

**Optional: a request rate per visitor address in Caddy.** Stock Caddy has no rate limiter; it needs the
`caddy-ratelimit` module (github.com/mholt/caddy-ratelimit) built in. The API already limits per visitor and globally, so
this is a second fence for a flood that should not even reach the API. To use it:

1. `deploy/caddy.Dockerfile`:
   ```dockerfile
   FROM caddy:2.8-builder AS build
   RUN xcaddy build --with github.com/mholt/caddy-ratelimit
   FROM caddy:2.8
   COPY --from=build /usr/bin/caddy /usr/bin/caddy
   ```
   (pin the module to a tagged release or commit you have checked: `--with github.com/mholt/caddy-ratelimit@<version>`).
2. In `deploy/docker-compose.yml`, service `caddy`: replace `image: caddy:2.8` with `build: { context: ., dockerfile: caddy.Dockerfile }`.
3. In `deploy/Caddyfile`, add `order rate_limit before reverse_proxy` inside the global `{ … }` block, and inside the
   `(aipolicy_api)` block, before `reverse_proxy`:
   ```
   rate_limit {
     zone per_visitor {
       key    {remote_host}
       events 600
       window 1m
     }
   }
   ```
   600 requests a minute per address is ten a second, well above what one person's browser or the app sends (a page
   fires a handful of requests) and below what a script hammering one address would. The API's own per-visitor
   limits stay as they are.
4. `bash deploy/update.sh` (it rebuilds the images). Check: `docker compose -f deploy/docker-compose.yml logs caddy --tail=20`.

Not switched on by default: it adds a build step and a third-party module to the server, which the owner should decide.

## First-day checks (things that could not be tested before a real server existed)

1. `bash deploy/setup.sh` finishes with "Server running and database ready". If the build fails, the lines above the error name the step.
2. `https://api.aipolicy.ai/v1/health` shows `{"ok":true}`; `https://api.aipolicy.ai/admin` shows the sign-in page.
3. `docker compose -f deploy/docker-compose.yml ps` shows db (healthy), api, worker, caddy and backup as running. `docker compose -f deploy/docker-compose.yml logs db --tail=30` ends with "database system is ready to accept connections" and shows no error.
4. Admin → Settings → AI & automation shows OpenAI as configured. If it says the model is not available on your account, change `OPENAI_MODEL` in `deploy/.env` and run `bash deploy/update.sh`.
5. `bash deploy/first-data.sh`, then open the website's Intelligence Hub: countries show entries.
6. The aipolicy Monthly PDF: Admin → News & Newsletter → aipolicy Monthly → open any edition's PDF. It needs the Chromium that the server image installs; if the panel says "No browser is available", tell the engineer (the edition itself still works without the PDF).
7. A manual backup and the first restore drill ("Backups and restoring" above).
