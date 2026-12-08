// /intelligence-hub/profiles/country/?code=XX (DRAFT, unlisted): what each public database holds for one jurisdiction in
// scope (GET /v1/intelligence/countries/:code) — published records, latest update, primary-source coverage, the latest
// published records; governance indicators approved by a researcher, each on its own; and the missing coverage, stated.
import { currentUrl } from '../../../lib/current-url.js';
import { useEffect, useMemo } from 'preact/hooks';
import { Ext } from '../ui.jsx';
import { X, C, ROOT, fill, num, day, pub, useQuery, useIntel, Status, Standing, Provenance, How, None } from './lib.jsx';
import { setBrandText } from '../../../lib/brand.js';

const T = X.country;

function Cell({ b, cellMin }) {
  if (b.aggregate_only) return b.published == null ? <span class="cy-none" data-withheld={b.withheld}>{b.withheld === 'fewer_than_cell_min' ? fill(T.registryFewer, { n: cellMin }) : T.registryWithheld}</span> : <span>{num(b.published)}</span>;
  return b.published ? <span data-published={b.published}>{pub(b.published)}{b.institutions ? <span class="pf-sub">{b.institutions.published === 1 ? T.institutions1 : fill(T.institutions, { n: num(b.institutions.published) })}</span> : null}</span> : <None />;
}

export default function JurisdictionProfile() {
  const q = useQuery();
  const code = q?.get('code')?.toUpperCase() ?? null;
  const s = useIntel(code ? `/countries/${encodeURIComponent(code)}` : null);
  const d = s.data;
  const names = useMemo(() => new Map((d?.datasets ?? []).map((b) => [b.dataset, b.name])), [d]);
  useEffect(() => {
    if (!d) return;
    const t = document.querySelector('[data-pf-title]'); if (t) t.textContent = d.jurisdiction.name;
    const l = document.querySelector('[data-pf-lede]'); if (l) setBrandText(l, fill(T.lede, { name: d.jurisdiction.name }));
    document.title = fill(T.pageTitle, { name: d.jurisdiction.name });
  }, [d]);
  if (q && !code) return <p class="hb-empty" role="status">{C.notFound}</p>;
  const m = d?.missing_coverage;
  const list = (ids) => ids.map((id) => names.get(id) ?? id).join(', ');
  return (
    <div class="ci cv" data-country-profile={d?.jurisdiction.code ?? ''}>
      <Standing />
      <Status s={s} />
      {d && <>
        <section class="hd-panel" aria-labelledby="pf-holds-h">
          <h2 class="hd-h" id="pf-holds-h">{T.holdsTitle}</h2>
          <p class="hd-note">{d.coverage_run.computed ? fill(T.coverageAsOf, { date: day(d.coverage_run.at) }) : T.coverageNotComputed}</p>
          <div class="hd-scroll"><table class="cy-table pf-table" data-pf-holds>
            <thead><tr><th scope="col">{T.colDatabase}</th><th scope="col" class="n">{T.colPublished}</th><th scope="col">{T.colLatest}</th><th scope="col">{T.colPrimary}</th></tr></thead>
            <tbody>{d.datasets.map((b) => <tr data-dataset={b.dataset}>
              <th scope="row">{b.page_url ? <a href={currentUrl(b.page_url)}>{b.name}</a> : b.name}{b.aggregate_only && <span class="pf-sub">{T.aggregateOnly}</span>}</th>
              <td class="n" data-th={T.colPublished}><Cell b={b} cellMin={b.cell_min} /></td>
              <td data-th={T.colLatest}>{b.latest_update ? day(b.latest_update) : '—'}</td>
              <td data-th={T.colPrimary}>{b.primary_source_coverage == null ? (b.aggregate_only ? '—' : <span class="cy-none">{C.notComputed}</span>) : b.primary_source_coverage ? T.primaryYes : <span class="cy-none">{T.primaryNo}</span>}</td>
            </tr>)}</tbody>
          </table></div>
        </section>

        {d.datasets.some((b) => b.latest_records?.length) && <section class="hd-panel" aria-labelledby="pf-latest-h">
          <h2 class="hd-h" id="pf-latest-h">{T.latestTitle}</h2>
          {d.datasets.filter((b) => b.latest_records?.length).map((b) => <div data-latest={b.dataset} style="margin-top:10px">
            <h3 class="hd-note" style="margin:0;font-weight:700">{b.name}</h3>
            <ul class="pf-list">{b.latest_records.map((r) => <li><a href={r.url}>{r.title}</a>{r.year ? ` (${r.year})` : ''}</li>)}</ul>
          </div>)}
        </section>}

        {d.governance && <section class="hd-panel" aria-labelledby="pf-gov-h" data-pf-governance>
          <h2 class="hd-h" id="pf-gov-h">{T.governanceTitle}</h2>
          <p class="hd-note">{T.governanceNote}</p>
          {d.governance.indicators.length ? <div class="hd-scroll"><table class="cy-table pf-table">
            <tbody>{d.governance.indicators.map((i) => <tr data-indicator={i.id}>
              <th scope="row">{i.name}<span class="pf-sub">{i.dimension_label} · {i.layer_label}</span></th>
              <td>{i.observations.map((o) => <span style="display:block">{o.value_label}{o.period ? ` (${o.period})` : ''}{o.source?.url ? <> · <Ext href={o.source.url}>{o.source.title ?? o.source.url}</Ext></> : null}</span>)}</td>
            </tr>)}</tbody>
          </table></div> : <p class="cy-line">{T.governanceNone}</p>}
          <p class="hd-note" style="margin:8px 0 0"><a href={currentUrl(d.governance.page_url)}>{T.governanceLink}</a></p>
        </section>}

        <section class="hd-panel" aria-labelledby="pf-missing-h" data-pf-missing>
          <h2 class="hd-h" id="pf-missing-h">{T.missingTitle}</h2>
          <p class="hd-note">{fill(T.missingIntro, { name: d.jurisdiction.name })}</p>
          <ul class="cv-how">
            {m.datasets_without_published_records.length > 0 && <li>{fill(T.missingDatasets, { list: list(m.datasets_without_published_records) })}</li>}
            {m.datasets_without_primary_source_coverage?.length > 0 && <li>{fill(T.missingPrimary, { list: list(m.datasets_without_primary_source_coverage) })}</li>}
            {m.governance_indicators_not_collected.length > 0 && <li>{fill(T.missingGovernance, { n: num(m.governance_indicators_not_collected.length) })}</li>}
            {!m.datasets_without_published_records.length && <li>{T.missingNothing}</li>}
          </ul>
          <p class="hd-note" style="margin:8px 0 0">{C.absence}</p>
        </section>

        <p class="hd-note"><a href={`/research/compare/?j=${d.jurisdiction.code}`}>{T.compareLink}</a> · <a href={`/research/trends/?j=${d.jurisdiction.code}`}>{fill(T.trendsLink, { name: d.jurisdiction.name })}</a></p>
        <Provenance items={d.datasets.map((b) => b.provenance)} names={names} />
      </>}
      <How />
    </div>
  );
}
