// Admin click-through (finishing package item 6, 24 Nov 2026): signs in as each of the seven roles on a seeded test
// server and visits every screen of the admin panel, then visits the demo build fully.
//
//   cd admin && npx vite build --outDir <scratch>/admin && VITE_DEMO=1 npx vite build --outDir <scratch>/demo
//   cd api && npx tsx scripts/admin-click-through.mts --admin <scratch>/admin [--demo <scratch>/demo] [--shots <dir>]
//
// The test server is in this process: an in-memory PGlite database (migrated, AI paused), seven staff accounts — one per
// role — with a signed-in session each, a few rows so lists are not all empty, and the built admin panel at /admin. It
// opens no port other than an ephemeral one on 127.0.0.1 and touches no other server or database.
//
// For every role and every screen in ROUTES the script checks:
//   * a screen the role may open (permissions.ts, via the area map) shows no page error, no "This page could not be
//     shown", no "Not part of your role", no "Page not found", and no admin API answer of 500 or more;
//   * a screen the role may not open shows "Not part of your role" and the menu has no link to it;
//   * every link in the menu leads to a screen the role may open (nothing is offered that would be refused);
//   * no horizontal overflow at 1440 px (and, for the Super Administrator, at 1024 and 390 px).
// Old addresses (#/newsroom, #/desk, #/briefings, #/workspaces/<id>) must land on their new screens.
// The demo build: signs in as the demo Super Administrator ("Valon Hasanaj"), checks the demo bar, visits every route.
// Chrome: CHROME_PATH, else /usr/bin/google-chrome, else Playwright's own. Exit code 1 on any failure.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { chromium, type Page, type Browser } from 'playwright-core';
import { openPglite, wrapPglite } from '../src/db-pglite.ts';
import { migrate } from '../src/migrate.ts';
import { loadConfig } from '../src/config.ts';
import { createApp } from '../src/app.ts';
import { hmac } from '../src/crypto.ts';
import { ensureAiControl } from '../src/ai/control.ts';
import { ROLES, ROLE_INFO, capabilitiesOf, type Role } from '../src/admin/permissions.ts';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const adminDir = arg('--admin'), demoDir = arg('--demo'), shots = arg('--shots');
if (!adminDir || !fs.existsSync(path.join(adminDir, 'index.html'))) { console.error('Usage: --admin <built admin folder> [--demo <built demo folder>] [--shots <dir>]'); process.exit(2); }

// ------------------------------------------------------------------ every screen, with the guard main.jsx applies
type Need = string | ((caps: string[]) => boolean);
const area = (a: string): Need => a;
const OBS = ['enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability'];
const HUB = ['overview', 'verify', 'verification', 'law-review', 'legal-status', 'records', 'documents', 'crawler', 'monthly', 'register', 'register-codes', 'archive', 'sources', 'countries', 'external', 'directory', 'briefings', 'ai', 'analytics', 'audit'];
const NEWS = ['dashboard', 'control', 'candidates', 'dataset-updates', 'articles', 'calendar', 'images', 'sources', 'prompts', 'costs', 'settings'];
const both = (a: string, b: string): Need => (caps) => caps.includes(`${a}:view`) && caps.includes(`${b}:view`);
// 25 Nov 2026: every database has the same tabs, in this order (admin/src/databases.js); the Bias Registry its own sections.
const ALL_TABS = ['approvals', 'updates', 'rejected', 'sources', 'fields', 'settings', 'downloads'];
const REGISTRY_TABS = ['incoming', 'review', 'approved', 'closed', 'messages', 'public'];
/** [database, its area, its tabs besides Overview] — as admin/src/databases.js. */
const DBW: [string, string, string[]][] = [
  ['bias-registry', 'reports', ['downloads', 'settings']],
  ['incident-map', 'incidents', ALL_TABS], ['law-and-standards', 'hub', ALL_TABS], ['algorithm-register', 'hub', ALL_TABS],
  ...OBS.map((o): [string, string, string[]] => [o, 'observatories', ALL_TABS]), ['governance-implementation', 'observatories', ALL_TABS],
];
const SAMPLE_DRAFT = '5a1e0000-0000-4000-8000-000000000001';   // the demo's sample draft; the test server seeds one with the same id
export const ROUTES: [string, Need][] = [
  ['/', area('dashboard')], ['/cost-control', area('finance')], ['/agents', area('automation')], ['/agents/news.write', area('automation')], ['/update-approvals', area('dashboard')], ['/knowledge-engine', area('sources')], ['/search', area('dashboard')], ['/review', area('dashboard')], ['/corrections', area('dashboard')], ['/account', area('dashboard')],
  ['/reports', area('reports')], ['/reports-overview', area('reports')], ['/inbox', area('reports')], ['/registry-public', area('reports')],
  ['/incident-map', area('incidents')], ['/incident-map/cases', area('incidents')], ['/incident-map/candidates', area('incidents')], ['/incident-map/feeds', area('incidents')],
  ['/observatory', area('observatories')], ...OBS.flatMap((s): [string, Need][] => [[`/observatory/${s}`, area('observatories')], [`/observatory/${s}/sources`, area('observatories')]]),
  ['/governance', (caps) => caps.includes('observatories:view') || caps.includes('observatories:approve_indicators')],
  ...HUB.map((s): [string, Need] => [`/hub/${s}`, area('hub')]), ['/register-systems', area('hub')],
  ...NEWS.map((s): [string, Need] => [`/aipolicy-news/${s}`, area('news')]),
  ['/newsletter/dashboard', area('newsletter')], ['/newsletter/subscribers', area('subscribers')], ['/newsletter/settings', area('newsletter')], ['/newsletter/deliverability', area('newsletter')],
  ['/experiments', area('experiments')], ['/research-outputs', area('experiments')], ['/research', area('research')],
  ['/engagements', area('advisory')], ['/firewall', area('firewall')], ['/enquiries', area('enquiries')],
  ['/audience', area('audience')], ['/readers', area('audience')], ['/api-access', area('config')],
  ['/team', area('team')], ['/config', area('config')], ['/automation', area('automation')], ['/ai-tasks', area('automation')], ['/research-assistant', area('automation')],
  ['/jobs', area('jobs')], ['/databases', area('automation')], ['/monthly-update', area('automation')], ['/system-health', area('health')], ['/activity', area('activity')],
  ['/workspaces', area('datasets')], ['/sources', area('sources')], ['/source-health', area('sources')], ['/entities', area('sources')], ['/entity-review', area('sources')],
  ['/duplicates', area('sources')], ['/relationships', area('sources')], ['/changes', area('sources')], ['/evidence', area('sources')], ['/source-suggestions', area('sources')],
  ['/datasets', area('datasets')], ['/data-quality', area('datasets')], ['/search-synonyms', area('datasets')], ['/coverage', area('coverage')],
  // 25 Nov 2026: one workspace per database (admin/src/databases.js) and Research drafts
  ...DBW.flatMap(([id, a, tabs]): [string, Need][] => [[`/db/${id}`, both('datasets', a)], ...tabs.map((t): [string, Need] => [`/db/${id}/${t}`, both(t === 'sources' ? 'sources' : 'datasets', a)])]),
  ...REGISTRY_TABS.map((t): [string, Need] => [`/db/bias-registry/${t}`, area('reports')]),
  ['/platform', area('dashboard')], ['/app', area('config')],
  ['/research-drafts', area('experiments')], [`/research-drafts/${SAMPLE_DRAFT}`, area('experiments')], [`/research-drafts/${SAMPLE_DRAFT}/preview`, area('experiments')],
];
const REDIRECTS: [string, string][] = [['/newsroom', '/aipolicy-news'], ['/desk', '/aipolicy-news'], ['/briefings', '/newsletter'], ['/workspaces/enforcement', '/db/enforcement'],
  ['/db/enforcement/held', '/db/enforcement/approvals'], ['/db/enforcement/monthly', '/db/enforcement/updates'], ['/db/enforcement/corrections', '/db/enforcement/approvals']];
const allowed = (need: Need, caps: string[]) => (typeof need === 'string' ? caps.includes(`${need}:view`) : need(caps));
const routeOf = (hash: string) => ROUTES.find(([r]) => r === hash.split('?')[0]) ?? ROUTES.filter(([r]) => r !== '/' && hash.startsWith(r + '/')).sort((a, b) => b[0].length - a[0].length)[0];

// ------------------------------------------------------------------ the seeded test server
const db = wrapPglite(await openPglite());
await migrate(db);
await ensureAiControl(db, true);   // AI stays off
const cfg = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'pglite://memory', HASH_SECRET: crypto.randomBytes(32).toString('base64'), REPORT_ENCRYPTION_KEYS: `1:${crypto.randomBytes(32).toString('base64')}`,
  SITE_ORIGINS: 'http://127.0.0.1', PUBLIC_SITE_URL: 'https://aipolicy.ai', ADMIN_UI_DIR: path.resolve(adminDir), STAFF_TWO_STEP_REQUIRED: '0' });
const app = createApp({ cfg, db, mail: async () => {}, captcha: async () => true });
const tokens: Partial<Record<Role, string>> = {};
for (const role of ROLES) {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, totp_enabled) VALUES ($1,$2,$3,'x',false,true) RETURNING id`,
    [`${role}@click.test`, `Click ${ROLE_INFO[role].label}`, role])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '2 hours')`, [hmac(cfg.hashSecret, `staff-session|${token}`), id]);
  tokens[role] = token;
}
// A few rows so that lists show something (clearly test data).
await db.query(`INSERT INTO contact_enquiries (name, email, interest, message) VALUES ('Test person', 'test@example.org', 'Research collaboration', 'Click-through test enquiry.')`).catch((e) => console.warn('seed enquiry:', e.message));
await db.query(`INSERT INTO reader_users (email_hash, email_enc) VALUES ('click-test', '\\x00')`).catch((e) => console.warn('seed reader:', e.message));
await db.query(`INSERT INTO research_drafts (id, kind, title, authors, abstract, body, specimen, created_by) VALUES ($1, 'report', 'Click-through test draft (test data)', 'Test author', 'Test abstract of the click-through draft, long enough for the checks of the library.', 'Intro.\n\n## Method\nTest text.', true, 'click-through')`, [SAMPLE_DRAFT])
  .then(() => db.query(`INSERT INTO research_draft_versions (draft_id, version, snapshot, note, saved_by) VALUES ($1, 1, '{"title":"Click-through test draft (test data)","body":"Intro."}'::jsonb, 'Created', 'click-through')`, [SAMPLE_DRAFT])).catch((e) => console.warn('seed draft:', e.message));
const server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' });
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

// ------------------------------------------------------------------ browser helpers
const exe = process.env.CHROME_PATH ?? (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
// --disable-dev-shm-usage: a small /dev/shm (containers) otherwise crashes pages under memory pressure.
const browser: Browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'], ...(exe ? { executablePath: exe } : {}) });
const failures: string[] = [];
const fail = (s: string) => { failures.push(s); console.log('  FAIL ' + s); };

/** Waits until no request has been in flight for 350 ms (max 20 s). */
function tracker(page: Page) {
  let pending = 0, last = Date.now();
  page.on('request', () => { pending++; last = Date.now(); });
  const done = () => { pending = Math.max(0, pending - 1); last = Date.now(); };
  page.on('requestfinished', done); page.on('requestfailed', done);
  return async () => { const t0 = Date.now(); await page.waitForTimeout(120); while (Date.now() - t0 < 20_000) { if (pending === 0 && Date.now() - last > 350) return; await page.waitForTimeout(80); } };
}
async function visit(page: Page, settle: () => Promise<void>, hash: string) {
  await page.evaluate((h) => { location.hash = '#' + h; }, hash);
  await settle();
  return page.evaluate(() => ({
    text: (document.querySelector('#main')?.textContent ?? '') + (document.querySelector('.auth')?.textContent ?? ''),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    nav: [...document.querySelectorAll('aside nav a')].map((a) => a.getAttribute('href') ?? ''),
    tabs: [...document.querySelectorAll('.sbar__tabs a')].map((a) => a.getAttribute('href') ?? ''),
    hash: location.hash,
    // The outermost element that sticks out on the right, to say where an overflow comes from.
    wide: (() => { const vw = document.documentElement.clientWidth; const el = [...document.querySelectorAll('#main *')].find((e) => e.getBoundingClientRect().right > vw + 1 && !e.closest('.table-wrap, .sbar__tabs, .tabs')); return el ? `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}` : ''; })(),
  }));
}
const BAD_TEXT: [RegExp, string][] = [[/This page could not be shown/, 'page error boundary'], [/Page not found/, 'page not found']];

async function sweepRole(role: Role, width: number) {
  const caps = capabilitiesOf(role);
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.addCookies([{ name: 'aip_admin', value: tokens[role]!, url: `${base}/admin/` }]);
  const page = await ctx.newPage();
  const errors: string[] = [], server5xx: string[] = [], refused: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { const u = new URL(r.url()); if (!u.pathname.startsWith('/admin/api/')) return; if (r.status() >= 500) server5xx.push(`${r.status()} ${r.request().method()} ${u.pathname}`); else if (r.status() === 403) refused.push(`${r.request().method()} ${u.pathname}`); });
  const settle = tracker(page);
  await page.goto(`${base}/admin/#/`); await settle();
  let ok = 0, denied = 0;
  const navSeen = new Set<string>();
  let crashed = false;
  const routeOnly = arg('--routes')?.split(',');
  for (const [hash, need] of ROUTES.filter(([h]) => !routeOnly || routeOnly.includes(h))) {
    errors.length = 0; server5xx.length = 0;
    let v: Awaited<ReturnType<typeof visit>>;
    try { v = await visit(page, settle, hash); } catch (e) { fail(`${role} ${hash}: the browser page failed (${(e as Error).message.split('\n')[0]}); the rest of this role is skipped`); crashed = true; break; }
    v.nav.forEach((h) => navSeen.add(h)); v.tabs.forEach((h) => navSeen.add(h));
    const may = allowed(need, caps);
    if (may) {
      ok++;
      for (const [re, what] of BAD_TEXT) if (re.test(v.text)) fail(`${role} ${hash}: ${what}`);
      if (/Not part of your role/.test(v.text)) fail(`${role} ${hash}: refused although permitted`);
      if (v.overflow > 1) fail(`${role} ${hash}: horizontal overflow ${v.overflow}px at ${width}${v.wide ? ` (${v.wide})` : ''}`);
      if (shots && role === 'super_admin') await page.screenshot({ path: path.join(shots, `${width}-${hash.replace(/\W+/g, '_') || 'home'}.png`) });
    } else {
      denied++;
      if (!/Not part of your role/.test(v.text)) fail(`${role} ${hash}: not refused although not permitted`);
    }
    for (const e of errors) fail(`${role} ${hash}: page error: ${e}`);
    for (const e of server5xx) fail(`${role} ${hash}: server error ${e}`);
  }
  // The menu and the section tabs offer only what the role may open.
  for (const h of navSeen) {
    const r = routeOf(h.replace(/^#/, ''));
    if (!r) { fail(`${role}: menu link ${h} is not a known screen`); continue; }
    if (!allowed(r[1], caps)) fail(`${role}: menu or tab link ${h} leads to a screen the role may not open`);
  }
  for (const [from, to] of crashed ? [] : REDIRECTS) {
    if (!allowed((ROUTES.find(([r]) => r === to) ?? routeOf(to + '/dashboard'))?.[1] ?? 'none', caps)) continue;
    const v = await visit(page, settle, from);
    if (!v.hash.startsWith('#' + to)) fail(`${role}: old address #${from} did not lead to #${to} (got ${v.hash})`);
  }
  await ctx.close();
  return { ok, denied, menu: navSeen.size, refused: [...new Set(refused)] };
}

console.log(`Test server ${base} (PGlite in memory, AI paused). ${ROUTES.length} screens.`);
const summary: Record<string, unknown> = {};
const only = arg('--roles')?.split(',') as Role[] | undefined;
const widths = (arg('--widths') ?? '1024,390').split(',').filter(Boolean).map(Number);
for (const role of only ?? ROLES) {
  const r = await sweepRole(role, 1440);
  summary[role] = r;
  console.log(`${role.padEnd(12)} permitted ${r.ok}, refused ${r.denied}, menu/tab links ${r.menu}${r.refused.length ? `; 403 inside permitted pages: ${r.refused.join(', ')}` : ''}`);
}
// --narrow-roles all (or a list): every role also at the narrow widths; default the Super Administrator only.
const narrow = (arg('--narrow-roles') ?? 'super_admin') === 'all' ? ROLES : (arg('--narrow-roles') ?? 'super_admin').split(',') as Role[];
for (const w of widths) for (const role of narrow) { const r = await sweepRole(role, w); console.log(`${role} @${w}: permitted ${r.ok}, refused ${r.denied}`); }

// ------------------------------------------------------------------ the demo build
if (demoDir) {
  const root = path.resolve(demoDir);
  const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };
  const demo = http.createServer((req, res) => {
    const rel = decodeURIComponent((req.url ?? '/').split('?')[0]!).replace(/^\/+/, '') || 'index.html';
    const f = path.resolve(root, rel);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); res.end(fs.readFileSync(f));
  });
  await new Promise<void>((r) => demo.listen(0, '127.0.0.1', () => r()));
  const durl = `http://127.0.0.1:${(demo.address() as { port: number }).port}/index.html`;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const settle = tracker(page);
  await page.goto(durl);
  await page.getByRole('button', { name: 'Sign in' }).click(); await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(600);
  const head = await page.evaluate(() => ({ bar: document.querySelector('.demo-bar')?.textContent ?? '', who: document.querySelector('.side__who strong')?.textContent ?? '' }));
  if (!/sample data only/i.test(head.bar)) fail('demo: the demo bar ("sample data only") is missing');
  if (head.who !== 'Valon Hasanaj') fail(`demo: signed-in name is "${head.who}", expected "Valon Hasanaj"`);
  let n = 0;
  for (const [hash] of ROUTES) {
    errors.length = 0;
    const v = await visit(page, settle, hash);
    n++;
    for (const [re, what] of BAD_TEXT) if (re.test(v.text)) fail(`demo ${hash}: ${what}`);
    if (/Not part of your role/.test(v.text)) fail(`demo ${hash}: refused for the demo Super Administrator`);
    if (v.overflow > 1) fail(`demo ${hash}: horizontal overflow ${v.overflow}px`);
    for (const e of errors) fail(`demo ${hash}: page error: ${e}`);
  }
  console.log(`demo build: ${n} screens visited as ${head.who}`);
  await ctx.close(); demo.close();
}

await browser.close(); server.close(); await db.close();
console.log(failures.length ? `\n${failures.length} failure(s).` : '\nAll checks passed.');
process.exit(failures.length ? 1 : 0);
