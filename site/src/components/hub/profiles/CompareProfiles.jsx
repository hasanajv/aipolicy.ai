// /intelligence-hub/profiles/compare/?s=health,education[&in=XX] (DRAFT, unlisted): sectors side by side. Jurisdictions
// (?j=…) forward to the canonical /research/compare/ (owner, 1 Dec 2026; also a 301 in _redirects). Published records side by
// side for 2–6 jurisdictions or sectors (GET /v1/intelligence/compare). Columns are in name order whatever was asked; no
// totals across databases, no colour scale, nothing highlighted as more or less.
import { useEffect, useState } from 'preact/hooks';
import { X, C, fill, num, day, pub, useQuery, useIntel, Status, Standing, Provenance, How, None } from './lib.jsx';
import { SectorCell } from './Sectors.jsx';

const T = X.compare;
const split = (v) => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export default function CompareProfiles() {
  const q = useQuery();
  const [mode, setMode] = useState('s');
  const [codes, setCodes] = useState(''), [sectors, setSectors] = useState([]), [inJ, setIn] = useState('');
  const [path, setPath] = useState(null);
  const sec = useIntel('/sectors');
  useEffect(() => {
    if (!q) return;
    if (q.get('s')) { setMode('s'); setSectors(split(q.get('s'))); setIn(q.get('in') ?? ''); run('s', '', split(q.get('s')), q.get('in') ?? ''); }
    // Jurisdictions are compared on the canonical page of Research & Analysis (owner, 1 Dec 2026): forward with the selection.
    else { location.replace(`/research/compare/${q.get('j') ? `?j=${encodeURIComponent(split(q.get('j')).join(',').toUpperCase())}` : ''}`); }
  }, [q]);
  function run(m, c, ss, i) {
    const u = new URLSearchParams();
    if (m === 'j') { const l = split(c).map((x) => x.toUpperCase()); if (l.length < 2 || l.length > 6) { setPath(null); return; } u.set('j', l.join(',')); setPath(`/compare?jurisdictions=${l.join(',')}`); }
    else { if (ss.length < 2 || ss.length > 6) { setPath(null); return; } u.set('s', ss.join(',')); if (/^[A-Za-z]{2,3}$/.test(i)) u.set('in', i.toUpperCase()); setPath(`/compare?sectors=${ss.join(',')}${u.get('in') ? `&jurisdiction=${u.get('in')}` : ''}`); }
    history.replaceState(null, '', `${location.pathname}?${u}`);
  }
  const s = useIntel(path);
  const d = s.data;
  const cols = d ? (d.sectors ?? d.jurisdictions).map((x) => ({ key: x.code, label: x.label ?? x.name })) : [];
  const names = new Map((d?.datasets ?? []).map((r) => [r.dataset, r.name]));
  return (
    <div class="ci cv" data-compare={d ? (d.sectors ? 'sectors' : 'jurisdictions') : ''}>
      <Standing extra={T.noNote} />
      <section class="hd-panel" aria-labelledby="pf-cmp-h">
        <h2 class="hd-h" id="pf-cmp-h">{T.pick}</h2>
        <form class="pf-form" onSubmit={(e) => { e.preventDefault(); run(mode, codes, sectors, inJ); }}>
          <p class="hd-note" style="margin:0"><a href="/research/compare/">{T.modeJurisdictions} →</a></p>
          {mode === 'j' ? <label class="hb-field" style="min-width:min(100%,320px)"><span>{T.codesLabel}</span><input type="text" value={codes} onInput={(e) => setCodes(e.currentTarget.value)} data-pf-codes /></label>
            : <>
              <label class="hb-field"><span>{T.sectorsLabel}</span><select multiple size={6} onChange={(e) => setSectors([...e.currentTarget.selectedOptions].map((o) => o.value))}>
                {(sec.data?.items ?? []).map((x) => <option value={x.code} selected={sectors.includes(x.code)}>{x.label}</option>)}</select></label>
              <label class="hb-field"><span>{T.inJurisdiction}</span><input type="text" value={inJ} maxLength={3} size={4} onInput={(e) => setIn(e.currentTarget.value)} /></label>
            </>}
          <button class="cy-btn" type="submit">{T.go}</button>
        </form>
        {!path && <p class="hd-note">{T.need}</p>}
        {path && <Status s={s} />}
        {d && <div class="hd-scroll"><table class="cy-table pf-table" data-pf-compare>
          <thead><tr><th scope="col">{X.country.colDatabase}</th>{cols.map((c) => <th scope="col" class="n" data-col={c.key}>{c.label}</th>)}</tr></thead>
          <tbody>{d.datasets.map((r) => <tr data-dataset={r.dataset}>
            <th scope="row">{r.name}</th>
            {cols.map((c) => { const x = r.cells[c.key]; return <td class="n" data-th={c.label}>{d.sectors ? <SectorCell c={x} /> : x.published ? <>{pub(x.published)}{x.latest_update && <span class="pf-sub">{fill(T.latest, { date: day(x.latest_update) })}</span>}{x.primary_source_coverage && <span class="pf-sub">{X.country.primaryYes}</span>}</> : <None />}</td>; })}
          </tr>)}</tbody>
        </table></div>}
      </section>
      {d?.governance && <section class="hd-panel" aria-labelledby="pf-cg-h">
        <h2 class="hd-h" id="pf-cg-h">{T.governanceTitle}</h2>
        <p class="hd-note">{X.apiNotes.governance}</p>
        {d.governance.indicators.length ? <div class="hd-scroll"><table class="cy-table pf-table">
          <thead><tr><th scope="col">{X.country.governanceTitle}</th>{cols.map((c) => <th scope="col">{c.label}</th>)}</tr></thead>
          <tbody>{d.governance.indicators.map((i) => <tr><th scope="row">{i.name}</th>{cols.map((c) => <td data-th={c.label}>{(i.cells[c.key] ?? []).map((o) => o.value_label).join('; ')}</td>)}</tr>)}</tbody>
        </table></div> : <p class="cy-line">{X.country.governanceNone}</p>}
      </section>}
      {d && <Provenance items={d.datasets.map((r) => r.provenance)} names={names} />}
      <How />
    </div>
  );
}
