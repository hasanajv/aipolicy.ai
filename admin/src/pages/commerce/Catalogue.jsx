// Commerce → Catalogue: plans, add-ons, data licences and API access tiers, each with the entitlements it grants.
// Prices are the OWNER'S decision: a product is a draft with price "not set" until the Super Administrator sets one,
// and only a published product with a price can be sold. Finance Administrators edit drafts.
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Field, Button, Dialog, api, toast, errText } from '../../ui.jsx';
import { usd, Table, StatusPill, ReasonButton, DemoNote, act, H2 } from './shared.jsx';

const FEATURE = { ask_aipolicy: 'Ask aipolicy (in build)', premium_databases: 'Premium database views', advanced_analytics: 'Advanced analytics', premium_downloads: 'Premium downloads', premium_reports: 'Premium reports', api_access: 'API access', institutional_admin: 'Institutional administration' };
const WHY = { price_not_set: 'Price not set (owner decision)', not_published: 'Not published', contact_sales: 'Sold by contract and invoice', not_set_up_for_payment: 'No Stripe test price linked', not_found: '—' };
const BILLING = { month: 'Monthly', year: 'Annual', one_time: 'One-time', invoice: 'By invoice' };

function NewProduct({ open, onClose, onDone, features }) {
  const [f, setF] = useState({ key: '', name: '', kind: 'plan', billing: 'month', entitlements: [] });
  const set = (k, v) => setF({ ...f, [k]: v });
  const save = async () => { const r = await api('POST', '/commerce/products', f); if (r.ok) { toast('Draft product added (no price)'); onDone(r.data.id); } else toast(r.data?.message || errText(r), 'bad'); };
  return <Dialog open={open} title="New draft product" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Add draft</Button></>}>
    <div class="stack" style="gap:10px">
      <Field label="Key (letters, digits, _ and -)"><input class="input" value={f.key} onInput={(e) => set('key', e.currentTarget.value)} /></Field>
      <Field label="Name (draft wording)"><input class="input" value={f.name} onInput={(e) => set('name', e.currentTarget.value)} /></Field>
      <Field label="Kind"><select class="input" value={f.kind} onChange={(e) => set('kind', e.currentTarget.value)}>{['plan', 'addon', 'data_licence', 'api_access', 'service'].map((k) => <option value={k}>{k.replace('_', ' ')}</option>)}</select></Field>
      <Field label="Billing"><select class="input" value={f.billing} onChange={(e) => set('billing', e.currentTarget.value)}>{Object.entries(BILLING).map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
      <Field label="Includes">{features.map((x) => <label style="display:flex; gap:8px"><input type="checkbox" checked={f.entitlements.includes(x)} onChange={(e) => set('entitlements', e.currentTarget.checked ? [...f.entitlements, x] : f.entitlements.filter((y) => y !== x))} />{FEATURE[x] ?? x}</label>)}</Field>
      <p class="muted" style="margin:0">A new product has no price and is not for sale until the owner sets a price and publishes it.</p>
    </div>
  </Dialog>;
}

function Product({ id, owner }) {
  const { data: p, loading, reload } = useLoad(`/commerce/products/${id}`);
  const [price, setPrice] = useState('');
  const [priceId, setPriceId] = useState(null);
  if (loading && !p) return <div class="card"><Loading rows={5} /></div>;
  if (!p) return <div class="card"><Empty title="Product not found" /></div>;
  return <>
    <PageHeader title={p.name} sub={`${p.key} · ${BILLING[p.billing]} · ${p.kind.replace('_', ' ')}`} back={{ href: '#/commerce/catalogue', label: 'Catalogue' }} />
    <div class="card card__pad stack" style="gap:8px">
      <div><StatusPill s={p.status} /> {p.sellable ? <span class="muted">for sale</span> : <span class="muted">not for sale: {WHY[p.not_sellable_because]}</span>}</div>
      <div><strong>Price:</strong> {p.price_usd == null ? 'not set (owner decision)' : `${usd(p.price_usd)}${p.billing === 'month' ? ' a month' : p.billing === 'year' ? ' a year' : ''}`}{p.price_set_by && <span class="muted"> — set by {p.price_set_by}</span>}</div>
      <div><strong>Includes:</strong> {p.entitlements.length ? p.entitlements.map((x) => FEATURE[x] ?? x).join(', ') : 'nothing yet'}</div>
      <div><strong>Trial:</strong> {p.trial_days ? `${p.trial_days} days (authorised by ${p.trial_authorised_by}; also needs the global switch)` : 'none'}</div>
      <div><strong>Stripe test price:</strong> {p.stripe_price_id ?? 'not linked'}</div>
      {p.description && <p class="muted" style="margin:0">{p.description}</p>}
    </div>
    {p.status !== 'retired' && <div class="card card__pad stack" style="gap:10px; margin-top:12px">
      <Field label="Stripe test price id (price_…)" hint="Created by the owner in the Stripe dashboard (test mode). The amount there must equal the price here; payments that differ are listed under Reconciliation.">
        <div style="display:flex; gap:8px"><input class="input" value={priceId ?? p.stripe_price_id ?? ''} onInput={(e) => setPriceId(e.currentTarget.value)} />
          <Button size="sm" onClick={() => act('PUT', `/commerce/products/${p.id}`, { stripe_price_id: (priceId ?? p.stripe_price_id ?? '').trim() || null }, 'Saved', reload)}>Save</Button></div></Field>
      {owner ? <div class="stack" style="gap:10px">
        <Field label="Price in US$ (owner decision)"><input class="input" type="number" min="0.01" step="0.01" value={price} onInput={(e) => setPrice(e.currentTarget.value)} placeholder={p.price_usd ?? 'not set'} /></Field>
        <div style="display:flex; gap:8px; flex-wrap:wrap">
          <ReasonButton label="Set price" disabled={!(Number(price) > 0)} onConfirm={(reason) => act('POST', `/commerce/products/${p.id}/price`, { price_usd: Number(price), reason }, 'Price set', reload)}>Set the price of {p.name} to {usd(Number(price))}.</ReasonButton>
          {p.status === 'draft' && <ReasonButton label="Publish" variant="primary" disabled={p.price_usd == null} onConfirm={(reason) => act('POST', `/commerce/products/${p.id}/publish`, { reason }, 'Published', reload)}>Publish {p.name} at {usd(p.price_usd)}. It appears on the public price list.</ReasonButton>}
          <ReasonButton label="Retire" danger onConfirm={(reason) => act('POST', `/commerce/products/${p.id}/retire`, { reason }, 'Retired', reload)}>No new sales. Existing subscriptions continue.</ReasonButton>
          {['month', 'year'].includes(p.billing) && <ReasonButton label={p.trial_days ? 'Withdraw trial' : 'Authorise a 14-day trial'} onConfirm={(reason) => act('POST', `/commerce/products/${p.id}/trial`, { days: p.trial_days ? 0 : 14, reason }, 'Saved', reload)}>Trials never include Ask aipolicy and also need the global trial switch (Revenue → Owner’s settings).</ReasonButton>}
        </div></div>
        : <p class="muted" style="margin:0">Prices, publishing, trials and retiring are the owner’s decisions (Super Administrator).</p>}
    </div>}
    <H2>History</H2>
    <div class="card"><Table empty="No history." rows={p.history} cols={[{ label: 'When', render: (h) => h.at?.slice(0, 16).replace('T', ' ') }, { label: 'What', key: 'action' }, { label: 'Who', key: 'actor' }, { label: 'Reason', key: 'reason' }]} /></div>
  </>;
}

export default function Catalogue({ id, owner }) {
  const { data: d, loading, reload } = useLoad(id ? null : '/commerce/products');
  const [adding, setAdding] = useState(false);
  if (id) return <Product id={id} owner={owner} />;
  if (loading && !d) return <div class="card"><Loading rows={5} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the catalogue" /></div>;
  return <>
    <PageHeader title="Catalogue" sub={d.note} actions={<Button size="sm" onClick={() => setAdding(true)}>New draft product</Button>} />
    <DemoNote d={d} />
    <div class="card"><Table rows={d.products} empty="No products." onRow={(p) => { location.hash = `#/commerce/catalogue/${p.id}`; }} cols={[
      { label: 'Product', render: (p) => <><strong>{p.name}</strong><div class="muted" style="font-size:12px">{p.key}</div></> },
      { label: 'Billing', render: (p) => BILLING[p.billing] }, { label: 'Includes', render: (p) => p.entitlements.map((x) => FEATURE[x] ?? x).join(', ') || '—' },
      { label: 'Price', num: true, render: (p) => (p.price_usd == null ? <span class="muted">not set</span> : usd(p.price_usd)) },
      { label: 'Status', render: (p) => <StatusPill s={p.status} /> }, { label: 'For sale', render: (p) => (p.sellable ? 'yes' : WHY[p.not_sellable_because]) }]} /></div>
    <NewProduct open={adding} features={d.features} onClose={() => setAdding(false)} onDone={(nid) => { setAdding(false); reload(); location.hash = `#/commerce/catalogue/${nid}`; }} />
  </>;
}
