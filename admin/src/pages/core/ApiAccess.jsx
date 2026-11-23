// Settings → Public API (M8.4): the OpenAPI description, API keys (issue, limits, revoke) and usage analytics.
// Administrators only (area config). A key is shown once, when it is issued; the panel never shows it again.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, fmtDateTime, fmtDate, toast, errText, copy } from '../../ui.jsx';

const n = (v) => Number(v ?? 0).toLocaleString('en-GB');
const STATUS = { active: ['ok', 'Active'], revoked: ['off', 'Revoked'], expired: ['warn', 'Expired'] };

function IssueKey({ onClose, onDone }) {
  const [f, setF] = useState({ name: '', holder: '', purpose: '', requests_per_minute: 600, route_limit_multiplier: 10, expires: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [made, setMade] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const save = async () => {
    setBusy(true); setErr('');
    const r = await api('POST', '/api-access/keys', { name: f.name.trim(), holder: f.holder.trim() || undefined, purpose: f.purpose.trim() || undefined,
      requests_per_minute: Number(f.requests_per_minute), route_limit_multiplier: Number(f.route_limit_multiplier), expires_at: f.expires ? new Date(`${f.expires}T23:59:59Z`).toISOString() : undefined });
    setBusy(false);
    if (!r.ok) return setErr(r.data?.message || errText(r));
    setMade(r.data); onDone();
  };
  if (made) return (
    <Dialog open onClose={onClose} title="Key issued" footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div class="notice notice--warn"><Icon name="alert" size={18} /><span>Copy the key now and hand it to the holder over a safe channel. It is shown only this once; only its hash is stored.</span></div>
      <Field label="API key"><div class="row" style="gap:8px"><code style="word-break:break-all">{made.key}</code><Button size="sm" onClick={() => { copy(made.key); toast('Copied.'); }}>Copy</Button></div></Field>
      <p class="muted" style="margin:0">Send it in the <code>X-API-Key</code> header. Prefix shown in the list: <code>{made.item.prefix}</code>.</p>
    </Dialog>
  );
  return (
    <Dialog open onClose={onClose} title="Issue an API key"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!f.name.trim()} onClick={save}>Issue key</Button></>}>
      <Field label="Name" hint="How the key appears in the list and in usage."><input class="input" maxLength={120} value={f.name} onInput={set('name')} /></Field>
      <Field label="Holder (optional)" hint="Organisation or project. No e-mail address is needed."><input class="input" maxLength={200} value={f.holder} onInput={set('holder')} /></Field>
      <Field label="Purpose (optional)"><textarea class="input" rows={2} maxLength={1000} value={f.purpose} onInput={set('purpose')} /></Field>
      <div class="grid grid--2">
        <Field label="Requests per minute" hint="Ceiling over the whole API."><input class="input" type="number" min={1} max={100000} value={f.requests_per_minute} onInput={set('requests_per_minute')} /></Field>
        <Field label="Route limit multiplier" hint="Each route's own limit, counted per key, times this (1–100)."><input class="input" type="number" min={1} max={100} value={f.route_limit_multiplier} onInput={set('route_limit_multiplier')} /></Field>
      </div>
      <Field label="Expires (optional)"><input class="input" type="date" value={f.expires} onInput={set('expires')} /></Field>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

function EditLimits({ k, onClose, onDone }) {
  const [rpm, setRpm] = useState(k.requests_per_minute);
  const [mul, setMul] = useState(k.route_limit_multiplier);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true); setErr('');
    const r = await api('PUT', `/api-access/keys/${k.id}/limits`, { requests_per_minute: Number(rpm), route_limit_multiplier: Number(mul) });
    setBusy(false);
    if (!r.ok) return setErr(r.data?.message || errText(r));
    toast('Limits saved. The change is in the activity log.'); onDone();
  };
  return (
    <Dialog open onClose={onClose} title={`Limits: ${k.name}`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
      <Field label="Requests per minute"><input class="input" type="number" min={1} max={100000} value={rpm} onInput={(e) => setRpm(e.currentTarget.value)} /></Field>
      <Field label="Route limit multiplier"><input class="input" type="number" min={1} max={100} value={mul} onInput={(e) => setMul(e.currentTarget.value)} /></Field>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

function Revoke({ k, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await api('POST', `/api-access/keys/${k.id}/revoke`, { reason: reason.trim() || undefined });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message || errText(r), 'error');
    toast('Revoked. Requests with this key are refused from now on.'); onDone();
  };
  return (
    <Dialog open onClose={onClose} title={`Revoke: ${k.name}`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" loading={busy} onClick={go}>Revoke permanently</Button></>}>
      <p style="margin:0">Revoking cannot be undone. The key's usage history is kept.</p>
      <Field label="Reason (optional)"><input class="input" maxLength={300} value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
    </Dialog>
  );
}

function Usage({ keys }) {
  const [days, setDays] = useState(30);
  const [key, setKey] = useState('');
  const { data, loading } = useLoad(`/api-access/usage?days=${days}${key ? `&key=${key}` : ''}`);
  return (
    <section class="card">
      <div class="card__head"><h2>Usage</h2>
        <span class="row" style="gap:8px">
          <select class="select" value={days} onChange={(e) => setDays(Number(e.currentTarget.value))} aria-label="Period">{[1, 7, 30, 90, 366].map((d) => <option value={d}>{d === 1 ? 'Today' : `Last ${d} days`}</option>)}</select>
          <select class="select" value={key} onChange={(e) => setKey(e.currentTarget.value)} aria-label="Key"><option value="">All callers</option><option value="anonymous">Anonymous</option>{keys.map((k) => <option value={k.id}>{k.name} ({k.prefix})</option>)}</select>
        </span></div>
      {loading && !data ? <Loading rows={4} /> : !data ? <Empty title="Usage could not be loaded" /> : (
        <div class="card__pad stack">
          <p class="muted" style="margin:0">{data.privacy}</p>
          <dl class="kv"><div><dt>Requests</dt><dd>{n(data.totals.requests)}</dd></div><div><dt>Client errors (4xx)</dt><dd>{n(data.totals.client_errors)}</dd></div>
            <div><dt>Rate-limited (429)</dt><dd>{n(data.totals.rate_limited)}</dd></div><div><dt>Server errors (5xx)</dt><dd>{n(data.totals.server_errors)}</dd></div></dl>
          <h3 style="margin:0">By endpoint</h3>
          {!data.by_endpoint.length ? <p class="muted" style="margin:0">No requests in this period.</p> : (
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Requests by endpoint"><table class="t"><thead><tr><th>Endpoint</th><th class="num">Requests</th><th class="num">4xx</th><th class="num">429</th><th class="num">5xx</th><th class="num">Days used</th></tr></thead>
              <tbody>{data.by_endpoint.map((e) => <tr><td><code>{e.method} {e.route}</code></td><td class="num">{n(e.requests)}</td><td class="num">{n(e.client_errors)}</td><td class="num">{n(e.rate_limited)}</td><td class="num">{n(e.server_errors)}</td><td class="num">{e.days_used}</td></tr>)}</tbody></table></div>)}
          <h3 style="margin:0">By day</h3>
          {!data.by_day.length ? <p class="muted" style="margin:0">No requests in this period.</p> : (
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Requests by day"><table class="t"><thead><tr><th>Day (UTC)</th><th class="num">Requests</th><th class="num">4xx</th><th class="num">429</th><th class="num">5xx</th></tr></thead>
              <tbody>{data.by_day.slice().reverse().map((d) => <tr><td>{d.day}</td><td class="num">{n(d.requests)}</td><td class="num">{n(d.client_errors)}</td><td class="num">{n(d.rate_limited)}</td><td class="num">{n(d.server_errors)}</td></tr>)}</tbody></table></div>)}
          {!key && <><h3 style="margin:0">By key</h3>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Requests by key"><table class="t"><thead><tr><th>Caller</th><th class="num">Requests</th><th class="num">429</th></tr></thead>
              <tbody>{data.by_key.map((k) => <tr><td>{k.anonymous ? 'Anonymous' : <>{k.name} <code>{k.prefix}</code></>}</td><td class="num">{n(k.requests)}</td><td class="num">{n(k.rate_limited)}</td></tr>)}</tbody></table></div></>}
          {data.by_day_endpoint.length > 0 && <details><summary>Per endpoint and day ({data.by_day_endpoint.length} rows)</summary>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Requests by endpoint and day"><table class="t"><thead><tr><th>Day</th><th>Endpoint</th><th class="num">Requests</th></tr></thead>
              <tbody>{data.by_day_endpoint.map((r) => <tr><td>{r.day}</td><td><code>{r.method} {r.route}</code></td><td class="num">{n(r.requests)}</td></tr>)}</tbody></table></div></details>}
        </div>)}
    </section>
  );
}

export default function ApiAccess({ me }) {
  const ov = useLoad('/api-access/overview');
  const keys = useLoad('/api-access/keys');
  const [dialog, setDialog] = useState(null);
  const canEdit = (me?.capabilities ?? []).includes('config:edit');
  const done = () => { setDialog(null); keys.reload(); };
  const items = keys.data?.items ?? [];
  return (
    <div class="stack">
      <PageHeader title="Public API" sub="The OpenAPI description of the public API, optional API keys for high-volume or restricted use, and how the API is used. Anonymous access needs no key and is unchanged."
        actions={canEdit && <Button variant="primary" onClick={() => setDialog({ kind: 'issue' })}>Issue a key</Button>} />
      {ov.data && <section class="card card__pad stack" style="gap:8px">
        <dl class="kv"><div><dt>Description</dt><dd><code>{ov.data.openapi.url}</code></dd></div><div><dt>Version</dt><dd>{ov.data.openapi.version}</dd></div>
          <div><dt>Described</dt><dd>{ov.data.openapi.paths} paths · {ov.data.openapi.operations} operations</dd></div><div><dt>Key header</dt><dd><code>{ov.data.header}</code></dd></div></dl>
        <ul style="margin:0; padding-left:18px; font-size:13px">{ov.data.rules.map((r) => <li>{r}</li>)}</ul>
        <details><summary>Not part of the open API ({ov.data.openapi.not_described.length})</summary><ul style="margin:6px 0 0; padding-left:18px; font-size:13px">{ov.data.openapi.not_described.map((r) => <li>{r}</li>)}</ul></details>
      </section>}
      <section class="card">
        <div class="card__head"><h2>API keys</h2><span class="muted">{items.filter((k) => k.status === 'active').length} active</span></div>
        {keys.loading && !keys.data ? <Loading rows={3} /> : !items.length ? <Empty title="No API keys issued" text="Anonymous access needs none. Issue a key for a partner who needs higher limits." /> : (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="API keys"><table class="t">
            <thead><tr><th>Key</th><th>Status</th><th class="num">Per minute</th><th class="num">Route ×</th><th class="num">Requests (30 days)</th><th class="num">Total</th><th>Last used</th><th>Issued</th><th /></tr></thead>
            <tbody>{items.map((k) => { const [tone, label] = STATUS[k.status]; return (
              <tr><td><strong>{k.name}</strong> <code>{k.prefix}</code>{k.holder && <div class="muted" style="font-size:12px">{k.holder}</div>}{k.purpose && <div class="muted" style="font-size:12px">{k.purpose}</div>}</td>
                <td><span class={`pill pill--${tone}`}>{label}</span>{k.expires_at && k.status === 'active' && <div class="muted" style="font-size:12px">until {fmtDate(k.expires_at)}</div>}{k.revoked_at && <div class="muted" style="font-size:12px">{fmtDate(k.revoked_at)} by {k.revoked_by}{k.revoke_reason ? ` — ${k.revoke_reason}` : ''}</div>}</td>
                <td class="num">{n(k.requests_per_minute)}</td><td class="num">{k.route_limit_multiplier}</td><td class="num">{n(k.requests_30d)}</td><td class="num">{n(k.requests_total)}</td>
                <td class="muted">{k.last_used_at ? fmtDateTime(k.last_used_at) : 'never'}</td><td class="muted">{fmtDate(k.created_at)} · {k.created_by}</td>
                <td>{canEdit && k.status === 'active' && <span class="row" style="gap:6px"><Button size="sm" onClick={() => setDialog({ kind: 'limits', k })}>Limits</Button><Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'revoke', k })}>Revoke</Button></span>}</td></tr>); })}</tbody>
          </table></div>)}
      </section>
      <Usage keys={items} />
      {dialog?.kind === 'issue' && <IssueKey onClose={() => setDialog(null)} onDone={() => keys.reload()} />}
      {dialog?.kind === 'limits' && <EditLimits k={dialog.k} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'revoke' && <Revoke k={dialog.k} onClose={() => setDialog(null)} onDone={done} />}
    </div>
  );
}
