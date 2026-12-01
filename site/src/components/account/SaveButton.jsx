// "Save to account" for any page: <SaveButton kind="news" ref_="slug" title="…" path="/news/slug/" client:idle />
// kind: news | record | institution | research | edition. Signed-out readers get a link to sign in, or nothing
// with signedOut="hide" (for pages that already offer saving on this device).
import { on } from '../../lib/features.js';
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/account/ui.json';
import { isSignedIn, isSavedToAccount, toggleSaved, onAccountChange } from '../../lib/account.js';

const T = U.save;

export default function SaveButton(props) {
  // Saving to an account needs reader accounts, which need e-mail sign-in (content/features.json accounts).
  return on('accounts') ? <AccountSave {...props} /> : null;
}

function AccountSave({ kind, ref_, title, path, signedOut = 'link', class: cls = 'acct__small' }) {
  const [signed, setSigned] = useState(null);   // null until the browser has looked (nothing is rendered on the server)
  const [saved, setSaved] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    const look = async () => {
      const s = isSignedIn();
      if (live) setSigned(s);
      if (s) { const v = await isSavedToAccount(kind, ref_); if (live) setSaved(v); }
    };
    look();
    const stop = onAccountChange(look);
    return () => { live = false; stop(); };
  }, [kind, ref_]);

  if (signed === null) return null;
  if (!signed) return signedOut === 'hide' ? null : <a class={cls} href="/auth/">{T.signIn}</a>;
  const onClick = async () => {
    const r = await toggleSaved({ kind, ref: ref_, title, path });
    if (r === null) { setMsg(T.failed); setTimeout(() => setMsg(''), 3000); } else { setMsg(''); setSaved(r); }
  };
  return (
    <>
      <button type="button" class={cls} aria-pressed={saved} onClick={onClick}>{saved ? T.saved : T.save}</button>
      {msg && <span class="np-tool__msg" role="status">{msg}</span>}
    </>
  );
}
