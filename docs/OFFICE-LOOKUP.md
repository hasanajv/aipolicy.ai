# Look up a public office (working name)

Monday prompt of 7 Dec 2026, Phase 9 A. Decisions: `docs/architecture/DECISIONS.md` (8 Dec 2026). Wording:
`site/src/content/office-lookup.json`, listed in `docs/WORDING-PACK-MONDAY.md` "Phase 9" (decision P).

## What it does
Someone types the name of a public office (any language, with or without accents, an abbreviation, a typo or part of the
name) or browses by country. The office page shows: the systems it has published in the Global Algorithm Register, a note
on what this does and does not tell you, the rights and complaint routes from Where to turn (or "not yet checked"), the
office's official contact page, a letter to ask the office about its systems (filled and printed in the browser, never
sent) and "How we know this". It answers only from published records and says plainly when something is missing.

## Where it lives
- API: `api/src/algorithms/office-lookup/` (build, read, live, templates, monthly), `api/src/routes/office-lookup.ts`
  (404 until live), `api/src/admin/office-lookup.ts`, job `api/src/jobs/office-lookup.ts`, migration 382.
- Letter templates: `api/data/office-lookup/letter-templates.json` (EU 27 and EU institutions, UK, Norway, Swiss federal
  and cantons; all offline until Fable's checks pass: `docs/LETTER-TEMPLATES-REVIEW.md`).
- Site: `/public-offices/` and `/public-offices/<PO-id>/`, `src/components/office-lookup/`, `src/lib/office-search.js`,
  `src/lib/office-letter.js`; entries in the header, phone menu, home, app home and the Algorithm Register page.
- Admin: Global Algorithm Register → "Public offices and chart embeds" (`#/office-lookup`): threshold, institutions
  (edit, logged), name merges, coverage notes (dated checks), letter templates, chart embed loads.

## Commands (from `api/`)
- `npm run office-lookup -- build` rebuilds the index and coverage notes; `templates` loads the letter texts;
  `check` runs the link check and law-change flags; `merges-export <file>` / `merges-import <file>` for Fable's check.
- `npm run office-lookup:live` writes `site/src/content/office-lookup-live.json` (empty until the threshold is met).

## Going live
The switch `officeLookup` turns on only when the live file lists countries: at least 10 countries with offices and
published Where to turn routes, every automatic merge checked, error rate under 2%. Until then nothing is public.

## Monthly
The monthly update step `office-lookup` (after the register refresh) rebuilds the index, checks links, flags templates
whose law page changed (they go to "being re-checked") and writes the series `office-lookup` (offices, systems) to
`ts_points`. Then run `npm run office-lookup:live` and rebuild the site.
