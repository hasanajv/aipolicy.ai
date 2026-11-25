# Going live: Hetzner server + Supabase database

The server (API, admin panel, automation worker, HTTPS, nightly backup) runs on a Hetzner server. The database runs on Supabase. The website runs on Netlify and calls `https://api.aipolicy.ai`.

```
aipolicy.ai (Netlify) ──► api.aipolicy.ai (Hetzner: API + admin + worker + HTTPS) ──► Supabase (database)
the app (the same website in app mode, installed from /get-app/) ─┘
```

The owner's step-by-step list is [`docs/LAUNCH-CHECKLIST.md`](../docs/LAUNCH-CHECKLIST.md). This page is the engineer's reference.

**Honest status (written 17 November 2026; still true on 26 November 2026):** nothing here has run on a real server yet. `setup.sh`, `update.sh` and `first-data.sh` were checked with `bash -n` and shellcheck and run end to end against stand-in `docker`, `ufw` and `git` commands; the server image was not built (no Docker where this was prepared), but its file layout was reproduced by hand and the server, the worker and every command on this page were run from it. The first real `docker build` is therefore the first real test: see "First-day checks" below.

## 1. Supabase (about 10 minutes)

1. Go to supabase.com and create a project:
   - Region **Central EU (Frankfurt)**, close to the Hetzner server.
   - Database password: use the **Generate a password** button and keep it safe.
2. Copy the connection string the server will use:
   - Open the project and click **Connect**.
   - Choose **Session pooler**, not "Transaction pooler" and not "Direct connection".
   - Copy the string that starts with `postgresql://postgres.…:5432/postgres`.
   - Replace `[YOUR-PASSWORD]` in it with your database password.
3. Optional extra safety: under **Project Settings → Data API**, switch the Data API off. aipolicy never uses it, and the server already locks every table against it.

**Plan:** the free plan works for testing. For the real launch, the Pro plan ($25 a month) adds daily backups and keeps the project from ever being paused.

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
- the Supabase connection string;
- the OpenAI key (optional at this point);
- your e-mail address and name, for the admin account.

It generates every other secret itself, writes `deploy/.env` and `deploy/Caddyfile`, opens only the web ports, builds and starts everything, waits until the server answers, and prints a temporary admin password. Open `https://api.aipolicy.ai/admin`, sign in, choose your own password, and turn on two-step login under **My account**.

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
| See whether all four parts run | `docker compose -f deploy/docker-compose.yml ps` (api, worker, caddy, backup) |
| Reset an admin password | `docker compose -f deploy/docker-compose.yml exec api node dist/admin/create-admin.js you@example.org "Your Name"` |
| Run one automation job now | `docker compose -f deploy/docker-compose.yml exec worker node dist/worker.js <job>` (names: `api/README.md`) |

Settings that `setup.sh` writes to `deploy/.env`: the database addresses (`MIGRATION_DATABASE_URL`, the owner you pasted, used
only for migrations and backups; `DATABASE_URL`, the runtime role `aipolicy_app` the server connects as), the domains, the allowed website origins, the generated secrets, `CAPTCHA_PROVIDER=none`, the e-mail sender, the AI keys and `OPENAI_MODEL`. Everything else has a default in the code; `api/.env.example` lists every setting with an explanation. Add a line to `deploy/.env` to change one.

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

- **Database connection:** always encrypted. The server checks Supabase's certificate (bundled in `api/certs/`, valid until 2031), so it cannot be tricked into talking to a fake database.
- **Supabase's public "Data API":** on every start the server switches on row-level security for every table and removes all rights from Supabase's `anon` and `authenticated` roles. Nobody can read or change aipolicy data through Supabase's web API, even with Supabase's public key.
- **Server firewall:** only SSH and HTTPS are open. The API is reachable only through HTTPS (Caddy, with automatic certificates).
- **Two database users:** the server, the worker and every command connect as `aipolicy_app`, which may read and write
  rows but cannot create, change or drop a table, a trigger or a function, cannot switch the activity log's protection off
  and cannot change or delete activity-log rows. Only migrations (applied automatically at start) and the nightly backup use
  the owner (`MIGRATION_DATABASE_URL`). `setup.sh` creates the role; `update.sh` moves an older server over once (and keeps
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

What is saved, every night at 01:30 UTC, by the `backup` container into the `backups` volume on the server:

- `aipolicy-YYYY-MM-DD.dump`: the whole aipolicy database (kept 30 days);
- `hub-storage-YYYY-MM-DD.tar.gz`: the Intelligence Hub files (kept 7 days).

In addition Supabase keeps its own daily backups on the Pro plan.

- **See that it ran:** `docker compose -f deploy/docker-compose.yml logs backup --tail=5` shows "backup written" and "hub files copied"; `docker compose -f deploy/docker-compose.yml exec backup ls -lh /backups` lists the files.
- **Run one now** (do this on the first day):
  `docker compose -f deploy/docker-compose.yml exec backup sh -c 'pg_dump --no-owner --no-privileges -n public -Fc -f /backups/aipolicy-manual.dump "${MIGRATION_DATABASE_URL:-$DATABASE_URL}" && ls -lh /backups'`
  If it stops with "server version mismatch", Supabase runs a newer PostgreSQL than the backup container: change `image: postgres:17` in `deploy/docker-compose.yml` to that version and run `bash deploy/update.sh`.
- **Copy them off the server.** A backup on the same server does not survive losing the server:
  `docker cp aipolicy-backup-1:/backups ./aipolicy-backups` puts them in a folder you can download with `scp`, or sync to object storage.
- **Restore the database** (stop the server first, so nothing writes during the restore):
  ```bash
  docker compose -f deploy/docker-compose.yml stop api worker
  docker compose -f deploy/docker-compose.yml exec backup sh -c 'pg_restore --clean --if-exists --no-owner --no-privileges -d "${MIGRATION_DATABASE_URL:-$DATABASE_URL}" /backups/aipolicy-YYYY-MM-DD.dump'
  docker compose -f deploy/docker-compose.yml run --rm --no-deps -T api node dist/db-roles-cli.js setup   # the runtime role's rights again (a restore recreates the tables)
  docker compose -f deploy/docker-compose.yml start api worker
  ```
- **Restore the Hub files:**
  `docker run --rm -v aipolicy_hub_storage:/data -v aipolicy_backups:/backups:ro alpine sh -c 'tar xzf /backups/hub-storage-YYYY-MM-DD.tar.gz -C /data'`
- **Never tested on a real server:** neither the nightly backup nor a restore has run against Supabase yet. Run a backup by hand on day one, and rehearse a restore into a second (free) Supabase project before relying on it.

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
3. `docker compose -f deploy/docker-compose.yml ps` shows api, worker, caddy and backup as running.
4. Admin → Settings → AI & automation shows OpenAI as configured. If it says the model is not available on your account, change `OPENAI_MODEL` in `deploy/.env` and run `bash deploy/update.sh`.
5. `bash deploy/first-data.sh`, then open the website's Intelligence Hub: countries show entries.
6. The aipolicy Monthly PDF: Admin → News & Newsletter → aipolicy Monthly → open any edition's PDF. It needs the Chromium that the server image installs; if the panel says "No browser is available", tell the engineer (the edition itself still works without the PDF).
7. A manual backup (above).

## Without Supabase

`api/docker-compose.yml` still runs everything, database included, on one server (see `api/README.md`).
