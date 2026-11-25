// Newsletter sign-up on AIPolicy News: the site's existing double opt-in (POST /v1/subscriptions, as in the footer).
// The address is only stored after the reader confirms through the e-mail they receive.
import { useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import { apiPost, apiEnabled } from '../../lib/api.js';
import { brandify } from '../Brand.jsx';

export default function NewsSignup({ compact = false }) {
  const [state, setState] = useState('idle');
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!apiEnabled) { setErr(U.newsletterOffline); return; }
    const email = e.currentTarget.querySelector('input[type="email"]').value;
    setState('busy'); setErr('');
    const r = await apiPost('/v1/subscriptions', { email, source: `news:${location.pathname}` });
    if (r.ok) return setState('done');
    setState('idle');
    setErr(r.status === 429 ? U.newsletterRate : U.newsletterError);
  };
  return (
    <section class={`np-signup${compact ? ' np-signup--compact' : ''}`} aria-labelledby="np-signup-h">
      <h2 id="np-signup-h" class="np-h3">{brandify(U.newsletterTitle)}</h2>
      <p class="np-signup__intro">{brandify(U.newsletterIntro)}</p>
      {state === 'done' ? <p class="np-signup__thanks" role="status">{U.newsletterThanks}</p> : (
        <form onSubmit={submit} class="np-signup__form">
          <label for={`np-email${compact ? '-c' : ''}`} class="visually-hidden">{U.newsletterLabel}</label>
          <input id={`np-email${compact ? '-c' : ''}`} type="email" required autocomplete="email" placeholder={U.newsletterPlaceholder} />
          <button type="submit" class="np-btn np-btn--ink" disabled={state === 'busy'}>{U.newsletterButton}</button>
        </form>
      )}
      {err && <p class="np-error" role="alert">{err}</p>}
    </section>
  );
}
