// AIPolicy News → Prompts: the editable editorial instructions for each AI step, with versions.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Field, toast, fmtDateTime } from '../../ui.jsx';
import { msg } from './common.jsx';

const ABOUT = {
  'news-writer': ['Article writer', 'Writes each 200–300-word article from the selected story’s sources.'],
  'news-assessor': ['Assessment desk', 'Scores candidate stories on the seven dimensions and gives a separate factual confidence (economical model, in batches).'],
  'news-verifier': ['Second review', 'Checks a draft against its evidence; runs only for risky or uncertain articles unless set otherwise.'],
  'news-daily': ['Daily Briefing', 'Summarises the day’s published articles; uses published material only.'],
};

export default function Prompts() {
  const { data: list } = useLoad('/news/prompts');
  const [name, setName] = useState('news-writer');
  const { data, loading, reload } = useLoad(`/news/prompts/${name}`);
  const [text, setText] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await api('POST', `/news/prompts/${name}`, { text: text.trim(), note: note.trim() || undefined });
    setBusy(false);
    if (!r.ok) return toast(msg(r), 'bad');
    toast(`Saved and active as version ${r.data.version}`); setText(null); setNote(''); reload();
  };
  const activate = async (v) => { const r = await api('POST', `/news/prompts/${name}`, { activate: v }); if (!r.ok) return toast(msg(r), 'bad'); toast(v == null ? 'Back to the file version' : `Version ${v} is active`); reload(); };
  const cur = data?.current;
  return (
    <div class="stack">
      <PageHeader title="Prompts" sub="The editorial instructions each AI step follows. Saving creates a new version, used from the next call; every article records the version it was written with." />
      <div class="notice notice--info"><Icon name="info" size={18} /><span>The technical output rules (structured format, quoting evidence, treating crawled text as untrusted data) are fixed in code and added after this text, so an edit here cannot break the format or the checks.</span></div>
      <div class="chips" role="group" aria-label="Prompt">{(list?.items ?? Object.keys(ABOUT).map((n) => ({ name: n }))).map((p) => <button type="button" class="chip" aria-pressed={name === p.name} onClick={() => { setName(p.name); setText(null); }}>{ABOUT[p.name]?.[0] ?? p.name}{p.version ? ` · ${p.version}` : ''}</button>)}</div>
      {loading && !data ? <div class="card"><Loading rows={6} /></div> : !data ? <div class="card"><Empty title="Could not load the prompt" /></div> :
        <div class="ih-side">
          <section class="card card__pad stack" style="gap:10px">
            <h2 class="nr-h">{ABOUT[name]?.[0]} <span class="tag">{cur.source === 'admin' ? `version ${cur.number} (saved in the panel)` : `file version ${cur.version}`}</span></h2>
            <p class="muted" style="margin:0; font-size:13px">{ABOUT[name]?.[1]}</p>
            <Field label="Instructions"><textarea class="textarea" style="min-height:420px; font-size:13.5px" value={text ?? cur.text} onInput={(e) => setText(e.currentTarget.value)} /></Field>
            {text != null && text !== cur.text && <>
              <Field label="What changed (kept with the version)"><input class="input" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={300} /></Field>
              <div class="row"><Button variant="primary" loading={busy} disabled={text.trim().length < 200} onClick={save}>Save as a new version</Button><Button variant="ghost" onClick={() => setText(null)}>Discard</Button>
                {text.trim().length < 200 && <span class="muted" style="font-size:12.5px">At least 200 characters.</span>}</div></>}
          </section>
          <section class="card"><div class="card__head"><h2>Versions</h2></div>
            <ul class="activity">
              <li><span style="flex:1"><strong>File</strong> · api/prompts/{name}.md ({data.file.version})</span>{data.active == null ? <span class="pill pill--ok">Active</span> : <Button size="sm" onClick={() => activate(null)}>Use</Button>}</li>
              {data.versions.map((v) => <li style="flex-wrap:wrap"><span style="flex:1"><strong>v{v.version}</strong> · {v.created_by}{v.note ? ` · ${v.note}` : ''}</span><time>{fmtDateTime(v.created_at)}</time>
                {v.active ? <span class="pill pill--ok">Active</span> : <Button size="sm" onClick={() => activate(v.version)}>Use</Button>}
                <Button size="sm" variant="ghost" onClick={() => setText(v.text)}>Load into editor</Button></li>)}
            </ul>
          </section>
        </div>}
    </div>
  );
}
