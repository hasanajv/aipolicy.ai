# Charts others can embed

Monday prompt of 7 Dec 2026, Phase 9 B. Decisions: `docs/architecture/DECISIONS.md` (8 Dec 2026).

- **Embed button** under every "Over time" chart (`site/src/components/embeds/EmbedButton.jsx`): fixed (this edition,
  only for frozen series, kind b) or latest; the iframe code; PNG and SVG downloads; the credit line.
- **Embed page** `/embed/<chart-id>/` is rendered by the API (`/v1/embeds/page/:id`, `api/src/modules/embeds/page.ts`):
  chart, title, what it counts, data date, credit, link back, a table view, no JavaScript, from 300 px, light and dark.
  A chart that is no longer published says so with a link back. Chart ids: `ot.<dataset>.<measure>.<a|b>[.<CUR>]`.
- **Framing:** only `/embed/` may be framed (`frame-ancestors *`, no X-Frame-Options); the rest of the site keeps DENY. A
  test checks the headers. No cookies are set.
- **Counting:** each load of a published chart adds one to `emb_loads` (chart, site from the Referer, month). Admin:
  Global Algorithm Register → "Public offices and chart embeds" → Chart embeds.
- **Netlify:** `scripts/seo-redirects.mjs` adds `/embed/*  <api>/v1/embeds/page/:splat  200!` when `chartEmbeds` is on and
  `PUBLIC_API_BASE` is https.
- **"Use our charts"** page: `/use-our-charts/` (wording `site/src/content/embeds.json`).
- **Switch:** `chartEmbeds` is on since 8 Dec 2026 (owner decision 2): `EMBED_LICENCE` = "CC BY 4.0" in
  `api/src/modules/embeds/index.ts` and `licence` in `embeds.json`; credit line "Source: AIPolicy (aipolicy.ai), <database>,
  data as of <date>, CC BY 4.0".
