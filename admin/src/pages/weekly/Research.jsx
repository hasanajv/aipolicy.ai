// AIPolicy Weekly → Research outputs: publications, papers, datasets, events and partnerships that the newsletter may
// draw on. Each has a classification set by staff; the default is Internal, and only admins can mark one public.
// The same records feed the public Research library on the website: an admin publishes a Public, published or completed
// output there, and can take it off again.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, fmtDate, toast } from '../../ui.jsx';
import { Pill, Ext } from '../news/common.jsx';
import { CLASS, msg } from './common.jsx';

const KIND = { publication: 'Publication', working_paper: 'Working paper', preprint: 'Preprint', report: 'Report', dataset: 'Dataset', project_update: 'Project update', finding: 'Research finding', event: 'Event', partnership: 'Partnership', resource: 'Resource', methodology: 'Methodology', debate: 'Academic debate' };
const PEER = { peer_reviewed: 'Peer-reviewed', submitted: 'Submitted for peer review', preprint: 'Preprint', working_paper: 'Working paper', not_peer_reviewed: 'Not peer-reviewed', not_applicable: 'Not applicable' };
const STATUS = { planned: 'Planned', in_progress: 'In progress', published: 'Published', completed: 'Completed', cancelled: 'Cancelled' };
const CLASSES = ['public', 'public_with_approval', 'internal', 'confidential', 'restricted'];
const HELP = {
  public: 'May be used in the newsletter automatically, subject to the other checks.', public_with_approval: 'May be used only after an admin approves it for a specific edition.',
  internal: 'Never sent to the writing model and never published.', confidential: 'Never sent to the writing model and never published.', restricted: 'Never sent to the writing model and never published.',
};

export default function ResearchOutputs({ me }) {
  const { data, loading, reload } = useLoad('/newsletter/research-outputs');
  const [edit, setEdit] = useState(null);
  return (
    <div class="stack">
      <PageHeader title="Research outputs" sub="What the Research module has produced or is working on. The newsletter can only use an item classified Public, or Public with approval once an admin approves it. Everything starts as Internal."
        actions={<Button variant="primary" onClick={() => setEdit({ kind: 'publication', title: '', classification: 'internal', peer_review: 'not_applicable', status: 'planned' })}><Icon name="plus" size={15} />Add</Button>} />
      <section class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="flask" title="No research outputs recorded" text="Add publications, working papers, datasets or events here so the newsletter can draw on the ones cleared for publication." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Research outputs"><table class="t">
            <thead><tr><th>Title</th><th>Kind</th><th>Peer review</th><th>Status</th><th>Classification</th><th>Library</th><th>Scan</th><th><span class="sr">Edit</span></th></tr></thead>
            <tbody>{data.items.map((r) => <tr>
              <td><strong>{r.title}</strong><div class="muted" style="font-size:12.5px">{[r.authors, r.institution, r.published_on && fmtDate(r.published_on)].filter(Boolean).join(' · ')}</div>{r.url && <Ext href={r.url}>link</Ext>}</td>
              <td>{KIND[r.kind]}</td><td>{PEER[r.peer_review]}</td><td>{STATUS[r.status]}</td>
              <td><Pill map={CLASS} v={r.classification} />{r.classified_by && <div class="muted" style="font-size:12px">by {r.classified_by}</div>}</td>
              <td>{r.live ? <><span class="pill pill--ok">On the website</span>{r.slug && <div class="muted" style="font-size:12px">/research/output/?slug={r.slug}</div>}</> : <span class="pill">{r.published_at ? 'Hidden' : 'Not published'}</span>}</td>
              <td>{r.scan?.length ? <span class="pill pill--bad">Found: {r.scan.join(', ')}</span> : <span class="pill pill--ok">Nothing found</span>}</td>
              <td><Button size="sm" variant="ghost" onClick={() => setEdit(r)}>Edit</Button></td></tr>)}</tbody></table></div>}
        <p class="card__pad muted" style="margin:0; font-size:12.5px">“Library” is the public Research library on the website. Only an output classified Public with the status Published or Completed can be shown there, and only after an admin publishes it. “Hidden” means it was published but its classification or status no longer allows it. “Scan” looks for personal or internal details (e-mail addresses, phone numbers, ID numbers, internal links, confidentiality markers). An item with a finding is blocked from the newsletter until the text is fixed, whatever its classification.</p>
      </section>
      <EditOutput item={edit} me={me} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />
    </div>
  );
}

function EditOutput({ item, me, onClose, onSaved }) {
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  if (item && (!f || f._for !== item)) setF({ ...item, _for: item });
  if (!item || !f) return null;
  const admin = me.role === 'admin';
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[,\n]/)).map((x) => x.trim()).filter(Boolean);
  const shown = (v) => (Array.isArray(v) ? v.join(', ') : v ?? '');
  const save = async () => {
    setBusy(true);
    const body = { kind: f.kind, title: f.title.trim(), authors: f.authors || null, institution: f.institution || null, published_on: f.published_on || null, topic: f.topic || null, summary: f.summary || null,
      key_findings: f.key_findings || null, url: f.url || null, peer_review: f.peer_review, status: f.status,
      abstract: f.abstract || null, doi: (f.doi || '').trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') || null, publisher: f.publisher || null, countries: list(f.countries).map((x) => x.toUpperCase()), topics: list(f.topics),
      related_record_ids: list(f.related_record_ids), ai_summary: !!f.ai_summary, updated_note: f.updated_note || null };
    if (f.classification !== item.classification || !item.id) body.classification = f.classification;
    const r = item.id ? await api('PUT', `/newsletter/research-outputs/${item.id}`, body) : await api('POST', '/newsletter/research-outputs', body);
    setBusy(false);
    if (!r.ok) return toast(msg(r), 'bad');
    toast('Saved'); setF(null); onSaved();
  };
  // Publishing uses what is saved, not what is typed in this dialog.
  const library = async (act) => {
    setBusy(true);
    const r = await api('POST', `/newsletter/research-outputs/${item.id}/${act}`);
    setBusy(false);
    if (!r.ok) return toast(msg(r), 'bad');
    toast(act === 'publish' ? 'Published to the Research library' : 'Removed from the Research library'); setF(null); onSaved();
  };
  return (
    <Dialog wide open onClose={() => { setF(null); onClose(); }} title={item.id ? 'Edit research output' : 'Add a research output'}
      footer={<><Button variant="ghost" onClick={() => { setF(null); onClose(); }}>Cancel</Button><Button variant="primary" loading={busy} disabled={f.title.trim().length < 3} onClick={save}>Save</Button></>}>
      <div class="grid grid--2">
        <Field label="Kind"><select class="select" value={f.kind} onChange={set('kind')}>{Object.entries(KIND).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Status"><select class="select" value={f.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
      </div>
      <Field label="Title"><input class="input" value={f.title} onInput={set('title')} /></Field>
      <div class="grid grid--2">
        <Field label="Authors (as publicly credited)"><input class="input" value={f.authors ?? ''} onInput={set('authors')} /></Field>
        <Field label="Institution"><input class="input" value={f.institution ?? ''} onInput={set('institution')} /></Field>
        <Field label="Publication date"><input class="input" type="date" value={f.published_on ?? ''} onInput={set('published_on')} /></Field>
        <Field label="Topic"><input class="input" value={f.topic ?? ''} onInput={set('topic')} /></Field>
        <Field label="Peer review"><select class="select" value={f.peer_review} onChange={set('peer_review')}>{Object.entries(PEER).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Public link"><input class="input" type="url" value={f.url ?? ''} onInput={set('url')} placeholder="https://" /></Field>
      </div>
      <div class="grid grid--2">
        <Field label="Publisher, journal or series"><input class="input" value={f.publisher ?? ''} onInput={set('publisher')} /></Field>
        <Field label="DOI" hint="For example 10.1234/abcd.5678. Leave empty if there is none."><input class="input" value={f.doi ?? ''} onInput={set('doi')} placeholder="10." /></Field>
        <Field label="Topics" hint="Separated by commas."><input class="input" value={shown(f.topics)} onInput={set('topics')} /></Field>
        <Field label="Countries" hint="Two-letter codes separated by commas, for example DE, FR."><input class="input" value={shown(f.countries)} onInput={set('countries')} /></Field>
      </div>
      <Field label="Abstract" hint="The authors’ own abstract, unchanged."><textarea class="input" rows={4} value={f.abstract ?? ''} onInput={set('abstract')} /></Field>
      <Field label="Summary"><textarea class="input" rows={3} value={f.summary ?? ''} onInput={set('summary')} /></Field>
      <label class="row" style="gap:8px; align-items:flex-start; margin:-4px 0 12px"><input type="checkbox" checked={!!f.ai_summary} onChange={(e) => setF({ ...f, ai_summary: e.currentTarget.checked })} />
        <span>The summary was drafted with AI <span class="muted">— the website then shows it in a separate box, labelled as AI-assisted and reviewed by an editor.</span></span></label>
      <Field label="Key findings" hint="One finding per line."><textarea class="input" rows={3} value={f.key_findings ?? ''} onInput={set('key_findings')} /></Field>
      <Field label="Related Intelligence Hub records" hint="Record ids separated by commas (the id is at the end of a record’s address). Only published records are shown on the website."><input class="input" value={shown(f.related_record_ids)} onInput={set('related_record_ids')} /></Field>
      <Field label="Correction or update note" hint="Shown publicly on the output’s page. Say what changed and when."><textarea class="input" rows={2} value={f.updated_note ?? ''} onInput={set('updated_note')} /></Field>
      <fieldset class="wk-fieldset"><legend>Classification</legend>
        {CLASSES.map((k) => { const lockedPublic = !admin && ['public', 'public_with_approval'].includes(k) && item.classification !== k;
          return <label class="row" style="gap:8px; align-items:flex-start"><input type="radio" name="cls" checked={f.classification === k} disabled={lockedPublic} onChange={() => setF({ ...f, classification: k })} />
            <span><strong>{CLASS[k][1]}</strong> — <span class="muted">{HELP[k]}{lockedPublic ? ' (admins only)' : ''}</span></span></label>; })}
      </fieldset>
      {item.id && <fieldset class="wk-fieldset"><legend>Research library (website)</legend>
        <p class="muted" style="margin:0 0 8px; font-size:13px">{item.live ? `On the website since ${fmtDate(item.published_at)}.` : item.published_at ? 'Published earlier, but hidden: the classification must be Public and the status Published or Completed.' : 'Not on the website.'}
          {' '}Only an output classified Public with the status Published or Completed can be shown. Save your changes before publishing.</p>
        {admin ? <div class="row" style="gap:8px">
          {!item.live && <Button size="sm" loading={busy} onClick={() => library('publish')}>{item.published_at ? 'Publish again' : 'Publish to the library'}</Button>}
          {item.published_at && <Button size="sm" variant="ghost" loading={busy} onClick={() => library('unpublish')}>Remove from the library</Button>}
        </div> : <p class="muted" style="margin:0; font-size:13px">Only admins publish to the library.</p>}
      </fieldset>}
    </Dialog>
  );
}
