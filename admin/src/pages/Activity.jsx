import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Pager, Search, Button, Icon, useDebounced, fmtDateTime, ago, toast, errText } from '../ui.jsx';

const short = (h) => (h ? `${h.slice(0, 12)}…${h.slice(-6)}` : '—');

/** M1.13: the hash chain that makes the log tamper-evident — status, "verify now", and (super admins) "anchor now". */
function ChainStatus({ me, onVerified }) {
  const { data, loading, reload } = useLoad('/activity/chain');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const verify = async () => {
    setBusy('verify');
    const r = await api('POST', '/activity/chain/verify');
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    setResult(r.data); reload(); onVerified();
    toast(r.data.ok ? `Chain intact: ${r.data.count.toLocaleString('en-GB')} entries checked` : 'The chain is broken — see the details', r.data.ok ? 'ok' : 'bad');
  };
  const anchor = async () => {
    setBusy('anchor');
    const r = await api('POST', '/security/anchor');
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    reload(); onVerified(); toast(`Anchor written: ${r.data.file}`);
  };
  if (loading && !data) return <div class="card card__pad" style="margin-bottom:18px"><Loading rows={2} /></div>;
  if (!data) return null;
  const last = result ? { ...result, by: me.name } : data.lastVerification;
  const broken = last && !last.ok;
  return (
    <section class="card" style="margin-bottom:18px" aria-labelledby="chain-h">
      <div class="card__head">
        <h2 id="chain-h">Tamper check</h2>
        {!last ? <span class="pill pill--off">Not checked yet</span> : broken ? <span class="pill pill--bad">Broken</span> : <span class="pill pill--ok">Intact</span>}
      </div>
      <div class="card__pad stack">
        <p style="margin:0">Every entry carries a fingerprint of itself and of the entry before it, so a changed, removed or inserted entry breaks the chain. The database refuses edits and deletions; a daily anchor of the latest fingerprint is written to the archive storage, so even a rewrite by someone with full database access shows up.</p>
        {broken && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} /><span><strong>First broken link{last.firstBreak?.seq ? `: entry #${last.firstBreak.seq}` : ''}.</strong> {last.firstBreak?.text}{last.firstBreak?.detail ? ` (${last.firstBreak.detail})` : ''}. Tell the Super Administrator; do not try to repair the log.</span></div>}
        <dl class="kv" style="display:grid; grid-template-columns:max-content 1fr; gap:6px 16px; margin:0; font-size:13.5px">
          <dt class="muted">Entries</dt><dd style="margin:0">{data.count.toLocaleString('en-GB')} · latest #{data.head?.seq ?? 0}</dd>
          <dt class="muted">Latest fingerprint</dt><dd style="margin:0; font-family:var(--mono); font-size:12.5px">{short(data.head?.hash)}</dd>
          <dt class="muted">Last check</dt><dd style="margin:0">{last ? <>{fmtDateTime(last.checkedAt)} by {last.by ?? 'the daily job'} · {last.count.toLocaleString('en-GB')} entries{last.anchorsChecked ? `, ${last.anchorsChecked} anchor${last.anchorsChecked === 1 ? '' : 's'}` : ''}</> : 'never'}</dd>
          <dt class="muted">Last anchor</dt><dd style="margin:0">{data.lastAnchor ? <>{ago(data.lastAnchor.at)} · entry #{data.lastAnchor.seq} · <span style="font-family:var(--mono); font-size:12.5px">{short(data.lastAnchor.hash)}</span></> : 'none yet (the daily job writes one at 01:50 UTC)'}{data.anchorJob && data.anchorJob.ok === false ? <span class="pill pill--new" style="margin-left:6px">Last daily run failed</span> : null}</dd>
          <dt class="muted">Kept</dt><dd style="margin:0">without a time limit</dd>
        </dl>
        <div class="row">
          <Button variant="primary" loading={busy === 'verify'} onClick={verify}><Icon name="shield" size={16} />Verify the chain now</Button>
          {me.areas.includes('security') && <Button loading={busy === 'anchor'} onClick={anchor}>Write an anchor now</Button>}
        </div>
      </div>
    </section>
  );
}

export default function Activity({ me }) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, loading, reload } = useLoad(`/activity?q=${encodeURIComponent(dq)}&page=${page}`);
  return (
    <div>
      <PageHeader title="Activity log" sub="Every sign-in and failed sign-in, every opened report, every change, approval and download, with who and when. Entries can’t be edited or deleted — by anyone." />
      {me && <ChainStatus me={me} onVerified={reload} />}
      <div class="toolbar"><Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Search by person, action or reference" /></div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="list" title="Nothing found" /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
            <table class="t">
              <thead><tr><th>#</th><th>When</th><th>Who</th><th>What</th><th>Item</th></tr></thead>
              <tbody>{data.items.map((a) => <tr><td class="muted" style="font-family:var(--mono); font-size:12.5px">{a.seq ?? '—'}</td><td class="muted" style="white-space:nowrap">{fmtDateTime(a.at)}</td><td><strong>{a.actor_name}</strong></td><td>{a.action}</td><td class="muted" style="font-family:var(--mono); font-size:12.5px">{a.target || ''}</td></tr>)}</tbody>
            </table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
        </>}
      </div>
    </div>
  );
}
