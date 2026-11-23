// /intelligence-hub/profiles/ (DRAFT, unlisted): the jurisdictions in scope by name, each with the databases that hold
// published records for it (GET /v1/intelligence/countries). No counts per jurisdiction, no ordering other than by name.
import { useMemo, useState } from 'preact/hooks';
import { X, C, ROOT, fill, num, useIntel, Status, Standing, How } from './lib.jsx';
import { Select } from '../ui.jsx';

const T = X.index;
const REGIONS = ['Europe', 'Americas', 'Asia', 'Africa', 'Oceania'];

export default function ProfilesIndex() {
  const s = useIntel('/countries');
  const d = s.data;
  const [q, setQ] = useState(''), [region, setRegion] = useState(''), [only, setOnly] = useState(false);
  const names = useMemo(() => new Map((d?.datasets ?? []).map((x) => [x.id, x.short_name ?? x.name])), [d]);
  const rows = useMemo(() => (d?.items ?? []).filter((r) => (!only || r.published_in.length) && (!region || r.region === region) && (!q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()))), [d, q, region, only]);
  return (
    <div class="ci cv" data-profiles-index>
      <Standing />
      <Status s={s} />
      {d && <section class="hd-panel" aria-labelledby="pf-list-h">
        <h2 class="hd-h" id="pf-list-h">{T.listTitle}</h2>
        <p class="hd-note">{fill(T.scope, { n: num(d.jurisdictions_in_scope) })}</p>
        <div class="ci-filters" role="group" aria-label="Filters" style="margin:10px 0 14px">
          <label class="hb-field"><span>{T.search}</span><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} data-pf-search /></label>
          <Select label={T.region} value={region} onChange={setRegion} options={REGIONS.map((r) => [r, r])} any={T.allRegions} />
          <label class="ci-toggle"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.currentTarget.checked)} /><span>{T.only}</span></label>
        </div>
        <p class="ci-status" role="status" data-pf-count={rows.length}>{fill(T.showing, { n: num(rows.length), m: num(d.items.length) })}</p>
        {rows.length ? <div class="hd-scroll"><table class="cy-table pf-table" data-pf-jurisdictions>
          <thead><tr><th scope="col">{T.colJurisdiction}</th><th scope="col">{T.colRegion}</th><th scope="col">{T.colHolds}</th></tr></thead>
          <tbody>{rows.map((r) => <tr data-code={r.code}>
            <th scope="row"><a href={`${ROOT}/country/?code=${r.code}`}>{r.name}</a></th>
            <td data-th={T.colRegion}>{r.subregion && r.subregion !== r.region ? `${r.subregion}, ${r.region}` : r.region ?? ''}</td>
            <td data-th={T.colHolds}>{r.published_in.length ? r.published_in.map((id) => names.get(id) ?? id).join(' · ') : <span class="cy-none">{T.holdsNone}</span>}</td>
          </tr>)}</tbody>
        </table></div> : <p class="cy-line">{T.none}</p>}
      </section>}
      <How />
    </div>
  );
}
