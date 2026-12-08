import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { fileURLToPath } from 'node:url';
import { publicSwitches } from './scripts/public-switches.mjs';

// Real build talks to the API at /admin/api. The demo build (npm run build:demo) swaps in an in-browser
// backend with sample data, so the panel can be previewed without a server. Nothing in the demo is saved.
const demo = process.env.VITE_DEMO === '1';

export default defineConfig({
  base: './',
  plugins: [preact()],
  resolve: { alias: { 'backend': fileURLToPath(new URL(demo ? './src/backend-demo.js' : './src/backend-http.js', import.meta.url)),
    // Demo only: the study engine's two crypto calls run in the browser, so the demo can show a real respondent preview.
    ...(demo ? { 'node:crypto': fileURLToPath(new URL('./src/demo-crypto.js', import.meta.url)) } : {}) } },
  // Demo only: the real on/off state of the public website's features, read from site/src/content at build time.
  define: { __PUBLIC_SWITCHES__: JSON.stringify(demo ? publicSwitches() : null) },
  build: { outDir: demo ? 'demo-dist' : 'dist', assetsDir: 'assets', sourcemap: false },
  server: { port: 5180, proxy: { '/admin/api': 'http://localhost:8787' } },
});
