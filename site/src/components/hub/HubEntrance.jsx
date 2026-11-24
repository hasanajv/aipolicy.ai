// The Intelligence Hub's front door (/intelligence-hub/ and the app's Hub tab): two large panels, one per database,
// each a single link, and the note that the Hub is a living database. The two databases are never mixed: each panel
// reads its own figures from its own API (/v1/intel/stats and /v1/algorithms/dashboard) when the page opens.
// In the app build (`app`) a third panel follows the two: the AI Incident Map, the Bias Registry's database (figures from
// /v1/incidents/dashboard), marked "Part of the Bias Registry", so that all three databases open from the AI Hub tab.
// The website's entrance keeps its two panels and reads nothing from the Incident Map.
// On both, a further group follows: the AI Enforcement & Litigation Tracker, the AI Procurement & Vendor Database, the
// AI Impact Assessment Registry, the AI System Evaluation & Audit Observatory, the Standards Implementation Tracker and
// the AI Accountability & Remedy Observatory and the AI Governance Implementation Observatory (ObservatoryPanels; owner's
// instruction of 18 Nov 2026, evening), same panel, figures from their own /meta.
import { useEffect, useState } from 'preact/hooks';
import { useApi, num } from './lib.js';
import { U, ROOT, AR, useAr, longDate } from './register/lib.jsx';
import { T as IMT, IM, useIm, useImMeta, useShapes, project, groupsOf, groupLabel, Mark } from '../incident/lib.jsx';
import APP from '../../content/app.json';
import CV from '../../content/hub/coverage.json';   // the one link to the public coverage view (owner decision 18 Nov 2026, item 9)
import { links as PFL } from '../../content/hub/intelligence.json';   // link to Profiles and comparisons (owner approval 24 Nov 2026, A1.2)
import ENF from '../../content/enforcement.json';
import PROC from '../../content/procurement.json';
import IAR from '../../content/impact-assessments.json';
import EVO from '../../content/evaluations.json';
import STD from '../../content/standards-implementation.json';
import ACC from '../../content/accountability.json';
import GOV from '../../content/governance-implementation.json';
import { useApi as useObs } from '../observatory/lib.js';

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
function GridMotif({ cells = CELLS }) {
  const cols = 19, size = 14, gap = 5;
  return (
    <span class="he-visual he-visual--grid" aria-hidden="true">
      <svg viewBox={`0 0 ${cols * (size + gap) - gap} ${4 * (size + gap) - gap}`} preserveAspectRatio="xMinYMid meet" focusable="false">
        {[...cells].map((c, i) => <rect x={(i % cols) * (size + gap)} y={Math.floor(i / cols) * (size + gap)} width={size} height={size} class={c === '1' ? (i % 7 === 3 ? 'is-b' : 'is-a') : 'is-0'} />)}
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
/** App only: the AI Incident Map, as a third panel in the same frame, so that all three databases open from the AI Hub
 *  tab. It is the Bias Registry's database, not one of the Hub's two, so it sits in its own group under the two and a
 *  small line above its name says so. Wording is the Incident Map's own panel strings (content/incident-map.json); the
 *  figures are read live from /v1/incidents/dashboard, the motif shows one marker per placed case (/v1/incidents/map),
 *  in the map's own marker shapes. */
function IncidentMotif() {
  const shapes = useShapes(), map = useIm('/map');
  const pts = (map.data?.points ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  return (
    <span class="he-visual he-visual--incident" aria-hidden="true">
      {shapes && <svg viewBox="40 30 880 360" preserveAspectRatio="xMidYMid slice" focusable="false">
        <path class="he-im-land" d={shapes.shapes.map((x) => x.d).join('')} />
        {pts.map((p) => { const [x, y] = project(p.lon, p.lat), g = p.status_group;
          return g === 'established' ? <circle class="he-im-pt is-est" cx={x} cy={y} r="7" />
            : g === 'alleged_or_pending' ? <path class="he-im-pt is-all" d={`M${x} ${y - 8.5}L${x + 8.5} ${y}L${x} ${y + 8.5}L${x - 8.5} ${y}Z`} />
            : g === 'reported' ? <path class="he-im-pt is-rep" d={`M${x} ${y - 8}L${x + 8} ${y + 6}L${x - 8} ${y + 6}Z`} />
            : <rect class="he-im-pt is-other" x={x - 6} y={y - 6} width="12" height="12" />; })}
      </svg>}
    </span>
  );
}
function IncidentPanelApp({ s }) {
  const meta = useImMeta(), O = IMT.outside.panel, t = s.data?.totals, state = stateOf(s);
  return (
    <div class="he-panels he-panels--extra" role="group" aria-label={APP.hub.incident.partOf}>
      <article class="he-panel he-panel--incident" data-panel="incident-map" aria-labelledby="he-incident-name">
        <p class="he-top"><span class="he-tag" aria-hidden="true">{O.tag}</span><span class="he-kicker">{O.kicker}</span></p>
        <p class="he-partof">{APP.hub.incident.partOf}</p>
        <IncidentMotif />
        <h2 class="he-name" id="he-incident-name"><a class="he-link" href={`${IM}/`} aria-describedby="he-incident-text">{O.name}</a></h2>
        <p class="he-text" id="he-incident-text">{O.text}</p>
        <p class="he-foot">{O.foot}</p>
        <dl class="he-figs" data-figures={state} aria-label={O.figuresLabel}>
          {[[O.figures.cases, t?.cases], [O.figures.countries, t?.countries]].map(([label, value]) => (
            <div class="he-fig"><dt class="he-fig__l">{label}</dt><dd class="he-fig__n" data-value={value ?? ''}>{value != null ? num(value) : <span class="he-fig__dash" aria-hidden="true">–</span>}</dd></div>
          ))}
        </dl>
        <ul class="he-groups" data-groups={state} aria-label={O.groupsLabel}>
          {groupsOf(meta).map((g) => <li data-group={g} data-value={t?.[g] ?? ''}><Mark g={g} size={12} /><span>{groupLabel(meta, g)}</span><b>{t?.[g] != null ? num(t[g]) : <span class="he-fig__dash" aria-hidden="true">–</span>}</b></li>)}
        </ul>
        {state !== 'ok' && <p class="he-figs__state" role="status">{state === 'loading' ? O.figuresLoading : state === 'offline' ? O.figuresOffline : O.figuresError}</p>}
        <p class="he-open" aria-hidden="true">{O.open} <span>→</span></p>
      </article>
    </div>
  );
}
const stateOf = (s) => (s.data ? 'ok' : s.error === 'offline' ? 'offline' : s.error ? 'error' : 'loading');

/** The AI Enforcement & Litigation Tracker, the AI Procurement & Vendor Database, the AI Impact Assessment Registry and
 *  the AI System Evaluation & Audit Observatory, the Standards Implementation Tracker and the AI Accountability & Remedy
 *  Observatory and the AI Governance Implementation Observatory (owner's instruction of 18 Nov 2026, evening; the registry
 *  listed in the same way, Changelog v1.13.3, the observatory Changelog v1.13.4, the tracker v1.13.5, the Accountability
 *  observatory v1.13.6, the Governance Implementation observatory v1.13.7): more panels in the same frame and design, in their own group under the Hub's two databases, on the
 *  website and in the app. Wording from their own content files (name, explorer lede, the devNote's last sentence);
 *  figures read live from each one's /meta (/v1/enforcement, /v1/procurement, /v1/impact-assessments, /v1/evaluations, /v1/standards-implementation, /v1/accountability, /v1/governance-implementation; published records only, so 0 until a person
 *  publishes one). The motif is the decorative ledger of the Register's panel, with its own pattern; it carries no data. */
const EnfMotif = () => <GridMotif cells="1011101101110111010110111011011101011101101110110101110110111011010111011011" />;
const ProcMotif = () => <GridMotif cells="0111011011101011101101101110110111010111011011101101110101110110111011010111" />;
const IaMotif = () => <GridMotif cells="1101101110101101110110111010110111011011101101011101101110110101110111011010" />;
const EvMotif = () => <GridMotif cells="1011011101101011011101011011101101011011101110101101101110101101110110110101" />;
const StMotif = () => <GridMotif cells="0110111011010111011101101011101101110101101110110101110111010110111011010111" />;
const AcMotif = () => <GridMotif cells="1101011101101110101101110110101110111011010111011011101011011101101101011101" />;
const GvMotif = () => <GridMotif cells="0111010110111011011010111011101101011011101101110101101110110101110110111011" />;
/** The record observatories: name, explorer lede, the devNote's last sentence; "Records published" and "Countries". */
const recordPanel = (T, s) => ({ t: { tag: T.panel.tag, kicker: T.panel.kicker, name: T.common.name, text: T.explorer.lede, foot: T.common.devNote.split('. ').pop() },
  figures: [[T.panel.figures.records, s.data?.records?.records], [T.panel.figures.countries, s.data?.records?.countries]] });
/** The AI Governance Implementation Observatory (migration 146) is an indicator framework, not a list of records: its
 *  figures are "Indicators approved" and "Jurisdictions with confirmed values" (counts of approved codebook entries and
 *  of jurisdictions with at least one value a person has confirmed — never a score), and the panel's foot is the last
 *  sentence of its standing note ("It is not a ranking, and it has no overall score or index."). */
const governancePanel = (T, s) => ({ t: { tag: T.panel.tag, kicker: T.panel.kicker, name: T.common.name, text: T.home.lede, foot: T.common.standingNote.split('. ').pop() },
  figures: [[T.panel.figures.indicators, s.data?.counts?.indicators_approved], [T.panel.figures.jurisdictions, s.data?.counts?.jurisdictions_with_confirmed_values]] });
const OBS = [{ id: 'enforcement', T: ENF, Visual: EnfMotif }, { id: 'procurement', T: PROC, Visual: ProcMotif }, { id: 'impact-assessments', T: IAR, Visual: IaMotif }, { id: 'evaluations', T: EVO, Visual: EvMotif }, { id: 'standards-implementation', T: STD, Visual: StMotif }, { id: 'accountability', T: ACC, Visual: AcMotif }, { id: 'governance-implementation', T: GOV, Visual: GvMotif, shape: governancePanel }];
function ObservatoryPanels() {
  const meta = { enforcement: useObs('/v1/enforcement/meta'), procurement: useObs('/v1/procurement/meta'), 'impact-assessments': useObs('/v1/impact-assessments/meta'), evaluations: useObs('/v1/evaluations/meta'), 'standards-implementation': useObs('/v1/standards-implementation/meta'), accountability: useObs('/v1/accountability/meta'), 'governance-implementation': useObs('/v1/governance-implementation/meta') };
  return (
    <div class="he-panels he-panels--extra he-panels--observatories" role="group" aria-label={E.observatoriesLabel}>
      {OBS.map(({ id, T, Visual, shape = recordPanel }) => {
        const s = meta[id], { t, figures } = shape(T, s);
        return <Panel id={id} t={t} href={`/${id}/`} state={stateOf(s)} Visual={Visual} figures={figures} />;
      })}
    </div>
  );
}

export default function HubEntrance({ app = false }) {
  const law = useApi('/stats'), lawDash = useApi('/dashboard'), reg = useAr('/dashboard');
  const I = law.data?.indicators, R = reg.data?.totals;
  const sch = lawDash.data?.schedule;
  const inc = useIm(app ? '/dashboard' : null);
  const F = E.law.figures, G = E.register.figures;
  return (
    <div class={app ? 'he he--app' : 'he'}>
      <div class="he-panels" role="group" aria-label={E.panelsLabel}>
        <Panel id="law" t={E.law} href={`${ROOT}/law-and-standards/`} state={stateOf(law)} Visual={MapMotif}
          figures={[[F.jurisdictions, I?.jurisdictions?.value], [F.records, law.data?.records], [F.laws, I?.laws_in_force?.value], [F.institutions, I?.institutions?.value]]} />
        <Panel id="register" t={E.register} href={`${AR}/`} state={stateOf(reg)} Visual={GridMotif}
          figures={[[G.systems, R?.systems], [G.countries, R?.countries], [G.official, R?.official_entries], [G.sources, R?.sources]]} />
      </div>
      {app && <IncidentPanelApp s={inc} />}
      <ObservatoryPanels />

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
          <p class="he-living__cad" data-coverage-link><a href={`${ROOT}/coverage/`}>{CV.hubLink}</a> — {CV.hubLinkNote}</p>
          <p class="he-living__cad" data-profiles-link><a href={`${ROOT}/profiles/`}>{PFL.label}</a> — {PFL.note}</p>
        </div>
      </section>
    </div>
  );
}
