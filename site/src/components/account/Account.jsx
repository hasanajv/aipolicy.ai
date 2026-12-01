// The reader's account page: completes sign-in from the e-mailed link (?token=, then back to ?next= when given),
// or signs in here (components/account/SignIn.jsx); then shows the ways to sign in (e-mail, WhatsApp: add one,
// remove one while another remains), saved items, followed countries and topics, the e-mail setting, sign out and
// delete; and (Phase 6) the reader's plan, licence seat and API keys (Subscription.jsx). Wording: content/account/ui.json,
// content/account/commerce.json (DRAFT).
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/account/ui.json';
import { isApp } from '../../lib/app-mode.js';
import { appPathFor } from '../../lib/app-links.js';
import { apiEnabled, isSignedIn, openLink, accountFetch, signOut, deleteAccount, savedItems, toggleSaved, safeNext, signInMethods } from '../../lib/account.js';
import SignIn, { PhoneCode } from './SignIn.jsx';
import Subscription from './Subscription.jsx';
import C from '../../content/account/commerce.json';
import '../../styles/account.css';
import { brandify } from '../Brand.jsx';

const T = U.account;
const A = U.auth;
const FREQUENCIES = ['weekly', 'daily', 'off'];
// Saved paths are website paths; the app has the same pages, except that articles open through the live article page.
const href = (path) => (isApp ? appPathFor(path) ?? path : path);

export default function Account() {
  const [state, setState] = useState('starting');   // starting | linkFailed | signedOut | loading | failed | ready
  const [notice, setNotice] = useState('');
  const [me, setMe] = useState(null);
  const [saved, setSaved] = useState([]);
  const [follows, setFollows] = useState([]);
  const [options, setOptions] = useState({ countries: [], topics: [] });
  const [pick, setPick] = useState({ country: '', topic: '' });
  const [followError, setFollowError] = useState('');
  const [alertsMsg, setAlertsMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [methods, setMethods] = useState({ email: true, whatsapp: false });
  const [adding, setAdding] = useState('');            // '' | 'email' | 'phone'
  const [newEmail, setNewEmail] = useState('');
  const [emailSent, setEmailSent] = useState('');
  const [methodMsg, setMethodMsg] = useState({ text: '', error: false });
  const [paid, setPaid] = useState(false);            // the account holds a paid feature (Phase 6): no "Free reader account" line

  const load = async () => {
    if (!isSignedIn()) return setState('signedOut');
    setState('loading');
    const [m, s, f, o] = await Promise.all([accountFetch('/me'), savedItems(true), accountFetch('/follows'), accountFetch('/options')]);
    if (m.status === 401) return setState('signedOut');
    if (!m.ok || !f.ok) return setState('failed');
    setMe(m.data); setSaved(s); setFollows(f.data.follows); if (o.ok) setOptions(o.data);
    setState('ready');
  };

  useEffect(() => {
    (async () => {
      const q = new URLSearchParams(location.search);
      const token = q.get('token');
      const off = q.get('alerts_off');
      if (token || off) history.replaceState(null, '', location.pathname);   // keep the token out of the address bar and history
      if (off && apiEnabled) { await accountFetch('/alerts-off', { method: 'POST', body: { token: off } }); setNotice(T.alertsOffDone); }
      const next = safeNext(q.get('next') || '');
      if (token && apiEnabled) {
        const r = await openLink(token);
        if (r.ok && r.data?.status === 'email_added') setNotice(T.emailAdded);
        else if (r.ok && next) return location.replace(next);   // back to the page whose download or follow needed the account
        else if (!r.ok) {
          setLinkError(r.data?.error === 'sign_in_first' ? T.linkOtherDevice : r.data?.error === 'in_use' ? A.errors.inUse : T.linkFailed);
          if (!isSignedIn()) return setState('linkFailed');
          setNotice(r.data?.error === 'sign_in_first' ? T.linkOtherDevice : r.data?.error === 'in_use' ? A.errors.inUse : T.linkFailed);
        }
      }
      signInMethods().then(setMethods);
      load();
    })();
  }, []);

  const follow = async (kind) => {
    const ref = pick[kind];
    if (!ref) return;
    setFollowError('');
    const r = await accountFetch('/follows', { method: 'POST', body: { kind, ref } });
    if (!r.ok) return setFollowError(r.status === 409 ? T.limit : T.failed);
    setPick({ ...pick, [kind]: '' });
    const f = await accountFetch('/follows'); if (f.ok) setFollows(f.data.follows);
  };
  const unfollow = async (x) => {
    const r = await accountFetch(`/follows/${x.kind}/${encodeURIComponent(x.ref)}`, { method: 'DELETE' });
    if (r.ok) setFollows(follows.filter((y) => y !== x));
  };
  const unsave = async (x) => { if ((await toggleSaved(x)) === false) setSaved(saved.filter((y) => y !== x)); };
  const setFrequency = async (v) => {
    setAlertsMsg('');
    const r = await accountFetch('/me', { method: 'POST', body: { alert_frequency: v } });
    if (r.ok) { setMe({ ...me, alert_frequency: v }); setAlertsMsg(T.alertsSaved); } else setAlertsMsg(T.failed);
  };
  // ---- ways to sign in
  const addEmail = async (e) => {
    e.preventDefault();
    setMethodMsg({ text: '', error: false });
    const r = await accountFetch('/email', { method: 'POST', body: { email: newEmail.trim() } });
    if (r.ok) { setEmailSent(newEmail.trim()); setAdding(''); } else setMethodMsg({ text: r.status === 429 ? T.limit : T.failed, error: true });
  };
  const removeMethod = async (kind) => {
    setMethodMsg({ text: '', error: false });
    const r = await accountFetch(kind === 'email' ? '/email' : '/phone', { method: 'DELETE' });
    if (r.ok) { setMethodMsg({ text: T.methodRemoved, error: false }); load(); } else setMethodMsg({ text: r.status === 409 ? T.lastMethod : T.failed, error: true });
  };
  const onSignOut = async () => { await signOut(); setNotice(T.signedOutDone); setState('signedOut'); };
  const onDelete = async (e) => {
    e.preventDefault();
    if (!confirmDelete) return;
    if (await deleteAccount()) { setNotice(T.deleted); setState('signedOut'); } else setNotice(T.failed);
  };

  const head = <><p class="acct__eyebrow">{U.eyebrow}</p><h1 class="acct__title">{T.title}</h1>{notice && <p class="acct__note" role="status">{notice}</p>}</>;
  if (state === 'starting' || state === 'loading') return <section class="acct" aria-busy="true">{head}<p role="status">{state === 'starting' ? T.signingIn : T.loading}</p></section>;
  if (state === 'linkFailed') return <section class="acct">{head}<p class="acct__error" role="alert">{linkError || T.linkFailed}</p><a class="acct__btn" href="/auth/">{T.newLink}</a></section>;
  if (state === 'signedOut') return <section class="acct">{head}<p>{apiEnabled ? T.signedOutText : U.auth.unavailable}</p>{apiEnabled && <SignIn idPrefix="acct-si" onSignedIn={() => { setNotice(''); signInMethods().then(setMethods); load(); }} />}</section>;
  if (state === 'failed') return <section class="acct">{head}<p class="acct__error" role="alert">{T.failed}</p><button type="button" class="acct__btn" onClick={load}>{T.retry}</button></section>;

  const following = (kind) => follows.filter((f) => f.kind === kind);
  const free = (kind, ref) => !follows.some((f) => f.kind === kind && f.ref === ref);
  return (
    <section class="acct">
      {head}
      <p class="acct__who">{T.signedInAs} <strong data-account-email>{me.email || me.phone}</strong>{!paid && <><br /><span class="acct__muted">{T.free}</span></>}</p>

      <Subscription onPlan={setPaid} />

      <section class="acct__section" aria-labelledby="acct-methods">
        <h2 id="acct-methods" class="acct__h2">{T.methodsTitle}</h2>
        <p class="acct__muted">{T.methodsIntro}</p>
        <ul class="acct__methods">
          <li data-method="email">
            <div><span class="acct__kind">{T.emailMethod}</span>{me.email ? <strong>{me.email}</strong> : <span class="acct__muted">{T.notAdded}</span>}</div>
            {me.email
              ? (me.phone && <button type="button" class="acct__small" data-remove="email" onClick={() => removeMethod('email')}>{T.removeMethod}<span class="visually-hidden">: {T.emailMethod}</span></button>)
              : adding !== 'email' && <button type="button" class="acct__small" data-add="email" onClick={() => { setAdding('email'); setEmailSent(''); }}>{T.addEmail}</button>}
          </li>
          <li data-method="whatsapp">
            <div><span class="acct__kind">{T.whatsappMethod}</span>{me.phone ? <strong>{me.phone}</strong> : <span class="acct__muted">{methods.whatsapp ? T.notAdded : A.whatsappOff}</span>}</div>
            {me.phone
              ? (me.email && <button type="button" class="acct__small" data-remove="whatsapp" onClick={() => removeMethod('phone')}>{T.removeMethod}<span class="visually-hidden">: {T.whatsappMethod}</span></button>)
              : methods.whatsapp && adding !== 'phone' && <button type="button" class="acct__small" data-add="whatsapp" onClick={() => setAdding('phone')}>{T.addWhatsApp}</button>}
          </li>
        </ul>
        {adding === 'email' && (
          <form class="acct__form" onSubmit={addEmail} data-add-email>
            <div>
              <label for="acct-new-email">{A.emailLabel}</label>
              <input id="acct-new-email" type="email" required maxlength={254} autocomplete="email" inputmode="email" autocapitalize="off" value={newEmail} onInput={(e) => setNewEmail(e.currentTarget.value)} />
            </div>
            <div class="acct__row"><button type="submit" class="acct__btn">{T.addEmailButton}</button><button type="button" class="acct__link" onClick={() => setAdding('')}>{T.cancel}</button></div>
          </form>
        )}
        {emailSent && <p class="acct__note" role="status">{T.addEmailSent.split('{email}')[0]}<strong>{emailSent}</strong>{T.addEmailSent.split('{email}')[1]}</p>}
        {adding === 'phone' && (
          <PhoneCode idPrefix="acct-add" start="/phone/start" verify="/phone/verify" sendLabel={T.addWhatsAppButton} verifyLabel={T.addVerify}
            onCancel={() => setAdding('')} cancelLabel={T.cancel} onDone={() => { setAdding(''); setMethodMsg({ text: T.phoneAdded, error: false }); load(); }} />
        )}
        <p class={methodMsg.error ? 'acct__error' : 'acct__ok'} role="status">{methodMsg.text}</p>
      </section>

      <section class="acct__section" aria-labelledby="acct-saved">
        <h2 id="acct-saved" class="acct__h2">{T.savedTitle}</h2>
        {!saved.length ? <p class="acct__muted">{T.savedNone}</p> : (
          <ul class="acct__list">
            {saved.map((x) => (
              <li>
                <div><span class="acct__kind">{T.kinds[x.kind] ?? x.kind}</span><a href={href(x.path)}>{x.title}</a></div>
                <button type="button" class="acct__small" onClick={() => unsave(x)}>{T.remove}<span class="visually-hidden">: {x.title}</span></button>
              </li>
            ))}
          </ul>
        )}
        <p class="acct__muted">{T.savedDeviceNote} <a href="/news/bookmarks/">{T.savedDeviceLink}</a></p>
      </section>

      <section class="acct__section" aria-labelledby="acct-follows">
        <h2 id="acct-follows" class="acct__h2">{T.followsTitle}</h2>
        <p class="acct__muted">{brandify(T.followsIntro)}</p>
        {!follows.length ? <p class="acct__muted">{T.followsNone}</p> : (
          <ul class="acct__chips">
            {follows.map((x) => (
              <li class="acct__chip" data-follow={`${x.kind}:${x.ref}`}><span>{x.name}</span><button type="button" onClick={() => unfollow(x)} aria-label={`${T.unfollow}: ${x.name}`} title={T.unfollow}>×</button></li>
            ))}
          </ul>
        )}
        <div class="acct__add">
          <label for="acct-country">{T.countryLabel}</label>
          <select id="acct-country" value={pick.country} onChange={(e) => setPick({ ...pick, country: e.currentTarget.value })}>
            <option value="">{T.choose}</option>
            {options.countries.filter((c) => free('country', c.code)).map((c) => <option value={c.code}>{c.name}</option>)}
          </select>
          <button type="button" class="acct__btn acct__btn--quiet" data-follow-add="country" disabled={!pick.country} onClick={() => follow('country')}>{T.add}</button>
        </div>
        <div class="acct__add">
          <label for="acct-topic">{T.topicLabel}</label>
          <select id="acct-topic" value={pick.topic} onChange={(e) => setPick({ ...pick, topic: e.currentTarget.value })}>
            <option value="">{T.choose}</option>
            {[['news', T.topicGroupNews], ['hub', T.topicGroupHub]].map(([source, label]) => (
              <optgroup label={label}>{options.topics.filter((t) => t.source === source && free('topic', t.ref)).map((t) => <option value={t.ref}>{t.name}</option>)}</optgroup>
            ))}
          </select>
          <button type="button" class="acct__btn acct__btn--quiet" data-follow-add="topic" disabled={!pick.topic} onClick={() => follow('topic')}>{T.add}</button>
        </div>
        {followError && <p class="acct__error" role="alert">{followError}</p>}
        <p class="visually-hidden" role="status">{following('country').length + following('topic').length}</p>
      </section>

      <section class="acct__section" aria-labelledby="acct-alerts">
        <h2 id="acct-alerts" class="acct__h2">{T.alertsTitle}</h2>
        <p class="acct__muted">{T.alertsIntro}</p>
        {!me.email && <p class="acct__note" data-email-needed>{T.emailNeeded}</p>}
        <fieldset disabled={!me.email}>
          <legend class="visually-hidden">{T.alertsTitle}</legend>
          <div class="acct__radios">
            {FREQUENCIES.map((v) => (
              <label class="acct__radio"><input type="radio" name="alert_frequency" value={v} checked={me.alert_frequency === v} onChange={() => setFrequency(v)} /><span>{T.frequency[v]}</span></label>
            ))}
          </div>
        </fieldset>
        <p class="acct__ok" role="status">{alertsMsg}</p>
      </section>

      <section class="acct__section" aria-labelledby="acct-data">
        <h2 id="acct-data" class="acct__h2">{T.dataTitle}</h2>
        <p class="acct__muted">{T.dataText} <a href={U.privacyHref}>{U.privacyLink}</a></p>
        <button type="button" class="acct__btn acct__btn--quiet" data-sign-out onClick={onSignOut}>{T.signOut}</button>
      </section>

      <section class="acct__section" aria-labelledby="acct-delete">
        <h2 id="acct-delete" class="acct__h2">{T.deleteTitle}</h2>
        <p class="acct__muted">{T.deleteText}</p>
        {paid && <p class="acct__muted" data-delete-plan>{C.deleteNote}</p>}
        <form onSubmit={onDelete}>
          <label class="acct__check"><input type="checkbox" checked={confirmDelete} onChange={(e) => setConfirmDelete(e.currentTarget.checked)} /><span>{T.deleteConfirm}</span></label>
          <button type="submit" class="acct__btn acct__btn--danger" disabled={!confirmDelete}>{T.deleteButton}</button>
        </form>
      </section>
    </section>
  );
}
