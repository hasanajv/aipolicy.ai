import { useState } from 'preact/hooks';
import { NewEngagementDialog } from './Engagements.jsx';
import { api, useLoad, PageHeader, Loading, Empty, Button, Tabs, Icon, fmtDateTime, ago, toast, errText } from '../ui.jsx';

function Enquiry({ e, onChange, canEngage, onEngage }) {
  const [note, setNote] = useState(e.note || '');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (patch, msg) => {
    setBusy(true);
    const r = await api('POST', `/enquiries/${e.id}`, patch);
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(msg); setEditing(false); onChange();
  };
  const subject = encodeURIComponent('Re: your message to aipolicy');
  return (
    <article class="card">
      <div class="card__head" style="align-items:flex-start">
        <div>
          <h2>{e.name}{e.organisation && <span class="muted" style="font-weight:500"> · {e.organisation}</span>}</h2>
          <div class="muted" style="font-size:13px">{e.email}{e.country ? ` · ${e.country}` : ''} · {fmtDateTime(e.created_at)}</div>
        </div>
        {e.interest && <span class="tag">{e.interest}</span>}
      </div>
      <div class="card__pad stack" style="gap:12px">
        <p style="margin:0; white-space:pre-wrap">{e.message}</p>
        {editing ? (
          <div class="stack" style="gap:8px">
            <textarea class="textarea" style="min-height:64px" aria-label="Internal note" value={note} onInput={(x) => setNote(x.currentTarget.value)} placeholder="e.g. Replied on Tuesday, call booked for the 20th" />
            <div class="row"><Button size="sm" variant="primary" loading={busy} onClick={() => save({ note }, 'Note saved')}>Save note</Button><Button size="sm" variant="ghost" onClick={() => { setNote(e.note || ''); setEditing(false); }}>Cancel</Button></div>
          </div>
        ) : e.note && <div class="notice notice--info"><Icon name="note" size={16} /><span>{e.note}</span></div>}
        {e.handled_at && <div class="muted" style="font-size:12.5px"><Icon name="check" size={13} /> Done by {e.handled_by} · {ago(e.handled_at)}</div>}
        <div class="row">
          <a class="btn btn--primary btn--sm" href={`mailto:${e.email}?subject=${subject}`}><Icon name="mail" size={15} />Reply by e-mail</a>
          {!e.handled_at ? <Button size="sm" loading={busy} onClick={() => save({ done: true }, 'Marked as done')}><Icon name="check" size={15} />Mark as done</Button>
            : <Button size="sm" loading={busy} onClick={() => save({ done: false }, 'Moved back to open')}>Reopen</Button>}
          {canEngage && /advisory/i.test(e.interest || '') && <Button size="sm" onClick={() => onEngage(e)}><Icon name="briefcase" size={15} />Open an engagement</Button>}
          {!editing && <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>{e.note ? 'Edit note' : 'Add note'}</Button>}
        </div>
      </div>
    </article>
  );
}

export default function Enquiries({ me }) {
  const [state, setState] = useState('open');
  const [engageFrom, setEngageFrom] = useState(null);
  const canEngage = me.areas.includes('advisory');
  const { data, loading, reload } = useLoad(`/enquiries?state=${state}`);
  return (
    <div>
      <PageHeader title="Enquiries" sub="Messages sent through the website’s contact form. Reply from your own mailbox, then mark them as done so the team knows." />
      <Tabs value={state} onChange={setState} tabs={[{ id: 'open', label: 'Open' }, { id: 'done', label: 'Done' }, { id: 'all', label: 'All' }]} />
      {loading && !data ? <div class="card"><Loading /></div> : !data?.items.length ? (
        <div class="card"><Empty icon="mail" title={state === 'open' ? 'All caught up' : 'Nothing here'} text={state === 'open' ? 'There are no open enquiries.' : undefined} /></div>
      ) : <div class="grid grid--2">{data.items.map((e) => <Enquiry key={e.id + (e.handled_at || '') + (e.note || '')} e={e} onChange={reload} canEngage={canEngage} onEngage={setEngageFrom} />)}</div>}
      <p class="muted" style="font-size:12.5px; margin-top:14px">{me.role === 'advisor' ? 'You see enquiries about Advisory services. ' : me.role !== 'admin' ? 'Enquiries about Advisory services go to the Advisory team. ' : ''}Enquiries are deleted automatically after 36 months.</p>
      <NewEngagementDialog open={!!engageFrom} from={engageFrom} onClose={() => setEngageFrom(null)} />
    </div>
  );
}
