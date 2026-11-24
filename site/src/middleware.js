// Brand name in page text (owner brand rule, 24 Nov 2026): the static site is rendered at build time, so this runs
// once per page during `astro build` (and on each request in `astro dev`), never in the visitor's browser. It styles
// the word "aipolicy" in the text that .astro pages render (much of it from content json): "ai" in the brand red,
// "policy" in ink. Titles, meta, attributes, scripts, code and hydrated Preact islands are left alone (islands use
// brandify() from components/Brand.jsx). See lib/brand.js.
import { defineMiddleware } from 'astro:middleware';
import { brandHtml } from './lib/brand.js';

export const onRequest = defineMiddleware(async (_ctx, next) => {
  const res = await next();
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  const html = await res.text();
  return new Response(brandHtml(html), { status: res.status, statusText: res.statusText, headers: res.headers });
});
