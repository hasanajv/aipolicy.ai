// Demo handlers for the configuration centre (M6.7). Sample state only: nothing is stored, and no secret value exists
// anywhere in the demo (a typed value is dropped at once; only "set / not set, by whom, when" is kept, as in the API).
const SETTINGS = [
  { key: 'retention.audit_log', group: 'Retention', label: 'Activity log', type: 'enum', default: 'no_limit', editBy: 'super_admin', options: [{ value: 'no_limit', label: 'No time limit (owner decision, 18 Nov 2026)' }],
    help: 'How long activity-log entries are kept. The database refuses deletion of entries, so no other value is possible.', usedBy: 'Recorded policy; enforced by the database (append-only activity log, migration 045).' },
  ...[['retention.contact_enquiries', 'Contact enquiries', 'How long messages from the contact form are kept.'], ['retention.inactive_reader_accounts', 'Inactive reader accounts', 'How long a reader account without sign-in is kept.'],
    ['retention.raw_documents', 'Raw source documents', 'How long downloaded source documents are kept in storage.']].map(([key, label, help]) => ({ key, group: 'Retention', label, help, type: 'enum', default: 'no_limit', editBy: 'super_admin',
    options: [{ value: 'no_limit', label: 'No time limit (owner decision, 18 Nov 2026)' }, { value: 'months_24', label: '24 months' }, { value: 'months_36', label: '36 months' }, { value: 'months_72', label: '72 months' }],
    usedBy: 'Recorded policy. No deletion job reads this value yet; deletion on request and the Registry’s own retention rules apply regardless.' })),
  { key: 'notifications.security_alert_recipients', group: 'Notifications', label: 'Security alerts go to', type: 'email_list', default: [], maxItems: 5, editBy: 'super_admin',
    help: 'Addresses for security alerts (repeated lockouts, a broken activity-log chain). Up to five.', usedBy: 'Recorded for the alerts of milestone M6.8 (not built yet); nothing is sent today.' },
  { key: 'notifications.failed_job_alerts', group: 'Notifications', label: 'E-mail when a job fails', type: 'boolean', default: false, editBy: 'admin',
    help: 'Send an e-mail to the admins when an automated job fails or ends in the dead letter.', usedBy: 'Recorded for milestone M6.8 (not built yet). Failed jobs are counted on Home today.' },
  { key: 'publication.batch_max_low_risk', group: 'Publication rules', label: 'Largest batch decision', type: 'integer', default: 25, min: 1, max: 100, editBy: 'admin',
    help: 'The most low-risk review tasks one batch approval may cover (brief §14.5: batch only for genuinely low-risk changes).', usedBy: 'Recorded for the review workspace decisions of milestone M6.2 (not built yet).' },
  { key: 'languages.translation_review_required', group: 'Languages and translation', label: 'Translations wait for a native speaker', type: 'boolean', default: true, editBy: 'super_admin',
    help: 'Machine or AI translations are marked as awaiting review until a native speaker has checked them.', usedBy: 'Recorded policy (owner decision, 18 Nov 2026); the Lab and site translations already follow it by hand.' },
];
const SECRETS = [
  ['openai_api_key', 'AI providers', 'OpenAI API key', 'OPENAI_API_KEY'], ['anthropic_api_key', 'AI providers', 'Anthropic API key', 'ANTHROPIC_API_KEY'],
  ['smtp_url', 'E-mail', 'SMTP connection (with password)', 'SMTP_URL'], ['whatsapp_access_token', 'Messaging', 'WhatsApp Business access token', 'WHATSAPP_ACCESS_TOKEN'],
  ['vapid_private_key', 'Messaging', 'Web push private key (VAPID)', 'VAPID_PRIVATE_KEY'], ['turnstile_secret', 'Spam protection', 'Cloudflare Turnstile secret', 'TURNSTILE_SECRET'],
  ['courtlistener_token', 'Free data-portal keys', 'CourtListener API token', 'COURTLISTENER_TOKEN'], ['api_data_gov_key', 'Free data-portal keys', 'api.data.gov key (SAM.gov, US Congress)', 'API_DATA_GOV_KEY'],
  ['research_export_token', 'API access', 'Research export API token', 'RESEARCH_EXPORT_TOKEN'],
].map(([name, group, label, envVar]) => ({ name, group, label, envVar, usedBy: 'Sample: in the real panel this says which part of the platform reads it.', stored: false, setBy: null, setAt: null, rotatedAt: null, keyVersion: null, needsRotation: false, envSet: false, effective: 'none' }));
const ELSEWHERE = [
  { what: 'AI on/off (paused) and the daily/monthly AI ceilings', where: 'Settings → AI & automation', key: 'settings: ai.control', changedBy: 'Administrators', note: 'Stays paused: the owner decides when AI is switched on. Not changeable here; ceilings unchanged by M6.7.' },
  { what: 'Law & Standards AI limits, model prices, automatic publication rules', where: 'Intelligence Hub → AI & costs; AIPolicy News → AI costs', key: 'settings: intel.limits, ai.prices, intel.rules', changedBy: 'Administrators' },
  { what: 'Database, keys and secrets for bootstrapping', where: 'Server environment (deploy/.env, root only)', key: 'env: DATABASE_URL, HASH_SECRET, REPORT_ENCRYPTION_KEYS, STAFF_TOTP_KEYS, CONFIG_SECRETS_KEY', changedBy: 'Server administrator', note: 'Never in the database or the panel.' },
];
const values = new Map();
const history = new Map();
const now = () => new Date().toISOString();
const push = (k, row) => history.set(k, [row, ...(history.get(k) ?? [])]);

export function configDemo({ method, p, seg, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'config') return null;
  if (!can('config')) return bad(403, 'not_allowed');
  const superAdmin = me.accountRole === 'super_admin';
  const mayEdit = (d) => d.editBy === 'admin' || superAdmin;
  if (p === '/config' && method === 'GET') return ok({ settings: SETTINGS.map((d) => { const v = values.get(d.key); return { ...d, value: v ? v.value : d.default, isDefault: !v, updatedBy: v?.by ?? null, updatedAt: v?.at ?? null, canEdit: mayEdit(d) }; }),
    elsewhere: ELSEWHERE, ai: { paused: true, note: 'AI is controlled only in Settings → AI & automation; the configuration centre does not change it.' }, canSecrets: superAdmin });
  if (seg[1] === 'settings') {
    const d = SETTINGS.find((x) => x.key === seg[2]);
    if (!d) return bad(404, 'not_found');
    if (seg[3] === 'history') return ok({ items: history.get(`s:${d.key}`) ?? [] });
    if (!mayEdit(d)) return bad(403, 'super_admin_only');
    const prev = values.get(d.key)?.value ?? d.default;
    if (method === 'DELETE') { values.delete(d.key); push(`s:${d.key}`, { action: 'reset', previous: prev, next: d.default, by: me.name, at: now() }); log(`reset setting ${d.key} to its default`, d.key); return ok({ ok: true, changed: true, previous: prev, value: d.default }); }
    let v = body?.value;
    if (d.type === 'integer' && !(Number.isInteger(v) && v >= d.min && v <= d.max)) return bad(400, 'invalid', { message: `expected ${d.min}–${d.max}` });
    if (d.type === 'boolean' && typeof v !== 'boolean') return bad(400, 'invalid');
    if (d.type === 'enum' && !d.options.some((o) => o.value === v)) return bad(400, 'invalid');
    if (d.type === 'email_list') { if (!Array.isArray(v)) return bad(400, 'invalid'); v = [...new Set(v.map((x) => String(x).trim().toLowerCase()).filter(Boolean))]; if (v.length > d.maxItems || v.some((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))) return bad(400, 'invalid', { message: 'not an e-mail address' }); }
    values.set(d.key, { value: v, by: me.name, at: now() });
    push(`s:${d.key}`, { action: 'set', previous: prev, next: v, by: me.name, reason: body?.reason || null, at: now() });
    log(`changed setting ${d.key}`, d.key);
    return ok({ ok: true, changed: true, previous: prev, value: v });
  }
  if (seg[1] === 'secrets') {
    if (p === '/config/secrets' && method === 'GET') return ok({ keyConfigured: false, currentKeyVersion: null, items: SECRETS });
    if (!superAdmin) return bad(403, 'not_allowed');
    if (seg[2] === 'rotate' || method === 'PUT') return bad(409, 'secrets_key_missing', { message: 'Demo: no CONFIG_SECRETS_KEY exists here, so nothing can be stored (the real panel refuses the same way until the key is set on the server).' });
    const s = SECRETS.find((x) => x.name === seg[2]);
    if (!s) return bad(404, 'not_found');
    if (seg[3] === 'history') return ok({ items: history.get(`k:${s.name}`) ?? [] });
    if (method === 'DELETE') return ok({ ok: true, cleared: false });
  }
  return bad(404, 'not_found');
}
