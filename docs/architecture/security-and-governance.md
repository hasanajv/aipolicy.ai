# Security and governance

## In plain words (for the owner)

The platform already protects the most sensitive material well: bias reports are encrypted inside the application,
no IP addresses are stored, reporters are anonymous, and staff sign-in uses strong password hashing and optional
two-step codes. What the brief asks for on top is mainly **more precise roles** (seven instead of four), **two-step
sign-in for every staff account**, the ability to **see and end sessions**, an **activity log that cannot be quietly
edited**, a **safe place in the admin for keys** (AI, e-mail, WhatsApp, free data-portal keys) and written **retention
and separation rules** for each kind of data.

This document does not claim compliance with GDPR or the Swiss FADP. Technical controls support compliance; whether
the platform complies is a legal assessment. The list in §9 is what a lawyer should review.

---

## 1. Roles: brief §14.7 vs today

Today (`api/src/admin/auth.ts`, `AREAS`): admin, analyst, editor, advisor; enforced server-side per area by
`requireArea`, plus admin-only checks inside modules.

| Brief role | Closest today | Gap |
|---|---|---|
| Super Administrator | admin | no separation between system owner and day-to-day admin (team, automation, secrets, audit) |
| Administrator | admin | same role does everything, including reading the audit log |
| Research Analyst | analyst | today analyst also handles Bias Reports and Incident Map; fine, but needs per-dataset scoping |
| Editor | editor | editor reaches Law DB, Register, News, Weekly, Audience |
| Researcher | — (analyst) | Lab and research outputs without Registry access does not exist |
| Advisor | advisor | correct firewall (no Registry, Lab, research data, firewall register); enquiries are scoped server-side by role (`enquiryScope`, `api/src/admin/routes.ts:147`) |
| Read-only reviewer | — | missing |

Target permission model (table-driven, `perm_*` tables in `data-architecture.md` §9.14): permissions are
`<area>:<action>` (e.g. `incidents:publish`, `legal:review`, `registry:read_case`, `registry:export`,
`research:approve_protocol`, `advisory:decide_independence`, `audit:read`, `config:secrets`, `jobs:run`).

| Permission group | Super admin | Admin | Research analyst | Editor | Researcher | Advisor | Read-only reviewer |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Registry cases (read decrypted, message, code) | ✓ | ✓ | ✓ | | | | |
| Registry aggregates, public summary | ✓ | ✓ | ✓ | read | read | | read |
| Incident Map edit / publish | ✓ | ✓ / ✓ | ✓ / ✓ (no "anyway") | ✓ / – | | | read published + queue |
| Law DB, Register, new observatories: review | ✓ | ✓ | ✓ | ✓ | read | | read |
| Publish legal status change, enforcement decision | ✓ | ✓ | ✓ | | | | |
| News, Weekly drafting / approve send | ✓ | ✓ / ✓ | | ✓ / – | | | read |
| Research Lab design / approve protocol (four-eyes) | ✓ | ✓ | ✓ | | ✓ | | |
| Unpublished research data and exports | ✓ | ✓ | ✓ | | ✓ | | |
| Advisory engagements | ✓ | ✓ | | | | ✓ | |
| Independence decision (firewall) | ✓ | ✓ (documented) | | | | | |
| Firewall register | ✓ | ✓ | ✓ | | ✓ | | |
| Sources, jobs: view / run / change schedule | ✓ | ✓ | view/run | view/run | | | view |
| AI control, budgets, prompts | ✓ | ✓ | | prompts (news/weekly) | | | |
| Secrets (write-only) | ✓ | | | | | | |
| Team, roles | ✓ | ✓ (not super admins) | | | | | |
| Audit log read | ✓ | ✓ (not own entries' deletion — nobody can delete) | | | | | |

Mapping of existing accounts at migration: admin → Administrator (the first/owner account → Super Administrator, by
owner choice), analyst → Research Analyst, editor → Editor, advisor → Advisor. No existing user loses or gains access
on the day of migration; new roles are opt-in assignments.

Enforcement: one middleware `requirePermission(perm)` replacing `requireArea(area)` route by route, with a test that
walks every registered admin route × every role and compares with the matrix (a route without a declared permission
fails the test).

## 2. Authentication

| Control | Today | Target |
|---|---|---|
| Password hashing | Argon2id, ≥12 chars | keep |
| Lockout and rate limit | 5 failures → 15 min; per-client limit | keep; add alert to super admins after repeated lockouts |
| 2FA | TOTP optional (`auth.ts:151`) | **mandatory** for all staff: after first password change the account can reach only `/auth/*` until TOTP is enabled (same mechanism as `must_change_password`); recovery codes (10, hashed); WebAuthn later (optional) |
| TOTP secret encryption | `REPORT_ENCRYPTION_KEYS` | own key `STAFF_TOTP_KEY` (re-encryption migration) |
| Sessions | 12 h / 2 h idle, HMAC token, password change revokes own other sessions | session list per user (created, last seen, user agent family, no IP), "sign out everywhere", admin revoke, revoke all on role change or deactivation |
| CSRF | custom header + same-origin Origin | keep |
| Reader accounts | link/code sign-in, token in `localStorage`, 60 days | add "sign out everywhere", shorter idle expiry option, inactive-account deletion (owner decision) |
| Registry claim codes | Argon2id, constant-time miss | keep |
| Research export API | single static bearer token | replace with per-person API keys (hashed, scoped, expiring) recorded in the audit log |

## 3. Tamper-evident audit log

Today: `admin_audit` (actor, action, target, detail, at); the application only inserts, but any database role with
write rights can update or delete rows, and nothing would show it.

Target `aud_log`:

```sql
CREATE TABLE aud_log (
  seq        bigint PRIMARY KEY,                  -- gapless, assigned under an advisory lock
  at         timestamptz NOT NULL DEFAULT now(),
  actor_id   uuid, actor_name text NOT NULL, actor_role text, session_ref text,   -- session token hash prefix, not the token
  category   text NOT NULL,   -- auth, access, edit, approval, rejection, download, permission, config, automation, ai_internal, conflict
  action     text NOT NULL, target_type text, target_id text, detail jsonb,      -- never decrypted report text
  prev_hash  bytea NOT NULL,
  hash       bytea NOT NULL                       -- HMAC-SHA256(AUDIT_CHAIN_KEY, seq|at|actor|category|action|target|detail|prev_hash)
);
REVOKE UPDATE, DELETE, TRUNCATE ON aud_log FROM PUBLIC;
-- trigger: BEFORE UPDATE OR DELETE → RAISE EXCEPTION
```

- The application role has INSERT and SELECT only (a separate migration role owns the table). On Supabase the API
  connects as a role that cannot alter the trigger.
- A daily job verifies the chain and writes the head hash to `job_runs.stats`; the head hash is also e-mailed weekly
  to the super administrator (an external anchor), so a rewrite of the whole chain is detectable.
- Events (brief §14.8): sign-ins and failures, record access of confidential records (opening a case already logged),
  edits, approvals, rejections, downloads (admin and reader downloads), permission/config/automation changes, AI
  operations on internal data, conflict decisions.
- `admin_audit` is kept read-only; a view `audit_all` unions both for the Activity page. Retention: audit log kept
  for at least 6 years (owner/legal decision, §9).

## 4. Secrets

| Kind | Where today | Target |
|---|---|---|
| Bootstrap (`DATABASE_URL`, `HASH_SECRET`, `REPORT_ENCRYPTION_KEYS`) | `deploy/.env` (root-only) | stay in env; add `SETTINGS_ENCRYPTION_KEY`, `AUDIT_CHAIN_KEY`, `STAFF_TOTP_KEY`, `READER_CONTACT_KEY`; document key rotation |
| AI keys, SMTP URL, WhatsApp token, VAPID private key, Turnstile secret, free data-portal keys | env | encrypted `cfg_secrets` (AES-256-GCM, versioned key), write-only in admin, shown as "set · last 4 · set by · date"; env overrides; never logged, never returned |
| Stray script `api/tok.mts` | in the repository folder | delete (it computes valid unsubscribe tokens with the real `HASH_SECRET`) |

Never in the repository, never in chat (standing rule). Backups contain ciphertexts only; keys are kept separately
(owner's password manager, `docs/LAUNCH-CHECKLIST.md` step 3.7).

## 5. Data separation

| Class | Examples | Storage | Who | Leaves the server as |
|---|---|---|---|---|
| Public | published records of the 11 datasets, news, Weekly, research outputs marked public | normal tables, `search_index`, `storage/published` | everyone | API, downloads |
| Internal | candidates, review notes, editor notes, source health, AI outputs | normal tables | staff per role | never public; `internal_note` fields excluded by public views (tests) |
| Confidential Registry | reports, messages, coding, case summaries | `reports*`, encrypted fields; sealed module | Registry roles only | aggregates above thresholds only |
| Unpublished research | Lab responses, pilot data, embargoed results, research files | `experiment_*`, `storage/research` | Research roles | de-identified exports with k-anonymity, recorded |
| Advisory | engagements, client notes | `engagements*` | Advisor, admins | never into research, search, Weekly or Ask |
| Personal data of readers/subscribers | encrypted e-mail/phone, hashes | `reader_*`, `subscriptions` | system; admins see counts | e-mails sent to them only |

Controls to add: a `classification` column on new tables where mixed; database views as the only read path for public
routes; a test suite "nothing restricted leaks" (§7); storage sub-roots with separate backup and retention.

## 6. Retention (today and target)

| Data | Today (code) | Target / decision needed |
|---|---|---|
| Report narrative and free text | 24 months then redacted (`REPORT_RETENTION_MONTHS`, `jobs/retention.ts`) | keep; reminders to analysts 30 days before |
| Report notes, messages | with narrative | keep |
| Rate-limit rows, idempotency keys | 24 h | keep |
| Unconfirmed subscriptions | 7 days | keep |
| Contact enquiries | 36 months | owner/legal confirm |
| Article text | 30 days | keep |
| AI usage logs (`ai_runs`) | 13 months | `ai_operations` outputs: 13 months unless linked to an approved record (then kept with the record's evidence) |
| Page views | 25 months; salts 1–8 days; visitor codes 400 days | keep |
| Job runs | 90 days | keep; `intel_jobs` succeeded rows: add 90-day cleanup (none today) |
| Raw documents / evidence texts | no rule (storage grows) | keep while referenced by a claim; unreferenced raw files 12 months |
| Reader accounts | until deletion; no inactivity rule | owner decision (e.g. 24 months inactive) |
| Audit log | no rule | ≥ 6 years (legal) |
| Backups | 30 days DB, 7 days Hub files, same server | off-site copy, encrypted; restore test quarterly |

## 7. Privacy-by-design controls

Present (with evidence): no IP storage (`api/src/ratelimit.ts`, migration 001 header); report free-text encryption
bound to report and field; claim codes hashed; day-precision submission dates; coarse demographics; separate
consents; self-erasure; public thresholds and cell suppression; identifier warnings in the form and server flags;
cookieless audience counting with rotating salts; reader e-mail encrypted with keyed-hash lookup; download tickets
without storage; Weekly confidentiality classes and identifier scan; OECD editor names dropped on import; Register
`first.last@` contacts removed (`docs/ALGORITHM-REGISTER.md`); internal notes excluded from public APIs; logs never
contain request bodies.

Missing: captcha widget on public forms (API supports Turnstile; site has none); DSAR intake workflow for readers and
subscribers; inactive-account deletion; documented records of processing; encryption at rest for the storage volume
(depends on host); key separation (§4); automated "no restricted data in public output" tests across all datasets;
a data-protection review of the Incident Map (named organisations; natural persons in court cases).

Negative tests to add (brief §23): unpublished never public (all datasets, by id, list, facet, map, export, search,
Ask); advisors cannot read Registry reports, unpublished research or firewall reasons; unverified legal records never
labelled verified (including the bulk-published 366); AI cannot publish an incident (no code path from an AI task to
`publish`); failed jobs never corrupt records (with a real-transaction test adapter); duplicate ingestion never
duplicates canonical records; organisations cannot see internal notes; public search reveals nothing restricted;
newsletters never include confidential records (exists for Weekly); no protected export without permission.

## 8. Threat model summary

| Asset | Threat | Current controls | Added controls |
|---|---|---|---|
| Registry reports | DB leak; insider browsing | app-level encryption, role restriction, case-open audit | tamper-evident log, per-case access reasons for bulk access, alerts on unusual volume |
| Staff accounts | phishing, credential stuffing | Argon2id, lockout, optional TOTP | mandatory 2FA, session revoke, alerts |
| Public data integrity | AI hallucination, poisoned sources, prompt injection | quotes verified in code, model has no tools, passages as data, injection flagged (`intel-verify.md`), review before publish | verification dimensions, change review, source trust step |
| Crawler | SSRF, DNS rebinding, resource exhaustion | public-address check per redirect, streaming caps, timeouts | DNS pinning, per-queue concurrency |
| Publication rules | accidental mass publication | preview flags refused in production; bulk unpublish admin-only with dry run | permission per publish action, audit chain |
| Secrets | leakage in repo/logs | env only, logs without bodies | `cfg_secrets`, remove `api/tok.mts`, secret scanning in CI |
| Availability | single server | Caddy, Docker restart, nightly backup | off-site backups, restore test, uptime monitor, staging |
| Supply chain | vulnerable dependencies | lockfiles | `npm audit` / Dependabot-style scanning in CI |
| Firewall | conflict of interest | name match with aliases, hold, admin decision with reason | entity-based conflict check (same entity across Registry, Incident Map, Research, Advisory), documented approvals in audit chain |

## 9. Items for legal review (owner)

1. Lawful basis and DPIA for the Bias Registry (special-category data, GDPR Art. 9; FADP sensitive data) — already
   flagged as a prerequisite in `api/README.md`.
2. Incident Map: naming organisations and, in court cases, natural persons; right-of-reply text; corrections policy;
   defamation risk for "alleged/pending" and "reported" statuses.
3. Reader accounts privacy text (`docs/ACCOUNT-PRIVACY-NOTE.md`, seven open points) and app-store privacy forms.
4. Retention periods in §6 (contact enquiries, audit log, inactive accounts, raw documents).
5. Reuse terms of OECD.AI and STIP descriptions (currently internal only) and of each new source (TED, national
   portals, court portals) — licences recorded per source.
6. Copyright: standards (metadata only), news article text (30-day cache for drafting), publisher images (licence
   rule exists).
7. Processor agreements: hosting (Hetzner), database (Supabase), e-mail provider (not chosen), Meta (WhatsApp), AI
   providers (OpenAI, Anthropic) — and transfers outside CH/EU.
8. Advisory: wording that implies certification (`site/src/content/arms/advisory.json` "Certify",
   "Certifications (in development)") vs `methodology.json` "We do not certify systems" and the brief §12.
9. Research ethics: whether Lab studies need external ethics approval before launch, and by whom.
