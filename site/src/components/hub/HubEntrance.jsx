// The Intelligence Hub's front door (/intelligence-hub/ and the app's Hub tab): two large panels, one per database,
// each a single link, and the note that the Hub is a living database. The two databases are never mixed: each panel
// reads its own figures from its own API (/v1/intel/stats and /v1/algorithms/dashboard) when the page opens.
import { useEffect, useState } from 'preact/hooks';
import { useApi, num } from './lib.js';
import { U, ROOT, AR, useAr, longDate } from './register/lib.jsx';

const E = U.entrance, V = E.living;
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

/** Left motif: the world map of the law database, as a silhouette (the same shapes the dashboard map uses). */
function MapMotif() {
  const [m, set] = useState(null);
  useEffect(() => { let live = true; fetch('/intelligence-hub/map.json').then((r) => r.json()).then((d) => live && set(d)).catch(() => {}); return () => { live = false; }; }, []);
  return (
    <span class="he-visual he-visual--map" aria-hidden="true">
      {m && <svg viewBox={`0 0 ${m.w} ${m.h}`} preserveAspectRatio="xMidYMid slice" focusable="false"><path d={m.shapes.map((s) => s.d).join('')} /></svg>}
    </span>
  );
}
/** Right motif: a ledger of declared entries, one square per entry, some filled. Decorative; carries no data. */
const CELLS = '1101110101101110111011011101011011101101110110111011010111011011101101011101';
function GridMotif() {
  const cols = 19, size = 14, gap = 5;
  return (
    <span class="he-visual he-visual--grid" aria-hidden="true">
      <svg viewBox={`0 0 ${cols * (size + gap) - gap} ${4 * (size + gap) - gap}`} preserveAspectRatio="xMinYMid meet" focusable="false">
        {[...CELLS].map((c, i) => <rect x={(i % cols) * (size + gap)} y={Math.floor(i / cols) * (size + gap)} width={size} height={size} class={c === '1' ? (i % 7 === 3 ? 'is-b' : 'is-a') : 'is-0'} />)}
      </svg>
    </span>
  );
}

/** One database. The name is the link, stretched over the whole panel (one tab stop, one clear accessible name). */
function Panel({ id, t, href, figures, state, Visual }) {
  return (
    <article class={`he-panel he-panel--${id}`} data-panel={id} aria-labelledby={`he-${id}-name`}>
      <p class="he-top"><span class="he-tag" aria-hidden="true">{t.tag}</span><span class="he-kicker">{t.kicker}</span></p>
      <Visual />
      <h2 class="he-name" id={`he-${id}-name`}><a class="he-link" href={href} aria-describedby={`he-${id}-text`}>{t.name}</a></h2>
      <p class="he-text" id={`he-${id}-text`}>{t.text}</p>
      <p class="he-foot">{t.foot}</p>
      <dl class="he-figs" data-figures={state} aria-label={E.figuresLabel}>
        {figures.map(([label, value]) => (
          <div class="he-fig"><dt class="he-fig__l">{label}</dt><dd class="he-fig__n" data-value={value ?? ''}>{value != null ? num(value) : <span class="he-fig__dash" aria-hidden="true">–</span>}</dd></div>
        ))}
      </dl>
      {state !== 'ok' && <p class="he-figs__state" role="status">{state === 'loading' ? E.figuresLoading : state === 'offline' ? E.figuresOffline : E.figuresError}</p>}
      <p class="he-open" aria-hidden="true">{E.open} <span>→</span></p>
    </article>
  );
}
const stateOf = (s) => (s.data ? 'ok' : s.error === 'offline' ? 'offline' : s.error ? 'error' : 'loading');

export default function HubEntrance({ app = false }) {
  const law = useApi('/stats'), lawDash = useApi('/dashboard'), reg = useAr('/dashboard');
  const I = law.data?.indicators, R = reg.data?.totals;
  const sch = lawDash.data?.schedule;
  const F = E.law.figures, G = E.register.figures;
  return (
    <div class={app ? 'he he--app' : 'he'}>
      <div class="he-panels" role="group" aria-label={E.panelsLabel}>
        <Panel id="law" t={E.law} href={`${ROOT}/law-and-standards/`} state={stateOf(law)} Visual={MapMotif}
          figures={[[F.jurisdictions, I?.jurisdictions?.value], [F.records, law.data?.records], [F.laws, I?.laws_in_force?.value], [F.institutions, I?.institutions?.value]]} />
        <Panel id="register" t={E.register} href={`${AR}/`} state={stateOf(reg)} Visual={GridMotif}
          figures={[[G.systems, R?.systems], [G.countries, R?.countries], [G.official, R?.official_entries], [G.sources, R?.sources]]} />
      </div>

      <section class="he-living" aria-labelledby="he-living" data-living>
        <div class="he-living__text">
          <h2 class="he-living__h" id="he-living"><span class="hd-dot" aria-hidden="true" />{V.title}</h2>
          <p>{V.text}</p>
        </div>
        <div class="he-living__dates">
          <table>
            <caption class="visually-hidden">{V.tableCaption}</caption>
            <thead><tr><th scope="col">{V.database}</th><th scope="col">{V.asOf}</th><th scope="col">{V.next}</th></tr></thead>
            <tbody>
              <tr data-db="law"><th scope="row"><a href={`${ROOT}/law-and-standards/`}>{V.lawRow}</a></th>
                <td data-as-of>{law.data?.generated_at ? day(law.data.generated_at) : law.loading ? '…' : V.unknown}</td>
                <td data-next>{sch?.enabled && sch.next_run_at ? day(sch.next_run_at) : lawDash.loading ? '…' : sch ? V.notScheduled : V.unknown}</td></tr>
              <tr data-db="register"><th scope="row"><a href={`${AR}/`}>{V.registerRow}</a></th>
                <td data-as-of>{reg.data?.data_as_of ? longDate(reg.data.data_as_of) : reg.loading ? '…' : V.unknown}</td>
                <td data-next>{reg.data?.next_update ? longDate(reg.data.next_update) : reg.loading ? '…' : reg.data ? V.notScheduled : V.unknown}</td></tr>
            </tbody>
          </table>
          <p class="he-living__cad"><span>{V.cadenceLabel}</span> {V.cadence}</p>
        </div>
      </section>
    </div>
  );
}
