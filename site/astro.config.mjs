// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

// The site lives in site/ and only ever reads from site/src and site/public.
// ../internal is never imported, copied or served (see scripts/check-no-internal.mjs).
// Sitemaps: written after the build by scripts/seo-sitemaps.mjs from the built HTML (docs/SEO-ARCHITECTURE.md §2.5): a
// page is listed only if it has no noindex, its canonical is its own address and robots.txt does not close it. Record
// pages (?id=), private pages and /api-docs/ until content/api-docs.json listing.listed is true (owner decision B11) are
// noindex in their own files, so they stay out without a list here.
export default defineConfig({
  site: 'https://aipolicy.ai',
  trailingSlash: 'always',
  integrations: [preact()],
  vite: {
    server: { fs: { strict: true, deny: ['../internal/**', '**/internal/**'] } },
  },
});
