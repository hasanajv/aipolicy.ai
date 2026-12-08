# In numbers and risk profiles (Monday prompt, Phase 8)

## In numbers
- Code: `api/src/modules/numbers/index.ts` (definitions per database and observatory), `api/src/routes/numbers.ts` (`GET /v1/numbers/:key`, `GET /v1/numbers/:key/:chart.csv`), admin `api/src/admin/numbers.ts`, site `site/src/components/dbviz/InNumbers.jsx`, admin `admin/src/pages/intel/InNumbers.jsx`.
- Counted only from published records, when the page opens. Records published under decision P and not yet reviewed by a person are counted; when they are 10% or more of the base, the block says so.
- Percentages only when the base is at least 20 records (MIN_BASE); otherwise counts.
- "Complete back to <date>": from the setting `research.complete_back_to` (per research dataset). Without it the block says research of past years is not complete.
- Each block lists what is not counted and why (no honest source field yet): missed deadlines as such, guidance per year, findings by type, fines by legal basis, remedy outcome share, time to remedy, supplier type.
- Headline figures are also written monthly as `ts_points` (`n_<id>`, kind b) by `countSeries`, so Over time can show them once three months exist.
- Hidden databases (where-to-turn, commitments-tracker, public-procurement while their switch is off) return 404.
- Embeds: `in.<key>.<chart>` (bars, latest only); the embed button shows only when `chartEmbeds` is on (licence waits for owner).

## Risk profiles (A2)
- Code: `api/src/modules/numbers/risk-profiles.ts`, migration 384 (`rp_link_checks`, append-only), CLI `api/src/jobs/risk-profiles.ts`.
- Each risk of the taxonomy is followed through seven steps: harm (Incident Map), developer thresholds (Frontier AI & Commitments), rules (Law & Standards), applied (Rules in Practice), testing (Evaluation & Audit), enforcement (Enforcement & Litigation), remedy (AI Remedy). Links are candidates from the risk lens plus a keyword rule over published records.
- Gate before a profile is shown: at least two chain steps with records, at least 20% of its links checked, error rate of checked links under 10%. Links marked wrong or unclear are left out.
- Gap summary: only over jurisdictions covered by every database in the chain (coverage cells); others are "not covered", never "no law".
- Workflow: `npm run risk-profiles -- status`, `-- sample <file>` (sample for the checker), `-- import <file> "<checker>"`, `-- live` (writes `site/src/content/risk-profiles-live.json`; the `riskProfiles` switch turns on by itself when it lists a risk). No profile is live yet.
- Monthly points: `rp_<risk>_<all|harm|thr|rules|appl|test|enf|rem>` in series `risk-profiles` (not a public series by itself).
