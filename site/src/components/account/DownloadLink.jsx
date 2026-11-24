// Every bulk download of the databases (CSV, JSON, Excel, and the ZIP for R) goes through this link. The files are free with a
// reader account (api/src/account/downloads.ts):
//   * signed in: asks for a two-minute ticket for exactly this file and starts the download ("Preparing your download…");
//   * signed out: the link stays visible with a small "Free account" tag and opens a dialog with the sign-in
//     (components/account/SignIn.jsx). The intended download is remembered for this tab; once the reader is signed in
//     (here, or back from the e-mailed link) the dialog offers "You are signed in. Download now".
//
//   <DownloadLink class="hd-btn" data-csv href={imUrl('/export.csv')}>{D.use.csv}</DownloadLink>
// href: the download address as before (with or without the API's origin). Wording: content/account/ui.json "download".
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import U from '../../content/account/ui.json';
import SignIn from './SignIn.jsx';
import { isSignedIn, onAccountChange } from '../../lib/account.js';
import { apiPath, herePath, startDownload, rememberDownload, pendingDownload, forgetDownload } from '../../lib/downloads.js';
import '../../styles/account.css';

const D = U.download;
const Lock = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path fill="currentColor" d="M3.5 5V3.6a2.5 2.5 0 0 1 5 0V5h.75c.41 0 .75.34.75.75v4.5c0 .41-.34.75-.75.75h-6.5A.75.75 0 0 1 2 10.25v-4.5c0-.41.34-.75.75-.75h.75Zm1.2 0h2.6V3.6a1.3 1.3 0 0 0-2.6 0V5Z" /></svg>
);

// ------------------------------------------------------------------ the dialog (one for the page)
let host = null;
function DownloadDialog({ href, label, onClosed }) {
  const ref = useRef(null);
  const [signed, setSigned] = useState(isSignedIn());
  const [status, setStatus] = useState({ text: '', error: false });
  useEffect(() => {
    const d = ref.current;
    try { d.showModal(); } catch { d.setAttribute('open', ''); }
    const closed = () => onClosed();
    d.addEventListener('close', closed);
    const stop = onAccountChange(() => setSigned(isSignedIn()));
    return () => { d.removeEventListener('close', closed); stop(); };
  }, []);
  const close = () => { try { ref.current.close(); } catch { onClosed(); } };
  const go = async () => {
    setStatus({ text: D.preparing, error: false });
    const r = await startDownload(href);
    if (r === 'ok') { forgetDownload(); setStatus({ text: D.started, error: false }); setTimeout(close, 1200); }
    else if (r === 'signed_out') { setSigned(false); setStatus({ text: '', error: false }); }
    else setStatus({ text: D.failed, error: true });
  };
  return (
    <dialog ref={ref} class="dl-dialog" aria-labelledby="dl-dialog-title" data-download-dialog onClick={(e) => { if (e.target === ref.current) close(); }}>
      <div class="acct">
        <button type="button" class="dl-dialog__close" onClick={close} aria-label={D.close} title={D.close}>×</button>
        {signed ? (
          <>
            <h2 class="acct__title" id="dl-dialog-title">{D.readyTitle}</h2>
            {label && <p class="acct__muted">{label}</p>}
            <button type="button" class="acct__btn" data-download-now onClick={go} disabled={status.text === D.preparing}>{D.ready}</button>
            <p class={`acct__${status.error ? 'error' : 'ok'}`} role="status">{status.text}</p>
          </>
        ) : (
          <>
            <h2 class="acct__title" id="dl-dialog-title">{D.dialogTitle}</h2>
            <p>{D.dialogText}</p>
            {label && <p class="acct__muted">{label}</p>}
            <SignIn next={herePath()} idPrefix="dl" onSignedIn={() => setSigned(true)} />
          </>
        )}
      </div>
    </dialog>
  );
}
/** Opens the dialog for this download (and remembers it, so it can be offered after signing in). */
function openDownloadDialog(href, label) {
  if (!isSignedIn()) rememberDownload(href, label);
  if (!host) { host = document.createElement('div'); host.setAttribute('data-download-host', ''); document.body.appendChild(host); }
  const opener = document.activeElement;
  render(null, host);
  render(<DownloadDialog href={href} label={label} onClosed={() => { render(null, host); try { opener?.focus?.(); } catch {} }} />, host);
}

// After signing in, the download asked for on this page is offered once (by the first link that matches it).
let offered = false;

export default function DownloadLink({ href, children, class: cls, title, ...rest }) {
  const [signed, setSigned] = useState(null);   // null until the browser has looked
  const [status, setStatus] = useState({ text: '', error: false });
  const [busy, setBusy] = useState(false);
  const labelRef = useRef(null);
  const label = () => (labelRef.current?.textContent || '').trim();
  // Signed in when the page opened (the e-mailed link brought the reader here): only then is the remembered download
  // offered. A sign-in in ANOTHER tab (the link opened there) must not use it up in this one, which nobody is looking at.
  const atOpen = useRef(null);
  useEffect(() => {
    const look = () => { const now = isSignedIn(); if (atOpen.current === null) atOpen.current = now; setSigned(now); };
    look();
    return onAccountChange(look);
  }, []);
  useEffect(() => {
    if (!signed || offered || !atOpen.current) return;
    const p = pendingDownload();
    // Offered once: forgotten now, so another tab or a later visit does not offer it again.
    if (p && p.page === herePath() && p.path === apiPath(href)) { offered = true; forgetDownload(); openDownloadDialog(href, p.label || label()); }
  }, [signed, href]);

  const onClick = async (e) => {
    e.preventDefault();
    if (!isSignedIn()) return openDownloadDialog(href, label());
    if (busy) return;
    setBusy(true); setStatus({ text: D.preparing, error: false });
    const r = await startDownload(href);
    setBusy(false);
    if (r === 'ok') { setStatus({ text: D.started, error: false }); setTimeout(() => setStatus({ text: '', error: false }), 4000); }
    else if (r === 'signed_out') { setStatus({ text: '', error: false }); openDownloadDialog(href, label()); }
    else setStatus({ text: D.failed, error: true });
  };
  const signInHref = signed === null ? '/auth/' : `/auth/?next=${encodeURIComponent(herePath())}`;
  return (
    <>
      <a class={cls} href={signed ? href : signInHref} title={title} onClick={onClick} aria-busy={busy ? 'true' : undefined}
        data-download-gated={signed ? 'signed-in' : 'signed-out'} {...rest}>
        <span ref={labelRef}>{children}</span>
        {signed === false && <span class="dl-lock" data-lock><Lock />{D.lock}</span>}
      </a>
      <span class={`dl-status${status.error ? ' dl-status--error' : ''}`} role="status">{status.text}</span>
    </>
  );
}
