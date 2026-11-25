// aipolicy Monthly → edit an edition (the monthly blocks per database and "In the news this month" included). Every part of the content is editable; saving makes a new version (the server
// re-runs all checks and removes any approval). Sections can be reordered or rewritten by AI with an instruction.
import { useState } from 'preact/hooks';
import { api, Button, Dialog, Field, Icon, toast } from '../../ui.jsx';
import { SECTION, msg } from './common.jsx';

const clone = (x) => JSON.parse(JSON.stringify(x));
const cites = (v) => v.split(/[\s,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
const KIND = { regulatory: 'Regulatory development', country: 'Country intelligence', research: 'Research highlight', news: 'News feature', data: 'Data insight', registry: 'Bias Registry', resource: 'Related resource' };

function T({ label, value, onInput, rows = 2, hint, locked }) {
  return <Field label={label} hint={hint}>{rows > 1 ? <textarea class="input" rows={rows} value={value ?? ''} disabled={locked} onInput={(e) => onInput(e.currentTarget.value)} /> : <input class="input" value={value ?? ''} disabled={locked} onInput={(e) => onInput(e.currentTarget.value)} />}</Field>;
}
function Cites({ value, onInput, known, locked }) {
  const bad = value.filter((x) => !known.has(x));
  return <Field label="Sources (ids)" hint={bad.length ? `Not in this edition’s eligible material: ${bad.join(', ')}` : 'e.g. H1, N2 — from the selection report'} error={bad.length ? 'Unknown source id' : null}>
    <input class="input" value={value.join(', ')} disabled={locked} onChange={(e) => onInput(cites(e.currentTarget.value))} /></Field>;
}

export function Editor({ d, id, reload, locked, request }) {
  const [c, setC] = useState(clone(d.content));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [regen, setRegen] = useState(null);
  const [instr, setInstr] = useState('');
  const dirty = JSON.stringify(c) !== JSON.stringify(d.content);
  const upd = (fn) => { const n = clone(c); fn(n); setC(n); };
  const known = new Set(d.candidates.filter((x) => x.eligible).map((x) => x.cite));
  const save = async () => {
    setBusy(true);
    const r = await api('PUT', `/newsletter/editions/${id}/content`, { content: c, note: note.trim() || undefined });
    setBusy(false);
    if (!r.ok) return toast(r.data?.issues?.join('; ') || msg(r), 'bad');
    toast(`Saved as version ${r.data.version}${r.data.approvalRemoved ? ' — the earlier approval no longer applies' : ''}`); setNote(''); reload();
  };
  const move = (i, dir) => upd((n) => { const j = i + dir; if (j < 0 || j >= n.sections.length) return; [n.sections[i], n.sections[j]] = [n.sections[j], n.sections[i]]; });
  return (
    <div class="stack">
      {d.edition.approved_version && !locked && <div class="notice notice--warn" role="note"><Icon name="alert" size={18} /><span>This edition is approved (version {d.edition.approved_version}). Saving a change creates a new version and <strong>removes the approval</strong>; an admin must approve again before it can be sent.</span></div>}
      {locked && <div class="notice notice--info"><Icon name="lock" size={18} /><span>This edition can no longer be edited ({d.edition.status}).</span></div>}
      <section class="card card__pad stack">
        <h2 class="nr-h">Page 1 — {d.edition.cadence === 'weekly' ? 'Earlier-format' : 'Monthly'} global AI briefing</h2>
        <T locked={locked} label="Main headline" rows={1} value={c.headline} onInput={(v) => upd((n) => { n.headline = v; })} />
        <T locked={locked} label="Executive introduction" rows={4} value={c.intro} onInput={(v) => upd((n) => { n.intro = v; })} />
        <T locked={locked} label={`Editor’s note: what made this ${d.edition.cadence === 'weekly' ? 'week' : 'month'} significant (optional)`} rows={3} value={c.editorial_note} onInput={(v) => upd((n) => { n.editorial_note = v; })} />
        <h3 class="nr-h" style="font-size:13.5px">Key developments (3–5)</h3>
        {c.key_developments.map((k, i) => <div class="wk-item"><T locked={locked} label={`Development ${i + 1}`} value={k.text} onInput={(v) => upd((n) => { n.key_developments[i].text = v; })} />
          <Cites known={known} locked={locked} value={k.cites} onInput={(v) => upd((n) => { n.key_developments[i].cites = v; })} />
          {!locked && <Button size="sm" variant="ghost" onClick={() => upd((n) => { n.key_developments.splice(i, 1); })}>Remove</Button>}</div>)}
        {!locked && c.key_developments.length < 5 && <Button size="sm" onClick={() => upd((n) => { n.key_developments.push({ text: '', cites: [] }); })}><Icon name="plus" size={14} />Add a key development</Button>}
        <h3 class="nr-h" style="font-size:13.5px">{d.edition.cadence === 'weekly' ? 'At a glance (earlier format)' : 'This month at a glance'}</h3>
        {c.at_a_glance.map((a, i) => <div class="wk-item grid grid--2"><T locked={locked} label="Label" rows={1} value={a.label} onInput={(v) => upd((n) => { n.at_a_glance[i].label = v; })} />
          <T locked={locked} label="Text" value={a.text} onInput={(v) => upd((n) => { n.at_a_glance[i].text = v; })} /><Cites known={known} locked={locked} value={a.cites} onInput={(v) => upd((n) => { n.at_a_glance[i].cites = v; })} />
          {!locked && <div><Button size="sm" variant="ghost" onClick={() => upd((n) => { n.at_a_glance.splice(i, 1); })}>Remove</Button></div>}</div>)}
        {!locked && c.at_a_glance.length < 8 && <Button size="sm" onClick={() => upd((n) => { n.at_a_glance.push({ label: '', text: '', cites: [] }); })}><Icon name="plus" size={14} />Add a line</Button>}
      </section>
      {c.sections.map((s, si) => <section class="card card__pad stack">
        <div class="row" style="justify-content:space-between; gap:8px; flex-wrap:wrap"><h2 class="nr-h" style="margin:0">Page {si + 2} — {SECTION[s.id]}</h2>
          {!locked && <div class="row" style="gap:6px"><Button size="sm" variant="ghost" disabled={si === 0} onClick={() => move(si, -1)} aria-label="Move section up"><Icon name="up" size={14} /></Button>
            <Button size="sm" variant="ghost" disabled={si === c.sections.length - 1} onClick={() => move(si, 1)} aria-label="Move section down" style="transform:rotate(180deg)"><Icon name="up" size={14} /></Button>
            <Button size="sm" onClick={() => { setRegen(s.id); setInstr(''); }}>Rewrite with AI…</Button>
            <Button size="sm" variant="ghost" onClick={() => upd((n) => { n.sections.splice(si, 1); })}>Remove section</Button></div>}</div>
        <T locked={locked} label="Section title" rows={1} value={s.title} onInput={(v) => upd((n) => { n.sections[si].title = v; })} />
        <T locked={locked} label="Section introduction (optional)" value={s.intro} onInput={(v) => upd((n) => { n.sections[si].intro = v || null; })} />
        {s.items.map((it, ii) => <div class="wk-item stack">
          <div class="grid grid--2"><T locked={locked} label="Heading" rows={1} value={it.heading} onInput={(v) => upd((n) => { n.sections[si].items[ii].heading = v; })} />
            <Field label="Kind"><select class="select" value={it.kind} disabled={locked} onChange={(e) => upd((n) => { n.sections[si].items[ii].kind = e.currentTarget.value; })}>{Object.entries(KIND).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
            <T locked={locked} label="Where" rows={1} value={it.where} onInput={(v) => upd((n) => { n.sections[si].items[ii].where = v || null; })} />
            <T locked={locked} label="Who is responsible" rows={1} value={it.who} onInput={(v) => upd((n) => { n.sections[si].items[ii].who = v || null; })} /></div>
          <T locked={locked} label="What happened" rows={3} value={it.what} onInput={(v) => upd((n) => { n.sections[si].items[ii].what = v; })} />
          <T locked={locked} label="Why it matters" rows={3} value={it.why} onInput={(v) => upd((n) => { n.sections[si].items[ii].why = v; })} />
          <T locked={locked} label="What happens next (optional)" value={it.next} onInput={(v) => upd((n) => { n.sections[si].items[ii].next = v || null; })} />
          <Cites known={known} locked={locked} value={it.cites} onInput={(v) => upd((n) => { n.sections[si].items[ii].cites = v; })} />
          {!locked && <Button size="sm" variant="ghost" onClick={() => upd((n) => { n.sections[si].items.splice(ii, 1); })}>Remove this development</Button>}
        </div>)}
        {!locked && s.items.length < 8 && <Button size="sm" onClick={() => upd((n) => { n.sections[si].items.push({ heading: '', what: '', where: null, who: null, why: '', next: null, kind: 'regulatory', cites: [] }); })}><Icon name="plus" size={14} />Add a development</Button>}
      </section>)}
      {(c.datasets ?? []).map((ds, di) => <section class="card card__pad stack">
        <div class="row" style="justify-content:space-between; gap:8px; flex-wrap:wrap"><h2 class="nr-h" style="margin:0">Database — {ds.title}</h2>
          {!locked && <Button size="sm" variant="ghost" onClick={() => upd((n) => { n.datasets.splice(di, 1); })}>Remove block</Button>}</div>
        <T locked={locked} label="Introduction (optional)" value={ds.intro} onInput={(v) => upd((n) => { n.datasets[di].intro = v || null; })} />
        {ds.items.map((it, ii) => <div class="wk-item stack">
          <p class="muted" style="margin:0; font-size:12.5px">{[it.label, it.date].filter(Boolean).join(' · ')}</p>
          <T locked={locked} label="Heading (the record’s published title)" rows={1} value={it.heading} onInput={(v) => upd((n) => { n.datasets[di].items[ii].heading = v; })} />
          <T locked={locked} label="Text (the record’s published summary; optional)" rows={2} value={it.text} onInput={(v) => upd((n) => { n.datasets[di].items[ii].text = v || null; })} />
          <Cites known={known} locked={locked} value={it.cites} onInput={(v) => upd((n) => { n.datasets[di].items[ii].cites = v; })} />
          {!locked && <Button size="sm" variant="ghost" onClick={() => upd((n) => { n.datasets[di].items.splice(ii, 1); })}>Remove this item</Button>}
        </div>)}
      </section>)}
      {(c.news ?? []).length > 0 && <section class="card card__pad stack">
        <h2 class="nr-h">In the news this month</h2>
        {c.news.map((nw, i) => <div class="wk-item stack">
          <T locked={locked} label={`Article ${i + 1}: headline`} rows={1} value={nw.headline} onInput={(v) => upd((n) => { n.news[i].headline = v; })} />
          <T locked={locked} label="Approved summary" rows={2} value={nw.summary} onInput={(v) => upd((n) => { n.news[i].summary = v || null; })} />
          <Cites known={known} locked={locked} value={nw.cites} onInput={(v) => upd((n) => { n.news[i].cites = v; })} />
          {!locked && <Button size="sm" variant="ghost" onClick={() => upd((n) => { n.news.splice(i, 1); })}>Remove</Button>}</div>)}
      </section>}
      <section class="card card__pad stack">
        <h2 class="nr-h">From the platform</h2>
        {c.platform.map((p, i) => <div class="wk-item"><T locked={locked} label={`Note ${i + 1}`} value={p.text} onInput={(v) => upd((n) => { n.platform[i].text = v; })} /><Cites known={known} locked={locked} value={p.cites} onInput={(v) => upd((n) => { n.platform[i].cites = v; })} />
          {!locked && <Button size="sm" variant="ghost" onClick={() => upd((n) => { n.platform.splice(i, 1); })}>Remove</Button>}</div>)}
        {!locked && c.platform.length < 6 && <Button size="sm" onClick={() => upd((n) => { n.platform.push({ text: '', cites: [] }); })}><Icon name="plus" size={14} />Add a note</Button>}
        <h2 class="nr-h" style="margin-top:12px">{d.edition.cadence === 'weekly' ? 'What to watch next (3–5)' : 'What to watch next month (up to 5)'}</h2>
        {c.watch_next.map((w, i) => <div class="wk-item grid grid--2"><Field label="Date (optional)"><input class="input" type="date" disabled={locked} value={w.date && w.date.length === 10 ? w.date : ''} onInput={(e) => upd((n) => { n.watch_next[i].date = e.currentTarget.value || null; })} /></Field>
          <T locked={locked} label="What to watch" value={w.text} onInput={(v) => upd((n) => { n.watch_next[i].text = v; })} /><Cites known={known} locked={locked} value={w.cites} onInput={(v) => upd((n) => { n.watch_next[i].cites = v; })} />
          {!locked && <div><Button size="sm" variant="ghost" onClick={() => upd((n) => { n.watch_next.splice(i, 1); })}>Remove</Button></div>}</div>)}
        {!locked && c.watch_next.length < 5 && <Button size="sm" onClick={() => upd((n) => { n.watch_next.push({ date: null, text: '', cites: [] }); })}><Icon name="plus" size={14} />Add an item</Button>}
        <p class="muted" style="margin:6px 0 0; font-size:12.5px">The footer (the drafting disclosure, corrections link, unsubscribe and preferences) is part of the template and is always included.</p>
      </section>
      {!locked && <div class="wk-savebar">
        <Field label="What you changed (kept with the version)"><input class="input" value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="e.g. Sharper headline; removed a repeated item" /></Field>
        <div class="row" style="gap:8px"><Button variant="ghost" disabled={!dirty} onClick={() => setC(clone(d.content))}>Discard changes</Button>
          <Button variant="primary" loading={busy} disabled={!dirty} onClick={save}>Save as a new version</Button></div>
        <span class="muted" style="font-size:12.5px">Saving is not approval. The checks run again on the saved version.</span>
      </div>}
      <Dialog open={!!regen} onClose={() => setRegen(null)} title={`Rewrite “${SECTION[regen] ?? ''}” with AI`}
        footer={<><Button variant="ghost" onClick={() => setRegen(null)}>Cancel</Button><Button variant="primary" disabled={instr.trim().length < 5} onClick={() => { request('section', { section: regen, instruction: instr.trim() }); setRegen(null); }}>Queue the rewrite</Button></>}>
        <Field label="Instruction" hint="Only this section is written again, from the same approved material; the rest stays as it is. The result is a new version."><textarea class="input" rows={3} value={instr} onInput={(e) => setInstr(e.currentTarget.value)} placeholder="e.g. Shorter, and explain why the consultation matters for small providers" /></Field>
        {dirty && <p class="muted" style="margin:0; font-size:12.5px">Your unsaved edits are not included: save them first if you want to keep them.</p>}
      </Dialog>
    </div>
  );
}
