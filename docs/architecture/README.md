# docs/architecture

The architecture record of the aipolicy programme that started with the owner's brief of 18 November 2026. Each
document begins with a plain-language summary for the owner, followed by the technical detail.

**Read these as a dated record.** `current-state.md`, `target-architecture.md`, `migration-plan.md` and
`implementation-status.md` were written between 18 and 25 November 2026 and describe the platform at that time. Since
then (26 November 2026, `DECISIONS.md`, "Clean-up before publication") the iOS/Android shell `app/`, the AI Procurement
& Vendor Database, the `/v1/hub/*` shims, the first report intake `POST /v1/reports` and the working papers (the owner's
brief `BRIEF-2026-11-18.md`, the wording lists, dated reports, the design mock-ups `pages/`) were removed from the
repository. Where these documents name them, they describe history. The owner's brief and the reports named
`reports/…` are kept in the owner's archive, outside this repository. The decision log `DECISIONS.md` is current.

- **[current-state.md](current-state.md)** — what exists today, module by module: website and app, API, all 120
  database tables with row counts from the preview database, sign-in and roles, every route group, the twenty worker
  jobs, collectors and source lists, AI integration, admin panel, tests, deployment, environment variables and
  external services. Each feature is classified (working, partial, prototype, demonstration data) with file paths as
  evidence, followed by the duplication and debt found and the fifteen key findings.

- **[target-architecture.md](target-architecture.md)** — the destination: the five layers of the brief on one
  modular monolith in the existing stack (Hono, PostgreSQL, the existing worker, Astro/Preact site and app, Preact
  admin), the domain modules and where today's code goes, what stays and what changes, and the search decision
  (PostgreSQL full-text + `aip_fold` + `pg_trgm`, no separate search engine).

- **[data-architecture.md](data-architecture.md)** — the shared evidence model: canonical entities with stable ids,
  aliases and identifiers; the central source registry; documents, passages and checksums; claims with quotation and
  location; verification as separate dimensions, with an exact mapping of every existing vocabulary (Hub outcomes,
  Register provenance and kinds, Incident Map statuses and grades, Registry coding) that keeps their meaning;
  publication states; versions; review records; relationships; tables for the eleven datasets; and the
  backward-compatible migration of the populated tables.

- **[automation-architecture.md](automation-architecture.md)** — one ingestion engine (source registry → connectors →
  raw storage → extraction → candidates → normalise → dedup → classify → validate → review → publish → monitor), the
  job system built on the existing queue and locks, free public sources per dataset, the automation classes A/B/C, the
  AI layer with per-task models and daily and monthly limits, change detection, and how the four existing collectors
  are folded in without breaking them.

- **[security-and-governance.md](security-and-governance.md)** — the seven roles against today's four, server-side
  permissions, mandatory two-step sign-in and session control, a hash-chained audit log, encrypted settings for
  secrets, data separation, retention, privacy controls present and missing, a threat-model summary and the list of
  questions for legal review (no compliance claims).

- **[migration-plan.md](migration-plan.md)** — Phases 1 to 8 as about one hundred milestones of one to three days,
  each with scope, migrations, code, tests, reconciliation, rollback, approvals and dependencies, in an order that
  delivers value early and keeps the site working. Milestones that change visible wording or navigation are marked
  [COPY]; free accounts the owner creates are marked [FREE ACCOUNT].

- **[implementation-status.md](implementation-status.md)** — the living status page in the brief's six categories
  (working; incomplete; demonstration; new; external dependencies, with free registrations listed apart from paid
  services; approvals). Every milestone updates it.
