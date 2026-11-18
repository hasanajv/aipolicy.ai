# Dataset metadata registry

Milestone M1.4 of `docs/architecture/migration-plan.md` (brief §16: "each dataset: data dictionary, methodology,
sources, update frequency, version, citation, limitations, licence").

## In plain words

One table, `ds_datasets` (migration `042_datasets.sql`), describes every dataset and observatory: what it is, its
coverage, how often it is updated, where its version comes from, its licence, how to cite it, its limitations and a link
to its methodology. The public endpoint `GET /v1/datasets` publishes this for the four existing datasets, with record
counts **read live** from each dataset's own tables, so they can never go stale. The seven planned observatories are
registered with status *planned*: they are not listed publicly and have no counts (the database refuses to make a
planned dataset public).

No new public wording was written: every text comes verbatim from an existing public text (methodology endpoints,
site content files), and `test/datasets.test.ts` checks that they still match. Where no public text exists yet, the
field is empty: the **licence** of all four datasets and the **citation** of the Incident Map and the Register wait for
the owner (migration-plan M8.5).

## Rows

| id | No. | Status | Public | Counts read live from (public filter) |
|---|---|---|---|---|
| `incident-map` | 1 | in development | yes | `im_cases.state = 'published'` (cases, countries, sources) |
| `bias-registry` | 2 | in development | yes, **aggregates only** | reports that qualify for the public statistics (consent to publication, not declined or merged, not coded "not credible"); `null` with `records_withheld` until `REGISTRY_PUBLIC_MIN` is reached. No report field other than status, consent and the coding verdict is read |
| `law-and-standards` | 3 | in development | yes | `intel_records` published, not deleted, not merged; published institutions; version from the latest public monthly workbook (`intel_archives`) |
| `algorithm-register` | 4 | in development | yes | `algo_systems` not hidden, not withdrawn; `algo_sources`; version = latest `algo_snapshots.id` |
| `news`, `weekly` | — | in development | no (publications; admin only) | published articles; distributed editions |
| `impact-assessments`, `procurement`, `evaluations`, `enforcement`, `accountability`, `governance-implementation`, `standards-implementation` | 5–11 | planned | never | none |

`ds_snapshots` (reproducible public snapshots) exists and is empty until M8.5.

## API

- `GET /v1/datasets` → `{ items, total }`; `GET /v1/datasets/:id` → one dataset; 404 for planned or internal ones.
  Fields: `id, number, name, short_name, kind, status, aggregate_only, description, coverage,
  update {frequency, policy, next_update}, version, data_as_of, records, record_unit, counted_at, licence, citation,
  limitations, methodology_url, page_url, api_url` (+ `records_withheld` for the Bias Registry below the threshold).
  `next_update` is the Intelligence Hub's monthly run (settings `intel.monthly`) for the three monthly databases.
- Admin: `GET /admin/api/datasets` (area `datasets`: admin, analyst, editor) lists all 13 rows; page
  *Sources & datasets → Datasets* (read-only).

Code: `src/modules/publishing/datasets.ts`, `src/routes/datasets.ts`, `src/admin/datasets.ts`.
