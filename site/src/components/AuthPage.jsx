// Sign in to a free reader account: one e-mail field, one button, then "check your inbox".
// There are no passwords and no plans. The link in the e-mail opens /account/, which completes the sign-in.
// Wording: content/account/ui.json.
import { useEffect, useState } from 'preact/hooks';
import Logo from './Logo.jsx';
import U from '../content/account/ui.json';
import msgs from '../content/system-messages.json';
import { isApp } from '../lib/app-mode.js';
import { apiEnabled, isSignedIn, requestLink } from '../lib/account.js';
import '../styles/account.css';

const T = U.auth;

export default function AuthPage() {
  const [state, setState] = useState('form');   // form | sending | sent
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [paste, setPaste] = useState('');
  const [pasteError, setPasteError] = useState(false);
  useEffect(() => { setSignedIn(isSignedIn()); }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (state === 'sending') return;
    setState('sending'); setError('');
    const r = await requestLink(email.trim());
    if (r.ok) return setState('sent');
    setState('form');
    setError(r.status === 429 ? msgs.errors.rateLimited : r.status === 0 ? msgs.errors.offline : msgs.errors.generic);
  };
  // In the app: the e-mailed link may open in the browser instead; pasting it signs in on this phone.
  const usePasted = (e) => {
    e.preventDefault();
    const m = /(?:token=)?([A-Za-z0-9_-]{40,200})\s*$/.exec(paste.trim());
    if (!m) return setPasteError(true);
    location.href = `/account/?token=${m[1]}`;
  };

  return (
    <section class="acct acct--narrow">
      <Logo size={40} showWordmark={false} />
      <h1 class="acct__title" style="margin-top:22px;">{state === 'sent' ? T.sentTitle : T.title}</h1>

      {signedIn ? (
        <>
          <p>{T.signedIn}</p>
          <a class="acct__btn" href="/account/">{T.toAccount}</a>
        </>
      ) : !apiEnabled ? (
        <p class="acct__note" role="status">{T.unavailable}</p>
      ) : state === 'sent' ? (
        <div role="status">
          <p>{T.sentText.split('{email}')[0]}<strong class="acct__who">{email.trim()}</strong>{T.sentText.split('{email}')[1]}</p>
          <p class="acct__muted">{T.sentHint}</p>
          {isApp && (
            <form class="acct__form acct__note" onSubmit={usePasted}>
              <p class="acct__muted">{T.appNote}</p>
              <div>
                <label for="acct-paste">{T.pasteLabel}</label>
                <input id="acct-paste" type="text" autocomplete="off" autocapitalize="off" spellcheck={false} value={paste} onInput={(e) => { setPaste(e.currentTarget.value); setPasteError(false); }} />
              </div>
              {pasteError && <p class="acct__error" role="alert">{T.pasteInvalid}</p>}
              <button type="submit" class="acct__btn acct__btn--quiet">{T.pasteButton}</button>
            </form>
          )}
          <button type="button" class="acct__link" onClick={() => { setState('form'); setEmail(''); }}>{T.again}</button>
        </div>
      ) : (
        <>
          <p>{T.intro}</p>
          <p>{T.how}</p>
          <form class="acct__form" onSubmit={submit}>
            <div>
              <label for="acct-email">{T.emailLabel}</label>
              <input id="acct-email" name="email" type="email" required maxlength={254} autocomplete="email" inputmode="email" autocapitalize="off" value={email} onInput={(e) => setEmail(e.currentTarget.value)} />
            </div>
            <button type="submit" class="acct__btn" disabled={state === 'sending'}>{state === 'sending' ? T.sending : T.button}</button>
            {error && <p class="acct__error" role="alert">{error}</p>}
          </form>
          <p class="acct__muted">{T.stored} <a href={U.privacyHref}>{U.privacyLink}</a></p>
          <p class="acct__muted">{T.noAccountNeeded}</p>
        </>
      )}
    </section>
  );
}
