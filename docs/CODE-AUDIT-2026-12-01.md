# Code audit and dead-code cleanup — 1 December 2026

Scope: `site/` (Astro + Preact), `admin/` (Preact, Vite), `api/` (Hono, TypeScript). Records and data were not touched
(`api/data/`, `api/migrations/`, `api/editions/`, the database, `docs/`, `design/`, `site/public/video/`, changelog and
corrections content, `internal/`). Code behind feature flags (`features.json`, `pick()`, `liveWhen`/`hideWhen`, the
prelaunch profile), the news design-preview fixture and the admin demo (`demo-dist`, `demo-*.js`) count as used.

## Method

1. **Import graph.** A reachability walk from every entry point: for `site/`, all of `src/pages/**`,
   `src/middleware.js`, `scripts/**` and `astro.config.mjs`; for `admin/`, `src/main.jsx`, `vite.config.js` (both backend
   aliases and the demo crypto alias) and `scripts/`; for `api/`, `src/server.ts`, `src/worker.ts`, every file named in a
   `package.json` script, `scripts/**`, `test/**` and `vitest.config.ts`. Followed: static and dynamic imports, CSS
   `@import`/`url()`, `import.meta.glob` patterns, `new URL(…)`/`readFileSync` paths and quoted file paths. Every file in
   `src/` not reached was checked by hand.
2. **Name search.** Each candidate's file name and export name was searched in `site/`, `admin/`, `api/` (code, tests,
   scripts), `.github/`, `deploy/` and `netlify.toml`.
3. **Other checks.** `package.json` scripts pointing to missing files (none, apart from `api` `start` → `dist/server.js`,
   which is the build output); `*.bak`/`*.orig`/`*~` files (none); empty folders; unreferenced files in `site/public/`;
   API prompt files (all loaded by name).
4. **Builds after the cleanup** (in a scratch copy, deleted afterwards): site with `PUBLIC_FEATURE_PROFILE=launch` and
   with `prelaunch` (346 pages each), each followed by drop-app-pages, drop-hidden-pages, seo-thin-guard, seo-sitemaps,
   seo-redirects, security-headers, check-no-internal, check-public-build and seo-check (0 errors); app build
   (`PUBLIC_APP=1`, launch) with drop-hidden-pages, app-postbuild, check-no-internal and check-public-build; admin
   `npm run build` and `npm run build:demo`; api `npx tsc --noEmit` and `check-boundaries` (OK). No API file was
   changed, and no test reads the changed site files, so no targeted test run was needed.

## Deleted

| Path | Why it is dead | How verified |
| --- | --- | --- |
| `site/src/components/home/ArchDiagram.jsx` (47 KB) | Old architecture diagram of the Home hero; the Home page no longer imports it. | Not reached from any page; name found only in its own CSS/helper, a `_status` note in `content/architecture.json` and docs. |
| `site/src/components/home/arch.js` (3 KB) | Live-figure helper used only by `ArchDiagram.jsx`. | Only importer was `ArchDiagram.jsx`. |
| `site/src/styles/arch-diagram.css` (17 KB) | Styles of `ArchDiagram.jsx` (`.ad-*` classes), imported only there; never in a build. | Only importer was `ArchDiagram.jsx`; the `.ad` class on `/api-docs/` does not load this file. |
| `site/src/components/HeroCtas.astro` (8 KB) | The two buttons that sat under the old hero diagram; no page or component renders it. Its classes (`hp__get`, `hp__ctas`, `hp__dl`) exist nowhere else. | No import anywhere. |
| `site/src/components/AppBias.jsx` (8 KB) | Old lower block of the app's AI Bias tab. The app's `/registry/` page now shows only the databases (`BiasDatabases app`, owner decision 30 Nov 2026). | No import anywhere; the only mention is the `_status` note in `content/home.json`. |
| `site/src/lib/downloads.js` (3 KB) | Ticket-and-sign-in download flow. Downloads are open without an account since 1 Dec 2026; every download goes through `components/account/DownloadLink.jsx`, a plain link. | No import anywhere (`startDownload`, `rememberDownload`, `pendingDownload` are used nowhere). |
| `site/src/content/visual/` | Empty folder. | `ls`: empty; no reference to `content/visual`. |
| `site/src/content/account/ui.json` → `download.lock`, `download.dialogTitle`, `download.dialogText` | Read by no component, and false today: "Downloads are free with an account" / "Free account" describe the former account-only downloads. The file's own `_truth_fixes` note already listed them as unread and outdated. | No reader in `site/`, `admin/`, `api/`; JSON parses; builds pass. `_truth_fixes` updated to record the removal. |

Total removed: about 86 KB of source (6 files), one empty folder and three outdated JSON strings.

Small comment fix: `site/src/lib/account.js` header no longer points to the deleted `downloads.js`.

## Kept, with the reason

- **`site/src/content/home.json` `page.problem` and `cases`.** Approved copy (named case studies, content rule 6). Its
  `_status` note says `AppBias.jsx` shows them; that component is gone, so nothing renders these keys now. Kept as
  approved copy a page could draw again; the owner decides whether to retire it. The `_status` note was not edited.
- **`site/src/content/architecture.json` keys `diagram`, `layers`, `arms`, `advisory`.** Read only by the deleted
  `ArchDiagram.jsx`; DRAFT wording with no false claim. Other keys (`about`, `status`, `databaseStatus`) are in use.
- **`site/src/content/app-promo.json` `newsletterPath`, `newsletterAria`.** Read only by the deleted `HeroCtas.astro`;
  neutral wording.
- **`site/src/content/account/ui.json` `download.close`, `preparing`, `started`, `failed`, `ready`, `readyTitle`.**
  Unread now, but not false; `download.formats` is in use.
- **`site/public/images/about/valon-hasanaj.jpg` (55 KB).** Not referenced (the About page uses the `.webp` of the same
  size), but it is a public portrait URL that could be linked from outside (press). Owner to decide.
- **`site/public/1ddb49e274619b4f24c1dd7a4f2979e2.txt`** (IndexNow key, docs/LAUNCH-CHECKLIST.md 9.4b) and
  **`site/public/.well-known/security.txt`**: served by URL, not by reference.
- **`api/scripts/codebooks/`** (Python generator and `dump*.mts` helpers): no `package.json` script, but docs name it as
  the way to regenerate `docs/codebooks/`; the `dump*.mts` files write the JSON inputs the Python reads.
- **`api/scripts/final-audit-fixes-2026-11-26.mts`, `incident-audit-patches-2026-11-26.mjs`:** audit records, read by
  `api/test/seed-reproduces-audits.test.ts` and `api/src/jobs/accuracy-audit-2026-11-26.ts`.
- **`api/scripts/admin-click-through.mts`, `backup-load-pglite.mts`, `seed-demo.mts`:** documented operator tools.
- **Feature-flagged previews:** `site/src/lib/news-design-preview.js`, `news-digest-preview.js`, `obs-review-preview.js`,
  `site/src/pages/experiments/preview.astro`, `content/news-design-preview.json`.
- **Everything in `admin/src/`** is reached from `main.jsx` or the demo alias.

## Findings left for others

- **Ten Python wheel files at the repository root** (`click`, `cloudpickle`, `defusedxml`, `joblib`, `nltk`, `pyphen`,
  `regex`, `setuptools`, `textstat`, `tqdm`; 6.3 MB, dated 1 Dec 2026 09:20). Nothing references them and they are not
  installed; they look like leftovers of the plain-language measurement (docs/PLAIN-LANGUAGE-AUDIT.md). Not deleted in
  this audit (outside the three packages); recommend removing them.
- **`api/schema.sql` is missing.** CI runs `npm run schema:snapshot -- --check`, which compares against it
  (`api/scripts/schema-snapshot.mjs`). Regenerate with `npm run schema:snapshot` against a PostgreSQL 17 server.
- Docs still describe the removed components (`docs/WORDING-PACK-HOME-2.md`, `docs/WORDING-PACK-LAUNCH.md`), and the
  `_status` notes of `content/architecture.json` and `content/home.json` mention them. Not edited: docs are records and the
  notes sit next to wording waiting for approval.

## Regulation calendar deleted (owner, 1 Dec 2026)

Owner decision of 1 Dec 2026 (docs/architecture/DECISIONS.md, "Regulation calendar deleted"): the page was empty (none of
the 285 published records has a dated milestone) and was linked in the Hub's menus. Deleted, not hidden. Code and pages
only: no database record, milestone or date was touched.

| Path | What was removed | How verified |
| --- | --- | --- |
| `site/src/pages/intelligence-hub/calendar.astro` | The page `/intelligence-hub/calendar/`. | Not in either build; `grep intelligence-hub/calendar` in `dist/` and `app-dist/` finds only the redirect rule. |
| `site/src/components/hub/ThinPages.jsx` | `Calendar()` and its `VIEWS` entry (the "No dates are recorded yet" panel). `Implementation()` stays. | Only caller was the deleted page. |
| `site/src/components/hub/Directory.jsx` | `Calendar()` (date filters and the month list) and its `VIEWS` entry. | Only caller was `ThinPages.jsx` `Calendar()`. |
| `site/src/content/hub/ui.json` | The Hub menu entries `["calendar", "Calendar"]` and `["calendar", "Calendar of dates"]`, `overview.calendar` (read by no component) and the whole `calendar` block. | `grep T.calendar` and `hub-ui#calendar`: no reader left. |
| `site/src/content/arms/analysis.json` | The `more` entry for the page; "the calendar of dates" taken out of `moreNote`. | Research & Analysis lists five Hub pages instead of six. |
| `site/src/content/plain-words.json` | The "In plain words" box `hub-calendar`. | Its only route was the deleted page. |
| `site/src/content/glossary.json` | `pages["hub-calendar"]` and the two `appearsOn` references (Application date, Entry into force). | `/glossary/` builds; no link to the deleted page. |
| `site/src/components/Header.astro` | `/intelligence-hub/calendar/` in the list of Hub pages that mark the Research & Analysis arm. | — |
| `site/scripts/seo-redirects.mjs` | Added, not removed: `/intelligence-hub/calendar/` → `/intelligence-hub/` (301), like the other retired addresses. | `_redirects` of both builds. |

The sitemap is written from the built pages, so the address left it with the page. The app had no calendar page or link
of its own (the Hub pages are shared); nothing else to remove there.

**Kept, with the reason.** `GET /v1/intel/calendar`, `calendar()` in `api/src/intel/stats.ts`, its OpenAPI line and its
tests: public data, not a page; the same function feeds the Hub overview ("upcoming") and the milestone tables hold the
data the future Deadlines Calendar will read. The Deadlines Calendar of next week's roadmap is a **new build**. The
`.obs-cal*` styles and `CalendarPanel` in `components/arms/obs/Trackers.jsx` belong to the AI Research observatory's
Conference calendar, which operates. Historical mentions in docs (IA review, wording packs, usability reviews) stay as
records of their date.

## Enforcement alerts: search for public offers (owner, 1 Dec 2026)

Searched for any public offer or suggestion of alerts, follows or feeds for the Enforcement tracker: `site/src/content/**`
and components (enforcement pages, dbviz, account, pricing, app, architecture, plain-words, glossary), the follow button
(`components/hub/CountryProfile.jsx`), the account page (`content/account/ui.json`), the API's follow options
(`api/src/routes/account.ts` `/options`: countries, news sections, Hub themes; follow kinds `country` and `topic` only)
and the API description (`api/src/routes/openapi.ts`). **None found**, so nothing was deleted. The account page already
says what the e-mail update covers ("news articles, Intelligence Hub records and Hub developments"). The operating
alerts (news and Hub follow) are unchanged.
