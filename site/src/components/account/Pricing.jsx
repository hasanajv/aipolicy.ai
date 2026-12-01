// The /pricing/ page's plans (aipolicy 2.0 Phase 6; docs/COMMERCE.md §12, §14). Everything shown about a plan comes from
// GET /v1/commerce/products: its name, description, price, what it includes. Nothing is hard-coded, so while the owner has
// published nothing the page says so ("Subscriptions are not open yet") and shows no plan and no price.
// "Subscribe" appears only for a product with purchase === "checkout" while payments_available is true; a signed-in reader
// is sent to Stripe's own Checkout page (POST /v1/commerce/checkout); a signed-out visitor signs in first. Products sold by
// contract lead to the contact form. Wording: content/pricing.json (DRAFT).
import { useEffect, useState } from 'preact/hooks';
import P from '../../content/pricing.json';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { isSignedIn, commerceFetch } from '../../lib/account.js';
import { fill, safeStripeUrl } from './format.js';
import '../../styles/pricing.css';

const money = (n) => {
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n); }
  catch { return `US$${n}`; }
};

function Allowances({ a }) {
  const items = Object.entries(a || {}).filter(([k, v]) => P.allowances[k] && Number.isFinite(Number(v)) && Number(v) > 0).map(([k, v]) => fill(P.allowances[k], { n: Number(v).toLocaleString('en-GB') }));
  return items.length ? <p class="pr-card__allow">{items.join(' · ')}</p> : null;
}

function Product({ p, payments, signedIn }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);   // { text, toAccount? }
  const price = p.price && Number.isFinite(Number(p.price.amount_usd)) ? Number(p.price.amount_usd) : null;
  const subscribe = async () => {
    setBusy(true); setMsg(null);
    const r = await commerceFetch('/checkout', { method: 'POST', body: { product: p.key } });
    const url = r.ok ? safeStripeUrl(r.data?.url) : '';
    if (url) { location.href = url; return; }
    setBusy(false);
    if (r.status === 401) { location.href = P.signInHref; return; }
    if (r.data?.error === 'already_subscribed') return setMsg({ text: P.alreadySubscribed, toAccount: true });
    setMsg({ text: r.data?.error === 'payments_not_set_up' ? P.paymentsNotSetUp : (r.data?.message || P.checkoutFailed) });
  };
  let action;
  if (p.purchase === 'contact') action = <a class="acct__btn acct__btn--quiet" href={P.contactHref}>{P.contact}</a>;
  else if (p.purchase === 'checkout' && payments) {
    action = signedIn
      ? <button type="button" class="acct__btn" data-subscribe={p.key} disabled={busy} onClick={subscribe}>{busy ? P.opening : P.subscribe}</button>
      : <a class="acct__btn" href={P.signInHref} data-subscribe-signin={p.key}>{P.signInToSubscribe}</a>;
  } else action = <p class="acct__muted pr-card__off">{P.notOnline}</p>;
  return (
    <li class="pr-card" data-product={p.key}>
      <h2 class="pr-card__name">{p.name}</h2>
      {price != null && (
        <p class="pr-card__price"><strong>{money(price)}</strong> <span>{P.interval[p.price.interval || p.billing] ?? ''}</span></p>
      )}
      {p.description && <p class="pr-card__desc">{p.description}</p>}
      {Array.isArray(p.entitlements) && p.entitlements.length > 0 && <>
        <p class="pr-card__inc">{P.includes}</p>
        <ul class="pr-card__list">{p.entitlements.map((e) => <li>{e.label}</li>)}</ul>
      </>}
      <Allowances a={p.allowances} />
      {p.trial_days > 0 && <p class="acct__muted">{fill(P.trial, { n: p.trial_days })}</p>}
      <div class="pr-card__act">{action}</div>
      {msg && <p class="acct__error" role="alert">{msg.text} {msg.toAccount && <a href="/account/">{P.toAccount}</a>}</p>}
    </li>
  );
}

export default function Pricing() {
  const [state, setState] = useState('loading');   // loading | failed | ready
  const [data, setData] = useState(null);
  const [cancelled, setCancelled] = useState(false);
  const signedIn = isSignedIn();

  const load = async () => {
    if (!apiEnabled) return setState('failed');
    setState('loading');
    try {
      const res = await fetch(`${API_BASE}/v1/commerce/products`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error(String(res.status));
      const d = await res.json();
      setData({ products: Array.isArray(d.products) ? d.products : [], payments: d.payments_available === true });
      setState('ready');
    } catch { setState('failed'); }
  };
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get('checkout') === 'cancelled') { setCancelled(true); history.replaceState(null, '', location.pathname + location.hash); }
    load();
  }, []);

  return (
    <div class="pr-plans" aria-busy={state === 'loading'} data-state={state === 'ready' ? (data.products.length ? (data.payments ? 'open' : 'no-payments') : 'not-open') : state}>
      {cancelled && <p class="acct__note" role="status">{P.checkoutCancelled}</p>}
      {state === 'loading' && <p role="status" class="acct__muted">{P.loading}</p>}
      {state === 'failed' && <div class="acct__note"><p class="acct__error" role="alert">{P.unavailable}</p>{apiEnabled && <button type="button" class="acct__btn acct__btn--quiet" onClick={load}>{P.retry}</button>}</div>}
      {state === 'ready' && !data.products.length && <p class="acct__note pr-plans__empty" role="status">{P.notOpen}</p>}
      {state === 'ready' && data.products.length > 0 && <>
        {!data.payments && data.products.some((p) => p.purchase === 'checkout') && <p class="acct__note" role="status">{P.paymentsNotSetUp}</p>}
        <ul class="pr-grid">{data.products.map((p) => <Product p={p} payments={data.payments} signedIn={signedIn} />)}</ul>
        <p class="acct__muted">{P.pricesNote}</p>
      </>}
    </div>
  );
}
