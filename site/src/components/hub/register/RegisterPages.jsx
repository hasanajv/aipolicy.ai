// The Algorithm Register's list pages: Countries, one country, Sources, Registers worldwide (landscape and coverage),
// Changes and Methodology. Each reads its own endpoint of /v1/algorithms; tables scroll inside their own container.
import { useEffect, useMemo, useState } from 'preact/hooks';
import '../../../styles/hub-records.css';
import { U, AR, useAr, useArMeta, safeUrl, fill, num, pct, pctText, longDate, readQuery, writeQuery, qs, systemHref, systemsHref, arCountryHref, flag, countryName, enumLabel, kindLabel, kindShort, kindList, isBlank, isUrl, hostOf, ArState } from './lib.jsx';
import { patchQuery, useQuerySync } from '../lib.js';
import { Bars } from './RegisterDashboard.jsx';
import LicenceText from '../../LicenceText.jsx';

const C = U.common;
const list = (d) => (Array.isArray(d) ? d : d?.items ?? []);
const Ext = ({ href, children }) => (safeUrl(href) == null ? <span>{children}</span> : <a href={safeUrl(href)} target="_blank" rel="noopener noreferrer">{children}<span class="visually-hidden"> {C.opensNew}</span></a>);
function Linked({ text, plain = false }) {
  const parts = String(text ?? '').split(/(https?:\/\/[^\s<>"')\]]+)/g);
  // `plain`: the same words without links (inside a <summary>, which must not hold another control).
  return <>{parts.map((p, i) => (i % 2 ? (plain ? hostOf(p) : <Ext href={p.replace(/[.,;]+$/, '')}>{hostOf(p)}</Ext>) : p))}</>;
}
/** A long note from the research files: the first lines, the rest behind "More". Nothing is cut from the text. */
function Clamp({ text, max = 200 }) {
  const t = String(text ?? '');
  if (t.length <= max + 60) return <Linked text={t} />;
  const cut = t.lastIndexOf(' ', max);
  return <details class="ar-clamp"><summary><span class="ar-clamp__lead"><Linked text={t.slice(0, cut)} plain />…</span> <span class="ar-clamp__more">{C.more}</span></summary><p><Linked text={t} /></p></details>;
}
const Scroll = ({ label, children, cls = '' }) => <div class={`ar-tablewrap ${cls}`} tabindex="0" role="group" aria-label={label}>{children}</div>;

// ------------------------------------------------------------------------------------------------ countries
function Countries() {
  const s = useAr('/countries'), X = U.countries;
  const rows = list(s.data).slice().sort((a, b) => b.n - a.n);
  const top = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div class="hd ar">
      <p class="ar-caveat" role="note"><strong>{U.dash.caveatTitle}</strong> {U.dash.caveat}</p>
      <ArState s={s}>
        {s.data && <section class="hd-panel" aria-labelledby="ar-cty">
          <h2 class="hd-h" id="ar-cty">{fill(X.heading, { n: num(rows.length) })}</h2>
          <Scroll label={X.caption}><table class="hd-grid ar-grid" data-countries>
            <caption class="visually-hidden">{X.caption}</caption>
            <thead><tr><th scope="col">{X.cols.country}</th><th scope="col" class="n">{X.cols.n}</th><th scope="col" aria-hidden="true"></th><th scope="col" class="n">{X.cols.official}</th><th scope="col" class="n">{X.cols.national}</th><th scope="col" class="n">{X.cols.regional}</th><th scope="col" class="n">{X.cols.local}</th><th scope="col" class="n">{X.cols.bodies}</th><th scope="col" class="n">{X.cols.sources}</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr data-code={r.code}><th scope="row"><a href={arCountryHref(r.code)}>{flag(r.code) && <span aria-hidden="true">{flag(r.code)} </span>}{countryName(r.code, r.name)}</a></th>
                <td class="n"><b>{num(r.n)}</b></td><td aria-hidden="true"><span class="hd-cov__t ar-cov"><i style={`width:${Math.max(1, (r.n / top) * 100)}%`} /></span></td>
                <td class="n">{num(r.official)}</td><td class="n">{num(r.national)}</td><td class="n">{num(r.regional)}</td><td class="n">{num(r.local)}</td><td class="n">{num(r.bodies)}</td><td class="n">{num(r.sources)}</td></tr>))}</tbody>
          </table></Scroll>
          <p class="ar-rest">{X.note} <a href={`${AR}/landscape/`}>{U.landscape.title} →</a></p>
        </section>}
      </ArState>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ one country
function Country({ code: given = null, initial = null, initialMeta = null } = {}) {
  // A static register-country page (WP-5) gives the code and the answer taken at build time; the template reads ?code=.
  const [code, setCode] = useState(given);
  useEffect(() => { if (!given) setCode((new URLSearchParams(location.search).get('code') ?? '').toUpperCase()); }, []);
  const ok = code && /^[A-Z]{2}$/.test(code);
  const s = useAr(ok ? `/countries/${code}` : null, initial), meta = useArMeta(initialMeta), X = U.country;
  const d = s.data, name = d ? countryName(d.code ?? code, d.name) : '';
  useEffect(() => {
    if (!name) return;
    document.title = `${name} — ${C.titleSuffix}`;
    const h = document.querySelector('.hb-title'); if (h) h.firstChild.textContent = name;
  }, [name]);
  if (code === null) return <p class="hb-muted" role="status">{C.loading}</p>;
  if (!ok) return <p class="hb-empty" data-empty>{X.missing} <a href={`${AR}/countries/`}>{X.toList} →</a></p>;
  if (s.error === 404) return <p class="hb-empty" data-empty>{X.none} <a href={`${AR}/countries/`}>{X.toList} →</a></p>;
  if (!d) return <ArState s={s} />;
  const t = d.totals ?? d, N = t.systems ?? t.n ?? 0;
  const sources = d.sources ?? [], bodies = d.top_bodies ?? d.bodies ?? [], coverage = d.coverage ?? [];
  const bars = (items, field, filter, color) => {
    const rows = (items ?? []).filter((r) => !r.withheld && !isBlank(r.code)).sort((a, b) => b.n - a.n).slice(0, 8);
    const blank = (items ?? []).filter((r) => !r.withheld && isBlank(r.code)).reduce((n, r) => n + r.n, 0);
    const withheld = (items ?? []).filter((r) => r.withheld).reduce((n, r) => n + r.n, 0);   // keyword-rule codes not yet checked by a person: not shown
    return <>{rows.length ? <Bars of={N} color={color} field={field === 'status' ? 'status' : undefined} items={rows.map((r) => ({ label: enumLabel(meta, field, r.code), n: r.n, href: systemsHref({ country: code, [filter]: r.code }) }))} /> : null}
      {blank > 0 && <p class="ar-rest">{fill(field === 'policy_area' || field === 'function' ? U.dash.notCodedLine : U.dash.notStatedLine, { n: num(blank), total: num(N), pct: pctText(blank, N) })}</p>}
      {withheld > 0 && <p class="ar-rest" data-not-checked>{fill(U.dash.notCheckedLine, { n: num(withheld), total: num(N), pct: pctText(withheld, N) })}</p>}</>;
  };
  return (
    <div class="hd ar" data-country={code}>
      <p class="ar-caveat" role="note">{X.caveat}</p>
      <div class="hd-kpis ar-kpis--4">
        <a class="hd-kpi" href={systemsHref({ country: code })}><span class="hd-kpi__n">{num(N)}</span><span class="hd-kpi__l">{X.kpis.n}</span><span class="hd-kpi__s">{U.dash.kpis.systems[1]}</span></a>
        <a class="hd-kpi" href={systemsHref({ country: code, kind: 'official_register' })}><span class="hd-kpi__n">{num(t.official_entries ?? t.official)}</span><span class="hd-kpi__l">{X.kpis.official}</span><span class="hd-kpi__s">{fill(U.dash.kpis.official[1], { pct: pctText(t.official_entries ?? t.official ?? 0, N) })}</span></a>
        <div class="hd-kpi"><span class="hd-kpi__n">{num(t.public_bodies ?? t.bodies)}</span><span class="hd-kpi__l">{X.kpis.bodies}</span><span class="hd-kpi__s">{U.dash.kpis.bodies[1]}</span></div>
        <div class="hd-kpi"><span class="hd-kpi__n">{num(t.sources ?? sources.length)}</span><span class="hd-kpi__l">{X.kpis.sources}</span><span class="hd-kpi__s">{U.dash.kpis.sources[1]}</span></div>
      </div>
      <p class="hd-more" style="margin:0"><a href={systemsHref({ country: code })}>{fill(X.browse, { name })} →</a></p>

      <div class="hd-row hd-row--2">
        <section class="hd-panel" aria-labelledby="ac-area"><h2 class="hd-h" id="ac-area">{X.areaTitle}</h2><p class="hd-note">{U.dash.areaNote}</p>{bars(d.by_policy_area, 'policy_area', 'policy_area', '#008C99')}</section>
        {d.by_function && <section class="hd-panel" aria-labelledby="ac-fn"><h2 class="hd-h" id="ac-fn">{X.functionTitle}</h2><p class="hd-note">{U.dash.functionNote}</p>{bars(d.by_function, 'function', 'function', '#008C99')}</section>}
      </div>
      <div class="hd-row hd-row--2">
        <section class="hd-panel" aria-labelledby="ac-level"><h2 class="hd-h" id="ac-level">{X.levelTitle}</h2>{bars(d.by_level, 'level', 'level')}</section>
        <section class="hd-panel" aria-labelledby="ac-status"><h2 class="hd-h" id="ac-status">{X.statusTitle}</h2><p class="hd-note">{U.dash.statusNote}</p>{bars(d.by_status, 'status', 'status')}</section>
      </div>

      <section class="hd-panel" aria-labelledby="ac-src">
        <h2 class="hd-h" id="ac-src">{X.sourcesTitle}</h2>
        <Scroll label={X.sourcesTitle}><table class="hd-grid ar-grid ar-grid--wrap">
          <thead><tr><th scope="col">{U.sources.cols.name}</th><th scope="col">{U.sources.cols.kind}</th><th scope="col">{U.sources.cols.owner}</th><th scope="col" class="n">{U.sources.cols.entries}</th></tr></thead>
          <tbody>{sources.map((x) => <tr><th scope="row" class="w"><a href={`${AR}/sources/#${encodeURIComponent(x.id)}`}>{x.name}</a></th><td>{kindShort(x.kind)}</td><td class="w">{x.owner}</td><td class="n"><a href={systemsHref({ country: code, source: x.id })}><b>{num(x.entries)}</b></a></td></tr>)}</tbody>
        </table></Scroll>
      </section>

      {!!bodies.length && <section class="hd-panel" aria-labelledby="ac-bodies">
        <h2 class="hd-h" id="ac-bodies">{X.bodiesTitle}</h2><p class="hd-note">{U.dash.bodiesNote}</p>
        <Bars wide items={bodies.slice(0, 12).map((r) => ({ label: r.name, n: r.n, href: systemsHref({ country: code, body: r.name }) }))} />
      </section>}

      {!!coverage.length && <section class="hd-panel" aria-labelledby="ac-cov">
        <h2 class="hd-h" id="ac-cov">{X.coverageTitle}</h2><p class="hd-note">{X.coverageNote}</p>
        <CoverageTable rows={coverage} />
      </section>}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ sources
const refreshOf = (x) => x.refresh_mode ?? 'none';
function Sources() {
  const s = useAr('/sources'), meta = useArMeta(), X = U.sources;
  const all = list(s.data);
  const inn = all.filter((x) => x.ingested).sort((a, b) => (b.entries ?? 0) - (a.entries ?? 0));
  const out = all.filter((x) => !inn.includes(x));
  useEffect(() => { if (s.data && location.hash) { const el = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('is-target'); el.querySelector('details')?.setAttribute('open', ''); } } }, [s.data]);
  const Details = ({ x }) => (
    <details class="ar-srcmore"><summary>{X.details}</summary>
      <dl>
        <div><dt>{X.cols.licence}</dt><dd>{x.licence ? <Linked text={x.licence} /> : C.notStated}</dd></div>
        <div><dt>{X.cols.mandate}</dt><dd>{x.mandate ? <Linked text={x.mandate} /> : X.noMandate}</dd></div>
      </dl>
    </details>
  );
  return (
    <div class="hd ar">
      <ArState s={s}>{s.data && <>
        <p class="hd-status" role="status" data-summary><span class="hd-dot" aria-hidden="true" /><span>{fill(X.summary, { n: num(inn.length), m: num(out.length) })}</span></p>
        <section class="hd-panel" aria-labelledby="as-in">
          <h2 class="hd-h" id="as-in">{X.inTitle}</h2><p class="hd-note">{X.inNote}</p>
          <Scroll label={X.caption}><table class="hd-grid ar-grid ar-grid--wrap ar-srctable" data-sources="in">
            <caption class="visually-hidden">{X.caption}</caption>
            <thead><tr><th scope="col">{X.cols.name}</th><th scope="col">{X.cols.kind}</th><th scope="col">{X.cols.country}</th><th scope="col" class="n">{X.cols.entries}</th><th scope="col">{X.cols.refresh}</th><th scope="col">{X.cols.last}</th></tr></thead>
            <tbody>{inn.map((x) => {
              const mode = refreshOf(x);
              return <tr id={x.id} data-source={x.id} data-kind={x.kind}>
                <th scope="row" class="w">
                  {isUrl(x.url) ? <Ext href={x.url}>{x.name}</Ext> : x.name}
                  <span class="ar-sub">{X.cols.owner}: {x.owner ?? C.notStated}</span>
                  <Details x={x} />
                </th>
                <td><span class={`ar-kindbadge ar-kindbadge--${x.kind === 'official_register' ? 'official' : 'other'}`} title={kindLabel(meta, x.kind)}>{kindShort(x.kind)}</span></td>
                <td>{flag(x.country) && <span aria-hidden="true">{flag(x.country)} </span>}{x.country_name ?? x.country}</td>
                <td class="n"><a href={systemsHref({ source: x.id })} title={X.browse}><b>{num(x.entries)}</b></a>{x.entries_in_source != null && x.entries_in_source !== x.entries && <span class="ar-sub">{X.cols.inSource}: {num(x.entries_in_source)}</span>}</td>
                <td><span class={`ar-refresh ar-refresh--${mode}`}>{X.refresh[mode] ?? mode}</span></td>
                <td class="ar-mono">{x.last_refreshed ?? x.retrieved_at ? <time datetime={x.last_refreshed ?? x.retrieved_at}>{longDate(x.last_refreshed ?? x.retrieved_at)}</time> : C.notStated}{X.lastStatus[x.last_refresh_status] ? <span class={`ar-sub${x.last_refresh_status === 'failed' ? ' ar-sub--warn' : ''}`}>{X.lastStatus[x.last_refresh_status]}</span> : null}</td>
              </tr>;
            })}</tbody>
          </table></Scroll>
          <p class="ar-rest">{X.refreshDef}</p>
        </section>

        <section class="hd-panel" aria-labelledby="as-out">
          <h2 class="hd-h" id="as-out">{X.outTitle}</h2><p class="hd-note">{X.outNote}</p>
          {out.length ? <Scroll label={X.captionOut}><table class="hd-grid ar-grid ar-grid--wrap ar-srctable" data-sources="out">
            <caption class="visually-hidden">{X.captionOut}</caption>
            <thead><tr><th scope="col">{X.cols.name}</th><th scope="col">{X.cols.country}</th><th scope="col" class="n">{X.cols.inSource}</th><th scope="col">{X.cols.reason}</th></tr></thead>
            <tbody>{out.map((x) => <tr id={x.id} data-source={x.id}>
              <th scope="row" class="w">{isUrl(x.url) ? <Ext href={x.url}>{x.name}</Ext> : x.name}<span class="ar-sub">{X.cols.owner}: {x.owner ?? C.notStated}</span><Details x={x} /></th>
              <td class="w">{x.country_name ?? x.country}</td>
              <td class="n">{x.entries_in_source != null ? num(x.entries_in_source) : ''}</td>
              <td class="w ar-reason">{x.not_ingested_reason ? <Clamp text={x.not_ingested_reason} /> : C.notStated}</td>
            </tr>)}</tbody>
          </table></Scroll> : <p class="hb-empty">{X.outNone}</p>}
        </section>
      </>}</ArState>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ landscape + coverage
const L = U.landscape;
const RESULT_TONE = { ingested: 'in', official_register_ingested: 'in', partially_ingested: 'in', found_not_ingested: 'found', register_found_not_ingested: 'found', none_found: 'none', no_register_found: 'none', not_checked: 'unchecked' };
const resultOf = (r) => r.result ?? r.status;
const resultLabel = (r, meta) => r.result_label ?? L.status[resultOf(r)] ?? meta?.enums?.coverage_status?.[resultOf(r)] ?? String(resultOf(r) ?? '').replace(/_/g, ' ');
function CoverageTable({ rows, meta }) {
  return (
    <Scroll label={L.covCaption} cls={rows.length > 12 ? 'ar-tablewrap--tall' : ''}><table class="hd-grid ar-grid ar-grid--wrap" data-coverage>
      <caption class="visually-hidden">{L.covCaption}</caption>
      <thead><tr><th scope="col">{L.covCols.unit}</th><th scope="col">{L.covCols.result}</th><th scope="col">{L.covCols.register}</th><th scope="col" class="n">{L.covCols.entries}</th></tr></thead>
      <tbody>{rows.map((r) => (
        <tr data-result={resultOf(r)}>
          <th scope="row" class="w">{r.unit && r.unit !== r.country ? <>{r.unit}<span class="ar-sub">{/^[A-Z]{2}$/.test(r.country ?? '') ? countryName(r.country) : r.country}{r.level ? ` · ${r.level}` : ''}</span></> : <>{/^[A-Z]{2}$/.test(r.country ?? '') ? countryName(r.country) : r.country}{r.level ? <span class="ar-sub">{r.level}</span> : null}</>}</th>
          <td><span class={`ar-result ar-result--${RESULT_TONE[resultOf(r)] ?? 'other'}`}><i aria-hidden="true" />{resultLabel(r, meta)}</span></td>
          <td class="w">{r.register_name ? (isUrl(r.url) ? <Ext href={r.url}>{r.register_name}</Ext> : r.register_name) : isUrl(r.url) ? <Ext href={r.url}>{hostOf(r.url)}</Ext> : ''}</td>
          <td class="n">{r.entries != null ? num(r.entries) : ''}</td>
        </tr>))}</tbody>
    </table></Scroll>
  );
}
function Landscape() {
  const a = useAr('/landscape'), b = useAr('/coverage'), meta = useArMeta();
  const [res, setResState] = useState(''), [q, setQState] = useState('');
  // The coverage filter is kept in the address (?result=&place=), like the filters of the other list pages.
  useQuerySync(() => { const u = readQuery(); setResState(u.result ?? ''); setQState(u.place ?? ''); });
  const setRes = (v) => { setResState(v); patchQuery({ result: v }, { push: true }); };
  const setQ = (v) => { setQState(v); patchQuery({ place: v.trim() }); };
  const regs = list(a.data).slice().sort((x, y) => String(x.country).localeCompare(String(y.country)) || String(x.name).localeCompare(String(y.name)));
  const cov = list(b.data);
  const results = useMemo(() => { const m = new Map(); for (const r of cov) m.set(resultOf(r), (m.get(resultOf(r)) ?? 0) + 1); return [...m]; }, [b.data]);
  const shown = cov.filter((r) => (!res || resultOf(r) === res) && (!q || `${r.unit ?? ''} ${r.country ?? ''} ${r.register_name ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div class="hd ar">
      <section class="hd-panel" aria-labelledby="al-cov">
        <h2 class="hd-h" id="al-cov">{L.covTitle}</h2><p class="hd-note">{L.covNote}</p>
        <ArState s={b}>{b.data && <>
          <ul class="ar-resultsum" data-result-summary>{results.map(([k, n]) => <li><span class={`ar-result ar-result--${RESULT_TONE[k] ?? 'other'}`}><i aria-hidden="true" />{resultLabel({ result: k }, meta)}</span> <b>{num(n)}</b></li>)}</ul>
          <div class="ar-filterrow">
            <label class="rx-field"><span>{L.filterResult}</span><select value={res} data-filter-result onChange={(e) => setRes(e.currentTarget.value)}><option value="">{C.all}</option>{results.map(([k]) => <option value={k}>{resultLabel({ result: k }, meta)}</option>)}</select></label>
            <label class="rx-field ar-filterrow__q"><span>{L.filterCountry}</span><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
            <p class="rx-count" role="status"><b>{num(shown.length)}</b> / {num(cov.length)}</p>
          </div>
          {shown.length ? <CoverageTable rows={shown} meta={meta} /> : <p class="hb-empty">{L.empty}</p>}
        </>}</ArState>
      </section>

      <section class="hd-panel" aria-labelledby="al-reg">
        <h2 class="hd-h" id="al-reg">{L.regTitle}</h2><p class="hd-note">{L.regNote}</p>
        <ArState s={a} empty={a.data && !regs.length} emptyText={L.empty}>{a.data && (
          <Scroll label={L.caption}><table class="hd-grid ar-grid ar-grid--wrap" data-landscape>
            <caption class="visually-hidden">{L.caption}</caption>
            <thead><tr><th scope="col">{L.cols.name}</th><th scope="col">{L.cols.country}</th><th scope="col">{L.cols.status}</th><th scope="col">{L.cols.started}</th><th scope="col">{L.cols.mandatory}</th><th scope="col" class="n">{L.cols.entries}</th><th scope="col">{L.cols.notes}</th></tr></thead>
            <tbody>{regs.map((r) => (
              <tr>
                <th scope="row" class="w">{isUrl(r.url) ? <Ext href={r.url}>{r.name}</Ext> : r.name}<span class="ar-sub">{r.owner}{r.level ? ` · ${r.level}` : ''}</span>{isUrl(r.evidence_url) && r.evidence_url !== r.url && <span class="ar-sub"><Ext href={r.evidence_url}>{L.evidence}: {hostOf(r.evidence_url)}</Ext></span>}</th>
                <td>{/^[A-Z]{2}$/.test(r.country ?? '') ? countryName(r.country, r.country_name) : r.country}</td>
                <td>{r.status ? (L.status[r.status] ?? String(r.status).replace(/_/g, ' ')) : C.notStated}</td>
                <td class="ar-mono">{r.year_started ?? ''}</td>
                <td>{r.mandatory_or_voluntary ?? ''}</td>
                <td class="n">{r.approx_entries != null ? (typeof r.approx_entries === 'number' ? num(r.approx_entries) : r.approx_entries) : ''}</td>
                <td class="w ar-notes">{r.notes ? <details class="ar-srcmore"><summary>{L.cols.notes}</summary><p><Linked text={r.notes} /></p>{r.legal_or_policy_mandate && <p><strong>{L.cols.mandate}:</strong> <Linked text={r.legal_or_policy_mandate} /></p>}</details> : r.legal_or_policy_mandate ? <details class="ar-srcmore"><summary>{L.cols.mandate}</summary><p><Linked text={r.legal_or_policy_mandate} /></p></details> : ''}</td>
              </tr>))}</tbody>
          </table></Scroll>
        )}</ArState>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ changes
function Changes() {
  const X = U.changes, meta = useArMeta();
  const [f, setF] = useState({ snapshot: '', type: '', country: '', page: 1 });
  const [ready, setReady] = useState(false);
  useEffect(() => { const q = readQuery(); setF({ snapshot: q.snapshot ?? '', type: ['new', 'changed', 'withdrawn'].includes(q.type) ? q.type : '', country: q.country ?? '', page: Math.max(1, Number(q.page) || 1) }); setReady(true); }, []);
  const set = (p) => { const n = { ...f, page: 1, ...p }; setF(n); writeQuery({ ...n, page: n.page > 1 ? n.page : '' }); };
  const s = useAr(ready ? `/changes${qs({ snapshot: f.snapshot, type: f.type, country: f.country, page: f.page > 1 ? f.page : '' })}` : null);
  const countries = useAr('/countries');
  const d = s.data, snaps = (d?.snapshots ?? []).map((x) => (typeof x === 'string' ? { id: x } : x));
  const items = d?.items ?? [];
  const pages = d?.total && d?.pageSize ? Math.ceil(d.total / d.pageSize) : 1;
  const baselineOnly = !f.snapshot && !f.type && !f.country && d?.total === 0;
  const fieldName = (k) => meta?.fields?.[k] ?? U.system.facts[k] ?? U.system.derived[k] ?? String(k).replace(/_/g, ' ');
  return (
    <div class="hd ar">
      <ArState s={s}>{d && <>
        {baselineOnly && <p class="ar-caveat" role="note" data-baseline>{snaps.length ? fill(X.first, { date: longDate(snaps[snaps.length - 1].data_as_of ?? snaps[snaps.length - 1].id) }) : X.noneYet}</p>}
        <ul class="ar-typekey">{Object.entries(X.types).map(([k, l]) => <li><span class={`ar-chg ar-chg--${k}`}>{l}</span> {X.typeNotes[k]}</li>)}</ul>
        <div class="rx-bar ar-chgbar">
          <label class="rx-field"><span>{X.snapshot}</span><select value={f.snapshot} onChange={(e) => set({ snapshot: e.currentTarget.value })}><option value="">{C.all}</option>{snaps.map((x) => <option value={x.id}>{/^\d{4}-\d{2}$/.test(x.id) ? longDate(x.id) : x.id}</option>)}</select></label>
          <label class="rx-field"><span>{X.type}</span><select value={f.type} data-filter-type onChange={(e) => set({ type: e.currentTarget.value })}><option value="">{C.all}</option>{Object.entries(X.types).map(([k, l]) => <option value={k}>{l}</option>)}</select></label>
          <label class="rx-field"><span>{X.country}</span><select value={f.country} onChange={(e) => set({ country: e.currentTarget.value })}><option value="">{C.all}</option>{list(countries.data).slice().sort((a, b) => countryName(a.code, a.name).localeCompare(countryName(b.code, b.name))).map((c) => <option value={c.code}>{countryName(c.code, c.name)}</option>)}</select></label>
          {d.total != null && <p class="rx-count" role="status" data-count={d.total}><b>{fill(X.total, { n: num(d.total) })}</b></p>}
        </div>
        {items.length ? <div class="rx-tablewrap"><Scroll label={X.caption}><table class="hd-grid ar-grid ar-grid--wrap ar-chgtable" data-changes>
          <caption class="visually-hidden">{X.caption}</caption>
          <thead><tr><th scope="col">{X.cols.change}</th><th scope="col">{X.cols.system}</th><th scope="col">{X.cols.country}</th><th scope="col">{X.cols.snapshot}</th><th scope="col">{X.cols.fields}</th></tr></thead>
          <tbody>{items.map((x) => (
            <tr data-change={x.change}>
              <td><span class={`ar-chg ar-chg--${x.change}`}>{X.types[x.change] ?? x.change}</span></td>
              <th scope="row" class="w"><a href={systemHref(x.id)}>{x.name}</a><span class="ar-sub">{x.public_body}</span></th>
              <td>{flag(x.country) && <span aria-hidden="true">{flag(x.country)} </span>}{countryName(x.country, x.country_name)}</td>
              <td class="ar-mono">{longDate(x.snapshot)}</td>
              <td class="w">{(x.fields ?? []).map((y) => (typeof y === 'string' ? fieldName(y) : y.label ?? fieldName(y.field))).join(', ')}</td>
            </tr>))}</tbody>
        </table></Scroll></div> : <p class="hb-empty" data-empty>{X.none}</p>}
        {pages > 1 && <nav class="hb-pager" aria-label="Pages">
          <button type="button" class="hb-btn hb-btn--ghost" disabled={f.page <= 1} onClick={() => set({ page: f.page - 1 })}>← {U.explorer.previous}</button>
          <span>{fill(U.explorer.page, { n: num(f.page), m: num(pages) })}</span>
          <button type="button" class="hb-btn hb-btn--ghost" disabled={f.page >= pages} onClick={() => set({ page: f.page + 1 })}>{U.explorer.next} →</button>
        </nav>}
      </>}</ArState>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ methodology
function Methodology() {
  const M = U.methodology, meta = useArMeta(), dash = useAr('/dashboard'), api = useAr('/methodology');
  const counts = new Map((dash.data?.by_kind ?? []).map((r) => [r.code, r.n]));
  const codebook = Array.isArray(api.data?.codebook) && api.data.codebook.length ? api.data.codebook.map((r) => (Array.isArray(r) ? r : [r.column ?? r.field ?? r.name, r.meaning ?? r.definition, r.kind ?? r.origin])) : M.codebook;
  const t = dash.data?.totals;
  return (
    <div class="ar-method">
      <nav class="ar-toc" aria-label={M.contents}>
        <p class="hd-cite__l">{M.contents}</p>
        <ol>{M.sections.map((x) => <li><a href={`#${x.id}`}>{x.title}</a></li>)}</ol>
        <p class="hd-cite__l" style="margin-top:18px">{M.related}</p>
        <ul>{M.relatedLinks.map(([href, label]) => <li><a href={`${AR}/${href}`}>{label} →</a></li>)}</ul>
      </nav>
      <div class="ar-method__body">
        <p class="ar-caveat" role="note" data-caveat><strong>{U.dash.caveatTitle}</strong> {U.dash.caveat}</p>
        {t && <p class="hd-status" data-live><span class="hd-dot" aria-hidden="true" /><span>{M.liveTitle}: {fill(C.systems, { n: num(t.systems) })} · {num(t.countries)} {U.dash.kpis.countries[0].toLowerCase()} · {num(t.sources)} {U.dash.kpis.sources[0].toLowerCase()}</span>{dash.data.data_as_of && <span>{fill(U.dash.asOf, { date: longDate(dash.data.data_as_of) })}</span>}</p>}
        {M.sections.map((x) => (
          <section class="hd-panel" id={x.id} aria-labelledby={`${x.id}-h`}>
            <h2 class="hd-h" id={`${x.id}-h`}>{x.title}</h2>
            <div class="hb-prose">{x.body.map((p) => <p><LicenceText text={p} /></p>)}</div>
            {x.kinds && <Scroll label={M.kindsCaption}><table class="hd-grid ar-grid ar-grid--wrap" data-kinds style="margin-top:14px">
              <caption class="visually-hidden">{M.kindsCaption}</caption>
              <thead><tr><th scope="col">{M.kindCol}</th><th scope="col">{M.defCol}</th><th scope="col" class="n">{M.countCol}</th></tr></thead>
              <tbody>{kindList(meta).map((k) => <tr data-kind={k.code}><th scope="row" class="w">{k.label}</th><td class="w">{k.definition}</td><td class="n">{counts.has(k.code) ? <a href={systemsHref({ kind: k.code })}>{num(counts.get(k.code))}</a> : ''}</td></tr>)}</tbody>
            </table></Scroll>}
            {x.codebook && <details class="hd-table ar-codebook"><summary>{M.codebookTitle}</summary>
              <Scroll label={M.codebookCaption}><table class="hd-grid ar-grid ar-grid--wrap" data-codebook>
                <caption class="visually-hidden">{M.codebookCaption}</caption>
                <thead><tr>{M.codebookCols.map((h) => <th scope="col">{h}</th>)}</tr></thead>
                <tbody>{codebook.map(([a, b, c]) => <tr><th scope="row" class="w">{a}</th><td class="w">{b}</td><td>{M.origin[c] ?? c}</td></tr>)}</tbody>
              </table></Scroll>
            </details>}
          </section>
        ))}
      </div>
    </div>
  );
}

const VIEWS = { countries: Countries, country: Country, sources: Sources, landscape: Landscape, changes: Changes, methodology: Methodology };
export default function RegisterPages({ view, ...props }) { const V = VIEWS[view]; return V ? <V {...props} /> : null; }
