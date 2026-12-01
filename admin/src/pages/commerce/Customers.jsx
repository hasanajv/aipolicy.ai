// Commerce → Customers & deals (CRM): organisations and individual customers, contacts (minimum personal data; erasable),
// notes (append-only), and the pipeline for institutional deals and advisory, training and research services.
// Advisory firewall (CLAUDE.md rule 8): the CRM holds no Registry case or research data; an advisory deal shows only
// whether Advisory's independence review is cleared, and cannot be won before it is. Advisors have no access here.
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Field, Button, Dialog, Search, api, toast, errText, Tabs } from '../../ui.jsx';
import { usd, day, Table, StatusPill, ReasonButton, DemoNote, act, H2 } from './shared.jsx';

const SEGMENT = { individual: 'Individual', professional: 'Professional', academic: 'Academic and research', institutional: 'Institutional', enterprise: 'Enterprise', government: 'Government', international_org: 'International organisation', civil_society: 'Civil society', company: 'Company' };
const SERVICE = { institutional_subscription: 'Institutional subscription', enterprise: 'Enterprise access', data_licence: 'Data licence', api_access: 'API access', training: 'Training', research_service: 'Research service', advisory: 'Advisory', sponsorship: 'Sponsorship', report: 'Report' };
const STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
const INDEP = { cleared: 'Independence review cleared', pending: 'Independence review pending', not_cleared: 'Independence review not cleared' };

function Form({ open, title, fields, onClose, onSave }) {
  const [v, setV] = useState({});
  return <Dialog open={open} title={title} onClose={() => { setV({}); onClose(); }} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={async () => { if (await onSave(v)) setV({}); }}>Save</Button></>}>
    <div class="stack" style="gap:10px">{fields.map((f) => <Field label={f.label} hint={f.hint}>{f.options
      ? <select class="input" value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.currentTarget.value })}><option value="">—</option>{Object.entries(f.options).map(([k, l]) => <option value={k}>{l}</option>)}</select>
      : f.long ? <textarea class="input" rows={3} value={v[f.key] ?? ''} onInput={(e) => setV({ ...v, [f.key]: e.currentTarget.value })} />
      : <input class="input" type={f.type ?? 'text'} value={v[f.key] ?? ''} onInput={(e) => setV({ ...v, [f.key]: e.currentTarget.value })} />}</Field>)}</div>
  </Dialog>;
}
const clean = (v, nums = []) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x != null).map(([k, x]) => [k, nums.includes(k) ? Number(x) : x]));
const save = async (method, path, body, done) => { const r = await api(method, path, body); if (r.ok) { toast(done); return r; } toast(r.data?.message || errText(r), 'bad'); return null; };

function Deals({ deals, reload }) {
  return <Table empty="No deals." rows={deals} cols={[
    { label: 'Deal', render: (d) => <><strong>{d.title}</strong><div class="muted" style="font-size:12px">{d.organisation}</div></> }, { label: 'Service', render: (d) => SERVICE[d.service] },
    { label: 'Stage', render: (d) => <StatusPill s={d.stage} /> }, { label: 'Value', num: true, render: (d) => usd(d.value_usd) }, { label: '%', num: true, render: (d) => d.probability_pct ?? '—' },
    { label: 'Close', render: (d) => day(d.expected_close) },
    { label: 'Advisory', render: (d) => (d.engagement ? INDEP[d.engagement.independence] ?? '—' : '') },
    { label: '', render: (d) => (['won', 'lost'].includes(d.stage) ? null : <select class="input" aria-label="Move to stage" value="" onChange={(e) => e.currentTarget.value && act('POST', `/commerce/deals/${d.id}/stage`, { stage: e.currentTarget.value, ...(e.currentTarget.value === 'lost' ? { reason: 'marked lost' } : {}) }, 'Stage changed', reload)}>
      <option value="">Move to…</option>{STAGES.filter((s) => s !== d.stage).map((s) => <option value={s}>{s}</option>)}</select>) }]} />;
}

function Organisation({ id }) {
  const { data: o, loading, reload } = useLoad(`/commerce/organisations/${id}`);
  const [dlg, setDlg] = useState(null);
  if (loading && !o) return <div class="card"><Loading rows={5} /></div>;
  if (!o) return <div class="card"><Empty title="Customer not found" /></div>;
  return <>
    <PageHeader title={o.name} sub={`${SEGMENT[o.segment]}${o.country ? ` · ${o.country}` : ''}${o.domain ? ` · ${o.domain}` : ''}${o.archived_at ? ' · archived' : ''}`} back={{ href: '#/commerce/customers', label: 'Customers & deals' }}
      actions={<><Button size="sm" onClick={() => setDlg('contact')}>Add contact</Button><Button size="sm" onClick={() => setDlg('note')}>Add note</Button><Button size="sm" onClick={() => setDlg('deal')}>Add deal</Button>
        {!o.archived_at && <ReasonButton label="Archive" onConfirm={(reason) => act('POST', `/commerce/organisations/${o.id}/archive`, { reason }, 'Archived', reload)}>The customer stays on record with its history.</ReasonButton>}</>} />
    <H2>Contacts</H2>
    <div class="card"><Table empty="No contacts." rows={o.contacts} cols={[{ label: 'Name', render: (c) => c.erased_at ? <span class="muted">erased {day(c.erased_at)}</span> : c.name }, { label: 'Role', key: 'role' }, { label: 'E-mail', key: 'email' },
      { label: '', render: (c) => (c.erased_at ? null : <ReasonButton label="Erase" danger onConfirm={(reason) => act('POST', `/commerce/contacts/${c.id}/erase`, { reason }, 'Contact erased', reload)}>Removes the name, role and e-mail address (an erasure request). The row stays without them.</ReasonButton>) }]} /></div>
    <H2>Deals</H2>
    <div class="card"><Deals deals={o.deals} reload={reload} /></div>
    <H2>Licences and invoices</H2>
    <div class="card"><Table empty="No licences." rows={o.licences} onRow={(l) => { location.hash = `#/commerce/licences/${l.id}`; }} cols={[{ label: 'Licence', key: 'reference' }, { label: 'Product', key: 'product' }, { label: 'Status', render: (l) => <StatusPill s={l.status} /> }, { label: 'Term', render: (l) => `${l.starts_on} – ${l.ends_on}` }, { label: 'Contract', num: true, render: (l) => usd(l.contract_value_usd) }]} />
      <Table empty="No invoices." rows={o.invoices} onRow={(i) => { location.hash = `#/commerce/invoices/${i.id}`; }} cols={[{ label: 'Invoice', render: (i) => i.number ?? 'draft' }, { label: 'Status', render: (i) => <StatusPill s={i.status} /> }, { label: 'Amount', num: true, render: (i) => usd(i.amount_usd) }, { label: 'Due', render: (i) => day(i.due_on) }]} /></div>
    <H2>Notes (append-only)</H2>
    <div class="card"><Table empty="No notes." rows={o.notes} cols={[{ label: 'When', render: (n) => n.at?.slice(0, 16).replace('T', ' ') }, { label: 'Kind', key: 'kind' }, { label: 'Note', key: 'body' }, { label: 'By', key: 'author' }]} /></div>
    <Form open={dlg === 'contact'} title="Add contact" onClose={() => setDlg(null)} fields={[{ key: 'name', label: 'Name' }, { key: 'role', label: 'Role' }, { key: 'email', label: 'Work e-mail (optional)', type: 'email' }]}
      onSave={async (v) => { const r = await save('POST', `/commerce/organisations/${o.id}/contacts`, clean(v), 'Contact added'); if (r) { setDlg(null); reload(); } return !!r; }} />
    <Form open={dlg === 'note'} title="Add note" onClose={() => setDlg(null)} fields={[{ key: 'kind', label: 'Kind', options: { note: 'Note', call: 'Call', email: 'E-mail', meeting: 'Meeting', renewal: 'Renewal' } }, { key: 'body', label: 'Note (no Registry case or research details)', long: true }]}
      onSave={async (v) => { const r = await save('POST', `/commerce/organisations/${o.id}/notes`, clean(v), 'Note added'); if (r) { setDlg(null); reload(); } return !!r; }} />
    <Form open={dlg === 'deal'} title="Add deal" onClose={() => setDlg(null)} fields={[{ key: 'title', label: 'Title' }, { key: 'service', label: 'Service', options: SERVICE }, { key: 'value_usd', label: 'Value (US$, estimate until won)', type: 'number' },
      { key: 'probability_pct', label: 'Probability (%)', type: 'number' }, { key: 'expected_close', label: 'Expected close', type: 'date' }, { key: 'engagement_id', label: 'Advisory engagement id (advisory deals only)', hint: 'Only its stage and whether the independence review is cleared are shown here.' }]}
      onSave={async (v) => { const r = await save('POST', '/commerce/deals', { organisation_id: o.id, ...clean(v, ['value_usd', 'probability_pct']) }, 'Deal added'); if (r) { setDlg(null); reload(); } return !!r; }} />
  </>;
}

export default function Customers({ id }) {
  const [tab, setTab] = useState('customers');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const { data: d, loading, reload } = useLoad(id ? null : `/commerce/organisations${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const { data: deals, reload: reloadDeals } = useLoad(id ? null : '/commerce/deals');
  if (id) return <Organisation id={id} />;
  return <>
    <PageHeader title="Customers & deals" sub="Customer profiles, contacts, notes and the pipeline for institutional deals and advisory, training and research services. No Registry case or research data is kept here." actions={<Button size="sm" onClick={() => setAdding(true)}>Add customer</Button>} />
    <DemoNote d={d} />
    <Tabs value={tab} onChange={setTab} tabs={[{ id: 'customers', label: 'Customers' }, { id: 'deals', label: 'Pipeline' }]} />
    {tab === 'customers' ? <>
      <Search value={q} onInput={setQ} label="Search customers" placeholder="Name or domain" />
      <div class="card" style="margin-top:10px">{loading && !d ? <Loading rows={5} /> : <Table empty="No customers yet." rows={d?.organisations} onRow={(o) => { location.hash = `#/commerce/customers/${o.id}`; }} cols={[
        { label: 'Customer', render: (o) => <><strong>{o.name}</strong>{o.archived_at && <span class="muted"> (archived)</span>}</> }, { label: 'Segment', render: (o) => SEGMENT[o.segment] }, { label: 'Country', key: 'country' },
        { label: 'Active licences', key: 'active_licences', num: true }, { label: 'Open deals', key: 'open_deals', num: true }, { label: 'Outstanding', num: true, render: (o) => usd(o.outstanding_usd) }]} />}</div>
    </> : <div class="card">{deals ? <><p class="muted">{deals.firewall}</p><Deals deals={deals.deals} reload={reloadDeals} /></> : <Loading rows={4} />}</div>}
    <Form open={adding} title="Add customer" onClose={() => setAdding(false)} fields={[{ key: 'name', label: 'Name' }, { key: 'segment', label: 'Segment', options: SEGMENT }, { key: 'kind', label: 'Kind', options: { organisation: 'Organisation', individual: 'Individual' } },
      { key: 'country', label: 'Country (ISO code, e.g. CH)' }, { key: 'domain', label: 'E-mail domain (e.g. example.org)' }]}
      onSave={async (v) => { const r = await save('POST', '/commerce/organisations', clean({ ...v, country: v.country?.toUpperCase(), domain: v.domain?.toLowerCase() }), 'Customer added'); if (r) { setAdding(false); reload(); } return !!r; }} />
  </>;
}
