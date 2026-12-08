// All configuration comes from environment variables. Secrets are never committed (see .env.example).
import { globalLimitConfig, type GlobalLimitConfig } from './core/global-limit.js';
import { log } from './core/log.js';
export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  siteOrigins: string[];          // CORS allow-list, e.g. https://aipolicy.ai
  publicSiteUrl: string;          // used to build confirmation links
  publicApiUrl: string;           // this API's public address, for one-click unsubscribe headers
  reportKeys: Map<number, Buffer>; // AES-256-GCM keys by version; highest = current
  hashSecret: Buffer;             // HMAC key for e-mail hashes, rate-limit keys, tokens
  /** STAFF_TOTP_KEYS (M1.3): AES-256-GCM keys for staff two-step secrets, kept apart from the report keys. Unset: the
   *  report keys are still used (the state before M1.3); set: new secrets use it and old ones are re-encrypted. */
  staffTotpKeys?: Map<number, Buffer>;
  /** CONFIG_SECRETS_KEY (M6.7): AES-256-GCM keys for the configuration centre's write-only secrets (cfg_secrets),
   *  versioned like the other key sets ("1:<base64>,2:<base64>"; the highest is current). Unset: secrets cannot be
   *  written (the panel refuses), stored ones cannot be read; everything else works. */
  configSecretsKeys?: Map<number, Buffer>;
  /** Two-step sign-in is mandatory for every staff account (owner decision, 18 Nov 2026). Only the test suite may
   *  switch it off (STAFF_TWO_STEP_REQUIRED=0 is ignored outside NODE_ENV=test), so older tests keep signing in
   *  with a password alone; the tests of the gate itself switch it on. */
  staffTwoStepRequired: boolean;
  trustProxy: boolean;            // read client IP from X-Forwarded-For (only behind a trusted proxy)
  captcha: { provider: 'none' | 'turnstile'; secret?: string };
  mail: { smtpUrl?: string; from: string; contactInbox: string };
  // WhatsApp sign-in for reader accounts (account/whatsapp.ts). `meta` is set only when all three values are present in
  // the environment. `env` holds whatever the environment gives (each value wins over the configuration centre, which
  // can supply the rest: the token as a write-only secret, the phone number id, template and the on/off switch as
  // settings; docs/WHATSAPP-SETUP.md). WhatsApp sign-in is switched off unless WHATSAPP_ENABLED=1 or the setting is on.
  whatsapp: {
    meta?: { accessToken: string; phoneNumberId: string; templateName: string; templateLang: string; apiVersion: string };
    env: { accessToken?: string; phoneNumberId?: string; templateName?: string; templateLang?: string; apiVersion: string; enabled: boolean };
    devCodes: boolean;
  };
  consentVersion: string;         // version of the consent text shown on the report form
  reportRetentionMonths: number;
  registryPublicMin: number;      // public Registry statistics appear only once this many reports may be published
  registryCellMin: number;        // any public count below this is shown as "fewer than N"
  researchExportToken?: string;   // enables GET /v1/research/export.csv (32+ chars); unset = disabled
  // Bulk downloads need a free reader account (owner decision 4 of 8 Dec 2026). DOWNLOADS_OPEN=1 serves them to anyone
  // instead (only for a deployment whose reader sign-in cannot operate yet; account/downloads.ts).
  downloadsOpen: boolean;
  adminUiDir?: string;            // folder with the built admin panel (admin/dist); served at /admin when set
  appReleaseMaxBytes: number;     // the largest aipolicy app file the admin accepts (APP_RELEASE_MAX_MB, default 200 MB)
  /** Global request budget across all clients (core/global-limit.ts; RATE_LIMIT_GLOBAL_* / RATE_LIMIT_ADMIN_*). */
  globalLimit: GlobalLimitConfig;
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

function parseKeys(raw: string, name = 'REPORT_ENCRYPTION_KEYS'): Map<number, Buffer> {
  const keys = new Map<number, Buffer>();
  for (const part of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    const [v, b64] = part.split(':');
    const key = Buffer.from(b64 ?? '', 'base64');
    const version = Number(v);
    if (!Number.isInteger(version) || version < 1 || version > 255) throw new Error(`${name}: bad version`);
    if (key.length !== 32) throw new Error(`${name}: each key must be 32 bytes (base64)`);
    keys.set(version, key);
  }
  if (!keys.size) throw new Error(`${name} is empty`);
  return keys;
}

/** STAFF_TOTP_KEYS: same format as REPORT_ENCRYPTION_KEYS; must not reuse a report key (the point is separation). */
function parseStaffTotpKeys(raw: string | undefined, reportKeys: Map<number, Buffer>): Map<number, Buffer> | undefined {
  if (!raw || !raw.trim()) return undefined;
  const keys = parseKeys(raw, 'STAFF_TOTP_KEYS');
  for (const k of keys.values()) for (const r of reportKeys.values()) if (k.equals(r)) throw new Error('STAFF_TOTP_KEYS must not reuse a key from REPORT_ENCRYPTION_KEYS');
  return keys;
}

/** CONFIG_SECRETS_KEY: same format; must not reuse a report key or a staff two-step key. */
function parseConfigSecretsKeys(raw: string | undefined, others: Map<number, Buffer>[]): Map<number, Buffer> | undefined {
  if (!raw || !raw.trim()) return undefined;
  const keys = parseKeys(raw, 'CONFIG_SECRETS_KEY');
  for (const k of keys.values()) for (const set of others) for (const o of set.values()) if (k.equals(o)) throw new Error('CONFIG_SECRETS_KEY must not reuse a key from REPORT_ENCRYPTION_KEYS or STAFF_TOTP_KEYS');
  return keys;
}

/** AI_START_PAUSED: unset, empty or anything else means paused; only "0" or "false" means not paused. */
export const aiStartPaused = (v: string | undefined) => !/^(0|false)$/i.test((v ?? '').trim());

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const mode = (env.NODE_ENV === 'production' ? 'production' : env.NODE_ENV === 'test' ? 'test' : 'development') as Config['env'];
  const hashSecret = Buffer.from(req('HASH_SECRET', env), 'base64');
  if (hashSecret.length < 32) throw new Error('HASH_SECRET must be at least 32 bytes (base64)');
  const provider = (env.CAPTCHA_PROVIDER ?? 'none') as 'none' | 'turnstile';
  if (provider === 'turnstile' && !env.TURNSTILE_SECRET) throw new Error('TURNSTILE_SECRET is required when CAPTCHA_PROVIDER=turnstile');
  // The website renders no Turnstile widget yet (milestone M2.11): with CAPTCHA_PROVIDER=turnstile every public form
  // would be refused for want of a token. The API therefore refuses to start unless the site key the site is built with
  // is configured here too, as a deliberate sign that the widget is in place.
  if (provider === 'turnstile' && !(env.TURNSTILE_SITE_KEY || env.PUBLIC_TURNSTILE_SITE_KEY))
    throw new Error('CAPTCHA_PROVIDER=turnstile also needs TURNSTILE_SITE_KEY (the site key the website is built with as PUBLIC_TURNSTILE_SITE_KEY). The website does not render the Turnstile widget yet (milestone M2.11): enabling it now would refuse every report, contact and study submission. Keep CAPTCHA_PROVIDER=none until then.');
  const reportKeys = parseKeys(req('REPORT_ENCRYPTION_KEYS', env));
  const staffTotpKeys = parseStaffTotpKeys(env.STAFF_TOTP_KEYS, reportKeys);
  const configSecretsKeys = parseConfigSecretsKeys(env.CONFIG_SECRETS_KEY, [reportKeys, ...(staffTotpKeys ? [staffTotpKeys] : [])]);
  if (mode === 'production' && !staffTotpKeys) log('warn', 'STAFF_TOTP_KEYS is not set: staff two-step secrets are still encrypted with the report keys (docs/LAUNCH-CHECKLIST.md, "Staff sign-in keys")', { component: 'config' });
  if (mode === 'production' && provider === 'none') {
    log('warn', 'no captcha configured in production: public endpoints rely on rate limits only', { component: 'config' });
  }
  return {
    env: mode,
    port: Number(env.PORT ?? 8787),
    databaseUrl: req('DATABASE_URL', env),
    siteOrigins: (env.SITE_ORIGINS ?? 'http://localhost:4321').split(',').map((s) => s.trim()),
    publicSiteUrl: env.PUBLIC_SITE_URL ?? 'http://localhost:4321',
    publicApiUrl: (env.PUBLIC_API_URL ?? 'http://localhost:8787').replace(/\/$/, ''),
    reportKeys,
    hashSecret,
    staffTotpKeys,
    configSecretsKeys,
    staffTwoStepRequired: mode !== 'test' || !/^(0|false)$/i.test((env.STAFF_TWO_STEP_REQUIRED ?? '0').trim()),
    trustProxy: env.TRUST_PROXY === '1',
    captcha: { provider, secret: env.TURNSTILE_SECRET },
    mail: { smtpUrl: env.SMTP_URL, from: env.MAIL_FROM ?? 'aipolicy <no-reply@mail.aipolicy.ai>', contactInbox: env.CONTACT_INBOX ?? 'info@aipolicy.ai' },
    whatsapp: {
      meta: env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_TEMPLATE_NAME
        ? { accessToken: env.WHATSAPP_ACCESS_TOKEN, phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID, templateName: env.WHATSAPP_TEMPLATE_NAME, templateLang: env.WHATSAPP_TEMPLATE_LANG || 'en', apiVersion: env.WHATSAPP_API_VERSION || 'v21.0' }
        : undefined,
      env: { accessToken: env.WHATSAPP_ACCESS_TOKEN?.trim() || undefined, phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID?.trim() || undefined, templateName: env.WHATSAPP_TEMPLATE_NAME?.trim() || undefined,
        templateLang: env.WHATSAPP_TEMPLATE_LANG?.trim() || undefined, apiVersion: env.WHATSAPP_API_VERSION || 'v21.0', enabled: env.WHATSAPP_ENABLED === '1' },
      devCodes: env.WHATSAPP_DEV_CODES === '1',
    },
    consentVersion: env.CONSENT_VERSION ?? 'draft-1',
    reportRetentionMonths: Number(env.REPORT_RETENTION_MONTHS ?? 24),
    registryPublicMin: Number(env.REGISTRY_PUBLIC_MIN ?? 50),
    registryCellMin: Number(env.REGISTRY_CELL_MIN ?? 10),
    adminUiDir: env.ADMIN_UI_DIR || undefined,
    appReleaseMaxBytes: Math.max(1, Number(env.APP_RELEASE_MAX_MB ?? 200) || 200) * 1024 * 1024,
    globalLimit: globalLimitConfig(env, mode),
    ai: {
      enabled: env.AI_ENABLED !== '0',
      // Paused unless explicitly switched on: only "0" or "false" starts a NEW server with AI on (QA F3). The value only
      // matters at the first start: it is then stored (ai/control.ts ensureAiControl) and the admin panel decides.
      startPaused: aiStartPaused(env.AI_START_PAUSED),
      order: (env.AI_PROVIDER_ORDER ?? 'anthropic,openai')   // Claude is the primary provider (owner, 30 Nov 2026)
        .split(',').map((s) => s.trim()).filter((s): s is 'openai' | 'anthropic' => s === 'openai' || s === 'anthropic'),
      // A key without OPENAI_MODEL used to leave the provider "not configured", so nothing was ever drafted and the only
      // sign was a notice in the admin panel. With a key, the documented default model applies (see .env.example).
      openai: { apiKey: env.OPENAI_API_KEY || undefined, model: env.OPENAI_MODEL || (env.OPENAI_API_KEY ? DEFAULT_OPENAI_MODEL : undefined), baseUrl: env.OPENAI_BASE_URL || undefined, imageModel: env.OPENAI_IMAGE_MODEL || 'gpt-image-2', embedModel: env.OPENAI_EMBED_MODEL === 'off' ? undefined : env.OPENAI_EMBED_MODEL || 'text-embedding-3-small' },
      anthropic: { apiKey: env.ANTHROPIC_API_KEY || undefined, model: env.ANTHROPIC_MODEL || 'claude-haiku-5-5', baseUrl: env.ANTHROPIC_BASE_URL || undefined },
    },
    downloadsOpen: env.DOWNLOADS_OPEN === '1',
    researchExportToken: env.RESEARCH_EXPORT_TOKEN && env.RESEARCH_EXPORT_TOKEN.length >= 32 ? env.RESEARCH_EXPORT_TOKEN : undefined,
  };
}
