// Global dashboard: verified indicators, map, latest developments, upcoming milestones, highlights, recent profiles.
import { T, HUB, useApi, fill, fmtDate, recordHref, countryHref, flagOf } from './lib.js';
import { State } from './ui.jsx';
import WorldMap from './WorldMap.jsx';
import { Timeline } from './Developments.jsx';

const O = T.overview;
const TILES = ['with_information', 'ai_law', 'eu_law', 'strategy', 'framework', 'proposals', 'guidelines', 'sandbox', 'institution', 'enforcement'];
const STAGE_FILL = { no_verified_information: 'var(--s0)', strategy_or_guidance: 'var(--s1)', legislation_in_preparation: 'var(--s2)', ai_law_adopted: 'var(--s3)', ai_law_applicable: 'var(--s4)' };

export default function HubOverview() {
  const s = useApi('/overview');
  const h = useApi('/highlights');
  const o = s.data;
  return (
    <State s={s}>
      {o && <>
        <section class="hb-section" aria-labelledby="ov-ind">
          <h2 class="hb-h2" id="ov-ind">{O.indicatorsTitle}</h2>
          <p class="hb-sub">{O.indicatorsNote}</p>
          <div class="hb-tiles">
            <a class="hb-tile" href={`${HUB}/countries/`}><strong>{o.indicators.countries.value}</strong><span>{o.indicators.countries.label}</span></a>
            {TILES.map((k) => o.indicators[k] && (
              <a class="hb-tile" href={`${HUB}/methodology/#ind-${k}`}><strong>{o.indicators[k].value} <em class="hb-tile__of">{fill(O.ofCountries, { n: o.indicators.countries.value })}</em></strong><span>{o.indicators[k].label}</span><small>{T.common.seeMethodology}</small></a>
            ))}
          </div>
          <p class="hb-small hb-muted" style="margin:12px 0 0">{fill(O.totals, { records: o.totals.records, institutions: o.totals.institutions, sources: o.totals.sources })}
            {o.totals.last_crawl && <> · {O.lastCrawl} {fmtDate(o.totals.last_crawl)}</>}{o.totals.last_verified && <> · {O.lastVerified} {fmtDate(o.totals.last_verified)}</>}</p>
        </section>

        <section class="hb-section" aria-labelledby="ov-dev">
          <h2 class="hb-h2" id="ov-dev">{O.developmentsTitle}</h2>
          <div class="hb-tiles" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,160px),1fr))">
            {[['d7', o.developments.d7], ['d30', o.developments.d30], ['d90', o.developments.d90]].map(([k, n]) => <a class="hb-tile" href={`${HUB}/developments/`}><strong>{n}</strong><span>{O[k]}</span></a>)}
          </div>
        </section>

        <section class="hb-section" aria-labelledby="ov-map">
          <h2 class="hb-h2" id="ov-map">{O.mapTitle}</h2>
          <div class="hb-card"><WorldMap /></div>
        </section>

        <div class="hb-grid hb-grid--2 hb-section">
          <section class="hb-card" aria-labelledby="ov-latest">
            <h2 class="hb-h2" id="ov-latest">{O.latestTitle}</h2>
            {o.latest.length ? <Timeline items={o.latest} /> : <p class="hb-empty">{O.latestEmpty}</p>}
            <p style="margin:8px 0 0"><a href={`${HUB}/developments/`}>{O.allDevelopments} →</a></p>
          </section>
          <section class="hb-card" aria-labelledby="ov-up">
            <h2 class="hb-h2" id="ov-up">{O.upcomingTitle}</h2>
            {o.upcoming.length ? <ul class="hb-timeline">{o.upcoming.map((m) => (
              <li><div class="hb-tl__meta"><time datetime={m.due_on}>{fmtDate(m.due_on)}</time>{m.country_name && <span>{flagOf(m.country)} {m.country_name}</span>}</div>
                <p class="hb-tl__head">{m.record_id ? <a href={recordHref(m.record_id)}>{m.title}</a> : m.title}</p>{m.record_title && <p class="hb-tl__sum">{m.record_title}</p>}</li>
            ))}</ul> : <p class="hb-empty">{O.upcomingEmpty}</p>}
            <p style="margin:8px 0 0"><a href={`${HUB}/calendar/`}>{O.calendar} →</a></p>
          </section>
        </div>

        <div class="hb-grid hb-grid--2 hb-section">
          <section class="hb-card" aria-labelledby="ov-hl">
            <h2 class="hb-h2" id="ov-hl">{O.highlightsTitle}</h2>
            <p class="hb-sub">{O.highlightsNote}</p>
            {h.data?.items?.length ? <ul class="hb-recs">{h.data.items.map((x) => (
              <li class="hb-rec"><p style="margin:0;font-weight:700">{x.text}</p>
                <ul style="margin:6px 0 0;padding-left:18px;font-size:13.5px;line-height:1.6">{x.records.map((r) => <li><a href={recordHref(r.id)}>{r.title}</a>{r.country ? ` (${r.country})` : ''}</li>)}</ul></li>
            ))}</ul> : <p class="hb-empty">{O.highlightsEmpty}</p>}
          </section>
          <section class="hb-card" aria-labelledby="ov-st">
            <h2 class="hb-h2" id="ov-st">{O.stagesTitle}</h2>
            <table class="hb-table" style="margin-bottom:16px">
              <caption class="visually-hidden">{O.stagesTitle}</caption>
              <tbody>{o.stages.map((st) => (
                <tr><th scope="row"><span class="hb-stage"><i style={`background:${STAGE_FILL[st.code]}`} aria-hidden="true" />{st.label}</span></th>
                  <td style="width:40%"><div class="hb-bar" aria-hidden="true"><i style={`width:${(st.count / Math.max(1, o.indicators.countries.value)) * 100}%;background:${STAGE_FILL[st.code] === 'var(--s0)' ? '#B8B2A4' : STAGE_FILL[st.code]}`} /></div></td>
                  <td class="hb-num">{st.count}</td></tr>
              ))}</tbody>
            </table>
            <h3 class="hb-h3">{O.recentTitle}</h3>
            {o.recentlyUpdated.length ? <ul style="margin:0;padding-left:18px;line-height:1.8;font-size:14px">{o.recentlyUpdated.map((c) => <li><a href={countryHref(c.slug)}>{flagOf(c.code)} {c.name}</a> <span class="hb-muted hb-small">{fmtDate(c.updated_at)}</span></li>)}</ul> : <p class="hb-empty">{T.common.noVerified}</p>}
          </section>
        </div>
      </>}
    </State>
  );
}
