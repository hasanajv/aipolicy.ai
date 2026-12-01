// The Global Algorithm Register's dashboard, read live from /v1/algorithms/dashboard. Same family as the law
// database's dashboard (HubDashboard.jsx): a status line, headline tiles, the world map, direct-labelled bars, one
// column chart, plain tables. Counts only: nothing here scores or ranks a country, a body or a system.
// Colour: teal bars are our own classifications (assigned by rule), ink bars are facts from the sources; every bar
// has its label and value as text, and every chart has its figures as a table or a list.
import { useEffect, useState } from 'preact/hooks';
import { U, AR, useAr, useArMeta, fill, num, pct, pct1, pctText, longDate, arUrl, systemHref, systemsHref, arCountryHref, flag, countryName, enumLabel, kindLabel, kindShort, isBlank, readQuery, writeQuery, ArState } from './lib.jsx';
import RegisterMap from './RegisterMap.jsx';
import DbSummary from '../../dbviz/Summary.jsx';
import { Panel, Treemap, Heat } from '../../dbviz/Charts.jsx';
import { W as DV, num as dvNum, fill as dvFill } from '../../dbviz/lib.js';
import DownloadLink from '../../account/DownloadLink.jsx';
import AU from '../../../content/account/ui.json';
import LicenceText, { citationParts } from '../../LicenceText.jsx';
import { brandify } from '../../Brand.jsx';

const D = U.dash;
const TEAL = '#008C99', INK = '#161A22';

function Kpi({ value, label, sub, href }) {
  const Tag = href ? 'a' : 'div';
  return (
    <Tag class="hd-kpi" href={href}>
      <span class="hd-kpi__n">{value != null ? num(value) : '–'}</span>
      <span class="hd-kpi__l">{label}</span>
      <span class="hd-kpi__s">{sub}</span>
    </Tag>
  );
}

/** Horizontal bars, value at the end of each bar; the label is always text. `share` adds the percentage of `of`. */
export function Bars({ items, color = INK, of, wide = false, field }) {   // `field`: the labels are values of this record field (data-record-field; scripts/check-public-build.mjs)
  const top = Math.max(1, ...items.map((x) => x.n));
  return (
    <ul class={`hd-bars${wide ? ' hd-bars--wide' : ''}${of ? ' ar-bars--pct' : ''}`}>
      {items.map((x) => (
        <li title={x.title}>
          <span class="hd-bars__l" data-record-field={field}>{x.href ? <a href={x.href}>{x.label}</a> : x.label}</span>
          <span class="hd-bars__t"><i style={`width:${Math.max(1.5, (x.n / top) * 100)}%;background:${color}`} /></span>
          <span class="hd-bars__v">{num(x.n)}{of ? <small> {pctText(x.n, of)}%</small> : null}</span>
        </li>
      ))}
    </ul>
  );
}

/** A breakdown by one coded field: bars for the coded values, and the uncoded remainder said in words, never drawn.
 *  Policy area, function and role: a keyword-rule code that no person has checked is not shown (API row `withheld`, code null). */
function Breakdown({ items, field, meta, total, color, filter, kind, limit, blankLine = D.notCodedLine, basis = false }) {
  const rows = (items ?? []).filter((r) => !r.withheld).map((r) => ({ ...r, label: enumLabel(meta, field, r.code) ?? r.label }));
  const withheld = (items ?? []).filter((r) => r.withheld).reduce((n, r) => n + r.n, 0);
  const coded = rows.filter((r) => !isBlank(r.code)).sort((a, b) => (a.code === 'other') - (b.code === 'other') || b.n - a.n);
  const blank = rows.filter((r) => isBlank(r.code)).reduce((n, r) => n + r.n, 0);
  const shown = limit ? coded.slice(0, limit) : coded;
  const src = coded.reduce((n, r) => n + (r.from_source ?? 0), 0), rule = coded.reduce((n, r) => n + (r.by_rule ?? 0), 0), person = coded.reduce((n, r) => n + (r.by_person ?? 0), 0);
  return (
    <>
      <Bars items={shown.map((r) => ({ label: r.label, n: r.n, href: systemsHref({ [filter]: r.code, kind }) }))} color={color} of={total} field={field === 'status' ? 'status' : undefined} />
      {blank > 0 && <p class="ar-rest">{fill(blankLine, { n: num(blank), total: num(total), pct: pctText(blank, total) })}</p>}
      {withheld > 0 && <p class="ar-rest" data-not-checked>{fill(D.notCheckedLine, { n: num(withheld), total: num(total), pct: pctText(withheld, total) })}</p>}
      {basis && rule > 0 && <p class="ar-rest">{fill(D.basisLine, { source: num(src), rule: num(rule) })}</p>}
      {basis && !rule && src + person > 0 && <p class="ar-rest">{fill(D.basisLineChecked, { source: num(src), person: num(person) })}</p>}
    </>
  );
}

/** Columns, one per year, one series. Each column carries its value; the table underneath holds every number. */
function YearChart({ data, undated, future }) {
  const FROM = 2012;
  const all = [...data].filter((r) => /^\d{4}$/.test(String(r.year))).map((r) => ({ year: Number(r.year), n: r.n })).sort((a, b) => a.year - b.year);
  if (!all.length) return <p class="hb-empty">{U.common.notStated}</p>;
  const NOW = new Date().getUTCFullYear();
  const before = all.filter((r) => r.year < FROM).reduce((n, r) => n + r.n, 0), later = all.filter((r) => r.year > NOW).reduce((n, r) => n + r.n, 0);
  const last = Math.min(NOW, all[all.length - 1].year);
  const items = [];
  for (let y = FROM; y <= last; y++) items.push({ year: y, n: all.find((r) => r.year === y)?.n ?? 0 });
  const W = 720, H = 300, padL = 40, padB = 30, padT = 20;
  const max = Math.max(1, ...items.map((r) => r.n));
  const step = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000].find((x) => x >= max / 5) ?? 10000, nice = Math.ceil(max / step) * step;
  const ticks = []; for (let v = 0; v <= nice; v += step) ticks.push(v);
  const bw = (W - padL - 8) / items.length, y = (v) => H - padB - (v / nice) * (H - padB - padT);
  const total = all.reduce((n, r) => n + r.n, 0), recentFrom = last - 4, recent = all.filter((r) => r.year >= recentFrom).reduce((n, r) => n + r.n, 0);
  return (
    <figure class="hd-fig">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${D.yearTitle}: ${items.map((r) => `${r.year} ${r.n}`).join(', ')}`}>
        {ticks.map((v) => <g><line x1={padL} x2={W} y1={y(v)} y2={y(v)} stroke="#E4DFD2" /><text x={padL - 6} y={y(v) + 4} text-anchor="end" class="hd-axis">{num(v)}</text></g>)}
        {items.map((r, i) => {
          const x = padL + i * bw + bw * 0.16, w = bw * 0.68, y1 = y(r.n);
          return (
            <g>
              <rect x={x} y={y1} width={w} height={Math.max(0, H - padB - y1)} fill={TEAL}><title>{`${r.year}: ${num(r.n)}`}</title></rect>
              <text x={x + w / 2} y={y1 - 6} text-anchor="middle" class="hd-val ar-val">{num(r.n)}</text>
              <text x={x + w / 2} y={H - 10} text-anchor="middle" class="hd-axis">{r.year === NOW ? `${r.year}*` : r.year}</text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <p class="hd-insight">{fill(D.yearInsight, { n: num(recent), total: num(total), pct: pctText(recent, total), from: recentFrom })}</p>
        <p class="hb-small hb-muted">* {fill(D.yearToDate, { year: NOW })} {before > 0 ? `${fill(D.yearEarlierOut, { n: num(before), from: FROM })} ` : ''}{later > 0 ? `${fill(D.yearLaterOut, { n: num(later), year: NOW })} ` : ''}{undated != null ? fill(D.yearUndated, { n: num(undated) }) : ''}{future > 0 ? <span data-year-future> {fill(future === 1 ? D.yearFuture1 : D.yearFuture, { n: num(future) })}</span> : null}</p>
        <details class="hd-table"><summary>{U.common.table}</summary>
          <div class="hd-scroll"><table><thead><tr><th>{D.year}</th><th>{D.systemsCol}</th></tr></thead>
            <tbody>{before > 0 && <tr><th scope="row">{fill(D.yearBefore, { from: FROM })}</th><td>{num(before)}</td></tr>}{items.map((r) => <tr><th scope="row">{r.year}</th><td>{num(r.n)}</td></tr>)}</tbody></table></div>
        </details>
      </figcaption>
    </figure>
  );
}

/** Share of entries in which the source states an item: a labelled meter per item, the figures always in text. */
function Transparency({ t, total }) {
  return (
    <ul class="ar-meters">
      {Object.entries(D.trans).filter(([k]) => t?.[k]).map(([k, label]) => {
        const v = t[k], p = v.pct ?? pct1(v.n, total);
        return (
          <li data-meter={k}>
            <span class="ar-meters__l">{label}</span>
            <span class="ar-meters__v"><b>{Math.round(p)}%</b> <small>{fill(D.transOf, { n: num(v.n), total: num(total) })}</small></span>
            <span class="ar-meters__t" aria-hidden="true"><i style={`width:${Math.max(0.5, Math.min(100, p))}%`} /></span>
          </li>
        );
      })}
    </ul>
  );
}

function ChangeList({ items, meta }) {
  return (
    <ul class="hd-news ar-chglist">{items.map((x) => (
      <li data-change={x.change}>
        <span class="hd-news__m"><span class={`ar-chg ar-chg--${x.change}`}>{U.changes.types[x.change] ?? enumLabel(meta, 'change', x.change)}</span>{x.snapshot && <span>{longDate(x.snapshot)}</span>}</span>
        <a href={systemHref(x.id)}>{x.name}</a>
        <span class="hd-news__c">{flag(x.country) && <span aria-hidden="true">{flag(x.country)} </span>}{[x.public_body, countryName(x.country, x.country_name)].filter(Boolean).join(' · ')}</span>
      </li>))}
    </ul>
  );
}

export default function RegisterDashboard({ app = false }) {
  const [kind, setKindState] = useState('');
  useEffect(() => { if (readQuery().kind === 'official_register') setKindState('official_register'); }, []);
  const setKind = (k) => { setKindState(k); writeQuery({ kind: k }); };
  const s = useAr(`/dashboard${kind ? `?kind=${kind}` : ''}`), meta = useArMeta();
  const d = s.data, t = d?.totals, N = t?.systems ?? 0;
  const inUse = d?.by_status?.find((x) => x.code === 'in_use')?.n;
  const years = d ? (Array.isArray(d.by_year) ? d.by_year : d.by_year?.items ?? []) : [];
  const undated = d ? (d.undated ?? d.by_year?.undated ?? d.by_year_undated) : null;
  // Start dates in the future (a planned system, or a typing error in the source) are not columns: the API counts them
  // apart (`future`) and the chart states the number in a line underneath.
  const future = d ? Number(d.future ?? d.by_year?.future ?? 0) || 0 : 0;
  const kq = kind || undefined;
  const cname = new Map((d?.by_country ?? []).map((r) => [r.code, r.name]));
  return (
    <div class={app ? 'hd ar hd--app' : 'hd ar'} data-kind={kind || 'all'}>
      <div class="hd-top">
        <p class="hd-status" role="status">
          <span class="hd-dot" aria-hidden="true" />
          {d?.data_as_of && <span data-as-of>{fill(D.asOf, { date: longDate(d.data_as_of) })}</span>}
          <span>{D.cadence}</span>
          {d?.next_update && <span data-next>{fill(D.next, { date: longDate(d.next_update) })}</span>}
        </p>
        <div class="ar-seg" role="group" aria-label={D.kindLabel}>
          <span class="ar-seg__l" aria-hidden="true">{D.kindLabel}</span>
          <button type="button" aria-pressed={!kind} data-kind-btn="all" onClick={() => setKind('')}>{D.kindAll}</button>
          <button type="button" aria-pressed={kind === 'official_register'} data-kind-btn="official_register" onClick={() => setKind('official_register')}>{D.kindOfficial}</button>
        </div>
      </div>

      <p class="ar-caveat" role="note" data-caveat><strong>{D.caveatTitle}</strong> {D.caveat} <a href={`${AR}/methodology/#not`}>{D.caveatMore} →</a></p>

      <ArState s={s}>
        {d && (
          <div class="hd-kpis" aria-busy={s.loading}>
            <Kpi value={t.systems} label={D.kpis.systems[0]} sub={D.kpis.systems[1]} href={systemsHref({ kind: kq })} />
            <Kpi value={t.countries} label={D.kpis.countries[0]} sub={D.kpis.countries[1]} href={`${AR}/countries/`} />
            <Kpi value={t.official_entries} label={D.kpis.official[0]} sub={fill(D.kpis.official[1], { pct: pctText(t.official_entries, t.systems_all ?? t.systems) })} href={systemsHref({ kind: 'official_register' })} />
            <Kpi value={t.public_bodies} label={D.kpis.bodies[0]} sub={D.kpis.bodies[1]} />
            <Kpi value={t.sources} label={D.kpis.sources[0]} sub={D.kpis.sources[1]} href={`${AR}/sources/`} />
            <Kpi value={inUse} label={D.kpis.inUse[0]} sub={fill(D.kpis.inUse[1], { pct: pctText(inUse ?? 0, N) })} href={systemsHref({ status: 'in_use', kind: kq })} />
          </div>
        )}
      </ArState>
      <p class="ar-kindnote">{kind ? D.kindNoteOfficial : D.kindNote}</p>

      {/* The databases' common header (Dec 2026): date of the data and evidence class of the published entries (Knowledge
          Engine); the counts above are this dashboard's own. Then what the declared systems are used for (policy area,
          public codes only) and policy area by level of government. */}
      <DbSummary id="algorithm-register" compact span={null} />
      {d && <PurposeViz d={d} kq={kq} />}

      <div class="hd-row hd-row--32">
        <section class="hd-panel" aria-labelledby="ar-map">
          <h2 class="hd-h" id="ar-map">{D.mapTitle}</h2>
          <p class="hd-note">{D.mapNote}</p>
          <RegisterMap kind={kind} />
        </section>
        <div class="hd-col">
          {!kind && <section class="hd-panel" aria-labelledby="ar-kind">
            <h2 class="hd-h" id="ar-kind">{D.kindTitle}</h2>
            <p class="hd-note">{D.kindBarNote}</p>
            <ArState s={s}>{d && <Bars items={(d.by_kind ?? []).map((r) => ({ label: kindShort(r.code), title: kindLabel(meta, r.code), n: r.n, href: systemsHref({ kind: r.code }) }))} of={N} />}</ArState>
          </section>}
          <section class="hd-panel" aria-labelledby="ar-status">
            <h2 class="hd-h" id="ar-status">{D.statusTitle}</h2>
            <p class="hd-note">{D.statusNote}</p>
            <ArState s={s}>{d && <Breakdown items={d.by_status} field="status" meta={meta} total={N} filter="status" kind={kq} blankLine={D.notStatedLine} />}</ArState>
          </section>
        </div>
      </div>

      <p class="ar-key" data-key><span><i style={`background:${TEAL}`} aria-hidden="true" />{D.keyOurs}</span><span><i style={`background:${INK}`} aria-hidden="true" />{D.keySource}</span></p>

      <div class="hd-row hd-row--2">
        <section class="hd-panel" aria-labelledby="ar-area">
          <h2 class="hd-h" id="ar-area">{D.areaTitle}</h2>
          <p class="hd-note">{D.areaNote}</p>
          <ArState s={s}>{d && <Breakdown items={d.by_policy_area} field="policy_area" meta={meta} total={N} color={TEAL} filter="policy_area" kind={kq} basis />}</ArState>
        </section>
        {/* Left out while the completeness rule hides the function (the API then sends no by_function). */}
        {(!d || d.by_function) && <section class="hd-panel" aria-labelledby="ar-fn">
          <h2 class="hd-h" id="ar-fn">{D.functionTitle}</h2>
          <p class="hd-note">{D.functionNote}</p>
          <ArState s={s}>{d && <Breakdown items={d.by_function} field="function" meta={meta} total={N} color={TEAL} filter="function" kind={kq} />}</ArState>
        </section>}
      </div>

      <div class="hd-row ar-row--3">
        <section class="hd-panel" aria-labelledby="ar-tech">
          <h2 class="hd-h" id="ar-tech">{D.techTitle}</h2>
          <p class="hd-note">{D.techNote}</p>
          <ArState s={s}>{d && <Breakdown items={d.by_technology} field="technology" meta={meta} total={N} color={TEAL} filter="technology" kind={kq} blankLine={D.notStatedLine} />}</ArState>
        </section>
        {(!d || d.by_role) && <section class="hd-panel" aria-labelledby="ar-role">
          <h2 class="hd-h" id="ar-role">{D.roleTitle}</h2>
          <p class="hd-note">{D.roleNote}</p>
          <ArState s={s}>{d && <Breakdown items={d.by_role} field="automation_level" meta={meta} total={N} color={TEAL} filter="role" kind={kq} blankLine={D.notStatedLine} />}</ArState>
        </section>}
        <section class="hd-panel" aria-labelledby="ar-level">
          <h2 class="hd-h" id="ar-level">{D.levelTitle}</h2>
          <ArState s={s}>{d && <Breakdown items={d.by_level} field="level" meta={meta} total={N} filter="level" kind={kq} blankLine={D.notStatedLine} />}</ArState>
        </section>
      </div>

      <div class="hd-row hd-row--32">
        {(!d || d.by_year) && <section class="hd-panel" aria-labelledby="ar-year">
          <h2 class="hd-h" id="ar-year">{D.yearTitle}</h2>
          <p class="hd-note">{D.yearNote}</p>
          <ArState s={s}>{d && <YearChart data={years} undated={undated} future={future} />}</ArState>
        </section>}
        <section class="hd-panel" aria-labelledby="ar-trans">
          <h2 class="hd-h" id="ar-trans">{D.transTitle}</h2>
          <p class="hd-note">{D.transNote}</p>
          <ArState s={s}>{d && <Transparency t={d.transparency} total={N} />}</ArState>
        </section>
      </div>

      <div class="hd-row hd-row--2">
        <section class="hd-panel" aria-labelledby="ar-top">
          <h2 class="hd-h" id="ar-top">{D.countriesTitle}</h2>
          <p class="hd-note">{D.countriesNote}</p>
          <ArState s={s}>{d && (
            <div class="hd-scroll" tabindex="0" role="group" aria-labelledby="ar-top"><table class="hd-grid">
              <thead><tr><th scope="col">{D.country}</th><th scope="col" class="n">{D.systemsCol}</th><th scope="col" class="n">{D.official}</th><th scope="col">{D.shareCol}</th></tr></thead>
              <tbody>{(d.by_country ?? []).slice(0, 10).map((r) => (
                <tr><th scope="row"><a href={arCountryHref(r.code)}>{flag(r.code) && <span aria-hidden="true">{flag(r.code)} </span>}{countryName(r.code, r.name)}</a></th>
                  <td class="n"><b>{num(r.n)}</b></td><td class="n">{r.official != null ? num(r.official) : ''}</td>
                  <td><span class="hd-cov"><span class="hd-cov__t"><i style={`width:${pct(r.n, N)}%`} /></span><span>{pctText(r.n, N)}%</span></span></td></tr>))}</tbody>
            </table></div>
          )}</ArState>
          <p class="hd-more"><a href={`${AR}/countries/`}>{D.allCountries} →</a></p>
        </section>
        <section class="hd-panel" aria-labelledby="ar-bodies">
          <h2 class="hd-h" id="ar-bodies">{D.bodiesTitle}</h2>
          <p class="hd-note">{D.bodiesNote}</p>
          <ArState s={s}>{d && <Bars wide items={(d.top_bodies ?? []).slice(0, 10).map((r) => ({ label: <>{r.name} <small class="ar-cc">{r.country}</small></>, n: r.n, href: systemsHref({ country: r.country, body: r.name, kind: kq }) }))} />}</ArState>
        </section>
      </div>

      <section class="hd-panel" aria-labelledby="ar-src">
        <h2 class="hd-h" id="ar-src">{D.sourcesTitle}</h2>
        <p class="hd-note">{D.sourcesNote}</p>
        <ArState s={s}>{d && (
          <div class="hd-scroll" tabindex="0" role="group" aria-labelledby="ar-src"><table class="hd-grid ar-grid--wrap">
            <thead><tr><th scope="col">{D.source}</th><th scope="col">{D.kind}</th><th scope="col" class="n">{D.systemsCol}</th></tr></thead>
            <tbody>{(d.top_sources ?? []).slice(0, 10).map((r) => (
              <tr><th scope="row" class="w"><a href={systemsHref({ source: r.id })}>{r.name}</a><span class="ar-sub">{countryName(r.country, cname.get(r.country))}</span></th>
                <td>{kindShort(r.kind)}</td><td class="n"><b>{num(r.n)}</b></td></tr>))}</tbody>
          </table></div>
        )}</ArState>
        <p class="hd-more"><a href={`${AR}/sources/`}>{D.allSources} →</a></p>
      </section>

      <section class="hd-panel" aria-labelledby="ar-chg">
        <h2 class="hd-h" id="ar-chg">{D.changesTitle}</h2>
        <p class="hd-note">{D.changesNote}</p>
        <ArState s={s}>{d && (d.latest_changes?.length ? <div class="ar-chgcols"><ChangeList items={d.latest_changes.slice(0, 6)} meta={meta} /></div> : <p class="hb-empty" data-empty>{D.changesEmpty}</p>)}</ArState>
        <p class="hd-more"><a href={`${AR}/changes/`}>{D.allChanges} →</a></p>
      </section>

      <section class="hd-panel" aria-labelledby="ar-use">
        <div class="hd-use">
          <div>
            <h2 class="hd-h" id="ar-use">{D.useTitle}</h2>
            <p class="hd-note">{D.useNote}</p>
            <p class="hd-note" data-licence><LicenceText text={D.licence} /></p>
            <p class="hd-use__a"><DownloadLink class="hd-btn" data-dataset href={arUrl('/dataset')}>{D.excel}</DownloadLink><DownloadLink class="hd-btn hd-btn--line" data-csv href={arUrl(`/export.csv${kind ? `?kind=${kind}` : ''}`)}>{D.csv}</DownloadLink><DownloadLink class="hd-btn hd-btn--line" data-json href={arUrl(`/export.json${kind ? `?kind=${kind}` : ''}`)}>{AU.download.formats.json}</DownloadLink><DownloadLink class="hd-btn hd-btn--line" data-r href={arUrl(`/export.r.zip${kind ? `?kind=${kind}` : ''}`)}>{AU.download.formats.r}</DownloadLink><a class="hd-btn hd-btn--line" href={`${AR}/methodology/`}>{D.methodology}</a></p>
          </div>
          <div>
            <p class="hd-cite__l">{D.cite}</p>
            <p class="hd-cite">{brandify(fill(D.citation, { date: d?.data_as_of ? longDate(d.data_as_of) : '', ...citationParts(d?.data_as_of, longDate) }))}</p>
            <p class="hb-small hb-muted" style="margin:12px 0 0">{D.caveat}</p>
          </div>
        </div>
      </section>
    </div>
  );
}

// What the declared systems are used for (Dec 2026): a treemap of the public policy-area codes (from the source's own
// category, or checked by a person) and the same codes by level of government. Keyword-rule codes not yet checked and
// entries without a code are counted apart in words, never drawn.
function PurposeViz({ d, kq }) {
  const V = DV.algorithmRegister;
  const areas = (d.by_policy_area ?? []).filter((a) => a.code && a.code !== 'not_coded' && !a.withheld);
  const withheld = (d.by_policy_area ?? []).find((a) => a.withheld)?.n ?? 0, notCoded = (d.by_policy_area ?? []).find((a) => a.code === 'not_coded')?.n ?? 0;
  const levels = (d.by_level ?? []).filter((l) => l.code && l.code !== 'not_stated');
  const cell = new Map((d.area_by_level ?? []).map((c) => [`${c.area}|${c.level}`, c.n]));
  const rows = areas.slice(0, 14).map((a) => ({ code: a.code, label: a.label }));
  const note = <p class="dv-sub dv-sub--small">{dvFill(V.withheld, { n: dvNum(withheld), m: dvNum(notCoded) })}</p>;
  if (!areas.length) return null;
  return (
    <div class="dv-row dv-row--2" style="margin:0">
      <Panel id="ar-tree" title={V.treemap} sub={V.treemapSub} method={V.treemapMethod} foot={note}
        table={{ head: [V.area, DV.chart.count], rows: areas.map((a) => [a.label, a.n]) }}>
        <Treemap items={areas} onPick={(c) => { location.href = systemsHref({ policy_area: c, kind: kq }); }} />
      </Panel>
      {d.area_by_level && <Panel id="ar-heat" title={V.byLevel} sub={V.byLevelSub} method={V.byLevelMethod}
        table={{ head: [V.area, ...levels.map((l) => l.label)], rows: rows.map((r) => [r.label, ...levels.map((l) => cell.get(`${r.code}|${l.code}`) ?? 0)]) }}>
        <Heat rows={rows} cols={levels.map((l) => ({ code: l.code, label: l.label }))} value={(r, c) => cell.get(`${r.code}|${c.code}`) ?? 0} rowHead={V.area}
          onPick={(r, c) => { location.href = systemsHref({ policy_area: r, level: c, kind: kq }); }} />
      </Panel>}
    </div>
  );
}
