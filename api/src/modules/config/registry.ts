// M6.7 — what the configuration centre knows: typed settings (schema, default, validation, who may change each),
// write-only secrets, and a map of where every other setting of the platform lives.
//
// Rules of this file:
//   * Nothing here switches AI on or changes an AI ceiling. AI control (ai.control: paused) and the AI limits stay on
//     their own screen (Settings → AI & automation) and are only LISTED below, read-only.
//   * Nothing that is env-only today moves into the database: the environment stays authoritative. A stored secret is
//     used only by code that asks for it with resolveSecret(), and the environment value wins when both exist.
//   * A setting says honestly what reads it (`usedBy`); a setting recorded for a later milestone says so.
import type { Config } from '../../config.js';

export type SettingType = 'boolean' | 'integer' | 'enum' | 'email_list';
/** 'admin': Administrators and Super Administrators (config:edit); 'super_admin': restricted (config:restricted). */
export type EditBy = 'admin' | 'super_admin';
export interface SettingDef {
  key: string; group: string; label: string; help: string; type: SettingType;
  default: boolean | number | string | string[];
  min?: number; max?: number; options?: { value: string; label: string }[]; maxItems?: number;
  editBy: EditBy;
  usedBy: string;
}

const RETENTION_OPTIONS = [
  { value: 'no_limit', label: 'No time limit (owner decision, 18 Nov 2026)' },
  { value: 'months_24', label: '24 months' }, { value: 'months_36', label: '36 months' }, { value: 'months_72', label: '72 months' },
];
const RETENTION_NOTE = 'Recorded policy. No deletion job reads this value yet; deletion on request and the Registry’s own retention rules apply regardless.';

export const SETTINGS: SettingDef[] = [
  { key: 'retention.audit_log', group: 'Retention', label: 'Activity log', type: 'enum', default: 'no_limit', editBy: 'super_admin',
    options: [RETENTION_OPTIONS[0]!], help: 'How long activity-log entries are kept. The database refuses deletion of entries, so no other value is possible.',
    usedBy: 'Recorded policy; enforced by the database (append-only activity log, migration 045).' },
  { key: 'retention.contact_enquiries', group: 'Retention', label: 'Contact enquiries', type: 'enum', default: 'no_limit', editBy: 'super_admin', options: RETENTION_OPTIONS,
    help: 'How long messages from the contact form are kept.', usedBy: RETENTION_NOTE },
  { key: 'retention.inactive_reader_accounts', group: 'Retention', label: 'Inactive reader accounts', type: 'enum', default: 'no_limit', editBy: 'super_admin', options: RETENTION_OPTIONS,
    help: 'How long a reader account without sign-in is kept.', usedBy: RETENTION_NOTE },
  { key: 'retention.raw_documents', group: 'Retention', label: 'Raw source documents', type: 'enum', default: 'no_limit', editBy: 'super_admin', options: RETENTION_OPTIONS,
    help: 'How long downloaded source documents are kept in storage.', usedBy: RETENTION_NOTE },
  { key: 'notifications.security_alert_recipients', group: 'Notifications', label: 'Security alerts go to', type: 'email_list', default: [], maxItems: 5, editBy: 'super_admin',
    help: 'Addresses for security alerts (repeated lockouts, a broken activity-log chain). Up to five.', usedBy: 'Recorded for the alerts of milestone M6.8 (not built yet); nothing is sent today.' },
  { key: 'notifications.failed_job_alerts', group: 'Notifications', label: 'E-mail when a job fails', type: 'boolean', default: false, editBy: 'admin',
    help: 'Send an e-mail to the admins when an automated job fails or ends in the dead letter.', usedBy: 'Recorded for milestone M6.8 (not built yet). Failed jobs are counted on Home today.' },
  { key: 'publication.batch_max_low_risk', group: 'Publication rules', label: 'Largest batch decision', type: 'integer', default: 25, min: 1, max: 100, editBy: 'admin',
    help: 'The most low-risk review tasks one batch approval may cover (brief §14.5: batch only for genuinely low-risk changes).', usedBy: 'Recorded for the review workspace decisions of milestone M6.2 (not built yet).' },
  { key: 'languages.translation_review_required', group: 'Languages and translation', label: 'Translations wait for a native speaker', type: 'boolean', default: true, editBy: 'super_admin',
    help: 'Machine or AI translations are marked as awaiting review until a native speaker has checked them.', usedBy: 'Recorded policy (owner decision, 18 Nov 2026); the Lab and site translations already follow it by hand.' },
];
export const settingDef = (key: string) => SETTINGS.find((s) => s.key === key);

/** Validates a value against its definition: the value, or an error text. */
export function validateSetting(def: SettingDef, v: unknown): { ok: true; value: SettingDef['default'] } | { ok: false; error: string } {
  switch (def.type) {
    case 'boolean': return typeof v === 'boolean' ? { ok: true, value: v } : { ok: false, error: 'expected true or false' };
    case 'integer':
      if (typeof v !== 'number' || !Number.isInteger(v)) return { ok: false, error: 'expected a whole number' };
      if ((def.min != null && v < def.min) || (def.max != null && v > def.max)) return { ok: false, error: `expected ${def.min}–${def.max}` };
      return { ok: true, value: v };
    case 'enum':
      return typeof v === 'string' && def.options!.some((o) => o.value === v) ? { ok: true, value: v } : { ok: false, error: `expected one of ${def.options!.map((o) => o.value).join(', ')}` };
    case 'email_list': {
      if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) return { ok: false, error: 'expected a list of e-mail addresses' };
      const list = [...new Set((v as string[]).map((x) => x.trim().toLowerCase()).filter(Boolean))];
      if (list.length > (def.maxItems ?? 10)) return { ok: false, error: `at most ${def.maxItems ?? 10} addresses` };
      if (list.some((x) => x.length > 254 || !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(x))) return { ok: false, error: 'not an e-mail address' };
      return { ok: true, value: list };
    }
  }
}

// ------------------------------------------------------------------ secrets
export interface SecretDef {
  name: string; group: string; label: string; envVar: string;
  /** Whether the environment provides this secret (the value is never read out). */
  envSet: (cfg: Config, env: NodeJS.ProcessEnv) => boolean;
  /** Simple shape check before encryption (the value itself is never shown again). */
  pattern?: RegExp; minLength: number;
  usedBy: string;
}
const ENV_ONLY = 'Read from the environment today; a stored value is kept for when this consumer switches to resolveSecret() (environment wins).';
export const SECRETS: SecretDef[] = [
  { name: 'openai_api_key', group: 'AI providers', label: 'OpenAI API key', envVar: 'OPENAI_API_KEY', envSet: (c) => !!c.ai.openai.apiKey, minLength: 20,
    usedBy: `${ENV_ONLY} Storing a key does not switch AI on: AI stays paused until the owner says “switch AI on”.` },
  { name: 'anthropic_api_key', group: 'AI providers', label: 'Anthropic API key', envVar: 'ANTHROPIC_API_KEY', envSet: (c) => !!c.ai.anthropic.apiKey, minLength: 20,
    usedBy: `${ENV_ONLY} Storing a key does not switch AI on: AI stays paused until the owner says “switch AI on”.` },
  { name: 'smtp_url', group: 'E-mail', label: 'SMTP connection (with password)', envVar: 'SMTP_URL', envSet: (c) => !!c.mail.smtpUrl, minLength: 10, pattern: /^smtps?:\/\/\S+$/,
    usedBy: `${ENV_ONLY} E-mail provider not chosen yet (owner decision): mail is logged, not sent.` },
  { name: 'whatsapp_access_token', group: 'Messaging', label: 'WhatsApp Business access token', envVar: 'WHATSAPP_ACCESS_TOKEN', envSet: (c) => !!c.whatsapp.meta, minLength: 20, usedBy: ENV_ONLY },
  { name: 'vapid_private_key', group: 'Messaging', label: 'Web push private key (VAPID)', envVar: 'VAPID_PRIVATE_KEY', envSet: (_c, e) => !!e.VAPID_PRIVATE_KEY, minLength: 20, usedBy: ENV_ONLY },
  { name: 'turnstile_secret', group: 'Spam protection', label: 'Cloudflare Turnstile secret', envVar: 'TURNSTILE_SECRET', envSet: (c) => !!c.captcha.secret, minLength: 10,
    usedBy: `${ENV_ONLY} The site does not render the widget yet (M2.11).` },
  { name: 'courtlistener_token', group: 'Free data-portal keys', label: 'CourtListener API token', envVar: 'COURTLISTENER_TOKEN', envSet: (_c, e) => !!e.COURTLISTENER_TOKEN, minLength: 10,
    usedBy: 'For the court-records connector (M3.2), which does not read it yet. Free account created by the owner.' },
  { name: 'api_data_gov_key', group: 'Free data-portal keys', label: 'api.data.gov key (SAM.gov, US Congress)', envVar: 'API_DATA_GOV_KEY', envSet: (_c, e) => !!e.API_DATA_GOV_KEY, minLength: 10,
    usedBy: 'For the SAM.gov and US Congress connectors, which do not read it yet. Free account created by the owner.' },
  { name: 'research_export_token', group: 'API access', label: 'Research export API token', envVar: 'RESEARCH_EXPORT_TOKEN', envSet: (c) => !!c.researchExportToken, minLength: 32, usedBy: ENV_ONLY },
];
export const secretDef = (name: string) => SECRETS.find((s) => s.name === name);

// ------------------------------------------------------------------ where everything else lives
/** Settings kept elsewhere, listed read-only so there is one map of the platform's configuration. */
export const ELSEWHERE: { what: string; where: string; key: string; changedBy: string; note?: string }[] = [
  { what: 'AI on/off (paused) and the daily/monthly AI ceilings', where: 'Settings → AI & automation', key: 'settings: ai.control', changedBy: 'Administrators', note: 'Stays paused: the owner decides when AI is switched on. Not changeable here; ceilings unchanged by M6.7.' },
  { what: 'Law & Standards AI limits, model prices, automatic publication rules', where: 'Intelligence Hub → AI & costs; AIPolicy News → AI costs', key: 'settings: intel.limits, ai.prices, intel.rules', changedBy: 'Administrators' },
  { what: 'AI providers, models and order', where: 'Server environment', key: 'env: AI_PROVIDER_ORDER, OPENAI_MODEL, ANTHROPIC_MODEL, AI_ENABLED, AI_START_PAUSED', changedBy: 'Server administrator' },
  { what: 'Paused jobs and schedules', where: 'Settings → Automation', key: 'settings: jobs.paused, intel.monthly, newsletter.*', changedBy: 'Administrators' },
  { what: 'AIPolicy News settings and prompts', where: 'AIPolicy News → Settings, Prompts', key: 'settings: news.*', changedBy: 'Editors, Administrators' },
  { what: 'AIPolicy Weekly settings and prompts', where: 'AIPolicy Weekly → Settings and prompts', key: 'settings: newsletter.*', changedBy: 'Editors, Administrators' },
  { what: 'Incident Map settings', where: 'Bias Reports → Incident Map', key: 'settings: incidents.settings', changedBy: 'Administrators' },
  { what: 'Research Lab gates (ethics, translation, second review)', where: 'Research → Launch plan', key: 'settings: lab.gates', changedBy: 'Administrators' },
  { what: 'Database, keys and secrets for bootstrapping', where: 'Server environment (deploy/.env, root only)', key: 'env: DATABASE_URL, HASH_SECRET, REPORT_ENCRYPTION_KEYS, STAFF_TOTP_KEYS, CONFIG_SECRETS_KEY', changedBy: 'Server administrator', note: 'Never in the database or the panel.' },
  { what: 'Public addresses, CORS, mail sender, Registry thresholds', where: 'Server environment', key: 'env: PUBLIC_SITE_URL, SITE_ORIGINS, MAIL_FROM, REGISTRY_PUBLIC_MIN, REGISTRY_CELL_MIN', changedBy: 'Server administrator' },
];
