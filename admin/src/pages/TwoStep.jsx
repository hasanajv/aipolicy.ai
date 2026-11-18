// Two-step sign-in (mandatory for every staff account, M1.3): enrolment, recovery codes and the session list.
// Used by the first-sign-in screen (main.jsx), My account and Team.
import { useState } from 'preact/hooks';
import qrcode from 'qrcode-generator';
import { api, Button, Field, Icon, toast, errText, copy, ago, fmtDateTime } from '../ui.jsx';

export function qrDataUrl(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text); qr.make();
  return qr.createDataURL(5, 2);
}

/** Scan → confirm with a code → recovery codes. `onDone(codes)` after the authenticator is confirmed. */
export function EnrolSteps({ onDone, onCancel }) {
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const start = async () => {
    setBusy('setup'); setErr('');
    const r = await api('POST', '/auth/two-step/setup');
    setBusy('');
    if (!r.ok) return setErr(errText(r));
    setSetup(r.data);
  };
  const confirm = async (e) => {
    e?.preventDefault(); setBusy('enable'); setErr('');
    const r = await api('POST', '/auth/two-step/enable', { code });
    setBusy('');
    if (!r.ok) return setErr(errText(r));
    onDone(r.data.recoveryCodes || []);
  };
  if (!setup) return (
    <div class="stack">
      <p style="margin:0">You’ll need an authenticator app on your phone — for example Google Authenticator, Microsoft Authenticator, 1Password or Authy.</p>
      {err && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} />{err}</div>}
      <div class="row"><Button variant="primary" loading={busy === 'setup'} onClick={start}><Icon name="key" size={16} />Set it up</Button>{onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}</div>
    </div>
  );
  return (
    <form class="stack" onSubmit={confirm} noValidate>
      <p style="margin:0"><strong>1.</strong> Open your authenticator app and add a new account by scanning this code:</p>
      <div class="qr"><img src={qrDataUrl(setup.url)} alt="QR code for your authenticator app" /></div>
      <p class="muted" style="margin:0; font-size:13px; text-align:center">Can’t scan? Type this key instead:</p>
      <div class="secret" style="font-size:14px">{setup.secret.match(/.{1,4}/g).join(' ')}</div>
      <div style="text-align:center"><button type="button" class="linkbtn" onClick={() => copy(setup.secret)}>Copy key</button></div>
      <Field label="2. Type the 6-digit code the app now shows"><input class="input code" inputMode="numeric" autocomplete="one-time-code" maxLength={6} value={code} onInput={(e) => setCode(e.currentTarget.value.replace(/\D/g, ''))} autoFocus /></Field>
      {err && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} />{err}</div>}
      <div class="row"><Button variant="primary" type="submit" loading={busy === 'enable'} disabled={code.length !== 6}>Turn on</Button>{onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}</div>
    </form>
  );
}

/** The ten recovery codes, shown once. The person must confirm they saved them before continuing. */
export function RecoveryCodes({ codes, onDone, doneLabel = 'Continue' }) {
  const [saved, setSaved] = useState(false);
  const text = `aipolicy admin — recovery codes (each works once)\n\n${codes.join('\n')}\n`;
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'aipolicy-admin-recovery-codes.txt' });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  return (
    <div class="stack">
      <div class="notice notice--warn"><Icon name="shield" size={18} /><span>Save these recovery codes now — in your password manager, or printed and kept safe. Each one signs you in <strong>once</strong> if you lose your phone. They are shown only this time.</span></div>
      <ol class="secret" style="list-style:none; padding:12px 14px; margin:0; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:4px 18px; text-align:left" aria-label="Recovery codes">
        {codes.map((c) => <li>{c}</li>)}
      </ol>
      <div class="row"><Button onClick={() => copy(codes.join('\n'))}><Icon name="copy" size={16} />Copy</Button><Button onClick={download}>Download as a text file</Button></div>
      <label class="row" style="gap:8px; flex-wrap:nowrap"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.currentTarget.checked)} /><span>I have saved my recovery codes somewhere safe.</span></label>
      <div><Button variant="primary" disabled={!saved} onClick={onDone}>{doneLabel}</Button></div>
    </div>
  );
}

const via = { code: 'code', recovery_code: 'recovery code', password: 'password only' };

/** A person's live sessions. `own`: the caller's own list (each one can be ended; the current one is marked). */
export function SessionTable({ items, onRevoke, busy }) {
  if (!items.length) return <p class="muted" style="margin:0">No active sessions.</p>;
  return (
    <div class="table-wrap" tabIndex={0} role="region" aria-label="Sessions — scroll sideways for more">
      <table class="t">
        <thead><tr><th>Device</th><th>Signed in</th><th>Last active</th><th>With</th>{onRevoke && <th><span class="sr">Actions</span></th>}</tr></thead>
        <tbody>{items.map((s) => (
          <tr>
            <td><strong>{s.device}</strong>{s.current && <span class="pill pill--ok" style="margin-left:6px">This device</span>}{s.waitingForCode && <span class="pill pill--work" style="margin-left:6px">Waiting for code</span>}</td>
            <td class="muted" style="white-space:nowrap">{fmtDateTime(s.createdAt)}</td>
            <td class="muted" style="white-space:nowrap">{ago(s.lastSeenAt)}</td>
            <td class="muted">{via[s.signedInWith] ?? '—'}</td>
            {onRevoke && <td style="text-align:right">{!s.current && <Button size="sm" variant="ghost" loading={busy === s.id} onClick={() => onRevoke(s)}>Sign out</Button>}</td>}
          </tr>))}
        </tbody>
      </table>
    </div>
  );
}

export async function revokeOwn(s, reload) {
  const r = await api('POST', `/auth/sessions/${s.id}/revoke`);
  if (!r.ok) return toast(errText(r), 'bad');
  toast(`Signed out: ${s.device}`); reload();
}
