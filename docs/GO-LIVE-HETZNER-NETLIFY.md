# Going live: Hetzner (server) and Netlify (website), step by step

> **Owner note, 7 Dec 2026 — read before choosing hosting.** On 7 Dec the owner compared providers in chat and asked to be reminded of this when setting up the platform live:
> - **Render alone can run all of aipolicy**: website (Static Sites, free), API (Web Service), background jobs (Background Worker / Cron Jobs) and database (Render Postgres). One account, one bill, servers in Europe. Estimate about **$50–60/month** at launch (lean ≈ $20–35, comfortable ≈ $95); news pictures and exports need a disk (small extra) or later a file store (Cloudflare R2 / Amazon S3).
> - **Netlify, Supabase and Vercel are optional upgrades, not needed.** Netlify / Vercel = website only (~$0–20/month); Supabase = database only (Pro $25/month; use only its database, not its log-in, which aipolicy already has). None of the three runs the API or background jobs. Vercel not recommended (free plan not allowed for this use; paid plan per person).
> - **This guide's Hetzner + Netlify plan** is cheaper (about €5–8 + €4 backups a month) but needs more hands-on server care. Decide between "Hetzner + Netlify" (cheapest) and "everything on Render" (simplest) at go-live. Check current prices first; AI usage (OpenAI, Claude) is billed separately.
> - Credit programs (apply 1–2 months before "switch AI on" / "go live"): OpenAI Researcher Access, Anthropic AI for Science, then AWS Activate (covers hosting + Claude via Bedrock) once aipolicy is a registered organisation.

Written 2 Dec 2026 for the owner. Plain words; every step says who does it. It builds on the existing checklist
`docs/LAUNCH-CHECKLIST.md` (the full detail of each step is there; numbers like "3.4" refer to it) and on the server
scripts in `deploy/` (`deploy/README.md` is the engineer's reference).

- **You**: only you can do it (accounts, payments, passwords, DNS, approvals).
- **Engineer**: the assistant in a Claude session.
- **Together**: you type on your own computer, the assistant tells you what to type and reads the results with you.

**Golden rule: never paste a password, key, token or the contents of `deploy/.env` into a chat or an e-mail.** Type them only
where this guide says, and keep them in a password manager.

---

## How it fits together

```
visitors ──► aipolicy.ai  (Netlify: the website and the installable app, static pages, free)
                 │  live data (news, databases, forms, search)
                 ▼
             api.aipolicy.ai  (one Hetzner server in Germany, about €5–8 a month):
                 database (PostgreSQL) · API · admin panel · worker (monthly updates, collection) · HTTPS · nightly backup
                 │
                 ▼
             encrypted backups, copied every night to separate storage (Hetzner Storage Box, about €4 a month)
```

- The **website** is built by Netlify from GitHub every time new code reaches the `main` branch.
- The **server** holds all data. The admin panel is at `https://api.aipolicy.ai/admin` (optionally `admin.aipolicy.ai`).
- If the server is down, the website still opens, but live data waits until the server is back.

---

## Stage 0. Before anything goes online (Engineer, with your OK)

These must be true first. Plan going live **after the Monday job is fully finished.**

1. **Monday's work is complete and tested** (its completeness audit and full test suite pass).
2. **Merge the work branch into `main`.** Both Netlify and the server take `main`, which today is from before this
   week's work. Your rule: only after full tests, and only on your "yes, merge to main".
3. **The server's first data load includes everything.** Done 8 Dec 2026: `deploy/first-data.sh` loads the data
   baseline exported from the preview database (every dataset with its states, versions, snapshots and series), checked
   on an empty database (every table the same as the preview), then the monthly files committed since. Before going
   live, export the baseline again if the previews changed after 8 Dec (`api/data/monthly/README.md`,
   docs/HOW-MONTHLY-UPDATES-WORK.md).
4. **Spam protection on the forms** (Cloudflare Turnstile, checklist step 8.1) is built, or you accept launching with
   rate limits only.
5. **The launch checklist is brought up to date** with today's structure (8 databases + 4 observatories, the app's tabs,
   what is hidden). The engineer refreshes `docs/LAUNCH-CHECKLIST.md` in the same session as the merge.

**What the engineer cannot do for you:** create accounts, pay, receive verification codes, or type secrets. Everything
else can be done together.

---

## Stage 1. Accounts (You, about 1 hour)

| # | Account | What to do | Cost |
|---|---|---|---|
| 1 | **Password manager** | 1Password, Bitwarden or similar. Every secret below goes here. | free–€3/month |
| 2 | **Hetzner Cloud** (hetzner.com/cloud) | Create an account (Hetzner may ask for ID verification; allow a day). Create a **project** "aipolicy". | — |
| 3 | **Netlify** (netlify.com) | Sign up **with your GitHub account** (so it can see the repository). | free plan |
| 4 | **GitHub token** | GitHub → Settings → Developer settings → **Fine-grained tokens** → access to **hasanajv/aipolicy.ai** only, **Contents: Read-only**, expiry 1 year. Save it. The server asks for it at each update. | free |
| 5 | **Domain registrar** | Find the login where aipolicy.ai was bought. You will add DNS records there. | yearly, as today |
| 6 | **Backup storage** | Hetzner Console → **Storage Boxes** → the smallest size (BX11, 1 TB). Note its username and host; set a password. | about €4/month |
| 7 | **OpenAI** (optional now) | Not needed: AI stays **off** until you say "switch AI on". The setup lets you leave the key empty. | — |
| 8 | **E-mail** (can wait for Stage 5) | a mailbox for info@aipolicy.ai, and an EU sending service (Brevo, Mailjet or Postmark). | a few €/month |

**Data-protection paperwork (You, 10 minutes, same day):**
- Hetzner: Console → your account → **Data Processing Agreement** (Auftragsverarbeitungsvertrag): accept it online.
- Netlify: accept Netlify's Data Processing Addendum (on their legal pages; the free plan uses the standard online DPA).
- Your privacy page must name Hetzner (server, Germany) and Netlify (website delivery) as processors. The engineer
  checks the wording and shows you any change before it goes live.

---

## Stage 2. The server on Hetzner (Together, about 45 minutes) — first real test

**2.1 Create the server (You, in the Hetzner Console)**
- **Add server** → location **Falkenstein** or **Nuremberg** → image **Ubuntu 24.04**.
- Type: **shared vCPU, x86, 2 vCPU / 4 GB** (called **CX23** today; CX22 on older lists).
- Networking: keep **public IPv4** and **IPv6** on (IPv4 costs a little extra; it is needed).
- **SSH key (recommended instead of a password):** on your own computer, open Terminal and run
  `ssh-keygen -t ed25519` (press Enter three times), then `cat ~/.ssh/id_ed25519.pub` and paste that one line into
  Hetzner's "SSH keys". The private key never leaves your computer.
- **Backups:** tick Hetzner's own backups (+20% of the server price). It is a second safety net beside aipolicy's
  encrypted nightly backup.
- **Firewall:** create a Hetzner firewall that allows only **22 (SSH), 80 and 443 (TCP) and 443 (UDP)** inbound, and
  attach it. (The setup also turns on the server's own firewall with the same ports.)
- Name it `aipolicy-1`, create it, and note its **IPv4 address** (and IPv6).

**2.2 DNS for the server (You, at the registrar)**
- Record **A**, name `api`, value = the server's IPv4. Record **AAAA**, name `api`, value = its IPv6.
- Optional: the same two records named `admin` (for `admin.aipolicy.ai`).
- Wait until `api.aipolicy.ai` points to the server (minutes to an hour; the engineer can check it for you).

**2.3 Set up (Together)** — on your computer's Terminal:
```bash
ssh root@<server IPv4>
```
then on the server:
```bash
git clone https://github.com/hasanajv/aipolicy.ai.git
```
(user name: your GitHub name; password: the **token** from Stage 1, not your GitHub password)
```bash
cd aipolicy.ai && bash deploy/setup.sh
```
It asks for the website domain (Enter = aipolicy.ai), the OpenAI key (press Enter to leave it empty), your e-mail and
name. It builds everything (5–10 minutes the first time), creates the database and its passwords, turns on HTTPS, and
prints a **temporary admin password**. If it stops with an error, show the engineer the last 30 lines (they contain no
secrets).

**2.4 Check (You)**
- `https://api.aipolicy.ai/v1/health` shows `{"ok":true}`; a minute later `https://api.aipolicy.ai/v1/ready` shows `"status":"ready"`.
- `https://api.aipolicy.ai/admin`: sign in with the temporary password, choose your own, set up **two-step sign-in**
  with an authenticator app, and **save the ten recovery codes** in the password manager.

**2.5 Save the server's secrets (You)** — on the server: `cat deploy/.env`, copy **all** of it into the password manager.
Without it, bias reports in backups can never be read and every staff member must re-enrol two-step sign-in.
Copy it again whenever `update.sh` says `deploy/.env` changed.

**2.6 Off-server backups (Together, 20 minutes)** — checklist step 3.8 and `docs/OPERATIONS.md` §9.2:
- On **your own computer**: install `age`, run `age-keygen`, save the **private** key (`AGE-SECRET-KEY-1…`) in the password
  manager **and** on a USB stick. Without it no backup can ever be opened.
- On the server: put the **public** key (`age1…`) and the Storage Box details into `deploy/.env` (the engineer shows the
  exact lines from `deploy/backup.env.example`), run `bash deploy/update.sh`; its last backup line must say `off-site: ok`.
- Copy `deploy/.env` to the password manager again.

**2.7 Lock the door (Together, 5 minutes)** — once you can log in with your SSH key, switch off password log-ins for SSH
(the engineer gives you the two commands). Ubuntu installs security updates by itself (`unattended-upgrades`); the
engineer checks it is on.

## Stage 3. Load the data (Together, 15 minutes) — first real test

```bash
bash deploy/first-data.sh
```
It loads the data baseline: every database and observatory as the previews show it, with the same published, awaiting
review and held states, then any monthly research files committed since. It sends no e-mail, calls no AI and is
safe to run twice. Its step 2 compares every table with the baseline and must say "all the same"; the per-dataset table
of 8 Dec 2026 is in docs/checks/PHASE5-TESTS.md.

## Stage 4. The website on Netlify (You, 20 minutes, engineer on hand) — first real test

**4.1 Connect the repository**
- Netlify → **Add new project → Import an existing project → GitHub** → choose **hasanajv/aipolicy.ai**.
- Branch to deploy: **main**. The build settings are read from `netlify.toml` (base `site`, command `npm run build`,
  publish `dist`, Node 22). Do not change them.

**4.2 The one setting you must add first** (or the build stops on purpose):
- Project configuration → **Environment variables → Add a variable**: key `PUBLIC_FEATURE_PROFILE`, value
  **`prelaunch`** (shows only what operates). On the launch day it becomes **`launch`** (Stage 8). Same value for all
  deploy contexts.
- Then **Deploys → Trigger deploy**. One build takes about 5 minutes. **First real test** of the build on Netlify: if
  it fails, copy the last 50 lines of the deploy log to the engineer.

**4.3 Project name** — Project configuration → General → **Change project name** to `aipolicy` (so the address is
`aipolicy.netlify.app`). If that name is taken, tell the engineer the name you got: one line in `netlify.toml` must match,
otherwise the netlify.app address shows a duplicate of the site to search engines.

**4.4 Domain**
- **Domain management → Add a domain** → `aipolicy.ai`, then also `www.aipolicy.ai`.
- At your registrar, add the records Netlify shows: for `aipolicy.ai` an **A** record (Netlify shows the address, usually
  `75.2.60.5`), for `www` a **CNAME** to `aipolicy.netlify.app`. If the registrar supports ALIAS/ANAME, Netlify may suggest that instead.
- Set **aipolicy.ai as the primary domain**; www becomes an alias (one 301 to aipolicy.ai).
- **HTTPS** switches on by itself (minutes to a few hours). Then turn on **Force HTTPS** if offered.
- If aipolicy.ai shows another website today, these records replace it.

**4.5 Check (You)** — open https://aipolicy.ai, a database page, a record, the observatories, search, and
`/robots.txt`, `/sitemap-index.xml`, `/news-sitemap.xml`. Live data must load (the server only talks to aipolicy.ai,
so the netlify.app address forwards there).

**4.6 The rebuild hook (Together)** — Netlify → Project configuration → Build & deploy → **Build hooks → Add build hook**
(name "aipolicy server", branch `main`). Put its address in `deploy/.env` as `SITE_REBUILD_HOOK=` and run
`bash deploy/update.sh`. The server then asks Netlify for a rebuild only when something was published or changed, at
most every 6 hours. **Check the free plan's build allowance** (Netlify → Usage): Netlify moved new accounts to a
credit-based free plan in 2025, and frequent rebuilds can use it up. If it looks tight, the engineer sets the hook to at
most once a day, or you choose Netlify's paid plan.

## Stage 5. E-mail (Together, 1 hour + up to a day of DNS waiting)

Checklist phase 7. Until this is done the server sends **no e-mail**: no newsletter confirmation, no sign-in links, no
contact notifications.
1. Mailbox for **info@aipolicy.ai**.
2. Sending service (Brevo, Mailjet or Postmark, EU): add the sending domain **mail.aipolicy.ai**, add the **SPF, DKIM,
   DMARC** records it shows at the registrar.
3. On the server: `nano deploy/.env` → `SMTP_URL=` (and `MAIL_DKIM_SELECTOR=`), save, `bash deploy/update.sh`.
4. Admin → News & Newsletter → aipolicy Monthly → **Deliverability** shows OK; send a test to yourself; subscribe on
   the website with your own address.

## Stage 6. Safety checks (Together, 1 hour, before announcing)

1. **Restore drill:** `bash deploy/restore.sh drill` (paste the private backup key when asked). It must end with
   "Restore drill passed". Then once a month (5 minutes).
2. **Uptime monitor** (free account, e.g. UptimeRobot or Better Stack): check `https://api.aipolicy.ai/v1/ready` and
   `https://aipolicy.ai/` every 5 minutes, alerts to your e-mail.
3. **Database user check:** `docker compose -f deploy/docker-compose.yml run --rm --no-deps -T api node dist/db-roles-cli.js check`, only `ok` lines.
4. **Full live check by the engineer:** every page type on a phone and a computer, forms reach the server, no blocked
   scripts, the admin panel, the app install from `/get-app/`.
5. **Search engines:** Google Search Console (Domain property, TXT record at the registrar), submit both sitemaps;
   Bing Webmaster Tools (import from Google). IndexNow is already built in.

## Stage 7. Legal and content (You, before announcing)

- Approve every text still marked DRAFT (the engineer gives you the list), the privacy page additions (Hetzner,
  Netlify, reader accounts, e-mail), and the imprint (Swiss requirements: name, address, contact).
- Before accepting real bias reports: the data-protection impact assessment, the record of processing and the consent
  text (checklist 8.4). The Bias Registry stays hidden until then.
- Permission e-mail to OECD (ai@oecd.org) for reusing OECD.AI data (checklist 8.5).
- The public Changelog entries for all changes (the Monday prompt writes them; you approve).

## Stage 8. Launch day

- Switch the Netlify variable `PUBLIC_FEATURE_PROFILE` to **`launch`** only for the features that operate that day, and
  flip their prerequisites on the server the same day (`docs/ACTIVATION-CHECKLIST.md`, "Launch day"). Trigger a deploy.
- AI stays off until you say **"switch AI on"** (then: OpenAI key in Admin → Settings, daily and monthly limits, "Switch AI on").
- Announce.

---

## After launch: updates and the monthly enrichment

- **Code updates:** the engineer finishes and tests a change, merges it to `main` on your OK; Netlify rebuilds the
  website by itself (about 5 minutes); on the server you run `bash deploy/update.sh` (it makes a backup first).
- **Monthly enrichment (your Claude subscription, no API bill):** the scheduled monthly Claude session researches,
  checks and commits the new records as data files to GitHub. On the live server they are loaded with one command
  (`bash deploy/update.sh`, which runs the monthly import), so no Claude session ever needs a password to your database.
  You then review them in the admin panel as usual. (The one-command import is added to the Monday prompt.)
- **Automatic collection** (official feeds, monthly refresh of the registers, link checks) runs on the server's worker
  by itself, with no AI and no cost.

## What it costs (approximate, check current prices)

| Item | Per month |
|---|---|
| Hetzner server CX23 (2 vCPU, 4 GB) + IPv4 + Hetzner backups | about €5–8 |
| Hetzner Storage Box BX11 (backups) | about €4 |
| Netlify | free plan (paid plan only if the build allowance is too small) |
| E-mail sending service | free tier at first |
| Mailbox info@aipolicy.ai | a few € |
| OpenAI | €0 while AI is off |
| Domain | yearly, as today |

## Time plan

| When | What | Who |
|---|---|---|
| After Monday's job | Stage 0: merge to main, data load updated, checklist refreshed | Engineer, your OK |
| Day 1 (2–3 hours) | Stages 1–4: accounts, server, data, website | You + Engineer |
| Day 2 (1–2 hours + DNS wait) | Stages 5–6: e-mail, safety checks | Together |
| Before announcing | Stage 7: legal and wording approvals | You |
| Launch day | Stage 8 | You + Engineer |

## Doing the "Together" steps

Two ways, both fine:
1. **You type, the engineer guides:** open Terminal (Mac) or PowerShell (Windows), keep this chat open beside it, run
   each command and tell the engineer what it printed (never the secrets).
2. **Connect your computer to the session** (Claude desktop app → Settings → Claude Code → Remote Control, choose a
   folder): the engineer can then run the non-secret commands on your computer with your approval, and you type only
   the passwords and keys yourself.

Until you say "we go live", nothing is deployed (owner rule: no deployment to real hosting).
