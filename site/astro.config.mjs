// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';

// The site lives in site/ and only ever reads from site/src and site/public.
// ../internal is never imported, copied or served (see scripts/check-no-internal.mjs).
export default defineConfig({
  site: 'https://aipolicy.ai',
  trailingSlash: 'always',
  integrations: [preact(), sitemap({ filter: (page) => !/\/(auth|404|registry\/delete|newsletter\/confirm|newsletter\/unsubscribe|newsroom\/story|report-bias\/v2|app|get-app|experiments)\//.test(page) })],
  vite: {
    server: { fs: { strict: true, deny: ['../internal/**', '**/internal/**'] } },
  },
});
