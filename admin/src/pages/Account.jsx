import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Button, Field, Icon, Loading, ROLE, ERRORS, toast, errText } from '../ui.jsx';
import { EnrolSteps, RecoveryCodes, SessionTable, revokeOwn } from './TwoStep.jsx';

export default function Account({ me, onChange }) {
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [pwErr, setPwErr] = useState('');
  const [busy, setBusy] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [codes, setCodes] = useState(null);       // freshly shown recovery codes
  const [rcPw, setRcPw] = useState('');
  const [rcErr, setRcErr] = useState('');
  const [offPw, setOffPw] = useState('');
  const [tsErr, setTsErr] = useState('');
  const info = useLoad('/auth/me');
  const sessions = useLoad('/auth/sessions');
  const left = info.data?.recoveryCodesLeft;
  const role = me.accountRole ?? me.role;

  const changePw = async () => {
    setPwErr('');
    if (pw.next.length < 12) return setPwErr(ERRORS.weak_password);
    if (pw.next !== pw.again) return setPwErr('The two new passwords don’t match.');
    setBusy('pw');
    const r = await api('POST', '/auth/password', { current: pw.current, next: pw.next });
    setBusy('');
    if (!r.ok) return setPwErr(errText(r));
    setPw({ current: '', next: '', again: '' }); sessions.reload();
    toast(r.data?.sessionsEnded ? `Password changed. ${r.data.sessionsEnded} other session${r.data.sessionsEnded === 1 ? ' was' : 's were'} signed out.` : 'Password changed.');
  };
  const regenerate = async () => {
    setBusy('rc'); setRcErr('');
    const r = await api('POST', '/auth/recovery-codes', { password: rcPw });
    setBusy('');
    if (!r.ok) return setRcErr(errText(r));
    setRcPw(''); setCodes(r.data.recoveryCodes);
  };
  const disable = async () => {
    setBusy('off'); setTsErr('');
    const r = await api('POST', '/auth/two-step/disable', { password: offPw });
    setBusy('');
    if (!r.ok) return setTsErr(errText(r));
    setOffPw(''); onChange({ ...me, twoStep: false }); toast('Two-step sign-in is off');
  };
  const revokeOthers = async () => {
    setBusy('others');
    const r = await api('POST', '/auth/sessions/revoke-others');
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.ended ? `Signed out of ${r.data.ended} other session${r.data.ended === 1 ? '' : 's'}` : 'No other sessions were open'); sessions.reload();
  };

  return (
    <div class="stack" style="gap:20px">
      <PageHeader title="My account" sub={<>{me.name} · {me.email} · <strong>{ROLE[role]?.label}</strong> — {ROLE[role]?.help}</>} />
      <div class="grid grid--2">
        <section class="card">
          <div class="card__head"><h2>Two-step sign-in</h2>{me.twoStep ? <span class="pill pill--ok">On</span> : <span class="pill pill--new">Off</span>}</div>
          <div class="card__pad stack">
            {codes ? <RecoveryCodes codes={codes} doneLabel="Done" onDone={() => { setCodes(null); info.reload(); toast('New recovery codes saved'); }} />
            : me.twoStep ? <>
              <p style="margin:0">When you sign in, you enter your password and then a 6-digit code from your authenticator app. {me.twoStepRequired ? 'It is required for every aipolicy staff account and cannot be switched off.' : ''}</p>
              <div class="notice"><Icon name="key" size={18} /><span>Recovery codes left: <strong>{left ?? '…'}</strong> of 10. Each one signs you in once if you lose your phone.{left !== undefined && left <= 3 ? ' Create new ones soon.' : ''}</span></div>
              <Field label="To create new recovery codes, enter your password" hint="Your old codes stop working."><input class="input" type="password" autocomplete="current-password" value={rcPw} onInput={(e) => setRcPw(e.currentTarget.value)} /></Field>
              {rcErr && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} />{rcErr}</div>}
              <div><Button loading={busy === 'rc'} disabled={!rcPw} onClick={regenerate}>Create new recovery codes</Button></div>
              <p class="muted" style="margin:0; font-size:12.5px">New phone? Ask an admin to reset your two-step sign-in: you are signed out and set it up again at your next sign-in.</p>
              {!me.twoStepRequired && <>
                <Field label="To turn it off, enter your password"><input class="input" type="password" autocomplete="current-password" value={offPw} onInput={(e) => setOffPw(e.currentTarget.value)} /></Field>
                {tsErr && <div class="notice notice--red"><Icon name="alert" size={18} />{tsErr}</div>}
                <div><Button variant="danger" loading={busy === 'off'} disabled={!offPw} onClick={disable}>Turn off</Button></div>
              </>}
            </> : !enrolling ? <>
              <div class="notice notice--warn"><Icon name="shield" size={18} /><span>{me.twoStepRequired ? 'Required for every staff account.' : 'Strongly recommended for everyone who can read reports.'} It takes two minutes.</span></div>
              <div><Button variant="primary" onClick={() => setEnrolling(true)}><Icon name="key" size={16} />Set it up</Button></div>
            </> : <EnrolSteps onCancel={() => setEnrolling(false)} onDone={(c) => { setEnrolling(false); setCodes(c); onChange({ ...me, twoStep: true, mustEnrol: false }); sessions.reload(); }} />}
          </div>
        </section>
        <section class="card">
          <div class="card__head"><h2>Change password</h2></div>
          <div class="card__pad stack">
            <Field label="Current password"><input class="input" type="password" autocomplete="current-password" value={pw.current} onInput={(e) => setPw({ ...pw, current: e.currentTarget.value })} /></Field>
            <Field label="New password" hint="At least 12 characters."><input class="input" type="password" autocomplete="new-password" value={pw.next} onInput={(e) => setPw({ ...pw, next: e.currentTarget.value })} /></Field>
            <Field label="New password again"><input class="input" type="password" autocomplete="new-password" value={pw.again} onInput={(e) => setPw({ ...pw, again: e.currentTarget.value })} /></Field>
            {pwErr && <div class="notice notice--red"><Icon name="alert" size={18} />{pwErr}</div>}
            <div><Button variant="primary" loading={busy === 'pw'} onClick={changePw}>Change password</Button></div>
            <p class="muted" style="margin:0; font-size:12.5px">Changing your password signs out every other device. You’re signed out automatically after 2 hours without activity, and after 12 hours in any case.</p>
          </div>
        </section>
      </div>
      <section class="card">
        <div class="card__head"><h2>Where you’re signed in</h2>
          <Button size="sm" loading={busy === 'others'} disabled={!(sessions.data?.items || []).some((s) => !s.current)} onClick={revokeOthers}>Sign out all other devices</Button></div>
        <div class="card__pad stack">
          <p class="muted" style="margin:0; font-size:13px">Each device shows the browser and system only — no address or location is kept. Signing a device out takes effect immediately.</p>
          {sessions.loading && !sessions.data ? <Loading rows={2} /> : <SessionTable items={sessions.data?.items || []} busy={busy} onRevoke={async (s) => { setBusy(s.id); await revokeOwn(s, sessions.reload); setBusy(''); }} />}
        </div>
      </section>
    </div>
  );
}
