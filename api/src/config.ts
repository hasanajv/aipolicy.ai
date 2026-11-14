// All configuration comes from environment variables. Secrets are never committed (see .env.example).
export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  siteOrigins: string[];          // CORS allow-list, e.g. https://aipolicy.ai
  publicSiteUrl: string;          // used to build confirmation links
  reportKeys: Map<number, Buffer>; // AES-256-GCM keys by version; highest = current
  hashSecret: Buffer;             // HMAC key for e-mail hashes, rate-limit keys, tokens
  trustProxy: boolean;            // read client IP from X-Forwarded-For (only behind a trusted proxy)
  captcha: { provider: 'none' | 'turnstile'; secret?: string };
  mail: { smtpUrl?: string; from: string; contactInbox: string };
  consentVersion: string;         // version of the consent text shown on the report form
  reportRetentionMonths: number;
  researchExportToken?: string;   // enables GET /v1/research/export.csv (32+ chars); unset = disabled
}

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
    reportKeys: parseKeys(req('REPORT_ENCRYPTION_KEYS', env)),
    hashSecret,
    trustProxy: env.TRUST_PROXY === '1',
    captcha: { provider, secret: env.TURNSTILE_SECRET },
    mail: { smtpUrl: env.SMTP_URL, from: env.MAIL_FROM ?? 'aipolicy <no-reply@mail.aipolicy.ai>', contactInbox: env.CONTACT_INBOX ?? 'info@aipolicy.ai' },
    consentVersion: env.CONSENT_VERSION ?? 'draft-1',
    reportRetentionMonths: Number(env.REPORT_RETENTION_MONTHS ?? 24),
    researchExportToken: env.RESEARCH_EXPORT_TOKEN && env.RESEARCH_EXPORT_TOKEN.length >= 32 ? env.RESEARCH_EXPORT_TOKEN : undefined,
  };
}
