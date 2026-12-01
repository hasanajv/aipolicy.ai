// /intelligence-hub/profiles/trends/?s=…[&d=&j=] (DRAFT, unlisted): a sector's published records per database and year;
// without a sector it forwards to the canonical /research/trends/ (owner, 1 Dec 2026). Published records per database and year (the record's
// own year), from GET /v1/intelligence/trends, with the standing caveat that a change in coverage is not a change in
// prevalence above every chart. One neutral colour (the ink), each database on its own scale and its own row: no chart
// compares databases, and no colour scale implies more or less.
import { useEffect, useState } from 'preact/hooks';
import { X, C, fill, num, useQuery, useIntel, Status, Standing, Provenance, How } from './lib.jsx';
import { Select } from '../ui.jsx';

const T = X.trends;

function Bars({ series, from, to }) {
  const by = new Map(series.points.map((p) => [p.year, p.published]));
  const max = Math.max(1, ...series.points.map((p) => p.published));
  const years = []; for (let y = from; y <= to; y++) years.push(y);
  return <div class="pf-bars" role="img" aria-label={fill(T.chartLabel, { name: series.name })}>{years.map((y) => <span title={`${y}: ${num(by.get(y) ?? 0)}`} style={`height:${((by.get(y) ?? 0) / max) * 100}%`} />)}</div>;
}

export default function Trends() {
  const q = useQuery();
  const [f, setF] = useState({ d: '', j: '', s: '' });
  const [path, setPath] = useState(null);
  const meta = useIntel('/sectors');
  const dbs = useIntel('/meta');
  useEffect(() => {
    if (!q) return;
    // Without a sector this is the canonical Trends of Research & Analysis (owner, 1 Dec 2026): forward there.
    if (!q.get('s')) { location.replace(`/research/trends/${/^[A-Za-z]{2,3}$/.test(q.get('j') ?? '') ? `?j=${q.get('j').toUpperCase()}` : ''}`); return; }
    const x = { d: q.get('d') ?? '', j: q.get('j') ?? '', s: q.get('s') ?? '' }; setF(x); go(x);
  }, [q]);
  function go(x) {
    const u = new URLSearchParams(), a = new URLSearchParams();
    if (x.d) { u.set('dataset', x.d); a.set('d', x.d); }
    if (/^[A-Za-z]{2,3}$/.test(x.j)) { u.set('jurisdiction', x.j.toUpperCase()); a.set('j', x.j.toUpperCase()); }
    if (x.s) { u.set('sector', x.s); a.set('s', x.s); }
    setPath(`/trends?${u}`);
    history.replaceState(null, '', `${location.pathname}${a.toString() ? `?${a}` : ''}`);
  }
  const s = useIntel(path);
  const d = s.data;
  return (
    <div class="ci cv" data-trends>
      <section class="hd-panel" role="note" aria-labelledby="pf-cav-h" data-caveat>
        <h2 class="hd-h" id="pf-cav-h">{T.caveatTitle}</h2>
        <p class="hd-note" style="margin:0">{X.apiNotes.coverage_change}</p>
      </section>
      <Standing />
      <section class="hd-panel" aria-labelledby="pf-tr-h">
        <h2 class="hd-h" id="pf-tr-h">{T.filters}</h2>
        <form class="pf-form" onSubmit={(e) => { e.preventDefault(); go(f); }}>
          <Select label={T.database} value={f.d} onChange={(v) => setF({ ...f, d: v })} options={(dbs.data?.databases ?? []).filter((x) => x.counted).map((x) => [x.id, x.name])} any={T.allDatabases} />
          <label class="hb-field"><span>{T.jurisdiction}</span><input type="text" value={f.j} maxLength={3} size={4} onInput={(e) => setF({ ...f, j: e.currentTarget.value })} /></label>
          <Select label={T.sector} value={f.s} onChange={(v) => setF({ ...f, s: v })} options={(meta.data?.items ?? []).map((x) => [x.code, x.label])} any={T.allSectors} />
          <button class="cy-btn" type="submit">{T.go}</button>
        </form>
        <Status s={s} />
      </section>
      {d && d.series.map((x) => <section class="hd-panel" aria-labelledby={`pf-ts-${x.dataset}`} data-series={x.dataset}>
        <h2 class="hd-h" id={`pf-ts-${x.dataset}`}>{x.name}</h2>
        <p class="hd-note" style="margin:0 0 4px">{X.apiNotes.coverage_change}</p>
        <p class="hd-note">{fill(T.yearRule, { rule: x.provenance.rules.year })}</p>
        {x.total ? <>
          {d.years && <Bars series={x} from={d.years.from} to={d.years.to} />}
          <details><summary class="hd-note" style="cursor:pointer">{T.tableToggle}</summary><div class="hd-scroll"><table class="cy-table">
            <thead><tr><th scope="col">{T.colYear}</th><th scope="col" class="n">{X.country.colPublished}</th></tr></thead>
            <tbody>{x.points.map((p) => <tr><th scope="row">{p.year}</th><td class="n" data-th={X.country.colPublished}>{num(p.published)}</td></tr>)}</tbody>
          </table></div></details>
          {x.no_year_recorded > 0 && <p class="hd-note" style="margin:6px 0 0">{fill(T.noYear, { n: num(x.no_year_recorded) })}</p>}
        </> : <p class="cy-line">{T.empty}</p>}
      </section>)}
      {d && <Provenance items={d.series.map((x) => x.provenance)} names={new Map(d.series.map((x) => [x.dataset, x.name]))} />}
      <How />
    </div>
  );
}
