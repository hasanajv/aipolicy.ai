// The AI Bias arm page (/registry/, also the app's AI Bias tab): its "Databases" section and the Bias Registry's
// "What reports show" block (owner's database placement and finishing package of 24 Nov 2026, items 1, 2, 5 and 6;
// docs/architecture/DECISIONS.md). Placement from content/arms/databases.json `bias`: the Bias Registry, the AI Incident
// Map, the AI System Evaluation & Audit Observatory and the AI Accountability & Remedy Observatory.
//   * Bias Registry: its own panel in the Incident Map panel's frame (.imp-*), with its motif (Motif kind="bias"), the
//     report button and the aggregate statistics block (the number of reports in the published statistics, read from
//     GET /v1/registry/stats; a dash until the statistics are published).
//   * AI Incident Map: the existing panel (IncidentPanel, without its own eyebrow).
//   * Evaluations, Accountability: the observatory panels of the Hub entrance (HubEntrance.jsx ObservatoryPanel).
//   * One line to the research assistant ("Ask aipolicy", in build).
// "What reports show": filled only from GET /v1/registry/stats once the publication threshold and the consent rules
// allow (live: true); it then shows the existing statistics (RegistryStats.jsx: aggregate only, counts below the cell
// minimum withheld, never a report) and the "Use the data" downloads of the published aggregate tables (CSV, Excel,
// JSON, R; free reader account, components/account/DownloadLink.jsx). Until then it shows its empty state. Nothing is
// stored in the page and nothing about any single report is ever read here.
import { useEffect, useState } from 'preact/hooks';
import DB from '../content/arms/databases.json';
import EMPTY from '../content/empty-states.json';
import AU from '../content/account/ui.json';
import IncidentPanel from './incident/IncidentPanel.jsx';
import RegistryStats from './RegistryStats.jsx';
import Motif from './hub/Motif.jsx';
import { ObservatoryPanel, ResearchAssistantLink } from './hub/HubEntrance.jsx';
import DownloadLink from './account/DownloadLink.jsx';
import LicenceText from './LicenceText.jsx';
import { apiEnabled, API_BASE } from '../lib/api.js';
import '../styles/hub.css';
import '../styles/hub-register.css';
import '../styles/incident-map.css';
import '../styles/bias-databases.css';

const B = DB.biasRegistry, S = DB.summaries;
// Honest empty state (Track A, 8 Dec 2026): why nothing is shown, with the publication threshold the API states.
const emptyText = (s) => (s && s.threshold ? EMPTY.biasRegistry.replace('{threshold}', s.threshold) : S.empty);
const fmt = (n) => Number(n).toLocaleString('en');

/** GET /v1/registry/stats, once for the page: { state: loading | ok | offline | error, s }. */
export function useRegistryStats() {
  const [r, set] = useState({ state: apiEnabled ? 'loading' : 'offline', s: null });
  useEffect(() => {
    if (!apiEnabled) return;
    let live = true;
    fetch(`${API_BASE}/v1/registry/stats`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(async (res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
      .then((s) => live && set({ state: 'ok', s }))
      .catch(() => live && set({ state: 'error', s: null }));
    return () => { live = false; };
  }, []);
  return r;
}

/** Also on the Databases arm page (/databases/), where `href` points to the statistics on the AI Bias page. */
export function BiasRegistryPanel({ st, href = '#what-reports-show' }) {
  const s = st.s, total = s?.live ? s.total : null;
  return (
    <article class="imp imp--bias" data-panel="bias-registry" aria-labelledby="bdb-bias-name">
      <div class="imp-main">
        <p class="imp-top"><span class="imp-tag" aria-hidden="true">{B.tag}</span><span class="imp-kicker">{B.kicker}</span></p>
        <h2 class="imp-name" id="bdb-bias-name"><a class="imp-link" href={href} aria-describedby="bdb-bias-text">{B.name}</a></h2>
        <p class="imp-text" id="bdb-bias-text">{B.text}</p>
        <p class="imp-foot">{B.foot}</p>
        <p class="bdb-report"><a class="bdb-report__btn" href={B.report.href} data-report>{B.report.label}</a></p>
      </div>
      <div class="imp-data">
        <span class="imp-visual imp-visual--motif" aria-hidden="true"><Motif kind="bias" /></span>
        <dl class="imp-figs" data-figures={s?.live ? 'ok' : st.state} aria-label={B.figuresLabel}>
          <div class="imp-fig"><dt>{B.figures.total}</dt><dd data-value={total ?? ''}>{total != null ? fmt(total) : <span class="imp-dash" aria-hidden="true">–</span>}</dd></div>
        </dl>
        {!s?.live && <p class="imp-state" role="status">{emptyText(s)}</p>}
      </div>
      <p class="imp-open" aria-hidden="true">{B.open} <span class="imp-open__go">→</span></p>
    </article>
  );
}

/** "Use the data" for the published aggregate tables: shown only once the statistics are published. */
function UseAggregates() {
  const U = S.use, R = '/v1/registry';
  return (
    <section class="hd-panel bdb-use" aria-labelledby="bdb-use" data-use>
      <div class="hd-use">
        <div>
          <h3 class="hd-h" id="bdb-use">{U.title}</h3>
          <p class="hd-note">{U.note}</p>
          <p class="hd-note" data-licence><LicenceText text={U.licence} /></p>
        </div>
        <div>
          <p class="hd-use__a">
            {U.csv.map(([table, label], i) => <DownloadLink class={i ? 'hd-btn hd-btn--line' : 'hd-btn'} data-csv={table} href={`${API_BASE}${R}/aggregates.csv?table=${table}`}>{label}</DownloadLink>)}
          </p>
          <p class="hd-use__a">
            <DownloadLink class="hd-btn hd-btn--line" data-xlsx href={`${API_BASE}${R}/aggregates.xlsx`}>{AU.download.formats.xlsx}</DownloadLink>
            <DownloadLink class="hd-btn hd-btn--line" data-json href={`${API_BASE}${R}/aggregates.json`}>{AU.download.formats.json}</DownloadLink>
            <DownloadLink class="hd-btn hd-btn--line" data-r href={`${API_BASE}${R}/aggregates.r.zip`}>{AU.download.formats.r}</DownloadLink>
          </p>
        </div>
      </div>
    </section>
  );
}

function WhatReportsShow({ st }) {
  const s = st.s, k = s?.cellMin;
  return (
    <section class="imp-wrap bdb-summaries" id="what-reports-show" aria-labelledby="bdb-summaries-h" data-summaries={s?.live ? 'published' : 'empty'}>
      <h2 class="imp-eyebrow" id="bdb-summaries-h">{S.title}</h2>
      {s?.live ? (
        <>
          <RegistryStats stats={s} embedded />
          <UseAggregates />
        </>
      ) : (
        <div class="hd-panel bdb-empty">
          <p class="rgs-lede">{S.lede}</p>
          <p class="bdb-empty__state" role="status">{emptyText(s)}</p>
          <p class="hd-note">{S.rule}</p>
          {k != null && <p class="hd-note">{S.method.replace('{k}', k)}</p>}
        </div>
      )}
    </section>
  );
}

/** app: the app build's AI Bias page (datasets only): no line to the research assistant. */
export default function BiasDatabases({ app = false }) {
  const st = useRegistryStats();
  return (
    <>
      <section class="imp-wrap bdb" id="databases" aria-labelledby="bdb-h">
        <p class="imp-eyebrow" id="bdb-h">{DB.bias.title}</p>
        <div class="bdb-list">
          <div id="incident-map"><IncidentPanel bare /></div>
          <div class="he-panels" role="group" aria-labelledby="bdb-h">
            <ObservatoryPanel id="evaluations" />
            <ObservatoryPanel id="accountability" />
          </div>
          {/* Owner, 25 Nov 2026: the Bias Registry panel follows the Evaluation and Accountability databases. */}
          <BiasRegistryPanel st={st} />
        </div>
        {!app && <ResearchAssistantLink class="bdb-ra" />}
      </section>
      <WhatReportsShow st={st} />
    </>
  );
}
