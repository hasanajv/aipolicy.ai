# Where to turn (database 9, group "The consequences")

Monday prompt of 7 Dec 2026, Phase 2 A. Built on the shared observatory scaffold, the same way as the Enforcement
tracker (`docs/ENFORCEMENT.md`, `docs/OBSERVATORY-SCAFFOLD.md`).

**Name (approved):** Where to turn
**Description (approved):** *Who oversees AI where you live, and how to challenge a decision made about you by an automated system.*

## 1. One record = one route

One route is **one country (or sub-national unit), one kind of decision, one authority**. Public id `WT-…`; dataset id
`where-to-turn`; tables `obs_records` (state, publication, provenance) + `wtt_routes` (the route's own fields), migration
`api/migrations/377_where_to_turn.sql` (reversible: `api/migrations/down/377_where_to_turn.down.sql`).

## 2. Field list (as in the prompt; snake_case keys of the research file and of `wtt_routes`)

Every field carries a **supporting quote** from its source: the research file's `quotes.<key>` becomes one claim per
field (`ev_claims`, `claim:<key>`), tied to the source that holds the words. A field the sources do not address reads
**"not stated"** (rule 7: never guessed; it never means "no").

| Prompt item | Key | Notes |
|---|---|---|
| country | `country` | ISO 3166-1 alpha-2; `EU` for the EU level (EDPS) |
| sub-national unit where relevant | `subnational_unit` | e.g. `US-CA`, as the source names it |
| who to contact: authority name | `authority_name`, `authority_name_original` | reuse the institutions data (`data/institutions.json`, Hub institutions) for the name; the original-language name where it differs |
| official website | `authority_website` | |
| authority type | `authority_type` | `data_protection`, `consumer`, `equality`, `sector_regulator`, `ombudsman`, `court` (the research file's "data protection" with a space is read too) |
| what it covers | `what_it_covers` (source's words) → `decision_areas` | `decision_areas` is coded from `what_it_covers` by a fixed keyword rule: `employment`, `credit`, `public_benefits`, `education`, `policing`, `health`, `any` |
| legal basis: the right relied on | `legal_basis.right` → `legal_basis_right` | |
| the law and article | `legal_basis.law`, `legal_basis.article` → `legal_basis_law`, `legal_basis_article` | |
| quoted | `legal_basis.quote` → `legal_basis_quote` | the law's own words |
| how: channel | `channel` | online form, e-mail, post — as stated |
| link to the official complaint page | `complaint_page_url` | |
| language(s) accepted | `languages_accepted` | |
| cost | `cost` | |
| deadline to complain | `deadline_to_complain` | |
| whether a lawyer is needed | `lawyer_needed` | |
| what can come of it | `possible_outcomes` | as stated by the authority |
| checks: source URL(s) | `sources[]` `{ url, title, retrieved, quote, licence_or_terms }` | public primary sources only (authority pages, legal texts, official guidance, official registers) |
| date retrieved | `date_retrieved` | `YYYY-MM-DD` |
| a supporting quote for each field | `quotes { <key>: quote }` | one claim per field |

Internal only (never public): `check_status` (`passed` / `uncertain` / `failed`, the independent check), `check_notes`,
`held_reason`, `research_notes` (the file's `notes`), `research_id` (the file's `id`). A translated quote is marked
(`translation.marked`, e.g. "translation: aipolicy").

## 3. Rules enforced by the database

- `wtt_route_complete` (trigger): a published route names its authority and its kind, a way to complain (complaint page
  or channel) and the law with its quoted words.
- `wtt_owner_decision_needs_passed_check` (trigger): under decision P a route is published only when the independent
  check passed. Uncertain or failed routes are held for the owner.
- Records are never deleted: a rejected route is unpublished (or rejected) with its reason, and keeps its versions.

## 4. History from the first record

Every write goes through the scaffold, so each change is a record version (`rec_versions`, subject type `wtt_routes`).
Dated snapshots (`ds_snapshots`) are taken from the first published route: the importer takes one after every run that
published something, and the monthly snapshot job includes `where-to-turn` although the dataset is not listed yet
(`SNAPSHOT_BEFORE_LISTING`, `api/src/modules/api/snapshots.ts`). Snapshots are served publicly only once the dataset is public.

## 5. Importer (not run yet)

`npm run where-to-turn:import -- [file.jsonl …] [--dry-run]` (`api/src/jobs/where-to-turn-import.ts`). Reads
`api/data/research-2026-12/where-to-turn/*.jsonl` (not `*-check.jsonl`), with the batch gate from `batch-N-check.md` or
`.json` and per-route verdicts from `batch-N-check.jsonl`. A route is **published under decision P** (approval basis
`owner_decision`, verification "bulk-published, not individually reviewed" = the *not yet reviewed* label) only when its
check passed, the batch gate is recorded as passed, it has no `held_reason`, it names no private individual
(`names_private_individual`) and every blocking checklist item is closed. Otherwise it is **held** (`pub_holds`, rule 6)
for the owner. Idempotent (key `research:where-to-turn:<id>`); an existing route is never overwritten.

State on 7 Dec 2026: `batch-1.jsonl` (31 routes: EU-27 + EDPS + others) carries no per-route check results and no gate
file yet, so an import today would hold every route.

## 6. Public API (read-only, published routes only)

The scaffold's generic routes at `/v1/where-to-turn`: `/records`, `/records/:id`, `/stats`, `/meta`, `/methodology`,
downloads. While the dataset is not public (`ds_datasets.public = false`) it is left out of `/v1/datasets` and the data
dictionary (`UNLISTED_BY_DESIGN`), and its snapshots answer 404.

## 7. Admin

- Workspace "Where to turn" in Databases › The consequences (Target Registry entry; Overview, Approvals, Records, Sources…).
- `#/where-to-turn` **Review queue** (`GET /admin/api/where-to-turn/review`): routes published under decision P and not
  yet reviewed, held routes and waiting routes, **sorted by risk** (high: held or check not passed; medium: fields without
  a quote, or four or more "not stated"; low otherwise). Per route: **Accept** (a person reviewed it: approval basis
  becomes `person`), **Reject** (unpublish with a reason; a public route gets a dated Corrections entry), **Fix** (edit
  fields, then it counts as reviewed); for held routes **Approve** / **Decline**. **Excel for review**
  (`GET /review.xlsx`, audited). Rights: `observatories:edit`.
- Demo mode: sample routes marked "(sample)" (`admin/src/demo-where-to-turn.js`).

## 8. Go-live

Threshold (since 8 Dec 2026, owner decisions 8 and 14): **at least 50 published, checked routes from at least 10
independent sources (distinct official hosts) in at least 5 jurisdictions**, the owner's bar for every database. The
earlier target, 20 jurisdictions with at least 2 published, checked routes each (a jurisdiction is the sub-national unit,
else the country), is kept as the coverage target and reported by the job as `coverage_target`; it no longer hides the
pages. Met on 8 Dec 2026 on the preview database: 51 routes, 49 sources, 33 countries. `npm run where-to-turn:live [-- --dry-run]` (`api/src/jobs/where-to-turn-live.ts`) checks it, sets
`ds_datasets.public` and writes `site/src/content/where-to-turn-live.json`; the site feature `whereToTurn`
(`onWhenData`) switches on by itself when that list has entries. Rebuild website and app afterwards, and tell the owner.

## 9. Public pages (hidden until go-live)

`/where-to-turn/` (database page), `/where-to-turn/record/?id=WT-…`, `/where-to-turn/methodology/`; wording in
`site/src/content/where-to-turn.json` (name and description approved; the rest in `docs/WORDING-PACK-MONDAY.md`). On the
Databases page and the Hub entrance it is the third database of "The consequences", hidden while the feature is off.

## 10. Rollback

Run `api/migrations/down/377_where_to_turn.down.sql`: drops the trigger, unpublishes published routes, archives the rest,
retires the dataset (every public route answers 404). The table and its rows stay (nothing is deleted).
