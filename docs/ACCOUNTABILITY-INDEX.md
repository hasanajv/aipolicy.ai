# aipolicy AI Accountability Index: how it runs

Monday prompt of 7 Dec 2026, Phase 6. The method (units, indicators with their coding rules, threshold, aggregation,
robustness) is `docs/INDEX-METHOD.md`; this file is how the index is computed, reviewed, published and corrected.

## Status on 8 Dec 2026
- **On and published.** The first edition (2026-12, version 1, method 1.1) was computed on the preview database and
  published on 8 Dec 2026 under the owner's decision 1 of 8 Dec 2026 ("compute the first edition and publish it; no
  further OK is needed"; `docs/prompts/OWNER-DECISIONS-2026-12-08.md`). `accountability-index-live.json` lists it, so
  `features.json` → `accountabilityIndex` is on in the website and the app.
- **Result: 49 jurisdictions with at least one value (45 countries incl. the EU, 4 US states), 0 scored.** No jurisdiction
  reaches 80% in every pillar; the threshold is not lowered. The pages show every jurisdiction with "not enough evidence to
  score yet" and how many indicators are recorded (closest: Italy and the Netherlands, 16 of 28). Nothing is filled in.
- Duties on the state are public (switch on) and count for P1–P4 (Phase 6 check, finding 19: the earlier sentence that
  they were not public is no longer true). Where to turn and the Public AI Procurement Database give no values yet.
- **Rules of version 1.1** (owner decisions and Phase 6 check findings 8, 12, 14, 20, 22, 23): see `docs/INDEX-METHOD.md` §3.
- **Records corrected (finding 23, 8 Dec 2026):** EN-11B6A1D8 (Texas AG press release: typed as an announcement, "official
  decision" cleared, jurisdiction Texas), EN-2A4534BD (EEOC press release: typed as an announcement, "official decision"
  cleared), EN-B45C6608 (judgment linked as a CYRILLA copy: "official decision" cleared until the Kenya Law copy is linked).
  Each change is in the record's history (`obs_changes`, versions); nothing was deleted.

## Monthly research list (findings 20, 22, 29)
Jurisdictions with a value per indicator in the first edition: R1 36, R2 31, R3 36, R4 31, R5 31; P1 28, P2 3, P3 3, P4 3,
P5 0; V1 18, V2 3, V3 3, V4 0, V5 0; T1 3, T2 4, T3 0, T4 0; E1 11, E2 12, E3 6, E4 35, E5 15; D1 0, D2 4, D4 0, D5 0.
To research each month, in this order:
1. Governance Implementation observations with an official source for the indicators with no value: GOV-STD-01 (P5),
   GOV-PRC-02 (V4), GOV-PST-02 (V5), GOV-RES-02 (T3), GOV-IND-01 (T4), GOV-CMP-02 (D1), GOV-CMP-03 (D4), GOV-IND-03 (D5);
   then GOV-IAS-03 (V3) and GOV-IND-02 (T1). Only GOV-REG-01 has confirmed observations today.
2. Where to turn routes (D1) and Public AI Procurement records (V4) once their public pages are live.
3. Quotes for the first source of Remedy, Evaluation and Impact Assessment records (evidence shows "no quote recorded").
4. The Kenya Law (official) address of the judgment in EN-B45C6608, and the consent decree of EN-2A4534BD.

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
