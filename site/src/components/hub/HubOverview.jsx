// Statistics (/intelligence-hub/overview/): country-level indicators, the stage of AI-specific legislation, how many
// developments were recorded recently, rule-generated highlights and the profiles updated last (/v1/intel/overview).
// Each chart: a one-sentence finding computed from its own data, a legend, the exact value written next to every mark
// and the same figures as a table. The world map and the latest developments are on the Hub's front page, not here.
import { T, HUB, useApi, fill, num, fmtDate, recordHref, countryHref, flagOf } from './lib.js';
import { State } from './ui.jsx';

const O = T.overview;
const BARS = ['strategy', 'proposals', 'ai_law', 'framework', 'enforcement', 'guidelines', 'eu_law', 'sandbox', 'institution'];
const STAGES = ['ai_law_applicable', 'ai_law_adopted', 'legislation_in_preparation', 'strategy_or_guidance', 'no_verified_information'];
const STAGE_FILL = { no_verified_information: 'var(--s0)', strategy_or_guidance: 'var(--s1)', legislation_in_preparation: 'var(--s2)', ai_law_adopted: 'var(--s3)', ai_law_applicable: 'var(--s4)' };
import { pct, pctText } from '../dbviz/lib.js';   // the platform's one rounding rule for shares (methodology audit C6)

function TableToggle({ caption, head, rows }) {
  return (
    <details class="hd-table"><summary>{O.table}</summary>
      <div class="hd-scroll"><table class="hd-grid"><caption class="visually-hidden">{caption}</caption>
        <thead><tr>{head.map((h, i) => <th scope="col" class={i ? 'n' : ''}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr><th scope="row">{r[0]}</th>{r.slice(1).map((v) => <td class="n">{v}</td>)}</tr>)}</tbody></table></div>
    </details>
  );
}

export default function HubOverview() {
  const s = useApi('/overview');
  const h = useApi('/highlights');
  const o = s.data;
  const total = o?.indicators.countries.value ?? 0;
  const bars = o ? BARS.filter((k) => o.indicators[k]).map((k) => ({ k, label: o.indicators[k].label, n: o.indicators[k].value })).sort((a, b) => b.n - a.n) : [];
  const stages = o ? STAGES.map((c) => o.stages.find((x) => x.code === c)).filter(Boolean) : [];
  const stage = (c) => stages.find((x) => x.code === c)?.count ?? 0;
  return (
    <div class="hd hb-stats">
      <State s={s}>
        {o && <>
          <p class="hd-status"><span class="hd-dot" aria-hidden="true" /><span>{fill(O.totals, { records: num(o.totals.records), institutions: num(o.totals.institutions), sources: num(o.totals.sources) })}</span>
            {o.totals.last_verified && <span>{O.lastVerified} {fmtDate(o.totals.last_verified)}</span>}<a href={`${HUB}/law-and-standards/`}>{O.toDashboard} →</a></p>

          <section class="hd-panel" aria-labelledby="ov-ind" data-chart="indicators">
            <h2 class="hd-h" id="ov-ind">{O.indicatorsTitle}</h2>
            <p class="hd-insight" data-finding>{bars.length && bars[0].n > 0 ? fill(O.indicatorsFinding, { top: bars[0].label, n: num(bars[0].n), total: num(total), pct: pctText(bars[0].n, total), info: num(o.indicators.with_information?.value ?? 0) }) : O.noneYet}</p>
            <p class="hd-note">{O.indicatorsNote}</p>
            <ul class="hd-legend"><li><i style="background:#008C99" aria-hidden="true" />{O.legendCountries}</li><li><i style="background:#F1EEE6;outline:1px solid #DCD6C8" aria-hidden="true" />{fill(O.legendAll, { n: num(total) })}</li></ul>
            <ul class="hd-bars hd-bars--wide" aria-label={O.indicatorsTitle}>{bars.map((b) => (
              <li><span class="hd-bars__l"><a href={`${HUB}/methodology/#ind-${b.k}`} title={T.common.seeMethodology}>{b.label}</a></span>
                <span class="hd-bars__t" title={`${b.label}: ${b.n} ${fill(O.ofCountries, { n: total })}`}><i style={`width:${b.n ? Math.max(1, (b.n / Math.max(1, total)) * 100) : 0}%;background:#008C99`} /></span>
                <span class="hd-bars__v">{num(b.n)}<small> {pctText(b.n, total)}%</small></span></li>))}
            </ul>
            <TableToggle caption={O.indicatorsTitle} head={[O.indicator, O.countriesCol, fill(O.shareCol, { n: num(total) })]} rows={[...(o.indicators.with_information ? [[o.indicators.with_information.label, num(o.indicators.with_information.value), `${pctText(o.indicators.with_information.value, total)}%`]] : []), ...bars.map((b) => [b.label, num(b.n), `${pctText(b.n, total)}%`])]} />
          </section>

          <section class="hd-panel" aria-labelledby="ov-st" data-chart="stages">
            <h2 class="hd-h" id="ov-st">{O.stagesTitle}</h2>
            <p class="hd-insight" data-finding>{fill(O.stagesFinding, { applicable: num(stage('ai_law_applicable')), prep: num(stage('legislation_in_preparation')), none: num(stage('no_verified_information')), total: num(total) })}</p>
            <p class="hd-note">{O.stagesNote}</p>
            <div class="hd-split hd-split--tall" role="img" aria-label={stages.map((x) => `${x.label}: ${x.count}`).join('; ')}>
              {stages.filter((x) => x.count > 0).map((x) => <i style={`flex:${x.count} 0 0;background:${STAGE_FILL[x.code]}`} title={`${x.label}: ${x.count}`} />)}
            </div>
            <ul class="hd-legend hd-legend--rows">{stages.map((x) => <li><i style={`background:${STAGE_FILL[x.code]}`} aria-hidden="true" /><span>{x.label}</span><b>{num(x.count)}</b><small>{pctText(x.count, total)}%</small></li>)}</ul>
            <TableToggle caption={O.stagesTitle} head={[O.stage, O.countriesCol, fill(O.shareCol, { n: num(total) })]} rows={stages.map((x) => [x.label, num(x.count), `${pctText(x.count, total)}%`])} />
          </section>

          <section class="hd-panel" aria-labelledby="ov-dev" data-chart="developments">
            <h2 class="hd-h" id="ov-dev">{O.developmentsTitle}</h2>
            <p class="hd-insight" data-finding>{fill(O.developmentsFinding, { d7: num(o.developments.d7), d30: num(o.developments.d30), d90: num(o.developments.d90) })}</p>
            <p class="hd-note">{O.developmentsNote}</p>
            <ul class="hd-legend"><li><i style="background:#161A22" aria-hidden="true" />{O.legendDevelopments}</li></ul>
            <ul class="hd-bars" aria-label={O.developmentsTitle}>{[['d7', o.developments.d7], ['d30', o.developments.d30], ['d90', o.developments.d90]].map(([k, n]) => (
              <li><span class="hd-bars__l">{O[k]}</span><span class="hd-bars__t" title={`${O[k]}: ${n}`}><i style={`width:${n ? Math.max(1.5, (n / Math.max(1, o.developments.d90)) * 100) : 0}%;background:#161A22`} /></span><span class="hd-bars__v">{num(n)}</span></li>))}
            </ul>
            <TableToggle caption={O.developmentsTitle} head={[O.period, O.developmentsCol]} rows={[['d7', o.developments.d7], ['d30', o.developments.d30], ['d90', o.developments.d90]].map(([k, n]) => [O[k], num(n)])} />
            <p class="hd-more"><a href={`${HUB}/developments/`}>{O.allDevelopments} →</a></p>
          </section>

          <div class="hd-row hd-row--32">
            <section class="hd-panel" aria-labelledby="ov-hl">
              <h2 class="hd-h" id="ov-hl">{O.highlightsTitle}</h2>
              <p class="hd-note">{O.highlightsNote}</p>
              {h.data?.items?.length ? <ul class="hd-news">{h.data.items.map((x) => (
                <li><strong>{x.text}</strong>
                  <ul class="hb-plain" style="margin-top:6px">{x.records.map((r) => <li><a href={recordHref(r.id)}>{r.title}</a>{r.country ? ` (${r.country})` : ''}</li>)}</ul></li>
              ))}</ul> : <p class="hb-empty" data-empty>{O.highlightsEmpty}</p>}
            </section>
            <section class="hd-panel" aria-labelledby="ov-rec">
              <h2 class="hd-h" id="ov-rec">{O.recentTitle}</h2>
              {o.recentlyUpdated.length ? <table class="hd-grid"><caption class="visually-hidden">{O.recentTitle}</caption>
                <thead><tr><th scope="col">{T.record.country}</th><th scope="col" class="n">{T.countries.updated}</th></tr></thead>
                <tbody>{o.recentlyUpdated.map((c) => <tr><th scope="row"><a href={countryHref(c.slug)}>{flagOf(c.code) && <span aria-hidden="true">{flagOf(c.code)} </span>}{c.name}</a></th><td class="n">{fmtDate(c.updated_at)}</td></tr>)}</tbody></table> : <p class="hb-empty" data-empty>{T.common.noVerified}</p>}
              <p class="hd-more"><a href={`${HUB}/countries/`}>{O.allCountries} →</a></p>
            </section>
          </div>
        </>}
      </State>
    </div>
  );
}
