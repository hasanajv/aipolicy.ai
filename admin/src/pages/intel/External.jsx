// Intelligence Hub → OECD index: the OECD.AI Policy Navigator (~2,650 national and international AI policy initiatives)
// and the EC-OECD STIP Compass, used as a discovery index. Shows, per country, how many initiatives the OECD lists against what the Hub has
// read and verified, and for one country each initiative with the official pages queued for reading.
import { useState } from 'preact/hooks';
import { api, useLoad, Loading, Empty, Button, Icon, toast, errText, fmtDate } from '../../ui.jsx';
import { Pill, STATE, num, pctOf } from './common.jsx';

export default function External() {
  const [country, setCountry] = useState('');
  const [source, setSource] = useState('oecd_ai');
  const [open, setOpen] = useState(null);
  const { data, loading, reload } = useLoad(`/intel/external?source=${source}${country ? `&country=${country}` : ''}`);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const r = await api('POST', '/intel/jobs', { type: 'import_external' });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.queued ? 'Import queued: the worker downloads the file and queues the official pages' : 'An import is already queued');
    reload();
  };
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  const s = data?.source;
  return (
    <div class="stack" style="gap:16px">
      <section class="card card__pad stack" style="gap:8px">
        <div class="row" style="justify-content:space-between; gap:12px">
          <h1 style="margin:0; font-size:20px">OECD index</h1>
          <Button variant="primary" loading={busy} onClick={run}><Icon name="refresh" size={15} />Import now</Button>
        </div>
        <div class="chips" role="group" aria-label="Source">
          {(data?.sources ?? []).map((x) => <button type="button" aria-pressed={x.id === source} class="chip" onClick={() => { setSource(x.id); setCountry(''); }}>{x.name} · {num(x.initiatives)}</button>)}
        </div>
        <p class="muted" style="margin:0">{s?.id === 'oecd_ai' ? 'The policy database on OECD.AI, read from the public data its own pages load' : 'The international STI policy survey; its AI initiatives feed OECD.AI'}. Read monthly ({s?.imported_at ? `last import ${fmtDate(s.imported_at)}` : 'not imported yet'}): {num(s?.initiatives)} initiatives in {num(s?.countries)} jurisdictions.</p>
        <div class="notice notice--info"><Icon name="info" size={16} /><span>{data?.note} What the pipeline finds waits in Verify like everything else.</span></div>
        {!!data?.categories?.length && <div class="row" style="gap:6px; flex-wrap:wrap">{data.categories.map((c) => <span class="pill">{c.category}: {num(c.n)}</span>)}</div>}
      </section>
      <section class="card">
        <div class="card__head"><h2>Coverage against the OECD list</h2><span class="muted" style="font-size:12.5px">Select a country to see its initiatives</span></div>
        {!data.coverage.length ? <Empty icon="globe" title="Nothing imported yet" text="Run the import to bring in the OECD list." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Coverage against the OECD list">
            <table class="t"><thead><tr><th>Country</th><th class="num">Initiatives listed</th><th class="num">Pages read, with findings</th><th class="num">Pages waiting</th><th class="num">Linked to a Hub record</th><th class="num">Hub records (all)</th></tr></thead>
              <tbody>{data.coverage.map((r) => (
                <tr class={`click${country === r.code ? ' is-selected' : ''}`} onClick={() => setCountry(r.code)}>
                  <td><button type="button" class="linkbtn" onClick={(e) => { e.stopPropagation(); setCountry(r.code); }}>{r.name}</button></td>
                  <td class="num">{r.listed}</td><td class="num">{r.read_with_findings}</td><td class="num">{r.waiting}</td>
                  <td class="num">{r.linked} <span class="muted">({pctOf(r.linked, r.listed)}%)</span></td><td class="num">{r.hub_records}</td>
                </tr>
              ))}</tbody></table>
          </div>}
      </section>
      {country && <section class="card">
        <div class="card__head"><h2>{data.coverage.find((c) => c.code === country)?.name}: initiatives</h2><Button size="sm" variant="ghost" onClick={() => setCountry('')}>Close</Button></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Initiatives">
          <table class="t"><thead><tr><th>Initiative</th><th>Type</th><th>Years</th><th>Responsible</th><th>Official pages</th><th>Hub record</th></tr></thead>
            <tbody>{data.items.map((x) => (
              <tr>
                <td><strong>{x.name_en}</strong>{x.name_original && x.name_original !== x.name_en && <div class="muted" style="font-size:12.5px">{x.name_original}</div>}
                  {x.url && <div style="font-size:12.5px"><a href={x.url} target="_blank" rel="noopener">OECD page</a>{x.status ? ` · ${x.status}` : ''}</div>}
                  {x.summary && <div style="font-size:12.5px; margin-top:4px">{open === x.id ? x.summary : `${x.summary.slice(0, 140)}${x.summary.length > 140 ? '…' : ''}`} {x.summary.length > 140 && <button type="button" class="linkbtn" onClick={() => setOpen(open === x.id ? null : x.id)}>{open === x.id ? 'less' : 'more'}</button>}</div>}
                  {open === x.id && x.details && <dl class="muted" style="font-size:12.5px; margin:6px 0 0">
                    {!!x.details.sectors?.length && <div><dt style="display:inline">Sectors: </dt><dd style="display:inline; margin:0">{x.details.sectors.join(', ')}</dd></div>}
                    {!!x.details.principles?.length && <div><dt style="display:inline">OECD AI Principles: </dt><dd style="display:inline; margin:0">{x.details.principles.join('; ')}</dd></div>}
                    {!!x.tags?.length && <div><dt style="display:inline">Themes: </dt><dd style="display:inline; margin:0">{x.tags.join(', ')}</dd></div>}
                    {x.details.budget && <div><dt style="display:inline">Budget: </dt><dd style="display:inline; margin:0">{x.details.budget}</dd></div>}
                    {x.binding && <div><dt style="display:inline">Binding: </dt><dd style="display:inline; margin:0">{x.binding}</dd></div>}
                  </dl>}
                </td>
                <td style="font-size:13px">{x.category && <div class="muted">{x.category}</div>}{x.instrument_types.join('; ')}</td>
                <td class="muted">{x.start_year ?? '—'}{x.end_year ? `–${x.end_year}` : ''}</td>
                <td style="font-size:13px">{x.responsible ?? '—'}</td>
                <td>{(x.documents ?? []).length ? (x.documents ?? []).map((d) => <div><a href={`#/hub/documents/${d.id}`}>{new URL(d.url).hostname}</a> <Pill map={STATE} v={d.state} /></div>) : <span class="muted">no link listed</span>}</td>
                <td>{x.record_id ? <a href={`#/hub/records/${x.record_id}`}>{x.record_title}</a> : <span class="muted">not yet</span>}</td>
              </tr>
            ))}</tbody></table>
        </div>
      </section>}
    </div>
  );
}
