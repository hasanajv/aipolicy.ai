# Follow the big debates (Phase 10)

> **Removed on 8 Dec 2026 (owner decision 15).** Phase 10 (Bills step by step, Compare proposals, Where the debates stand; the key texts with them) stayed below the publication bar of decision 14 after the deep research (`api/data/research-2026-12/adjudication/section-bar-final.txt`) and was removed permanently from the website, the app, the film and the public API (`/v1/...` answers 410 Gone). Its records are kept in the internal database, unpublished with the reason "section removed (owner decision 15)" (`api/scripts/section-removal-2026-12-08.mts`); nothing was deleted. Old addresses forward (`docs/REDIRECTS-2026-12.md`). It comes back only when it meets the bar, as a new release with a Changelog entry. The text below describes the removed feature and is kept for the record.

> **Code removed on 9 Dec 2026.** The module, its importer (`debates:import`, `debates:live`), the admin screen `#/debates`, the monthly step `bill-stages` and the Law & Standards figures "bills by stage" are gone. The records stay in `p10_items` / `p10_history` (never deleted, every version kept, unpublished with the reason). The commands below no longer exist.

What the public sees, where it comes from, and how it is kept up to date.

## Pages
| Page | Path | Switch |
|---|---|---|
| Bills step by step (list and one page per bill) | `/intelligence-hub/law-and-standards/bills/` | `billsStepByStep` (on when a bill is published) |
| Compare proposals (table, CSV, key-text cards) | `/intelligence-hub/law-and-standards/compare-proposals/` | `compareProposals` (on when a row is published) |
| Where the debates stand | `/observatories/policy-pipeline/debates/` | `debatePages` (on when 4 debates are complete and passed the balance check) |
| Commitments "Due soon" | on the Commitments Tracker | `commitmentsTracker` (off) |

## Data
- Research files: `api/data/research-2026-12/phase10/*.jsonl`, gate results in `CHECK.md`.
- Store: `p10_items` (versions) and `p10_history` (dated changes), migration 383. Never deleted.
- `cd api && npm run debates:import [-- --dry-run]` imports the files (idempotent; new version only on change).
- `npm run debates:live [-- --from-files]` writes `site/src/content/debates-live.json` and the small
  `debates-switch.json` index the switches read.
- API: `/v1/debates/bills`, `/bills/:slug`, `/compare`, `/compare.csv`, `/key-texts`, `/pages`;
  `/v1/commitments-tracker/due-soon`; embed `/v1/embeds/page/compare-proposals`.
- Admin: Bills, compare proposals, debates (review) — Accept, Unpublish (reason), Publish a held item (reason, after a
  person's review), Record balance check, Re-check bill stages.

## Rules
- Decision P: only check passed or not sampled, in a file that passed the gate. Label "Not yet reviewed by a person".
- Official sources only for stages; a draft never introduced is not a bill.
- Compare: never "Not addressed" for a part not read; no score, no rank; rows by date.
- Debates: named organisations and office-holders only, their own words, at most two sentences, ordered by date;
  a balance check before the pages appear. aipolicy takes no side.
- Key texts: the original text is the authority; every figure checked.

## Monthly
The `bill-stages` step of the monthly update re-checks unfinished bills from their status files. The research run
(docs/prompts/MONTHLY-RESEARCH.md, Phase 10) starts with the Commitments "Due soon" list, then bills, comparison cells,
debates and key texts.
