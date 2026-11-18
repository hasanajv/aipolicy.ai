# Testing

Milestone M1.1 of `docs/architecture/migration-plan.md` (test and CI foundation).

```bash
cd api
npm test                 # the whole suite on PGlite (embedded PostgreSQL), as before
npx tsc --noEmit --noUnusedLocals -p tsconfig.json
npm run test:pg          # the same suite on a real PostgreSQL server (opt-in)
npm run test:pg -- test/sources.test.ts    # one file
npm run check:boundaries # module-boundary lint (also run inside the suite)
```

## Two engines

`test/helpers.ts` `setup()` gives every test context a fresh, migrated database:

- **PGlite (default).** In memory, with `pg_trgm` and `unaccent` loaded from PGlite's contrib bundle.
  **Transactions are real** (`src/db-pglite.ts`): `transaction()` runs `BEGIN/COMMIT/ROLLBACK`, a failure rolls back every
  write, and work outside the open transaction waits until it ends (as with a connection pool). A transaction inside a
  transaction becomes a savepoint (node-postgres refuses nesting; code must not rely on it).
- **PostgreSQL (`npm run test:pg`).** `scripts/test-pg.mjs` creates a throw-away server with the local binaries
  (`PG_BIN`, else `pg_config --bindir`, else the newest `/usr/lib/postgresql/<n>/bin`) in a temporary folder, on a free
  port bound to 127.0.0.1, migrates a template database once and lets each test context copy it; everything is removed
  afterwards. Run as root, the server runs as the `postgres` user. With `TEST_PG_URL` set (a role that may create
  databases), that server is used instead and only the databases the run created are dropped. Nothing else is
  touched. Checked here with PostgreSQL 16.15; production uses 17 (Supabase).

## Extensions and their fallback

Migration `041_extensions.sql` creates `pg_trgm` and `unaccent` where the server offers them (both are trusted
extensions since PostgreSQL 13; Supabase offers both; PGlite loads both) and does not fail where it cannot.
`src/core/extensions.ts` reports what exists; `fuzzyMatchSql()` uses trigram similarity when `pg_trgm` exists and
folded `LIKE` (`aip_fold`) otherwise. Nothing in Phase 1 requires either extension.

## Guards that run with the suite

- **Admin route inventory** (`test/admin-routes.test.ts`): every admin route is read from the composed application and
  must match a row of `INVENTORY` (its area). A new route without a row fails. The sweep then proves the guard on the
  running app: signed out → 401 on every route; each role outside the route's area → 403 on every route (more than
  500 checks). Add new admin routes to `INVENTORY` with their area.
- **Module boundaries** (`scripts/check-boundaries.mjs`, run by `test/foundation.test.ts`): no dataset module imports
  another (the imports between legacy dataset folders that existed on 18 Nov 2026 are frozen in
  `scripts/boundaries-baseline.json`; a new one fails, a removed one must be deleted from the baseline); sealed modules
  (Bias Registry reports, Advisory) are imported only by their own routes, the admin composition and the worker;
  `src/core/*` imports no module, dataset, route or admin code; shared `src/modules/*` import no legacy dataset, route
  or admin code (they may read legacy tables in SQL).
- **Rollback** (`test/foundation.test.ts`): failed transactions leave nothing behind, on both engines.

## Two-step sign-in in tests (M1.3)

Two-step sign-in is mandatory for every staff account in development and production; `STAFF_TWO_STEP_REQUIRED` is
read **only** with `NODE_ENV=test`, where it defaults to off so that older tests can still sign in with a password
alone. The tests of the gate itself (`test/staff-security.test.ts`, the last test of `test/admin-routes.test.ts`) pass
`setup({ STAFF_TWO_STEP_REQUIRED: '1' })`. A test that runs the app with `NODE_ENV: 'production'` must enrol an
authenticator first (see the `staff` helper in `test/weekly.test.ts`).

## Job queue and automation centre (M4.1, M4.2)

`test/job-queue.test.ts` defines two job types in the test file (one writes keyed records into a table the test
creates, one always fails) and proves: one job per idempotency key, no duplicate records after a retry, a re-run or a
crash; dead letter with the last error, manual retry and discard; restart safety (expired lease reclaimed, a stale
worker cannot finish the job); lease heartbeat; per-host limits; a paused type waits. `test/automation-centre.test.ts`
puts one row in each run table and checks the view, the catalogue, the controls, the Home count and the roles.
Heartbeat tests sleep a few hundred milliseconds; under heavy load re-run the file alone.

## HTTP client, connectors and document storage (M4.3, M4.4)

The machine running the tests cannot resolve public names, and no test uses the internet. `test/setup.ts` installs a
stub resolver (`setHostResolver`: `*.private-test` → a private address, `*.nxdomain-test` → no such name, anything else
→ a public address) and every collector test injects a fake fetcher. `test/http-client.test.ts` adds a **real local
server** on 127.0.0.1 for DNS pinning: `setAddressRule()` (tests only) lets 127.0.0.1 count as public, and the stub
resolver answers for names the system resolver cannot resolve (`pinned.test`), so a successful request proves that the
connection went to the address validated before the request (one lookup, original `Host` header); a second, private
answer (rebinding) is refused before any socket is opened. It also covers robots.txt (401/403 closed; 404/5xx/no
answer open; redirect targets), per-host concurrency and gaps, retries (5xx and time-outs only), streamed size limits,
conditional requests, network-failure classification and the User-Agent setting. `test/connectors.test.ts` covers the
free-public-sources guard (paid, not-collected and manual sources refused before any request; dead letter through the
queue), connector selection, each generic connector (CSV with mapping, RSS with 304 from the stored copy, JSON API with
pagination, XLSX by sheet, search endpoint, HTML listing, PDF index with a PDF built in the test), the half-rows guard,
storage by licence (copy vs metadata and checksum only), versions by checksum, the scheduler, the admin routes, text
extraction and language detection. Raw files go to a temporary `HUB_STORAGE_DIR`.

## Register refresh and Incident Map check on the queue (M4.5, M4.6, M2.1, M2.3)

`test/register-queue.test.ts`: one job per source with its key, attempts, documents by licence (copy for CC0, metadata
only when unknown), staging cleared, the shared queue leaves owner-run jobs alone, a 503 retried once then the dead
letter, a refusal not retried, a resumed run reusing its staged download and not writing twice, and the circuit
breaker adding up the hosts of several jobs. `test/incidents-queue.test.ts`: per-feed and per-host jobs, retries, dead
letter and adoption of a retried job, resume without re-reading, the review schedule by status group (settings, review
tasks, data quality, mark reviewed, nothing public), discovery duplicates, manual submission and upload, and the link
check against **real local HTTP servers** on 127.0.0.1 through the pinned client (`setAddressRule` + a stub resolver for
`*.live.test` names): 200/404/503/403, robots.txt 403, HEAD refused then GET, a refused connection, and every host
unreachable (nothing written). The existing Register and Incident Map test files run unchanged.

## Known limits

- The suite does not run in CI yet (no CI is configured in the repository); the scripts are ready for it.
- End-to-end browser tests are not in the repository.

## Observatories (M3.0, M3.1–M3.4; 18 Nov 2026)

`test/enforcement.test.ts` proves the observatory scaffold through the Enforcement & Litigation Tracker: an
investigation is never a finding (normalisation, checklist, database constraints), the publication rule (system actor
refused, candidate refused, database refuses a published row without a person, blocking items, acknowledged warnings),
the admin workflow and public API end to end (advisor 403, reader gate on CSV/Excel, search index published-only,
`/v1/search` unchanged, unpublish), the rollback switch, candidates from Incident Map legal actions and collection
through the connector interface with a fake fetcher. The admin route inventory has a row for `/observatories`.
