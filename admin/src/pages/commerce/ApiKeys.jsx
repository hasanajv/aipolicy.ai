// Commerce → API keys of paying customers: issued to a customer organisation or a reader account, scope 'premium',
// per-key rate limit; stored only as a hash and shown ONCE; revoked, never deleted. A key opens the premium endpoints only
// while its holder has an active API access plan. Free keys without a holder stay under Settings → Public API.
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Field, Button, Dialog, api, toast, errText, copy } from '../../ui.jsx';
import { day, Table, StatusPill, ReasonButton, DemoNote, act } from './shared.jsx';

export default function ApiKeys() {
  const { data: d, loading, reload } = useLoad('/commerce/api-keys');
  const [v, setV] = useState({ name: '', organisation_id: '', account_email: '', requests_per_minute: '600' });
  const [shown, setShown] = useState(null);
  const issue = async () => {
    const r = await api('POST', '/commerce/api-keys', { name: v.name, ...(v.organisation_id.trim() ? { organisation_id: v.organisation_id.trim() } : { account_email: v.account_email.trim() }), requests_per_minute: Number(v.requests_per_minute) });
    if (r.ok) { setShown(r.data.key); setV({ ...v, name: '' }); reload(); } else toast(r.data?.message || errText(r), 'bad');
  };
  return <>
    <PageHeader title="Customer API keys" sub={d?.note ?? ''} />
    <DemoNote d={d} />
    <div class="card card__pad stack" style="gap:10px">
      <p class="muted" style="margin:0">Premium endpoints now: {(d?.premium_endpoints ?? []).join(', ') || '—'}. No existing public endpoint is premium unless the owner lists it (Revenue → Owner’s settings).</p>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:10px">
        <Field label="Key name"><input class="input" value={v.name} onInput={(e) => setV({ ...v, name: e.currentTarget.value })} /></Field>
        <Field label="Customer id (organisation)"><input class="input" value={v.organisation_id} onInput={(e) => setV({ ...v, organisation_id: e.currentTarget.value })} /></Field>
        <Field label="…or reader account e-mail"><input class="input" type="email" value={v.account_email} onInput={(e) => setV({ ...v, account_email: e.currentTarget.value })} /></Field>
        <Field label="Requests per minute"><input class="input" type="number" min="1" value={v.requests_per_minute} onInput={(e) => setV({ ...v, requests_per_minute: e.currentTarget.value })} /></Field>
      </div>
      <div><Button variant="primary" size="sm" disabled={!v.name || !(v.organisation_id || v.account_email)} onClick={issue}>Issue key</Button></div>
    </div>
    <div class="card" style="margin-top:12px">{loading && !d ? <Loading rows={4} /> : <Table empty="No customer keys yet." rows={d?.keys} cols={[
      { label: 'Key', render: (k) => <><strong>{k.name}</strong><div class="muted" style="font-size:12px">{k.prefix}…</div></> }, { label: 'Holder', key: 'owner' }, { label: 'Scopes', render: (k) => k.scopes.join(', ') || '—' },
      { label: 'Limit / min', key: 'requests_per_minute', num: true }, { label: 'Status', render: (k) => <StatusPill s={k.status} /> }, { label: 'Last used', render: (k) => day(k.last_used_at) },
      { label: '', render: (k) => (k.status === 'active' ? <ReasonButton label="Revoke" danger onConfirm={(reason) => act('POST', `/commerce/api-keys/${k.id}/revoke`, { reason }, 'Key revoked', reload)}>The key stops working at once. It cannot be restored.</ReasonButton> : null) }]} />}</div>
    <Dialog open={!!shown} title="The new key — shown once" onClose={() => setShown(null)} footer={<Button variant="primary" onClick={() => setShown(null)}>I have stored it</Button>}>
      <p>Give this key to the customer now. It is stored only as a hash and cannot be shown again.</p>
      <pre style="white-space:pre-wrap; word-break:break-all">{shown}</pre>
      <Button size="sm" onClick={() => { copy(shown); toast('Copied'); }}>Copy</Button>
    </Dialog>
  </>;
}
