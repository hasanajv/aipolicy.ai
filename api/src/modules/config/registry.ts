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

export type SettingType = 'boolean' | 'integer' | 'enum' | 'email_list' | 'text';
/** 'admin': Administrators and Super Administrators (config:edit); 'super_admin': restricted (config:restricted). */
export type EditBy = 'admin' | 'super_admin';
export interface SettingDef {
  key: string; group: string; label: string; help: string; type: SettingType;
  default: boolean | number | string | string[];
  min?: number; max?: number; options?: { value: string; label: string }[]; maxItems?: number;
  /** 'text' only: the shape the value must have (an empty value is always allowed: "not set"), and a hint for the form. */
  pattern?: RegExp; maxLength?: number; placeholder?: string;
  /** The environment variable that overrides this setting when set (the environment always wins). */
  envVar?: string;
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
    help: 'Addresses for security alerts (repeated lockouts, a broken activity-log chain). Up to five.', usedBy: 'The system-health job (M6.8): an e-mail when a security alert appears (activity-log chain broken or not verified, locked accounts, staff without two-step sign-in). Without an e-mail service the mail is logged, not sent.' },
  { key: 'notifications.failed_job_alerts', group: 'Notifications', label: 'E-mail when a job fails', type: 'boolean', default: false, editBy: 'admin',
    help: 'Send an e-mail to the admins when an automated job fails or ends in the dead letter.', usedBy: 'The system-health job (M6.8): one e-mail to the active Administrators when a job fails or ends in the dead letter (once per problem, not at every check). Failed jobs are also on Home.' },
  { key: 'publication.batch_max_low_risk', group: 'Publication rules', label: 'Largest batch decision', type: 'integer', default: 25, min: 1, max: 100, editBy: 'admin',
    help: 'The most review tasks one batch may cover: low-risk dismissals, assignment or deferral (brief §14.5: batch only for genuinely low-risk changes).', usedBy: 'The review workspace (M6.2): the largest number of tasks one batch decision, assignment or deferral may cover. Batches never include high-risk tasks or approvals.' },
  { key: 'review.sla_days_urgent', group: 'Publication rules', label: 'Review time for priority 1–2 tasks (days)', type: 'integer', default: 3, min: 1, max: 90, editBy: 'admin',
    help: 'How many days an urgent review task (priority 1 or 2) may wait before the review workspace shows it as overdue.', usedBy: 'The review workspace and Home (M6.1, M6.2): overdue tasks. A deferral pauses the clock.' },
  { key: 'review.sla_days_normal', group: 'Publication rules', label: 'Review time for priority 3–5 tasks (days)', type: 'integer', default: 14, min: 1, max: 180, editBy: 'admin',
    help: 'How many days a review task of priority 3 to 5 may wait before it is shown as overdue.', usedBy: 'The review workspace and Home (M6.1, M6.2): overdue tasks.' },
  { key: 'review.sla_days_low', group: 'Publication rules', label: 'Review time for priority 6–9 tasks (days)', type: 'integer', default: 60, min: 1, max: 365, editBy: 'admin',
    help: 'How many days a review task of priority 6 to 9 may wait before it is shown as overdue.', usedBy: 'The review workspace and Home (M6.1, M6.2): overdue tasks.' },
  { key: 'languages.translation_review_required', group: 'Languages and translation', label: 'Translations wait for a native speaker', type: 'boolean', default: true, editBy: 'super_admin',
    help: 'Machine or AI translations are marked as awaiting review until a native speaker has checked them.', usedBy: 'Recorded policy (owner decision, 18 Nov 2026); the Lab and site translations already follow it by hand.' },
  // M3.25 AI Governance Implementation Observatory: the gate of the (disabled) scoring framework. No code computes a score.
  { key: 'governance.scoring_enabled', group: 'Publication rules', label: 'Governance indicators: scoring framework', type: 'boolean', default: false, editBy: 'super_admin',
    help: 'Off: no composite score, index or ranking of the Governance Implementation indicators exists. Scoring would also need a methodology approved by a researcher, and no computation is implemented; the public pages show each indicator on its own.',
    usedBy: 'Governance Implementation admin and API (modules/datasets/governance-implementation/store.ts scoringStatus): reported only; switching it on computes nothing.' },
  // WhatsApp sign-in for reader accounts (owner decision 18 Nov 2026, night, item 3: ready, switched off; docs/WHATSAPP-SETUP.md).
  { key: 'signin.whatsapp_enabled', group: 'Reader sign-in', label: 'WhatsApp sign-in', type: 'boolean', default: false, editBy: 'super_admin', envVar: 'WHATSAPP_ENABLED',
    help: 'Offers “Continue with WhatsApp” on the sign-in page. It works only when the three WhatsApp values below and the WhatsApp access token (Secrets) are filled in; until then the site keeps offering e-mail only.',
    usedBy: 'Reader sign-in (api/src/account/whatsapp.ts): read on every WhatsApp request, so a change applies at once. WHATSAPP_ENABLED=1 in the server environment also switches it on.' },
  { key: 'signin.whatsapp_phone_number_id', group: 'Reader sign-in', label: 'WhatsApp phone number ID', type: 'text', default: '', editBy: 'super_admin', envVar: 'WHATSAPP_PHONE_NUMBER_ID',
    pattern: /^\d{5,30}$/, maxLength: 30, placeholder: 'e.g. 106540352242922',
    help: 'The “Phone number ID” Meta shows under WhatsApp → API Setup (digits only; not the phone number itself).', usedBy: 'Reader sign-in (WhatsApp code sender). WHATSAPP_PHONE_NUMBER_ID in the server environment wins.' },
  { key: 'signin.whatsapp_template_name', group: 'Reader sign-in', label: 'WhatsApp message template name', type: 'text', default: '', editBy: 'super_admin', envVar: 'WHATSAPP_TEMPLATE_NAME',
    pattern: /^[a-z0-9_]{1,512}$/, maxLength: 512, placeholder: 'e.g. aipolicy_sign_in_code',
    help: 'The name of the approved Authentication template that carries the code (lower-case letters, digits and underscores, exactly as in Meta’s template list).', usedBy: 'Reader sign-in (WhatsApp code sender). WHATSAPP_TEMPLATE_NAME in the server environment wins.' },
  { key: 'signin.whatsapp_template_language', group: 'Reader sign-in', label: 'WhatsApp template language', type: 'text', default: 'en', editBy: 'super_admin', envVar: 'WHATSAPP_TEMPLATE_LANG',
    pattern: /^[a-z]{2,3}(_[A-Z]{2})?$/, maxLength: 6, placeholder: 'en',
    help: 'The language code of the template as Meta lists it (for example en, en_US, de).', usedBy: 'Reader sign-in (WhatsApp code sender). WHATSAPP_TEMPLATE_LANG in the server environment wins.' },
  // Public display switches of the fields built on 23 Nov 2026. Their labels (site/src/content/drafts/public-fields.json)
  // were approved by the owner on 24 Nov 2026 (approval pack A5.1, "All recommended"): on by default and set on by
  // migration 200. Off: the public API does not return the field and the site shows nothing.
  { key: 'publication.public_verification_dimensions', group: 'Publication rules', label: 'Public verification dimensions (M1.10)', type: 'boolean', default: true, editBy: 'super_admin',
    help: 'Shows the separate verification dimensions on Law & Standards record pages and Incident Map case pages. Labels approved by the owner on 24 Nov 2026 (A5.1).',
    usedBy: 'Public API /v1/intel/records/:id and /v1/incidents/cases/:id (field verification_dimensions: codes only, never the internal basis); the site components show it only when their draft file is approved.' },
  { key: 'publication.legal_status_brief_public', group: 'Publication rules', label: 'Public brief legal status (M2.5)', type: 'boolean', default: true, editBy: 'super_admin',
    help: 'Returns the derived brief legal status (in force; adopted, not in force; …) next to the native status. Ambiguous records waiting for a person are returned without a value. Labels approved by the owner on 24 Nov 2026 (A5.1).',
    usedBy: 'Public API /v1/intel/records/:id (field legal_status_brief).' },
  { key: 'publication.incident_brief_fields_public', group: 'Publication rules', label: 'Public Incident Map brief fields (M2.2)', type: 'boolean', default: true, editBy: 'super_admin',
    help: 'Returns region/city, investigation date, proceeding, the date of the organisation’s position and the linked court or regulator on public case pages, and adds them as the last columns of the CSV/Excel downloads. Labels approved by the owner on 24 Nov 2026 (A5.1).',
    usedBy: 'Public API /v1/incidents/cases/:id and the Incident Map CSV/Excel export (columns at the end).' },
  { key: 'publication.register_provenance_public', group: 'Publication rules', label: 'Public Register provenance of coded fields (M2.10)', type: 'boolean', default: true, editBy: 'super_admin',
    help: 'Shows, for each coded field of an Algorithm Register entry, whether the code was taken from the source, assigned by a keyword rule or confirmed by a person. Labels approved by the owner on 24 Nov 2026 (A5.1).',
    usedBy: 'Public API /v1/algorithms/systems/:id (field coding_provenance: field, code and basis only, never who confirmed it or the note).' },
  // Owner, 24 Nov 2026 (finishing package item 3): sparse fields are left out of public views and downloads, kept internally.
  { key: 'publication.sparse_field_threshold_percent', group: 'Publication rules', label: 'Show a field when filled for at least (%)', type: 'integer', default: 50, min: 0, max: 100, editBy: 'super_admin',
    help: 'A field of a dataset is shown publicly only when at least this share of the dataset’s published records has it (identity fields always; fields that apply to a subset of records judged within it). Hidden fields stay in the admin, review and data model and come back on their own once enough records have them. 0 switches the rule off (only fields no published record has are left out).',
    usedBy: 'Every public surface of the eleven datasets (modules/publishing/field-visibility.ts): record pages and lists through the API, filters and facets, the data dictionaries and every download (CSV, Excel, JSON, R). Read on every request; nothing is stored.' },
  // Owner decision of 24 Nov 2026 (approval pack A3.2): an editor approves every AIPolicy News article until the owner decides otherwise.
  { key: 'news.editor_approves_every_article', group: 'Publication rules', label: 'AI Policy News: an editor approves every article', type: 'boolean', default: true, editBy: 'super_admin',
    help: 'On (owner decision, 24 Nov 2026): no article is published by automatic publication, whatever the AI Policy News automatic-publication settings say; every article waits for an editor. Only the owner turns it off.',
    usedBy: 'AI Policy News writer (news/write.ts: automatic approval never applies while on) and the AI Policy News settings screen (automatic publication cannot be switched on while on).' },  // Owner, 24 Nov 2026 (finishing package item 7): the datasets are updated when the owner asks (Settings → Monthly update).
  { key: 'automation.collectors_only_via_monthly_update', group: 'Automation', label: 'Run collectors only through the monthly update', type: 'boolean', default: true, editBy: 'admin',
    help: 'On (the owner\u2019s wish, 24 Nov 2026): the scheduled collectors of the eleven datasets (source crawls, change monitoring of official sources, legislative listings, observatory collections, registry collections, source discovery, the OECD import and the scheduled start of the three monthly database runs) do not start on their own; the sources are read when a person starts Settings → Monthly update. Maintenance that collects nothing keeps its schedule (retention, system health, the activity-log anchor, the syncs, deduplication, data quality, coverage), and so do AI Policy News and aipolicy Weekly, which are publications, not datasets. A collection started by hand (Run now, Queue collection) is never held. Off: every schedule runs as before.',
    usedBy: 'The worker (worker.ts tick: collector jobs held; hub-monthly, register-monthly and incidents-monthly start no scheduled run but still carry out runs a person asked for) and the automation centre (held jobs show no next run).' },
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
    case 'text': {
      if (typeof v !== 'string') return { ok: false, error: 'expected text' };
      const t = v.trim();
      if (t.length > (def.maxLength ?? 300)) return { ok: false, error: `at most ${def.maxLength ?? 300} characters` };
      if (t && def.pattern && !def.pattern.test(t)) return { ok: false, error: 'not in the expected form' };
      return { ok: true, value: t };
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
  { name: 'whatsapp_access_token', group: 'Messaging', label: 'WhatsApp Business access token', envVar: 'WHATSAPP_ACCESS_TOKEN', envSet: (c) => !!c.whatsapp.env.accessToken, minLength: 20,
    usedBy: 'Read by WhatsApp sign-in (resolveSecret; the environment wins) when “WhatsApp sign-in” is switched on under Reader sign-in. Storing the token alone does not switch anything on. Guide: docs/WHATSAPP-SETUP.md.' },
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
  { what: 'Law & Standards AI limits, model prices, automatic publication rules', where: 'Intelligence Hub → AI & costs; AI Policy News → AI costs', key: 'settings: intel.limits, ai.prices, intel.rules', changedBy: 'Administrators' },
  { what: 'AI providers, models and order', where: 'Server environment', key: 'env: AI_PROVIDER_ORDER, OPENAI_MODEL, ANTHROPIC_MODEL, AI_ENABLED, AI_START_PAUSED', changedBy: 'Server administrator' },
  { what: 'Paused jobs and schedules', where: 'Settings → Automation', key: 'settings: jobs.paused, intel.monthly, newsletter.*', changedBy: 'Administrators' },
  { what: 'AI Policy News settings and prompts', where: 'AI Policy News → Settings, Prompts', key: 'settings: news.*', changedBy: 'Editors, Administrators' },
  { what: 'aipolicy Monthly settings and prompts', where: 'aipolicy Monthly → Settings and prompts', key: 'settings: newsletter.*', changedBy: 'Editors, Administrators' },
  { what: 'Incident Map settings', where: 'Bias Reports → Incident Map', key: 'settings: incidents.settings', changedBy: 'Administrators' },
  { what: 'Research Lab gates (ethics, translation, second review)', where: 'Research → Launch plan', key: 'settings: lab.gates', changedBy: 'Administrators' },
  { what: 'Database, keys and secrets for bootstrapping', where: 'Server environment (deploy/.env, root only)', key: 'env: DATABASE_URL, HASH_SECRET, REPORT_ENCRYPTION_KEYS, STAFF_TOTP_KEYS, CONFIG_SECRETS_KEY', changedBy: 'Server administrator', note: 'Never in the database or the panel.' },
  { what: 'Public addresses, CORS, mail sender, Registry thresholds', where: 'Server environment', key: 'env: PUBLIC_SITE_URL, SITE_ORIGINS, MAIL_FROM, REGISTRY_PUBLIC_MIN, REGISTRY_CELL_MIN', changedBy: 'Server administrator' },
  // Public website and app wording (owner request of 1 Dec 2026: every public block visible from the admin panel).
  { what: 'Website and app wording: home (hero name, the four arms and their order, buttons), About, Advisory, Services, the Databases cards, the aipolicy monthly sign-up texts, the News & Publications masthead and Publications page', where: 'Content files of the website (site/src/content/*.json), changed by a developer after the owner approves the wording', key: 'files: home.json, about.json, arms/advisory.json, services.json, arms/databases.json (cards), monthly.json, news/news-publications.json, arms/publications.json', changedBy: 'Developer (owner approves)', note: 'Page by page: docs/ADMIN-CONTENT-MAP.md.' },
  { what: 'Which databases the Databases page and the app tab list, and their live figures', where: 'Sources & data quality → Datasets (read-only); counts are live from each database', key: 'table: ds_datasets.public (changed by a migration)', changedBy: 'Developer (owner decides)' },
];
