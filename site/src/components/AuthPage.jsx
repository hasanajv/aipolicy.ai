// /auth/: sign in to a free reader account, by e-mail link or by WhatsApp code (components/account/SignIn.jsx).
// The visual frame is that of design reference pages/Auth.dc.html; there are no passwords and no plans.
// ?next=/page/ (a page on this site): where to go after signing in. Wording: content/account/ui.json.
import { useEffect, useState } from 'preact/hooks';
import Logo from './Logo.jsx';
import SignIn from './account/SignIn.jsx';
import U from '../content/account/ui.json';
import { isSignedIn, onAccountChange, safeNext } from '../lib/account.js';
import '../styles/account.css';

const T = U.auth;

export default function AuthPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [next, setNext] = useState('');
  useEffect(() => {
    setSignedIn(isSignedIn());
    setNext(safeNext(new URLSearchParams(location.search).get('next') || ''));
    return onAccountChange(() => setSignedIn(isSignedIn()));
  }, []);
  const done = () => { location.href = next || '/account/'; };

  return (
    <section class="acct acct--auth" style="max-width:440px; margin:0 auto; padding:100px 32px 140px;">
      <Logo size={40} showWordmark={false} />
      <h1 style="font-family:'Sora', sans-serif; font-weight:700; letter-spacing:-0.01em; font-size:2rem; margin:24px 0 8px;">{T.title}</h1>
      {signedIn ? (
        <>
          <p style="font-size:0.9375rem; color:#4A4F5C; margin:0 0 32px;">{T.signedIn}</p>
          <a class="acct__btn" href="/account/">{T.toAccount}</a>
        </>
      ) : (
        <>
          <p style="font-size:0.9375rem; color:#4A4F5C; margin:0 0 32px;">{T.intro}</p>
          <SignIn next={next} onSignedIn={done} idPrefix="auth" />
          <p class="acct__muted" style="margin-top:24px;">{T.stored} <a href={U.privacyHref}>{U.privacyLink}</a></p>
          <p style="font-size:0.875rem; color:#4A4F5C; margin-top:24px; text-align:center;">{T.noAccountNeeded}</p>
        </>
      )}
    </section>
  );
}
