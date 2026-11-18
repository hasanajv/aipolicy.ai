// The one sign-in for free reader accounts, used by /auth/, the account page and the download dialog.
// Two ways into the same account: a link by e-mail, or a 6-digit code by WhatsApp (offered only where the server
// has it switched on: GET /v1/account/methods). No password. Wording: content/account/ui.json.
//
//   <SignIn next="/page/?a=b" onSignedIn={() => …} idPrefix="si" />
//   next: page to come back to from the e-mailed link. onSignedIn: called after a WhatsApp sign-in on this page.
import { useEffect, useRef, useState } from 'preact/hooks';
import U from '../../content/account/ui.json';
import DIAL from '../../content/account/dial-codes.json';
import msgs from '../../content/system-messages.json';
import { isApp } from '../../lib/app-mode.js';
import { apiEnabled, requestLink, requestCode, verifyCode, signInMethods } from '../../lib/account.js';
import '../../styles/account.css';

const T = U.auth;
const RESEND_SECONDS = 60;
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');

// Country codes for the helper: names from the browser (English), sorted by name.
let countries = null;
function countryList() {
  if (countries) return countries;
  let names = null;
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch {}
  countries = Object.entries(DIAL).map(([cc, dial]) => ({ cc, dial, name: (names && names.of(cc)) || cc })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return countries;
}
const guessCountry = () => {
  try { const r = (navigator.languages?.[0] || navigator.language || '').split('-')[1]?.toUpperCase(); return r && DIAL[r] ? r : ''; } catch { return ''; }
};
/** The number as the reader typed it, with the chosen country code when it is not written in full. */
function composePhone(cc, raw) {
  const s = String(raw || '').trim();
  if (/^(\+|00)/.test(s) || !cc || !DIAL[cc]) return s;
  const digits = s.replace(/\D/g, '');
  // The national trunk "0" is dropped (079… → +41 79…), except in Italy where it is part of the number.
  return `+${DIAL[cc]}${DIAL[cc] === '39' ? digits : digits.replace(/^0/, '')}`;
}
const looksInternational = (p) => /^\+[1-9]\d{7,14}$/.test(p.replace(/[\s().\-/]/g, ''));

const startError = (r) => (r.status === 0 ? msgs.errors.offline
  : r.data?.error === 'invalid_phone' || r.status === 400 ? T.errors.invalidPhone
  : r.data?.error === 'not_whatsapp' ? T.errors.notWhatsApp
  : r.data?.error === 'whatsapp_not_configured' ? T.whatsappOff
  : r.status === 429 ? msgs.errors.rateLimited
  : T.errors.sendFailed);
const verifyError = (r) => (r.status === 0 ? msgs.errors.offline
  : r.data?.error === 'wrong_code' ? T.errors.wrongCode
  : r.data?.error === 'code_expired' ? T.errors.expired
  : r.data?.error === 'too_many_attempts' ? T.errors.tooMany
  : r.data?.error === 'in_use' ? T.errors.inUse
  : r.data?.error === 'invalid_phone' ? T.errors.invalidPhone
  : r.status === 429 ? msgs.errors.rateLimited
  : msgs.errors.generic);

/**
 * Mobile number → WhatsApp code → done. Signs in (default) or, with start="/phone/start" and verify="/phone/verify",
 * adds the number to the signed-in account. onDone(responseData) after a correct code.
 */
export function PhoneCode({ idPrefix = 'wa', start = '/whatsapp/start', verify = '/whatsapp/verify', sendLabel = T.codeButton, verifyLabel = T.verifyButton, onDone, onCancel, cancelLabel }) {
  const [step, setStep] = useState('phone');   // phone | code
  const [cc, setCc] = useState('');
  const [raw, setRaw] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);
  const codeRef = useRef(null);
  useEffect(() => { setCc(guessCountry()); }, []);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => { if (step === 'code') codeRef.current?.focus(); }, [step]);

  const send = async (e) => {
    e?.preventDefault();
    if (busy) return;
    const p = step === 'code' ? phone : composePhone(cc, raw);
    if (!looksInternational(p.replace(/^00/, '+'))) return setError(T.errors.invalidPhone);
    setBusy(true); setError('');
    const r = await requestCode(p, start);
    setBusy(false);
    if (!r.ok) return setError(startError(r));
    setPhone(p); setCode(''); setStep('code'); setWait(RESEND_SECONDS);
  };
  const check = async (value = code) => {
    if (busy || !/^\d{6}$/.test(value)) return;
    setBusy(true); setError('');
    const r = await verifyCode(phone, value, verify);
    setBusy(false);
    if (!r.ok) { setError(verifyError(r)); if (r.data?.error !== 'wrong_code') setCode(''); return; }
    onDone?.(r.data);
  };
  const onCode = (e) => {
    const v = e.currentTarget.value.replace(/\D/g, '').slice(0, 6);
    setCode(v); setError('');
    e.currentTarget.value = v;
    if (v.length === 6) check(v);
  };

  if (step === 'phone') {
    return (
      <form class="acct__form" onSubmit={send} noValidate data-signin-phone>
        <div class="acct__phone">
          <div>
            <label for={`${idPrefix}-cc`}>{T.countryLabel}</label>
            <select id={`${idPrefix}-cc`} value={cc} onChange={(e) => setCc(e.currentTarget.value)} autocomplete="tel-country-code">
              <option value="">{T.countryChoose}</option>
              {countryList().map((c) => <option value={c.cc}>{`${c.name} (+${c.dial})`}</option>)}
            </select>
          </div>
          <div>
            <label for={`${idPrefix}-phone`}>{T.phoneLabel}</label>
            <input id={`${idPrefix}-phone`} name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength={40} required
              aria-describedby={`${idPrefix}-phone-hint${error ? ` ${idPrefix}-err` : ''}`} aria-invalid={error ? 'true' : undefined}
              value={raw} onInput={(e) => { setRaw(e.currentTarget.value); setError(''); }} />
          </div>
        </div>
        <p class="acct__muted" id={`${idPrefix}-phone-hint`}>{T.phoneHint}</p>
        <button type="submit" class="acct__btn" disabled={busy}>{busy ? T.sending : sendLabel}</button>
        {error && <p class="acct__error" role="alert" id={`${idPrefix}-err`}>{error}</p>}
        {onCancel && <button type="button" class="acct__link" onClick={onCancel}>{cancelLabel}</button>}
      </form>
    );
  }
  return (
    <form class="acct__form" onSubmit={(e) => { e.preventDefault(); check(); }} noValidate data-signin-code>
      <p role="status">{T.codeSentText.split('{phone}')[0]}<strong class="acct__who">{phone}</strong>{T.codeSentText.split('{phone}')[1]}</p>
      <div>
        <label for={`${idPrefix}-code`}>{T.codeLabel}</label>
        <input ref={codeRef} id={`${idPrefix}-code`} class="acct__code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength={12} required
          aria-describedby={error ? `${idPrefix}-err` : undefined} aria-invalid={error ? 'true' : undefined} value={code} onInput={onCode} />
      </div>
      <button type="submit" class="acct__btn" disabled={busy || code.length !== 6}>{busy ? T.verifying : verifyLabel}</button>
      {error && <p class="acct__error" role="alert" id={`${idPrefix}-err`}>{error}</p>}
      <p class="acct__row">
        {wait > 0 ? <span class="acct__muted" aria-live="off">{fill(T.resendIn, { s: wait })}</span>
          : <button type="button" class="acct__link" data-resend onClick={() => send()} disabled={busy}>{T.resend}</button>}
      </p>
      <p class="acct__row">
        <button type="button" class="acct__link" onClick={() => { setStep('phone'); setError(''); setCode(''); }}>{T.otherNumber}</button>
        {onCancel && <button type="button" class="acct__link" onClick={onCancel}>{cancelLabel}</button>}
      </p>
    </form>
  );
}

/** E-mail → "check your inbox". In the app, the link from the e-mail can be pasted. */
function EmailLink({ idPrefix, next }) {
  const [state, setState] = useState('form');   // form | sending | sent
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [paste, setPaste] = useState('');
  const [pasteError, setPasteError] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (state === 'sending') return;
    setState('sending'); setError('');
    const r = await requestLink(email.trim(), next);
    if (r.ok) return setState('sent');
    setState('form');
    setError(r.status === 429 ? msgs.errors.rateLimited : r.status === 0 ? msgs.errors.offline : msgs.errors.generic);
  };
  // In the app: the e-mailed link may open in the browser instead; pasting it signs in on this phone.
  const usePasted = (e) => {
    e.preventDefault();
    const s = paste.trim();
    const m = /(?:token=)?([A-Za-z0-9_-]{40,200})(?:&next=([^\s&#]*))?\s*$/.exec(s) || /token=([A-Za-z0-9_-]{40,200})(?:&next=([^\s&#]*))?/.exec(s);
    if (!m) return setPasteError(true);
    location.href = `/account/?token=${m[1]}${m[2] ? `&next=${m[2]}` : ''}`;
  };
  if (state === 'sent') {
    return (
      <div role="status" data-signin-sent>
        <p class="acct__h2">{T.sentTitle}</p>
        <p>{T.sentText.split('{email}')[0]}<strong class="acct__who">{email.trim()}</strong>{T.sentText.split('{email}')[1]}</p>
        <p class="acct__muted">{T.sentHint}</p>
        {isApp && (
          <form class="acct__form acct__note" onSubmit={usePasted}>
            <p class="acct__muted">{T.appNote}</p>
            <div>
              <label for={`${idPrefix}-paste`}>{T.pasteLabel}</label>
              <input id={`${idPrefix}-paste`} type="text" autocomplete="off" autocapitalize="off" spellcheck={false} value={paste} onInput={(e) => { setPaste(e.currentTarget.value); setPasteError(false); }} />
            </div>
            {pasteError && <p class="acct__error" role="alert">{T.pasteInvalid}</p>}
            <button type="submit" class="acct__btn acct__btn--quiet">{T.pasteButton}</button>
          </form>
        )}
        <button type="button" class="acct__link" onClick={() => { setState('form'); setEmail(''); }}>{T.again}</button>
      </div>
    );
  }
  return (
    <form class="acct__form" onSubmit={submit} data-signin-email>
      <p class="acct__muted">{T.how}</p>
      <div>
        <label for={`${idPrefix}-email`}>{T.emailLabel}</label>
        <input id={`${idPrefix}-email`} name="email" type="email" required maxlength={254} autocomplete="email" inputmode="email" autocapitalize="off" value={email} onInput={(e) => setEmail(e.currentTarget.value)} />
      </div>
      <button type="submit" class="acct__btn" disabled={state === 'sending'}>{state === 'sending' ? T.sending : T.button}</button>
      {error && <p class="acct__error" role="alert">{error}</p>}
    </form>
  );
}

export default function SignIn({ next = '', onSignedIn, idPrefix = 'si' }) {
  const [methods, setMethods] = useState(null);
  const [choice, setChoice] = useState('email');
  useEffect(() => { let live = true; signInMethods().then((m) => { if (live) setMethods(m); }); return () => { live = false; }; }, []);
  if (!apiEnabled) return <p class="acct__note" role="status">{T.unavailable}</p>;
  const wa = Boolean(methods?.whatsapp);
  return (
    <div class="acct__signin" data-signin>
      <div class="acct__choice" role="group" aria-label={T.chooseLabel}>
        <button type="button" class="acct__choice-btn" aria-pressed={choice === 'email'} data-choose="email" onClick={() => setChoice('email')}>{T.chooseEmail}</button>
        <button type="button" class="acct__choice-btn" aria-pressed={choice === 'whatsapp'} data-choose="whatsapp" disabled={!wa}
          aria-describedby={wa ? undefined : `${idPrefix}-wa-off`} onClick={() => setChoice('whatsapp')}>{T.chooseWhatsApp}</button>
      </div>
      {methods && !wa && <p class="acct__muted" id={`${idPrefix}-wa-off`} data-whatsapp-off>{T.whatsappOff}</p>}
      {choice === 'whatsapp' && wa
        ? <><p class="acct__muted">{T.howWhatsApp}</p><PhoneCode idPrefix={`${idPrefix}-wa`} onDone={() => onSignedIn?.()} /></>
        : <EmailLink idPrefix={`${idPrefix}-em`} next={next} />}
    </div>
  );
}
