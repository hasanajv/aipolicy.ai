// The account page's plan section (aipolicy 2.0 Phase 6; docs/COMMERCE.md §12): the reader's subscriptions (status,
// period end, cancel at the end of the period or undo it, "Manage billing" → Stripe's customer portal), institutional
// licence seats (and joining a licence of the reader's e-mail domain by its reference), what the account includes, and —
// only while the account holds API access — the reader's own API keys (ApiKeys.jsx). After Stripe Checkout the reader
// lands on /account/?checkout=success: the plan appears once Stripe's webhook has arrived, so /me is asked again for a
// few seconds. Access itself is decided on the server. Wording: content/account/commerce.json (DRAFT).
import { useEffect, useState } from 'preact/hooks';
import C from '../../content/account/commerce.json';
import F from '../../content/arms/five-arms.json';
import { commerceFetch } from '../../lib/account.js';
import { pricingListed as plansListed } from '../../lib/features.js';
import { fill, dateOf, safeStripeUrl } from './format.js';
import ApiKeys from './ApiKeys.jsx';
import '../../styles/pricing.css';

// An entitlement's `until` is the first moment without access (a licence's end date is inclusive: until = the next midnight).
const lastMoment = (v) => { const t = Date.parse(v); return Number.isNaN(t) ? v : new Date(t - 1000).toISOString(); };
const RUNNING = ['active', 'trialing', 'past_due', 'suspended'];
const CANCELLABLE = ['active', 'trialing', 'past_due'];
const pricingListed = plansListed(F.pricing?.listed);
const LICENCE_RE = /^LIC-[0-9]{4}-[0-9]{4,6}$/;
const POLL_MS = 2000, POLL_TRIES = 10;

function Plan({ s, onChange }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });
  const set = async (path) => {
    setBusy(true); setMsg({ text: '', error: false });
    const r = await commerceFetch(path, { method: 'POST', body: { subscription_id: s.id } });
    setBusy(false); setConfirm(false);
    if (!r.ok) return setMsg({ text: r.data?.message || C.failed, error: true });
    setMsg({ text: path === '/cancel' ? fill(C.cancelled, { date: dateOf(s.period_end) }) : C.resumed, error: false });
    onChange();
  };
  const running = RUNNING.includes(s.status);
  const tone = s.status === 'active' || s.status === 'trialing' ? 'ok' : running ? 'warn' : '';
  let when = '';
  if (s.status === 'trialing' && s.trial_end) when = fill(C.trialEnds, { date: dateOf(s.trial_end) });
  else if (running && s.period_end) when = fill(s.cancel_at_period_end ? C.endsOn : C.renews, { date: dateOf(s.period_end) });
  else if (!running && s.period_end && s.status !== 'incomplete') when = fill(C.endedOn, { date: dateOf(s.period_end) });
  return (
    <li data-subscription={s.id} data-status={s.status}>
      <div class="acct__plan-head">
        <strong>{s.name}</strong>
        <span class={`acct__pill${tone ? ` acct__pill--${tone}` : ''}`}>{C.status[s.status] ?? s.status}</span>
        {s.interval && C.interval[s.interval] && <span class="acct__muted">{C.interval[s.interval]}</span>}
      </div>
      {when && <span class="acct__muted">{when}</span>}
      {s.status === 'past_due' && s.grace_until && <span class="acct__muted">{fill(C.graceUntil, { date: dateOf(s.grace_until) })}</span>}
      {CANCELLABLE.includes(s.status) && (s.cancel_at_period_end
        ? <div class="acct__row"><button type="button" class="acct__small" data-resume disabled={busy} onClick={() => set('/resume')}>{C.resume}</button></div>
        : !confirm
          ? <div class="acct__row"><button type="button" class="acct__small" data-cancel disabled={busy} onClick={() => setConfirm(true)}>{C.cancel}</button></div>
          : <div class="acct__note" data-cancel-confirm>
              <p>{fill(C.cancelConfirm, { date: dateOf(s.period_end) })}</p>
              <div class="acct__row">
                <button type="button" class="acct__btn acct__btn--danger" disabled={busy} onClick={() => set('/cancel')}>{C.cancelYes}</button>
                <button type="button" class="acct__link" onClick={() => setConfirm(false)}>{C.keep}</button>
              </div>
            </div>)}
      <p class={msg.error ? 'acct__error' : 'acct__ok'} role="status">{msg.text}</p>
    </li>
  );
}

function Claim({ initial, onDone }) {
  const [open, setOpen] = useState(Boolean(initial));
  const [ref, setRef] = useState(initial || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', error: false });
  const submit = async (e) => {
    e.preventDefault();
    const v = ref.trim().toUpperCase();
    if (!LICENCE_RE.test(v)) return setMsg({ text: C.claimInvalid, error: true });
    setBusy(true); setMsg({ text: '', error: false });
    const r = await commerceFetch('/licences/claim', { method: 'POST', body: { licence: v } });
    setBusy(false);
    if (r.ok || r.data?.error === 'already_seated') { setMsg({ text: r.ok ? C.claimDone : r.data.message, error: false }); setRef(''); onDone(); return; }
    setMsg({ text: r.data?.message || C.failed, error: true });
  };
  if (!open) return <p><button type="button" class="acct__link" data-claim-open onClick={() => setOpen(true)}>{C.claimOpen}</button></p>;
  return (
    <form class="acct__form" onSubmit={submit} data-claim>
      <strong>{C.claimTitle}</strong>
      <p class="acct__muted">{C.claimText}</p>
      <div>
        <label for="acct-licence">{C.claimLabel}</label>
        <input id="acct-licence" type="text" required maxlength={20} autocapitalize="characters" autocomplete="off" spellcheck={false} placeholder={C.claimPlaceholder} value={ref} onInput={(e) => setRef(e.currentTarget.value)} />
      </div>
      <div class="acct__row"><button type="submit" class="acct__btn" disabled={busy}>{C.claimButton}</button></div>
      <p class={msg.error ? 'acct__error' : 'acct__ok'} role="status">{msg.text}</p>
    </form>
  );
}

/** `onPlan(hasPaid)`: tells the page whether the account holds any paid feature (to word the "free account" line). */
export default function Subscription({ onPlan }) {
  const [me, setMe] = useState(null);
  const [checkout, setCheckout] = useState('');      // '' | waiting | done | slow
  const [licence, setLicence] = useState('');
  const [portal, setPortal] = useState({ busy: false, error: '' });

  const fetchMe = async () => { const r = await commerceFetch('/me'); if (r.ok && r.data) { setMe(r.data); onPlan?.((r.data.entitlements || []).length > 0); } return r.ok ? r.data : null; };
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const fromCheckout = q.get('checkout') === 'success';
    const lic = (q.get('licence') || '').trim().toUpperCase();
    if (LICENCE_RE.test(lic)) setLicence(lic);
    if (fromCheckout || q.has('licence')) history.replaceState(null, '', location.pathname + location.hash);
    (async () => {
      const before = await fetchMe();
      if (!fromCheckout) return;
      const live = (d) => (d?.subscriptions || []).some((s) => ['active', 'trialing'].includes(s.status));
      if (live(before)) return setCheckout('done');
      setCheckout('waiting');
      for (let i = 0; i < POLL_TRIES; i++) {
        await new Promise((ok) => setTimeout(ok, POLL_MS));
        if (live(await fetchMe())) return setCheckout('done');
      }
      setCheckout('slow');
    })();
  }, []);

  const openPortal = async () => {
    setPortal({ busy: true, error: '' });
    const r = await commerceFetch('/portal', { method: 'POST' });
    const url = r.ok ? safeStripeUrl(r.data?.url) : '';
    if (url) { location.href = url; return; }
    setPortal({ busy: false, error: r.data?.message || C.failed });
  };

  if (!me) return checkout ? <section class="acct__section"><p class="acct__note" role="status">{C.checkoutWaiting}</p></section> : null;
  const subs = me.subscriptions || [], seats = me.licences || [], ents = me.entitlements || [];
  // Shown subscriptions: every running one, and the latest ended one for context.
  const shown = [...subs.filter((s) => RUNNING.includes(s.status) || s.status === 'incomplete'), ...subs.filter((s) => !RUNNING.includes(s.status) && s.status !== 'incomplete').slice(0, 1)];
  const anything = subs.length > 0 || seats.length > 0 || ents.length > 0;
  // Before commerce opens, a reader with nothing to see gets no new section (unless arriving from checkout or a licence link).
  if (!anything && !checkout && !licence && !pricingListed) return null;
  const hasApi = ents.some((e) => e.key === 'api_access');
  return (
    <>
      <section class="acct__section" aria-labelledby="acct-plan" data-plan-section>
        <h2 id="acct-plan" class="acct__h2">{C.title}</h2>
        {checkout && <p class={checkout === 'done' ? 'acct__ok' : 'acct__note'} role="status" data-checkout={checkout}>{checkout === 'done' ? C.checkoutDone : checkout === 'slow' ? C.checkoutSlow : C.checkoutWaiting}</p>}
        {!shown.length && !seats.length && <p class="acct__muted">{C.none} {pricingListed && <a href="/pricing/">{C.seePlans}</a>}</p>}
        {shown.length > 0 && <ul class="acct__plans">{shown.map((s) => <Plan s={s} onChange={fetchMe} />)}</ul>}
        {me.portal_available && <>
          <button type="button" class="acct__btn acct__btn--quiet" data-portal disabled={portal.busy} onClick={openPortal}>{C.manage}</button>
          <p class="acct__muted" style="margin-top:8px">{C.manageNote}</p>
          {portal.error && <p class="acct__error" role="alert">{portal.error}</p>}
        </>}
        {seats.length > 0 && <>
          <p class="acct__kind" style="margin-top:16px">{C.licencesTitle}</p>
          <ul class="acct__ents">{seats.map((l) => <li data-licence={l.reference}>{fill(C.licenceLine, { organisation: l.organisation, reference: l.reference, date: dateOf(l.ends_on) })}</li>)}</ul>
        </>}
        {ents.length > 0 && <>
          <p class="acct__kind" style="margin-top:16px">{C.includes}</p>
          <ul class="acct__ents" data-entitlements>{ents.map((e) => <li>{e.label}{e.until ? ` (${fill(C.until, { date: dateOf(lastMoment(e.until)) })})` : ''}</li>)}</ul>
        </>}
        <Claim initial={licence} onDone={fetchMe} />
      </section>
      {hasApi && <ApiKeys />}
    </>
  );
}
