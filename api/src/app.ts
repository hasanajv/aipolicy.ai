import { scrubContactText } from './core/contact-scrub.js';
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { routePath } from 'hono/route';
import { log, redact, requestId, requestLogging } from './core/log.js';
import { globalLimiter } from './core/global-limit.js';
import type { Config } from './config.js';
import type { Db } from './db.js';
import type { Mailer } from './mailer.js';
import type { CaptchaVerifier } from './captcha.js';
import { hit } from './ratelimit.js';
import { reportRoutes } from './routes/reports.js';
import { subscriptionRoutes } from './routes/subscriptions.js';
import { contactRoutes } from './routes/contact.js';
import { correctionRoutes } from './routes/corrections.js';
import { seriesRoutes } from './routes/series.js';
import { numbersRoutes, riskProfileRoutes } from './routes/numbers.js';   // Phase 8: In numbers, risk profiles
import { accountabilityIndexRoutes } from './routes/accountability-index.js';
import { officeLookupRoutes } from './routes/office-lookup.js';   // Phase 9 A: Look up a public office
import { embedRoutes } from './routes/embeds.js';   // Phase 9 B: charts others can embed
import { reportV2Routes } from './routes/reports-v2.js';
import { researchRoutes } from './routes/research.js';
import { registryRoutes, registryDownloadRoutes } from './routes/registry.js';
import { collectRoutes } from './routes/collect.js';
import { newsRoutes } from './routes/news.js';
import { newsletterRoutes } from './routes/newsletter.js';
import { experimentRoutes } from './routes/experiments.js';
import { intelRoutes } from './routes/intel.js';
import { hubDatasetRoutes } from './routes/hub-dataset.js';
import { algorithmRoutes } from './routes/algorithms.js';
import { incidentRoutes } from './routes/incidents.js';
import { accountRoutes } from './routes/account.js';
import { DOWNLOADS, readerDownload } from './account/downloads.js';
import { featureRoutes } from './routes/features.js';
import { healthHandler, readyHandler } from './health.js';
import { searchRoutes } from './routes/search.js';
import { datasetRoutes } from './routes/datasets.js';
import { sourceRoutes } from './routes/sources.js';
import { coverageRoutes } from './routes/coverage.js';
import { observatoryRoutes } from './routes/observatory.js';
import { commitmentsTrackerRoutes } from './routes/commitments-tracker.js';
import { observatoriesRoutes } from './routes/observatories.js';
import { governanceRoutes } from './routes/governance.js';
import { intelligenceRoutes } from './routes/intelligence.js';
import { recordRoutes } from './routes/records.js';
import { graphRoutes } from './routes/graph.js';
import { analysisRoutes } from './routes/analysis.js';
import { lawProvisionRoutes } from './routes/law-provisions.js';
import { lawProvisionHistoryRoutes } from './routes/law-provisions-history.js';
import { stateDutiesRoutes } from './routes/state-duties.js';
import { appRoutes } from './routes/app.js';
import { researchAssistantRoutes } from './routes/research-assistant.js';
import { seoRoutes } from './routes/seo.js';
import { publicApiRoutes } from './routes/public-api.js';
import { apiKeys, usage } from './modules/api/middleware.js';
import { commerceRoutes } from './routes/commerce.js';
import { premiumGate } from './commerce/api-access.js';
import type { CommerceConfig } from './commerce/stripe.js';
import { UsageRecorder } from './modules/api/usage.js';
import { OBSERVATORY_DEFS } from './modules/datasets/index.js';
import { adminApi } from './admin/routes.js';
import { adminUi } from './admin/static.js';
import type { Fetcher } from './news/ingest.js';
import type { Ai } from './ai/llm.js';
import type { WhatsAppSender } from './account/whatsapp.js';

export interface Deps { cfg: Config; db: Db; mail: Mailer; captcha: CaptchaVerifier; newsFetcher?: Fetcher; ai?: Ai | null;
  /** WhatsApp code sender for reader sign-in. Left out: made from the configuration (null = not switched on). */
  whatsapp?: WhatsAppSender | null;
  /** M8.4 API usage counter (modules/api/usage.ts); made by createApp when left out. */
  usage?: UsageRecorder;
  /** aipolicy 2.0 Phase 6 payments (commerce/stripe.ts): Stripe keys from the environment when left out; tests inject a fake provider. */
  commerce?: CommerceConfig }
export type Env = { Variables: { clientKey: string; requestId: string; apiKeyId?: string } };

/** Answers about the signed-in reader's own data (never public, never scrubbed). */
const PERSONAL_ROUTES = /^\/v1\/(account|commerce|subscriptions|reports|experiments|newsletter|collect|contact)(\/|$)/;

export function createApp(deps: Deps) {
  deps = { ...deps, usage: deps.usage ?? new UsageRecorder(deps.db) };
  const app = new Hono<Env>();

  // M8.3 structured request log (core/log.ts): request id, method, route PATTERN, status, duration. Never the address
  // as sent, its query, headers or bodies. The id is returned as X-Request-Id so a reader's report can be matched to
  // the server's line without anything personal. Health and readiness polls are logged only when they fail.
  app.use('*', async (c, next) => {
    const id = requestId(c.req.header('x-request-id'));
    c.set('requestId', id);
    const t0 = performance.now();
    await next();
    try { c.res.headers.set('X-Request-Id', id); } catch { /* a response with immutable headers */ }
    const route = routePath(c, -1);
    if (!requestLogging() || ((route === '/v1/health' || route === '/v1/ready') && c.res.status < 400)) return;
    log(c.res.status >= 500 ? (route === '/v1/health' || route === '/v1/ready' ? 'warn' : 'error') : 'info', 'request', { request_id: id, method: c.req.method, route, status: c.res.status, duration_ms: Math.round(performance.now() - t0) });
  });

  // News photos are also shown inside the app build, whose pages may come from another address than the website:
  // allow them to be embedded cross-site. Registered first, so it runs after secureHeaders.
  app.use('/v1/news/images/*', async (c, next) => { await next(); c.res.headers.set('Cross-Origin-Resource-Policy', 'cross-origin'); });
  // Phase 9 B: the embed page (aipolicy.ai/embed/<chart>/ → /v1/embeds/page/<chart>) is the only answer other sites may
  // frame: no X-Frame-Options, its own CSP with frame-ancestors * (routes/embeds.ts). Registered first, so it runs after secureHeaders.
  app.use('/v1/embeds/page/*', async (c, next) => { await next(); c.res.headers.delete('X-Frame-Options'); c.res.headers.set('Cross-Origin-Resource-Policy', 'cross-origin'); });
  app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-site' }));
  // M8.9 headers review: API answers are data, never pages to render. A response that sets no Content-Security-Policy
  // of its own (the admin panel, the Weekly's web edition and image routes do) gets one that allows nothing, so an
  // answer opened in a browser cannot run or load anything; and no response may use the browser's powerful features.
  app.use('*', async (c, next) => {
    await next();
    try {
      if (!c.res.headers.has('Content-Security-Policy')) c.res.headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
      if (!c.res.headers.has('Permissions-Policy')) c.res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
    } catch { /* a response with immutable headers */ }
  });
  // A NUL character cannot be stored or compared by PostgreSQL (it answers with an error). In an address or a query it
  // is never a legitimate value: answer 400 here, once, instead of a 500 from whichever route meets it.
  app.use('*', async (c, next) => {
    const raw = c.req.url;
    if (raw.includes('%00') || raw.includes('\u0000')) return c.json({ error: 'invalid' }, 400);
    await next();
  });
  app.use('*', async (c, next) => { await next(); if (!c.res.headers.get('Cache-Control')) c.header('Cache-Control', 'no-store'); });
  // Personal contact data never leaves in a public answer (lead decision of 1 Dec 2026; core/contact-scrub.ts): every text
  // answer of a public GET under /v1 (JSON, CSV, plain text) has its e-mail addresses and telephone numbers replaced by
  // "[contact removed]". Routes that answer a signed-in reader about their own account, payments, reports or studies keep
  // their own data. Binary files (zip, xlsx) are built from rows the dataset's own mapper has already scrubbed.
  app.use('/v1/*', async (c, next) => {
    await next();
    if (c.req.method !== 'GET' || PERSONAL_ROUTES.test(c.req.path)) return;
    const type = c.res.headers.get('Content-Type') ?? '';
    if (!/^(application\/(json|ld\+json|geo\+json)|text\/(csv|plain))/i.test(type) || !c.res.body) return;
    // decoded with the byte-order mark kept (Response.text() drops it): a CSV download starts with one so that Excel reads the accents
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await c.res.arrayBuffer());
    const clean = scrubContactText(text);
    const headers = new Headers(c.res.headers);
    headers.delete('Content-Length');
    c.res = new Response(clean, { status: c.res.status, statusText: c.res.statusText, headers });
  });
  // Global request budget across all clients (core/global-limit.ts): a flood from many addresses is answered 429 before
  // it reaches the database. Health and readiness are exempt; the admin panel has its own budget.
  // Requests with an API key draw on their own ceiling after the key is validated (keyedMiddleware, below).
  const limiter = deps.cfg.globalLimit ? globalLimiter(deps.cfg.globalLimit) : null;
  if (limiter) app.use('*', limiter.middleware);
  // Client key for rate limiting: the visitor's IP (from the proxy when TRUST_PROXY=1). Only ever used inside an HMAC.
  const clientKey = (c: Context) => {
    const fwd = deps.cfg.trustProxy ? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() : undefined;
    const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
    return fwd || incoming?.socket?.remoteAddress || 'unknown';
  };
  for (const prefix of ['/v1/*', '/v2/*']) {
    app.use(prefix, cors({
      origin: (origin) => (deps.cfg.siteOrigins.includes(origin) ? origin : null),
      allowMethods: ['GET', 'POST', 'DELETE'],
      allowHeaders: ['Content-Type', 'Idempotency-Key', 'X-Captcha-Token', 'Authorization'],
      maxAge: 600,
    }));
    // Stripe webhook events can exceed 64 KB (large invoices); give that one signed path 512 KB so a big event is not lost to retries.
    const small = bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: 'payload_too_large' }, 413) });
    const webhook = bodyLimit({ maxSize: 512 * 1024, onError: (c) => c.json({ error: 'payload_too_large' }, 413) });
    app.use(prefix, (c, next) => (c.req.path === '/v1/commerce/webhooks/stripe' ? webhook(c, next) : small(c, next)));

    app.use(prefix, async (c, next) => { c.set('clientKey', clientKey(c)); await next(); });
    // M8.4 (docs/API.md §4–§5): usage counted per route pattern and key (no address); optional API keys.
    app.use(prefix, usage(deps.usage!));
    app.use(prefix, apiKeys(deps));
    app.use(prefix, premiumGate(deps));   // Phase 6: premium endpoints need a paid API key (none of the existing ones by default; commerce/api-access.ts)
    if (limiter) app.use(prefix, limiter.keyedMiddleware);   // global ceiling for all API-key traffic together
  }

  // Admin panel: same-origin only (no CORS), small bodies, the same hashed client key for rate limits.
  app.use('/admin/*', async (c, next) => {
    c.set('clientKey', clientKey(c));
    c.header('X-Robots-Tag', 'noindex, nofollow');
    await next();
  });
  // One exception to the small-body rule: ethics-approval documents of a study (M7.1, admin/lab-gates.ts), up to 10 MB.
  const adminBody = bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: 'payload_too_large' }, 413) });
  const ethicsUpload = bodyLimit({ maxSize: 10 * 1024 * 1024, onError: (c) => c.json({ error: 'payload_too_large' }, 413) });
  // M2.3: a document uploaded to the Incident Map intake (admin/incidents.ts /candidates/upload), up to 10 MB as well.
  // Research drafts (admin/research-drafts.ts): an uploaded draft file up to 10 MB, and the text of a draft up to 1 MB.
  const draftText = bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.json({ error: 'payload_too_large' }, 413) });
  // The downloadable aipolicy app (admin/app-releases.ts): one version's file, up to APP_RELEASE_MAX_MB (default 200 MB).
  const appUpload = bodyLimit({ maxSize: deps.cfg.appReleaseMaxBytes, onError: (c) => c.json({ error: 'payload_too_large', message: `The file is larger than ${Math.round(deps.cfg.appReleaseMaxBytes / 1048576)} MB.` }, 413) });
  app.use('/admin/api/*', (c, next) => (c.req.method === 'POST' && /^\/admin\/api\/app-releases\/\d{1,12}\/file$/.test(c.req.path) ? appUpload : c.req.method === 'POST' && (/^\/admin\/api\/experiments\/[0-9a-f-]{36}\/ethics\/\d+\/documents$/i.test(c.req.path) || c.req.path === '/admin/api/incidents/candidates/upload'
    || /^\/admin\/api\/research-outputs\/drafts\/[0-9a-f-]{36}\/files$/i.test(c.req.path)) ? ethicsUpload
    : ['POST', 'PUT'].includes(c.req.method) && /^\/admin\/api\/research-outputs\/drafts(\/[0-9a-f-]{36})?$/i.test(c.req.path) ? draftText : adminBody)(c, next));
  app.route('/admin/api', adminApi(deps));
  if (deps.cfg.adminUiDir) app.route('/admin', adminUi(deps.cfg.adminUiDir));

  app.get('/v1/health', healthHandler(deps.db));   // checks the database too (QA F15)
  app.get('/v1/ready', readyHandler(deps.db));     // M8.3: database, migrations and worker heartbeat (for an uptime monitor)
  app.route('/v1', publicApiRoutes(deps));          // M8.4/M8.5: /v1/openapi.json, dataset snapshots, data dictionaries
  app.route('/v1/reports', reportRoutes(deps));
  app.route('/v1/subscriptions', subscriptionRoutes(deps));
  app.route('/v1/contact', contactRoutes(deps));
  app.route('/v1/corrections', correctionRoutes(deps));   // M7.5 correction requests, organisation responses, public correction history
  app.route('/v2/reports', reportV2Routes(deps));
  app.route('/v1/research', researchRoutes(deps));
  app.route('/v1/registry', registryRoutes(deps));
  app.route('/v1/news', newsRoutes(deps));
  app.route('/v1/accountability-index', accountabilityIndexRoutes(deps));   // Phase 6: the aipolicy AI Accountability Index (404 until the first edition is published)
  app.route('/v1/office-lookup', officeLookupRoutes(deps));   // Phase 9 A: Look up a public office (404 until its go-live threshold is met)
  // Removed 8 Dec 2026 (owner decision 15: below the publication bar of decision 14): Bills step by step, Compare proposals,
  // the debate pages and the Public AI Procurement Database. Their public endpoints answer 410 Gone with a pointer; the
  // records stay in the internal database, unpublished with the reason (admin endpoints unchanged).
  const gone = (pointer: string) => (c: any) => c.json({ error: 'gone', reason: 'section removed (owner decision 15)', see: pointer }, 410);
  app.all('/v1/debates', gone('/v1/intel/records'));
  app.all('/v1/debates/*', gone('/v1/intel/records'));
  app.all('/v1/public-procurement', gone('/v1/datasets'));
  app.all('/v1/public-procurement/*', gone('/v1/datasets'));
  app.route('/v1/embeds', embedRoutes(deps));   // Phase 9 B: charts others can embed (Over time series; no cookie, loads counted per chart and domain)
  app.route('/v1/series', seriesRoutes(deps));   // Phase 4: monthly series ("Over time"), kinds a and b
  app.route('/v1/numbers', numbersRoutes(deps));   // Phase 8 A: "In numbers" of every database and observatory (published records, computed live)
  app.route('/v1/risk-profiles', riskProfileRoutes(deps));   // Phase 8 A2: risk profiles (live pages only)
  app.route('/v1/newsletter', newsletterRoutes(deps));
  app.route('/v1/collect', collectRoutes(deps));
  app.route('/v1/experiments', experimentRoutes(deps));
  // Bulk data files (CSV, JSON, Excel, R): free with a reader account (owner decision 4 of 8 Dec 2026), rate-limited per reader.
  for (const path of Object.keys(DOWNLOADS)) app.use(path, readerDownload(deps));
  app.route('/v1/intel/dataset', hubDatasetRoutes(deps));
  app.route('/v1/registry', registryDownloadRoutes(deps));   // the Bias Registry's published aggregate tables as files
  app.route('/v1/intel', intelRoutes(deps));
  app.route('/v1/algorithms', algorithmRoutes(deps));   // the Hub's second database: the Global Algorithm Register
  app.route('/v1/incidents', incidentRoutes(deps));     // the Bias Registry's database: the AI Incident Map (published cases only)
  app.route('/v1/account', accountRoutes(deps));
  app.route('/v1/commerce', commerceRoutes(deps));   // aipolicy 2.0 Phase 6: products, checkout (Stripe, test mode), the reader's subscription, webhook (docs/COMMERCE.md)
  app.route('/v1/search', searchRoutes(deps));
  app.route('/v1/datasets', datasetRoutes(deps));     // dataset metadata (M1.4)
  app.route('/v1/sources', sourceRoutes(deps));       // central source registry, public fields only (M1.5)
  app.route('/v1/coverage', coverageRoutes(deps));     // public coverage view: published counts and primary-source coverage only
  // Observatories on the shared scaffold (M3.0): published records only; 404 while a dataset is planned.
  app.route('/v1/commitments-tracker', commitmentsTrackerRoutes(deps));   // the dated public status history of a promise (before the scaffold's routes; docs/COMMITMENTS-TRACKER.md)
  for (const d of OBSERVATORY_DEFS) if (d.dataset !== 'public-procurement') app.route(d.apiPath, observatoryRoutes(deps, d));   // procurement: 410 above (owner decision 15)
  // M3.25–M3.27 AI Governance Implementation Observatory: an indicator framework (not on the record scaffold); 404 unless in development.
  app.route('/v1/governance-implementation', governanceRoutes(deps));
  app.route('/v1/intelligence', intelligenceRoutes(deps));   // Phase 5 intelligence layer: profiles, comparisons, time series, confirmed links (draft wording)
  app.route('/v1/records', recordRoutes(deps));   // aipolicy 2.0 Knowledge Engine: common record fields and evidence classes (published records; draft wording)
  app.route('/v1/graph', graphRoutes(deps));       // aipolicy 2.0 Knowledge Engine: entities, records and their links with provenance (public, confirmed or stated only)
  app.route('/v1/analysis', analysisRoutes(deps));   // aipolicy 2.0 Pillar 4: the Analysis engine (signals, indicators, benchmark dimensions, gap tables; published records, rules, no AI; draft wording)
  app.route('/v1/law-provisions', lawProvisionRoutes(deps));   // AI Law Provision Matrix: laws coded clause by clause (approved cells only; draft wording; docs/LAW-PROVISION-MATRIX.md)
  app.route('/v1/law-provisions', lawProvisionHistoryRoutes(deps));   // S2 changes over time: text versions, answer history, what changed in the text (404 until lpm_settings.public_api_history is on; stub until package P3)
  app.route('/v1/state-duties', stateDutiesRoutes(deps));   // S3 duties on the state: deadlines and delivery (404 until sd_settings.public_api is on; stub until package P9)
  app.route('/v1/observatories', observatoriesRoutes(deps));   // aipolicy 2.0 Pillar 2: the six intelligence observatories (views over published records; draft wording)
  app.route('/v1/research-assistant', researchAssistantRoutes(deps));   // "Ask aipolicy" (in build): guided research over published data; AI answering mode built, off
  app.route('/v1/app', appRoutes(deps));   // the downloadable aipolicy app: latest version and its download (counted, nothing personal)
  app.route('/v1/features', featureRoutes(deps));   // Everything visible is Live: which features' prerequisites exist on this server (booleans only)
  app.route('/v1/seo', seoRoutes(deps));   // SEO feed for the website build: indexing eligibility, public payloads only (docs/SEO-ARCHITECTURE.md §2.4)

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((err, c) => {
    // A malformed identifier in an address (letters where a number or a UUID belongs) is the caller's mistake, not a
    // server fault: PostgreSQL reports it as 22P02. A reference to something that does not exist is 23503.
    const pgCode = (err as { code?: unknown }).code;
    if (pgCode === '22P02') return c.json({ error: 'invalid' }, 400);
    // 22021: a text value PostgreSQL cannot hold (a NUL character sent inside a JSON body). The caller's mistake as well.
    if (pgCode === '22021') return c.json({ error: 'invalid' }, 400);
    if (pgCode === '23503') return c.json({ error: 'not_found' }, 404);
    // Log the error class only — never request bodies, which may contain testimony, nor the address as sent (it may
    // carry a token); the message is redacted (core/log.ts) because database errors quote the offending value.
    log('error', 'unhandled error', { request_id: c.get('requestId'), method: c.req.method, route: routePath(c, -1), error: err.name, code: typeof pgCode === 'string' ? pgCode : undefined, detail: redact(err.message, 200) });
    return c.json({ error: 'server_error' }, 500);
  });
  return app;
}

/** Shared guard: rate limit + captcha. Returns a Response to short-circuit, or null to continue. */
export async function guard(c: Context<Env>, deps: Deps, bucket: string, limit: number, windowMinutes: number, captchaToken?: string) {
  if (!(await hit(deps.db, deps.cfg.hashSecret, bucket, c.get('clientKey'), limit, windowMinutes))) {
    return c.json({ error: 'rate_limited' }, 429);
  }
  if (!(await deps.captcha(captchaToken ?? c.req.header('x-captcha-token')))) {
    return c.json({ error: 'captcha_failed' }, 400);
  }
  return null;
}

export async function readJson(c: Context): Promise<unknown> {
  try { return await c.req.json(); } catch { return undefined; }
}
