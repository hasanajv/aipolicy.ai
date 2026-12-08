// AIPolicy News → aipolicy updates (Monday prompt of 7 Dec 2026, Phase 4 item 6): short articles written from fixed
// templates when a database changes (a launch, an Index edition, the monthly round-up, a promise's status, a bill's stage,
// a correction). No AI writes them: every figure comes from the records and is checked. Held kinds (a "not kept" promise,
// a named private individual, a record held back) are decided by the independent judges (owner decision 17: nothing waits for
// the owner; POST /:id/panel-decision records their decision). Accept, Edit, Unpublish; nothing is deleted (api/src/admin/news-update-articles.ts).
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, fmtDateTime, toast, errText } from '../../ui.jsx';
import { Pill } from './common.jsx';

const STATE = { published: ['new', 'Published, not yet accepted'], scheduled: ['info', 'Scheduled'], held: ['info', 'Held: for the independent judges'], accepted: ['ok', 'Accepted'], unpublished: ['off', 'Unpublished'] };

export default function UpdateArticles() {
  const [state, setState] = useState('');
  const { data, loading, reload } = useLoad(`/news/update-articles${state ? `?state=${state}` : ''}`);
  const [edit, setEdit] = useState(null);
  const [off, setOff] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (path, body, done) => {
    setBusy(true);
    const r = await api('POST', path, body);
    setBusy(false);
    if (!r.ok) { toast(r.data?.message ?? (r.data?.problems ? r.data.problems.join('; ') : errText(r)), 'bad'); return false; }
    toast(done); reload(); return true;
  };
  return (
    <div class="stack">
      <PageHeader title="aipolicy updates" sub="Short articles written from fixed templates when a database changes: a launch, an Index edition, the monthly round-up, a promise’s status, a bill’s stage, a correction. No AI writes them; every figure is checked against the records. A “not kept” promise or an article that would name a private individual is held and not published automatically; it is not a task for you (owner decision 17). Nothing is deleted: an article is unpublished with a reason." />
      {data && <p class="muted" style="margin:0; font-size:13px">Limits: one round-up a month, one article per launch, at most {data.limits.others_per_week} other updates in 7 days ({data.limits.others_this_week} so far). Public label: “{data.label}”.</p>}
      <nav class="sbar__tabs" aria-label="Show"><button type="button" aria-pressed={!state} onClick={() => setState('')}>All</button>
        {Object.entries(STATE).map(([k, [, l]]) => <button type="button" aria-pressed={state === k} onClick={() => setState(k)}>{l}{data?.counts?.[k] ? ` (${data.counts[k]})` : ''}</button>)}</nav>
      <section class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="news" title="No update articles yet" text="They are written by the monthly update once the owner approves a database, and from the other events listed above." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="aipolicy updates"><table class="t">
            <thead><tr><th scope="col">Article</th><th scope="col">Kind</th><th scope="col">Written</th><th scope="col">State</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
            <tbody>{data.items.map((a) => <tr>
              <td><strong>{a.headline}</strong>{a.dek && <div class="muted" style="font-size:12.5px">{a.dek}</div>}
                {a.held_reason && <div class="muted" style="font-size:12.5px">Held: {a.held_reason}</div>}
                {a.decision_note && <div class="muted" style="font-size:12.5px">{a.decision_note}{a.decided_by ? ` — ${a.decided_by}` : ''}</div>}</td>
              <td style="font-size:13px">{a.kind_label}</td>
              <td style="font-size:13px">{fmtDateTime(a.created_at)}</td>
              <td><Pill map={STATE} v={a.state} /></td>
              <td>{a.state !== 'unpublished' && <div class="row" style="gap:4px">
                {data.can_accept && a.state !== 'accepted' && <Button size="sm" variant="primary" disabled={busy} onClick={() => confirm(a.state === 'held' ? 'Accept and publish this article?' : 'Accept this article as reviewed by you?') && act(`/news/update-articles/${a.id}/accept`, {}, a.state === 'held' ? 'Accepted and published' : 'Accepted')}>Accept</Button>}
                <Button size="sm" disabled={busy} onClick={() => setEdit({ id: a.id, headline: a.headline, dek: a.dek ?? '', body: a.body })}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => { setOff(a); setReason(''); }}>Unpublish</Button></div>}</td>
            </tr>)}</tbody></table></div>}
      </section>
      <Dialog open={!!edit} title="Edit the update article" onClose={() => setEdit(null)}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={async () => { if (await act(`/news/update-articles/${edit.id}/edit`, { headline: edit.headline, dek: edit.dek, body: edit.body }, 'Saved: every figure checked against the records')) setEdit(null); }}>Save</Button></>}>
        {edit && <div class="stack" style="gap:8px"><p class="muted" style="margin:0; font-size:13px">Every number must stay among the record’s facts; 120 to 250 words; links only to aipolicy pages. Claims like “first” or “biggest” are refused.</p>
          <Field label="Headline"><input class="input" value={edit.headline} onInput={(e) => setEdit({ ...edit, headline: e.currentTarget.value })} /></Field>
          <Field label="Standfirst"><input class="input" value={edit.dek} onInput={(e) => setEdit({ ...edit, dek: e.currentTarget.value })} /></Field>
          <Field label="Text (paragraphs separated by a blank line)"><textarea class="input" rows={10} value={edit.body} onInput={(e) => setEdit({ ...edit, body: e.currentTarget.value })} /></Field></div>}
      </Dialog>
      <Dialog open={!!off} title="Unpublish this article" onClose={() => setOff(null)}
        footer={<><Button variant="ghost" onClick={() => setOff(null)}>Cancel</Button><Button variant="primary" disabled={reason.trim().length < 3} loading={busy} onClick={async () => { if (await act(`/news/update-articles/${off.id}/unpublish`, { reason }, 'Unpublished and kept')) setOff(null); }}>Unpublish</Button></>}>
        <Field label="Why (kept with the article)"><textarea class="input" rows={3} value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
      </Dialog>
    </div>
  );
}
