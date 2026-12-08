# aipolicy AI Accountability Index: how it runs

Monday prompt of 7 Dec 2026, Phase 6. The method (units, indicators with their coding rules, threshold, aggregation,
robustness) is `docs/INDEX-METHOD.md`; this file is how the index is computed, reviewed, published and corrected.

## Status on 7 Dec 2026
- **Built, hidden.** The public pages exist but are switched off: `site/src/content/features.json` → `accountabilityIndex`
  is on only while `site/src/content/accountability-index-live.json` lists a published edition (`onWhenData`). It lists none.
- **Waiting for the owner (ASK, once):** the first public edition is published only on the owner's OK, after reading the
  method, the scored jurisdictions, the top and bottom five with their evidence and the robustness results in
  admin → Research → AI Accountability Index. Listed under "Waiting for owner" in `MONDAY-PROGRESS.md`.
- Under the switches of 7 Dec 2026 few jurisdictions can be scored: Duties on the state, Where to turn and the Public AI
  Procurement Database are not public yet, so their indicators are "not recorded". The threshold is not lowered.

- **Phase 6 check applied (8 Dec 2026, Phase 8):** coding fixes 1–7, 9–11, 13, 15–18, 21 are in the code (see
  `docs/checks/PHASE6-CHECK.md`); "no evidence found" is not recorded until the owner decides (`NO_EVIDENCE_COUNTS_AS_ZERO`);
  withholding an edition no longer deletes its `ts_points` months; each edition lists, per source, rows returned, used and
  dropped (`source_report`). The owner questions (no evidence = 0?, EU laws for member states?, US state actions for the US?)
  are under "Waiting for owner".

## Pieces
| Piece | Where |
|---|---|
| Tables `aai_editions`, `aai_settings`, `aai_challenges`, `aai_corrections` (no delete; published editions never change) | `api/migrations/381_accountability_index.sql` |
| Indicators, coding rules, sources and their public gates | `api/src/modules/accountability-index/indicators.ts` |
| Scoring, threshold, ranks, robustness, Cronbach's alpha | `api/src/modules/accountability-index/compute.ts` |
| Editions: compute, diff ("what changed and why"), publish, withhold, `ts_points`, challenges, CSV/Excel | `api/src/modules/accountability-index/edition.ts` |
| Public API `/v1/accountability-index` (`/`, `/editions`, `/corrections`, `/unit/:code`, `/download.csv`, `/download.xlsx`: 404 `not_published` until an edition is published; `/method` always) | `api/src/routes/accountability-index.ts` |
| Admin API `/admin/api/accountability-index` (area Research/experiments; publish and withhold: owner only) | `api/src/admin/accountability-index.ts` |
| Admin screen Research → AI Accountability Index; demo data (invented jurisdictions XA–XF, marked "(sample)") | `admin/src/pages/lab/AccountabilityIndex.jsx`, `admin/src/demo-accountability-index.js` |
| Website and app pages `/research/index/`, `/research/index/jurisdiction/?j=XX`, `/research/index/method/`; featured first item on Research & Analysis | `site/src/pages/research/index/`, `site/src/components/accountability-index/` |
| Wording (name and question approved; the rest new under decision P) | `site/src/content/accountability-index.json`, `docs/WORDING-PACK-MONDAY.md` "Phase 6" |
| "Challenge a score" contact topic (behind the same switch) | `site/src/components/ContactPage.jsx`, `api/src/routes/contact.ts` |
| Tests | `api/test/accountability-index.test.ts` |

## Monthly
1. **Monthly update run** (`api/src/jobs/monthly-update.ts`, step `accountability-index`, after the time series): computes a
   **draft** edition from what is published, so the owner sees the coming scores before approving.
2. **Owner approves the update** (`monthly-update-approve.ts`): the index is recomputed from the records as approved and
   saved as a dated, versioned edition. Before the first public edition it stays a draft. After it, with
   `aai_settings.auto_publish` on, it is **published at once under decision P** and its scores go into `ts_points`
   (series `accountability-index`). The approve outcome records `index_edition`, `index_published` or `index_error`; an
   index failure never blocks the update.
3. The owner can **withhold** any edition (reason required): it is kept, never shown, and its points leave the series;
   the previous published edition stays public.
4. After a publish: `cd api && npm run accountability-index:live` (writes `site/src/content/accountability-index-live.json`
   from the published editions), then rebuild the website and app. The first time, this switches the pages on.
5. `docs/prompts/MONTHLY-RESEARCH.md` §3 step 1: at the end of each research run, recompute and research the indicators that
   keep jurisdictions "not yet scored", closest to the threshold first.

By hand: `cd api && npm run accountability-index:compute` computes a draft edition now (also the admin button "Compute a
draft now").

## First public edition (ASK)
Admin → Research → AI Accountability Index: read the coverage table, the top and bottom five with their evidence, the
robustness section and the sources not used; read `/research/index/method/` text (or `docs/INDEX-METHOD.md`). Then
"Publish this month's index", tick the OK box. Only a super administrator can; the server refuses the first publish
without `owner_ok: true` and records who and when in `aai_settings`. Then step 4 above.

## Challenges and corrections
- Contact form topic "Challenge a score (AI Accountability Index)" (shown only while the index is public; a jurisdiction
  page links to it with the jurisdiction filled in). The API logs the challenge in `aai_challenges` (jurisdiction and
  message only; the sender's details stay in Enquiries).
- Admin decides: rejected (note) or accepted (note + public correction text). An accepted challenge is listed publicly
  with its date; the record itself is corrected in its own database, and the next edition recomputes and lists the change.
- Firewall: Advisory never advises a government on its own score (stated on the method page).
