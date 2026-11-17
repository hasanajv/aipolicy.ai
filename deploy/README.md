# Going live: Hetzner server + Supabase database

The server (API, admin panel, news engine, HTTPS) runs on a Hetzner server. The database runs on Supabase. The website runs on Netlify and calls `https://api.aipolicy.ai`.

```
aipolicy.ai (Netlify) ──► api.aipolicy.ai (Hetzner: API + admin + worker + HTTPS) ──► Supabase (database)
the app ─────────────────┘
```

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
   - Image **Ubuntu 24.04**, type **CX22**.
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
   If GitHub asks for a password, use a personal access token (GitHub → Settings → Developer settings → Personal access tokens), not your account password.

The setup asks for:
- the website domain;
- the Supabase connection string;
- the OpenAI key (optional at this point);
- your e-mail address and name, for the admin account.

It generates every other secret itself, opens only the web ports, starts everything and prints a temporary admin password. Open `https://api.aipolicy.ai/admin`, sign in, choose your own password, and turn on two-step login under **My account**.

## Later

| To… | Run on the server |
|---|---|
| Install the latest code from GitHub | `bash deploy/update.sh` |
| Change a setting (OpenAI key, e-mail service…) | `nano deploy/.env`, then `bash deploy/update.sh` |
| See what the server is doing | `docker compose -f deploy/docker-compose.yml logs -f --tail=50` |
| Reset an admin password | `docker compose -f deploy/docker-compose.yml exec api node dist/admin/create-admin.js you@example.org "Your Name"` |

## The monthly Intelligence Hub run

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
- **Secrets:** all live in `deploy/.env`, readable only by root and never committed to GitHub.
- **Backups:**
  - Supabase's own daily backups (Pro plan).
  - A nightly copy at 01:30 UTC on the server, kept 30 days in the `backups` volume.
  - The Intelligence Hub files in the `hub_storage` volume are **not** in the database backup. Copy that volume too, for example: `docker run --rm -v aipolicy_hub_storage:/data:ro -v /root/hub-storage-backups:/out alpine tar czf /out/hub-storage-$(date -u +%F).tar.gz -C /data .` and move the result off the server with the database dumps.
  - To restore that copy: `docker compose -f deploy/docker-compose.yml exec backup sh -c 'pg_restore --no-owner -d "$DATABASE_URL" /backups/aipolicy-YYYY-MM-DD.dump'`.

## Without Supabase

`api/docker-compose.yml` still runs everything, database included, on one server (see `api/README.md`).
