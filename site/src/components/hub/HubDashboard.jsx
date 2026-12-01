// The Intelligence Hub's front page: a dashboard read live from the public API (/v1/intel/stats and /dashboard).
// Headline figures, the world map, the legal pipeline, adoption by year, regions, instrument types, themes, the most
// documented jurisdictions, evidence quality, latest developments and the monthly update cycle. Counts only: no scores.
import { T, HUB, useApi, useMeta, fill, num, countryHref, recordHref, apiUrl, flagOf } from './lib.js';
import { VerifyBadge } from './ui.jsx';
import COUNTRIES from '../../data/hub-countries.json';
import { State, VerifyBreakdown, VerifyLegend } from './ui.jsx';
import WorldMap from './WorldMap.jsx';
import DbSummary from '../dbviz/Summary.jsx';
import { StackRows } from '../dbviz/Charts.jsx';
import { W as DV } from '../dbviz/lib.js';
import Changes from './Changes.jsx';
import DownloadLink from '../account/DownloadLink.jsx';
import AU from '../../content/account/ui.json';
import LicenceText, { citationParts } from '../LicenceText.jsx';
import { brandify } from '../Brand.jsx';

const D = T.dash, L = T.landing;
const SERIES = [['law', '#008C99'], ['draft', '#B23B2E'], ['policy', '#B8801F'], ['other', '#5A68B0']];   // validated categorical order (dataviz validator)
const STAGE_COLOR = { pre: '#B8801F', adopted: '#5A68B0', applies: '#008C99', ended: '#8A8F98' };
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);

function Kpi({ value, of, label, sub, href }) {
  return (
    <a class="hd-kpi" href={href}>
      <span class="hd-kpi__n">{num(value)}{of != null && <small> / {num(of)}</small>}</span>
      <span class="hd-kpi__l">{label}</span>
      <span class="hd-kpi__s">{sub}</span>
    </a>
  );
}

/** Horizontal bars with the value at the end of each bar; the label is always text, never colour alone. */
function Bars({ items, max, color = '#161A22', unit }) {
  const top = max ?? Math.max(1, ...items.map((x) => x.n));
  return (
    <ul class="hd-bars">
      {items.map((x) => (
        <li>
          <span class="hd-bars__l">{x.href ? <a href={x.href}>{x.label}</a> : x.label}</span>
          <span class="hd-bars__t" title={x.title}><i style={`width:${Math.max(1.5, (x.n / top) * 100)}%;background:${x.color ?? color}`} /></span>
          <span class="hd-bars__v">{num(x.n)}{unit && x.sub != null ? <small> {x.sub}</small> : null}</span>
        </li>
      ))}
    </ul>
  );
}

/** Stacked columns, one per year. One axis; totals labelled on every column; the table underneath holds every number. */
function YearChart({ data }) {
  const items = data.items, W = 720, H = 300, padL = 34, padB = 30, padT = 18;
  const tot = (r) => SERIES.reduce((n, [k]) => n + r[k], 0);
  const max = Math.max(1, ...items.map(tot)), nice = Math.ceil(max / 20) * 20;
  const bw = (W - padL - 8) / items.length, y = (v) => H - padB - (v / nice) * (H - padB - padT);
  const now = String(new Date().getUTCFullYear());
  const all = items.reduce((n, r) => n + tot(r), 0), recentFrom = String(Number(now) - 2), recent = items.filter((r) => r.year >= recentFrom).reduce((n, r) => n + tot(r), 0);
  return (
    <figure class="hd-fig">
      <ul class="hd-legend">{SERIES.map(([k, c]) => <li><i style={`background:${c}`} />{data.series[k]}</li>)}</ul>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${D.yearTitle}: ${items.map((r) => `${r.year} ${tot(r)}`).join(', ')}`}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <g><line x1={padL} x2={W} y1={y(nice * f)} y2={y(nice * f)} stroke="#E4DFD2" /><text x={padL - 6} y={y(nice * f) + 4} text-anchor="end" class="hd-axis">{Math.round(nice * f)}</text></g>)}
        {items.map((r, i) => {
          let acc = 0; const x = padL + i * bw + bw * 0.18, w = bw * 0.64;
          return (
            <g>
              {SERIES.map(([k, c]) => { const v = r[k]; if (!v) return null; const y1 = y(acc + v), h = y(acc) - y1; acc += v;
                return <rect x={x} y={y1 + 1} width={w} height={Math.max(0, h - 1)} fill={c}><title>{`${r.year} · ${data.series[k]}: ${v}`}</title></rect>; })}
              <text x={x + w / 2} y={y(tot(r)) - 6} text-anchor="middle" class="hd-val">{tot(r)}</text>
              <text x={x + w / 2} y={H - 10} text-anchor="middle" class="hd-axis">{r.year === now ? `${r.year}*` : r.year}</text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <p class="hd-insight">{fill(D.yearInsight, { n: num(recent), total: num(all), pct: pct(recent, all), from: recentFrom })}</p>
        <p class="hb-small hb-muted">* {fill(D.yearToDate, { year: now })}. {fill(D.yearLeftOut, { before: num(data.before), from: data.from, undated: num(data.undated) })} {data.definition}</p>
        <details class="hd-table"><summary>{D.table}</summary>
          <div class="hd-scroll"><table><thead><tr><th>{D.year}</th>{SERIES.map(([k]) => <th>{data.series[k]}</th>)}<th>{D.total}</th></tr></thead>
            <tbody>{items.map((r) => <tr><th scope="row">{r.year}</th>{SERIES.map(([k]) => <td>{r[k]}</td>)}<td><b>{tot(r)}</b></td></tr>)}</tbody></table></div>
        </details>
      </figcaption>
    </figure>
  );
}

/** Type a jurisdiction's name and go straight to its profile (a plain list of names; no figures involved). */
function Jump() {
  const go = (e) => { const v = e.currentTarget.value.trim().toLowerCase(); const c = COUNTRIES.find((x) => x.name.toLowerCase() === v); if (c) location.href = countryHref(c.slug); };
  return (
    <label class="hd-jump"><span>{D.jump}</span>
      <input type="search" list="hd-countries" placeholder={D.jumpPlaceholder} onInput={go} onChange={go} autocomplete="off" />
      <datalist id="hd-countries">{COUNTRIES.map((c) => <option value={c.name} />)}</datalist>
    </label>
  );
}

const shortDay = (v) => { if (!v) return ''; const m = String(v).match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/); if (!m) return v;
  return m[3] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : m[2] ? new Date(Date.UTC(+m[1], +m[2] - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : m[1]; };

function News({ items }) {
  return (
    <ul class="hd-news">{items.map((x) => (
      <li>
        <span class="hd-news__m"><span>{x.event_on ? shortDay(x.event_on) : fill(D.recorded, { date: shortDay(x.published_on) })}</span><span>{x.category_label}</span></span>
        {x.record_id ? <a href={recordHref(x.record_id)}>{x.headline}</a> : <a href={x.source_url}>{x.headline}</a>}
        <span class="hd-news__c">{flagOf(x.country) && <span aria-hidden="true">{flagOf(x.country)} </span>}{x.country_name ?? 'International'}{x.record_verification_label ? ` · ${x.record_verification_label}` : ''}</span>
      </li>))}
    </ul>
  );
}

function Schedule({ sch }) {
  return (
    <section class="hd-update" aria-labelledby="hd-update">
      <div class="hd-update__head">
        <h2 class="hb-h2" id="hd-update">{D.updateTitle}</h2>
        <p class="hb-sub">{D.updateLede}</p>
      </div>
      <ol class="hd-steps">{D.steps.map(([n, title, text]) => <li><span class="hd-steps__n">{n}</span><strong>{title}</strong><p>{text}</p></li>)}</ol>
      {sch && (
        <dl class="hd-sched">
          <div><dt>{D.nextRun}</dt><dd>{sch.enabled && sch.next_run_at ? `${day(sch.next_run_at)}, 00:00 UTC` : D.scheduleOff}</dd></div>
          <div><dt>{D.lastRun}</dt><dd>{sch.last_run?.finished_at ? day(sch.last_run.finished_at) : D.noRunYet}</dd></div>
        </dl>
      )}
      {sch && !sch.last_run && <p class="hd-sched__note">{D.scheduleNote}</p>}
    </section>
  );
}

export default function HubDashboard({ app = false }) {
  const s = useApi('/stats'), t = useApi('/dashboard'), feed = useApi('/developments?verified=1&limit=6'), meta = useMeta();
  // The public monthly workbook (Excel) is offered once a monthly run has published one.
  const wb = useApi('/dataset');
  const laws = useApi('/records?kind=legal&status=in_force,partially_applicable,fully_applicable&ai=ai_specific');
  const d = s.data, x = t.data, I = d?.indicators;
  return (
    <div class={app ? 'hd hd--app' : 'hd'}>
      <div class="hd-top">
        <p class="hd-status" role="status">
          <span class="hd-dot" aria-hidden="true" />
          {d && <span>{fill(D.asOf, { date: day(d.generated_at) })}</span>}
          <span>{D.cadence}</span>
          {x?.schedule?.next_run_at && <span>{fill(D.next, { date: day(x.schedule.next_run_at) })}</span>}
        </p>
        <Jump />
      </div>

      <State s={s}>
        {d && (
          <>
            {d.empty && <p class="hb-empty" data-empty style="margin-bottom:14px"><strong>{L.emptyTitle}</strong> {L.emptyText}</p>}
            <div class="hd-kpis">
              <Kpi value={I.jurisdictions.value} of={I.jurisdictions.of} label={D.kpis.jurisdictions[0]} sub={fill(D.kpis.jurisdictions[1], { n: num(I.jurisdictions.of) })} href={`${HUB}/countries/`} />
              <Kpi value={d.records} label={D.kpis.records[0]} sub={D.kpis.records[1]} href={`${HUB}/regulations/`} />
              <Kpi value={I.laws_in_force.value} label={D.kpis.laws[0]} sub={fill(D.kpis.laws[1], { n: num(I.laws_in_force.of) })} href={`${HUB}/regulations/?status=in_force`} />
              <Kpi value={I.drafts.value} label={D.kpis.drafts[0]} sub={fill(D.kpis.drafts[1], { n: num(I.drafts.of) })} href={`${HUB}/regulations/?status=drafted,introduced,under_review,under_consultation,announced`} />
              <Kpi value={I.strategies.value} label={D.kpis.strategies[0]} sub={fill(D.kpis.strategies[1], { n: num(I.strategies.of) })} href={`${HUB}/policies/`} />
              <Kpi value={I.institutions.value} label={D.kpis.institutions[0]} sub={D.kpis.institutions[1]} href={`${HUB}/institutions/`} />
            </div>
          </>
        )}
      </State>

      {/* The databases' common header (Dec 2026): the span of the records' dates, the date of the data and the evidence
          class of the published records (Knowledge Engine); the counts above are this dashboard's own. */}
      <DbSummary id="law-and-standards" compact span={x ? { from: x.by_year.items[0] ? String(x.by_year.from) : null, to: x.by_year.items.at(-1)?.year ?? null, undated: x.by_year.undated, earlier: x.by_year.before } : undefined}
        evidenceNote={DV.lawAndStandards.evidenceNote} />

      <div class="hd-row hd-row--32">
        <section class="hd-panel" aria-labelledby="hd-map">
          <h2 class="hd-h" id="hd-map">{D.mapTitle}</h2>
          <p class="hd-note">{D.mapNote}</p>
          <WorldMap />
        </section>
        <section class="hd-panel" aria-labelledby="hd-dev">
          <h2 class="hd-h" id="hd-dev">{D.latestTitle}</h2>
          <State s={feed}>{feed.data && (feed.data.items.length ? <News items={feed.data.items} /> : <p class="hb-empty" data-empty>{D.latestEmpty}</p>)}</State>
          <p class="hd-more"><a href={`${HUB}/developments/`}>{D.allDevelopments} →</a></p>
        </section>
      </div>

      <div class="hd-row hd-row--32">
        <section class="hd-panel" aria-labelledby="hd-year">
          <h2 class="hd-h" id="hd-year">{D.yearTitle}</h2>
          <p class="hd-note">{D.yearNote}</p>
          <State s={t}>{x && <YearChart data={x.by_year} />}</State>
        </section>
        <div class="hd-col">
          <section class="hd-panel" aria-labelledby="hd-pipe">
            <h2 class="hd-h" id="hd-pipe">{D.pipeTitle}</h2>
            <State s={t}>{x && <>
              <p class="hd-note">{fill(D.pipeNote, { n: num(x.legal_pipeline.total) })}</p>
              <Bars items={x.legal_pipeline.stages.map((g) => ({ label: g.label, n: g.n, color: STAGE_COLOR[g.code], title: g.definition }))} />
            </>}</State>
          </section>
          <section class="hd-panel" aria-labelledby="hd-bind">
            <h2 class="hd-h" id="hd-bind">{D.bindTitle}</h2>
            <State s={t}>{x && <>
              <p class="hd-note">{D.bindNote}</p>
              <div class="hd-split" role="img" aria-label={`${D.binding}: ${x.binding.binding}; ${D.nonBinding}: ${x.binding.non_binding}`}>
                <i style={`flex:${x.binding.binding} 0 0;background:#161A22`} /><i style={`flex:${x.binding.non_binding} 0 0;background:#C9C2B2`} />
              </div>
              <p class="hd-split__k"><span><b>{num(x.binding.binding)}</b> {D.binding} ({pct(x.binding.binding, x.binding.total)}%)</span><span><b>{num(x.binding.non_binding)}</b> {D.nonBinding} ({pct(x.binding.non_binding, x.binding.total)}%)</span></p>
            </>}</State>
          </section>
        </div>
      </div>

      <section class="hd-panel" aria-labelledby="hd-laws">
        <h2 class="hd-h" id="hd-laws">{D.lawsTitle}</h2>
        <p class="hd-note">{D.lawsNote}</p>
        <State s={laws}>{laws.data && (
          <div class="hd-scroll"><table class="hd-grid">
            <thead><tr><th>{D.instrument}</th><th>{D.jurisdiction}</th><th>{D.inForce}</th><th>{D.adopted}</th><th>{D.evidence}</th></tr></thead>
            <tbody>{laws.data.items.slice(0, 8).map((r) => (
              <tr><th scope="row" class="w" style="white-space:normal"><a href={recordHref(r.id)}>{r.title}</a></th>
                <td><a href={countryHref(r.country_slug)}>{flagOf(r.country) && <span aria-hidden="true">{flagOf(r.country)} </span>}{r.country_name}</a></td>
                <td>{shortDay(r.in_force_on) || '—'}</td><td>{shortDay(r.adopted_on) || '—'}</td>
                <td><VerifyBadge meta={meta} outcome={r.verification_outcome} label={r.verification_label} /></td></tr>))}</tbody>
          </table></div>
        )}</State>
        <p class="hd-more"><a href={`${HUB}/regulations/`}>{D.allLaws} →</a></p>
      </section>

      <section class="hd-panel" aria-labelledby="hd-region">
        <h2 class="hd-h" id="hd-region">{D.regionTitle}</h2>
        <p class="hd-note">{D.regionNote}</p>
        <State s={t}>{x && (<>
          <p class="hd-note" style="margin-top:-8px">{DV.lawAndStandards.byRegionSub}</p>
          <StackRows rows={x.by_region.filter((r) => r.jurisdictions > 1).map((r) => ({ code: r.region, label: r.region, parts: { law: r.laws_in_force, draft: r.drafts, policy: r.policies } }))}
            segs={[{ code: 'law', label: D.lawsInForce, color: '#008C99' }, { code: 'draft', label: D.drafts, color: '#B23B2E' }, { code: 'policy', label: D.policies, color: '#B8801F' }]}
            onPick={(region) => { location.href = `${HUB}/regulations/?region=${encodeURIComponent(region)}`; }} />
          <p class="hd-note" style="margin:14px 0 6px">{DV.lawAndStandards.byRegionMethod}</p>
          <div class="hd-scroll"><table class="hd-grid">
            <thead><tr><th>{D.region}</th><th>{D.coverage}</th><th class="n">{D.lawsInForce}</th><th class="n">{D.drafts}</th><th class="n">{D.policies}</th><th class="n">{D.records}</th></tr></thead>
            <tbody>{x.by_region.filter((r) => r.jurisdictions > 1).map((r) => (
              <tr>
                <th scope="row"><a href={`${HUB}/regulations/?region=${encodeURIComponent(r.region)}`}>{r.region}</a></th>
                <td><span class="hd-cov"><span class="hd-cov__t"><i style={`width:${pct(r.covered, r.jurisdictions)}%`} /></span><span>{r.covered} of {r.jurisdictions}</span></span></td>
                <td class="n">{num(r.laws_in_force)}</td><td class="n">{num(r.drafts)}</td><td class="n">{num(r.policies)}</td><td class="n"><b>{num(r.records)}</b></td>
              </tr>))}</tbody>
          </table></div>
        </>)}</State>
      </section>

      <div class="hd-row hd-row--2">
        <section class="hd-panel" aria-labelledby="hd-type">
          <h2 class="hd-h" id="hd-type">{D.typeTitle}</h2>
          <State s={t}>{x && <Bars items={x.by_type.map((r) => ({ label: r.label, n: r.n, href: `${HUB}/${r.kind === 'legal' ? 'regulations' : 'policies'}/?subtype=${r.subtype}` }))} color="#161A22" />}</State>
        </section>
        <section class="hd-panel" aria-labelledby="hd-theme">
          <h2 class="hd-h" id="hd-theme">{D.themeTitle}</h2>
          <State s={t}>{x && <Bars items={x.by_theme.map((r) => ({ label: r.label, n: r.n, href: `${HUB}/regulations/?theme=${r.code}`, title: fill(D.themeUnit, { n: r.n, c: r.countries }) }))} color="#008C99" />}</State>
        </section>
      </div>

      <div class="hd-row hd-row--32">
        <section class="hd-panel" aria-labelledby="hd-top">
          <h2 class="hd-h" id="hd-top">{D.topTitle}</h2>
          <p class="hd-note">{D.topNote}</p>
          <State s={t}>{x && (
            <div class="hd-scroll"><table class="hd-grid">
              <thead><tr><th>{D.jurisdiction}</th><th class="n">{D.records}</th><th class="n">{D.lawsInForce}</th><th class="n">{D.drafts}</th><th class="n">{D.policies}</th><th class="n">{D.verified}</th></tr></thead>
              <tbody>{x.top_jurisdictions.slice(0, 10).map((r) => (
                <tr><th scope="row"><a href={countryHref(r.slug)}>{r.flag && <span aria-hidden="true">{r.flag} </span>}{r.name}</a></th>
                  <td class="n"><b>{num(r.records)}</b></td><td class="n">{num(r.laws_in_force)}</td><td class="n">{num(r.drafts)}</td><td class="n">{num(r.policies)}</td><td class="n">{r.verified} of {r.records}</td></tr>))}</tbody>
            </table></div>
          )}</State>
          <p class="hd-more"><a href={`${HUB}/countries/`}>{D.allCountries} →</a></p>
        </section>
        <section class="hd-panel" aria-labelledby="hd-ev">
          <h2 class="hd-h" id="hd-ev">{D.evidenceTitle}</h2>
          <p class="hd-note">{D.evidenceNote}</p>
          <State s={s}>{d && <VerifyBreakdown items={d.verification.by_outcome} total={d.verification.total} />}</State>
          <VerifyLegend meta={meta} />
        </section>
      </div>

      <Changes />
      <Schedule sch={x?.schedule} />

      <section class="hd-panel" aria-labelledby="hd-use">
        <div class="hd-use">
          <div>
            <h2 class="hd-h" id="hd-use">{D.useTitle}</h2>
            <p class="hd-note">{D.useNote}</p>
            <p class="hd-note" data-licence><LicenceText text={D.licence} /></p>
            <p class="hd-use__a"><DownloadLink class="hd-btn" href={apiUrl('/export.csv')}>{D.download}</DownloadLink>{wb.data?.available && <DownloadLink class="hd-btn hd-btn--line" data-xlsx href={apiUrl('/dataset/download')}>{AU.download.formats.xlsx}</DownloadLink>}<DownloadLink class="hd-btn hd-btn--line" data-json href={apiUrl('/export.json')}>{AU.download.formats.json}</DownloadLink><DownloadLink class="hd-btn hd-btn--line" data-r href={apiUrl('/export.r.zip')}>{AU.download.formats.r}</DownloadLink><a class="hd-btn hd-btn--line" href={`${HUB}/methodology/`}>{D.methodology}</a></p>
          </div>
          <div>
            <p class="hd-cite__l">{D.cite}</p>
            <p class="hd-cite">{brandify(fill(D.citation, { date: d ? day(d.generated_at) : '', ...citationParts(d?.generated_at, day) }))}</p>
            <p class="hb-small hb-muted" style="margin:12px 0 0"><strong>{L.inBuildTitle}</strong> {brandify(L.inBuild)}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
