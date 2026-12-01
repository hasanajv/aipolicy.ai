// The aipolicy monthly sign-up as a Preact block (News & Publications, AI Policy News, the newsletter archive, the app's
// AI News tab). It is the same sign-up as the footer's (owner request of 1 Dec 2026: one aipolicy monthly subscription):
// texts from content/monthly.json, the same double opt-in endpoint through src/lib/monthly.js. The address is only kept
// after the reader confirms through the e-mail they receive.
import { on } from '../../lib/features.js';
import { useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import M from '../../content/monthly.json';
import { subscribeMonthly, monthlyEnabled } from '../../lib/monthly.js';
import { brandify } from '../Brand.jsx';

export default function NewsSignup({ compact = false }) {
  // Everything visible is Live (owner, 1 Dec 2026): no sign-up until aipolicy monthly can be sent (content/features.json monthlySignup).
  if (!on('monthlySignup')) return null;
  return <Signup compact={compact} />;
}

function Signup({ compact }) {
  const [state, setState] = useState('idle');
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!monthlyEnabled) { setErr(M.offline); return; }
    const email = e.currentTarget.querySelector('input[type="email"]').value;
    setState('busy'); setErr('');
    const r = await subscribeMonthly(email, `${compact ? 'monthly-c' : 'monthly'}:${location.pathname}`);
    if (r.ok) return setState('done');
    setState('idle');
    setErr(r.status === 429 ? U.newsletterRate : U.newsletterError);
  };
  const id = `np-email${compact ? '-c' : ''}`;
  return (
    <section class={`np-signup${compact ? ' np-signup--compact' : ''}`} aria-labelledby={`${id}-h`} data-monthly-signup>
      <h2 id={`${id}-h`} class="np-h3">{brandify(M.title)}</h2>
      <p class="np-signup__intro">{brandify(M.intro)}</p>
      {state === 'done' ? <p class="np-signup__thanks" role="status">{brandify(M.thanks)}</p> : (
        <form onSubmit={submit} class="np-signup__form">
          <label for={id} class="visually-hidden">{M.label}</label>
          <input id={id} type="email" required autocomplete="email" placeholder={M.placeholder} />
          <button type="submit" class="np-btn np-btn--ink" disabled={state === 'busy'}>{M.button}</button>
        </form>
      )}
      {err && <p class="np-error" role="alert">{err}</p>}
    </section>
  );
}
