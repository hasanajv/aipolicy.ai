# Design: changes over time (S2) and duties on the state (S3)

1 December 2026. Design only: no code and no migration was written. Basis: `docs/STRATEGY-9.5-2026-12-01.md` (Moves 2 and 3),
the owner decisions of 1 Dec 2026 in `docs/architecture/DECISIONS.md` ("Strategy 9.5 adopted", "Matrix: per-law first
release", "Bias Registry statistics count reviewed reports only"), `docs/ROADMAP-RESEARCH-GRADE.md`, the matrix method,
`MIGRATIONS.md`, `RECORD-CONTRACT-STATUS.md`, and the code as it stands at migration 366.

Contents: 0 what exists and what is missing · 1 decisions the owner or lead must take · 2 S2 design · 3 S3 design ·
4 Bias Registry change · 5 work packages · 6 risks · 7 public wording (DRAFT) · 8 what was verified and what was not.

---

## 0. What exists today, and the gaps this design closes

| Fact in the code | Consequence |
|---|---|
| `lpm_cells` has `UNIQUE (law_id, provision_key)` (migration 341). `updateCell` in `api/src/modules/datasets/law-provisions/store.ts` overwrites the row and raises `version`. | An answer has one public state. The old value survives only as a JSON snapshot in `lpm_cell_history`, which is internal and has no approval of its own. |
| `lpm_laws.record_id` is `UNIQUE`; the text read is one free-text column, `lpm_laws.text_version`. | A law has exactly one text. An earlier or later text cannot be stored beside it. |
| A cell does not say why it changed. `lpm_cell_history.action` is `edited` for every change. | "The law changed" and "we corrected our reading" cannot be told apart, in the database or in public. |
| Migration 342 flags cells `recheck` when the Law & Standards record changes or a relationship `amends / replaces / supersedes / updates` is added. The monthly step `provision-matrix-recheck` (`api/src/jobs/monthly-update.ts`, line 464) only counts flagged cells. | A changed text is noticed only if someone changed the record. Nothing watches the text itself, nothing queues a re-code, and a known future amendment (see 2.6) is not a trigger. |
| Record contract rule 3 reports "lpm_cells has no retrieved_at and no text hash"; rule 4 reports no delete guard and `ON DELETE CASCADE lpm_cells → lpm_cell_history`. | New tables in this design are born compliant; the old ones are not altered beyond added columns. |
| The public API (`api/src/routes/law-provisions.ts`) serves one answer per law and question; the CSV has no history. | Exports with history are new routes. |
| `LEGAL_STATUSES` (`api/src/intel/taxonomy.ts`) has `withdrawn`, `repealed`, `superseded`, but no `vetoed`, `rejected` or `lapsed`. | "Never law" cannot be read from the Law & Standards status. It is stored on the text version with its own source (2.2). |
| `osc_commitments` (migration 311) already holds delivery statuses `done / done_after_due / partial / no_public_evidence / not_yet_due / not_assessed` with an evidence rule. | S3 uses the same yardstick and the same words, as the strategy asks. |
| `gov_observations` has `value_status = 'no_evidence_found'` with `search_note` and `searched_on`; `intel_milestones` has `kind = 'implementation_deadline'`. | Overlap risk with S3. The dividing rule is set in 3.1. |

---

## 1. Decisions needed before building (each has a recommended answer)

| # | Question | Recommendation | Who |
|---|---|---|---|
| D1 | Is a back-coded earlier text a "first release", so that its answers may be approved on the AI-checked basis? | Yes, per text version, once, under the same six conditions as a law's first release. Without it, 40–60 texts × 31 answers (1,240–1,860 answers) wait for a person and S2 cannot be completed. This extends the lead decision "per-law first release" (migration 363) to "per text version". Monthly changes stay a person's. | Owner to confirm; it widens a delegation. |
| D2 | Do drafts of intermediate stages count (EU: Council general approach, Parliament position)? | No in the first pass. Only texts that open or close a legal stage: the proposal as introduced, the text as adopted, each amended or consolidated text. Intermediate drafts double the load and are not "the law's text". | Lead |
| D3 | Are the duties on the state six new questions inside the 31-question matrix? | No. A separate codebook and record type. A law has zero to twenty duties, so they are not cells; and the matrix stays "31 questions" for the accuracy study and the Panel. The strategy's "about six questions" become eight duty types (3.2). | Lead |
| D4 | Is "Duties on the state" a new database in the catalogue? | No. It is a part of the AI Law Provision Matrix (its own page, API prefix and target), like "Thresholds in law". No new arm, no new catalogue entry. | Lead |
| D5 | Do approver names become public per version? | No change: basis and date are public (`person_review` / `first_release_ai_checked`), names stay internal. Named readers arrive with S1, on the cells they read. | Owner |
| D6 | Bias Registry: does a report a reviewer saved with the code "Unverified" count? | Yes. The rule is "a reviewer has coded it, and not as Not credible". "Unverified" as a database default (no reviewer) does not count; "Unverified" saved by a reviewer does. | Owner to confirm |
| D7 | Add `vetoed`, `rejected`, `lapsed` to the Law & Standards status list? | Recommended, as a separate small change by the Law & Standards owner. This design does not depend on it. | Lead |

---

## 2. S2 — Changes over time as a standing mechanism

### 2.1 The model in five sentences

1. A law in the matrix (`lpm_laws`) has one or more **text versions** (`lpm_text_versions`): the proposal, the adopted text, each amended or consolidated text. Exactly one is the current one.
2. Every published state of an answer is a row in an append-only ledger, **`lpm_cell_versions`**, tied to one text version. A published row's content never changes.
3. Each ledger row says why it exists: `first_coding`, `text_change`, `correction` or `codebook_change`. The database refuses a `correction` that changes the text version and a `text_change` that does not.
4. `lpm_cells` stays what it is today, the current answer of the current text, so every existing reader, guard and gate keeps working. It gains a pointer to its ledger row; a commit-time check keeps the two identical.
5. Different instruments that follow one another (Colorado SB 24-205 → SB 26-189; California SB 1047 → SB 53) are separate laws joined by a sourced **link** (`lpm_law_links`), never text versions of one law.

Two time axes are kept apart: the **date of the text** (when that text became the law's text) and the **date of our answer** (when aipolicy published it). "As of" queries can use either.

### 2.2 Tables (all additive)

Migration numbers are assigned at merge (max+1, `MIGRATIONS.md` rule 2). Drafts live in `api/migrations/_draft/`. Expected: 367 schema, 368 data.

**`lpm_text_versions`** — one text of one law.

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | `<law_id>@<slug>`, e.g. `eu-ai-act@2021-proposal`, `eu-ai-act@2024-oj`, `eu-ai-act@2026-07-27-consolidated`. Stable. |
| `law_id` | text NOT NULL → `lpm_laws(id)` ON DELETE RESTRICT | |
| `seq` | integer NOT NULL | Order inside the law, by `text_date`. `UNIQUE (law_id, seq)`. |
| `stage` | text CHECK IN (`draft`,`adopted`,`amended`) | `draft`: a bill or proposal as introduced (or a named later print). `adopted`: as enacted or published. `amended`: the text after a named amending act. |
| `text_form` | text CHECK IN (`official_journal`,`session_law_or_chaptered`,`code_as_published`,`official_consolidation`,`bill_print`,`gazette`) | An official consolidation is a documentation tool; the label is shown. |
| `standing` | text CHECK IN (`never_law`,`draft_of_adopted_law`,`pending_draft`,`law`,`enacted_never_applied`) | See the table below. |
| `standing_reason` | text CHECK IN (`vetoed`,`rejected`,`lapsed`,`withdrawn`,`repealed_before_application`) NULL | Required for `never_law` and `enacted_never_applied`. |
| `standing_quote`, `standing_url`, `standing_retrieved_at` | text, text, timestamptz | The official words that show the standing (veto message, journal entry, repealing section). Required with `standing_reason`. |
| `official_ref` | text | CELEX, chapter number, act number, bill print number. |
| `amending_act` | text NULL | Name of the act that produced an `amended` text. |
| `instrument_record_id` | uuid NULL → `intel_records(id)` RESTRICT | The amending act's own Law & Standards record, when one exists. Never a copy of its fields. |
| `text_date`, `text_date_precision` (generated), `text_date_basis aip_date_basis` | date … | Date of this text (proposal date, adoption date, consolidation date). |
| `effective_from`, `effective_to` + precision + basis | date NULL | When this text became, and stopped being, the law's applicable text. NULL for texts that never applied. Needed by the Panel (2.11). `effective_quote`, `effective_articles`. |
| `next_change_on`, `next_change_note`, `next_change_url` | date NULL, text, text | A change already enacted that takes effect later (2.6, signal `scheduled_change`). |
| `language`, `language_note`, `source_url` (https), `source_note` | | As in `lpm_laws`. |
| `text_style` | text | The article-cutting style of `quote-check.ts`. |
| `retrieved_at` | timestamptz NOT NULL | Closes contract rule 3 for new rows. |
| `amendment_check_on`, `amendment_check_result` (`complete`,`not_completed`), `amendment_check_note` | | Today this is prose inside `source_note` ("Amendment check, 1 December 2026: not completed"). Structured so the cycle can list open checks. |
| `codebook_version`, `coded_on`, `coder` | | |
| `is_current` | boolean NOT NULL DEFAULT false | Partial unique index: one current text per law. |
| `state` | text CHECK IN (`planned`,`text_saved`,`coded`,`published`,`withheld`) | `published` when at least one of its answers is published. |
| `first_release_open`, `first_release_closed_at`, `first_release_closed_by` | as in migration 363 | Per text version (decision D1). Closes once, never reopens (same trigger pattern as `lpm_laws_first_release_once`). |
| `run_id`, `collector_job_id`, `created_by_kind`, `created_at`, `updated_at` | | Run stamp as in migration 358. |

Standing values and what the public sees (wording DRAFT, section 7):

| `standing` | Meaning | Counted in matrix figures |
|---|---|---|
| `law` | The adopted or amended text of a law. Whether it is in force is read from the Law & Standards record, not stored here. | Only the current text version. |
| `draft_of_adopted_law` | An earlier draft of a text that was later adopted (EU 2021 proposal). | Never |
| `pending_draft` | A bill still before the legislature. Not coded in the first pass. | Never |
| `enacted_never_applied` | Enacted, then repealed before its provisions applied. | Never |
| `never_law` | Vetoed, rejected, lapsed or withdrawn. | Never |

**`lpm_text_files`** — the saved copies of a text version.

`id bigserial`, `text_version_id` → RESTRICT, `file_name`, `sha256`, `bytes`, `storage` (`repo` = `api/data/law-provisions/texts/`, `evidence` = `api/storage/evidence/<sha256>.txt`), `source_url`, `retrieved_at`, `position`. A monthly re-code cannot commit a file to the repository, so new texts are stored through the existing evidence storage (`api/src/core/storage.ts`); the quote check reads through one resolver (2.4).

**`lpm_cell_versions`** — the ledger.

| Column | Type | Notes |
|---|---|---|
| `id` | bigserial PK | Public id `lpm:<law>/<provision>@<text-slug>#<version_no>`; also the `pid` used in `aip_verdicts`. |
| `law_id`, `provision_key`, `codebook_version` | | FK to `lpm_provisions` as in `lpm_cells`. |
| `text_version_id` | text NOT NULL → RESTRICT | |
| `cell_id` | bigint NULL → `lpm_cells(id)` RESTRICT | Set for answers of the current text; NULL for back-coded earlier texts. |
| `version_no` | integer NOT NULL | Per `(law_id, provision_key, text_version_id)`, increasing. UNIQUE with those three. |
| `change_kind` | text CHECK IN (`first_coding`,`text_change`,`correction`,`codebook_change`) | |
| `prev_version_id` | bigint NULL → self | The version this one follows. Required for all kinds except `first_coding`. |
| `carried_forward` | boolean NOT NULL DEFAULT false | `text_change` only: value, structured values, articles and quotation are identical to the previous text's answer, and the quotation was found again by program inside the cited article of the new text. |
| `value`, `structured`, `articles`, `quote`, `quote_language`, `quote_translation`, `source_url`, `note`, `coded_on`, `coder`, `second_pass` | | Same columns and the same five CHECK constraints as `lpm_cells` (evidence required, quote has article, note required, quote ≤ 600, translation marked). |
| `content_hash` | text GENERATED | md5 over value, structured, articles, quote, translation, note, source_url. Used for the mirror check and for "did anything change". |
| `text_file_sha256`, `quote_check` (`pass`,`fail`,`not_checked`), `retrieved_at` | | Evidence stamp for contract rule 3. |
| `change_reason` | text | Required for `correction` and `codebook_change` (CHECK). Public for corrections. |
| `correction_entry_id` | bigint NULL → `corr_entries(id)` | A published `correction` must have a public corrections-log entry (CLAUDE.md rule 7). |
| `state` | text CHECK IN (`candidate`,`published`,`rejected`,`withdrawn`) | |
| `approval_basis`, `approval_ref`, `approved_by_staff`, `approved_by_name`, `approved_at`, `review_note` | | Same vocabulary and CHECK as `lpm_cells` (migration 359). Kept per version: this is the owner's "approval basis and approver per version". |
| `published_at`, `superseded_at`, `superseded_by` | | The only columns that may change after publication. |
| `reconstructed`, `reconstructed_from` | boolean, bigint NULL | Backfilled rows built from `lpm_cell_history` (2.3). |
| `run_id`, `collector_job_id`, `created_by_kind`, `created_at` | | |

Rules kept by the database (triggers in the schema migration):

- `lpm_cell_versions_immutable`: once `state = 'published'`, only `superseded_at`, `superseded_by` and `state → 'withdrawn'` (with `review_note`) may change. No DELETE on any of the new tables (closes contract rule 4 for them).
- `lpm_cell_versions_kind_fits`: `correction` and `codebook_change` → same `text_version_id` as `prev_version_id`; `text_change` → a different `text_version_id` of the same law with a higher `seq`; `codebook_change` → a different `codebook_version`; `correction` → the same one.
- `lpm_cell_versions_first_release_guard`: the logic of `lpm_cells_law_first_release_guard` (migration 363), reading `lpm_text_versions.first_release_open`; the AI-check account approves `first_coding` only.
- `lpm_cell_versions_run_gate`: calls `aip_gate_verdict('law-text-versions', run_id, …)` like the other publish triggers (migration 358).
- `lpm_cells_mirror` (deferred constraint trigger on `lpm_cells`): a published cell's `current_version_id` points to a published ledger row with the same `content_hash`. A writer that forgets the ledger fails at commit.
- `lpm_never_law_not_current`: a text version with `standing` other than `law` cannot be `is_current` for a law whose `matrix_role = 'current'`.

**`lpm_law_links`** — sourced links between different instruments.

`id`, `from_law_id`, `to_law_id` (→ `lpm_laws`, RESTRICT), `relation` CHECK IN (`repealed_and_reenacted_by`,`replaced_by`,`followed_by_same_subject`), `basis` CHECK IN (`stated_in_the_later_text`,`stated_in_official_record`,`aipolicy_grouping`), `quote`, `source_url`, `retrieved_at`, `state`, approval columns. A link with `basis = 'aipolicy_grouping'` (California SB 1047 → SB 53 unless an official document states the connection) is labelled as aipolicy's grouping in public. Where both laws have Law & Standards records, the link is derived from `intel_relationships` when one exists and is not typed twice.

**`lpm_text_signals`** and **`lpm_recode_tasks`** — detection and queue (2.6).

`lpm_text_signals`: `id`, `law_id`, `text_version_id`, `kind` CHECK IN (`document_changed`,`file_hash_changed`,`record_changed`,`relationship_added`,`scheduled_change`,`amendment_check_due`,`manual`), `detail`, `evidence` jsonb (ids of `chg_changes`, old and new sha256, the record fields), `detected_at`, `run_id`, `task_id`. Append-only.

`lpm_recode_tasks`: `id`, `law_id`, `from_text_version_id`, `to_text_version_id` NULL, `status` CHECK IN (`open`,`no_text_change`,`text_confirmed`,`awaiting_coding`,`coded`,`in_review`,`done`), `decided_by_staff`, `decided_at`, `decision_note` (required for `no_text_change`), `scope` (`all` | `dates_only` | a list of provision keys), `run_id`, timestamps. One open task per law (partial unique index).

**Columns added to existing tables** (all `ADD COLUMN IF NOT EXISTS`, nullable or defaulted):

- `lpm_cells`: `text_version_id`, `current_version_id`, `retrieved_at`, `text_file_sha256`.
- `lpm_laws`: `matrix_role text NOT NULL DEFAULT 'current' CHECK IN ('current','history_only')`. A law coded only for history (SB 24-205, SB 1047) is `history_only`: `publicLaws` and every count filter on `matrix_role = 'current'`, as they already do for `scope_type`.
- `lpm_cell_history.action`: the CHECK gains `version_published` (constraint replaced the way migration 359 replaced `actor_kind`).
- `aip_record_types`: rows for `lpm_text_versions`, `lpm_cell_versions`, `lpm_law_links` under target `law-text-versions`.

### 2.3 Data migration and back-up (separate file, `MIGRATIONS.md` rule 3)

Idempotent, with a move ledger (`archive.lpm_versions_move_368`: source row, target row, rule used).

1. **Back-up first**: `archive.lpm_cells_backup_368`, `archive.lpm_cell_history_backup_368`, `archive.lpm_laws_backup_368` (full copies, `CREATE TABLE … AS`).
2. **Text versions**: one row per `lpm_laws` row, from a hand-checked seed file `api/data/law-provisions/text-versions-seed.json` (30 entries: slug, stage, text form, official reference, text date, amendment-check result, next change). The seed is written from the `text_version` and `source_note` strings already in `release-1-v3.json`, `release-2-v31.json`, `release-3-v31.json`; nothing is guessed in SQL. A law missing from the seed gets `stage = 'adopted'`, `amendment_check_result = 'not_completed'` and a review task.
3. **Ledger**: for every cell that is or was published, one row for its current state (`reconstructed = false`), plus one row for each earlier published state found in `lpm_cell_history` (`action = 'edited'` with `snapshot->>'state' = 'published'`; `reconstructed = true`). Kind of a reconstructed row: `codebook_change` when the codebook version differs from the previous snapshot's, otherwise `correction`. Approval columns are copied; where the history line has none, `approval_basis = 'migration_carry_over'`.
4. `lpm_cells.text_version_id` and `current_version_id` set; the mirror trigger is created **after** this step.
5. Check at the end (raises on failure): every published cell has a ledger row with the same hash; counts per law equal before and after; no row was removed anywhere.

Rollback: `UPDATE lpm_settings SET public_api_history = false` (2.8); drop the mirror trigger; the tables may stay. Nothing is deleted.

### 2.4 Store changes (`api/src/modules/datasets/law-provisions/`)

New files, so that `store.ts` is touched in three small places only:

| File | Contents |
|---|---|
| `text-versions.ts` (new) | `registerTextVersion`, `setCurrentTextVersion`, `textFiles(textVersionId)` (resolver over `repo` and `evidence` storage, used by the quote check), `closeFirstRelease`. |
| `versions.ts` (new) | `proposeVersion` (creates a candidate ledger row), `publishVersion` (approves; when the row belongs to the current text it updates `lpm_cells` in the same transaction; sets `superseded_*` on the previous row; writes `lpm_cell_history` action `version_published`; for a correction creates the `corr_entries` row), `cellTimeline(law, provision)`, `diffTextVersions(law, from, to)`, `asOf(date, axis)`. |
| `signals.ts` (new) | 2.6. |
| `store.ts` (changed) | `updateCell` on a **published** cell calls `proposeVersion` + `publishVersion` with kind `correction` (the editor's name, basis `person_review`, reason now required) instead of overwriting; on a candidate cell it behaves as today. `decideCells('approve')` calls `publishVersion` with kind `first_coding`. `publicLaws` filters `matrix_role = 'current'`. |
| `quote-check.ts` (changed) | `checkLawQuotes` accepts file contents from the resolver instead of only a directory. |

Diff rule (`diffTextVersions`, no AI): for each question, compare the published answer under text A and under text B.

| Class | Rule |
|---|---|
| `answer_differs` | `value` differs. |
| `recorded_values_differ` | Same `value`; `structured` differs (dates, amounts, lists). |
| `same_answer_other_words` | Same `value` and `structured`; `articles` or `quote` differ. |
| `unchanged` | `carried_forward = true`, or identical hash. |
| `not_comparable` | One side missing, or the two answers were coded under codebook versions whose definition of that question differs. Shown as such, never as a change. |

The classes are names of what differs. There is no class or label for direction.

### 2.5 The three kinds of change, and how they are kept apart

| Kind | When | Who creates it | Public mark (DRAFT) | Appears in |
|---|---|---|---|---|
| `text_change` | A new text version of the law is registered and coded. | The re-code (candidate) → a person approves. | "New text" | History strip; "What changed in the text". |
| `correction` | Same text; aipolicy's reading was wrong. | A person in the admin, a correction request, or an accepted S1/S4 challenge. | "Corrected by aipolicy" + reason | History strip (set apart); the public corrections log; never in "What changed in the text". |
| `codebook_change` | Same text; the question's definition changed (a new codebook version). | Re-code under the new codebook → a person approves. | "Question redefined" | History strip (set apart); codebook change log. |

Safeguards: the trigger `lpm_cell_versions_kind_fits`; the "What changed in the text" query selects `text_change` rows only (tested); a correction made to an **older** text version does not create a text-change entry; when a correction lands on text A after text B was coded, `diffTextVersions` is recomputed from the latest published versions and the page says "corrected on [date]" beside the affected row.

### 2.6 How the monthly cycle detects a changed text and queues a re-code

A new target and two new steps. The matrix keeps "no collector of its own": it reads what Law & Standards and change detection already produce, and adds a watch on the exact text it coded.

**Target** (in `api/src/modules/targets/registry.ts`): `{ id: 'law-text-versions', label: 'AI Law Provision Matrix (text versions and answer history)', kind: 'matrix', dsDataset: false, recordTables: ['lpm_text_versions','lpm_cell_versions'], collector: { kind: 'step', step: 'provision-matrix-text-watch' }, run: true, gated: true, defaultFrequency: 'monthly', slaDays: 10, minPrecision: 0.95, firstReleaseOpen: true, admin: null }`. `GATE_TABLES['law-text-versions'] = { table: 'lpm_cell_versions', id: 'id::text', origin: 'NULL::text' }` and one more `PUBLISH_PATHS` entry in `api/src/modules/publishing/monthly-gate.ts`. Frequency is a setting, not code, as the owner's rule requires.

**Step `provision-matrix-text-watch`** (phase 2, after `law-recheck`): for each current text version

1. `file_hash_changed`: fetch `source_url` through the existing fetcher; normalise as at saving; compare sha256 with `lpm_text_files`. A different hash is a signal, not a conclusion (pages change layout).
2. `scheduled_change`: `next_change_on <= today`.
3. `amendment_check_due`: `amendment_check_result = 'not_completed'`, or `amendment_check_on` older than the target's interval.
4. `record_changed` / `relationship_added`: the flags migration 342 already sets, copied as signals.

**Step `provision-matrix-text-queue`** (phase 4, after `change-detect`): `document_changed` signals from `chg_changes` for documents watched for a text version (each current text version registers a `chg_watches` row for its source address; `modules/changes` is read in SQL only, rule R4). Then every law with a new signal gets or keeps one open `lpm_recode_tasks` row, and the step reports: laws with signals, tasks open, tasks waiting for coding, candidate versions waiting for review.

**From task to published versions**

1. A person opens the task (admin, 2.9) and decides: **no text change** (reason required; e.g. layout only) or **new text version** (registers it: stage `amended`, amending act, official reference, dates; the saved text goes to `lpm_text_files`).
2. Coding. The 31 questions are coded on the new text by the coding job (the model named in DECISIONS: Fable 5.2) when AI is switched on. While AI is off the task stays `awaiting_coding` and a person may code in the diff screen. Either way the result enters through one importer (`importTextVersion`), as candidates stamped with the run.
3. The importer marks `carried_forward` by program where the answer is identical and the quotation is found in the same article of the new text.
4. Review by a person (owner's rule for monthly updates): carried-forward answers can be approved together after a sampled read; every answer that differs is read one by one in the diff view.
5. On approval of the run and of the versions: the new text version becomes current, `lpm_cells` mirrors the new answers, the old ledger rows get `superseded_at`, and the old `recheck` flags are cleared.

Until step 5 the public page shows the old answers with the existing mark "under re-check" plus (DRAFT) "A newer text of this law exists; it is being coded".

Review load: unchanged months cost nothing but the step report. An amended law costs about 31 candidate answers, most carried forward. The strategy's estimate of about 2 hours a month holds for one or two amended laws a month; the step raises an alert above twice `expectedItemsPerRun`.

### 2.7 Back-coding of earlier texts: which first

Checked against the repository only (release files, saved texts, `api/data/snapshot-2026-11/americas.json`, `api/storage/evidence/`). "In repo" means the fact or the file is there; "not in repo" means it must be fetched and confirmed from the official source before coding. Nothing below was checked on the live web.

**Wave A — six texts, chosen because they are the strategy's named cases or cost one fetch**

| # | Text | Standing | What the repo shows | Open points |
|---|---|---|---|---|
| A1 | EU AI Act, Regulation (EU) 2024/1689 as published, OJ L 12.7.2024 → `eu-ai-act@2024-oj` | `law`, stage `adopted` | The current answers are coded on the consolidated version of 27 July 2026 (CELEX 02024R1689-20260727), "checked against the two Official Journal texts". The release names the OJ text as authentic. | The OJ text itself is **not saved** in `texts/` (only `eu-consol.txt`). Fetch and save it. |
| A2 | EU AI Act, Commission proposal of 2021 → `eu-ai-act@2021-proposal` | `draft_of_adopted_law` | **Not in repo.** No file, no record field. The strategy memo names it. | Identifier (COM(2021) 206 final, 21 April 2021) is from background knowledge: confirm on EUR-Lex. Article numbers differ from the adopted text; the `eu` text style may need a variant. |
| — | EU AI Act as amended by Regulation (EU) 2026/1744, consolidated 27 July 2026 | `law`, `amended`, current | In repo, coded (release 1). 2026/1744 is in the release as OJ L 24.7.2026, "Digital Omnibus on AI"; the Publications Office query of 1 Dec 2026 lists it as the only amending act. | None for S2. Several cells already carry "(as amended 2026)" in `articles`: these become the first real `text_change` rows once A1 is coded. |
| A3 | Colorado SB 24-205 as enacted (2024) → new law `us-co-sb24-205`, `history_only` | `law`, effective 2024-05-17 (duties from 2026-06-30), effective_to 2026-12-31. *Corrected 1 Dec 2026 (C5): `enacted_never_applied` was not confirmed and must not be used; SB 26-189 Section 5(1) dates the repeal 1 January 2027 (`text-versions/wave-a-blind/STANDING.md` part (a)). A U.S. District Court order of 27 April 2026 bars the Attorney General from enforcing it, as reported in the Final Fiscal Note of SB 26-189.* | Snapshot: adopted 2024-05-17; original effective date 2026-02-01; delayed to 2026-06-30 by SB 25B-004 (signed 2025-08-28); "repealed and replaced by SB 26-189 (signed 2026-05-14). Never became operative." The method page says its Law & Standards record is "repealed". Bill pages for SB 24-205 and SB 25B-004 are in `api/storage/evidence/`. | **Uncertain:** SB 26-189 "takes effect 1 January 2027" (release 1), yet SB 24-205 was due to apply from 30 June 2026. "Never applied" is true only if the repeal took effect before 30 June 2026 (the rule-making sections took effect on 14 May 2026). Read Session Laws 2026 ch. 131, Section 5, before using the label. The snapshot's official address "could not be opened in this session". The enacted text is not saved. |
| A3b | Colorado SB 24-205 as amended by SB 25B-004 | same law, stage `amended` | The evidence file says the act "extends the effective date … to June 30, 2026". | A date-only change: code with task scope `dates_only`; all other answers carried forward. |
| A4 | New York RAISE Act, Laws of 2025 ch. 699 → `us-ny-raise@2025-ch699` | `law`, effective_from 2026-03-19, effective_to open (needs a lawyer). *Corrected 1 Dec 2026 (N4): ch. 699 took effect by its terms on 19 March 2026; ch. 96 was signed on 27 March 2026 and is not retroactive (`STANDING.md` part (b)). The release-2 words quoted in the next column are corrected by the data-release step `standing-corrections`.* | **Text saved** (`ny-raise-ch699.txt`). Release 2: ch. 96 of 2026 "repeals the Article 44-B added by Laws of 2025, Chapter 699 … before that article took effect". | Same instrument line (a chapter amendment), so a text version, not a separate law. The amendment check for ch. 96 is "not completed … needs a person". Cheapest full test of the mechanism. |
| A5 | California SB 1047 (2024), enrolled → new law `us-ca-sb1047`, `history_only` | `never_law`, reason `vetoed` | **Not in repo**: no Law & Standards record in the snapshot, no text. One saved news page alludes to "last year's" bill. | Veto date (29 September 2024) is from background knowledge: confirm with the Governor's veto message and save it as `standing_quote`. A Law & Standards record must be created first through the normal proposal flow (the matrix never creates one). The link to SB 53 is `aipolicy_grouping` unless an official analysis states it. |
| A6 | California SB 942 as added by Stats. 2024 ch. 291 → `us-ca-sb942@2024-ch291` | `law`, `adopted` | Release 2 names ch. 291, then AB 853 (2025, saved), SB 1000 (2026, saved), and AB 2713 (ch. 856, **from 1 January 2027**, saved, not coded). | Original chaptered text not saved. Three later texts follow from saved files (Wave B). |

**First live test of the standing mechanism (no back-coding needed).** Two coded laws have changes already enacted for 1 January 2027: SB 942 (AB 2713 rewrites § 22757.3.1) and SB 243 (SB 867 adds § 22604.5; SB 1119 removes § 22602(c)). The seed sets `next_change_on = 2027-01-01` on both; the January 2027 cycle must raise `scheduled_change`, and the saved chaptered bills make the re-code possible at once. Korea's AI Basic Act is a third: Act No. 22076 applies from 21 April 2027 and the current page "already shows" it; which answers already reflect it must be checked when the seed is written.

**Wave B (about 15 texts):** SB 942 with AB 853, then with SB 1000; Korea AI Basic Act as first enacted (Act No. 20676, 21 January 2025) and as amended by Act No. 21311; Korea Enforcement Decree as first made (No. 36053) and after No. 36506; Utah SB 149 (2024) as enacted and the 2025 text; Italy Law 132/2025 as published in the Gazzetta Ufficiale (before the four updates Normattiva lists); India IT Rules 2021 before the 2026 amendment (SGI questions only); Texas HB 149 as introduced (`draft_of_adopted_law`); NYC Local Law 144 current code text (its amendment check is "NOT completed").

**Wave C (failed and lapsed bills, about 6):** Virginia HB 2094 (snapshot: vetoed 2025-03-24, "veto date from background knowledge" — confirm); Canada AIDA (method page: "a lapsed bill"); others found in the snapshot with status `lapsed` (2) or `repealed_or_withdrawn` (3). Brazil Bill 2338/2023 is pending, not failed: `pending_draft`, not coded.

**Wave D:** the remaining earlier texts of the 30 coded laws, to reach the strategy's 40–60.

Order of work inside a wave: save the official text → seed entry → code → independent check → program quote check → first-release approval per text version (D1) or person → publish. A text that cannot be read from an official source is not coded (existing rule).

### 2.8 Public API (`/v1/law-provisions`, new router file `api/src/routes/law-provisions-history.ts`)

A second switch, `lpm_settings.public_api_history` (added column, default false until the first back-coded law is published): off → the routes below answer 404 and the page parts are not drawn (content rule 1).

| Route | Returns |
|---|---|
| `GET /laws/{id}/text-versions` | The law's text versions in order: stage, text form, standing with its quoted source, official reference, dates, coded-on, whether current; linked laws (`lpm_law_links`) with basis. |
| `GET /laws/{id}/provisions/{key}/history` | The history strip: every published version of the answer across text versions, each with value, article, quotation, translation, text version, source, coded-on, approved-on, approval basis, `change_kind`, reason (corrections), superseded-on. |
| `GET /laws/{id}/changes?from=&to=` | "What changed in the text" between two text versions (default: previous → current): per question the class of 2.4 and both answers side by side; counts per class; a separate list `corrections` for the law. |
| `GET /changes?since=YYYY-MM-DD` | All published `text_change` and `correction` versions since a date, across laws (feeds "What changed this month"). |
| `GET /history.csv`, `GET /history.json` | Long format, one row per published version (2.10). |
| `GET /matrix`, `/matrix.csv`, `/laws/{id}/provisions` + `?as_of=YYYY-MM-DD` | The answers as aipolicy published them on that date (answer-date axis). Without the parameter: unchanged. |
| existing `cellOut` | gains `text_version` (id and label), `history_count`, `last_change_kind`. Additive. |

Every answer carries `wording: 'draft'`, the notice, and the note (DRAFT): "aipolicy shows what each text says. It does not rate a change."

OpenAPI entries go in `api/src/routes/openapi.ts`.

### 2.9 Admin (`admin/src/pages/core/`)

New screen file `ProvisionHistory.jsx` (route `#/law-provisions/history`), linked from the existing `ProvisionMatrix.jsx` overview by one added tab. Backed by a new admin router `api/src/admin/law-provisions-versions.ts` mounted at `/admin/api/law-provisions/versions` behind area `hub` (permissions entry beside the existing one).

- **Text watch**: laws with signals, the signal list with evidence (old/new hash, the `chg_changes` paragraph diff, record fields), task status, buttons "No text change (reason)" and "Register new text version".
- **Text versions**: per law, the list; a form for a new text version; upload or fetch of the saved text; amendment-check fields.
- **Review queue**: candidate versions grouped by task and by run; filters "differs / carried forward / correction / back-coding".
- **Diff view**: left the published answer on the old text, right the candidate on the new text; value, recorded values, article, quotation with a word-level diff; under each quotation the cited article of the saved text with the quotation highlighted (the same segmentation as `quote-check.ts`), so the reviewer reads in place. Actions: approve, correct then approve, reject (reason), "carried forward: approve all after sample" (shows a seeded random sample of five first, as the roadmap's review tools require).
- **Correction**: the existing cell editor asks for a reason (now required for a published cell) and shows "This will be published as a correction by aipolicy, with an entry in the corrections log."
- **Law links**: add or approve a link with its basis and quotation.

API (admin): `GET /signals`, `GET/POST /tasks`, `POST /tasks/:id/decide`, `GET/POST /text-versions`, `POST /text-versions/:id/files`, `GET /queue`, `GET /diff?law=&from=&to=`, `POST /decide { ids, decision, reason }`, `POST /import-text-version` (administrators), `PUT /public-api-history { on }` (Super Administrator).

### 2.10 Site (`site/src/`)

| File | Change |
|---|---|
| `components/provisions/HistoryStrip.jsx` (new) | The strip inside `CellZoom`. One row per text version in date order: stage label, date, the value mark (`marks.jsx`), article, quotation (expandable). Corrections and redefinitions are drawn as a separate, indented line under the text version they belong to, with their own label and the reason. Failed or never-applied texts carry their standing label in the row. No arrows up or down, no colour for direction; the value marks keep their existing neutral colours. Complete at rest for reduced motion; a list alternative for screen readers. |
| `components/provisions/ProvisionMatrix.jsx` | One hook: `CellZoom` renders `<HistoryStrip>` when `history_count > 1`; a cell with history shows a small "history" mark. |
| `components/provisions/TextChanges.jsx` (new) and `pages/ai-law-provisions/changes.astro` (new, `?law=`) | Per-law "What changed in the text": the text-version timeline at the top (with standing labels and official links); a selector "compare [text A] with [text B]"; then the questions grouped by class (answer differs / recorded values differ / same answer, other words / unchanged, folded / not comparable), each with both values and both quotations side by side. Below, set apart: "Corrections by aipolicy to this law", linking to the corrections log. For linked laws (Colorado, California) the same view across the link, headed by the link's basis. |
| `content/law-provisions-changes.json` (new) | All labels, DRAFT. |
| `pages/ai-law-provisions/methodology.astro`, `content/law-provisions-method.json` | New section "Changes over time" (DRAFT; not changed without the owner, working rule in CLAUDE.md). |
| `styles/provisions.css` | Strip and comparison styles. |

Downloads on the page: "This law with its history (CSV)", "All answers with history (CSV)".

**Exports with history.** `history.csv` columns: `law, law_title, jurisdiction, scope_type, matrix_role, text_version, text_stage, text_form, text_standing, text_standing_reason, text_official_ref, text_date, text_effective_from, text_effective_to, provision, provision_label, version_no, change_kind, carried_forward, value, articles, quote, quote_language, working_translation_not_official, structured_values, coder_note, source_url, coded_on, codebook_version, approval_basis, approved_on, published_on, superseded_on, is_current_answer, change_reason`. Plus `text-versions.csv` and `law-links.csv`. The monthly data release (`api/src/jobs/data-release.ts`, Zenodo in wave 1) adds the three files; the R package builder (`modules/publishing/r-package.ts`) gets a `history` table. The citation line gains the text version: "[law], [text version], [question], version [n] of the answer".

### 2.11 How this feeds the AI Regulation Panel

The Panel asks, per jurisdiction × quarter × question: is there a binding rule in force, with article and quotation? S2 supplies, and must therefore guarantee:

1. **Every answer is keyed to a text version with `effective_from` / `effective_to`**, each with precision, basis and quotation. The Panel reads "the text in effect at the end of quarter q", then the latest published answer for that text.
2. **Standing filters**: only `standing = 'law'` text versions can contribute; drafts, vetoed bills and enacted-never-applied texts never do. This is why standing is a column and not prose.
3. **Two time axes**: a Panel release fixes the answer-date axis ("as published on [release date]") so a yearly DOI release is reproducible from `history.csv`.
4. **Not yet covered here, needed by the Panel**: provision-level application dates as their own rows (roadmap B2; today a `dates` list inside one cell) so "in force" can be decided per question; the published instrument list per jurisdiction; the rule that combines several instruments into one jurisdiction cell. A view `lpm_text_validity (law_id, text_version_id, standing, effective_from, effective_to)` is created now as the join point; the Panel tables are a later design.
5. S3 adds a second panel-shaped series from the same keys: duty × delivery status over time.

### 2.12 Tests (S2)

New files in `api/test/`: `law-text-versions.test.ts` (one current text per law; standing rules; never-law cannot be current), `law-cell-versions.test.ts` (append-only; kind-fits trigger; mirror check fails a writer that skips the ledger; a correction keeps the text version; superseded stamps), `law-versions-backfill.test.ts` (data migration on a copy: counts equal, backups exist in `archive`, idempotent on a second run), `law-text-watch.test.ts` (each signal kind opens one task; a layout-only hash change can be dismissed with a reason; `scheduled_change` on 2027-01-01 with a fixed clock), `law-versions-gate.test.ts` (run-stamped candidates wait for the run; the AI-check account is refused for `text_change` and `correction`; first release per text version closes once), `law-changes-api.test.ts` (corrections never appear in `/changes` text lists; `as_of`; `history.csv` header and formula-safety), `law-no-direction-words.test.ts` (greps the new components, content JSON, API notes and method text for `weaken|strengthen|water(ed)? down|tighten|loosen|stricter|softer|roll(ed)? back|diluted` and fails). Extended: `target-registry.test.ts`, `gate-by-stamp.test.ts` (new publish path), `record-contract.test.ts` (new tables registered, delete guards, date siblings), `migrations-hygiene.test.ts`. Site: component tests for `HistoryStrip` (three kinds drawn distinctly; standing labels) and a persona walkthrough "find what changed in the EU AI Act's incident-reporting answer".

---

## 3. S3 — Duties on the state

### 3.1 What it is, and the dividing rule

A **duty on the state** is an act the text of a law requires a government body to perform, with the deadline the text sets and the text's own words. A **delivery record** says whether an official source shows the act was performed, with the date and the source's words, or that no official notice was found on a stated date in a stated list of places.

It lives once, beside the Provision Matrix (decision D4). Other parts link to it and never store it again:

- Governance Implementation indicators (for example `GOV-INS-01`, "Competent authority for AI designated in law") describe a jurisdiction; they may cite a delivery record in `gov_observations.evidence_refs`. A duty is about one law's own deadline.
- `intel_milestones` rows of kind `implementation_deadline` are not created for these duties. The Deadlines Calendar reads a view (3.7).
- A3's gap view (duties with no enforcer) reads `sd_delivery` for "authority designated".

### 3.2 Codebook (`api/src/modules/datasets/state-duties/codebook.ts`, versioned like the matrix codebook)

**Inclusion rule.** A passage is a duty on the state when all hold: (1) it uses words of obligation (shall, must, and their equivalents in the text's language; "may" is a power and is excluded); (2) the addressee is a government body: a government, ministry, regulator, supranational body, or each member of a named group of governments; (3) the act is discrete and can be seen in public (a designation, an adopted rule, a published document, an opened facility, a report sent); standing duties without a discrete act ("shall cooperate") are excluded; (4) duties on a parliament to legislate are excluded; a delegation that the government must use within a period is included. Duties on public bodies as users of AI are matrix answers (codebook rule "who is bound", version 3), not state duties.

**Duty types** (the strategy's "about six questions", as a closed list):

| Key | Label (DRAFT) | Counts as |
|---|---|---|
| `authority_designation` | Authority designated | Naming or notifying the supervising or enforcing body, contact point or list of bodies. |
| `implementing_rules` | Implementing rules adopted | Decrees, regulations, delegated or implementing acts, rules the text requires. |
| `guidance` | Guidance issued | Guidelines, templates, codes or standards the body must issue. |
| `sandbox_or_facility` | Sandbox or facility opened | A sandbox, testing facility or programme that must be operational. |
| `register_or_publication` | Register or list published | A public register, database or list the body must publish. |
| `report_or_review` | Report or review delivered | An evaluation, report or review due to a parliament or the public. |
| `institution_setup` | Body established | A council, office or committee that must be set up. |
| `plan_or_strategy` | Plan adopted | A plan or strategy the government must adopt. |
| `other` | Other | With a note; reviewed at each codebook version. |

**Per duty the coder records**: type; addressee as written, and addressee kind (`single_body` | `each_of_group` with the group, e.g. the 27 EU Member States); what must be done, in one neutral sentence; article; the exact quotation (≤ 600 characters, same rule and same program check as the matrix); the deadline:

| `deadline_kind` | Recorded |
|---|---|
| `absolute` | The date as written, with the quotation. |
| `relative` | The rule as written ("within twelve months of entry into force"), the anchor (`entry_into_force`, `publication`, `application`, `other_event`), the offset (ISO 8601, `P12M`), the computed date, and the ledger id of the matrix answer the anchor date was read from (`entry_into_force`). The public row shows the rule and "computed by aipolicy". |
| `recurring` | First due date and the period (`P2Y`). Each period is a delivery period. |
| `none_stated` | Listed, never in the due/passed views. |

Deadlines are read from the **current** text version and each duty carries its text version; a deadline moved by an amendment is a `text_change` version of the duty (the repo already notes one: the EU sandbox date, "moved from 2 August 2026 by the 2026 amendment").

**Delivery status** (the Commitments vs Delivery vocabulary, with the strategy's wording for absence):

| Code | Shown as (DRAFT) | Needs |
|---|---|---|
| `done` | Done on [date], [source] | Official source address, its words, the date and its basis. |
| `done_after_deadline` | Done on [date], after the deadline of [date], [source] | Same. |
| `partly` | Partly done: [what], [source] | Same, and a note saying which part. |
| `no_official_notice_found` | No official notice found as of [date] | The list of places searched on that date (3.3). |
| `not_yet_due` | Not yet due ([deadline]) | Nothing. |
| `not_assessed` | Not yet checked by aipolicy | Nothing. Shown, never hidden. |

"Missed" is not a status and not a word on the page. A passed deadline with `no_official_notice_found` is shown exactly as that: "Deadline [date] has passed. No official notice found as of [date]."

**Evidence rule.** Only official sources establish delivery: an official gazette, the body's own site, a parliament's record, or an EU institution's page for a Member State's notification (labelled "as reported by the European Commission"). News and law-firm notes may be leads for the reviewer, never evidence.

### 3.3 Tables (prefix `sd_`; expected migrations 369 schema, 370 seed of search places)

**`sd_duties`** — head row per duty (pattern of `lpm_cells`).

`id text PK` (`SD-<law>-<nnn>`, stable), `law_id` → `lpm_laws` RESTRICT, `text_version_id` → `lpm_text_versions` RESTRICT, `codebook_version`, `duty_type`, `addressee_as_written`, `addressee_kind`, `addressee_group`, `addressee_entity_id` → `ent_entities` NULL, `what`, `articles`, `quote`, `quote_language`, `quote_translation`, `source_url`, `deadline_kind`, `deadline_on` + `_precision` (generated) + `_basis aip_date_basis`, `deadline_rule_text`, `deadline_anchor`, `deadline_offset`, `deadline_anchor_version_id` → `lpm_cell_versions` NULL, `deadline_articles`, `deadline_quote`, `recurrence`, `note`, `coded_on`, `coder`, `retrieved_at`, `text_file_sha256`, `quote_check`, `state` (`candidate`,`published`,`rejected`,`unpublished`), `approval_basis`, `approval_ref`, `approved_by_staff`, `approved_by_name`, `approved_at`, `first_published_at`, `review_note`, `recheck`, `recheck_reason`, `version`, `current_version_id`, `run_id`, `collector_job_id`, `created_by_kind`, timestamps. CHECKs: quotation and article required; `absolute` needs `deadline_on` and `deadline_quote`; `relative` needs rule text, anchor, offset.

**`sd_duty_versions`** — append-only ledger, same shape and triggers as `lpm_cell_versions` (`change_kind`: `first_coding`, `text_change`, `correction`, `codebook_change`).

**`sd_units`** — who must deliver. `(duty_id, unit_code)` PK; `unit_code` = `self` for a single body, or the member's code (`DE`, `FR`, …) for `each_of_group`; `unit_name`, `country` → `countries`, `tracked boolean` (false: shown as "not yet checked by aipolicy").

**`sd_delivery`** — head row per `(duty_id, unit_code, period)`.

`id bigserial`, `duty_id`, `unit_code`, `period` (text, `once` or the period's due date), `due_on` (copied from the duty at coding time for a recurring period), `status` (codes above), `delivered_on` + `_precision` + `_basis aip_date_basis`, `evidence_url`, `evidence_title`, `evidence_publisher`, `evidence_kind` (`official_gazette`,`government_site`,`regulator_site`,`parliament_record`,`eu_institution`), `evidence_quote` (≤ 1,500), `evidence_language`, `evidence_translation`, `evidence_retrieved_at`, `evidence_sha256`, `part_note`, `as_of date` (the day the status was last established), `state`, approval columns, `first_published_at`, `version`, `current_version_id`, `run_id`, `collector_job_id`, `origin` (`collector` | `person` | `government_response`), timestamps.

Database rules: `sd_delivery_evidenced` (deferred): `done`, `done_after_deadline`, `partly` need address, words, date, retrieval time. `sd_absence_listed` (deferred): `no_official_notice_found` needs at least one `sd_searches` row for the same `as_of`, and one for **every** required place of that unit. `sd_after_deadline_fits`: `done_after_deadline` only when `delivered_on > due_on` at the precision of both dates (rule 1 of the methodology audit fix pass).

**`sd_delivery_versions`** — append-only; every published status with its evidence and approval. This is the time series.

**`sd_search_places`** — the declared places for a unit. `id`, `jurisdiction`, `unit_code`, `body`, `name`, `url`, `kind`, `language`, `search_terms text[]`, `required boolean`, `src_source_id` → the source registry (`src_sources`), `active`, `note`. Seeded per first-release unit; a place is retired by `active = false`, never deleted.

**`sd_searches`** — what was looked at. `id`, `delivery_id`, `place_id`, `searched_on`, `terms`, `result` (`nothing_found`,`possible_notice`,`unreachable`), `http_status`, `retrieved_at`, `page_sha256`, `hit_passage`, `run_id`. Append-only. An `unreachable` required place blocks a new "no official notice found" date for that unit (the old date stays, the page says the place could not be read).

**`sd_settings`** — one row: `public_api boolean DEFAULT false` (content rule 1: off until the first release is approved).

Registered in `aip_record_types` (`sd_duties`, `sd_delivery`; `is_database = true`), delete guards on every `sd_` table, RESTRICT foreign keys, date siblings on every date: compliant with the record contract from the first day.

### 3.4 Fit with approval, verification, contract and staleness

| Machinery | S2 | S3 |
|---|---|---|
| `approval_basis` (migration 359) | Per ledger row. First release per text version on `first_release_ai_checked` (D1); monthly `text_change` and every `correction`: `person_review`; backfill: copied or `migration_carry_over`. | Per duty version and per delivery version. First release per law (`sd` first-release flag on a small table `sd_law_scope(law_id, first_release_open, …)`, pattern of migration 363). Monthly status changes: `person_review` only. |
| First-release guard | New trigger on `lpm_cell_versions`; the AI-check account is refused for anything but `first_coding`. | Same function family on `sd_duties` and `sd_delivery`; refused for any row with a run stamp. |
| Verification store (migration 360) | One campaign per back-coded text (`kind = 'first_release'`, target `law-text-versions`), verdict `pid` = the ledger public id; monthly review: `monthly_sample` campaigns for carried-forward answers. Precision gate `min_precision = 0.95`, `MIN_DECIDED = 20` (`release-gate.ts`). | Two campaigns per law: duties (fields `quote`, `deadline`, `addressee`) and delivery (fields `status`, `evidence_quote`, `delivered_on`). The independent check must fetch the official source and find the words (owner's first-release rule). `not_found` or `unreachable` → stays for a person. |
| Monthly gate (migration 358) | Target `law-text-versions`; trigger on `lpm_cell_versions`. | Target `state-duties`; `GATE_TABLES['state-duties'] = sd_delivery`; duties changed by a text change ride with `law-text-versions`' task but are stamped and gated under `state-duties`. |
| Record contract | New tables compliant; `lpm_cells` gains `retrieved_at` and the text hash (rule 3). Old CASCADE and missing delete guards on `lpm_cells` stay reported (not in scope; noted for the contract work). | Compliant. |
| Staleness vocabulary (`FRESHNESS_VOCABULARY`) | The target is "stale" when its watch step is overdue. An answer is "possibly outdated" by the existing 365-day rule, now counted per current ledger row. | The target is "stale" likewise. A delivery record is "possibly outdated" when `as_of` is older than the target's interval plus grace; the page then shows the old "as of" date, never today's. |
| Corrections (`modules/corrections`) | `correction` versions write `corr_entries`; new subject type `lpm_cell` (`law/provision`) in `subjects.ts` so a reader can request a correction of one answer. | New subject types `sd_duty`, `sd_delivery`; organisation responses (3.6). |

### 3.5 The monthly check

Target: `{ id: 'state-duties', label: 'Duties on the state (deadlines and delivery)', kind: 'matrix', dsDataset: false, recordTables: ['sd_duties','sd_delivery'], collector: { kind: 'jobs', step: 'state-duties-check', jobTypes: ['state_duties_check_unit'] }, run: true, gated: true, defaultFrequency: 'monthly', slaDays: 10, expectedItemsPerRun: (measured after the first two runs), minPrecision: 0.95, firstReleaseOpen: true }`.

Step `state-duties-check` (phase 1, with the collectors), one job per tracked unit that is not `done`:

1. Select units whose duty is due within 60 days or whose deadline has passed.
2. For each active search place of the unit: fetch through the shared fetcher, look for the place's terms by program (no AI; this runs with AI off), write one `sd_searches` row.
3. Outcome per unit, always a **candidate** for a person:
   - a passage matched → a lead, `result = 'possible_notice'`, with the passage; the status is not proposed by the program;
   - every required place read and nothing matched → a candidate "no official notice found as of [today]" (a new delivery version that only moves `as_of`);
   - a required place unreachable → no candidate; a review note.
4. The deadline passing changes nothing by itself: `not_yet_due` becomes a candidate `no_official_notice_found` only through step 3.
5. Step report: units checked, leads, as-of renewals, unreachable places.

A person then works the queue (3.8): renewals can be approved together; a lead is opened, the official page read, and the status set with address, words and date. When AI is switched on, a model may pre-read leads and draft the evidence fields; the approval stays a person's (monthly rule).

Expected review load at first-release size: about 1–2 hours a month, as the strategy estimates; it grows with the number of open units, so the 27-unit duties are added one at a time (3.9).

### 3.6 Correction route for governments

- Every public row has the link (DRAFT) "Are you the responsible authority? Send us the official notice." It opens the existing corrections form (`site/src/pages/corrections/`) with the subject prefilled (`sd_delivery` id) and the request kind `organisation_response`.
- The form asks for the official address of the notice and, optionally, a statement for publication. A submitted address is a lead. The status changes only when a reviewer has read an official source; an e-mail or a statement alone never sets "done".
- The decision (accepted with the new status, or declined with the reason) is published in the corrections history of the row, with the authority's published response if it gave one (`corr_responses`, existing).
- Target handling time is stated on the page (DRAFT: "we read every submission within the next monthly update, usually sooner"). Promise nothing faster than the cycle.
- No account is needed. Abuse protection as on the existing form.

### 3.7 Public API and pages

API, new router `api/src/routes/state-duties.ts` mounted at `/v1/state-duties` (404 while `sd_settings.public_api` is false):

| Route | Returns |
|---|---|
| `GET /meta` | Laws covered, duties per type, delivery counts per status, "as of" range, codebook version, limits text. |
| `GET /codebook` | Inclusion rule, duty types, deadline kinds, statuses with definitions. |
| `GET /laws/{id}` | The law's duties with deadline, quotation, and per unit the delivery status with evidence or the places searched. |
| `GET /duties/{id}` and `/duties/{id}/history` | One duty; its versions and every delivery version (the time series). |
| `GET /deadlines?from=&to=&status=&jurisdiction=&type=` | The cross-law list: one row per duty × unit × period with due date and status. |
| `GET /deadlines.ics` | iCal of due dates (for D4). |
| `GET /duties.csv`, `/delivery.csv`, `/delivery-history.csv`, `/searches.csv` | Open downloads, formula-safe, notice in line 1. |

Deadlines Calendar (roadmap D4): a SQL view `aip_public_deadlines` unions two sources with a `kind` column — `applies_to_regulated` (provision application dates, roadmap B2) and `duty_on_government` (`sd_duties` × `sd_units`, published only). The calendar page and its iCal read the view; `GET /v1/state-duties/deadlines` is the same rows filtered to the second kind. The two kinds are always labelled, so a company reading the calendar never mistakes a government's deadline for its own.

Site:

| File | Contents |
|---|---|
| `pages/ai-law-provisions/state-duties/index.astro` + `components/state-duties/DeadlinesBoard.jsx` | Cross-law view. Three tabs: "Due in the next 90 days", "Deadline passed", "Done". "Deadline passed" lists rows by deadline date with their status text; a filter by jurisdiction, law and type. Counts per status above the table. Sorted by date or alphabetically only; no league table of governments, no score, no percentage "compliance" per country. |
| `pages/ai-law-provisions/state-duties/law.astro` (`?law=`) + `components/state-duties/LawDuties.jsx` | Per-law table: duty, addressee, article and quotation, deadline (with "computed by aipolicy" where relative), status line, source link or "places searched (n)" expandable list with the date each was read; for group duties a folded table of units. The history of a row on demand. |
| `components/state-duties/StatusLine.jsx` | The one place that builds the status sentence, so the wording cannot drift. |
| A strip on the matrix law view and on the Law & Standards record page | "Duties on the state under this law: n, of which …" linking to the per-law page (a link, not a copy). |
| `content/state-duties.json`, `content/state-duties-method.json`, `pages/ai-law-provisions/state-duties/methodology.astro` | Labels and method, DRAFT. |

### 3.8 Admin

New screen `admin/src/pages/core/StateDuties.jsx` (route `#/state-duties`), admin router `api/src/admin/state-duties.ts` at `/admin/api/state-duties` behind area `hub`.

- **Duties**: per law, the list with the cited article beside each quotation; edit (creates a version with a required kind and reason when published); approve, reject.
- **Delivery review queue**: grouped by run. Three lanes: leads (with the matched passage and the page), as-of renewals (bulk approve after a sample), blocked (unreachable places).
- **Diff view**: the published delivery record against the candidate: status, date, evidence words, places searched then and now.
- **Search places**: per unit, the list; add, retire; link to the source registry; last result per place.
- **Government responses**: the corrections queue filtered to `sd_` subjects.
- **Switch**: public API on/off (Super Administrator).

### 3.9 First release: scope that can be completed to quality

Rule for scope: every duty of each chosen law is coded (so the per-law table is complete), and delivery is tracked for every unit shown as tracked. Counts below are estimates from a program search of the saved texts for dated obligations; the coding replaces them.

| Law (matrix key) | Why | Duties (est.) | Delivery units tracked |
|---|---|---|---|
| EU AI Act (`eu-ai-act`), current text | The strategy's lead case. Found in `eu-consol.txt`: guidelines "no later than 2 February 2026" (Article 6); delegated acts "by 2 August 2027"; post-market monitoring template "by 2 September 2027"; Commission evaluations and reports "by 2 August 2028", "2029", "2031" (several); Member States: contact information "by 2 August 2025" and designation (Article 70), resources report "by 2 August 2025, and once every two years", list of fundamental-rights bodies "by 2 November 2024" (Article 77), national sandbox "operational by 2 August 2027" (Article 57). | 16–22 | All Union-level duties (12–16 units). Of the Member-State duties, **two** × 27: Article 70 (authorities designated and contact published, due 2 August 2025) and Article 77 (list of bodies, due 2 November 2024) = 54 units. The other Member-State duties are listed with "not yet checked by aipolicy" and added one per later release. |
| Italy Law 132/2025 (`it-l132-2025`) | Delegations to the Government with periods (Articles 16, 24); the release note says whether the decrees were adopted "was not checked". | 4–6 | all |
| Korea AI Basic Act (`kr-ai-basic-act`) | Basic plan, committee, decree (the Enforcement Decree is itself coded: delivery evidence is in the repo). | 4–8 | all |
| Colorado SB 26-189 (`us-co-sb26-189`) | Attorney General rule-making, in force since 14 May 2026, rules due by 1 January 2027: a deadline that falls inside the first months of operation. | 2–4 | all |
| California SB 53 (`us-ca-sb53`) | Six dated passages in the saved text (state bodies' reports and mechanisms). | 3–6 | all |
| Texas HB 149 (`us-tx-hb149`) | Council and sandbox programme. | 2–4 | all |

Total: 6 laws, about 31–50 duties, about 80–100 delivery units (54 of them the two EU Member-State duties).

Deliberately left for release 2: Peru's Regulation (32 dated passages: a release of its own), Japan and Taiwan (promotion laws, mostly `none_stated`), Utah, the remaining EU Member-State duties, China's measures.

**EU deadlines and the 2026 amendment.** All EU deadlines are read from the consolidated text of 27 July 2026, so they already include what Regulation (EU) 2026/1744 moved. The repo confirms one moved date (national sandboxes: 2 August 2026 → 2 August 2027) and moved application dates; it does not list every moved state deadline. Each EU duty is therefore also read in the 2024 OJ text (Wave A1 of S2) and, where the date differs, both are shown as a `text_change`. Until A1 is coded, the page says the deadlines are those of the current text.

**Effort (first release).** Engineering: about 6–7 engineer-days across packages P7–P10 (section 5). Content: coding duties about 1 agent-day; independent check half a day; delivery research about 2–3 agent-days (the 54 Member-State units are the bulk: one official place per state plus the Commission's pages); search places seed half a day; lead read of screenshots and samples half a day. People: none required for the first release under the owner's delegation, but the lead recommends that a person reads the 54 Member-State rows before publication, because a wrong "no official notice found" about a named government is the costliest error in this design (about 3 hours). Monthly upkeep: 1–2 hours.

### 3.10 Honest limits (to be published; DRAFT)

1. "No official notice found" means aipolicy did not find one in the places listed on the date shown. It does not mean the act was not performed.
2. Notices in gazettes that cannot be read by program, or that are not online, are missed until a person or the authority points to them.
3. A status says that an official source shows the act (a designation, a published rule). It says nothing about whether the body works, is funded, or is independent.
4. "Partly" and relative deadlines involve a reading by aipolicy; the rule and the computation are shown.
5. Only duties written in the coded text are listed. Duties in implementing rules or other laws are not, unless that instrument is coded.
6. For EU Member States, a notification "as reported by the European Commission" is the Commission's statement, not the Member State's own notice.
7. Non-English sources are read in the original; quotations carry an aipolicy working translation that is not official.
8. First release: checked by program and by an independent AI check; later changes approved by a person. No lawyer of the jurisdiction has reviewed the rows until S1 says so.
9. Coverage: the laws listed on the page, not all laws of a jurisdiction; rows marked "not yet checked by aipolicy" are shown, not hidden.
10. Dates are compared at their own precision; a month-only date is not treated as its first or last day.

### 3.11 Tests (S3)

`api/test/state-duties.test.ts` (codebook problems; evidence and absence rules refuse at commit; `done_after_deadline` date logic at each precision; append-only ledgers; no delete), `state-duties-check.test.ts` (fixture pages: match → lead only; nothing found in all required places → as-of candidate; unreachable required place → no candidate; AI off), `state-duties-gate.test.ts` (run-stamped candidates wait for the run; the AI-check account refused after first release and for run items), `state-duties-api.test.ts` (404 while switched off; status sentences; no row for unpublished duties; CSV safety; iCal validity), `state-duties-corrections.test.ts` (an organisation response alone never changes a status), `state-duties-wording.test.ts` (the words "missed", "failed", "late", "non-compliant", "breach", "violat" do not appear in components, content or API text; "No official notice found" is always followed by a date). Extended: `target-registry.test.ts`, `gate-by-stamp.test.ts`, `record-contract.test.ts`, `target-status.test.ts`. End to end: a dry run of a full monthly cycle on both engines (PGlite and `postgres:17`) with one amended law and one newly delivered duty.

---

## 4. Bias Registry: statistics count reviewed reports only (owner decision, 1 Dec 2026)

**Rule.** A report is in the public statistics only when (a) its author agreed to an aggregated summary, (b) it is not declined or merged, (c) **a reviewer has saved a coding for it**, and (d) that coding is not "Not credible". Today (c) is missing: the SQL uses `LEFT JOIN report_coding … coalesce(c.verification, '') <> 'not_credible'`, which counts a report on arrival.

**Where it is counted today** (the same WHERE clause, typed four times, plus the admin demo):

| File | Line | Use |
|---|---|---|
| `api/src/routes/registry.ts` | 31–33 | `registryStats`: the public statistics, the downloads and the R package; also the admin preview (`api/src/admin/registry.ts` line 159). |
| `api/src/registry/pulse.ts` | 25–27 | `computePulse`: the Registry pulse. |
| `api/src/modules/publishing/datasets.ts` | 55–56 | `reports_in_public_statistics` in the dataset catalogue. |
| `api/src/modules/coverage/public.ts` | 81–82 | `biasRegistryCounts`: per-country counts on the coverage page. |
| `admin/src/demo-registry.js` | 165, 173 | The admin demo's copy of the rule. |

**Why "has a coding row" is not enough.** `report_coding.verification` defaults to `'unverified'`, and `POST /reports/:id/duplicate` (`api/src/admin/registry.ts` line 345) inserts a row without any reviewer coding. A row's existence does not prove a review.

**Change.**

1. Migration (additive): `ALTER TABLE report_coding ADD COLUMN IF NOT EXISTS coded_at timestamptz, ADD COLUMN IF NOT EXISTS coded_by text;` Backfill from the event log, which is the existing proof of a reviewer's act: `coded_at = (SELECT min(occurred_at) FROM report_events e WHERE e.report_id = report_coding.report_id AND e.action = 'coded')`, `coded_by` from the same row. No report row is changed or removed; back-up `archive.report_coding_backup_<NNN>` first.
2. `PUT /reports/:id/coding` sets `coded_at = coalesce(report_coding.coded_at, now())` and `coded_by`. The duplicate route does not.
3. One shared definition, as a SQL view created in the same migration: `registry_public_reports` = `SELECT r.* FROM reports r JOIN report_coding c ON c.report_id = r.id WHERE r.consent_publish AND r.status NOT IN ('rejected','merged') AND c.coded_at IS NOT NULL AND c.verification <> 'not_credible'`. All four server files read the view; `admin/src/demo-registry.js` mirrors the rule. A view, not a shared TypeScript constant, because `api/scripts/check-boundaries.mjs` seals `src/registry/` (only `registry/`, `admin/registry.ts`, `routes/registry.ts`, the report routes and `worker.ts` may import from it), so `modules/publishing` and `modules/coverage` could not import a constant from there; they already read the registry in SQL only.
4. Admin: the reports overview shows two figures, "in public statistics" and "received, not yet coded", so the effect of the rule is visible to reviewers; the statistics preview uses the new rule.
5. Thresholds are unchanged and now apply to coded reports: nothing public below `REGISTRY_PUBLIC_MIN` (50), no cell below `REGISTRY_CELL_MIN` (10).
6. Tests (`api/test/registry.test.ts`, `datasets.test.ts`, `r-downloads.test.ts`, `acceptance.test.ts` where they count): a report without coding is not counted; coded "Unverified" by a reviewer is counted (decision D6); coded "Not credible" is not; a duplicate-only row is not; the four readers return the same number (one test calls all four).
7. Wording (DRAFT, the owner approves before any site copy changes): `site/src/content/methodology.json` → `registryAsBuilt` stage 06 and `levelsIntro`; `site/src/content/arms/registry.json` capabilities[3] and steps[2]; `docs/WORDING-PACK-LAUNCH.md`; `docs/REGISTRY.md`; `docs/codebooks/bias-registry.md` (regenerate through `api/scripts/codebooks/`). Proposed sentence: "A report is counted only after a reviewer has coded it, and not if the reviewer coded it 'Not credible'. Reports that are declined or combined with another report are not counted." A dated Changelog entry is needed (content rule 7).

Effort: half an engineer-day. Independent of S2 and S3.

---

## 5. Work packages

Rules that keep packages from colliding:

- **One package (P0) owns every shared file**: `api/src/modules/targets/registry.ts`, `api/src/modules/publishing/monthly-gate.ts`, `api/src/jobs/monthly-update.ts` and `monthly-update-approve.ts`, `api/src/app.ts`, `api/src/admin/routes.ts`, `api/src/admin/permissions.ts`, `api/src/routes/openapi.ts`, `api/migrations/manifest.json`, `admin/src/databases.js` and the admin router file, the site navigation. P0 lands first with the new targets, steps and mounts pointing at stub exports in **new** files; every other package fills its own new files.
- Migrations are written in `api/migrations/_draft/` and numbered by P0 at merge, in this order: S2 schema, S2 data, S3 schema, S3 seed, registry.
- Existing files with a single later owner: `law-provisions/store.ts` and `quote-check.ts` (P1), `site/.../ProvisionMatrix.jsx` and `provisions.css` (P5), `admin/.../ProvisionMatrix.jsx` (P4), `jobs/data-release.ts` and `r-package.ts` (P3), `modules/corrections/subjects.ts` (P9, with the S2 subject type handed to it by P1 as a spec), registry statistics files (P12).

| # | Package | Files (new unless marked) | Depends on | Size |
|---|---|---|---|---|
| P0 | Wiring and schema | The five migration drafts; shared files above (changed); `aip_record_types` rows; stub exports | — | 1.5 d |
| P1 | S2 store | `law-provisions/text-versions.ts`, `versions.ts`; `store.ts`, `quote-check.ts` (changed); `jobs/law-text-version-import.ts`; tests `law-text-versions`, `law-cell-versions`, `law-versions-backfill`, `law-versions-gate` | P0 | 2.5 d |
| P2 | S2 detection | `law-provisions/signals.ts`; `jobs/provision-matrix-text-watch.ts`; test `law-text-watch` | P0 (P1 for task → import hand-over) | 1.5 d |
| P3 | S2 public API and exports | `routes/law-provisions-history.ts`; `data-release.ts`, `r-package.ts` (changed); tests `law-changes-api`, `law-no-direction-words` | P1 | 1.5 d |
| P4 | S2 admin | `api/src/admin/law-provisions-versions.ts`; `admin/src/pages/core/ProvisionHistory.jsx`; `admin/src/demo-provision-history.js`; one tab in `ProvisionMatrix.jsx` (changed) | P1, P2 | 2.5 d |
| P5 | S2 site | `HistoryStrip.jsx`, `TextChanges.jsx`, `pages/ai-law-provisions/changes.astro`, `content/law-provisions-changes.json`; `ProvisionMatrix.jsx`, `provisions.css` (changed) | P3 (can start on a fixture of its JSON) | 2.5 d |
| P6 | S2 content: seed and back-coding Wave A | `api/data/law-provisions/text-versions-seed.json`, new files in `texts/`, `back-1.json`; verification campaign files | Seed: none (blocks P0's data migration). Coding: P1 | Seed 0.5 d; Wave A 2 agent-days + check |
| P7 | S3 schema and store | `modules/datasets/state-duties/codebook.ts`, `store.ts`, `delivery.ts`, `index.ts`; test `state-duties` | P0; `lpm_text_versions` from P0's schema | 2 d |
| P8 | S3 monthly check | `state-duties/check.ts`, `jobs/state-duties-check.ts`, search-places seed; tests `state-duties-check`, `state-duties-gate` | P7 | 1.5 d |
| P9 | S3 API, admin, corrections | `routes/state-duties.ts`, `api/src/admin/state-duties.ts`, `admin/src/pages/core/StateDuties.jsx`; `modules/corrections/subjects.ts` (changed); tests `state-duties-api`, `state-duties-corrections` | P7 (P8 for the queue lanes) | 3 d |
| P10 | S3 site | `components/state-duties/*`, `pages/ai-law-provisions/state-duties/*`, `content/state-duties*.json`; test `state-duties-wording` | P9 (fixture first) | 2.5 d |
| P11 | S3 content: first release | `api/data/state-duties/release-1.json`, `search-places.json`; two verification campaigns per law | P7; texts already saved | 4–5 agent-days |
| P12 | Bias Registry rule | View `registry_public_reports` (in its migration draft); the four counting files, `admin/src/demo-registry.js`, `api/src/admin/registry.ts` (changed); its migration draft | none (number from P0) | 0.5 d |
| P13 | Method, codebooks, wording packs | `docs/LAW-PROVISION-MATRIX-METHOD.md` and `docs/LAW-PROVISION-MATRIX.md` (changed), `docs/STATE-DUTIES.md`, `docs/WORDING-PACK-OVER-TIME.md`, `docs/WORDING-PACK-STATE-DUTIES.md`, `api/scripts/codebooks/` (changed: `native.py`, `index.py`), `docs/codebooks/state-duties.md` | P1, P7 stable | 1.5 d |
| P14 | End-to-end and personas | Full-cycle dry run on both engines; contract report regenerated; persona walkthroughs; accessibility check of the new pages | all | 1 d |

Order. P0 and the P6 seed first. Then three tracks in parallel: **S2** P1 → (P2, P3 in parallel) → (P4, P5 in parallel); **S3** P7 → (P8, P9 in parallel) → P10; **side** P12 at any time. P6 coding and P11 run as soon as P1 and P7 exist; P13 near the end; P14 last. S3 can ship without back-coding: it needs only `lpm_text_versions` rows for current texts, which P0's data migration creates. Roadmap placement stays as adopted: S2 with wave 2, S3 with wave 3.

Engineering total: about 24 engineer-days; with three parallel tracks about 8–9 working days. Content: about 7–8 agent-days plus checks.

---

## 6. Risks

| Risk | Effect | Guard |
|---|---|---|
| A correction is shown as a change of the law (or the reverse). | The core credibility failure of S2. | Kind enforced by trigger; separate public marks; the text-change view selects one kind only; test. |
| Back-coded drafts use other article numbers and terms; codebook boundary sentences written for adopted laws misfire. | Spurious "answer differs" rows. | Independent blind check per text (verification store); `not_comparable` class; a sample of every "answer differs" row read by the lead before first publication of a law's history. |
| Answers coded under different codebook versions are compared. | Differences caused by our definitions. | `not_comparable` when the question's definition differs between the two codebook versions; or re-code the older text under the current codebook (preferred for back-coding: always the current codebook). |
| "Never applied" for Colorado SB 24-205 is wrong (dates in the repo are in tension, 2.7 A3). | A false public statement about a law. | Standing needs a quoted official source in the row; the label is not used until Section 5 of ch. 131 is read. |
| The link SB 1047 → SB 53 reads as aipolicy's opinion. | Editorial claim. | `basis` shown; "aipolicy grouping" label; owner approval of the wording. |
| A neutral diff still reads as a verdict ("Present → Partly"). | Reported as "aipolicy says the EU weakened…". | No direction words anywhere (test); values use the existing neutral marks; the standing sentence under every comparison (section 7). |
| "No official notice found" about a government that did act. | Complaint from a government; press. | Places listed; required places enforced by the database; a person reads group duties before first publication (3.9); visible correction route; the status never says "missed". |
| A government's response is accepted without an official source. | A false "done". | The response is a lead only; evidence rule in the database. |
| Program search misses notices in PDFs, scans or non-Latin scripts. | Stale "no notice" lines. | Search terms per language in `sd_search_places`; limits 2 and 7; AI pre-reading of leads once AI is on, still approved by a person. |
| Review load exceeds the monthly budget (many laws amended at once; 27-unit duties). | Queue grows, target goes stale. | Carried-forward answers approved by sample; as-of renewals in bulk; group duties added one per release; alert at twice the expected items. |
| Two writers of `lpm_cells` (old paths and the ledger) drift. | A public answer without a ledger row. | Commit-time mirror check; the backfill's final check; `data-release.ts` checks gain a ledger-coverage figure. |
| Fact stored twice (deadlines also in `intel_milestones`, designations also in Governance Implementation). | Contradictions between pages. | Dividing rule 3.1; the calendar reads a view; `evidence_refs` link instead of a copy. |
| First-release AI approval widened to back-coded texts (D1) without the owner's word. | Breach of the delegation. | D1 is asked first; until answered, back-coded answers wait for a person and only Wave A1 and A4 are coded. |
| Storage of monthly texts outside the repo. | A quotation check that cannot be repeated. | `lpm_text_files` with sha256 and the evidence storage; texts included in the data release where the source's terms allow, otherwise hash and address. |

---

## 7. Public wording — all DRAFT, for the owner's approval before any site copy changes

History strip and comparison:

- Stage labels: "Proposal" · "Adopted text" · "Amended text" · "Official consolidated version (a documentation tool; the official journal text is authentic)".
- Standing labels: "Earlier draft of a law that was adopted later" · "Vetoed on [date]. Never law." · "Rejected on [date]. Never law." · "Lapsed on [date]. Never law." · "Withdrawn on [date]. Never law." · "Enacted on [date]; repealed before it applied." · "Bill under consideration. Not law."
- Change marks: "New text" · "Corrected by aipolicy on [date]: [reason]" · "Question redefined (codebook version [n])".
- Page title: "What changed in the text". Lead: "This page compares what two official texts of the same law say, question by question. It shows both answers and both quotations."
- Standing sentence under every comparison: "aipolicy records what each text says. It does not rate a change. Read both quotations to judge."
- Classes: "The answer differs" · "The recorded dates, amounts or lists differ" · "Same answer, different article or words" · "No change found" · "Cannot be compared".
- Correction block: "Corrections by aipolicy. These are changes to our reading of the same text. The law did not change."
- Linked laws: "This law replaced [law]." (stated in the later text) / "aipolicy shows these two together because they deal with the same subject in the same legislature. No official document links them."
- While a new text is being coded: "A newer text of this law exists. It is being coded. The answers shown are for [text version]."
- Method sentence on approval (as far as true on the day): "The first answers for each text were checked by a program and by a second, independent AI reading, under a decision of aipolicy's owner. Every later change is approved by a person at aipolicy."

Duties on the state:

- Section title: "Duties on the state". Lead: "What this law requires the government itself to do, by when, and what official sources show."
- Status lines as in 3.2. Absence line with the list: "No official notice found as of [date]. Places searched: [n] — show list."
- Passed deadline: "The deadline of [date] has passed. No official notice found as of [date]."
- Relative deadline: "[rule as written]. Date computed by aipolicy: [date]."
- Untracked: "Not yet checked by aipolicy."
- Commission-reported: "As reported by the European Commission on [date]."
- Correction link: "Are you the responsible authority? Send us the official notice."
- Cross-law page title: "Deadlines for governments". Tabs: "Due in the next 90 days" · "Deadline passed" · "Done".
- Limits: the ten sentences of 3.10.
- Calendar labels: "Applies to those the law regulates" · "Duty on the government".

Bias Registry: the sentence in section 4, item 7.

Not to be written anywhere: weakened, strengthened, watered down, tightened, stricter, softer; missed, failed, late, non-compliant, in breach; scores, rankings or percentages of "compliance" per government.

---

## 8. What was verified, and what was not

Verified in the repository: the table and trigger definitions cited (migrations 341, 342, 358–364); the store, routes, admin and monthly-step code cited by file and line; the text versions of all 30 coded laws as written in the three integrated release files; the saved texts listed for back-coding; the Colorado facts in the November snapshot and the saved bill pages; the dated state duties quoted from `eu-consol.txt`; the four places and the demo file that count Bias Registry statistics.

Not verified (no live web access was used, and no database was opened):

- The 2021 EU proposal's identifier and date, and SB 1047's veto date: background knowledge only.
- Whether Law & Standards records exist in the database for SB 1047, the 2021 proposal's file, or SB 24-205 with status "repealed" (the method page says so for SB 24-205; the snapshot uses `repealed_or_withdrawn`).
- Whether SB 24-205 applied between 30 June 2026 and SB 26-189's repeal (2.7 A3).
- Which EU state deadlines Regulation (EU) 2026/1744 moved, beyond the sandbox date the release notes.
- The duty counts in 3.9 (program search of saved texts; a full reading will change them).
- The per-text coding cost; the strategy memo could not verify it either.
- The shape of earlier published states in `lpm_cell_history` in the live database: the backfill rule in 2.3 is written from the schema and `store.ts`, and must be run on a copy of the golden database first.

## Built in Phase 4 (7 Dec 2026)
The two kinds of series of this design are stored in `ts_points` and shown as "Over time" on the database and observatory
pages (`site/src/components/dbviz/OverTime.jsx`) only for series with at least 3 monthly points; each chart names its kind,
has a table view and a CSV download; the chart shows the latest 36 months, the table and CSV every month. See
docs/RECORD-VERSIONS.md and docs/MONTHLY-UPDATE.md §9.
