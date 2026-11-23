// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';

// The site lives in site/ and only ever reads from site/src and site/public.
// ../internal is never imported, copied or served (see scripts/check-no-internal.mjs).
export default defineConfig({
  site: 'https://aipolicy.ai',
  trailingSlash: 'always',
  integrations: [preact(), sitemap({ filter: (page) => !/\/(auth|account|search|research\/output|404|registry\/delete|newsletter\/confirm|newsletter\/unsubscribe|newsletter\/preferences|newsletter\/edition|newsroom|newsroom\/story|news\/(search|bookmarks|article)|report-bias\/status|app|get-app|experiments|intelligence-hub\/(record|search|institution|sector|profiles)|registry\/incident-map\/case|enforcement\/record|procurement\/record|impact-assessments\/record|evaluations\/record|standards-implementation\/record|accountability\/record|governance-implementation\/(indicator|jurisdiction)|api-docs|corrections)\//.test(page) })],
  vite: {
    server: { fs: { strict: true, deny: ['../internal/**', '**/internal/**'] } },
  },
});
