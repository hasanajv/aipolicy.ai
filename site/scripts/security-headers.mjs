// Writes dist/_headers (Netlify / Cloudflare Pages format) with a strict Content-Security-Policy.
// Inline <script> blocks emitted by Astro are allowed by their SHA-256 hash, so no 'unsafe-inline' for scripts.
// Inline style attributes are part of the design, so style-src keeps 'unsafe-inline' (styles cannot run code).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
// Same values Astro used for the build: the command line first, then .env.production.
const fileEnv = loadEnv('production', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'PUBLIC_');
const apiBase = process.env.PUBLIC_API_BASE ?? fileEnv.PUBLIC_API_BASE;
const apiOrigin = apiBase && apiBase !== 'same-origin' ? new URL(apiBase).origin : '';
const captchaOrigin = (process.env.PUBLIC_TURNSTILE_SITE_KEY ?? fileEnv.PUBLIC_TURNSTILE_SITE_KEY) ? 'https://challenges.cloudflare.com' : '';

const hashes = new Set();
const walk = (d) => fs.readdirSync(d).forEach((n) => {
  const p = path.join(d, n);
  if (fs.statSync(p).isDirectory()) return walk(p);
  if (!n.endsWith('.html')) return;
  const html = fs.readFileSync(p, 'utf8');
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*\btype="application\/(?:ld\+)?json")[^>]*>([\s\S]*?)<\/script>/g)) {
    if (!m[1].trim()) continue;
    hashes.add(`'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  }
});
walk(dist);

const csp = [
  "default-src 'self'",
  `script-src 'self' ${[...hashes].join(' ')} ${captchaOrigin}`.trim(),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  `connect-src 'self' ${apiOrigin} ${captchaOrigin}`.trim(),
  `frame-src ${captchaOrigin || "'none'"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

const headers = `/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin
  X-Frame-Options: DENY

/_astro/*
  Cache-Control: public, max-age=31536000, immutable

/report-bias/*
  Cache-Control: no-store

/.well-known/apple-app-site-association
  Content-Type: application/json

/app-update/*
  Access-Control-Allow-Origin: *
  Cache-Control: no-cache
`;
fs.writeFileSync(path.join(dist, '_headers'), headers);
console.log(`✓ _headers written (${hashes.size} inline script hashes)`);
