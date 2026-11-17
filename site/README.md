# aipolicy.ai — site

Astro build of the public site, recreated from the design references in `../pages/`.
Read `../CLAUDE.md` (content rules) before changing any copy.

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # static build to dist/, then checks that nothing from ../internal leaked in
npm run preview   # serve dist/
```

## Layout

| Path | What it is |
| --- | --- |
| `src/layouts/BaseLayout.astro` | `<head>`, skip link, header, `<main id="main">`, footer, reading-progress bar, cookie notice |
| `src/components/Header.astro` | Global header: the five pillars, About and Advisory, search, account, "Report AI bias". Disclosure menu ≤ 1120px (focus moves in and stays in, Esc closes, page behind is `inert`). Items: `src/content/navigation.json` |
| `src/components/Footer.astro` | Global footer. Last column = newsletter, or a page's `footer-status` slot (Alignment) |
| `src/components/home/*`, `src/content/home-web.json`, `src/styles/home.css` | Website home: pillar sequence, live blocks, case studies |
| `src/styles/page-hero.css` | Shared page hero and buttons (see `../docs/DESIGN-SYSTEM.md`) |
| `src/components/ArmPage.jsx` | Shared arm-page template (Registry, Research, Intelligence Hub, Advisory) |
| `src/components/Logo.astro` / `Logo.jsx` | Code-drawn wordmark (geometry in `src/lib/logo.js`) |
| `src/components/*Page.jsx`, `ReportBiasForm.jsx`, `HubSearch.jsx` | Preact islands for the interactive pages |
| `src/content/*.json` | All lists and data lifted from the references (cases, arms, ledger, threads, changelog entries, form options, navigation…) |
| `src/styles/global.css` | Tokens, focus outlines, skip link, reduced-motion and print rules |
| `src/styles/hover.css` | `:hover` states from the references (they style inline elements, so they use `!important`) |
| `scripts/check-no-internal.mjs` | Fails the build if `internal/` material appears in `dist/` |

Static pages are plain `.astro`. Interactive pages hydrate a Preact island whose class mirrors the
reference's `Component` (same state and `renderVals`), so behaviour matches the design files.

## Forms and the backend

The forms talk to the API in `../api` **only when the site is built with `PUBLIC_API_BASE`**:

```bash
PUBLIC_API_BASE=https://api.aipolicy.ai npm run build
```

Without it, Report Bias, Contact and the newsletter stay front-end only, as in the design references.
Reader accounts are free and passwordless: `/auth/` sends a sign-in link by e-mail, `/account/` holds saved items, followed countries and topics, and e-mail updates (API: `/v1/account`). Two small pages exist for the backend: `/registry/delete/` (delete a
report with its reference ID) and `/newsletter/confirm/` (double opt-in). Their wording, and all error
messages, are in `src/content/system-messages.json` and are a **draft awaiting approval**.

## Security, privacy, SEO

- Fonts are self-hosted (`@fontsource`); no request goes to Google.
- `npm run build` writes `dist/_headers` (Netlify / Cloudflare Pages): a strict Content-Security-Policy with
  hashes for Astro's inline scripts, HSTS, frame and permission restrictions. Set `PUBLIC_API_BASE` at build
  time so the API origin is allowed.
- `sitemap-index.xml`, `robots.txt`, canonical URLs and `/.well-known/security.txt` are generated.

## internal/

Never import, copy or link anything from `../internal/`. `npm run build` fails if its file names
or the `.dc.html` reference URLs show up in `dist/`.
