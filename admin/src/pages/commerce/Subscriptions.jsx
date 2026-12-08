// Commerce → Subscriptions: every subscription (pseudonymous subscriber; no e-mail, no card data), its lifecycle history
// and payments; suspend, reactivate, cancel, expire, change plan (each with a reason). Also reconciliation and the
// webhook log (event id, type and outcome only).
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Chips, Field } from '../../ui.jsx';
import { usd, day, Table, StatusPill, ReasonButton, DemoNote, act, H2 } from './shared.jsx';

const STATUSES = ['all', 'active', 'trialing', 'past_due', 'suspended', 'incomplete', 'cancelled', 'expired', 'refunded'];

function Detail({ id }) {
  const { data: s, loading, reload } = useLoad(`/commerce/subscriptions/${id}`);
  const [plan, setPlan] = useState('');
  if (loading && !s) return <div class="card"><Loading rows={5} /></div>;
  if (!s) return <div class="card"><Empty title="Subscription not found" /></div>;
  const run = (action, extra = {}) => (reason) => act('POST', `/commerce/subscriptions/${s.id}/action`, { action, reason, ...extra }, 'Done', reload);
  return <>
    <PageHeader title={`Subscription #${s.id}`} sub={`${s.account} · ${s.product ?? s.plan} · managed by ${s.provider ?? '—'}`} back={{ href: '#/commerce/subscriptions', label: 'Subscriptions' }} />
    <div class="card card__pad stack" style="gap:6px">
      <div><StatusPill s={s.status} /> {s.paid_now ? <span class="muted">paid for the current period</span> : <span class="muted">no paid current period: no access</span>}</div>
      <div>Period {day(s.period_start)} – {day(s.period_end)}{s.cancel_at_period_end && <strong> · cancels at period end</strong>}{s.grace_until && <> · grace until {day(s.grace_until)}</>}</div>
      <div class="muted">Includes: {(s.features ?? []).join(', ') || '—'}</div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px">
        {['active', 'trialing', 'past_due'].includes(s.status) && <ReasonButton label="Suspend" danger onConfirm={run('suspend')}>Access stops at once (e.g. a payment dispute). Reactivating restores the previous status.</ReasonButton>}
        {s.status === 'suspended' && <ReasonButton label="Reactivate" onConfirm={run('reactivate')}>Restores the status before the suspension.</ReasonButton>}
        {!['cancelled', 'expired', 'refunded'].includes(s.status) && <ReasonButton label="Cancel now" danger onConfirm={run('cancel')}>Access stops at once. A Stripe subscription must also be cancelled in Stripe; its webhook then confirms it.</ReasonButton>}
        {['active', 'trialing', 'past_due'].includes(s.status) && <><Field label="Change plan to (product key)"><input class="input" value={plan} onInput={(e) => setPlan(e.currentTarget.value)} /></Field>
          <ReasonButton label="Change plan" disabled={!plan} onConfirm={run('change_product', { product_key: plan.trim() })}>Upgrade or downgrade: the features follow the new product at once.</ReasonButton></>}
      </div>
    </div>
    <H2>Payments</H2>
    <div class="card"><Table empty="No payment." rows={s.payments} cols={[{ label: 'Status', render: (p) => <StatusPill s={p.status} /> }, { label: 'Amount', num: true, render: (p) => usd(p.amount_usd) },
      { label: 'Refunded', num: true, render: (p) => (p.amount_refunded_usd ? usd(p.amount_refunded_usd) : '—') }, { label: 'Period', render: (p) => `${day(p.period_start)} – ${day(p.period_end)}` }, { label: 'Paid / failed', render: (p) => day(p.paid_at ?? p.failed_at) }]} /></div>
    <H2>History (append-only)</H2>
    <div class="card"><Table empty="No history." rows={s.events} cols={[{ label: 'When', render: (e) => e.at?.slice(0, 16).replace('T', ' ') }, { label: 'Event', key: 'kind' }, { label: 'From → to', render: (e) => `${e.from_status ?? '—'} → ${e.to_status ?? '—'}` },
      { label: 'By', render: (e) => `${e.actor} (${e.source})` }, { label: 'Reason', render: (e) => e.detail?.reason ?? '' }]} /></div>
  </>;
}

export default function Subscriptions({ id }) {
  const [status, setStatus] = useState('all');
  const { data: d, loading } = useLoad(id ? null : `/commerce/subscriptions${status === 'all' ? '' : `?status=${status}`}`);
  const { data: rec, reload: reloadRec } = useLoad(id ? null : '/commerce/reconciliation');
  if (id) return <Detail id={id} />;
  return <>
    <PageHeader title="Subscriptions" sub="Monthly and annual plans paid through Stripe. Payments are not set up yet (owner decision 13: at a later stage), so no plan can be bought. Access needs a paid current period; expired, unpaid, refunded and suspended subscriptions give nothing." />
    <DemoNote d={d} />
    <Chips label="Status" value={status} onChange={setStatus} items={STATUSES.map((s) => ({ id: s, label: s.replace('_', ' ') }))} />
    <div class="card" style="margin-top:10px">{loading && !d ? <Loading rows={5} /> : <Table empty="No subscriptions yet." rows={d?.subscriptions} onRow={(s) => { location.hash = `#/commerce/subscriptions/${s.id}`; }} cols={[
      { label: '#', key: 'id' }, { label: 'Subscriber', key: 'account' }, { label: 'Plan', render: (s) => s.product ?? s.plan }, { label: 'Status', render: (s) => <StatusPill s={s.status} /> },
      { label: 'Paid now', render: (s) => (s.paid_now ? 'yes' : 'no') }, { label: 'Period ends', render: (s) => day(s.period_end) }, { label: 'Cancels at end', render: (s) => (s.cancel_at_period_end ? 'yes' : '') }]} />}</div>
    {d?.privacy && <p class="muted" style="font-size:12.5px">{d.privacy}</p>}
    <H2>Reconciliation</H2>
    <div class="card card__pad stack" style="gap:8px">
      <p class="muted" style="margin:0">{rec?.note}</p>
      <div style="display:flex; gap:8px"><ReasonButton label="Run the expiry sweep" onConfirm={() => act('POST', '/commerce/sweep', undefined, 'Sweep done', reloadRec)}>Closes subscriptions whose period has ended and licences past their end date. Access already stops at the end of a period.</ReasonButton></div>
      <strong>Payments that differ from the catalogue price</strong>
      <Table empty="None." rows={rec?.price_mismatch} cols={[{ label: 'Product', key: 'key' }, { label: 'Catalogue', num: true, render: (r) => usd(r.price_usd) }, { label: 'Paid', num: true, render: (r) => usd(r.amount_usd) }, { label: 'When', render: (r) => day(r.paid_at) }]} />
      <strong>Webhook events to check</strong>
      <Table empty="None." rows={rec?.webhook_events_to_check} cols={[{ label: 'Event', key: 'id' }, { label: 'Type', key: 'type' }, { label: 'Outcome', key: 'outcome' }, { label: 'Note', key: 'note' }, { label: 'Attempts', key: 'attempts', num: true }]} />
      <strong>Deleted accounts still billed in Stripe</strong>
      <Table empty="None." rows={rec?.deleted_accounts_still_billed} onRow={(s) => { location.hash = `#/commerce/subscriptions/${s.id}`; }} cols={[{ label: '#', key: 'id' }, { label: 'Plan', key: 'plan' }, { label: 'Status', render: (s) => <StatusPill s={s.status} /> }, { label: 'Period ends', render: (s) => day(s.current_period_end) }]} />
      <p class="muted" style="margin:0; font-size:12.5px">A reader deleted the account but Stripe did not confirm the cancellation (payments not set up, or Stripe unreachable). Retried daily by the commerce sweep; if one stays here, cancel it in the Stripe dashboard.</p>
      <strong>Active licences without a paid invoice</strong>
      <Table empty="None." rows={rec?.active_licences_without_paid_invoice} cols={[{ label: 'Licence', key: 'reference' }, { label: 'Customer', key: 'organisation' }, { label: 'Access before payment', render: (r) => (r.access_before_payment ? 'allowed by the owner' : 'no access') }]} />
    </div>
  </>;
}
