// One intelligence observatory (aipolicy 2.0 Pillar 2; docs/OBSERVATORIES.md §10): #/intel-observatory/<key>. The
// Records tab of its workspace (#/db/<observatory id>, databases.js kind "lens"). An observatory is a VIEW over the
// databases: this page lists every record it draws (all publication states; the public sees only published ones), what
// each draw takes and why (the written rule), its own new records waiting in AI Models / Research Publications, and its
// sources. In the AI Risk Intelligence Observatory a person decides the kind of evidence of a record (documented event,
// potential risk, speculative scenario) with a reason; never AI. Nothing here publishes a record.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Pager, Pill, toast, errText, hashQuery } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const EV_TONE = { documented_event: 'ok', potential_risk: 'work', speculative_scenario: 'off' };
const STATE_TONE = { published: 'ok', listed: 'ok', candidate: 'work', in_review: 'info' };

export default function IntelObservatory({ slug }) {
  const q0 = hashQuery();
  const [f, setF] = useState({ topic: q0.get('topic') ?? '', dataset: q0.get('dataset') ?? '', evidence: '', page: 1 });
  const { data: def, loading } = useLoad(`/intel-observatories/${slug}`);
  const qs = new URLSearchParams(Object.entries({ ...f, pageSize: 50 }).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data: list, loading: ll, reload } = useLoad(`/intel-observatories/${slug}/records?${qs}`);
  const [dlg, setDlg] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading && !def) return <div class="card"><Loading rows={6} /></div>;
  if (!def?.observatory) return <div class="card"><Empty title="No such observatory" /></div>;
  const o = def.observatory;
  const risk = slug === 'ai-risk';
  const decide = async () => {
    setBusy(true);
    const r = await api('POST', `/intel-observatories/${slug}/risk`, { record_key: dlg.key, evidence: dlg.evidence, categories: dlg.categories, reason: dlg.reason, source_url: dlg.source_url || null });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Decision recorded'); setDlg(null); reload();
  };
  return (
    <div class="stack">
      <PageHeader title={`Records: ${o.name}`} back={{ href: `#/db/${o.id}`, label: 'Overview' }}
        sub="A view over the databases: every record it draws, by written rules. Published records are public; the rest wait in their own databases. Wording of the observatory is DRAFT." />
      <section class="card"><div class="card__head"><h2>What it draws</h2></div>
        <div class="card__pad"><div class="table-wrap"><table class="table"><thead><tr><th>Draw</th><th>Database</th><th>Rule</th><th>Public</th><th>All</th></tr></thead>
          <tbody>{def.draws.map((d) => <tr><td>{d.label}</td><td>{d.dataset}</td><td class="muted" style="font-size:13px">{o.draws.find((x) => x.id === d.draw)?.rule}</td><td>{num(d.public)}</td><td>{num(d.all)}</td></tr>)}</tbody></table></div>
          {def.own.length > 0 && <p class="muted" style="font-size:13px">Its own new records: {def.own.map((x) => `${num(x.n)} ${x.state.replace('_', ' ')} in ${x.dataset}`).join(' · ')} — decided in <a href="#/db/ai-models/approvals">AI Models</a> and <a href="#/db/research-publications/approvals">Research Publications</a>.</p>}
          <p class="muted" style="font-size:13px; margin:0">Monthly summary: AI task <code>{def.ai_task?.task ?? o.aiTask}</code> — {def.ai_task?.enabled ? 'switched on' : 'switched off'} (mode {def.ai_task?.mode ?? 'B'}). Not produced while AI is off.</p>
        </div></section>
      <div class="toolbar">
        <select class="input" aria-label="Topic" value={f.topic} onChange={(e) => setF({ ...f, topic: e.currentTarget.value, page: 1 })}><option value="">All topics</option>{o.topics.map((t) => <option value={t.code}>{t.label}</option>)}</select>
        <select class="input" aria-label="Database" value={f.dataset} onChange={(e) => setF({ ...f, dataset: e.currentTarget.value, page: 1 })}><option value="">All databases</option>{[...new Set(o.draws.map((d) => d.dataset))].map((d) => <option value={d}>{d}</option>)}</select>
        {risk && <select class="input" aria-label="Kind of evidence" value={f.evidence} onChange={(e) => setF({ ...f, evidence: e.currentTarget.value, page: 1 })}><option value="">Every kind of evidence</option>{Object.entries(def.evidence_kinds ?? {}).map(([k, v]) => <option value={k}>{v.label}</option>)}<option value="not_classified">Not classified</option></select>}
      </div>
      {ll && !list ? <div class="card"><Loading /></div> : !list?.items?.length ? <div class="card"><Empty icon="search" title="No records" text="Nothing matches, or collection has not run yet: new records arrive with the first monthly update." /></div> :
        <section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Record</th><th>Database</th><th>Date</th><th>Topics</th>{risk && <th>Evidence</th>}<th>State</th></tr></thead><tbody>
          {list.items.map((r) => <tr>
            <td>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}<div class="muted" style="font-size:12px">{r.id}{r.country ? ` · ${r.country}` : ''}</div></td>
            <td>{r.source_name}</td><td>{r.date ?? '—'}</td><td style="font-size:12.5px">{r.topic_labels.join(', ') || '—'}</td>
            {risk && <td><Pill tone={EV_TONE[r.risk_evidence] ?? 'off'}>{r.risk_evidence_label}</Pill><div class="muted" style="font-size:11.5px">{r.risk_evidence_basis}</div>
              {def.can.decide_risk && <Button size="sm" variant="ghost" onClick={() => setDlg({ key: r.key, title: r.title, evidence: r.risk_evidence ?? 'potential_risk', categories: r.risk_categories ?? [], reason: '', source_url: '' })}>Decide</Button>}</td>}
            <td><Pill tone={r.is_public ? 'ok' : STATE_TONE[r.state] ?? 'off'}>{r.is_public ? 'public' : (r.state ?? 'not public').replace('_', ' ')}</Pill></td></tr>)}
        </tbody></table></div><div class="card__pad"><Pager page={list.page} total={list.total} pageSize={list.pageSize} onPage={(p) => setF({ ...f, page: p })} /></div></section>}
      <section class="card"><div class="card__head"><h2>Sources</h2><a class="btn btn--ghost btn--sm" href={`#/db/${o.id}/sources`}>Source health</a></div>
        <div class="card__pad"><ul class="activity">{def.sources.map((s) => <li><span><strong>{s.name}</strong> <span class="muted">· {s.note}</span></span><span class="muted">{s.access.replace(/_/g, ' ')}{s.enabled ? '' : ' · off'}</span></li>)}</ul></div></section>
      <Dialog open={!!dlg} title="Kind of risk evidence" onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={decide}>Record the decision</Button></>}>
        {dlg && <div class="stack">
          <p style="margin:0"><strong>{dlg.title}</strong></p>
          <Field label="Kind of evidence"><select class="input" value={dlg.evidence} onChange={(e) => setDlg({ ...dlg, evidence: e.currentTarget.value })}>{Object.entries(def.evidence_kinds ?? {}).map(([k, v]) => <option value={k}>{v.label}</option>)}</select></Field>
          <p class="muted" style="margin:0; font-size:13px">{def.evidence_kinds?.[dlg.evidence]?.definition}</p>
          <Field label="Risk categories"><div class="row" style="flex-wrap:wrap; gap:6px">{o.topics.map((t) => <label class="check"><input type="checkbox" checked={dlg.categories.includes(t.code)} onChange={(e) => setDlg({ ...dlg, categories: e.currentTarget.checked ? [...dlg.categories, t.code] : dlg.categories.filter((c) => c !== t.code) })} /> {t.label}</label>)}</div></Field>
          <Field label="Reason (kept with the decision; at least 10 characters)"><textarea class="input" rows={3} value={dlg.reason} onInput={(e) => setDlg({ ...dlg, reason: e.currentTarget.value })} /></Field>
          <Field label="Source the decision rests on (optional)"><input class="input" value={dlg.source_url} onInput={(e) => setDlg({ ...dlg, source_url: e.currentTarget.value })} /></Field>
        </div>}
      </Dialog>
    </div>
  );
}
