// The reader's own API keys (aipolicy 2.0 Phase 6; docs/COMMERCE.md §9, §12). Shown only while the account holds API
// access (Subscription.jsx); the server checks it again for every request. A new key is shown once, here, and never
// again (only its fingerprint is stored); at most 3 active keys; a key is revoked, never deleted. Wording:
// content/account/commerce.json (DRAFT).
import { useEffect, useState } from 'preact/hooks';
import C from '../../content/account/commerce.json';
import apiDocs from '../../content/api-docs.json';
import { commerceFetch } from '../../lib/account.js';
import { fill, dateOf } from './format.js';
import U from '../../content/account/ui.json';


export default function ApiKeys() {
  const [keys, setKeys] = useState(null);
  const [limit, setLimit] = useState(3);
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState('');            // the new key, shown once
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState('');        // id of the key whose revocation is being confirmed
  const [msg, setMsg] = useState({ text: '', error: false });

  const load = async () => { const r = await commerceFetch('/api-keys'); if (r.ok) { setKeys(r.data.keys || []); setLimit(r.data.limit || 3); } else setMsg({ text: C.failed, error: true }); };
  useEffect(() => { load(); }, []);
  const active = (keys || []).filter((k) => k.status === 'active');

  const create = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true); setMsg({ text: '', error: false }); setCopied(false);
    const r = await commerceFetch('/api-keys', { method: 'POST', body: { name: name.trim() } });
    setBusy(false);
    if (!r.ok) return setMsg({ text: r.data?.message || C.failed, error: true });
    setFresh(r.data.key); setName(''); load();
  };
  const revoke = async (id) => {
    setBusy(true); setMsg({ text: '', error: false });
    const r = await commerceFetch(`/api-keys/${encodeURIComponent(id)}/revoke`, { method: 'POST' });
    setBusy(false); setConfirm('');
    if (!r.ok) setMsg({ text: C.failed, error: true });
    load();
  };
  const copy = async () => { try { await navigator.clipboard.writeText(fresh); setCopied(true); } catch { setCopied(false); } };

  return (
    <section class="acct__section" aria-labelledby="acct-keys" data-api-keys>
      <h2 id="acct-keys" class="acct__h2">{C.keysTitle}</h2>
      <p class="acct__muted">{C.keysIntro}{apiDocs.listing?.listed === true && <> <a href="/api-docs/">{C.keyDocs}</a></>}</p>
      {fresh && (
        <div class="acct__note" data-new-key>
          <p>{C.keyShownOnce}</p>
          <p class="acct__key">{fresh}</p>
          <div class="acct__row">
            <button type="button" class="acct__small" onClick={copy}>{copied ? C.keyCopied : C.keyCopy}</button>
            <button type="button" class="acct__link" onClick={() => { setFresh(''); setCopied(false); }}>{C.keyDone}</button>
          </div>
        </div>
      )}
      {keys && !keys.length && <p class="acct__muted">{C.keysNone}</p>}
      {keys && keys.length > 0 && (
        <ul class="acct__list acct__keys">
          {keys.map((k) => (
            <li data-key={k.id} data-key-status={k.status}>
              <div>
                <span class="acct__kind">{k.status === 'active' ? <code>{k.prefix}…</code> : C.keyRevoked}</span>
                <strong>{k.name}</strong>
                <span class="acct__muted" style="display:block">{fill(C.keyCreated, { date: dateOf(k.created_at) })} · {k.last_used_at ? fill(C.keyLastUsed, { date: dateOf(k.last_used_at) }) : C.keyNeverUsed}</span>
                {confirm === k.id && (
                  <div class="acct__row" style="margin-top:8px">
                    <span class="acct__muted">{C.keyRevokeConfirm}</span>
                    <button type="button" class="acct__small" data-revoke-yes disabled={busy} onClick={() => revoke(k.id)}>{C.keyRevoke}</button>
                    <button type="button" class="acct__link" onClick={() => setConfirm('')}>{U.account.cancel}</button>
                  </div>
                )}
              </div>
              {k.status === 'active' && confirm !== k.id && <button type="button" class="acct__small" data-revoke onClick={() => setConfirm(k.id)}>{C.keyRevoke}<span class="visually-hidden">: {k.name}</span></button>}
            </li>
          ))}
        </ul>
      )}
      {keys && (active.length >= limit
        ? <p class="acct__muted" data-key-limit>{C.keyLimit}</p>
        : <form class="acct__form" onSubmit={create} data-key-create>
            <div>
              <label for="acct-key-name">{C.keyName}</label>
              <input id="acct-key-name" type="text" required maxlength={120} placeholder={C.keyNamePlaceholder} value={name} onInput={(e) => setName(e.currentTarget.value)} />
            </div>
            <div class="acct__row"><button type="submit" class="acct__btn" disabled={busy || !name.trim()}>{C.keyCreate}</button></div>
          </form>)}
      <p class={msg.error ? 'acct__error' : 'acct__ok'} role="status">{msg.text}</p>
    </section>
  );
}
