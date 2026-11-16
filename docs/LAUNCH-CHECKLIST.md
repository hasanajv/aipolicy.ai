# Launch checklist: website, admin and app

Every step in order. **You**: something only you can do (accounts, payments, DNS, approvals). **Me**: I do it, in a chat session. **Together**: you type, I guide you.

---

## Phase 0: today

- [ ] **0.1 You:** say "push".
  - **Me:** I put the latest code on GitHub (Hetzner + Supabase setup, Netlify settings).

## Phase 1: accounts (about 1 hour, all at once)

Start 1.7 and 1.8 first: they are the slowest.

- [ ] **1.1 You: Supabase** (supabase.com): create an account and a project.
  - Region **Central EU (Frankfurt)**.
  - Click "Generate a password" and save it in a password manager.
- [ ] **1.2 You: Hetzner** (hetzner.com/cloud): create an account. Hetzner may ask for ID verification.
  - Create a server: **Ubuntu 24.04**, type **CX22**, location **Falkenstein or Nuremberg**.
  - Set a root password and note the server's **IP address**.
- [ ] **1.3 You: Netlify** (netlify.com): free account. Sign up with your GitHub account.
- [ ] **1.4 You: OpenAI** (platform.openai.com):
  - Add about $10 credit and set a monthly limit (Limits page).
  - Create an API key and keep it private.
- [ ] **1.5 You: GitHub token.** The repository is private, so the server needs a key to download it.
  - Go to GitHub → Settings → Developer settings → Fine-grained tokens.
  - Give it access to **hasanajv/aipolicy.ai** only, with **Contents: Read-only**.
- [ ] **1.6 You:** find the login for **where you bought aipolicy.ai** (domain registrar). You will add DNS records there.
- [ ] **1.7 You: Apple Developer Program** ($99 a year). Choose how to enrol:
  - **As an organisation:** needs a free D-U-N-S number, which can take up to about 2 weeks.
  - **As an individual:** faster, but your personal name is shown in the App Store.
- [ ] **1.8 You: Google Play Console** ($25 once).
  - **New personal accounts** must run a **closed test with 12 testers for 14 days** before the public launch.
  - **Organisation accounts** skip that, but also need a D-U-N-S number.

## Phase 2: database (10 minutes)

- [ ] **2.1 You:** in Supabase, open your project and click **Connect**, then **Session pooler**.
  - Copy the line `postgresql://postgres.…:5432/postgres`.
  - Replace `[YOUR-PASSWORD]` with your database password.
  - Keep it ready for step 3.4. Don't paste it in a chat.
- [ ] **2.2 You (optional, recommended):** Supabase → Project Settings → Data API → switch it off.

## Phase 3: server (30 minutes, together)

- [ ] **3.1 You:** at the domain registrar, add a DNS record: type **A**, name **api**, value = the server IP.
  - Optional: another record named **admin**, for admin.aipolicy.ai.
- [ ] **3.2 Together:** log in to the server: `ssh root@<server IP>`.
- [ ] **3.3 Together:** download the code: `git clone https://github.com/hasanajv/aipolicy.ai.git`. When asked for a password, paste the token from 1.5.
- [ ] **3.4 Together:** run the setup: `cd aipolicy.ai && bash deploy/setup.sh`. It asks for:
  - the website domain;
  - the connection line from 2.1;
  - the OpenAI key from 1.4;
  - your e-mail address and name.
- [ ] **3.5 You:** open **https://api.aipolicy.ai/v1/health**. It should show `{"ok":true}`.
- [ ] **3.6 You:** open **https://api.aipolicy.ai/admin**.
  - Sign in with the temporary password the setup printed, then choose your own.
  - Under **My account**, turn on two-step login with an authenticator app (Google Authenticator, Microsoft Authenticator or 1Password).

## Phase 4: website (20 minutes)

- [ ] **4.1 You:** Netlify → **Add new site → Import from GitHub** → choose **hasanajv/aipolicy.ai** → **Deploy**.
  - The build settings are read from the project automatically. The first build takes about 5 minutes.
- [ ] **4.2 You:** Netlify → **Domain management → Add domain** → `aipolicy.ai`.
  - Add the DNS records Netlify shows you, for both aipolicy.ai and www.
  - HTTPS switches on by itself, within minutes to a few hours.
  - If aipolicy.ai shows another website today, this replaces it.
- [ ] **4.3 You:** open **https://aipolicy.ai**, then **/news** and **/intelligence-hub**.
  - News stays empty until the first article is approved (phase 5).
  - The temporary netlify.app address cannot load live data. That's expected: only aipolicy.ai is allowed to talk to the server.
- [ ] **4.4 Don't add** Netlify's "build hook" (`SITE_REBUILD_HOOK`).
  - New articles appear live without it.
  - Each rebuild uses about 4 of Netlify's 300 free build minutes a month, so rebuilding after every article would use them up.

## Phase 5: first real use (1–2 days, in the admin panel)

- [ ] **5.1 You:** check the AI prices and set a monthly AI budget under **Settings**.
- [ ] **5.2 You:** wait for the first news collection, which runs by itself and takes a few hours.
  - Then open **AIPolicy News** and approve the first stories.
  - Nothing is published without your approval unless you switch automatic publishing on later.
- [ ] **5.3 You:** look through the **Intelligence Hub** review queue. The Hub fills itself over the first days.
- [ ] **5.4 You:** add colleagues under **Team**, with the right roles.
- [ ] **5.5 You, as a visitor:** test the site on your phone and computer:
  - send the contact form;
  - report a bias case and check its status code;
  - answer a study.

  Everything should appear in the admin panel. E-mails aren't sent yet; that's phase 6.

## Phase 6: e-mail (about 1 hour, plus up to a day of DNS waiting)

- [ ] **6.1 You:** set up a mailbox for **info@aipolicy.ai** (Google Workspace, Proton, or your registrar's mail). This receives contact messages.
- [ ] **6.2 You:** create an account with a sending service (Brevo, Mailjet or Postmark).
  - Add the domain **mail.aipolicy.ai**.
  - Add the DNS records it shows (SPF, DKIM, DMARC).
- [ ] **6.3 Together:** put the service's SMTP details on the server, then run `bash deploy/update.sh`.
- [ ] **6.4 Together:** Admin → **AIPolicy Weekly** → check that the e-mail records show as OK. Send a test edition to yourself.
- [ ] **6.5 Me:** connect the sending service's bounce reports to the server.

## Phase 7: before announcing publicly

- [ ] **7.1 Me:** add spam protection (Cloudflare Turnstile) to the website forms.
  - **You:** free Cloudflare account → Turnstile → add aipolicy.ai, then give me the two keys the secure way I'll show you.
  - Until this is done, keep the server setting `CAPTCHA_PROVIDER=none`, or the forms stop working.
- [ ] **7.2 Me:** draft the privacy-page additions (news notifications, app updates, studies in the app). **You:** approve.
- [ ] **7.3 You:** approve the draft wording lists (`docs/NEWS-WORDING.md`, `HUB-WORDING.md` and the others). **Me:** Changelog entries.
- [ ] **7.4 You:** e-mail **ai@oecd.org** to confirm you may reuse OECD.AI data in the Intelligence Hub.
- [ ] **7.5 You:** decide which news sources' photos you may use. **Me:** record them, so articles show real photos.
- [ ] **7.6 Me:** full check of the live site (accessibility, speed, every page on phone and computer).
- [ ] **7.7 You:** Google Search Console → add aipolicy.ai → submit `https://aipolicy.ai/sitemap-index.xml`.

## Phase 8: the app in the stores (1–3 weeks, mostly waiting)

- [ ] **8.1 You:** a **Mac with Xcode** for the iPhone version (or a cloud build service such as Codemagic), and **Android Studio** (any computer) for Android.
- [ ] **8.2 Together:** build the app and run it on your own phone. Check news, search, a study and a bias report.
- [ ] **8.3 Me:** prepare the store texts, the screenshots, and the answers to Apple's privacy questions and Google's "Data safety" form.
  - Privacy-policy link: https://aipolicy.ai/privacy/.
- [ ] **8.4 You:** submit to Apple, which usually reviews in 1–3 days.
- [ ] **8.5 You:** on Google Play, run the closed test first if required (12 testers, 14 days; see 1.8), then submit.
- [ ] **8.6 You:** once both are approved, send me:
  - the App Store link;
  - the Google Play link;
  - your Apple **Team ID** (developer.apple.com → Membership);
  - the Android **SHA-256 app-signing fingerprint** (Play Console → Setup → App signing).
- [ ] **8.7 Me:** switch on the download buttons and app links, then push.
- [ ] **8.8 You:** on a phone with the app installed, tap "Download" on aipolicy.ai. It should open the app.

## Phase 9: later, optional

- [ ] Supabase **Pro** plan ($25 a month): daily backups, and the project is never paused. Recommended at launch.
- [ ] **Breaking-news notifications inside the app** (iPhone and Android). This needs new development by me (Firebase + Apple keys) and a new store version.
- [ ] Saving survey progress on the phone. Needs your OK; see our earlier chat.
- [ ] An Anthropic key on the server as a backup AI.

## Routine after launch

- **Daily:** approve the news in AIPolicy News (about 10 minutes).
- **Monday:** approve the Weekly newsletter before it is sent.
- **Design or text changes:** ask me in a chat, check the screenshots, then say "push". The website updates in minutes, and the app on its next start.
- **Server updates:** `bash deploy/update.sh` when I tell you there is something new for the server.
