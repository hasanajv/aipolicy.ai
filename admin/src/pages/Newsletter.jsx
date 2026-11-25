import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Pager, Search, Icon, useDebounced, fmtDate, fmtDateTime, toast, errText, saveBlob } from '../ui.jsx';

import { ED_STATUS as ISSUE } from './weekly/common.jsx';
/** The latest aipolicy Monthly edition, the totals and growth week by week. */
function Overview() {
  const { data } = useLoad('/subscribers/overview');
  if (!data) return null;
  const t = data.totals, l = data.latest;
  const max = Math.max(1, ...data.weeks.map((w) => Math.max(w.joined, w.left)));
  return <div class="stack" style="margin-bottom:18px">
    <div class="card card__pad nl-next">
      <div><p class="nr-kicker">Latest aipolicy Monthly edition</p>
        {l ? <><p style="margin:2px 0 6px; font-size:18px; font-weight:700">{l.title || 'Not written yet'}</p>
          <p style="margin:0" class="muted">Period {fmtDate(l.week_start)} to {fmtDate(l.week_end)} · <span class={`pill pill--${ISSUE[l.status]?.[0]}`}>{ISSUE[l.status]?.[1]}</span>
            {l.status === 'scheduled' && l.send_after ? ` · goes out ${fmtDateTime(l.send_after)}` : ''}{l.status === 'distributed' ? ` · ${l.recipients} recipients, ${fmtDateTime(l.sent_at)}` : ''}</p></>
          : <p class="muted" style="margin:4px 0 0">No edition yet. The first one is drafted automatically when a monthly update finishes.</p>}
        <p class="muted" style="margin:10px 0 0; font-size:13px">Monthly: after each monthly update a draft is put together automatically and admins are told; it is sent only after an admin approves the exact version. Nothing is sent without that approval.</p></div>
      {l && <a class="btn btn--primary" href={`#/newsletter/${l.id}`}>Open the edition<Icon name="go" size={16} /></a>}
    </div>
    <div class="grid grid--4">
      <div class="card card__pad stat"><span>Confirmed subscribers</span><strong>{t.confirmed}</strong><small class="muted">receive the newsletter</small></div>
      <div class="card card__pad stat"><span>New this week</span><strong>+{t.new7}</strong><small class="muted">confirmed in the last 7 days</small></div>
      <div class="card card__pad stat"><span>Waiting to confirm</span><strong>{t.pending}</strong><small class="muted">removed after 7 days if not confirmed</small></div>
      <div class="card card__pad stat"><span>Unsubscribed</span><strong>{t.unsubscribed}</strong><small class="muted">{t.unsubscribed7} in the last 7 days · never e-mailed again</small></div>
    </div>
    <div class="rp-grid">
      <div class="card card__pad"><h2 class="nr-h">Joined and left, week by week</h2>
        <div class="nl-weeks" role="img" aria-label={data.weeks.map((w) => `Week of ${w.week}: ${w.joined} joined, ${w.left} left`).join('; ')}>
          {data.weeks.map((w) => <div title={`Week of ${fmtDate(w.week)}: +${w.joined} / −${w.left}`}><i class="j" style={`--h:${(w.joined / max) * 100}%`} /><i class="l" style={`--h:${(w.left / max) * 100}%`} /></div>)}
        </div>
        <p class="au-legend"><i class="au-web" /> Joined <i class="au-app" /> Unsubscribed</p></div>
      <div class="card card__pad"><h2 class="nr-h">Where people signed up</h2>{!data.sources.length ? <p class="muted" style="margin:0">No confirmed subscribers yet.</p> :
        <ul class="nr-bars rp-bars">{data.sources.map((r) => <li><span title={r.k}>{r.k || 'unknown'}</span><i style={`--w:${(r.n / Math.max(...data.sources.map((x) => x.n))) * 100}%`} /><b>{r.n}</b></li>)}</ul>}</div>
    </div>
  </div>;
}

export default function Newsletter({ me }) {
  const admin = me?.role === 'admin';
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, loading, reload } = useLoad(`/subscribers?status=${status}&q=${encodeURIComponent(dq)}&page=${page}`);
  const [remove, setRemove] = useState(null);
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    const r = await api('GET', '/subscribers.csv', undefined, { file: true });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    saveBlob(r); toast('Download started');
  };
  const toggleTest = async (s) => {
    const inGroup = (s.segments ?? []).includes('test');
    const r = await api('PUT', `/newsletter/subscribers/${s.id}/segments`, { segments: inGroup ? [] : ['test'] });
    if (!r.ok) return toast(errText(r), 'bad');
    toast(inGroup ? 'Removed from the test group' : 'Added to the test group'); reload();
  };
  const doRemove = async () => {
    const r = await api('DELETE', `/subscribers/${remove.id}`);
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Removed — this address won’t be added again'); setRemove(null); reload();
  };

  return (
    <div>
      <PageHeader back={{ href: '#/newsletter', label: 'Newsletter centre' }} title="Subscribers" sub="Everyone who signed up for aipolicy Monthly (including those who signed up for its earlier format) on the website or in the app. Only people who confirmed through the link we e-mailed them receive it."
        actions={<Button variant="primary" loading={busy} onClick={download}><Icon name="download" size={16} />Download confirmed list</Button>} />
      <Overview />
      <div class="toolbar">
        <Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Find an e-mail address" />
        <div class="chips" role="group" aria-label="Show">
          {[['', 'Everyone'], ['confirmed', 'Confirmed'], ['pending', 'Not confirmed']].map(([v, l]) => <button type="button" class="chip" aria-pressed={status === v} onClick={() => { setStatus(v); setPage(1); }}>{l}</button>)}
        </div>
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="inbox" title="No subscribers found" /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
            <table class="t">
              <thead><tr><th>E-mail</th><th>Status</th><th>Signed up on</th><th>Signed up</th><th>Test group</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>
                {data.items.map((s) => (
                  <tr>
                    <td>{s.email}</td>
                    <td>{s.status === 'confirmed' ? <span class="pill pill--ok">Confirmed</span> : <span class="pill pill--off">Not confirmed</span>}</td>
                    <td class="muted">{s.source || '—'}</td>
                    <td class="muted">{fmtDate(s.created_at)}</td>
                    <td>{s.segments === undefined ? <span class="muted" title="The list does not report groups yet">—</span> : (s.segments ?? []).includes('test') ? <span class="pill pill--info">In test group</span> : <span class="muted">—</span>}
                      {admin && s.status === 'confirmed' && <Button size="sm" variant="ghost" onClick={() => toggleTest(s)}>{(s.segments ?? []).includes('test') ? 'Remove' : 'Add'}</Button>}</td>
                    <td style="text-align:right"><Button size="sm" variant="ghost" onClick={() => setRemove(s)}>Remove</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
        </>}
      </div>
      <p class="muted" style="font-size:12.5px; margin-top:12px">Readers unsubscribe themselves with the one-click link in every issue. Use “Remove” when someone asks you directly.</p>
      <Dialog open={!!remove} onClose={() => setRemove(null)} title="Remove this subscriber?"
        footer={<><Button variant="ghost" onClick={() => setRemove(null)}>Cancel</Button><Button variant="red" onClick={doRemove}>Remove</Button></>}>
        <p style="margin:0"><strong>{remove?.email}</strong> will be deleted. We keep only a scrambled fingerprint of the address so it can’t be signed up again by mistake.</p>
      </Dialog>
    </div>
  );
}
