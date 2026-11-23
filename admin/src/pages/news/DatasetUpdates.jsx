// AIPolicy News → Dataset updates (M7.6): records newly published in the public databases, offered to the editors as
// candidates. Not every database update is news: an editor adds one to the stories or sets it aside with a reason.
// Nothing here drafts or publishes anything (AI is off; even with AI, an article still needs an editor's approval).
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, fmtDateTime, toast, errText } from '../../ui.jsx';
import { Pill } from './common.jsx';

const STATE = { new: ['new', 'New'], offered: ['ok', 'Added to the stories'], dismissed: ['off', 'Set aside'], withdrawn: ['off', 'No longer public'] };
const DATASET = { 'incident-map': 'Incident Map', 'law-and-standards': 'Law & Standards', 'algorithm-register': 'Algorithm Register', enforcement: 'Enforcement & Litigation', procurement: 'Procurement & Vendors',
  'impact-assessments': 'Impact Assessments', evaluations: 'Evaluations', 'standards-implementation': 'Standards Implementation', accountability: 'Accountability & Remedy', 'governance-implementation': 'Governance Implementation' };

export default function DatasetUpdates() {
  const [state, setState] = useState('new');
  const { data, loading, reload } = useLoad(`/news/dataset-updates?state=${state}`);
  const [dismiss, setDismiss] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (path, body, done) => {
    setBusy(true);
    const r = await api('POST', path, body);
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(done); reload();
  };
  return (
    <div class="stack">
      <PageHeader title="Dataset updates" sub="Records newly published in the public databases, after a person checked and published them. Not every update is news: add one to the stories (it then waits there like any other candidate; nothing is written or published automatically) or set it aside with a reason. Algorithm Register entries arrive from the official registers in groups, so they are shown as one item per register and day."
        actions={<Button loading={busy} onClick={() => act('/news/dataset-updates/refresh', undefined, 'Looked for new records')}>Look now</Button>} />
      <nav class="sbar__tabs" aria-label="Show">{Object.entries(STATE).map(([k, [, l]]) => <a href="javascript:void 0" aria-current={state === k ? 'page' : undefined} onClick={() => setState(k)}>{l}{data?.counts?.[k] ? ` (${data.counts[k]})` : ''}</a>)}</nav>
      <section class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="news" title="Nothing here" text={`Only records published after ${data?.since ? fmtDateTime(data.since) : 'this feature was switched on'} are offered.`} /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Dataset updates"><table class="t">
            <thead><tr><th>Record</th><th>Database</th><th>Published</th><th>State</th><th><span class="sr">Actions</span></th></tr></thead>
            <tbody>{data.items.map((u) => <tr>
              <td><strong>{u.title}</strong>{u.country && <span class="muted"> · {u.country}</span>}{u.page_url && <div class="muted" style="font-size:12.5px">{u.page_url}</div>}{u.reason && <div class="muted" style="font-size:12.5px">{u.reason}{u.decided_by ? ` — ${u.decided_by}` : ''}</div>}</td>
              <td>{DATASET[u.dataset] ?? u.dataset}{u.item_count > 1 ? ` (${u.item_count} entries)` : ''}</td>
              <td>{fmtDateTime(u.published_at)}</td>
              <td><Pill map={STATE} v={u.state} />{u.story_id && <div><a href={`#/aipolicy-news/candidates`}>In the stories</a></div>}</td>
              <td>{u.state === 'new' && <div class="row"><Button size="sm" variant="primary" disabled={busy} onClick={() => act(`/news/dataset-updates/${u.id}/offer`, undefined, 'Added to the stories (not written, not published)')}>Add to the stories</Button>
                <Button size="sm" variant="ghost" onClick={() => { setDismiss(u); setReason(''); }}>Set aside</Button></div>}</td>
            </tr>)}</tbody></table></div>}
      </section>
      <Dialog open={!!dismiss} title="Set this update aside" onClose={() => setDismiss(null)}
        footer={<><Button variant="ghost" onClick={() => setDismiss(null)}>Cancel</Button><Button variant="primary" disabled={reason.trim().length < 3} loading={busy} onClick={async () => { await act(`/news/dataset-updates/${dismiss.id}/dismiss`, { reason }, 'Set aside'); setDismiss(null); }}>Set aside</Button></>}>
        <Field label="Why (kept with the decision)"><textarea class="input" rows={3} value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
      </Dialog>
    </div>
  );
}
