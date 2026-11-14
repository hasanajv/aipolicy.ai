// @ts-check
// Build used only for the shareable preview (flat files: about.html, registry.html …).
// Production builds use astro.config.mjs.
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
export default defineConfig({
  integrations: [preact()],
  build: { format: 'file' },
  outDir: './preview-dist',
});
