// Sends the one-time sign-in code through WhatsApp: the WhatsApp Business Platform Cloud API (Meta Graph API).
//
//   POST https://graph.facebook.com/{version}/{phone-number-id}/messages      Authorization: Bearer {access token}
//   { messaging_product: "whatsapp", recipient_type: "individual", to: "<number>", type: "template",
//     template: { name, language: { code }, components: [
//       { type: "body",   parameters: [{ type: "text", text: "<code>" }] },
//       { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "<code>" }] } ] } }
//
// The template must be an approved AUTHENTICATION-category template with a copy-code (or one-tap) button: Meta fixes
// its text ("<code> is your verification code."), and the code is passed both as the body parameter and as the
// button parameter. A new conversation with a person can only be opened with an approved template, so a plain text
// message cannot be used for codes.
//
// NOT TESTED AGAINST META: this was written from the published request format without access to a Meta account or
// to the documentation at the time of writing (see docs/LAUNCH-CHECKLIST.md, "WhatsApp sign-in"). Test it with the
// real account before announcing it.
//
// Nothing here logs a number, a code or the access token.
//
// SWITCHED OFF until the owner switches it on (decision of 18 Nov 2026, night, item 3: "make it ready"). The values can
// come from the server environment or from the configuration centre (Settings → Configuration: the token as a
// write-only secret read with resolveSecret, the phone number id, template name and language and the on/off switch as
// settings); an environment value always wins. Step-by-step guide for the owner: docs/WHATSAPP-SETUP.md.
import type { Config } from '../config.js';
import type { Db } from '../db.js';
import { getSetting, resolveSecret } from '../modules/config/store.js';
import { log } from '../core/log.js';

/** `recipient`: the number cannot receive WhatsApp messages. `unavailable`: anything else (configuration, Meta, network). */
export class WhatsAppError extends Error {
  constructor(public kind: 'recipient' | 'unavailable', public code?: number) { super(`whatsapp_${kind}`); this.name = 'WhatsAppError'; }
}
/** Sends `code` to `to` (E.164, with the leading "+"). Throws WhatsAppError. */
export type WhatsAppSender = (to: string, code: string) => Promise<void>;

// Graph API error codes that mean "this recipient cannot be reached on WhatsApp" rather than "we are misconfigured":
// 131026 message undeliverable (among the causes: the number is not on WhatsApp), 131030 recipient not in the allowed
// list (a Meta test number may only write to registered recipients), 131021 recipient is the sender itself.
const RECIPIENT_ERRORS = new Set([131026, 131030, 131021]);

export function metaSender(cfg: NonNullable<Config['whatsapp']['meta']>, fetcher: typeof fetch = fetch): WhatsAppSender {
  const url = `https://graph.facebook.com/${cfg.apiVersion}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;
  return async (to, code) => {
    const body = {
      messaging_product: 'whatsapp', recipient_type: 'individual', to: to.replace(/^\+/, ''), type: 'template',
      template: { name: cfg.templateName, language: { code: cfg.templateLang }, components: [
        { type: 'body', parameters: [{ type: 'text', text: code }] },
        { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
      ] },
    };
    let res: Response;
    try {
      res = await fetcher(url, { method: 'POST', headers: { Authorization: `Bearer ${cfg.accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    } catch { throw new WhatsAppError('unavailable'); }
    if (res.ok) return;
    const err = (await res.json().catch(() => null) as { error?: { code?: number } } | null)?.error;
    const code_ = typeof err?.code === 'number' ? err.code : undefined;
    // Only Meta's numeric code is kept: its message can repeat the number.
    log('error', 'whatsapp send refused', { component: 'whatsapp', status: res.status, meta_code: code_ });
    throw new WhatsAppError(code_ !== undefined && RECIPIENT_ERRORS.has(code_) ? 'recipient' : 'unavailable', code_);
  };
}

/**
 * The sender for this server, or null when WhatsApp sign-in is not switched on.
 *   * WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_TEMPLATE_NAME set: Meta.
 *   * Development only (never production), with WHATSAPP_DEV_CODES=1: nothing is sent; the code is printed to the
 *     server's console, as the development mailer prints sign-in links.
 */
export function createWhatsApp(cfg: Config['whatsapp'], env: Config['env']): WhatsAppSender | null {
  if (cfg.meta) return metaSender(cfg.meta);
  // The number is shown only by its last two digits, so that even a development log holds no full number.
  if (cfg.devCodes && env === 'development') return async (to, code) => { console.log(`[whatsapp:dev] to=…${to.slice(-2)} code=${code}`); };
  return null;
}

export interface WhatsAppState {
  /** The switch (WHATSAPP_ENABLED=1 or the setting "WhatsApp sign-in"). */
  enabled: boolean;
  /** Which of the four values are present (never the values). */
  present: { accessToken: boolean; phoneNumberId: boolean; templateName: boolean; templateLang: boolean };
  /** Switched on and complete: codes are sent through Meta. */
  ready: boolean;
}

/** Reads the switch and the four values (environment first, then the configuration centre). The token never leaves here. */
async function readWhatsApp(db: Db, cfg: Config) {
  const e = cfg.whatsapp.env;
  const setting = async (key: string) => { try { return String(await getSetting<string>(db, key) ?? '').trim(); } catch { return ''; } };
  const enabled = e.enabled || (await getSetting<boolean>(db, 'signin.whatsapp_enabled').catch(() => false)) === true;
  const phoneNumberId = e.phoneNumberId || await setting('signin.whatsapp_phone_number_id');
  const templateName = e.templateName || await setting('signin.whatsapp_template_name');
  const templateLang = e.templateLang || await setting('signin.whatsapp_template_language') || 'en';
  // The environment token wins; otherwise the stored write-only secret (never with an empty environment value).
  const accessToken = e.accessToken || await resolveSecret(db, cfg, 'whatsapp_access_token', {}).catch(() => undefined) || '';
  return { enabled, phoneNumberId, templateName, templateLang, accessToken, apiVersion: e.apiVersion };
}

/** For the admin panel and the guide's checks: on/off and which values are present. */
export async function whatsAppState(db: Db, cfg: Config): Promise<WhatsAppState> {
  const w = await readWhatsApp(db, cfg);
  const present = { accessToken: !!w.accessToken, phoneNumberId: !!w.phoneNumberId, templateName: !!w.templateName, templateLang: !!w.templateLang };
  return { enabled: w.enabled, present, ready: w.enabled && present.accessToken && present.phoneNumberId && present.templateName };
}

/**
 * The sender in use right now, or null when WhatsApp sign-in is switched off or incomplete. Read on every request, so a
 * value stored in the admin panel applies without a restart. Development console codes (WHATSAPP_DEV_CODES=1, never
 * production) need no switch, as before.
 */
export async function resolveWhatsApp(db: Db, cfg: Config, fetcher: typeof fetch = fetch): Promise<WhatsAppSender | null> {
  const w = await readWhatsApp(db, cfg);
  if (w.enabled && w.accessToken && w.phoneNumberId && w.templateName) {
    return metaSender({ accessToken: w.accessToken, phoneNumberId: w.phoneNumberId, templateName: w.templateName, templateLang: w.templateLang, apiVersion: w.apiVersion }, fetcher);
  }
  if (cfg.whatsapp.devCodes && cfg.env === 'development') return createWhatsApp({ ...cfg.whatsapp, meta: undefined }, cfg.env);
  return null;
}
