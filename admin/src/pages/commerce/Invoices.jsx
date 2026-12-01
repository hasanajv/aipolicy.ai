// Commerce → Invoices: institutional invoices recorded by hand. Contracted (the licence's value) → invoiced (issued:
// number, date, due date; amount fixed from then on) → collected (paid: the day and amount received). Void or write off
// with a reason; refunds recorded with a reason. Never deleted.
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Field, Button, Dialog, Chips, api, toast, errText } from '../../ui.jsx';
import { usd, day, Table, StatusPill, ReasonButton, DemoNote, act, H2 } from './shared.jsx';

function NewInvoice({ open, onClose, onDone }) {
  const [v, setV] = useState({ organisation_id: '', licence_id: '', description: '', amount_usd: '' });
  const set = (k, x) => setV({ ...v, [k]: x });
  const go = async () => {
    const r = await api('POST', '/commerce/invoices', { organisation_id: v.organisation_id.trim(), ...(v.licence_id.trim() ? { licence_id: v.licence_id.trim() } : {}), description: v.description, amount_usd: Number(v.amount_usd) });
    if (r.ok) { toast('Draft invoice recorded'); onDone(r.data.id); } else toast(r.data?.message || errText(r), 'bad');
  };
  return <Dialog open={open} title="New draft invoice" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Save draft</Button></>}>
    <div class="stack" style="gap:10px">
      <Field label="Customer id"><input class="input" value={v.organisation_id} onInput={(e) => set('organisation_id', e.currentTarget.value)} /></Field>
      <Field label="Licence id (optional)"><input class="input" value={v.licence_id} onInput={(e) => set('licence_id', e.currentTarget.value)} /></Field>
      <Field label="Description"><input class="input" value={v.description} onInput={(e) => set('description', e.currentTarget.value)} /></Field>
      <Field label="Amount (US$)"><input class="input" type="number" min="0.01" step="0.01" value={v.amount_usd} onInput={(e) => set('amount_usd', e.currentTarget.value)} /></Field>
    </div>
  </Dialog>;
}

function Detail({ id }) {
  const { data: i, loading, reload } = useLoad(`/commerce/invoices/${id}`);
  const [due, setDue] = useState('');
  const [paid, setPaid] = useState({ on: new Date().toISOString().slice(0, 10), amount: '', ref: '' });
  const [refund, setRefund] = useState('');
  if (loading && !i) return <div class="card"><Loading rows={5} /></div>;
  if (!i) return <div class="card"><Empty title="Invoice not found" /></div>;
  return <>
    <PageHeader title={i.number ?? 'Draft invoice'} sub={`${i.organisation}${i.licence ? ` · ${i.licence}` : ''} · ${usd(i.amount_usd)}`} back={{ href: '#/commerce/invoices', label: 'Invoices' }} />
    <div class="card card__pad stack" style="gap:8px">
      <div><StatusPill s={i.status} />{i.overdue && <strong> overdue</strong>} <span class="muted">{i.description}</span></div>
      <div>Issued {day(i.issued_on)} · due {day(i.due_on)} · paid {day(i.paid_on)} {i.paid_amount_usd != null && `(${usd(i.paid_amount_usd)}${i.payment_reference ? `, ${i.payment_reference}` : ''})`}</div>
      {i.closed_reason && <div class="muted">Reason: {i.closed_reason}</div>}
      {i.status === 'draft' && <div style="display:flex; gap:8px; align-items:end"><Field label="Due on"><input class="input" type="date" value={due} onInput={(e) => setDue(e.currentTarget.value)} /></Field>
        <Button variant="primary" size="sm" disabled={!due} onClick={() => act('POST', `/commerce/invoices/${i.id}/issue`, { due_on: due }, 'Invoice issued (counts as invoiced)', reload)}>Issue</Button></div>}
      {i.status === 'issued' && <div style="display:flex; gap:8px; align-items:end; flex-wrap:wrap">
        <Field label="Received on"><input class="input" type="date" value={paid.on} onInput={(e) => setPaid({ ...paid, on: e.currentTarget.value })} /></Field>
        <Field label="Amount received (US$)"><input class="input" type="number" step="0.01" value={paid.amount} placeholder={i.amount_usd} onInput={(e) => setPaid({ ...paid, amount: e.currentTarget.value })} /></Field>
        <Field label="Payment reference"><input class="input" value={paid.ref} onInput={(e) => setPaid({ ...paid, ref: e.currentTarget.value })} /></Field>
        <Button variant="primary" size="sm" onClick={() => act('POST', `/commerce/invoices/${i.id}/paid`, { paid_on: paid.on, amount_usd: Number(paid.amount || i.amount_usd), ...(paid.ref ? { reference: paid.ref } : {}) }, 'Payment recorded (counts as collected)', reload)}>Record payment</Button>
        <ReasonButton label="Write off" danger onConfirm={(reason) => act('POST', `/commerce/invoices/${i.id}/write-off`, { reason }, 'Written off', reload)}>The invoice will not be paid. It stays on record.</ReasonButton></div>}
      {['draft', 'issued'].includes(i.status) && <div><ReasonButton label="Void" danger onConfirm={(reason) => act('POST', `/commerce/invoices/${i.id}/void`, { reason }, 'Voided', reload)}>The invoice is cancelled and stays on record.</ReasonButton></div>}
      {i.status === 'paid' && <div style="display:flex; gap:8px; align-items:end"><Field label="Refund (US$)"><input class="input" type="number" step="0.01" value={refund} onInput={(e) => setRefund(e.currentTarget.value)} /></Field>
        <ReasonButton label="Record refund" disabled={!(Number(refund) > 0)} onConfirm={(reason) => act('POST', `/commerce/invoices/${i.id}/refund`, { amount_usd: Number(refund), reason }, 'Refund recorded', reload)}>Reduces collected revenue in the month of the refund.</ReasonButton></div>}
    </div>
    <H2>History (append-only)</H2>
    <div class="card"><Table empty="No history." rows={i.events} cols={[{ label: 'When', render: (e) => e.at?.slice(0, 16).replace('T', ' ') }, { label: 'Event', key: 'kind' }, { label: 'By', key: 'actor' }, { label: 'Reason', key: 'reason' }]} /></div>
    {i.refunds?.length > 0 && <><H2>Refunds</H2><div class="card"><Table rows={i.refunds} cols={[{ label: 'When', render: (r) => day(r.at) }, { label: 'Amount', num: true, render: (r) => usd(r.amount_usd) }, { label: 'Reason', key: 'reason' }]} /></div></>}
  </>;
}

export default function Invoices({ id }) {
  const [status, setStatus] = useState('all');
  const { data: d, loading, reload } = useLoad(id ? null : `/commerce/invoices${status === 'all' ? '' : `?status=${status}`}`);
  const [adding, setAdding] = useState(false);
  if (id) return <Detail id={id} />;
  return <>
    <PageHeader title="Invoices" sub={d?.note ?? 'Institutional invoices, recorded by hand.'} actions={<Button size="sm" onClick={() => setAdding(true)}>New invoice</Button>} />
    <DemoNote d={d} />
    <Chips label="Status" value={status} onChange={setStatus} items={['all', 'draft', 'issued', 'paid', 'void', 'written_off'].map((s) => ({ id: s, label: s.replace('_', ' ') }))} />
    <div class="card" style="margin-top:10px">{loading && !d ? <Loading rows={5} /> : <Table empty="No invoices." rows={d?.invoices} onRow={(i) => { location.hash = `#/commerce/invoices/${i.id}`; }} cols={[
      { label: 'Invoice', render: (i) => i.number ?? 'draft' }, { label: 'Customer', key: 'organisation' }, { label: 'Status', render: (i) => <><StatusPill s={i.status} />{i.overdue && <strong> overdue</strong>}</> },
      { label: 'Amount', num: true, render: (i) => usd(i.amount_usd) }, { label: 'Issued', render: (i) => day(i.issued_on) }, { label: 'Due', render: (i) => day(i.due_on) }, { label: 'Paid', render: (i) => day(i.paid_on) }]} />}</div>
    <NewInvoice open={adding} onClose={() => setAdding(false)} onDone={(nid) => { setAdding(false); reload(); location.hash = `#/commerce/invoices/${nid}`; }} />
  </>;
}
