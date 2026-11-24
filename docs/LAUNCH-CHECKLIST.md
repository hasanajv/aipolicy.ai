# Launch checklist: website, server, admin panel and app

Every step, in order. Last checked against the code on 17 November 2026.

- **You**: something only you can do (accounts, payments, DNS, approvals).
- **Engineer**: the person (or the assistant in a chat session) who does the technical part.
- **Together**: you type, the engineer guides you.

**Read this first.** Nothing has been put online yet. The website and the app were built and tested on a test machine, and the server scripts were rehearsed against stand-ins, but the real server, the real database, real e-mail and the app stores have never been used with this project. The steps marked **first real test** are the moments where something new happens for the first time. Plan a quiet day for phases 2 to 5 and do not announce anything until phase 9 is done.

Never paste a password, key or connection line into a chat or an e-mail. Type them only where this list says.

---

## Phase 0: before you start

- [ ] **0.1 You:** say "push". **Engineer:** puts the latest code on GitHub.
- [ ] **0.2 You:** have a password manager ready (1Password, Bitwarden or similar). You will save about ten secrets in it.

## Phase 1: accounts (about 1 hour; start 1.8 and 1.9 first, they are the slowest)

- [ ] **1.1 You: Supabase** (supabase.com), the database. Create an account and a project.
  - Region **Central EU (Frankfurt)**.
  - Click "Generate a password" and save it in the password manager.
- [ ] **1.2 You: Hetzner** (hetzner.com/cloud), the server. Create an account; Hetzner may ask for an ID check.
  - Create a server: **Ubuntu 24.04**, the small shared type with **2 vCPU and 4 GB memory** (named CX22 or CX23), location **Falkenstein or Nuremberg**.
  - Set a root password, save it, and note the server's **IP address**.
- [ ] **1.3 You: Netlify** (netlify.com), the website host. Free account; sign up with your GitHub account.
- [ ] **1.4 You: OpenAI** (platform.openai.com), the AI that drafts news and summaries.
  - Add about $10 credit and set a monthly limit on the Limits page.
  - Create an API key and save it.
- [ ] **1.5 You: GitHub token.** The code is private, so the server needs a key to download it.
  - GitHub → Settings → Developer settings → Fine-grained tokens.
  - Access to **hasanajv/aipolicy.ai** only, **Contents: Read-only**. Save it: the server asks for it at every update.
- [ ] **1.6 You:** find the login for **where you bought aipolicy.ai** (the domain registrar). You will add DNS records there.
- [ ] **1.7 You:** an e-mail sending service and a mailbox (details in phase 7; the accounts can wait until then).
- [ ] **1.8 You: Apple Developer Program** ($99 a year).
  - **As an organisation:** needs a free D-U-N-S number, which can take about 2 weeks.
  - **As an individual:** faster, but your personal name is shown in the App Store.
- [ ] **1.9 You: Google Play Console** ($25 once).
  - **New personal accounts** must run a **closed test with 12 testers for 14 days** before the public launch.
  - **Organisation accounts** skip that, but need a D-U-N-S number.

**What to give the engineer:** nothing secret. Only the server's IP address, the domain name, and later the four store values in step 10.6. You type the secrets yourself in step 3.4.

## Phase 2: database (10 minutes)

- [ ] **2.1 You:** in Supabase, open your project, click **Connect**, then **Session pooler** (not "Transaction pooler").
  - Copy the line `postgresql://postgres.…:5432/postgres`.
  - Replace `[YOUR-PASSWORD]` with your database password.
  - Keep it ready for step 3.4.
- [ ] **2.2 You (recommended):** Supabase → Project Settings → Data API → switch it off. aipolicy does not use it.
- [ ] **2.3 You (recommended before the public launch):** the Supabase **Pro** plan ($25 a month). It adds Supabase's own daily backups and stops the project from being paused when idle.

The tables are created by the server itself the first time it starts. There is nothing to set up inside Supabase.

## Phase 3: server (about 45 minutes, together) — first real test

- [ ] **3.1 You:** at the domain registrar, add a DNS record: type **A**, name **api**, value = the server IP.
  - Optional: another record named **admin**, for admin.aipolicy.ai.
- [ ] **3.2 Together:** log in to the server: `ssh root@<server IP>`.
- [ ] **3.3 Together:** download the code: `git clone https://github.com/hasanajv/aipolicy.ai.git`. When asked for a password, paste the token from 1.5.
- [ ] **3.4 Together:** run the setup: `cd aipolicy.ai && bash deploy/setup.sh`. It asks for:
  - the website domain (press Enter for aipolicy.ai);
  - the connection line from 2.1;
  - the OpenAI key from 1.4;
  - your e-mail address and name.

  It then builds the server, which takes 5 to 10 minutes the first time, and prints a **temporary admin password**. This build has never run on a real server: if it stops with an error, copy the last 30 lines to the engineer.
  - Along the way it creates a second database user, `aipolicy_app`, which the server uses from then on (it can read and write entries but cannot change tables; your Supabase connection line is used only for database updates and backups). You should see a few `ok` lines after "Runtime role aipolicy_app: created". A `FAIL` line: copy it to the engineer. **First real test** (`docs/OPERATIONS.md` §5.6).
- [ ] **3.5 You:** open **https://api.aipolicy.ai/v1/health**. It should show `{"ok":true}`. A minute later open **https://api.aipolicy.ai/v1/ready**: it should show `"status":"ready"` (database, migrations and the automation worker all `ok`; `docs/OPERATIONS.md` §3 says what a `fail` means).
- [ ] **3.6 You:** open **https://api.aipolicy.ai/admin**.
  - Sign in with the temporary password, then choose your own.
  - The panel then asks you to set up **two-step sign-in** (required for every staff account; it cannot be skipped):
    scan the code with an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, 1Password or
    Authy), type the 6-digit code, and **save the ten recovery codes** it shows in your password manager. Each one
    signs you in once if you lose your phone; they are shown only this once.
  - Your account is the **Super Administrator** (setup creates it with that role). Check it under My account.
- [ ] **3.7 You: save the server's secrets.** Run `cat deploy/.env` on the server and copy the whole text into your password manager. It holds the keys that encrypt the bias reports and the staff two-step secrets (`STAFF_TOTP_KEYS`), and both database connection lines (`MIGRATION_DATABASE_URL`, the owner, and `DATABASE_URL`, the `aipolicy_app` user). Copy it again whenever `update.sh` says `deploy/.env` changed. If the server is lost and you do not have this text, the reports in every backup are unreadable for good, and every staff member has to set up two-step sign-in again.

## Phase 4: first data (15 minutes, together) — first real test

A new database is empty: no Intelligence Hub entries and no studies.

- [ ] **4.1 Together:** on the server, run `bash deploy/first-data.sh`. It does six things, in this order:
  1. loads the Intelligence Hub research snapshot of November 2026 (538 entries, as proposals);
  2. loads the source checks already done for those entries;
  3. publishes the entries whose check passed, and keeps the rest (23 today) for you to decide in the admin panel;
  4. loads the Global Algorithm Register, the Hub's second database (9,821 systems from 36 official sources, as collected in November 2026);
  5. loads the AI Incident Map of the Bias Registry (185 cases, as collected in November 2026). Every case arrives **in review**. None is public;
  6. creates the two studies as **drafts**.

  It sends no e-mail, calls no AI and launches no study. It is safe to run twice.
- [ ] **4.2 You:** Admin → **Intelligence Hub**: look at the overview and the **Verification centre** (the held entries).
- [ ] **4.2a You:** Admin → **Intelligence Hub → Algorithm Register**: it shows 9,821 systems and snapshot 2026-11.
  - 13 sources are marked **Automatic**: the worker downloads them again on the first day of each month, with the Hub's monthly run. The other 23 are **Manual**: they stay as collected until someone updates them by hand.
  - The monthly download has not yet run on the live server. Its first run is the first real test. Do not press **Run refresh now** before the worker is running (step 3).
- [ ] **4.2b You:** Admin → **Bias Reports → Incident Map**: it shows 185 cases in review and none published.
  - The cases name real organisations, so **nothing shows on the website until a person approves it**. Open **Review queue and cases**, open a case, check it against its sources, then press **Publish**. You can also tick several cases and publish them together: the panel first lists exactly what will become public.
  - Each case has a short checklist (a source that opens, a source for the legal status, the organisation's position where the matter is not decided, required fields, summary length). Open points are warnings. Only an admin can publish over them, and that is recorded.
  - A published case stays under the same checklist: a change that would open one of its points is not saved, and the panel says which. Only an admin can **Save anyway**, and that is recorded.
  - For a source you typed in yourself, save the case and press **Check links now** (Sources): until a link has been seen to open, the checklist says "None of the sources is known to open".
  - If cases were published by mistake: as an admin, filter **Published**, tick them, **Unpublish selected…**, give the reason. They leave the website at once and stay in the panel.
  - The import flags `--publish-preview` and `--publish-established` are for preview databases only. The live server (`NODE_ENV=production`) refuses them. `deploy/first-data.sh` does not use them.
  - 1 case is marked **Held for editorial decision**, with its reason (an appeal outcome that still has to be looked up). Decide these yourself: clear the hold to publish, or reject the case.
  - The texts of the methodology page (what is included, evidence grades, legal statuses, corrections, right of reply) are drafts. Read and approve them before the first case is published.
  - Once a month, with the other two databases, the worker looks for new decisions on official feeds (they arrive under **Candidates**), tests every source link of the published cases and flags pending cases whose status is old. It never publishes or changes a case. Do not press **Run monthly check now** before the worker is running (step 3).
  - The day and hour of the monthly update of all three databases is in Admin → **Settings → Databases: updates**.
  - If a public body complains about an entry of the Algorithm Register, hide it there (Intelligence Hub → Algorithm Register → Systems → **Hide**, with a reason). It leaves the website and the downloads at once and stays hidden through the monthly refresh until you unhide it.
- [ ] **4.3 You:** Admin → **Research → Experiments**: both studies are there as drafts. They are not public. Before either can be launched:
  - "AI tools in welfare offices" needs its **hypotheses written** (the field is empty on purpose) and the draft texts confirmed;
  - each study needs a second person to approve it, so add a colleague first (step 6.4);
  - you tick the owner's checklist (ethics approval, data protection) and press Launch.

## Phase 5: website (20 minutes) — first real test

- [ ] **5.1 You:** Netlify → **Add new site → Import from GitHub** → choose **hasanajv/aipolicy.ai** → **Deploy**.
  - The build settings are read from the project automatically. Do not change them.
  - One build takes about 5 minutes. It makes the website **and** the app's live update together.
- [ ] **5.2 You:** Netlify → **Domain management → Add domain** → `aipolicy.ai`.
  - Add the DNS records Netlify shows, for both aipolicy.ai and www.
  - HTTPS switches on by itself, within minutes to a few hours.
  - If aipolicy.ai shows another website today, this replaces it.
  - **One address only (SEO, 24 Nov 2026):** in Domain management, set **`aipolicy.ai` as the primary domain** and keep
    **`www.aipolicy.ai` as a domain alias** (Netlify then answers www with a single 301 to aipolicy.ai; `netlify.toml`
    has the same rule as a safeguard).
  - Look at the site's Netlify address (Site configuration → Site details, e.g. `aipolicy.netlify.app`). `netlify.toml`
    sends `https://aipolicy.netlify.app/*` to aipolicy.ai with a 301. **If the name is different, tell the engineer**
    (one line in `netlify.toml`), otherwise the Netlify address shows a full copy of the site to search engines.
- [ ] **5.3 You:** open **https://aipolicy.ai**, then **/intelligence-hub/** and a country page. The Hub should show the entries loaded in phase 4.
  - **/news/** stays empty until the first article is approved (phase 6).
  - The netlify.app address now forwards to aipolicy.ai (one 301). Before the domain works, it cannot load live data either: only aipolicy.ai may talk to the server.
  - Open **https://aipolicy.ai/robots.txt**, **/sitemap-index.xml** and **/news-sitemap.xml** (the last one is served from the server through Netlify; it lists the articles of the last 48 hours, so it is empty at first).
- [ ] **5.4 You + engineer: the rebuild hook (owner decision D3, 24 Nov 2026; this reverses the earlier "don't add").**
  Netlify → Site configuration → Build & deploy → **Build hooks → Add build hook** (name "aipolicy server", branch
  `main`). Copy the address it shows into `deploy/.env` as `SITE_REBUILD_HOOK=<address>`, then run `bash deploy/update.sh`.
  - The server asks for a rebuild **at most every 6 hours and only if something changed** (a record or article was
    published, changed, merged or taken off): the worker job `seo-rebuild` compares the SEO manifest with the last
    rebuild. That is at most 4 builds a day (about 20 build minutes), usually fewer.
  - Until the next build, new articles and records are still reachable through their live pages.
  - The build hook address is a secret-like link: keep it only in `deploy/.env` (never in the repository).

## Phase 6: first real use (1–2 days, in the admin panel)

- [ ] **6.1 You:** Admin → Settings → **AI & automation**: check that OpenAI shows as working. If it reports that the model is not available on your account, tell the engineer (one line on the server changes it).
- [ ] **6.2 You:** Admin → AIPolicy News → Settings: check the AI budget. It starts at **$3 a day and $60 a month**; the AI stops for the day when a limit is reached.
- [ ] **6.3 You:** wait for the first news collection (it starts by itself within 10 minutes and needs a few hours to fill). Then approve the first stories in **AIPolicy News**. Nothing is published without your approval unless you switch automatic publishing on later.
- [ ] **6.4 You:** add colleagues under Settings → **Team & access**, with the right roles. Add at least one more person who may approve studies.
- [ ] **6.5 You, as a visitor,** on a phone and a computer:
  - send the contact form (it appears under Enquiries);
  - report a bias case, save the reference ID, and check its status with it;
  - open a country in the Intelligence Hub and a record;
  - use the search.

  E-mails are not sent yet (phase 7), so signing in to a reader account and newsletter confirmation do not work yet.

## Phase 7: e-mail (about 1 hour, plus up to a day of DNS waiting) — first real test

Until this phase is done the server sends **no e-mail at all**: no newsletter confirmations, no sign-in links, no contact notifications.

- [ ] **7.1 You:** set up a mailbox for **info@aipolicy.ai** (Google Workspace, Proton, or your registrar's mail). Contact messages are sent there.
- [ ] **7.2 You:** create an account with a sending service in the EU (Brevo, Mailjet or Postmark).
  - Add the sending domain **mail.aipolicy.ai**.
  - Add the DNS records it shows (SPF, DKIM, DMARC) at your registrar.
- [ ] **7.3 Together:** on the server, `nano deploy/.env`, fill in `SMTP_URL=` with the service's SMTP details (and `MAIL_DKIM_SELECTOR=`), save, then run `bash deploy/update.sh`.
- [ ] **7.4 Together:** Admin → **AIPolicy Weekly**: the e-mail records should show as OK. Send a test edition to yourself. Then subscribe on the website with your own address and confirm from the e-mail; sign in to a reader account at /auth/.
- [ ] **7.5 Engineer:** connect the sending service's bounce reports to the server.

## WhatsApp sign-in (optional)

Readers can always sign in with an e-mail link (phase 7). Signing in with a code sent by WhatsApp is a second way into
the same free account. Until the steps below are done, the website shows "Continue with WhatsApp" switched off, with
"WhatsApp sign-in is not switched on yet", and only e-mail is offered. Owner decision 18 Nov 2026 (night): ready,
switched off, installed much later. **Plain step-by-step guide: `docs/WHATSAPP-SETUP.md`** (everything can be entered
in the admin panel, Settings → Configuration; no server edit needed).

- [ ] **W.1 You:** a Meta Business account (business.facebook.com), verified for your organisation.
- [ ] **W.2 You:** in Meta for Developers, create an app with the **WhatsApp** product and add a **WhatsApp Business phone number** that sends the codes (a number that is not already used in the WhatsApp app). Note its **phone number ID**.
- [ ] **W.3 You:** create a message template in the category **Authentication**, with a copy-code button, in English (`en`), and wait until Meta has **approved** it. Note its exact **name**.
- [ ] **W.4 You:** create a **permanent access token** (a system user in Business Settings, with the permissions `whatsapp_business_messaging` and `whatsapp_business_management`). A temporary token from the app dashboard stops working after a day.
- [ ] **W.5 You:** Admin → Settings → Configuration: store the token (Secrets → WhatsApp Business access token), fill in the phone number ID, template name and language (Reader sign-in), then switch **WhatsApp sign-in** on (`docs/WHATSAPP-SETUP.md`, steps 6–8). Alternative on the server: the same values in `deploy/.env` (`WHATSAPP_ENABLED=1`, `WHATSAPP_ACCESS_TOKEN=`, `WHATSAPP_PHONE_NUMBER_ID=`, `WHATSAPP_TEMPLATE_NAME=`, `WHATSAPP_TEMPLATE_LANG=`), then `bash deploy/update.sh`; a server value always wins.
- [ ] **W.6 Together:** at /auth/, choose "Continue with WhatsApp", enter your own mobile number and sign in with the code. **First real test:** the request to Meta was written from Meta's published format and has never been sent to Meta.
- [x] **W.7 Engineer:** the privacy-page sentence about sign-in by WhatsApp: approved by the owner on 18 Nov 2026 and on the privacy page (section 2, Changelog v1.13.1).

Meta charges for these messages; check current prices.

## Phase 8: spam protection and legal texts (before announcing)

- [ ] **8.1 Spam protection is not built into the website forms yet.** At launch the forms are protected by rate limits only (for example 5 reports an hour per visitor).
  - **Engineer:** add Cloudflare Turnstile to the forms. **You:** free Cloudflare account → Turnstile → add aipolicy.ai, and enter the two keys where the engineer shows you.
  - Until that is done, leave `CAPTCHA_PROVIDER=none` on the server. Switching it on earlier makes every form fail.
- [ ] **8.2 Engineer:** draft the privacy-page additions (reader accounts, sign-in by WhatsApp, download records, app updates, studies in the app). **You:** approve.
- [ ] **8.3 You:** approve the draft wording lists (`docs/NEWS-WORDING.md`, `HUB-WORDING.md`, `REGISTRY-WORDING.md`, `RESEARCH-WORDING.md`, and the app wording). **Engineer:** Changelog entries.
- [ ] **8.4 You:** legal prerequisites before real bias reports are accepted: the data-protection impact assessment, the record of processing, and the final consent text.
- [ ] **8.5 You:** e-mail **ai@oecd.org** to confirm you may reuse OECD.AI data in the Intelligence Hub.
- [ ] **8.6 You:** decide which news sources' photos you may use. **Engineer:** records them.

## Phase 9: checks before you announce

- [ ] **9.1 Engineer:** full check of the live site: every page type on a phone and a computer, no blocked scripts, forms reach the server. (This was done on a test copy on 17 November 2026 with no errors; it must be repeated on the real address.)
- [ ] **9.2 Together:** run one backup by hand and look at the file (command in `deploy/README.md`, "Backups and restoring"). **First real test.**
- [ ] **9.3 Together:** Admin → AIPolicy Weekly → open an edition's PDF. **First real test** of the PDF maker on the server.
- [ ] **9.4 You: Google Search Console (Domain property, DNS check).** Search Console → **Add property → Domain** →
  `aipolicy.ai`. Google shows a **TXT record** (`google-site-verification=…`). Add it at your domain registrar (DNS,
  type TXT, name `@`), wait until Google says "Verified" (minutes to a day). This covers aipolicy.ai and www; no code
  change. Then **Sitemaps** → submit `https://aipolicy.ai/sitemap-index.xml` and `https://aipolicy.ai/news-sitemap.xml`.
  - Only if DNS is not possible: choose "URL prefix" → "HTML tag" and give the engineer the code (it is a public token,
    not a secret); the site will write it from `PUBLIC_GSC_VERIFICATION` (SEO WP-4).
  - Google Analytics and Tag Manager are **not** added (the site promises no tracking cookies; owner decision D5).
- [ ] **9.4a You: Bing Webmaster Tools.** bing.com/webmasters → sign in → **Import from Google Search Console** (it takes
  the verified site and the sitemaps over; nothing else to verify). If you prefer not to import: add the site, choose
  the DNS (CNAME) check, or give the engineer the `msvalidate.01` code (`PUBLIC_BING_VERIFICATION`).
- [ ] **9.4b Engineer: IndexNow (owner decision D6).** Check that `https://aipolicy.ai/1ddb49e274619b4f24c1dd7a4f2979e2.txt`
  shows the key and that `deploy/.env` has `INDEXNOW_KEY` with the same value (setup.sh adds it). Admin → Automation →
  job `indexnow`: the first run says "baseline recorded"; later runs send only addresses that were added, changed or
  removed on the live site. Nothing about visitors is sent.
- [ ] **9.4c Engineer: API and admin hosts out of search.** After `bash deploy/setup.sh` (it rewrites the Caddyfile):
  `curl -sI https://api.aipolicy.ai/v1/health | grep -i x-robots-tag` shows `noindex, nofollow`;
  `curl -s https://api.aipolicy.ai/robots.txt` and `https://admin.aipolicy.ai/robots.txt` (if used) show the rules;
  `curl -sI --compressed https://api.aipolicy.ai/v1/datasets | grep -i content-encoding` shows `zstd` or `gzip`.
  (`deploy/update.sh` does not rewrite the Caddyfile; run `setup.sh` once and answer "keep" to the settings.)
- [ ] **9.5 You:** on the 1st of the next month, open Admin → Intelligence Hub → **Monthly run** and check that the run started. **First real test** of the monthly update.
- [ ] **9.6 You: uptime monitor (free account, any service you like).** Follow `docs/OPERATIONS.md` §4: one check of `https://api.aipolicy.ai/v1/ready` every 5 minutes (alert after 2 failures) and one of `https://aipolicy.ai/`, alerts to your e-mail. Write down here which service you chose: ________. No key or code change is needed.
- [ ] **9.7 Engineer:** after any key change, follow the rehearsed procedure in `docs/OPERATIONS.md` §6 (copy the new `deploy/.env` to the password manager first). For the report key: add the new version, run `node dist/registry/rekey-reports.js` in the api container, and remove the old version only after `--verify` says "Older key versions in use: none" (§6.1).
- [ ] **9.8 Engineer:** check the database user split once on the live server: `docker compose -f deploy/docker-compose.yml run --rm --no-deps -T api node dist/db-roles-cli.js check` shows only `ok` lines. **First real test.**
- [ ] **9.9 Engineer:** the request limits are on by default (`docs/OPERATIONS.md` §5.5: 200 per second for all visitors together, 32 at once; the admin panel apart). If the uptime monitor or real visitors ever see "rate limited" without a flood, raise `RATE_LIMIT_GLOBAL_RPS` / `_CONCURRENCY` in `deploy/.env` and run `bash deploy/update.sh`. Optional: a per-address limit in Caddy (`deploy/README.md`, "Limits at the edge"; needs your go-ahead, it adds a plugin).

## Phase 10: the app in the stores (1–3 weeks, mostly waiting) — first real test

The app has never been built into a real iPhone or Android app yet. Its screens were tested in a phone-sized browser.

- [ ] **10.1 You:** a **Mac with Xcode** for the iPhone version (or a cloud build service such as Codemagic), and **Android Studio** (any computer) for Android.
- [ ] **10.2 Together:** build the app (`app/README.md`, "Build") and run it on your own phone. Check: the five tabs, news, a full study, a bias report up to the reference ID, the Intelligence Hub, and that it still opens in flight mode.
- [ ] **10.3 Together:** the things to fill in before a store build are listed in `app/README.md`, "Before a store build": your Apple team, the Android upload key (keep that file and its passwords safe forever), iPad yes or no.
- [ ] **10.4 Engineer:** prepare the store texts, the screenshots, and the answers to Apple's privacy questions and Google's "Data safety" form. Privacy-policy link: https://aipolicy.ai/privacy/.
- [ ] **10.5 You:** submit to Apple (review usually 1–3 days). On Google Play, run the closed test first if required (see 1.9), then submit. Have at least one study live or real news published first, so reviewers do not see empty screens.
- [ ] **10.6 You:** once both are approved, send the engineer:
  - the App Store link and the Google Play link;
  - your Apple **Team ID** (developer.apple.com → Membership);
  - the Android **SHA-256 app-signing fingerprint** (Play Console → Setup → App signing).
- [ ] **10.7 Engineer:** switch on the download buttons and app links, then push.
- [ ] **10.8 You:** on a phone with the app installed, tap a link to aipolicy.ai in an e-mail. It should open the app.

---

## After launch: what runs by itself, and how to see that it ran

All of this is done by the server's "worker". Admin → Settings → **AI & automation** lists every job with the time of its last run. If a time there is old, the worker is not running: tell the engineer.

| What | When | You do | Where you see it |
|---|---|---|---|
| News is collected and drafted | all day, every 10 minutes | approve stories (about 10 minutes a day) | Admin → AIPolicy News |
| Daily Briefing | every evening | nothing | Admin → AIPolicy News |
| Weekly newsletter | prepared Monday morning | **approve it**; it is sent only after your approval | Admin → AIPolicy Weekly |
| Intelligence Hub monthly update | the 1st of each month | review what it proposes | Admin → Intelligence Hub → Monthly run |
| Hub sources are re-read | every Sunday | review proposed changes | Admin → Intelligence Hub |
| Old data is deleted on schedule | every night | nothing | Admin → Settings → AI & automation |
| Activity log chain is checked and anchored | every night, 01:50 UTC | nothing; if it says "broken", tell the engineer | Admin → Settings → Activity log |
| Backup of the database and the Hub files | every night | copy them off the server once a month | see "Backups" below |
| HTTPS certificates | renewed automatically | nothing | — |
| Server logs (one line per request, nothing personal) | always; Docker keeps about 100 MB per service and deletes older lines | nothing; the engineer reads them when something fails (`docs/OPERATIONS.md` §2) | `docker compose -f deploy/docker-compose.yml logs api` |
| Availability check | every 5 minutes, by the uptime service you chose (step 9.6) | read its e-mail when it says "down" | the uptime service |

What does **not** happen by itself:

- **Website or app design changes:** ask the engineer, check the result, say "push". The website updates in about 5 minutes; installed apps pick the change up the next time they are opened and closed.
- **Server updates:** `bash deploy/update.sh` on the server, when the engineer says there is something new. It asks for the GitHub token again.
- **Studies:** nothing launches, closes or publishes results without you.

## Staff sign-in and the activity log (M1.3, M1.13)

**If the server was set up before 18 November 2026** (otherwise setup has done all of this):

1. **Promote your account to Super Administrator.** On the server:
   `docker compose -f deploy/docker-compose.yml exec -T api node dist/admin/set-role.js you@example.org super_admin`
   (locally: `cd api && npm run admin:role -- you@example.org super_admin`). It signs your account out; sign in again.
   Only a Super Administrator can give this role to someone else, from Team & access.
2. **Add the key for two-step secrets.** `bash deploy/update.sh` adds `STAFF_TOTP_KEYS` to `deploy/.env` by itself if it
   is missing. Then copy `deploy/.env` to your password manager again (step 3.7). Optional, to move every existing
   secret at once instead of at each person's next sign-in:
   `docker compose -f deploy/docker-compose.yml exec -T api node dist/admin/rekey-totp.js`.
   Keep `REPORT_ENCRYPTION_KEYS` exactly as it is: it still encrypts the reports.
3. **Enrol your phone.** At your next sign-in the panel asks you to set up two-step sign-in, if you have not already.
   Everyone else on the team is asked the same at their next sign-in. Save the recovery codes.

**Lost phone.** Sign in with a recovery code ("Lost your phone? Use a recovery code"), then make new codes under My
account. No recovery code left: another admin uses **Reset two-step** on Team & access (you set it up again at the next
sign-in). If you are the only Super Administrator and have neither, on the server:
`docker compose -f deploy/docker-compose.yml exec -T api node dist/admin/create-admin.js you@example.org "Your Name" --role super_admin --reset-two-step`
(a new temporary password, two-step sign-in set up again).

**Sessions.** My account lists where you are signed in (browser and system only; no address is kept) and signs other
devices out. Admins can sign a team member out everywhere; a Super Administrator can sign everyone out at once
(Team & access, "All staff sessions"). A password change, a role change, a password or two-step reset and removing
access all sign that person out at once.

**Activity log.** Entries cannot be edited or deleted, by anyone in the panel, and the database refuses it too. Each
entry is chained to the one before by a fingerprint (hash); Settings → Activity log → **Verify the chain now** shows
whether the chain is intact and, if not, the first broken entry. Every night at 01:50 UTC the worker checks the chain
and writes its latest fingerprint to the archive storage (`audit-anchors/` in the Hub files). **Honest limit:** someone
with full control of the database (the database owner or a superuser, e.g. Supabase's own admin) could switch the
protection off and rewrite the log consistently; the anchors are what reveal that, **if copies of them are kept off
the server**. The monthly off-server copy of the Hub files (see "Backups") carries them: keep those copies. The log is
kept without a time limit (your decision, 18 Nov 2026).

## Backups, and how to get data back

- **Where they are:** on the server, one file per night for the database (kept 30 days) and one for the Hub files (kept 7 days). With the Supabase Pro plan, Supabase also keeps daily backups.
- **Your part:** once a month, with the engineer, copy the backup files to another place (the command is in `deploy/README.md`). A backup that lives only on the server is lost with the server.
- **The keys:** the text you saved in step 3.7 is part of the backup. Without it the bias reports cannot be read.
- **To restore:** three commands, in `deploy/README.md` under "Backups and restoring". Do it with the engineer.
- **Honest note:** no backup has been restored with this project yet. Rehearse it once into a spare Supabase project before you depend on it.

## What costs money

| Item | Cost | Notes |
|---|---|---|
| Hetzner server | about €5–8 a month | fixed |
| Supabase | free, or $25 a month on Pro | Pro recommended from the public launch |
| Netlify | free | 300 build minutes a month; one build is about 5 |
| OpenAI | by use | news: capped at $3 a day / $60 a month by default (Admin → AIPolicy News → Settings); each Hub verification run: capped at $5 by default; "Ask Intelligence Hub" answers and the Weekly also use AI. Set a hard monthly limit in your OpenAI account as well. Spending is shown in Admin → Intelligence Hub → AI & costs |
| The AI-only benchmark of the inbox study | by use | only when someone starts it on purpose; it makes many AI calls |
| E-mail sending service | free tier at first | grows with the number of subscribers |
| WhatsApp sign-in codes (optional) | by use | Meta charges for these messages; check current prices |
| Mailbox for info@aipolicy.ai | a few euros a month | |
| Domain | yearly, as today | |
| Apple Developer | $99 a year | |
| Google Play | $25 once | |

## Known limits at launch

- **Never run for real:** the server build, the nightly backup and a restore, e-mail sending, the monthly Hub run on its own schedule, the Weekly PDF on the server, and the iPhone/Android builds. Each is marked "first real test" above.
- **No spam protection on the forms** beyond rate limits (step 8.1).
- **No e-mail until phase 7.** Reader accounts, newsletter confirmation and contact notifications depend on it.
- **News articles are not listed for search engines one by one.** The news pages and every Hub country page are in the sitemap; single articles open through a shared link but are not in it.
- **Account, search, sign-in and status pages are deliberately hidden from search engines.**
- **The two studies are drafts.** One has no hypotheses yet; both need your approvals before launch.
- **23 Hub entries from the snapshot are held back** because their source check did not pass. An editor decides in the admin panel.
- **Intelligence Hub alerts and "Ask" stay labelled "in build"** on the website, as the content rules require.
- **Push notifications in the app** are not built. They need new development (Firebase and Apple keys) and a new store version.
- **Saved drafts on the phone** (a half-finished report) stay on that phone only and are not backed up.
- **One server.** If it is down, the website still opens, but live data (news, Hub, forms, studies) is unavailable until it is back; pages then say that the data could not be loaded.

## AI spending: paused until you switch it on

A new server starts with **AI paused**. While paused, no AI call is made anywhere, so there is no AI cost.

- **Keeps working:** the website, the app, bias reports, both experiments, the Intelligence Hub as published, the newsletter sign-up, and the reading of news and Hub sources.
- **Waits:** news articles are not written, new Hub documents are not processed, and source checks use text matching only. Nothing is lost; the work is done when AI is switched on.
- **Paused unless you say otherwise:** the server stores "paused" at its first start (unless `AI_START_PAUSED` is `0`). After that only the admin panel switches AI on or off; a restart keeps your choice.
- **Limits for all AI together** (Admin, Settings, AI & automation): a **daily limit** (default US$1.50) and a **monthly limit** for the calendar month, UTC (default US$45, the most the cost review of 18 Nov 2026 recommends for the first month). The page shows what was spent today and this month. When a limit is reached, AI stops until the next day or the next month. The same page sets how many **Ask questions** the Hub answers per day, all visitors together (empty = the server value, 300; the cost review recommends 50 at first).
- **No model runs without a price:** a model with no price in the price table (Admin, AIPolicy News, AI costs, Prices) is refused, so every call is counted toward both limits. The list prices of `gpt-6-luna` (US$0.10 / 0.50 per million tokens in / out) and `gpt-image-2` (US$5 / 30, about US$0.042 per image) as read on 18 Nov 2026 are added at start-up where missing; check them against OpenAI's page before switching on. Any other model (a benchmark model, an Anthropic fallback) needs its price first.
- **To switch on:** Admin, Settings, AI & automation: check the two limits, then "Switch AI on". The change is recorded in the activity log.
- **To stop spending again:** the same page, "Pause all AI".
