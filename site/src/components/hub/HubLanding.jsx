// The Hub's front page, shared by the website (/intelligence-hub/) and the app's Hub tab: live figures from
// /v1/intel/stats with their denominators and definitions, the date of the latest monitoring run, the latest
// developments whose record is verified against a primary source, and the ways in. Nothing here is typed in by hand:
// with an empty database every block says so.
import { useMemo, useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, fill, num, countryHref, flagOf } from './lib.js';
import { State, Indicator, MonitoringLine, VerifyBreakdown, VerifyLegend } from './ui.jsx';
import { Timeline } from './Developments.jsx';
import COUNTRIES from '../../data/hub-countries.json';

const L = T.landing;
const ORDER = ['jurisdictions', 'strategies', 'laws_in_force', 'drafts', 'institutions', 'updated_this_month', 'verified', 'unresolved_jurisdictions'];
const LINKS = { jurisdictions: `${HUB}/countries/`, strategies: `${HUB}/policies/?subtype=national_ai_strategy`, laws_in_force: `${HUB}/regulations/?status=in_force`, drafts: `${HUB}/regulations/?status=drafted`, institutions: `${HUB}/institutions/`,
  updated_this_month: `${HUB}/regulations/?sort=updated`, verified: `${HUB}/regulations/?outcome=verified`, unresolved_jurisdictions: `${HUB}/regulations/?outcome=unresolved` };

/** Country finder: type a name, open the profile. The list of names is static; no figures are involved. */
function CountryFinder() {
  const [q, setQ] = useState('');
  const hits = useMemo(() => (q.trim().length < 2 ? [] : COUNTRIES.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8)), [q]);
  return (
    <div class="hb-finder">
      <label class="hb-field" style="max-width:none"><span>{L.finderLabel}</span><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder={L.finderPlaceholder} autocomplete="off" /></label>
      {q.trim().length >= 2 && (hits.length ? <ul class="hb-finder__list">{hits.map((c) => <li><a href={countryHref(c.slug)}>{flagOf(c.code) && <span aria-hidden="true">{flagOf(c.code)} </span>}{c.name}</a></li>)}</ul> : <p class="hb-small hb-muted" role="status">{L.finderNone}</p>)}
    </div>
  );
}

export default function HubLanding({ app = false }) {
  const s = useApi('/stats');
  const feed = useApi('/developments?verified=1&limit=6');
  const meta = useMeta();
  const d = s.data;
  const more = feed.data ? feed.data.totalUnfiltered - feed.data.total : 0;
  return (
    <div class={app ? 'hb-landing hb-landing--app' : 'hb-landing'}>
      <section class="hb-section" aria-labelledby="ld-stats">
        <h2 class="hb-h2" id="ld-stats">{L.statsTitle}</h2>
        <p class="hb-sub">{L.statsNote}</p>
        <State s={s}>
          {d && <>
            {d.empty && <p class="hb-empty" data-empty style="margin-bottom:14px"><strong>{L.emptyTitle}</strong> {L.emptyText}</p>}
            <div class="hb-inds">{ORDER.map((k) => <Indicator i={d.indicators[k]} href={LINKS[k]} />)}</div>
            <MonitoringLine monitoring={d.monitoring} />
          </>}
        </State>
      </section>

      {app && <section class="hb-section" aria-labelledby="ld-find"><h2 class="hb-h2" id="ld-find">{L.finderTitle}</h2><CountryFinder /></section>}

      <div class="hb-grid hb-grid--2 hb-section">
        <section class="hb-card" aria-labelledby="ld-ver">
          <h2 class="hb-h2" id="ld-ver">{L.verifyTitle}</h2>
          <p class="hb-sub">{L.verifyNote}</p>
          <State s={s}>{d && <VerifyBreakdown items={d.verification.by_outcome} total={d.verification.total} />}</State>
          <VerifyLegend meta={meta} />
        </section>
        <section class="hb-card" aria-labelledby="ld-dev">
          <h2 class="hb-h2" id="ld-dev">{L.latestTitle}</h2>
          <p class="hb-sub">{L.latestNote}</p>
          <State s={feed}>
            {feed.data && (feed.data.items.length ? <Timeline items={feed.data.items} verify />
              : <p class="hb-empty" data-empty><strong>{L.latestEmpty}</strong>{more > 0 ? ` ${fill(L.latestUnderReview, { n: num(more) })}` : ''}</p>)}
          </State>
          <p style="margin:10px 0 0"><a href={`${HUB}/developments/`}>{L.allDevelopments} →</a></p>
        </section>
      </div>

      <section class="hb-section" aria-labelledby="ld-in">
        <h2 class="hb-h2" id="ld-in">{L.entryTitle}</h2>
        <ul class="hb-entries">{L.entries.map(([href, title, text]) => <li><a href={`${HUB}/${href}`}><strong>{title}</strong><span>{text}</span></a></li>)}</ul>
      </section>

      {!app && <section class="hb-section" aria-labelledby="ld-find"><h2 class="hb-h2" id="ld-find">{L.finderTitle}</h2><CountryFinder /></section>}

      <section class="hb-section" aria-labelledby="ld-scope">
        <h2 class="hb-h2" id="ld-scope">{L.scopeTitle}</h2>
        <div class="hb-prose">{L.scope.map((p) => <p>{p}</p>)}</div>
        <p class="hb-note" style="margin-top:14px"><strong>{L.inBuildTitle}</strong> {L.inBuild}</p>
      </section>
    </div>
  );
}
