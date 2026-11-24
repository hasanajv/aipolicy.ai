// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import apiDocs from './src/content/api-docs.json' with { type: 'json' };

// The site lives in site/ and only ever reads from site/src and site/public.
// ../internal is never imported, copied or served (see scripts/check-no-internal.mjs).
// Sitemap: record pages (their address carries an id) stay out. /api-docs/ joins the sitemap only once
// content/api-docs.json listing.listed is true (owner decision B11, 24 Nov 2026: listed once info@aipolicy.ai works).
const API_DOCS_UNLISTED = apiDocs.listing?.listed !== true;
export default defineConfig({
  site: 'https://aipolicy.ai',
  trailingSlash: 'always',
  integrations: [preact(), sitemap({ filter: (page) => !/\/(auth|account|search|research\/output|404|registry\/delete|newsletter\/confirm|newsletter\/unsubscribe|newsletter\/preferences|newsletter\/edition|newsroom|newsroom\/story|news\/(search|bookmarks|article)|report-bias\/status|app|get-app|experiments|intelligence-hub\/(record|search|institution|sector|profiles\/(country|organisation|sector))|registry\/incident-map\/case|enforcement\/record|procurement\/record|impact-assessments\/record|evaluations\/record|standards-implementation\/record|accountability\/record|governance-implementation\/(indicator|jurisdiction)|corrections\/record)\//.test(page) && !(API_DOCS_UNLISTED && /\/api-docs\//.test(page)) })],
  vite: {
    server: { fs: { strict: true, deny: ['../internal/**', '**/internal/**'] } },
  },
});
