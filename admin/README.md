# aipolicy admin panel

The staff panel for aipolicy.ai. It is served by the API at **`/admin`**, for example `https://api.aipolicy.ai/admin/`.

## Areas and roles

> **Note (26 Nov 2026).** The table below is the first version of the panel (four roles). The panel now has seven roles
> and a menu by arm and database: the current description is `../docs/ROLES-AND-CONFIG.md` (roles, permissions,
> configuration) and `../docs/ADMIN-CONTROL-CENTRE.md` (every screen). The rules under "How the panel enforces the
> website's promises", "First sign-in", "Security" and "Development" are current.

The menu follows aipolicy's four arms. Each person only sees their own part of the work.

| Arm | Area | What you do there | Admin | Analyst | Editor | Advisor |
| --- | --- | --- | :-: | :-: | :-: | :-: |
| — | **Home** | What needs attention today, then one card per arm | ✓ | ✓ | ✓ | ✓ |
| Registry | **Bias reports**, **Messages** | Triage and verify reports (*New → Screening → Triage → In review → Verifying → Published*); hold, merge or decline with a reason; message reporters through their reference ID; team notes | ✓ | ✓ | | |
| Research | **Experiments** | Build surveys and scenario experiments, pre-register them, have a second person approve, launch, read results, export | ✓ | ✓ | | |
| Research | **Research data** | De-identified registry export with a privacy level (k) and a recorded purpose | ✓ | ✓ | | |
| Research | **Firewall register** | Organisations under Registry investigation or Research study. Advisory can't take them on as clients | ✓ | ✓ | | |
| Hub | **Policy monitor** | The crawler's finds (official feeds, world press via GDELT, US Federal Register) → *Add to Hub* or *Not relevant*; sources; the public newsroom | ✓ | | ✓ | |
| Hub | **Hub library** | Laws, drafts, guidance, standards and enforcement actions with stage history, plain-language summaries and framework mapping; publish to the public Hub API | ✓ | | ✓ | |
| Advisory | **Engagements** | Client work from enquiry to delivery, then *Scope → Data audit → Measure → Remediate → Certify* | ✓ | | | ✓ |
| Audience | **Enquiries** | Contact-form messages. Advisory requests go to advisors, everything else to analysts and editors | ✓ | ✓ | ✓ | ✓ |
| Audience | **Newsletter** | Subscribers, removal on request, confirmed list as CSV | ✓ | | ✓ | |
| Evidence | **Sources & datasets** | One list of every source across all datasets (search, filters, add, edit, switch on/off, test connectivity, history); the dataset metadata registry. Editing a source is limited to the people who look after the datasets it feeds (News, Law & Standards, Register: editors; Incident Map: analysts) | ✓ | ✓ | ✓ | |
| Settings | **Team**, **Activity log** | People and roles; the append-only log | ✓ | | | |

### How the panel enforces the website's promises

- **Research method: pre-register first.** A study needs a research question, hypotheses, an analysis plan and consent text before it can go to review.
- **Four-eyes approval.** Someone other than the person who sent a study for review must approve it.
- **Locked protocol.** Approval stores a SHA-256 fingerprint of the full protocol, and nothing in it can be edited afterwards. To change a study, duplicate it.
- **Balanced, tamper-proof assignment.** Respondents are assigned the version with the fewest answers. A signed, single-use token means nobody can pick their version or submit twice.
- **The firewall.** Advisors can't open reports, experiments, research data or the firewall register.
- **Recusal.** A new engagement, or a new firewall entry, automatically checks client names against the register. Legal forms and accents are ignored when matching.
  - A match puts the engagement on hold. The advisor sees only "independence review", never why.
  - Only an admin can clear or decline it, and must give a written reason.
- **No client veto.** Work can't start until the contract is confirmed to give the client no say over findings.

## First sign-in

1. On the server, create the first admin:
   ```bash
   cd api && npm run admin:create -- you@example.org "Your Name"
   ```
   This prints a temporary password once. On the production server (Docker) `deploy/setup.sh` does this for you; to
   repeat it there: `docker compose -f deploy/docker-compose.yml exec api node dist/admin/create-admin.js you@example.org "Your Name"`.
2. Open `/admin`, sign in, and choose your own password.
3. Go to **My account** and turn on **two-step sign-in**. Scan the QR code with an authenticator app such as Google Authenticator, Microsoft Authenticator, 1Password or Authy.
4. Add the rest of the team under **Team**. Each person gets a one-time password; give it to them in person or by phone.
   Add at least two people who can approve experiments, because one person can't approve their own study.

## Security

- **Passwords** are hashed with Argon2id and need at least 12 characters. Five wrong passwords lock the account for 15 minutes, and sign-in is also rate-limited per connection.
- **Two-step codes** follow RFC 6238. The secret is stored encrypted with the report keys.
- **Session cookie** is HttpOnly, SameSite=Strict and Secure in production, scoped to `/admin`. A session ends after 2 hours idle or 12 hours in total. The database stores only an HMAC of the token.
- **Cross-site requests:** every write needs the `X-Admin-Request` header and a same-origin `Origin`. The admin API sends no CORS headers.
- **Content Security Policy:** strict, with `script-src 'self'`, no inline scripts and `frame-ancestors 'none'`. Pages are `noindex`.
- **Activity log:** opening a report (which decrypts the reporter's words) is logged, as are every change and every download.
- **Safety rails:** the last active admin cannot be removed, and you cannot remove your own admin access.

## Development

```bash
cd admin && npm install
npm run dev          # http://localhost:5180 — proxies /admin/api to the API on :8787
npm run build        # → admin/dist, served by the API when ADMIN_UI_DIR points to it
npm run build:demo   # → admin/demo-dist: the same panel with invented sample data, nothing saved (for previews)
```

The demo build replaces the network layer (`src/backend-demo.js`) and contains no real data. Never deploy it as the real panel.
