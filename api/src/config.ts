// All configuration comes from environment variables. Secrets are never committed (see .env.example).
export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  siteOrigins: string[];          // CORS allow-list, e.g. https://aipolicy.ai
  publicSiteUrl: string;          // used to build confirmation links
  publicApiUrl: string;           // this API's public address, for one-click unsubscribe headers
  reportKeys: Map<number, Buffer>; // AES-256-GCM keys by version; highest = current
  hashSecret: Buffer;             // HMAC key for e-mail hashes, rate-limit keys, tokens
  trustProxy: boolean;            // read client IP from X-Forwarded-For (only behind a trusted proxy)
  captcha: { provider: 'none' | 'turnstile'; secret?: string };
  mail: { smtpUrl?: string; from: string; contactInbox: string };
  consentVersion: string;         // version of the consent text shown on the report form
  reportRetentionMonths: number;
  registryPublicMin: number;      // public Registry statistics appear only once this many reports may be published
  registryCellMin: number;        // any public count below this is shown as "fewer than N"
  researchExportToken?: string;   // enables GET /v1/research/export.csv (32+ chars); unset = disabled
  adminUiDir?: string;            // folder with the built admin panel (admin/dist); served at /admin when set
  ai: AiConfig;
}

/** AI providers. Keys come from the environment only and are never stored in the database or shown in the panel.
 *  Order: the first configured provider is tried first; on any failure the next one runs. */
export interface AiConfig {
  enabled: boolean;
  /** A server that has never had AI switched on in the admin panel starts with AI paused (no spending). */
  startPaused?: boolean;
  order: ('openai' | 'anthropic')[];
  openai: { apiKey?: string; model?: string; baseUrl?: string; imageModel?: string; embedModel?: string };
  anthropic: { apiKey?: string; model: string; baseUrl?: string };
}

/** The OpenAI model used when a key is set but OPENAI_MODEL is not (the same default the documentation names). */
export const DEFAULT_OPENAI_MODEL = 'gpt-6-luna';

function req(name: string, env: NodeJS.ProcessEnv): string {
  const v = env[name];
  if (!v) throw new Error(`Missing required environment variable ${name}`);
  return v;
}

function parseKeys(raw: string): Map<number, Buffer> {
  const keys = new Map<number, Buffer>();
  for (const part of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    const [v, b64] = part.split(':');
    const key = Buffer.from(b64 ?? '', 'base64');
    const version = Number(v);
    if (!Number.isInteger(version) || version < 1 || version > 255) throw new Error('REPORT_ENCRYPTION_KEYS: bad version');
    if (key.length !== 32) throw new Error('REPORT_ENCRYPTION_KEYS: each key must be 32 bytes (base64)');
    keys.set(version, key);
  }
  if (!keys.size) throw new Error('REPORT_ENCRYPTION_KEYS is empty');
  return keys;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const mode = (env.NODE_ENV === 'production' ? 'production' : env.NODE_ENV === 'test' ? 'test' : 'development') as Config['env'];
  const hashSecret = Buffer.from(req('HASH_SECRET', env), 'base64');
  if (hashSecret.length < 32) throw new Error('HASH_SECRET must be at least 32 bytes (base64)');
  const provider = (env.CAPTCHA_PROVIDER ?? 'none') as 'none' | 'turnstile';
  if (provider === 'turnstile' && !env.TURNSTILE_SECRET) throw new Error('TURNSTILE_SECRET is required when CAPTCHA_PROVIDER=turnstile');
  if (mode === 'production' && provider === 'none') {
    console.warn('[config] WARNING: no captcha configured in production — public endpoints rely on rate limits only.');
  }
  return {
    env: mode,
    port: Number(env.PORT ?? 8787),
    databaseUrl: req('DATABASE_URL', env),
    siteOrigins: (env.SITE_ORIGINS ?? 'http://localhost:4321').split(',').map((s) => s.trim()),
    publicSiteUrl: env.PUBLIC_SITE_URL ?? 'http://localhost:4321',
    publicApiUrl: (env.PUBLIC_API_URL ?? 'http://localhost:8787').replace(/\/$/, ''),
    reportKeys: parseKeys(req('REPORT_ENCRYPTION_KEYS', env)),
    hashSecret,
    trustProxy: env.TRUST_PROXY === '1',
    captcha: { provider, secret: env.TURNSTILE_SECRET },
    mail: { smtpUrl: env.SMTP_URL, from: env.MAIL_FROM ?? 'aipolicy <no-reply@mail.aipolicy.ai>', contactInbox: env.CONTACT_INBOX ?? 'info@aipolicy.ai' },
    consentVersion: env.CONSENT_VERSION ?? 'draft-1',
    reportRetentionMonths: Number(env.REPORT_RETENTION_MONTHS ?? 24),
    registryPublicMin: Number(env.REGISTRY_PUBLIC_MIN ?? 50),
    registryCellMin: Number(env.REGISTRY_CELL_MIN ?? 10),
    adminUiDir: env.ADMIN_UI_DIR || undefined,
    ai: {
      enabled: env.AI_ENABLED !== '0',
      startPaused: env.AI_START_PAUSED === '1',
      order: (env.AI_PROVIDER_ORDER ?? 'openai,anthropic').split(',').map((s) => s.trim()).filter((s): s is 'openai' | 'anthropic' => s === 'openai' || s === 'anthropic'),
      // A key without OPENAI_MODEL used to leave the provider "not configured", so nothing was ever drafted and the only
      // sign was a notice in the admin panel. With a key, the documented default model applies (see .env.example).
      openai: { apiKey: env.OPENAI_API_KEY || undefined, model: env.OPENAI_MODEL || (env.OPENAI_API_KEY ? DEFAULT_OPENAI_MODEL : undefined), baseUrl: env.OPENAI_BASE_URL || undefined, imageModel: env.OPENAI_IMAGE_MODEL || 'gpt-image-2', embedModel: env.OPENAI_EMBED_MODEL === 'off' ? undefined : env.OPENAI_EMBED_MODEL || 'text-embedding-3-small' },
      anthropic: { apiKey: env.ANTHROPIC_API_KEY || undefined, model: env.ANTHROPIC_MODEL || 'claude-opus-5-5', baseUrl: env.ANTHROPIC_BASE_URL || undefined },
    },
    researchExportToken: env.RESEARCH_EXPORT_TOKEN && env.RESEARCH_EXPORT_TOKEN.length >= 32 ? env.RESEARCH_EXPORT_TOKEN : undefined,
  };
}
