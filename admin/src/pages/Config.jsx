// M6.7 — configuration centre: typed settings (value, default, who may change, history with previous values),
// write-only secrets (set / not set, by whom, when; never the value), and where every other setting lives.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Button, Dialog, Field, Icon, fmtDateTime, toast, errText } from '../ui.jsx';

const show = (d, v) => {
  if (d.type === 'boolean') return v ? 'On' : 'Off';
  if (d.type === 'enum') return d.options.find((o) => o.value === v)?.label ?? String(v);
  if (d.type === 'email_list') return v.length ? v.join(', ') : 'Nobody';
  if (d.type === 'text') return v ? String(v) : 'Not set';
  return String(v);
};
const showAny = (v) => (v == null ? '—' : Array.isArray(v) ? (v.length ? v.join(', ') : 'none') : typeof v === 'boolean' ? (v ? 'On' : 'Off') : typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}: ${x}`).join(', ') : String(v));

function History({ path, title, onClose }) {
  const { data, loading } = useLoad(path);
  return (
    <Dialog open={!!path} onClose={onClose} wide title={title} footer={<Button variant="ghost" onClick={onClose}>Close</Button>}>
      {loading && !data ? <Loading rows={3} /> : !data?.items?.length ? <p class="muted" style="margin:0">No changes yet: the default applies.</p> : (
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Change history">
          <table class="t">
            <thead><tr><th>When</th><th>Who</th><th>Change</th><th>Before</th><th>After</th><th>Reason</th></tr></thead>
            <tbody>{data.items.map((h) => <tr><td class="muted">{fmtDateTime(h.at)}</td><td>{h.by}</td><td>{h.action}</td><td>{showAny(h.previous)}</td><td>{showAny(h.next)}</td><td class="muted">{h.reason || '—'}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </Dialog>
  );
}

function EditSetting({ d, onClose, onSaved }) {
  const [v, setV] = useState(d ? (d.type === 'email_list' ? d.value.join(', ') : d.value) : null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!d) return null;
  const value = () => (d.type === 'integer' ? Number(v) : d.type === 'email_list' ? String(v).split(/[,;\s]+/).filter(Boolean) : v);
  const save = async (reset = false) => {
    setBusy(true); setErr('');
    const r = reset ? await api('DELETE', `/config/settings/${d.key}`) : await api('PUT', `/config/settings/${d.key}`, { value: value(), reason: reason.trim() || undefined });
    setBusy(false);
    if (!r.ok) return setErr(r.data?.message || errText(r));
    toast(r.data.changed ? 'Saved. The change is in the history and the activity log.' : 'No change.'); onSaved();
  };
  return (
    <Dialog open onClose={onClose} title={d.label}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button>{!d.isDefault && <Button loading={busy} onClick={() => save(true)}>Back to default</Button>}<Button variant="primary" loading={busy} onClick={() => save(false)}>Save</Button></>}>
      <p style="margin:0">{d.help}</p>
      <Field label="Value" hint={`Default: ${show(d, d.default)}`}>
        {d.type === 'boolean' ? <label class="row" style="gap:8px"><input type="checkbox" checked={!!v} onChange={(e) => setV(e.currentTarget.checked)} />{v ? 'On' : 'Off'}</label>
          : d.type === 'enum' ? <select class="select" value={v} onChange={(e) => setV(e.currentTarget.value)}>{d.options.map((o) => <option value={o.value}>{o.label}</option>)}</select>
          : d.type === 'integer' ? <input class="input" type="number" min={d.min} max={d.max} step="1" value={v} onInput={(e) => setV(e.currentTarget.value)} />
          : d.type === 'text' ? <input class="input" value={v} maxLength={d.maxLength} placeholder={d.placeholder} spellcheck={false} onInput={(e) => setV(e.currentTarget.value)} />
          : <input class="input" value={v} placeholder="name@example.org, …" onInput={(e) => setV(e.currentTarget.value)} />}
      </Field>
      {d.envOverride && <div class="notice notice--warn"><Icon name="alert" size={18} /><span>The server environment sets this value ({d.envVar}), and the environment always wins: a value saved here is kept but not used.</span></div>}
      <Field label="Reason (optional)" hint="Kept with the change in the history."><input class="input" maxLength={300} value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

function SetSecret({ s, onClose, onSaved }) {
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!s) return null;
  const save = async () => {
    setBusy(true); setErr('');
    const r = await api('PUT', `/config/secrets/${s.name}`, { value: v });
    setBusy(false); setV('');
    if (!r.ok) return setErr(r.data?.message || errText(r));
    toast(r.data.replaced ? 'Replaced. The old value is gone.' : 'Stored, encrypted.'); onSaved();
  };
  return (
    <Dialog open onClose={() => { setV(''); onClose(); }} title={`${s.stored ? 'Replace' : 'Set'}: ${s.label}`}
      footer={<><Button variant="ghost" onClick={() => { setV(''); onClose(); }}>Cancel</Button><Button variant="primary" loading={busy} disabled={!v.trim()} onClick={save}>Store encrypted</Button></>}>
      <p style="margin:0">The value is encrypted on the server and can never be shown again, here or anywhere else in the panel. To change it, enter a new one.{s.envSet ? ' The server environment also sets this; the environment value is the one in use.' : ''}</p>
      <Field label="Value"><input class="input" type="password" autocomplete="off" spellcheck={false} value={v} onInput={(e) => setV(e.currentTarget.value)} /></Field>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

/** WhatsApp sign-in at a glance: switched on or off, and which of the four values are still missing (never a value). */
function WhatsAppStatus({ w }) {
  const missing = [!w.present.phoneNumberId && 'phone number ID', !w.present.templateName && 'template name', !w.present.accessToken && 'access token (Secrets, below)'].filter(Boolean);
  const tone = w.ready ? 'notice--ok' : w.enabled ? 'notice--warn' : 'notice--info';
  return (
    <div class="card__pad" style="padding-bottom:0">
      <div class={`notice ${tone}`} role="status" data-whatsapp-status={w.ready ? 'on' : w.enabled ? 'incomplete' : 'off'}><Icon name={w.ready ? 'check' : 'info'} size={18} />
        <span>{w.ready ? <><strong>WhatsApp sign-in is on.</strong> Readers see “Continue with WhatsApp” on the sign-in page.</>
          : w.enabled ? <><strong>WhatsApp sign-in is switched on but not complete</strong>, so the site still offers e-mail only. Missing: {missing.join(', ')}.</>
          : <><strong>WhatsApp sign-in is switched off.</strong> {missing.length ? `Still to fill in before switching it on: ${missing.join(', ')}.` : 'Everything is filled in; switch it on below when you are ready.'} Step-by-step guide: docs/WHATSAPP-SETUP.md.</>}</span></div>
    </div>
  );
}

function Secrets({ canSecrets }) {
  const { data, loading, reload } = useLoad('/config/secrets');
  const [setting, setSetting] = useState(null);
  const [hist, setHist] = useState(null);
  const [busy, setBusy] = useState('');
  if (loading && !data) return <div class="card card__pad"><Loading rows={4} /></div>;
  if (!data) return null;
  const clear = async (s) => {
    if (!confirm(`Remove the stored value of “${s.label ?? s.name}”? Anything that uses it stops working until a new value is stored. This cannot be undone.`)) return;
    setBusy(s.name);
    const r = await api('DELETE', `/config/secrets/${s.name}`);
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.cleared ? 'Stored value removed.' : 'Nothing was stored.'); reload();
  };
  const rotate = async () => {
    setBusy('rotate');
    const r = await api('POST', '/config/secrets/rotate');
    setBusy('');
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(`Re-encrypted ${r.data.rotated} of ${r.data.secrets} with key version ${r.data.keyVersion}${r.data.unreadable.length ? `; not readable: ${r.data.unreadable.join(', ')}` : ''}`); reload();
  };
  return (
    <section class="card" aria-labelledby="secrets-h">
      <div class="card__head"><h2 id="secrets-h">Secrets (write-only)</h2>
        {canSecrets && data.keyConfigured && <Button size="sm" loading={busy === 'rotate'} onClick={rotate}>Re-encrypt with the current key</Button>}</div>
      <div class="card__pad stack">
        {!data.keyConfigured ? <div class="notice notice--warn"><Icon name="alert" size={18} /><span>CONFIG_SECRETS_KEY is not set on the server, so no secret can be stored here. Keys keep working from the server environment.</span></div>
          : <p class="muted" style="margin:0; font-size:13px">Encrypted with AES-256-GCM, key version {data.currentKeyVersion}. A value set in the server environment always wins over a stored one.</p>}
        {!canSecrets && <p class="muted" style="margin:0; font-size:13px">Only a Super Administrator sets, clears or re-encrypts secrets.</p>}
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Secrets — scroll sideways for more">
          <table class="t">
            <thead><tr><th>Secret</th><th>Stored here</th><th>Server environment</th><th>In use</th><th>Last set</th><th><span class="sr">Actions</span></th></tr></thead>
            <tbody>{data.items.map((s) => (
              <tr>
                <td><strong>{s.label}</strong><div class="muted" style="font-size:12.5px">{s.group} · {s.envVar}</div><div class="muted" style="font-size:12.5px">{s.usedBy}</div></td>
                <td>{s.stored ? <span class="pill pill--ok">Set</span> : <span class="pill pill--off">Not set</span>}{s.needsRotation && <span class="pill pill--work" style="margin-left:6px">Older key</span>}</td>
                <td>{s.envSet ? <span class="pill pill--ok">Set</span> : <span class="pill pill--off">Not set</span>}</td>
                <td>{s.effective === 'environment' ? 'Environment' : s.effective === 'stored' ? 'Stored value' : <span class="muted">Nothing</span>}</td>
                <td class="muted">{s.setAt ? <>{s.setBy}<br />{fmtDateTime(s.setAt)}</> : '—'}</td>
                <td style="text-align:right; white-space:nowrap">
                  <Button size="sm" variant="ghost" onClick={() => setHist(s)}>History</Button>
                  {canSecrets && <Button size="sm" variant="ghost" disabled={!data.keyConfigured} onClick={() => setSetting(s)}>{s.stored ? 'Replace' : 'Set'}</Button>}
                  {canSecrets && s.stored && <Button size="sm" variant="danger" loading={busy === s.name} onClick={() => clear(s)}>Clear</Button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      <SetSecret s={setting} onClose={() => setSetting(null)} onSaved={() => { setSetting(null); reload(); }} />
      <History path={hist ? `/config/secrets/${hist.name}/history` : null} title={hist ? `History: ${hist.label}` : ''} onClose={() => setHist(null)} />
    </section>
  );
}

export default function Config() {
  const { data, loading, reload } = useLoad('/config');
  const [edit, setEdit] = useState(null);
  const [hist, setHist] = useState(null);
  if (loading && !data) return <Loading />;
  if (!data) return null;
  const groups = [...new Set(data.settings.map((s) => s.group))];
  return (
    <div class="stack">
      <PageHeader title="Configuration" sub="Typed settings with their history, write-only secrets, and where every other setting of the platform lives. Every change is recorded with the previous value and in the activity log." />
      <div class="notice notice--info"><Icon name="info" size={18} /><span>AI is {data.ai.paused ? <strong>paused</strong> : <strong>on</strong>}. {data.ai.note}</span></div>
      {groups.map((g) => (
        <section class="card" aria-label={g}>
          <div class="card__head"><h2>{g}</h2></div>
          {g === 'Reader sign-in' && data.whatsapp && <WhatsAppStatus w={data.whatsapp} />}
          <div class="table-wrap" tabIndex={0} role="region" aria-label={`${g} — scroll sideways for more`}>
            <table class="t">
              <thead><tr><th>Setting</th><th>Value</th><th>Who may change</th><th>Last change</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>{data.settings.filter((s) => s.group === g).map((s) => (
                <tr>
                  <td><strong>{s.label}</strong><div class="muted" style="font-size:12.5px">{s.help}</div><div class="muted" style="font-size:12.5px">Used by: {s.usedBy}</div></td>
                  <td>{show(s, s.value)}{s.isDefault && <span class="pill pill--off" style="margin-left:6px">Default</span>}{s.envOverride && <span class="pill pill--work" style="margin-left:6px" title={`Set in the server environment (${s.envVar}); the environment wins`}>Server value in use</span>}</td>
                  <td class="muted">{s.editBy === 'super_admin' ? 'Super Administrator' : 'Administrators'}</td>
                  <td class="muted">{s.updatedAt ? <>{s.updatedBy}<br />{fmtDateTime(s.updatedAt)}</> : '—'}</td>
                  <td style="text-align:right; white-space:nowrap"><Button size="sm" variant="ghost" onClick={() => setHist(s)}>History</Button>{s.canEdit && <Button size="sm" onClick={() => setEdit(s)}>Change</Button>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      ))}
      <Secrets canSecrets={data.canSecrets} />
      <section class="card" aria-labelledby="where-h">
        <div class="card__head"><h2 id="where-h">Where the other settings live</h2></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Other settings — scroll sideways for more">
          <table class="t">
            <thead><tr><th>What</th><th>Where it is changed</th><th>Stored as</th><th>By</th></tr></thead>
            <tbody>{data.elsewhere.map((e) => <tr><td><strong>{e.what}</strong>{e.note && <div class="muted" style="font-size:12.5px">{e.note}</div>}</td><td>{e.where}</td><td class="muted" style="font-size:12.5px">{e.key}</td><td class="muted">{e.changedBy}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
      {edit && <EditSetting key={edit.key} d={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
      <History path={hist ? `/config/settings/${hist.key}/history` : null} title={hist ? `History: ${hist.label}` : ''} onClose={() => setHist(null)} />
    </div>
  );
}
