// The public coverage view (/intelligence-hub/coverage/; owner decision of 18 Nov 2026, night, item 9). Every figure comes
// from GET /v1/coverage (api/src/modules/coverage/public.ts): per jurisdiction in scope × public database, the number of
// published records and whether the jurisdiction has primary-source coverage; the Bias Registry under its own public
// rule. Nothing is estimated here. An empty cell reads "No records published yet", never "no activity".
// Same building blocks as the countries index (hd-panel, ci-filters, cy-table): no new colours.
import { currentUrl } from '../../lib/current-url.js';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { fill, countryHref, flagOf, num } from './lib.js';
import { Select } from './ui.jsx';
import X from '../../content/hub/coverage.json';
import { links as PFL } from '../../content/hub/intelligence.json';   // link to Profiles and comparisons (owner approval 24 Nov 2026, A1.2)
import COUNTRIES from '../../data/hub-countries.json';
import { brandify } from '../Brand.jsx';
import DV from '../../content/dbviz.json';
const shownName = (n) => DV.record.renamed?.[n] ?? n;   // approved names of merged databases (final review 8 Dec 2026)

const REGIONS = ['Europe', 'Americas', 'Asia', 'Africa', 'Oceania'];
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
// Country profile pages exist for the countries of the law database; their address comes from the build's country list.
const SLUG = new Map((Array.isArray(COUNTRIES) ? COUNTRIES : COUNTRIES.items ?? []).map((c) => [c.code, c.slug]));

function useCoverage() {
  const [s, set] = useState({ data: null, error: apiEnabled ? null : 'offline', loading: apiEnabled });
  useEffect(() => {
    if (!apiEnabled) return;
    let live = true;
    fetch(`${API_BASE}/v1/coverage`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((data) => live && set({ data, error: null, loading: false }))
      .catch(() => live && set({ data: null, error: 'error', loading: false }));
    return () => { live = false; };
  }, []);
  return s;
}

/** One cell: published records (or the Registry's withheld note) and the primary-source mark. */
function Cell({ c, d, cellMin }) {
  if (!c) return <span class="cy-none">—</span>;
  if (c.withheld) return <span class="cy-none" data-withheld={c.withheld}>{c.withheld === 'fewer_than_cell_min' ? fill(X.registryFewer, { n: cellMin }) : X.registryNotYet}</span>;
  if (d.id === 'bias-registry') return <span data-published={c.published}>{fill(X.registryReports, { n: num(c.published) })}</span>;
  return (
    <span class="cv-cell" data-published={c.published} data-primary={c.primary_source_coverage ? '1' : '0'}>
      {c.published > 0 ? (c.published === 1 ? X.published1 : fill(X.published, { n: num(c.published) })) : <span class="cy-none">{X.noneYet}</span>}
      {c.primary_source_coverage && <span class="ci-eu" title={X.primaryTitle}>{X.primary}</span>}
    </span>
  );
}

export default function Coverage() {
  const s = useCoverage();
  const d = s.data;
  const [q, setQ] = useState(''), [region, setRegion] = useState(''), [only, setOnly] = useState(true);
  const datasets = d?.datasets ?? [];
  const has = (r) => Object.values(r.cells).some((c) => (c?.published ?? 0) > 0);
  const all = d?.rows ?? [];
  const withRecords = all.filter(has).length;
  const rows = useMemo(() => all.filter((r) => (!only || has(r)) && (!region || r.region === region) && (!q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()))), [d, q, region, only]);

  return (
    <div class="ci cv" data-coverage={d ? (d.computed ? 'computed' : 'not-computed') : s.error ?? 'loading'}>
      <section class="hd-panel" role="note" aria-labelledby="cv-note-h" data-coverage-note>
        <h2 class="hd-h" id="cv-note-h">{X.noteTitle}</h2>
        <p class="hd-note" style="margin:0">{brandify(X.note)}</p>
        <p class="hd-note" style="margin:8px 0 0" data-profiles-link><a href="/intelligence-hub/profiles/">{PFL.label}</a> — {brandify(PFL.note)}</p>
      </section>

      {!d ? <p class="hb-empty" role="status">{s.error === 'offline' ? X.offline : s.error ? X.error : X.loading}</p>
        : !d.computed ? <p class="hb-empty" role="status" data-not-computed>{X.notComputed}</p> : <>
        <section class="hd-panel" aria-labelledby="cv-sum-h">
          <h2 class="hd-h" id="cv-sum-h">{X.summaryTitle}</h2>
          <p class="hd-note">{fill(X.scope, { n: num(d.jurisdictions_in_scope) })} {fill(X.asOf, { date: day(d.generated_at) })}</p>
          <div class="hd-scroll"><table class="cy-table cv-sum" data-coverage-summary>
            <thead><tr><th scope="col">{X.colDatabase}</th><th scope="col" class="n">{X.summary.published}</th><th scope="col" class="n">{X.summary.jurisdictions}</th><th scope="col" class="n">{X.summary.primary}</th></tr></thead>
            <tbody>{datasets.map((x) => <tr data-dataset={x.id}>
              <th scope="row">{x.page_url ? <a href={currentUrl(x.page_url)}>{shownName(x.name)}</a> : shownName(x.name)}</th>
              <td class="n" data-th={X.summary.published}>{x.published == null ? <span class="cy-none">{X.summary.withheld}</span> : num(x.published)}</td>
              <td class="n" data-th={X.summary.jurisdictions}>{x.jurisdictions_with_records == null ? '—' : num(x.jurisdictions_with_records)}</td>
              <td class="n" data-th={X.summary.primary}>{x.jurisdictions_with_primary_source_coverage == null ? '—' : num(x.jurisdictions_with_primary_source_coverage)}</td>
            </tr>)}</tbody>
          </table></div>
        </section>

        <section class="hd-panel" aria-labelledby="cv-list-h">
          <h2 class="hd-h" id="cv-list-h">{X.tableTitle}</h2>
          <div class="ci-filters" role="group" aria-label="Filters" style="margin:10px 0 14px">
            <label class="hb-field"><span>{X.search}</span><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} data-cv-search /></label>
            <Select label={X.region} value={region} onChange={setRegion} options={REGIONS.map((r) => [r, r])} any={X.allRegions} />
            <label class="ci-toggle"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.currentTarget.checked)} data-cv-only /><span>{fill(X.only, { n: withRecords })}</span></label>
          </div>
          <p class="ci-status" role="status" data-cv-count={rows.length}>{fill(rows.length === 1 ? X.showing1 : X.showing, { n: rows.length, m: all.length })}</p>
          {rows.length ? <div class="hd-scroll"><table class="cy-table ci-table cv-table" data-coverage-table>
            <caption class="visually-hidden">{X.caption}</caption>
            <thead><tr><th scope="col">{X.colJurisdiction}</th><th scope="col">{X.colRegion}</th>{datasets.map((x) => <th scope="col">{x.short_name ?? x.name}</th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr data-code={r.code}>
              <th scope="row">{SLUG.has(r.code) ? <a href={countryHref(SLUG.get(r.code))}>{flagOf(r.code) && <span aria-hidden="true">{flagOf(r.code)} </span>}{r.name}</a> : r.name}</th>
              <td class="t" data-th={X.colRegion}>{r.subregion && r.subregion !== r.region ? `${r.subregion}, ${r.region}` : r.region ?? ''}</td>
              {datasets.map((x) => <td data-th={x.short_name ?? x.name} data-dataset={x.id}><Cell c={r.cells[x.id]} d={x} cellMin={d.cell_min} /></td>)}
            </tr>)}</tbody>
          </table></div> : <p class="cy-line" data-cv-none>{X.none} {only && <button type="button" class="cy-btn" style="margin-left:8px" onClick={() => setOnly(false)}>{X.showAll}</button>}</p>}
        </section>
      </>}

      <section class="hd-panel" aria-labelledby="cv-how-h">
        <h2 class="hd-h" id="cv-how-h">{X.howTitle}</h2>
        <ul class="cv-how">{X.how.map((t) => <li>{fill(t, { n: d?.cell_min ?? 10 })}</li>)}</ul>
      </section>
    </div>
  );
}
