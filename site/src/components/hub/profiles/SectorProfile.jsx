// /intelligence-hub/profiles/sector/?code=…[&j=XX] (DRAFT, unlisted): one sector across the databases that record a sector
// (GET /v1/intelligence/sectors/:code), the jurisdictions with published records in it (by name), and its codes.
import { currentUrl } from '../../../lib/current-url.js';
import { useEffect, useMemo } from 'preact/hooks';
import { X, C, ROOT, fill, num, useQuery, useIntel, Status, Standing, Provenance, How } from './lib.jsx';
import { SectorCell, Crosswalk } from './Sectors.jsx';
import { setBrandText } from '../../../lib/brand.js';

const T = X.sector;

export default function SectorProfile() {
  const q = useQuery();
  const code = q?.get('code') ?? null, j = q?.get('j') ?? '';
  const s = useIntel(code ? `/sectors/${encodeURIComponent(code)}${/^[A-Za-z]{2,3}$/.test(j) ? `?jurisdiction=${j.toUpperCase()}` : ''}` : null);
  const d = s.data;
  const names = useMemo(() => new Map((d?.datasets ?? []).map((x) => [x.dataset, x.short_name ?? x.name])), [d]);
  useEffect(() => {
    if (!d) return;
    const t = document.querySelector('[data-pf-title]'); if (t) t.textContent = d.sector.label + (d.jurisdiction ? ` — ${d.jurisdiction.name}` : '');
    const l = document.querySelector('[data-pf-lede]'); if (l) setBrandText(l, fill(T.lede, { name: d.sector.label }));
    document.title = fill(T.pageTitle, { name: d.sector.label });
  }, [d]);
  return (
    <div class="ci cv" data-sector-profile={d?.sector.code ?? ''}>
      <Standing extra={X.apiNotes.sectors} />
      <Status s={s} />
      {d && <>
        <section class="hd-panel" aria-labelledby="pf-sp-h">
          <h2 class="hd-h" id="pf-sp-h">{d.jurisdiction ? fill(T.inJurisdiction, { name: d.jurisdiction.name }) : T.allJurisdictions}</h2>
          {d.sector.note && <p class="hd-note">{d.sector.note}</p>}
          <div class="hd-scroll"><table class="cy-table pf-table">
            <thead><tr><th scope="col">{X.country.colDatabase}</th><th scope="col" class="n">{X.country.colPublished}</th><th scope="col">{X.country.latestTitle}</th></tr></thead>
            <tbody>{d.datasets.map((b) => <tr data-dataset={b.dataset}>
              <th scope="row">{b.page_url ? <a href={currentUrl(b.page_url)}>{b.name}</a> : b.name}</th>
              <td class="n" data-th={X.country.colPublished}><SectorCell c={b.counted ? b : null} /></td>
              <td data-th={X.country.latestTitle}>{b.latest_records.length ? <ul class="pf-list" style="margin:0">{b.latest_records.map((r) => <li><a href={r.url}>{r.title}</a>{r.country ? ` (${r.country})` : ''}</li>)}</ul> : '—'}</td>
            </tr>)}</tbody>
          </table></div>
        </section>
        {d.jurisdictions && <section class="hd-panel" aria-labelledby="pf-sj-h">
          <h2 class="hd-h" id="pf-sj-h">{T.jurisdictionsTitle}</h2>
          <p class="hd-note">{T.jurisdictionsNote}</p>
          {d.jurisdictions.length ? <ul class="pf-list" data-pf-sector-jurisdictions>{d.jurisdictions.map((x) => <li data-code={x.code}>
            <a href={`${ROOT}/sector/?code=${d.sector.code}&j=${x.code}`}>{x.name}</a>: {Object.entries(x.published).map(([id, n]) => `${names.get(id) ?? id} ${num(n)}`).join(' · ')}</li>)}</ul>
            : <p class="cy-line">{C.noneYet}</p>}
        </section>}
        <section class="hd-panel" aria-labelledby="pf-sc-h">
          <h2 class="hd-h" id="pf-sc-h">{T.codesTitle}</h2>
          <Crosswalk rows={d.crosswalk} names={new Map(d.datasets.map((b) => [b.dataset, b.short_name ?? b.name]))} />
        </section>
        <p class="hd-note"><a href={`${ROOT}/trends/?s=${d.sector.code}${d.jurisdiction ? `&j=${d.jurisdiction.code}` : ''}`}>{X.trends.title}</a></p>
        <Provenance items={d.datasets.map((b) => b.provenance)} names={names} />
      </>}
      <How />
    </div>
  );
}
