import { useState } from 'preact/hooks';
import qrcode from 'qrcode-generator';
import { api, PageHeader, Button, Field, Icon, ROLE, ERRORS, toast, errText, copy } from '../ui.jsx';

function qrDataUrl(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text); qr.make();
  return qr.createDataURL(5, 2);
}

export default function Account({ me, onChange }) {
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [pwErr, setPwErr] = useState('');
  const [busy, setBusy] = useState('');
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [tsErr, setTsErr] = useState('');
  const [offPw, setOffPw] = useState('');

  const changePw = async () => {
    setPwErr('');
    if (pw.next.length < 12) return setPwErr(ERRORS.weak_password);
    if (pw.next !== pw.again) return setPwErr('The two new passwords don’t match.');
    setBusy('pw');
    const r = await api('POST', '/auth/password', { current: pw.current, next: pw.next });
    setBusy('');
    if (!r.ok) return setPwErr(errText(r));
    setPw({ current: '', next: '', again: '' }); toast('Password changed. Other devices were signed out.');
  };
  const startSetup = async () => {
    setBusy('setup'); setTsErr('');
    const r = await api('POST', '/auth/two-step/setup');
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    setSetup(r.data);
  };
  const enable = async () => {
    setBusy('enable'); setTsErr('');
    const r = await api('POST', '/auth/two-step/enable', { code });
    setBusy('');
    if (!r.ok) return setTsErr(errText(r));
    setSetup(null); setCode(''); onChange({ ...me, twoStep: true }); toast('Two-step sign-in is on');
  };
  const disable = async () => {
    setBusy('off'); setTsErr('');
    const r = await api('POST', '/auth/two-step/disable', { password: offPw });
    setBusy('');
    if (!r.ok) return setTsErr(errText(r));
    setOffPw(''); onChange({ ...me, twoStep: false }); toast('Two-step sign-in is off');
  };

  return (
    <div class="stack" style="gap:20px">
      <PageHeader title="My account" sub={<>{me.name} · {me.email} · <strong>{ROLE[me.role]?.label}</strong> — {ROLE[me.role]?.help}</>} />
      <div class="grid grid--2">
        <section class="card">
          <div class="card__head"><h2>Two-step sign-in</h2>{me.twoStep ? <span class="pill pill--ok">On</span> : <span class="pill pill--new">Off</span>}</div>
          <div class="card__pad stack">
            {me.twoStep ? <>
              <p style="margin:0">When you sign in, you enter your password and then a 6-digit code from your authenticator app. This keeps reports safe even if your password leaks.</p>
              <Field label="To turn it off, enter your password"><input class="input" type="password" autocomplete="current-password" value={offPw} onInput={(e) => setOffPw(e.currentTarget.value)} /></Field>
              {tsErr && <div class="notice notice--red"><Icon name="alert" size={18} />{tsErr}</div>}
              <div><Button variant="danger" loading={busy === 'off'} disabled={!offPw} onClick={disable}>Turn off</Button></div>
            </> : !setup ? <>
              <div class="notice notice--warn"><Icon name="shield" size={18} /><span>Strongly recommended for everyone who can read reports. It takes two minutes.</span></div>
              <p style="margin:0">You’ll need an authenticator app on your phone — for example Google Authenticator, Microsoft Authenticator, 1Password or Authy.</p>
              <div><Button variant="primary" loading={busy === 'setup'} onClick={startSetup}><Icon name="key" size={16} />Set it up</Button></div>
            </> : <>
              <p style="margin:0"><strong>1.</strong> Open your authenticator app and add a new account by scanning this code:</p>
              <div class="qr"><img src={qrDataUrl(setup.url)} alt="QR code for your authenticator app" /></div>
              <p class="muted" style="margin:0; font-size:13px; text-align:center">Can’t scan? Type this key instead:</p>
              <div class="secret" style="font-size:14px">{setup.secret.match(/.{1,4}/g).join(' ')}</div>
              <div style="text-align:center"><button type="button" class="linkbtn" onClick={() => copy(setup.secret)}>Copy key</button></div>
              <Field label="2. Type the 6-digit code the app now shows"><input class="input" style="font-family:var(--mono); font-size:20px; letter-spacing:.3em; text-align:center" inputMode="numeric" autocomplete="one-time-code" maxLength={6} value={code} onInput={(e) => setCode(e.currentTarget.value.replace(/\D/g, ''))} /></Field>
              {tsErr && <div class="notice notice--red"><Icon name="alert" size={18} />{tsErr}</div>}
              <div class="row"><Button variant="primary" loading={busy === 'enable'} disabled={code.length !== 6} onClick={enable}>Turn on</Button><Button variant="ghost" onClick={() => { setSetup(null); setCode(''); }}>Cancel</Button></div>
            </>}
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
            <p class="muted" style="margin:0; font-size:12.5px">You’re signed out automatically after 2 hours without activity, and after 12 hours in any case.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
