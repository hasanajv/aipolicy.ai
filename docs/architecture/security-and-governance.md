# Security and governance

## In plain words (for the owner)

The platform already protects the most sensitive material well: bias reports are encrypted inside the application,
no IP addresses are stored, reporters are anonymous, and staff sign-in uses strong password hashing and, since
18 November 2026 (M1.3), **mandatory** two-step codes with one-time recovery codes, a session list with "sign out", and
a Super Administrator role. The activity log is now **tamper-evident** (M1.13): every entry is chained to the one before,
the database refuses edits and deletions, and a nightly anchor of the latest fingerprint goes to the archive storage.
Since M6.6/M6.7 (18 Nov 2026) the seven roles of the brief are enforced from one permission table on every admin
route, only the Super Administrator assigns roles, and keys can be stored encrypted and write-only in the new
configuration centre (`docs/ROLES-AND-CONFIG.md`). What the brief asked for on top was mainly **more precise roles** (seven instead of four), **two-step
sign-in for every staff account**, the ability to **see and end sessions**, an **activity log that cannot be quietly
edited**, a **safe place in the admin for keys** (AI, e-mail, WhatsApp, free data-portal keys) and written **retention
and separation rules** for each kind of data.

This document does not claim compliance with GDPR or the Swiss FADP. Technical controls support compliance; whether
the platform complies is a legal assessment. The list in §9 is what a lawyer should review.

---

## 1. Roles: brief §14.7 — implemented (M6.6, 18 Nov 2026)

**Seven roles, one permission table** (`api/src/admin/permissions.ts`; full description and matrix in
`docs/ROLES-AND-CONFIG.md`). `ROLE_CAPABILITIES` (role → capability) is the only place a right is granted;
`ROUTE_CAPABILITIES` declares the capability every admin route needs (read for GET/HEAD, write otherwise), and
`enforceRouteCapabilities` checks it on every admin request after sign-in — a route without a row is refused for
everyone (deny by default) and fails the route inventory test. `AREAS` (`admin/auth.ts`) is derived from the table, so
the older per-area guards and module checks keep working as a second line. Migration `090_seven_roles.sql` only widens
the role constraint; no account changed role.

| Brief role | Stored role | Mapping on 18 Nov 2026 |
|---|---|---|
| Super Administrator | `super_admin` | the owner (Valon Hasanaj) — unchanged |
| Administrator | `admin` | existing admins, unchanged |
| Research Analyst | `analyst` | existing analysts, unchanged access |
| Editor | `editor` | existing editors, unchanged access |
| Researcher | `researcher` | new: Research Lab and its data, independence register; no Registry cases or exports, no Advisory |
| Advisor | `advisor` | existing advisors, unchanged (firewall: no Registry, Lab, research data, independence register) |
| Read-only reviewer | `reviewer` | new: reads Law & Standards, Incident Map, News, Weekly editions, observatories, sources, datasets, jobs; **no write capability**; no Registry cases, research data, Advisory, subscribers, enquiries |

Least privilege: a capability not in the table is refused; the two new roles start with the minimum above. Two areas
were split so the reviewer can read without seeing sensitive data: the Incident Map (`incidents`, previously under
Bias Reports) and Weekly subscribers' addresses (`subscribers`, previously under the Weekly) — both given to exactly
the roles that had them before.

**Role changes only by a Super Administrator** (`team:assign_roles`): the panel refuses a role change by anyone else
(`super_admin_only`); an Administrator may add a new person only as a Read-only reviewer. Every change is written to
the hash-chained `admin_audit` (`changed the role of a team member to <role>`, with `previousRole`) and ends the
person's sessions; nobody changes their own role; the last active Super Administrator cannot be demoted or
deactivated (panel and `npm run admin:role`). The Team & roles page shows the matrix read-only.

What only a Super Administrator can do: assign roles; manage other super admins' accounts; the `security` area
(every live staff session, sign everyone else out, anchor the activity log); write-only secrets (`config:secrets`);
restricted settings (`config:restricted`: retention, security notifications).

Still open: per-dataset scoping inside an area; the panel hides write buttons by area, not yet by capability (the
server refuses regardless); `/auth/me` returns the capabilities for that.

## 2. Authentication

| Control | Today | Target |
|---|---|---|
| Password hashing | Argon2id, ≥12 chars | keep |
| Lockout and rate limit | 5 failures → 15 min; per-client limit | keep; add alert to super admins after repeated lockouts |
| 2FA | **done (M1.3): mandatory** for all staff. Without an enrolled authenticator a session reaches only `/auth/*` (`requireStaff`, error `two_step_required`), after the temporary password is changed; no disable route while mandatory; an admin reset signs the person out and forces enrolment again. Enabling ends every other session of the person (a password-only session elsewhere must not become a full one). 10 recovery codes, shown once, stored as HMAC(`HASH_SECRET`), single use (marked used in the same statement that finds them), regenerated with the password; wrong ones count towards the 5-try lock | WebAuthn later (optional). Known limit: whoever knows a not-yet-enrolled account's password can enrol first; new accounts get a temporary password handed over in person, and existing accounts should enrol promptly |
| TOTP secret encryption | **done (M1.3):** `STAFF_TOTP_KEYS` (versioned, must differ from the report keys); `staff_users.totp_key` says which key set encrypted each secret; old `report` secrets re-encrypted at the next sign-in or by `npm run admin:rekey-totp` (also for rotation). Unset: report keys as before, warning in production | — |
| Sessions | **done (M1.3):** 12 h / 2 h idle, HMAC token; session list per person (device summary such as "Firefox on Linux", started, last active, how signed in; no IP, no full user-agent string); end one / all others; admin "sign out everywhere" for a team member; super admin "sign everyone else out"; all sessions end on password reset, role change, deactivation and two-step reset; password change ends all other sessions. Ending a session deletes its row: the next request is refused | alerts on repeated lockouts (later) |
| CSRF | custom header + same-origin Origin | keep |
| Reader accounts | link/code sign-in, token in `localStorage`, 60 days | add "sign out everywhere", shorter idle expiry option, inactive-account deletion (owner decision) |
| Registry claim codes | Argon2id, constant-time miss | keep |
| Research export API | single static bearer token | replace with per-person API keys (hashed, scoped, expiring) recorded in the audit log |

## 3. Tamper-evident audit log

**Implemented (M1.13, migration `045_audit_chain.sql`, `api/src/modules/audit/chain.ts`).** The existing `admin_audit`
table itself is chained (no second table, no union view):

- `seq` (gapless 1, 2, 3 …), `prev_hash`, `entry_hash = sha256(prev_hash || '|' || canonical JSON)`, where the
  canonical JSON is PostgreSQL's `jsonb` text of `{v, seq, actor {id, name}, action, object, time (UTC, µs), details}`
  (`aip_audit_canonical`, `aip_audit_hash`). A BEFORE INSERT trigger writes them for **every** writer (API, worker,
  command-line tools), whatever the writer passes; `audit_chain_head` (one row) holds the latest seq and hash, and its
  row lock orders concurrent writers (tested with 25 parallel writers on both engines).
- **Append-only:** BEFORE UPDATE/DELETE (row) and BEFORE TRUNCATE (statement) triggers raise for every role; deleting
  the head is refused too; `REVOKE UPDATE, DELETE, TRUNCATE … FROM PUBLIC`. The panel has no edit or delete route. The
  old foreign key `actor_id → staff_users ON DELETE SET NULL` was dropped (it would have rewritten entries when an
  account is deleted); the id stays as a plain value.
- **Back-fill:** the migration chained the existing rows in insertion (`id`) order before creating the triggers
  (`aip_audit_backfill()`, idempotent; it continues after the current head).
- **Verification:** `verifyChain` recomputes every hash in seq order and reports the **first** broken link: an
  altered entry, a broken link, a gap, an entry outside the chain, a head that does not match the last entry, or an
  anchor that no longer matches. Admin: Settings → Activity log → "Verify the chain now" (`POST /activity/chain/verify`,
  logged); the status card shows the last check and the last anchor.
- **Anchoring:** worker job `audit-anchor` (daily 01:50 UTC) verifies the chain against the database **and every
  earlier anchor**, then writes `{at, seq, hash, count, verified}` to `HUB_STORAGE_DIR/audit-anchors/<date>.json` and
  `anchors.jsonl` (the archive storage); a broken chain fails the run (visible in AI & automation). Super admins can
  anchor by hand (`POST /security/anchor`).
- **What it cannot stop, stated plainly:** the database owner or a superuser (on Supabase also the platform) can
  disable the triggers, rewrite rows and recompute every later hash and the head; the database alone then cannot
  tell. The anchors reveal it, **provided copies are kept off the server** (the monthly off-server copy of the Hub
  files; `docs/LAUNCH-CHECKLIST.md`). **Since the follow-up of 23 Nov 2026 the API and the worker no longer connect as
  the owner:** migrations run through `MIGRATION_DATABASE_URL` (the owner), the application as the runtime role
  `aipolicy_app`, which has only `SELECT, INSERT` on `admin_audit` (and the other append-only tables), owns nothing and
  therefore cannot drop or disable the trigger, update or delete entries, or truncate the table (`api/src/db-roles.ts`;
  `docs/OPERATIONS.md` §5.6). The owner and the platform still can; the anchors remain the check against them. A keyed HMAC (`AUDIT_CHAIN_KEY`) was considered and not used: the trigger
  computes the hash inside the database, where a key would be visible to the same people it should guard against.
- **Events recorded** (brief §14.8): sign-ins, **failed sign-ins** (wrong password, wrong code, wrong recovery code,
  locked account; unknown addresses without the typed address), sign-outs, session ends, recovery-code use and
  regeneration, two-step changes; record access in confidential areas (opening a report, a respondent's answers, an
  engagement); edits, approvals and rejections across the modules; downloads (reports, research exports, experiment
  data, subscriber list, archive files); permission changes (team, roles — with the previous role, M6.6 —, super admin, resets), configuration changes (configuration-centre settings with previous and new value, secrets set/cleared/re-encrypted without values, M6.7)
  (AI limits, prompts, schedules, settings) and automation changes (pause/resume/run jobs, database updates);
  conflict decisions (firewall holds, independence decisions). AI calls themselves are logged per call in `ai_runs`
  (provider, model, task, tokens, cost); the person who starts an AI operation on internal data is in the activity
  log. Reader downloads on the public site are counted without identifying the reader (`reader_downloads`), not in
  the staff log.
- **Retention:** no time limit (owner decision, 18 Nov 2026). Nobody can delete entries.

## 4. Secrets

| Kind | Where today | Target |
|---|---|---|
| Bootstrap (`DATABASE_URL` — the runtime role —, `MIGRATION_DATABASE_URL` — the owner, since the follow-up of 23 Nov 2026 —, `HASH_SECRET`, `REPORT_ENCRYPTION_KEYS`, `STAFF_TOTP_KEYS` since M1.3, `CONFIG_SECRETS_KEY` since M6.7) | `deploy/.env` (root-only; `setup.sh` generates `STAFF_TOTP_KEYS` and `CONFIG_SECRETS_KEY`, `update.sh` adds them to an older `.env`) | stay in env; add `READER_CONTACT_KEY`; rotation documented in `api/.env.example` |
| AI keys, SMTP URL, WhatsApp token, VAPID private key, Turnstile secret, free data-portal keys, research export token | env (authoritative); **since M6.7 optionally `cfg_secrets`** | done (M6.7, migration 091): AES-256-GCM with `CONFIG_SECRETS_KEY` (versioned, must differ from the report and two-step keys; AAD binds each ciphertext to its name); write-only in the admin, shown as "set / not set · set by · date · key version · environment override" (no last characters); Super Administrators only; every set/clear/re-encryption in `cfg_history` (no values) and `admin_audit`; writes refused without the key; rotation by "Re-encrypt with the current key" or `npm run config:rekey-secrets`; env wins over a stored value. Open: no consumer reads a stored secret yet (each switches to `resolveSecret()` separately; AI stays paused) |
| Stray script `api/tok.mts` | **gone** (checked 23 Nov 2026, M8.9: the file no longer exists and nothing references it) | — |
| Secret scanning | **done (M8.9):** `npm run check:secrets` (`api/scripts/check-secrets.mjs`) on every CI run and in the suite; 1,630 files clean on 23 Nov 2026 | — |
| Key rotation | **drill done (M8.9, 23 Nov 2026, on a copy):** STAFF_TOTP_KEYS and CONFIG_SECRETS_KEY rotate fully (add version, run the rekey command, remove the old version); **REPORT_ENCRYPTION_KEYS too since the follow-up of 23 Nov 2026**: `npm run registry:rekey-reports` (`--dry-run`, run, `--verify`) re-encrypts every column sealed with the report keys — the six report text fields, messages, coding summaries, event texts, reader e-mail addresses and phone numbers, pending sign-in links, legacy two-step secrets — idempotent, resumable, safe next to the running app; drilled on a copy (`docs/OPERATIONS.md` §6.1) | — |
| Database users | **since the follow-up of 23 Nov 2026:** owner (`MIGRATION_DATABASE_URL`) for migrations and backups only; runtime role `aipolicy_app` (`DATABASE_URL`) for the API, worker and commands — rows only, no DDL, append-only tables insert-only; created by `deploy/setup.sh`, an older server moved by `deploy/update.sh` (`docs/OPERATIONS.md` §5.6) | first run on Supabase |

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
| Audit log | no rule; append-only and hash-chained since M1.13 | **no time limit** (owner decision, 18 Nov 2026) |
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
| Staff accounts | phishing, credential stuffing | Argon2id, lockout, **mandatory TOTP + recovery codes, session list and revoke (M1.3)** | alerts on repeated lockouts; WebAuthn |
| Public data integrity | AI hallucination, poisoned sources, prompt injection | quotes verified in code, model has no tools, passages as data, injection flagged (`intel-verify.md`), review before publish | verification dimensions, change review, source trust step |
| Crawler | SSRF, DNS rebinding, resource exhaustion | public-address check per redirect, streaming caps, timeouts | DNS pinning, per-queue concurrency |
| Publication rules | accidental mass publication | preview flags refused in production; bulk unpublish admin-only with dry run | permission per publish action, audit chain |
| Secrets | leakage in repo/logs | env; write-only `cfg_secrets` (M6.7, never returned); logs without bodies; **M8.3/M8.9:** structured logs with route patterns only and redaction, secret scanning in CI, `api/tok.mts` gone, rotation drill; **follow-up:** report-key re-encryption command (all three key sets rotate fully), background and job messages as redacted JSON lines | — |
| Database privileges | a compromised server process altering the schema or the activity log | **follow-up 23 Nov 2026:** separate runtime role without DDL; append-only tables insert-only for it | owner credentials only in `deploy/.env` (root-only) and the backup container |
| Availability | single server; costly queries; floods | Caddy, Docker restart, nightly backup; **M8.3** `/v1/ready` for an external monitor, log rotation; **M8.10** indexes (a Register search no longer holds the database for ~19 s), load test 77.5 req/s; **follow-up:** Register stored sort keys (migration 180; first page 572 → 135 ms, load test 148 req/s), global request budget across all clients (200/s, burst 400, 32 in progress; admin budget apart; health/ready exempt), Caddy timeouts and size limits | off-site backups, restore test, uptime monitor account (owner), staging, per-address rate in Caddy (plugin, owner decision), minimum length for 2-letter Register searches (owner decision) |
| Supply chain | vulnerable dependencies | lockfiles; **M8.9:** `npm audit --omit=dev --audit-level=high` in CI for api, admin and site; `sharp` 0.35.5 (fixed the only advisory) | scheduled audit between pushes (Dependabot or a weekly CI run) |
| Firewall | conflict of interest | name match with aliases, hold, admin decision with reason | entity-based conflict check (same entity across Registry, Incident Map, Research, Advisory), documented approvals in audit chain |

### M8.9 review (23 November 2026)

Threat-model check against brief §17, headers review, dependency audit, secret scan and key rotation drill:
`docs/OPERATIONS.md` §5–§6. New findings: (1) availability — before migration 165 a single Register search could hold
the database for about 19 seconds (fixed); a 2-letter Register search is still costly (rate-limited per client);
(2) API data answers had no Content-Security-Policy or Permissions-Policy (added: deny-all CSP where a response sets
none); (3) report keys cannot be re-encrypted, so a rotated report key's old version must be kept — **fixed in the
follow-up of the same evening** (`registry:rekey-reports`), together with the global request budget, the separate
runtime database role and structured logs in jobs (`docs/OPERATIONS.md` §2, §5.5, §5.6, §6.1, §7.5).

## 9. Items for legal review (owner)

1. Lawful basis and DPIA for the Bias Registry (special-category data, GDPR Art. 9; FADP sensitive data) — already
   flagged as a prerequisite in `api/README.md`.
2. Incident Map: naming organisations and, in court cases, natural persons; right-of-reply text; corrections policy;
   defamation risk for "alleged/pending" and "reported" statuses.
3. Reader accounts privacy text (`docs/ACCOUNT-PRIVACY-NOTE.md`, seven open points) and app-store privacy forms.
4. Retention periods in §6 (the owner chose no time limit for the audit log, contact enquiries, inactive accounts and
   raw documents on 18 Nov 2026; deletion on request and the Registry's own rules still apply).
5. Reuse terms of OECD.AI and STIP descriptions (currently internal only) and of each new source (TED, national
   portals, court portals) — licences recorded per source.
6. Copyright: standards (metadata only), news article text (30-day cache for drafting), publisher images (licence
   rule exists).
7. Processor agreements: hosting (Hetzner), database (Supabase), e-mail provider (not chosen), Meta (WhatsApp), AI
   providers (OpenAI, Anthropic) — and transfers outside CH/EU.
8. Advisory: wording that implies certification (`site/src/content/arms/advisory.json` "Certify",
   "Certifications (in development)") vs `methodology.json` "We do not certify systems" and the brief §12.
9. Research ethics: whether Lab studies need external ethics approval before launch, and by whom.
