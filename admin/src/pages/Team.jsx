import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Button, Dialog, Field, Icon, ROLE, ago, initials, toast, errText, copy } from '../ui.jsx';

function OneTimePassword({ value, who, onClose }) {
  return (
    <Dialog open={!!value} onClose={onClose} title="Temporary password" footer={<Button variant="primary" onClick={onClose}>I’ve passed it on</Button>}>
      <p style="margin:0">Give this to <strong>{who}</strong> in person or by phone — not in the same e-mail as the address of this panel. It’s shown only once.</p>
      <div class="secret">{value}</div>
      <Button onClick={() => copy(value)}><Icon name="copy" size={16} />Copy</Button>
      <p class="muted" style="margin:0; font-size:13px">They’ll be asked to choose their own password the first time they sign in.</p>
    </Dialog>
  );
}

export default function Team({ me }) {
  const { data, loading, reload } = useLoad('/team');
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: '', email: '', role: 'analyst' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [secret, setSecret] = useState(null);
  const [confirm, setConfirm] = useState(null); // { user, action }

  const add = async () => {
    setErr(''); setBusy('add');
    const r = await api('POST', '/team', { name: f.name.trim(), email: f.email.trim(), role: f.role });
    setBusy('');
    if (!r.ok) return setErr(r.data?.error === 'exists' ? 'Someone with that e-mail is already on the team.' : r.data?.error === 'invalid' ? 'Check the name and e-mail address.' : errText(r));
    setAdding(false); setSecret({ value: r.data.temporaryPassword, who: f.name.trim() }); setF({ name: '', email: '', role: 'analyst' }); reload();
  };
  const update = async (u, patch, msg) => {
    const r = await api('POST', `/team/${u.id}`, patch);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(msg); reload();
  };
  const run = async () => {
    const { user, action } = confirm;
    setBusy('confirm');
    if (action === 'password') {
      const r = await api('POST', `/team/${user.id}/reset-password`);
      setBusy(''); setConfirm(null);
      if (!r.ok) return toast(errText(r), 'bad');
      setSecret({ value: r.data.temporaryPassword, who: user.name });
    } else if (action === 'two-step') {
      const r = await api('POST', `/team/${user.id}/reset-two-step`);
      setBusy(''); setConfirm(null);
      if (!r.ok) return toast(errText(r), 'bad');
      toast('Two-step sign-in reset. They can set it up again from My account.');
    } else {
      setBusy(''); setConfirm(null);
      await update(user, { active: action === 'reactivate' }, action === 'reactivate' ? 'Access restored' : 'Access removed and signed out everywhere');
    }
    reload();
  };
  const TEXT = {
    password: ['Reset password?', 'They’ll be signed out everywhere and get a new temporary password from you.', 'Reset password'],
    'two-step': ['Reset two-step sign-in?', 'Use this when someone has lost their phone. They’ll sign in with their password only until they set it up again.', 'Reset'],
    deactivate: ['Remove access?', 'They’re signed out straight away and can’t sign in. Their name stays in the history. You can restore access later.', 'Remove access'],
    reactivate: ['Restore access?', 'They can sign in again with their existing password.', 'Restore access'],
  };

  return (
    <div>
      <PageHeader title="Team" sub="Who can sign in to this panel, and what each person can do."
        actions={<Button variant="primary" onClick={() => { setAdding(true); setErr(''); }}><Icon name="plus" size={16} />Add a person</Button>} />
      <div class="grid grid--4" style="margin-bottom:18px">
        {Object.entries(ROLE).map(([k, v]) => <div class="card card__pad"><strong>{v.label}</strong><div class="muted" style="font-size:13px">{v.help}</div></div>)}
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
            <table class="t">
              <thead><tr><th>Person</th><th>Role</th><th>Two-step sign-in</th><th>Last sign-in</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>
                {data.items.map((u) => (
                  <tr class={u.active ? '' : 'is-off'}>
                    <td><div class="row" style="flex-wrap:nowrap"><span class="avatar" style="background:var(--ink-2)" aria-hidden="true">{initials(u.name)}</span><div><strong>{u.name}</strong>{u.id === me.id && <span class="muted"> (you)</span>}<div class="muted" style="font-size:12.5px">{u.email}</div></div></div></td>
                    <td>
                      <select class="select" style="width:auto; min-height:34px; padding-top:4px; padding-bottom:4px" aria-label={`Role of ${u.name}`} value={u.role} disabled={!u.active || u.id === me.id}
                        onChange={(e) => update(u, { role: e.currentTarget.value }, 'Role changed')}>
                        {Object.entries(ROLE).map(([k, v]) => <option value={k}>{v.label}</option>)}
                      </select>
                    </td>
                    <td>{!u.active ? <span class="pill pill--off">No access</span> : u.must_change_password ? <span class="pill pill--work">Hasn’t signed in yet</span> : u.totp_enabled ? <span class="pill pill--ok">On</span> : <span class="pill pill--new">Off</span>}{u.locked && <span class="pill pill--new" style="margin-left:6px">Locked</span>}</td>
                    <td class="muted">{ago(u.last_login_at)}</td>
                    <td style="text-align:right; white-space:nowrap">
                      {u.active && <Button size="sm" variant="ghost" onClick={() => setConfirm({ user: u, action: 'password' })}>Reset password</Button>}
                      {u.active && u.totp_enabled && <Button size="sm" variant="ghost" onClick={() => setConfirm({ user: u, action: 'two-step' })}>Reset two-step</Button>}
                      {u.id !== me.id && (u.active ? <Button size="sm" variant="danger" onClick={() => setConfirm({ user: u, action: 'deactivate' })}>Remove access</Button>
                        : <Button size="sm" onClick={() => setConfirm({ user: u, action: 'reactivate' })}>Restore access</Button>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a person"
        footer={<><Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button variant="primary" loading={busy === 'add'} onClick={add}>Add and create password</Button></>}>
        <Field label="Full name"><input class="input" value={f.name} onInput={(e) => setF({ ...f, name: e.currentTarget.value })} /></Field>
        <Field label="Work e-mail" hint="They sign in with this address."><input class="input" type="email" value={f.email} onInput={(e) => setF({ ...f, email: e.currentTarget.value })} /></Field>
        <fieldset style="border:0; padding:0; margin:0" class="stack">
          <legend style="font-size:13px; font-weight:600; margin-bottom:8px">Role</legend>
          {Object.entries(ROLE).map(([k, v]) => <label class="radio-card"><input type="radio" name="role" checked={f.role === k} onChange={() => setF({ ...f, role: k })} /><div><strong>{v.label}</strong><span>{v.help}</span></div></label>)}
        </fieldset>
        {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
      </Dialog>

      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={confirm ? TEXT[confirm.action][0] : ''}
        footer={confirm && <><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button><Button variant={confirm.action === 'deactivate' ? 'red' : 'primary'} loading={busy === 'confirm'} onClick={run}>{TEXT[confirm.action][2]}</Button></>}>
        {confirm && <p style="margin:0"><strong>{confirm.user.name}</strong> — {TEXT[confirm.action][1]}</p>}
      </Dialog>

      <OneTimePassword value={secret?.value} who={secret?.who} onClose={() => setSecret(null)} />
    </div>
  );
}
