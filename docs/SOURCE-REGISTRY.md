# Source registry (central list of sources)

Milestones M1.5 (read side) and M1.6 (write side) of `docs/architecture/migration-plan.md`. Brief §6; data model in
`docs/architecture/data-architecture.md` §3.

## In plain words

Before this, the platform kept its sources in four places: the News and Hub list (`news_sources`, seeded from
`news-sources.json` and `hub-sources.json`), the Algorithm Register's list (`algo_sources`), the Incident Map's
intake feeds (`im_feeds`) and a few addresses written in the code (OECD, the generated GDELT searches). There is now
**one list of every source** (`src_sources`), with the fields the brief asks for: who publishes it, country and
jurisdiction, type, official or secondary, addresses (website, feed, API, data file), languages, the datasets it feeds,
how it is read, whether it may be collected, licence, terms, robots.txt policy, rate limit, the name of any key it
needs, how often it is read, its last success and attempt, reliability, who is responsible, and notes.

Only free, public sources are collected (owner's rule of 18 November 2026). A source that needs payment is recorded
as **"Not collected: paid access"** and is never fetched; the same holds for sources refused by their terms, robots.txt,
a login, or that are not available.

The collectors have not been rewritten: each still reads its own settings table until Phase 4 moves them onto the
registry. The registry is kept in step with those tables automatically, and an edit made in the registry is written
through to them.

## 1. Tables (migration `043_source_registry.sql`)

| Table | What it holds |
|---|---|
| `src_sources` | one row per source (columns documented in the migration) |
| `src_attempts` | connectivity tests from the admin (`kind = 'test'`); collection attempts move here in Phase 4 |
| `src_changes` | history of every row: who changed what (`{field: [before, after]}`), when and why; the sync writes here as `sync` |
| `news_sources.registry_id`, `algo_sources.registry_id`, `im_feeds.registry_id` | the registry row of each connector row (nullable; the collectors do not read it) |

Invariants enforced by the database: `authority_tier` is 1–4; a source whose `access` is not `public` or
`free_registration` cannot be `enabled` (`src_sources_not_collected_off`); one registry row per connector row
(`src_sources_legacy_idx`).

## 2. Sync and backfill (`src/modules/sources/sync.ts`, `src/jobs/sources-sync.ts`)

Worker job **`sources-sync`** (hourly; no network, no AI), CLI **`npm run sources:sync`**, and the admin button
**Sync now** run the same steps:

1. The existing seeder loads the JSON seed files into `news_sources` (`intel/sources.ts syncHubSources`; rows edited in
   the admin are left alone, as before).
2. **Seeds imported once.** The first run marks every seeded row `managed_in_admin`, so later edits to the JSON files no
   longer overwrite the database, and records the import (file checksums, row count) in settings
   `sources.seeds_imported`. From then on the files only add sources that are new to them. Change a seeded source in
   the admin (Sources & datasets → All sources), not in the file.
3. Every connector row gets a registry row (ids kept; when an id exists in two connector tables the second gets a prefix,
   e.g. `im-fr-cnil`). The generated GDELT searches (`policy-search-*`, `gdelt-*-policy`, `gdelt-*-debate`, `gdelt-*-eu`;
   about 600 rows when the jobs have run) are registered as **four family rows** (`gdelt-country-news`,
   `gdelt-country-policy`, `gdelt-country-debate`, `gdelt-eu-ai-act`); each generated row points at its family.
   Sources defined in code (`code-sources.ts`): the two OECD indexes and the paid standards texts.
4. A connector row that disappeared keeps its registry row, switched off, with `legacy_missing_at` and a history line.
5. The data-access rule reaches the collectors: a source recorded as not collectable is switched off in its connector
   table (also when someone switches it on again in an older screen).
6. **Reconciliation**: every connector row must have a registry row (directly or through its family) and the counts
   must match; otherwise the run fails and the whole sync is rolled back. The counts are in the job's `job_runs.stats`.

Running it again changes nothing (tested).

## 3. Who owns which field

| Field group | Owner | Effect of an edit in the registry |
|---|---|---|
| name, website, feed address, country, jurisdiction, institution, languages, frequency, priority (News & Hub sources) | `news_sources` | written through in the same transaction; the row becomes `managed_in_admin` |
| name, feed address, country, institution (publisher), language (Incident Map feeds) | `im_feeds` | written through |
| everything of a Register source except on/off | `algo_sources` (loaded from the Register snapshot; public on the Register pages) | read-only here |
| definition of a code-defined source | the code | read-only here |
| on/off | the connector table (`active`, `enabled`, `refresh_enabled`) | written through; refused for sources nothing can collect |
| category, official, authority tier, access and its note, licence (not Register), terms, robots policy, rate limit, key name, trusted, owner, notes | the registry | stored here; never overwritten by the sync (`managed_in_registry`) |

Rows created in the registry for which no collector exists (a Register source, a source of a planned observatory, a
manual or paid source) are `origin = 'registry'`: everything is editable, and they stay switched off until a connector
exists (Phase 4).

## 4. One authority scale

The platform scale is `authority_tier` 1–4, the verification engine's existing host-based tier:

| Tier | Meaning |
|---|---|
| 1 | Official primary source (government, regulator, parliament, court, gazette, official register) |
| 2 | Intergovernmental organisation or standards body |
| 3 | Reputable secondary source (news agency, established media, research, civil society) |
| 4 | Other (specialist or discovery source, company, search index, non-official compilation) |

The four existing scales are **kept unchanged** and copied verbatim into `native_labels`; the tier is derived from them
by fixed rules (`src/modules/sources/vocab.ts`), recorded in `authority_basis`:

| Existing scale | Its values (meaning unchanged) | Rule for the tier |
|---|---|---|
| `news_sources.tier` | 1 primary/official or wire · 2 established newsroom · 3 specialist or discovery | not used for the tier (it ranks news). The category decides: official → 1, wire and established media → 3, specialist, company, search → 4 |
| `news_sources.grade` (Hub) | A official primary · B intergovernmental/standards · C/D secondary · E other | A → 1, B → 2, C and D → 3, E → 4 (decides when set; a search index stays 4) |
| `algo_sources.kind` (Register) | official_register, official_survey, oversight_compendium, research_compilation, academic_repository, non_official_open_database, commercial_ai_category | official register and survey → 1; oversight compendium → 2 until a person confirms; research, academic and non-official open database → 3; commercial → 4 |
| `im_cases.evidence_grade` (Incident Map) | A, B, C | **not mapped**: it grades the evidence base of a case, not a source; it stays the public grade |

A person may override the tier in the registry (`authority_basis = 'manual'`); that never changes a native label.

## 5. Access values

`public` · `free_registration` (a free account or key the owner creates; the key's **name** goes in `auth_secret_name`) ·
`not_collected_paid` (**"Not collected: paid access"**) · `not_collected_terms` · `not_collected_robots` ·
`not_collected_login` · `not_collected_technical` · `not_collected_scope`. For Register sources that were listed but not
ingested, the stated reason is kept verbatim in `access_note` and classed by ordered rules (`accessOfNotIngested`); a
person can correct the class.

## 6. API

Public (`src/routes/sources.ts`): `GET /v1/sources?q=&dataset=&country=&category=&access=&page=` and
`GET /v1/sources/:id`. Non-sensitive fields only (no notes, owner, terms or robots notes, rate limits, key names,
connector settings, connector ids or error texts); discovered sources not yet trusted, internal sources and sources of
planned observatories are not listed. `access=not_collected` lists everything registered but not collected.

Admin (`src/admin/sources.ts`, area `sources`: admin, analyst, editor; advisors have no access): list with search and
filters (dataset, country, type, access, tier, origin, on/off, health), `GET /sources/meta`, `GET /sources/:id`
(fields, which are editable, history, tests, the collector's own log, family members), `POST /sources`,
`PUT /sources/:id`, `POST /sources/:id/enable`, `POST /sources/:id/test`, `POST /sources/sync`. Editing is limited
server-side to the roles of the datasets a source feeds (News, Law & Standards, Register → editors; Incident Map →
analysts; planned observatories → admins). Every write is in the activity log and in `src_changes`.

**Test connectivity** makes one polite request through the existing SSRF-safe helper (`news/web.ts`: robots.txt first,
public addresses only with every redirect checked, size cap, timeout, the project's User-Agent). Only status, content
type, size and time are stored. Sources recorded as paid, login, robots or terms are not tested at all.

## 7. Backfill on a copy of the preview database (18 Nov 2026)

On `scratchpad/p1-pg` (a copy of `scratchpad/pglive`, migrations 040–043 applied):

| Origin | Rows |
|---|---:|
| `news_sources` (157 from `news-sources.json` + 36 from `hub-sources.json`; the table was empty before the seeder ran) | 193 |
| `algo_sources` | 77 |
| `im_feeds` | 19 |
| code (2 OECD, 4 GDELT families, 3 paid standards texts) | 9 |
| **total** | **298** |

Reconciliation: 193/193, 77/77, 19/19 linked; a second run: 0 created, 0 updated, 298 unchanged. Three id collisions
between connector tables were kept apart (`im-fr-cnil`, `im-nl-ap`, `im-se-imy`). Access: public 254, not collected 44
(scope 22, technical 14, **paid 3**, terms 2, login 2, robots 1). The generated GDELT families had 0 members in that
copy because the news and discovery jobs have never run there.

## 8. Not done yet

- Collectors still read their own tables (Phase 4, M4.3–M4.6); `src_attempts` holds tests only.
- `docs/NEWS-SOURCES.md` and `docs/POLICY-SOURCES.md` are still hand-maintained; generating them from the registry is a
  follow-up.
- Discovered-source suggestions (`intel_source_suggestions`, news discovery) are unified in M4.10.
- `publisher_entity` has its foreign key to `ent_entities` since migration 046 (M1.7, `docs/ENTITIES-AND-EVIDENCE.md`); the values are not filled yet (a person or a later matching step links each publisher).
