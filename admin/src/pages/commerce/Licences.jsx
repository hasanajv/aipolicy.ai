// Commerce → Licences: institutional and data licences — seats, e-mail domain, term, licence terms per dataset (never
// more than the dataset licences allow: CC BY 4.0 for aipolicy's own work, third-party terms kept, the Bias Registry as
// published aggregates only), contract value, and access only once an invoice is paid (or, never for Ask aipolicy, when
// the owner allowed access before payment).
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Field, Button, Dialog, api, toast, errText } from '../../ui.jsx';
import { usd, day, Table, StatusPill, ReasonButton, DemoNote, act, H2 } from './shared.jsx';

const USE = { personal_research: 'Personal research', academic: 'Academic', commercial: 'Commercial', institutional: 'Institutional' };
const REDIS = { none: 'No redistribution', internal: 'Inside the organisation', with_attribution: 'With attribution' };

function NewLicence({ open, onClose, onDone }) {
  const [v, setV] = useState({ organisation_id: '', product_key: 'institutional', seats: '5', starts_on: '', ends_on: '', domain: '', auto_join: false, contract_value_usd: '',
    use: 'institutional', redistribution: 'internal', update_frequency: 'monthly', datasets: 'incident-map, law-and-standards' });
  const set = (k, x) => setV({ ...v, [k]: x });
  const go = async () => {
    const datasets = v.datasets.split(',').map((s) => s.trim()).filter(Boolean).map((d) => ({ dataset: d, scope: d === 'bias-registry' ? 'aggregates_only' : 'published_records' }));
    const body = { organisation_id: v.organisation_id.trim(), product_key: v.product_key, seats: Number(v.seats), starts_on: v.starts_on, ends_on: v.ends_on, auto_join: v.auto_join,
      ...(v.domain ? { domain: v.domain.trim().toLowerCase() } : {}), ...(v.contract_value_usd ? { contract_value_usd: Number(v.contract_value_usd) } : {}),
      terms: { use: v.use, redistribution: v.redistribution, geography: 'worldwide', update_frequency: v.update_frequency, datasets } };
    const r = await api('POST', '/commerce/licences', body);
    if (r.ok) { toast('Draft licence created'); onDone(r.data.id); } else toast(r.data?.detail || r.data?.message || errText(r), 'bad');
  };
  return <Dialog open={open} wide title="New licence (draft)" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Create draft</Button></>}>
    <div class="stack" style="gap:10px">
      <Field label="Customer id" hint="From Customers & deals."><input class="input" value={v.organisation_id} onInput={(e) => set('organisation_id', e.currentTarget.value)} /></Field>
      <Field label="Product key"><input class="input" value={v.product_key} onInput={(e) => set('product_key', e.currentTarget.value)} /></Field>
      <Field label="Seats"><input class="input" type="number" min="1" value={v.seats} onInput={(e) => set('seats', e.currentTarget.value)} /></Field>
      <Field label="Starts"><input class="input" type="date" value={v.starts_on} onInput={(e) => set('starts_on', e.currentTarget.value)} /></Field>
      <Field label="Ends (inclusive)"><input class="input" type="date" value={v.ends_on} onInput={(e) => set('ends_on', e.currentTarget.value)} /></Field>
      <Field label="E-mail domain (optional)"><input class="input" value={v.domain} onInput={(e) => set('domain', e.currentTarget.value)} /></Field>
      <label style="display:flex; gap:8px"><input type="checkbox" checked={v.auto_join} onChange={(e) => set('auto_join', e.currentTarget.checked)} /> Readers of this domain may claim a seat themselves</label>
      <Field label="Contract value (US$, contracted)"><input class="input" type="number" min="0" value={v.contract_value_usd} onInput={(e) => set('contract_value_usd', e.currentTarget.value)} /></Field>
      <Field label="Use"><select class="input" value={v.use} onChange={(e) => set('use', e.currentTarget.value)}>{Object.entries(USE).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
      <Field label="Redistribution"><select class="input" value={v.redistribution} onChange={(e) => set('redistribution', e.currentTarget.value)}>{Object.entries(REDIS).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
      <Field label="Update frequency"><select class="input" value={v.update_frequency} onChange={(e) => set('update_frequency', e.currentTarget.value)}>{['as_published', 'monthly', 'quarterly', 'annual'].map((k) => <option value={k}>{k.replace('_', ' ')}</option>)}</select></Field>
      <Field label="Datasets (ids, comma-separated)" hint="bias-registry is always licensed as its published aggregate tables only."><input class="input" value={v.datasets} onInput={(e) => set('datasets', e.currentTarget.value)} /></Field>
    </div>
  </Dialog>;
}

function Detail({ id, owner }) {
  const { data: l, loading, reload } = useLoad(`/commerce/licences/${id}`);
  const [email, setEmail] = useState('');
  if (loading && !l) return <div class="card"><Loading rows={5} /></div>;
  if (!l) return <div class="card"><Empty title="Licence not found" /></div>;
  const status = (action, text) => <ReasonButton label={action[0].toUpperCase() + action.slice(1)} danger={['suspend', 'cancel', 'expire'].includes(action)} onConfirm={(reason) => act('POST', `/commerce/licences/${l.id}/status`, { action, reason }, 'Done', reload)}>{text}</ReasonButton>;
  const t = l.terms ?? {};
  return <>
    <PageHeader title={`${l.reference} — ${l.organisation}`} sub={`${l.product_name} · ${l.seats_used}/${l.seats} seats · ${l.starts_on} – ${l.ends_on}`} back={{ href: '#/commerce/licences', label: 'Licences' }} />
    <div class="card card__pad stack" style="gap:6px">
      <div><StatusPill s={l.status} /> {l.gives_access ? <span>gives access now{!l.paid && ' (before payment, by the owner’s decision; never Ask aipolicy)'}</span> : <span class="muted">no access: {l.status !== 'active' ? 'not active' : 'no paid invoice yet'}</span>}</div>
      <div>Contract value: {usd(l.contract_value_usd)} · paid invoice: {l.paid ? 'yes' : 'no'}{l.domain && <> · domain {l.domain}{l.auto_join ? ' (readers may claim a seat)' : ''}</>}</div>
      <div><strong>Terms:</strong> {USE[t.use] ?? t.use} use · {REDIS[t.redistribution] ?? t.redistribution} · {Array.isArray(t.geography) ? t.geography.join(', ') : t.geography} · updates {String(t.update_frequency ?? '').replace('_', ' ')}</div>
      <div><strong>Datasets:</strong> {(t.datasets ?? []).map((d) => `${d.dataset} (${d.scope.replace('_', ' ')}; base licence ${t.base_licences?.[d.dataset] ?? '—'})`).join('; ') || '—'}</div>
      <div class="muted">Attribution always required. {t.third_party}</div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px">
        {l.status === 'draft' && status('activate', 'The licence starts. Its seats get access once an invoice for it is paid.')}
        {l.status === 'active' && status('suspend', 'Access stops at once for every seat.')}
        {l.status === 'suspended' && status('reactivate', 'Access returns (if paid).')}
        {['draft', 'active', 'suspended'].includes(l.status) && status('cancel', 'The licence ends now.')}
        {owner && <ReasonButton label={l.access_before_payment ? 'Withdraw access before payment' : 'Allow access before payment'} onConfirm={(reason) => act('POST', `/commerce/licences/${l.id}/access-before-payment`, { allow: !l.access_before_payment, reason }, 'Saved', reload)}>Owner decision. Never covers Ask aipolicy, which always needs a paid invoice.</ReasonButton>}
      </div>
    </div>
    <H2>Seats</H2>
    <div class="card card__pad stack" style="gap:8px">
      <div style="display:flex; gap:8px; align-items:end"><Field label="Give a seat to a reader account (e-mail)"><input class="input" type="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} /></Field>
        <Button size="sm" onClick={async () => { const r = await act('POST', `/commerce/licences/${l.id}/seats`, { email }, 'Seat given', reload); if (r.ok) setEmail(''); }}>Add seat</Button></div>
      <Table empty="No seats yet." rows={l.seat_holders} cols={[{ label: 'Reader', key: 'account' }, { label: 'How', key: 'how' }, { label: 'Since', render: (s) => day(s.assigned_at) }, { label: 'Released', render: (s) => day(s.released_at) },
        { label: '', render: (s) => (s.released_at ? null : <Button size="sm" onClick={() => act('POST', `/commerce/licences/${l.id}/seats/${s.id}/release`, {}, 'Seat released', reload)}>Release</Button>) }]} />
    </div>
    <H2>Invoices</H2>
    <div class="card"><Table empty="No invoices. Record one under Invoices." rows={l.invoices} onRow={(i) => { location.hash = `#/commerce/invoices/${i.id}`; }} cols={[{ label: 'Invoice', render: (i) => i.number ?? 'draft' }, { label: 'Status', render: (i) => <StatusPill s={i.status} /> }, { label: 'Amount', num: true, render: (i) => usd(i.amount_usd) }, { label: 'Paid', render: (i) => day(i.paid_on) }]} /></div>
    <H2>History (append-only)</H2>
    <div class="card"><Table empty="No history." rows={l.events} cols={[{ label: 'When', render: (e) => e.at?.slice(0, 16).replace('T', ' ') }, { label: 'Event', key: 'kind' }, { label: 'By', key: 'actor' }, { label: 'Reason', key: 'reason' }]} /></div>
  </>;
}

export default function Licences({ id, owner }) {
  const { data: d, loading, reload } = useLoad(id ? null : '/commerce/licences');
  const [adding, setAdding] = useState(false);
  if (id) return <Detail id={id} owner={owner} />;
  return <>
    <PageHeader title="Licences" sub="Institutional and data licences. A licence never grants more than the dataset licences allow; individual Bias Registry reports are never licensed." actions={<Button size="sm" onClick={() => setAdding(true)}>New licence</Button>} />
    <DemoNote d={d} />
    <div class="card">{loading && !d ? <Loading rows={5} /> : <Table empty="No licences yet." rows={d?.licences} onRow={(l) => { location.hash = `#/commerce/licences/${l.id}`; }} cols={[
      { label: 'Licence', key: 'reference' }, { label: 'Customer', key: 'organisation' }, { label: 'Product', key: 'product_name' }, { label: 'Status', render: (l) => <StatusPill s={l.status} /> },
      { label: 'Seats', render: (l) => `${l.seats_used}/${l.seats}` }, { label: 'Term', render: (l) => `${l.starts_on} – ${l.ends_on}` }, { label: 'Contract', num: true, render: (l) => usd(l.contract_value_usd) },
      { label: 'Access', render: (l) => (l.gives_access ? 'yes' : 'no') }]} />}</div>
    <NewLicence open={adding} onClose={() => setAdding(false)} onDone={(nid) => { setAdding(false); reload(); location.hash = `#/commerce/licences/${nid}`; }} />
  </>;
}
