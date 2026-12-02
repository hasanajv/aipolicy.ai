import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Button, Dialog, Field, Icon, ROLE, ago, initials, toast, errText, copy } from '../ui.jsx';
import { SessionTable } from './TwoStep.jsx';

function OneTimePassword({ value, who, onClose }) {
  return (
    <Dialog open={!!value} onClose={onClose} title="Temporary password" footer={<Button variant="primary" onClick={onClose}>I’ve passed it on</Button>}>
      <p style="margin:0">Give this to <strong>{who}</strong> in person or by phone — not in the same e-mail as the address of this panel. It’s shown only once.</p>
      <div class="secret">{value}</div>
      <Button onClick={() => copy(value)}><Icon name="copy" size={16} />Copy</Button>
      <p class="muted" style="margin:0; font-size:13px">They’ll be asked to choose their own password the first time they sign in, and then to set up two-step sign-in with an authenticator app.</p>
    </Dialog>
  );
}

/** One person's live sessions, with "sign out everywhere" (effective on their next request). */
function MemberSessions({ user, onClose, onChanged }) {
  const { data, loading, reload } = useLoad(user ? `/team/${user.id}/sessions` : null);
  const [busy, setBusy] = useState(false);
  const revoke = async () => {
    setBusy(true);
    const r = await api('POST', `/team/${user.id}/sessions/revoke`);
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(`${user.name}: signed out of ${r.data.ended} session${r.data.ended === 1 ? '' : 's'}`); reload(); onChanged();
  };
  return (
    <Dialog open={!!user} onClose={onClose} wide title={user ? `Sessions of ${user.name}` : ''}
      footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button variant="red" loading={busy} disabled={!data?.items?.length} onClick={revoke}>Sign out everywhere</Button></>}>
      <p class="muted" style="margin:0 0 10px; font-size:13px">Browser and system only; no address or location is kept.</p>
      {loading && !data ? <Loading rows={2} /> : <SessionTable items={data?.items || []} />}
    </Dialog>
  );
}

/** Super Administrator: every live staff session, and signing everyone else out at once. */
function AllSessions() {
  const { data, loading, reload } = useLoad('/security/sessions');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const r = await api('POST', '/security/sessions/revoke-all');
    setBusy(false); setConfirm(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(`Signed out ${r.data.ended} session${r.data.ended === 1 ? '' : 's'}`); reload();
  };
  return (
    <section class="card" style="margin-top:18px">
      <div class="card__head"><h2>All staff sessions <span class="pill pill--info" style="margin-left:6px">Super Administrator</span></h2>
        <Button size="sm" variant="danger" disabled={!(data?.items || []).some((s) => !s.current)} onClick={() => setConfirm(true)}>Sign everyone else out</Button></div>
      <div class="card__pad">
        {loading && !data ? <Loading rows={2} /> : !data.items.length ? <p class="muted" style="margin:0">No active sessions.</p> : (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="All sessions — scroll sideways for more">
            <table class="t">
              <thead><tr><th>Person</th><th>Device</th><th>Signed in</th><th>Last active</th></tr></thead>
              <tbody>{data.items.map((s) => <tr><td><strong>{s.name}</strong>{s.current && <span class="pill pill--ok" style="margin-left:6px">You, here</span>}{s.waitingForCode && <span class="pill pill--work" style="margin-left:6px">Waiting for code</span>}<div class="muted" style="font-size:12.5px">{ROLE[s.role]?.label}</div></td>
                <td>{s.device}</td><td class="muted">{ago(s.createdAt)}</td><td class="muted">{ago(s.lastSeenAt)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title="Sign everyone else out?"
        footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="red" loading={busy} onClick={run}>Sign everyone out</Button></>}>
        <p style="margin:0">Every staff session except this one ends now. Use this if you suspect a password or a device has been compromised. Everyone signs in again with password and code.</p>
      </Dialog>
    </section>
  );
}

/** M6.6: the permission matrix, read-only (the rights are the API's table; only who holds which role is data). */
function RoleMatrix() {
  const { data, loading } = useLoad('/roles');
  const [open, setOpen] = useState(false);
  if (loading && !data) return <div class="card card__pad" style="margin-top:18px"><Loading rows={3} /></div>;
  if (!data) return null;
  const has = (role, cap) => data.grants[role].includes(cap);
  // One row per area (view / change), then the special capabilities.
  const areas = [...new Set(data.capabilities.filter((c) => /:(view|edit)$/.test(c.id)).map((c) => c.area))];
  const special = data.capabilities.filter((c) => !/:(view|edit)$/.test(c.id));
  const cell = (role, area) => (has(role, `${area}:edit`) ? <span title="View and change">✓</span> : has(role, `${area}:view`) ? <span class="muted" title="View only">view</span> : <span class="muted" aria-label="No access">—</span>);
  const label = (area) => data.capabilities.find((c) => c.id === `${area}:view`).label.replace(/: view$/, '');
  return (
    <section class="card" style="margin-top:18px" aria-labelledby="matrix-h">
      <div class="card__head"><h2 id="matrix-h">What each role may do</h2><span class="pill pill--info">Read-only</span></div>
      <div class="card__pad stack">
        <ul style="margin:0; padding-left:18px; font-size:13.5px">{data.rules.map((r) => <li>{r}</li>)}</ul>
        <div><Button size="sm" variant="ghost" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide the full matrix' : 'Show the full matrix'}</Button></div>
        {open && (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Permission matrix — scroll sideways for more">
            <table class="t">
              <thead><tr><th>Area</th>{data.roles.map((r) => <th style="white-space:nowrap">{r.label}</th>)}</tr></thead>
              <tbody>
                {areas.map((a) => <tr><td>{label(a)}</td>{data.roles.map((r) => <td style="text-align:center">{cell(r.id, a)}</td>)}</tr>)}
                {special.map((c) => <tr><td>{c.label}</td>{data.roles.map((r) => <td style="text-align:center">{has(r.id, c.id) ? '✓' : <span class="muted">—</span>}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default function Team({ me }) {
  const { data, loading, reload } = useLoad('/team');
  const [sessionsOf, setSessionsOf] = useState(null);
  const superAdmin = !!me.superAdmin;
  // Only a Super Administrator assigns roles (M6.6); an Administrator may add a person as a Read-only reviewer only.
  const roles = Object.entries(ROLE).filter(([k]) => superAdmin || k === 'reviewer');
  const [adding, setAdding] = useState(false);
  const firstRole = superAdmin ? 'analyst' : 'reviewer';
  const [f, setF] = useState({ name: '', email: '', role: firstRole });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [secret, setSecret] = useState(null);
  const [confirm, setConfirm] = useState(null); // { user, action }

  const add = async () => {
    setErr(''); setBusy('add');
    const r = await api('POST', '/team', { name: f.name.trim(), email: f.email.trim(), role: f.role });
    setBusy('');
    if (!r.ok) return setErr(r.data?.error === 'exists' ? 'Someone with that e-mail is already on the team.' : r.data?.error === 'invalid' ? 'Check the name and e-mail address.' : errText(r));
    setAdding(false); setSecret({ value: r.data.temporaryPassword, who: f.name.trim() }); setF({ name: '', email: '', role: firstRole }); reload();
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
      toast('Two-step sign-in reset. They were signed out and set it up again at their next sign-in.');
    } else if (action === 'role') {
      setBusy(''); setConfirm(null);
      await update(user, { role: confirm.role }, `${user.name} is now ${ROLE[confirm.role]?.label ?? confirm.role}. They were signed out and get the new rights at their next sign-in.`);
    } else {
      setBusy(''); setConfirm(null);
      await update(user, { active: action === 'reactivate' }, action === 'reactivate' ? 'Access restored' : 'Access removed and signed out everywhere');
    }
    reload();
  };
  const TEXT = {
    // A role change signs the person out, so it asks first (admin UX review, 2 Dec 2026: it used to apply on choosing).
    role: ['Change the role?', `${confirm?.role ? `From ${ROLE[confirm.user.role]?.label ?? confirm.user.role} to ${ROLE[confirm.role]?.label ?? confirm.role}. ` : ''}They are signed out everywhere straight away and get the new rights at their next sign-in. ${confirm?.role ? ROLE[confirm.role]?.help ?? '' : ''}`, 'Change the role'],
    password: ['Reset password?', 'They’ll be signed out everywhere and get a new temporary password from you.', 'Reset password'],
    'two-step': ['Reset two-step sign-in?', 'Use this when someone has lost their phone and their recovery codes. They’re signed out everywhere, their recovery codes stop working, and they set up a new authenticator at their next sign-in (it is required for every account).', 'Reset'],
    deactivate: ['Remove access?', 'They’re signed out everywhere straight away and can’t sign in. Their name stays in the history. You can restore access later.', 'Remove access'],
    reactivate: ['Restore access?', 'They can sign in again with their existing password.', 'Restore access'],
  };

  return (
    <div>
      <PageHeader title="Team & roles" sub={superAdmin ? 'Who can sign in to this panel, and which role each person holds. You assign roles; every change is logged and signs the person out.' : 'Who can sign in to this panel, and which role each person holds. Only a Super Administrator assigns roles.'}
        actions={<Button variant="primary" onClick={() => { setAdding(true); setErr(''); }}><Icon name="plus" size={16} />Add a person</Button>} />
      <div class="grid grid--4" style="margin-bottom:18px">
        {Object.entries(ROLE).map(([k, v]) => <div class="card card__pad"><strong>{v.label}</strong><div class="muted" style="font-size:13px">{v.help}</div></div>)}
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
            <table class="t">
              <thead><tr><th>Person</th><th>Role</th><th>Two-step sign-in</th><th>Last sign-in</th><th>Sessions</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>
                {data.items.map((u) => { const locked = u.role === 'super_admin' && !superAdmin; return (
                  <tr class={u.active ? '' : 'is-off'}>
                    <td><div class="row" style="flex-wrap:nowrap"><span class="avatar" style="background:var(--ink-2)" aria-hidden="true">{initials(u.name)}</span><div><strong>{u.name}</strong>{u.id === me.id && <span class="muted"> (you)</span>}<div class="muted" style="font-size:12.5px">{u.email}</div></div></div></td>
                    <td>
                      <select class="select" style="width:auto; min-height:34px; padding-top:4px; padding-bottom:4px" aria-label={`Role of ${u.name}`} value={u.role} disabled={!u.active || u.id === me.id || locked || !superAdmin} title={!superAdmin ? 'Only a Super Administrator changes roles' : undefined}
                        onChange={(e) => { const role = e.currentTarget.value; e.currentTarget.value = u.role; if (role !== u.role) setConfirm({ user: u, action: 'role', role }); }}>
                        {Object.entries(ROLE).map(([k, v]) => <option value={k}>{v.label}</option>)}
                      </select>
                    </td>
                    <td>{!u.active ? <span class="pill pill--off">No access</span> : u.must_change_password ? <span class="pill pill--work">Hasn’t signed in yet</span> : u.totp_enabled ? <span class="pill pill--ok">On</span> : <span class="pill pill--new" title="Required: they set it up at their next sign-in">Not set up yet</span>}{u.locked && <span class="pill pill--new" style="margin-left:6px">Locked</span>}</td>
                    <td class="muted">{ago(u.last_login_at)}</td>
                    <td>{u.active && !locked && u.id !== me.id ? <button type="button" class="linkbtn" onClick={() => setSessionsOf(u)}>{u.sessions ? `${u.sessions} active` : 'None'}</button>
                      : <span class="muted">{u.id === me.id ? <a href="#/account">My account</a> : u.sessions ? `${u.sessions} active` : '—'}</span>}</td>
                    <td style="text-align:right; white-space:nowrap">
                      {locked ? <span class="muted" style="font-size:12.5px">Managed by a Super Administrator</span> : <>
                      {u.active && <Button size="sm" variant="ghost" onClick={() => setConfirm({ user: u, action: 'password' })}>Reset password</Button>}
                      {u.active && u.totp_enabled && <Button size="sm" variant="ghost" onClick={() => setConfirm({ user: u, action: 'two-step' })}>Reset two-step</Button>}
                      {u.id !== me.id && (u.active ? <Button size="sm" variant="danger" onClick={() => setConfirm({ user: u, action: 'deactivate' })}>Remove access</Button>
                        : <Button size="sm" onClick={() => setConfirm({ user: u, action: 'reactivate' })}>Restore access</Button>)}
                      </>}
                    </td>
                  </tr>
                ); })}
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
          {!superAdmin && <p class="muted" style="margin:0 0 8px; font-size:13px">New people start as Read-only reviewers. A Super Administrator then gives them their role.</p>}
          {roles.map(([k, v]) => <label class="radio-card"><input type="radio" name="role" checked={f.role === k} onChange={() => setF({ ...f, role: k })} /><div><strong>{v.label}</strong><span>{v.help}</span></div></label>)}
        </fieldset>
        {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
      </Dialog>

      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={confirm ? TEXT[confirm.action][0] : ''}
        footer={confirm && <><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button><Button variant={confirm.action === 'deactivate' ? 'red' : 'primary'} loading={busy === 'confirm'} onClick={run}>{TEXT[confirm.action][2]}</Button></>}>
        {confirm && <p style="margin:0"><strong>{confirm.user.name}</strong> — {TEXT[confirm.action][1]}</p>}
      </Dialog>

      <OneTimePassword value={secret?.value} who={secret?.who} onClose={() => setSecret(null)} />
      <RoleMatrix />
      <MemberSessions user={sessionsOf} onClose={() => setSessionsOf(null)} onChanged={reload} />
      {superAdmin && me.areas.includes('security') && <AllSessions />}
    </div>
  );
}
