# Roles and configuration (M6.6, M6.7)

Milestones M6.6 (seven roles, one permission table) and M6.7 (configuration centre, write-only secrets) of
`docs/architecture/migration-plan.md`. Built 18 November 2026. Migrations `090_seven_roles.sql` and
`091_config_centre.sql`.

## In plain words

- There are now **seven staff roles**, the ones the brief names. Everybody who already had an account keeps exactly
  the access they had; the owner (Valon Hasanaj) stays **Super Administrator**.
- What each role may do is written down **once**, in one table in the code. Every admin page and every admin action on
  the server checks that table. A new admin page that nobody has put in the table is refused for everyone, and the
  automatic tests fail until it is added.
- **Only a Super Administrator assigns or changes roles.** Every change is written to the tamper-evident activity log
  and signs the person out, so the new rights apply from their next sign-in. An Administrator can still add a new
  person, but only as a Read-only reviewer; the Super Administrator then gives them their role.
- **Settings → Team & roles** shows the whole matrix (read-only) and, for the Super Administrator, the role of each
  person.
- **Settings → Configuration** is the new configuration centre: settings with a type, a default and a check of every
  value; who may change each one; the last change; and a full history with the value before each change. It also
  lists, read-only, where every other setting of the platform lives (many already have their own screens).
- **Secrets** (AI keys, the e-mail password, WhatsApp, web push, Turnstile, free data-portal keys) can be stored
  encrypted. They are **write-only**: the panel shows only whether a secret is set, by whom and when — never the
  value, not even its last characters. Only the Super Administrator can set, clear or re-encrypt them. Without the
  server key `CONFIG_SECRETS_KEY` the panel refuses to store any secret.
- **AI stays paused.** The configuration centre shows the AI status but cannot change it or any AI ceiling. Storing an
  AI key does not switch AI on: the AI clients still read their keys from the server environment only.
- Nothing that is configured in the server environment today has moved. The environment always wins.

## 1. The seven roles

| Brief role | Stored value | Who has it on 18 Nov 2026 | Mapping |
|---|---|---|---|
| Super Administrator | `super_admin` | the owner | unchanged (M1.3) |
| Administrator | `admin` | existing admins | unchanged |
| Research Analyst | `analyst` | existing analysts | renamed in the panel only |
| Editor | `editor` | existing editors | unchanged |
| Researcher | `researcher` | nobody yet | **new** |
| Advisor | `advisor` | existing advisors | unchanged |
| Read-only reviewer | `reviewer` | nobody yet | **new** |

Stored values were kept, so no row changed in the migration and no module check (`role === 'admin'`, a super admin's
effective role `'admin'`) changed meaning.

## 2. The permission table

`api/src/admin/permissions.ts` holds:

- `ROLE_CAPABILITIES` — role → capabilities. The only place a right is granted.
- `ROUTE_CAPABILITIES` — admin route (path pattern below `/admin/api`) → the capability needed to **read** (GET/HEAD)
  and to **write** (every other method). First matching row wins.
- `enforceRouteCapabilities()` — runs on every admin request after sign-in (`admin/routes.ts`). No row → 403
  (`no_capability_declared`) for everyone; capability missing → 403 (`not_allowed`, with the capability named).
- `AREAS` in `admin/auth.ts` is **derived** (roles holding `<area>:view`); the existing per-area guards
  (`requireArea`), the menu and modules that read it keep working as a second line.

Capabilities are `<area>:view` and `<area>:edit` for each area, plus four special ones: `team:assign_roles`,
`config:restricted`, `config:secrets` and (since M3.25, 23 Nov 2026) `observatories:approve_indicators` — the approval of
Governance Implementation indicators, held by the Researcher and the Super Administrator (`docs/GOVERNANCE-IMPLEMENTATION.md` §5).
The configuration centre gained `governance.scoring_enabled` (Super Administrator, default off; it computes nothing).

Why a table in code and not in the database: the rights are reviewed and tested with the code, and nobody can grant a
role more rights with a database write that bypasses the activity log. Who holds which role is data
(`staff_users.role`); what a role may do is code. (The migration plan's `perm_*` tables were replaced by this; the
route × role sweep is as planned. Rights finer than the route table are checked with `can()` inside the handler.)

### The matrix

✓ = view and change · view = read only · — = no access.

| Area | Super Admin | Admin | Research Analyst | Editor | Researcher | Advisor | Read-only reviewer |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Home and the review list | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | view |
| Audience | ✓ | ✓ | — | ✓ | — | — | — |
| Bias Registry cases | ✓ | ✓ | ✓ | — | — | — | — |
| AI Incident Map | ✓ | ✓ | ✓ | — | — | — | view |
| Research Lab and research outputs (M7.3; research exports and replication packages: administrators) | ✓ | ✓ | ✓ | — | ✓ | — | — |
| Registry research exports | ✓ | ✓ | ✓ | — | — | — | — |
| Independence register | ✓ | ✓ | ✓ | — | ✓ | — | — |
| Law & Standards, Algorithm Register | ✓ | ✓ | — | ✓ | — | — | view |
| AIPolicy News | ✓ | ✓ | — | ✓ | — | — | view |
| Advisory | ✓ | ✓ | — | — | — | ✓ | — |
| Contact enquiries | ✓ | ✓ | ✓ | ✓ | — | ✓ | — |
| AIPolicy Weekly editions | ✓ | ✓ | — | ✓ | — | — | view |
| Weekly subscribers (addresses) | ✓ | ✓ | — | ✓ | — | — | — |
| Datasets and data quality | ✓ | ✓ | ✓ | ✓ | — | — | view |
| Observatories | ✓ | ✓ | ✓ | ✓ | — | — | view |
| Sources, entities, evidence | ✓ | ✓ | ✓ | ✓ | — | — | view |
| Team | ✓ | ✓ | — | — | — | — | — |
| AI & automation | ✓ | ✓ | — | — | — | — | — |
| Automation control centre (jobs) | ✓ | ✓ | view | view | — | — | view |
| System health and alerts (M6.8) | ✓ | ✓ | — | — | — | — | — |
| Activity log | ✓ | ✓ | — | — | — | — | — |
| Security tools | ✓ | — | — | — | — | — | — |
| Configuration centre | ✓ | ✓ | — | — | — | — | — |
| Assign roles | ✓ | — | — | — | — | — | — |
| Restricted settings | ✓ | — | — | — | — | — | — |
| Write-only secrets | ✓ | — | — | — | — | — | — |

Areas added after M6.6 by other milestones (e.g. the coverage report, M4.11) are rows in the same table; the Team &
roles page always shows the current table.

Notes:

- **Split areas.** The Incident Map (`incidents`) and the Weekly subscribers (`subscribers`) used to share an area
  with Bias Reports and the Weekly; they now have their own, given to the same roles as before, so that the
  read-only reviewer can read the Incident Map and the Weekly without decrypted Registry cases or subscribers'
  addresses.
- **Jobs.** Analysts and editors read the jobs of their own areas as before; controls (`jobs:edit`) are
  Administrators' (they already were, checked inside `admin/jobs.ts`).
- **Finer checks inside modules stay.** Several modules allow some actions to administrators only (reopening a law
  review, overriding a checklist, independence decisions, observatory preparation). They are unchanged.
- **The read-only reviewer holds no write capability.** Every non-GET admin route answers 403 for that role (tested).
- **Researcher:** the Research Lab and its data, and the independence register — no Registry cases, no Registry
  research exports (they are Registry data), no Advisory, no enquiries.

### Role changes

- `POST /admin/api/team/:id` with a new `role` needs `team:assign_roles` (Super Administrators). Adding a person
  (`POST /team`) with any role other than `reviewer` needs it too.
- Every change writes `changed the role of a team member to <role>` with `{ role, previousRole, sessionsEnded }` to
  the hash-chained `admin_audit`; the person's sessions end. Nobody changes their own role.
- The last active Super Administrator cannot be demoted or deactivated (panel and `npm run admin:role`).
- On the server: `npm run admin:role -- <e-mail> <role>` (any of the seven), recorded as "command line".

### Adding an admin route

Add a row to `ROUTE_CAPABILITIES` (and, for a new area, the area to `AREA_KEYS`, a label, and the roles in
`ROLE_CAPABILITIES`), then run `npm run roles:sync-demo` in `api/` (regenerates `admin/src/demo-roles.js`, which the
test compares). `test/admin-routes.test.ts` fails for a route without a row.

## 3. Configuration centre

`api/src/modules/config/registry.ts` (definitions), `store.ts` (storage), `api/src/admin/config.ts` (routes),
`admin/src/pages/Config.jsx` (Settings → Configuration).

### Typed settings

Each setting has a key, group, type (`boolean`, `integer` with range, `enum` with options, `email_list`), default,
validation, who may change it (`admin` = `config:edit`; `super_admin` = `config:restricted`) and what reads it.
A change writes, in one transaction: the value (`cfg_values`), a history row with the previous and new value, the
person and an optional reason (`cfg_history`, append-only by trigger), and an `admin_audit` entry. "Back to default"
removes the stored value and is recorded the same way.

| Key | Type / default | Who may change | Read by |
|---|---|---|---|
| `retention.audit_log` | enum, `no_limit` (only value) | Super Admin | the database (append-only log) |
| `retention.contact_enquiries` | enum, `no_limit` | Super Admin | recorded policy; no deletion job yet |
| `retention.inactive_reader_accounts` | enum, `no_limit` | Super Admin | recorded policy; no deletion job yet |
| `retention.raw_documents` | enum, `no_limit` | Super Admin | recorded policy; no deletion job yet |
| `notifications.security_alert_recipients` | e-mail list (≤ 5), empty | Super Admin | M6.8 job `system-health` (security alerts, once per alert) |
| `notifications.failed_job_alerts` | boolean, off | Admin | M6.8 job `system-health` (job and platform alerts to the active Administrators) |
| `publication.batch_max_low_risk` | integer 1–100, 25 | Admin | M6.2 review workspace (batch dismissals, assignment, deferral) |
| `review.sla_days_urgent` / `_normal` / `_low` | integer, 3 / 14 / 60 days | Admin | M6.1/M6.2 review time per priority band (1–2, 3–5, 6–9); proposed defaults |
| `languages.translation_review_required` | boolean, on | Super Admin | recorded policy (owner decision) |
| `signin.whatsapp_enabled` | boolean, off | Super Admin | WhatsApp sign-in switch (`WHATSAPP_ENABLED=1` also switches on) |
| `signin.whatsapp_phone_number_id`, `signin.whatsapp_template_name`, `signin.whatsapp_template_language` | text (checked pattern), empty / empty / `en` | Super Admin | WhatsApp sign-in; each environment variable wins (`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANG`) |

The retention defaults are the owner's decision of 18 November 2026 (no time limit). These settings are honest about
their state: most are recorded now for consumers that later milestones build; `getSetting(db, key)` is how such code
reads them.

### Write-only secrets

| Secret | Environment variable | Read today by |
|---|---|---|
| `openai_api_key`, `anthropic_api_key` | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | AI clients read the environment only; AI stays paused |
| `smtp_url` | `SMTP_URL` | mailer reads the environment; e-mail provider not chosen yet |
| `whatsapp_access_token` | `WHATSAPP_ACCESS_TOKEN` | WhatsApp sign-in, via `resolveSecret` (environment wins; 18 Nov 2026, `docs/WHATSAPP-SETUP.md`) |
| `vapid_private_key` | `VAPID_PRIVATE_KEY` | environment |
| `turnstile_secret` | `TURNSTILE_SECRET` | environment |
| `courtlistener_token` | `COURTLISTENER_TOKEN` | nothing yet (M3.2) |
| `api_data_gov_key` | `API_DATA_GOV_KEY` | nothing yet (SAM.gov / US Congress connectors) |
| `research_export_token` | `RESEARCH_EXPORT_TOKEN` | environment |

- **Encryption at rest:** AES-256-GCM (`crypto.ts encrypt`), layout `[key version][iv][tag][ciphertext]`, AAD
  `cfg-secret|<name>` (a ciphertext copied to another name does not decrypt). Key: `CONFIG_SECRETS_KEY`
  (`1:<base64 32 bytes>[,2:…]`), which must differ from the report and two-step keys (the API refuses to start).
- **Never returned:** the API returns per secret only `stored`, `setBy`, `setAt`, `rotatedAt`, `keyVersion`,
  `needsRotation`, `envSet`, `effective` (`environment` / `stored` / `none`). The value never appears in a response,
  the history, the activity log or a log line; the set request is answered without echoing it. Tested by searching
  every response for the value.
- **Who:** status visible to Administrators; set, replace, clear, re-encrypt: Super Administrators (`config:secrets`).
- **No key, no writes:** without `CONFIG_SECRETS_KEY` every write and the re-encryption answer 409
  `secrets_key_missing`; the status page says so; everything else works.
- **Rotation:** add a new version to `CONFIG_SECRETS_KEY` (`1:<old>,2:<new>`), restart, then "Re-encrypt with the
  current key" (or `npm run config:rekey-secrets`); each re-encrypted secret gets a history row; then remove the old
  version. A secret stored under a version that is no longer configured is reported as unreadable, never guessed.
- **Server-side use:** `resolveSecret(db, cfg, name)` returns the environment value when set, else the stored one.
  No route calls it. Consumers switch to it one by one in later milestones (none switched in M6.7).
- `deploy/setup.sh` generates `CONFIG_SECRETS_KEY` for a new server; `deploy/update.sh` adds one to an older
  `deploy/.env` once (copy `deploy/.env` to the password manager again afterwards).

### Where every setting lives

| Kind | Lives in | Changed in |
|---|---|---|
| Bootstrap keys and secrets (`DATABASE_URL`, `HASH_SECRET`, `REPORT_ENCRYPTION_KEYS`, `STAFF_TOTP_KEYS`, `CONFIG_SECRETS_KEY`) | server environment (`deploy/.env`, root only) | the server; never the panel |
| Public addresses, CORS, mail sender, Registry thresholds, AI providers/models/order | server environment | the server |
| Provider keys and tokens | server environment; optionally `cfg_secrets` (write-only), environment wins | the server; Settings → Configuration (Super Admin) |
| AI on/off and the AI ceilings (`ai.control`) | `settings` table | Settings → AI & automation (unchanged; AI paused) |
| Law & Standards AI limits, prices, publication rules (`intel.*`, `ai.prices`) | `settings` table | Intelligence Hub → AI & costs |
| Paused jobs, schedules (`jobs.paused`, `intel.monthly`, …) | `settings` table | Settings → Automation |
| News, Weekly, Lab gates, Incident Map settings | `settings` table | their own screens |
| Typed platform settings (retention, notifications, publication, languages) | `cfg_values` + `cfg_history` | Settings → Configuration |

The configuration page shows the second half of this list read-only, with links in words to each screen.

### Publication switches for DRAFT public fields (23 Nov 2026)

Boolean settings, Super Administrators only (`config:restricted`), group "Publication rules":
`publication.public_verification_dimensions` (M1.10), `publication.legal_status_brief_public` (M2.5),
`publication.incident_brief_fields_public` (M2.2) and, since 24 Nov 2026, `publication.register_provenance_public`
(M2.10). Off, the public API does not return the fields; the site components additionally need their block in
`site/src/content/drafts/public-fields.json` approved. **On since 24 Nov 2026** (owner approval pack A5.1: labels
approved; defaults `true` in `registry.ts` and the values written by migration 200, recorded in the configuration
history as "migration 200"; Changelog v1.14.4).

`news.editor_approves_every_article` (24 Nov 2026, owner decision A3.2; Super Administrators; default **on**): while on,
no AIPolicy News article is approved by automatic publication (`news/write.ts`) and the AIPolicy News settings refuse to
switch automatic publication on (409 `editor_approval_required`).

### Monthly update (24 Nov 2026)

`automation.collectors_only_via_monthly_update` (group Automation, boolean, default **on**, Administrators): while on, the
worker does not start the scheduled collectors of the eleven datasets and the three monthly database runs start no
scheduled run; the owner's **Run monthly update** reads the sources instead (`docs/MONTHLY-UPDATE.md` §5). New admin
route row `/monthly-update` → `automation:view` / `automation:edit` (Super Administrators and Administrators; the
Settings tab "Monthly update" and the Home button); `npm run roles:sync-demo` re-run.

### Admin routes added 23 Nov 2026 (under existing route-table rows)

`/automation/ai/*` (M4.7 AI tasks; row `/automation`: administrators), `/intel/legal-status/*` (M2.5) and
`/intel/register-coding/*` (M2.10) (row `/intel`: hub), `/datasets/search-synonyms/*` (M5.7; row `/datasets`). No new
area or capability; `npm run roles:sync-demo` re-run.

## 4. Tests

- `test/roles-config.test.ts`: the matrix (seven roles, the old roles' areas unchanged, least privilege of the new
  roles, AREAS derived, the demo copy identical); server-side reviewer and researcher checks; role assignment by Super
  Administrators only with the audit entry and sign-out; typed settings (validation, rights, history with previous
  values, audit, reset, append-only history, AI untouched); secrets (refused without the key, encrypted at rest,
  never returned anywhere, admins cannot write, AAD binding, environment wins, rotation to a new key version,
  history without values, clear); key reuse refused.
- `test/admin-routes.test.ts`: every admin route must match a row of `ROUTE_CAPABILITIES`; signed out → 401; seven
  roles × every route: a role without the capability → 403; the reviewer → 403 on every write route; a role with the
  capability is not refused by a stricter module guard on any GET route without parameters.

## 5. Not done here (deferred)

- WhatsApp sign-in reads its stored token since 18 Nov 2026 (owner decision, night, item 3; `docs/WHATSAPP-SETUP.md`); the text type of setting (pattern-checked, empty = not set) was added for its three values. Otherwise (apart from the SAM.gov key, M3.6) no consumer reads a stored secret yet: AI clients, mailer, web push, Turnstile and the research export
  still read the environment (deliberately; AI stays paused). Switching each to `resolveSecret()` is a small,
  separate change per consumer.
- The settings recorded for M6.2 (batch size) and M6.8 (alerts) are read since 18 Nov 2026 (`docs/ADMIN-CONTROL-CENTRE.md`).
- Per-dataset scoping inside an area (e.g. a Research Analyst limited to some datasets) is not modelled.
- The UI hides most write buttons by area, not by capability: a read-only reviewer still sees some buttons that the
  server then refuses (403). `/auth/me` returns `capabilities` for the pages to use.
- WebAuthn, alerts on repeated lockouts and a runtime database role without DDL rights remain as listed in
  `security-and-governance.md`.
